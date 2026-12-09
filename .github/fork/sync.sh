#!/usr/bin/env bash
# Keeps this fork in step with the main project. Run by .github/workflows/fork-sync.yml.
#
#   1. master    <- fast-forwarded to the main project's master (never edited by hand)
#   2. change/*  <- master merged in, so each change stays ready for a PR to the main project;
#                   a change the main project now has is retired (issue closed, branch deleted)
#   3. custom    <- master and every change/* branch merged in (the version you use)
#
# A merge that conflicts is skipped, not forced: an issue labelled sync-conflict says what to fix,
# and it is closed automatically by the first run after the conflict is resolved.
set -uo pipefail

UPSTREAM_REPO="${UPSTREAM_REPO:?}"
# gh issue/pr commands act on this fork. Without GH_REPO, gh picks the "upstream" remote added
# below and would write to the main project.
export GH_REPO="${GH_REPO:-${GITHUB_REPOSITORY:?}}"
BASE="${BASE_BRANCH:-master}"
INTEGRATION="${INTEGRATION_BRANCH:-custom}"
PREFIX="${CHANGE_PREFIX:-change/}"
RUN_URL="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-}"

git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'

git remote add upstream "${UPSTREAM_URL:-https://github.com/${UPSTREAM_REPO}.git}" 2>/dev/null || true
git fetch --quiet --no-tags origin "+refs/heads/*:refs/remotes/origin/*"
git fetch --quiet --no-tags upstream "+refs/heads/${BASE}:refs/remotes/upstream/${BASE}"

PUSH_HINT='If the push was refused because the merge touches `.github/workflows`, add a `SYNC_TOKEN` secret (see FORK.md): the built-in token may not change workflow files.'
problems=0

# Opens (or comments on) the sync-conflict issue with this exact title.
report() {
  local title="$1" body="$2" number
  problems=$((problems + 1))
  echo "::warning::${title}"
  number=$(gh issue list --label sync-conflict --state open --limit 100 --json number,title \
    --jq ".[] | select(.title == \"${title}\") | .number" | head -n1)
  body="${body}

Sync run: ${RUN_URL}"
  if [ -n "$number" ]; then
    gh issue comment "$number" --body "Still failing.

${body}"
  else
    gh issue create --title "$title" --label sync-conflict --body "$body"
  fi
}

# Closes the sync-conflict issue with this title, if one is open.
resolved() {
  local title="$1" number
  number=$(gh issue list --label sync-conflict --state open --limit 100 --json number,title \
    --jq ".[] | select(.title == \"${title}\") | .number" | head -n1)
  if [ -n "$number" ]; then
    gh issue close "$number" --comment "Resolved: the sync run ${RUN_URL} merged this cleanly."
  fi
}

conflict_body() {
  local into="$1" from="$2" files="$3"
  case "$from" in upstream/*) ;; *) from="origin/${from}" ;; esac
  cat <<EOF
Merging \`${from}\` into \`${into}\` conflicts, so the sync skipped it. Everything else was still synced.

Conflicting files:
\`\`\`
${files}
\`\`\`

To fix it on your computer:
\`\`\`bash
git fetch origin
git fetch upstream
git switch ${into}
git pull
git merge ${from}
# fix the files above, then
git add -A
git commit
git push
\`\`\`
This issue closes itself on the next sync once the merge goes through.
EOF
}

# Merges $2 into the checked-out branch $1 and pushes. Returns non-zero if it did not happen.
merge_and_push() {
  local into="$1" from="$2" title="Sync conflict: ${2#origin/} into ${1}"
  if git merge-base --is-ancestor "$from" HEAD; then
    resolved "$title"
    return 0
  fi
  if ! git merge --quiet --no-edit "$from"; then
    local files
    files=$(git diff --name-only --diff-filter=U)
    git merge --abort
    report "$title" "$(conflict_body "$into" "${from#origin/}" "$files")"
    return 1
  fi
  if ! git push --quiet origin "HEAD:refs/heads/${into}"; then
    git reset --quiet --hard "HEAD@{1}"
    report "Sync push refused: ${into}" "Could not push the merge of \`${from}\` into \`${into}\`. ${PUSH_HINT}"
    return 1
  fi
  resolved "$title"
  resolved "Sync push refused: ${into}"
  echo "Merged ${from} into ${into}"
}

# 1. master mirrors the main project.
if git merge-base --is-ancestor "origin/${BASE}" "upstream/${BASE}"; then
  if [ "$(git rev-parse "origin/${BASE}")" != "$(git rev-parse "upstream/${BASE}")" ]; then
    if git push --quiet origin "upstream/${BASE}:refs/heads/${BASE}"; then
      echo "Updated ${BASE} to $(git rev-parse --short "upstream/${BASE}")"
      resolved "Sync push refused: ${BASE}"
    else
      report "Sync push refused: ${BASE}" "Could not update \`${BASE}\` from ${UPSTREAM_REPO}. ${PUSH_HINT}"
    fi
  fi
  resolved "Sync: ${BASE} has diverged from ${UPSTREAM_REPO}"
else
  report "Sync: ${BASE} has diverged from ${UPSTREAM_REPO}" \
    "\`${BASE}\` in this fork has commits that are not in ${UPSTREAM_REPO}. \`${BASE}\` must stay an exact copy: move those commits to a \`${PREFIX}\` branch, then reset \`${BASE}\` to \`upstream/${BASE}\`."
fi

# 2. Each change branch takes in the main project's latest master.
changes=$(git for-each-ref --format='%(refname:strip=3)' "refs/remotes/origin/${PREFIX}")
for branch in $changes; do
  git checkout --quiet -B "$branch" "origin/${branch}"
  merge_and_push "$branch" "upstream/${BASE}" || git checkout --quiet -B "$branch" "origin/${branch}"
done

# 2b. A change the main project has taken in (its pull request merged, squashed or not, or the same
# code arriving another way) adds nothing to master any more: retire it. Its fork issue is labelled
# upstreamed and closed, and its branch deleted: nothing is lost, its commits stay in custom's
# history and master has the code. A branch with no commits of its own yet (just cut) is left alone.
master_tree=$(git rev-parse "upstream/${BASE}^{tree}")
owner="${GITHUB_REPOSITORY%%/*}"
kept=""
for branch in $changes; do
  issue=$(echo "$branch" | sed -nE "s#^${PREFIX}([0-9]+)-.*#\1#p")
  own=$(git rev-list --no-merges --count "upstream/${BASE}..${branch}")
  merged=$(git merge-tree --write-tree "upstream/${BASE}" "$branch" 2>/dev/null | head -n1)
  if [ "$own" -gt 0 ] && [ "$merged" = "$master_tree" ]; then
    if git push --quiet origin --delete "$branch"; then
      echo "Retired ${branch}: the main project has it"
      if [ -n "$issue" ]; then
        gh issue comment "$issue" --body "The main project now has this change: \`${branch}\` adds nothing to its \`${BASE}\`, so the sync deleted the branch and closed this issue. The change stays in \`${INTEGRATION}\` through \`${BASE}\`.

Sync run: ${RUN_URL}" || true
        gh issue edit "$issue" --add-label upstreamed || true
        gh issue close "$issue" || true
      fi
      continue
    fi
  fi
  # Merged in the main project but not as it is here (changed in review, or done another way).
  # Which version custom should keep is a person's call: report it, keep the branch.
  pr=$(gh api "repos/${UPSTREAM_REPO}/pulls?head=${owner}:${branch}&state=closed" --jq '[.[] | select(.merged_at)][0].html_url // empty' 2>/dev/null || true)
  if [ -n "$pr" ]; then
    report "Upstreamed with changes: ${branch}" "The main project merged this change (${pr}), but its \`${BASE}\` differs from \`${branch}\`: the maintainer changed it, or it went in another way. \`${INTEGRATION}\` still has this fork's version wherever they differ.

To keep the main project's version, take this fork's version out of \`${INTEGRATION}\` and retire the branch (FORK-AGENTS.md, *When the main project has a change*):
\`\`\`bash
git fetch origin
git switch ${INTEGRATION} && git pull
git diff origin/${BASE}...origin/${branch} | git apply -R --3way   # this fork's change, undone
# check, test, commit, push; then delete origin/${branch} and close #${issue}
\`\`\`"
  fi
  kept="${kept} ${branch}"
done
changes=$kept

# 3. custom = master + every change branch.
git checkout --quiet -B "$INTEGRATION" "origin/${INTEGRATION}"
merge_and_push "$INTEGRATION" "upstream/${BASE}"
for branch in $changes; do
  merge_and_push "$INTEGRATION" "$branch"
done

echo "Done with ${problems} problem(s)."
