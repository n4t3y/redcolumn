# Working on this fork: the process for agents

How changes are made in this fork, from the user's report to a release they can test and a pull
request to the main project. Read [FORK.md](FORK.md) (branches, workflows, labels) and
[AGENTS.md](AGENTS.md) (the main project's rules) first; this file adds the steps around them.

Like FORK.md, this file exists only on `custom`. Never copy it, FORK.md or the `fork-*` workflows
into a `change/*` branch.

## Ground rules

- **Client data stays out.** The repository is public. Files the user uploads (Revu tool sets, PDFs,
  exports) are client data: read them only in the session's scratchpad, never commit them, and keep
  their names, project names, company names, drawing numbers and paths out of code, tests, commit
  messages, issues and PR text. Describe what you learned from them in general terms ("a tool set
  whose grille symbols...") and test with made-up fixtures. `pnpm check:client-data` before every
  push.
- **One change, one issue, one branch.** Each fix or feature the user asks for gets its own fork
  issue and `change/<issue>-<slug>` branch. Do not fold an unrelated fix into a branch because you
  are already there.
- **Never push** to `master`, never use `pull_request_target`, never push scratch branches (a local
  merge made only for testing: delete it, or `git checkout --detach`, rather than push it).
- **Outward actions are the user's.** Opening issues or pull requests in the main project, and
  commenting there, are done by the user (or by you only when they ask in so many words). Prepare
  the text; they send it.
- **Find the root cause.** When a fix works around a missing capability (approximating a shape
  redcolumn cannot draw, rasterizing something vector, widening a tolerance), say so to the user and
  offer the core fix as its own issue. The user has asked for this explicitly before: a workaround
  presented as a fix costs a second round trip. When the core fix lands, cut its branch from the
  workaround's (so they go upstream as one PR), say on the old issue that it is superseded, and
  tell the user to close it: a closed issue drops out of the *What's new* card.

## 1. Open the fork issue

```bash
gh api repos/<fork>/issues -f title="<Title>" -f body="<body>" -f "labels[]=fork-change" -f "labels[]=CUSTOM"
```

- `fork-change` makes the *Fork change* workflow cut the branch from `master` and comment its name.
  `CUSTOM` marks it as this fork's own change.
- Body: the problem as a user sees it, the cause once known, the fix, and **Acceptance** (checkable
  items, tests included). Name files and keys (`/Rotation`, `importAnnotations`), not the user's
  data.
- If the change needs another unmerged change first, say so in a comment ("Builds on #9 ...") and
  cut its branch from that change's branch instead of `master` (the workflow cannot: create it
  yourself, step 2). It then goes upstream after that change.

## 2. The branch

The workflow's name: the title lowercased, non-alphanumerics as `-`, cut to 40 characters,
trailing `-` removed.

```bash
slug() { echo "$1" | tr 'A-Z' 'a-z' | sed -E 's/[^a-z0-9]+/-/g' | cut -c1-40 | sed -E 's/-+$//'; }
git fetch origin
git switch -c "change/<n>-$(slug '<Title>')" origin/master    # or origin/change/<dependency>
```

The workflow skips a branch that already exists, so creating it yourself with the same name is safe.

## 3. Investigate with the real data, in the scratchpad

- Keep analysis scripts (dumps of a tool set's dictionaries, survey scripts) in the scratchpad and
  import the package sources by absolute path:
  `node --experimental-strip-types --import ./test/resolve-ts.mjs <script>` from `packages/markup`.
- Check a theory against the data before coding it. Examples that settled questions here: a turned
  polygon's points turned about its `/Rect`'s middle fit the `/Rect` with equal padding on every
  side; a text box's width was exactly its words' Helvetica width plus 2 pt.
- To see what the app draws, render it: a temporary Playwright spec in `e2e/specs/zz-*.spec.ts`
  that opens `plan.pdf`, places markups through `window.__nb.tools.placeTemplate(...)`, zooms with
  `window.__nb.viewer.zoomToRect(...)` and screenshots a clip into the scratchpad. Delete the spec
  and `e2e/test-results` afterwards; never commit it.

## 4. Tests

Follow AGENTS.md's rules, and in particular:

- **See every new test fail without the change.** Remove only the source change and keep the test:
  `git stash push <source files>` (not the test file), or stub the new function to a no-op. A test
  file that fails because an export is missing proves nothing. Tell the user (and later the PR) that
  you saw it fail.
- **Expected values are worked out by hand** in a comment beside them (turn a point by hand, add up
  the font widths), never pasted from output.
- **Markup import/export changes** (see [packages/markup/AGENTS.md](packages/markup/AGENTS.md)):
  a round trip (export, reload with pdf-lib, re-import), an unchanged imported markup written back
  exactly (compare the annotation dictionaries' `toString()`), and `assertValidPdf` on every
  written file. Install qpdf so that check runs instead of skipping:
  `apt-get install -y qpdf`, and run with `REQUIRE_QPDF_TESTS=1`.
- **Interface behaviour** gets an e2e test in `e2e/specs/` (new commands also need their
  `e2e/coverage.ts` entry).
- Tests live directly in `src/` (the package globs are not recursive); `node scripts/check-test-files.mjs`.

## 5. Verify

```bash
(cd packages/markup && npx tsc -p . --noEmit && REQUIRE_QPDF_TESTS=1 pnpm -s test)
(cd apps/web && npx tsc -p . --noEmit && pnpm -s test)
node scripts/check-client-data.mjs && node scripts/check-test-files.mjs && node scripts/check-e2e-coverage.mjs
pnpm i18n:check
pnpm --filter @nb/e2e exec playwright test --project=web --trace off <related specs>
```

- `pnpm verify:fast` runs the first three lines; use it when you can.
- The project wants Node 24. If the machine has another version, run the affected tests once with
  `npx -y node@24 --test ...` as well.
- To test a branch without leaving `custom`, use a worktree in the scratchpad, give it
  `node_modules` with `.github/fork/worktree-modules.sh <main checkout> <worktree>` (plain symlinks
  would test the main checkout's `@nb/*` packages, not the worktree's), and set
  `pnpm_config_verify_deps_before_run=false` (otherwise pnpm tries to reinstall and fails without a
  terminal). Remove it afterwards: `git worktree remove --force <dir>`.
- When the main project changes `pnpm-lock.yaml` (a new release often does), run
  `pnpm install --frozen-lockfile` before testing, or tools fail with missing modules.
- If Playwright says its browser is missing after the main project upgraded it, the machine's browser
  is an older build: link it under the name asked for (for example
  `ln -s /opt/pw-browsers/chromium_headless_shell-1243 /opt/pw-browsers/chromium_headless_shell-1255`,
  and the same for `chromium-*`). Never `playwright install`.
- An e2e failure: run that test alone on `origin/master` (`git checkout --detach origin/master`).
  If it fails there too it is not yours; say so, with the test's name. A failure that passes when
  rerun alone is flakiness under load: rerun it twice before calling it that.

## 6. Commit and push the change branch

- Message: what changed and why, for a reader of the main project; end with `Refs #<n>` and the
  attribution trailers the session asks for.
- `git push -u origin <branch>` (retry network failures with backoff).

## 7. Bring it into `custom` and watch the release

The *Fork sync* workflow merges `change/*` branches into `custom` every 6 hours; do it now so the
user can test:

```bash
git switch custom && git pull
git merge --no-ff <branch> -m "Merge change/<n>: <what> (Refs #<n>)"
# rerun the tests on custom: other changes are in it too
git push origin custom
```

Every push to `custom` starts *Fork build*, which publishes a release named
`redcolumn custom <version> (<sha12>)` (15 to 20 minutes). Watch for it in the background, never
with a foreground `sleep`:

```bash
for i in $(seq 1 80); do
  r=$(gh api "repos/<fork>/releases?per_page=1" --jq '.[0].name')
  case "$r" in *<sha8>*) echo "RELEASED: $r"; exit 0;; esac
  f=$(gh api "repos/<fork>/issues?state=open&per_page=5" --jq '.[] | select(.title|test("Fork build failed")) | .html_url')
  [ -n "$f" ] && { echo "FAILED: $f"; exit 1; }
  sleep 30
done
```

Then tell the user the version, what to try, and what you could not check yourself (for example
how Revu shows a file: they test that). The start screen's *What's new* card lists every change in
the build that the main project does not have yet, by issue title, so keep titles readable. A
closed issue is left off (that is how a superseded change is hidden), and so is a branch with no
commits of its own yet.

Versions: the main project's major.minor, then its patch followed by a five-digit build number
(main 0.2.1, build 1: `0.2.100001`). On a main `.0` version the real version loses the leading
zeros (`0.2.3`) and the release title and card show it padded (`0.2.000003`); see FORK.md. Do not
describe a build to the user as `0.2.3`: they read it as main 0.2.3.

## 8. When the sync reports a conflict

The sync skips a merge that conflicts and opens a `sync-conflict` issue (the label must exist on the
fork). A conflict between `master` and a change branch is fixed on that branch:

```bash
git switch <branch> && git merge origin/master   # resolve: keep both sides' intent
# test as in step 5, then
git push origin <branch>
```

Then merge `origin/master` and the fixed branch into `custom` the same way. Read both sides of each
conflict: two unrelated additions in the same place usually both stay.

- A main project release usually conflicts with several branches at once, and `custom` then keeps
  the old main version: the What's new list shrinks and the version does not move. Fix every
  conflicting branch, then merge each fixed branch into `custom` (it brings `master` with it).
- Also look for conflicts git does not report: a new test from the main project that fails once a
  change is in (moved markups now snap, so a main test's short drag snapped). Adjust the test's
  input, not its expected values, and say so in that change's PR upstream.
- If the main project merged the change itself (with others, or squashed), take its side of every
  conflict: the branch then adds nothing and the sync retires it.
- The workflows set `GH_REPO` to the fork: without it, `gh` in a checkout with an `upstream`
  remote acts on the main project. Keep it when editing them.

## 9. Sending changes upstream

The order that worked (turnable arcs, fork #10 to #12, main project #592 and #593):

1. **Read the main project's rules for the change**: CONTRIBUTING.md, AGENTS.md, the scoped
   AGENTS.md for the area, the PR template. Note what it needs: an agreed issue first (anything
   more than a small fix, and always a change to what is saved in PDFs, XFDF, FDF or Bluebeam files),
   screenshots for interface changes, tests that failed before a fix.
2. **Fill the gaps** the rules show (a missing `assertValidPdf`, an unchanged-markup round trip) on
   the change branch, and merge it into `custom` as usual.
3. **Shape the branches into PRs.**
   - A change that only replaces an earlier one's workaround goes up *with* it as one PR (the
     maintainer should not review code that is then removed).
   - One commit per PR, with no fork issue numbers in it (`Refs #11` would link the wrong
     issue upstream). Squash: `git reset --soft origin/master`, commit with a clean message, check
     the tree is identical to before (`git rev-parse HEAD^{tree}`), `git push --force-with-lease`.
   - Rewriting a branch that is already in `custom` makes the next merge duplicate or conflict.
     Record the new commit as merged without changing files:
     `git merge -s ours --no-ff origin/<branch>` on `custom` (check the tree is unchanged), then
     confirm every line of the branch is in `custom`:
     `git diff -U0 origin/master origin/<branch> | git apply --check -R --unidiff-zero`.
   - Two PRs that edit neighbouring lines conflict with each other upstream. Merge them onto
     `origin/master` in both orders in a throwaway branch; if either conflicts, move one change's
     code a few lines away.
4. **Run the full web e2e suite** once on `origin/master` with the PR branches merged in (a
   detached throwaway merge, `pnpm e2e:web -- --trace off`, in the background, about 30 minutes),
   and check any failure on plain `origin/master`. Run it in the main checkout (`git checkout
   --detach <merge>`, then back to `custom`), not a worktree: there the dev server will not serve
   the linked packages' WebAssembly (sqlite) and dozens of tests fail on `wasm streaming compile
   failed`. Unit tests are fine in a worktree.
5. **Screenshots** for interface changes, with a temporary spec as in step 3, before and after.
6. **Draft the main project's issue and the PR bodies** in the scratchpad (the issue in its
   *Contributor-ready task* fields; the PR in its template's headings), and send the file and the
   screenshots to the user with the session's file-sending tool (the scratchpad is not visible to
   them otherwise, and is cleared when the session ends). In *Tried by hand* write only what the
   user says they tried. Say the PR was written with an AI agent and what was checked.
7. **The user opens the issue upstream** and sends you its number; put it in the drafts and in the
   commit (`Closes #<n>`, see step 3). The main project's rules ask for agreement on an issue before
   a saved-file format change, but its maintainer has said he prefers the PR sent anyway, to decide
   on there (December 2026): so do not wait, and instead call the saved-file change out plainly in
   the PR's checklist and *What changed*.
8. **The user adds `ready-for-upstream`** to the fork issue. The workflow refuses a branch that is
   behind the main project: merge `origin/master` into it first (step 8 above), not a rebase.
9. **The user opens the PR** from the workflow's link (a draft until CI is green), pastes the body
   and attaches the screenshots. On the PR page:
   - checks *Expected — Waiting for status to be reported*: the main project has to approve
     workflow runs from a fork; the user asks the maintainer in a comment.
   - *This branch is out-of-date*: **Update branch** (merge), not *Update with rebase*, so the
     fork's `custom` keeps merging cleanly.
10. After the main project merges it, the next *Fork sync* retires the branch: a branch that adds
    nothing to `master` is deleted and its issue labelled `upstreamed` and closed. Check that it
    happened. A change that went upstream *with* an earlier one (#13 with #18) retires together
    with it; close the earlier issue if it is still open.

## When the main project has a change

- **Merged as it is here:** retired by the sync (step 9.10). Nothing to do in `custom`.
- **Merged with changes, or built by the main project on its own:** the branch still differs from
  `master`, so `custom` keeps the fork's version where they differ. The sync reports *Upstreamed
  with changes* for a merged PR; for a feature built independently, compare by hand. Show the
  user both versions and let them choose. To take the main project's, undo the fork's change on
  `custom` and retire the branch:

  ```bash
  git switch custom && git pull
  git diff origin/master...origin/<branch> | git apply -R --3way   # the change's own diff, undone
  # test as in step 5, commit "Drop change #<n>: the main project has it as #<upstream PR>", push
  git push origin --delete <branch>
  ```

  Then close the fork issue with the `upstreamed` label. Never `git revert` a single merge of
  the branch: the sync merges it into `custom` again whenever it changes.

## Reporting to the user

Plain language, the user is not reading the diff: what was wrong as they saw it, what changed, what
was tested and what was not, the release version, and anything they must decide. Name a file in
the scratchpad by its full absolute path. Use full URLs for issues and PRs in another repository
(`owner/repo#123` at the least).
