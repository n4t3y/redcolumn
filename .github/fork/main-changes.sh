#!/usr/bin/env bash
# Fork only. Prints, as Markdown, what the main project changed between two builds of `custom`:
# the main project's commits that build <to> has and build <from> did not. Prints nothing when the
# main project's code is the same in both (the build only has changes made in this fork).
# Used by .github/workflows/fork-build.yml for the release notes and the "Main project updates" issue.
#
#   main-changes.sh <from> <to>     # commits or tags; master must be fetched as origin/master
set -euo pipefail

from="$1" to="$2"
UPSTREAM_REPO="${UPSTREAM_REPO:-ColbyGallagher/redcolumn}"
MAX="${MAX_COMMITS:-40}"
url="https://github.com/${UPSTREAM_REPO}"

# custom merges master in, so its newest master ancestor is the main project code it was built on.
old=$(git merge-base "$from" origin/master)
new=$(git merge-base "$to" origin/master)
[ "$old" != "$new" ] || exit 0
git merge-base --is-ancestor "$old" "$new" || exit 0

count=$(git rev-list --count --no-merges "$old..$new")
[ "$count" -gt 0 ] || exit 0

version() { git show "$1:apps/desktop/package.json" 2>/dev/null | sed -nE 's/^  "version": "([^"]+)".*/\1/p'; }
v_old=$(version "$old") v_new=$(version "$new")

commits="${count} commit"; [ "$count" -eq 1 ] || commits="${commits}s"
if [ -n "$v_new" ] && [ "$v_old" != "$v_new" ]; then
  echo "The main project released **${v_new}** (was ${v_old}). This build takes in ${commits} from it:"
else
  echo "This build takes in ${commits} from the main project (still version ${v_new:-unknown}):"
fi
echo
# One line per commit, linked to the main project. "#123" in a subject is a main project PR, so it is
# written owner/repo#123 (bare, GitHub would link this fork's #123), and "@name" is broken up so
# that nobody is mentioned.
git log --no-merges --format='%H%x09%s' "$old..$new" | head -n "$MAX" |
  while IFS=$'\t' read -r sha subject; do
    subject=$(printf '%s' "$subject" | sed -E "s~(^|[^A-Za-z0-9/_-])#([0-9]+)~\1${UPSTREAM_REPO}#\2~g; s~@~@\xE2\x81\xA0~g")
    echo "- [\`${sha:0:7}\`](${url}/commit/${sha}) ${subject}"
  done
[ "$count" -le "$MAX" ] || echo "- … and $((count - MAX)) more"
echo
echo "All of them: ${url}/compare/${old:0:12}...${new:0:12}"

# The sync only spots a change the main project took in as the same code. One it built its own way
# shows up here instead: its new commits touch the same files as one of this fork's open changes.
# Translation catalogs are left out: nearly every change edits them.
main_files=$(git diff --name-only "$old" "$new" | grep -v '^packages/i18n/catalogs/' | sort -u || true)
repo="${GH_REPO:-${GITHUB_REPOSITORY:-}}"
overlaps=""
for ref in $(git for-each-ref --format='%(refname:strip=2)' 'refs/remotes/origin/change/'); do
  shared=$(comm -12 <(echo "$main_files") <(git diff --name-only "origin/master...${ref}" | sort -u) | grep -v '^$' || true)
  [ -n "$shared" ] || continue
  branch=${ref#origin/} n=$(echo "$ref" | sed -nE 's#^origin/change/([0-9]+)-.*#\1#p')
  title=""
  if [ -n "$n" ] && [ -n "$repo" ]; then
    issue=$(gh api "repos/${repo}/issues/${n}" --jq '[.state, .title] | @tsv' 2>/dev/null || true)
    # A closed issue is fork-only, superseded or folded into another change: not listed.
    [ "${issue%%$'\t'*}" != closed ] || continue
    title=${issue#*$'\t'}
  fi
  label="${n:+#${n} }${title:-${branch}}"
  overlaps="${overlaps}- ${label}: $(echo "$shared" | head -n 5 | sed 's/.*/`&`/' | paste -sd, - | sed 's/,/, /g')$( [ "$(echo "$shared" | wc -l)" -le 5 ] || echo ", …")
"
done
if [ -n "$overlaps" ]; then
  echo
  echo "**May overlap your changes:** these new commits edit the same files as:"
  printf '%s' "$overlaps"
  echo
  echo "Usually that is unrelated work nearby, but check whether the main project now does the same thing itself; if it does, drop this fork's change (FORK.md, *To drop a change*)."
fi
