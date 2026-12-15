# How this fork works

This is a personal fork of [ColbyGallagher/redcolumn](https://github.com/ColbyGallagher/redcolumn)
(the *main project*). It keeps my own changes on top of the main project, takes in the main project's
updates automatically, and keeps each change ready to send back as its own pull request.

This file, [FORK-AGENTS.md](FORK-AGENTS.md) and the `fork-*` workflows exist only on the `custom`
branch. They are never part of a change sent upstream.

**Agents:** follow [FORK-AGENTS.md](FORK-AGENTS.md), the step-by-step process for a change here, from
the fork issue to a tested release and a pull request to the main project.

## Branches

| Branch | What it is | Edit it? |
|---|---|---|
| `master` | An exact copy of the main project's `master`. | Never. The sync overwrites it. |
| `change/<issue>-<title>` | One change, started from `master`. One per issue. | Yes: this is where you work. |
| `custom` | `master` + every `change/*` branch merged together. The default branch: the version to run and use. | Only to fix a merge conflict. |

Each change starts from the main project's code, not from `custom`. That keeps each change on its
own: a pull request to the main project contains only that change, not your other changes.

## Making a change

1. **Open an issue** with the *Fork change* template (Issues → New issue). Describe one change.
2. The **Fork change** workflow creates `change/<number>-<title>` from `master` and comments with
   the branch name.
3. Work on that branch, and only on that change:
   ```bash
   git fetch origin
   git switch change/12-bigger-snap-radius
   # edit, test (pnpm verify:fast), commit with "Refs #12"
   git push
   ```
4. The **Fork sync** workflow merges it into `custom`. It runs every 6 hours. To run it right away,
   use Actions → Fork sync → Run workflow, or:
   ```bash
   gh workflow run fork-sync.yml
   ```

If one change needs another change first, say so in the issue and send them upstream in that order.

## Using your version (Windows)

The **Fork build** workflow builds a Windows installer of `custom` and publishes it as a
[release of this fork](../../releases). It runs after every push to `custom` and after every
**Fork sync** that brings in something new, so a release follows each of your changes and each
update from the main project. A build takes about 15–20 minutes. To start one by hand: Actions →
Fork build → Run workflow.

**Install it once:** download `redcolumn-custom-Setup.exe` from the newest release and run it. It
is unsigned, so Windows SmartScreen warns: **More info → Run anyway**.

**After that it updates itself.** Like the official app, it checks for a newer release each time
it starts, downloads it in the background and installs it when you quit (or straight away, from
Update in the redcolumn menu). It checks this fork's releases, never the main project's, so an
official release can never replace your changes.

It installs as **redcolumn custom**, with **CUSTOM** at the top of its window: a separate app beside
the official redcolumn, with its own settings and recent files.

Its version is the main project's, with this fork's build number for that version folded into the
last part as five digits: main project 0.2.1, build 52 → **0.2.100052**. The build number starts
again at 1 when the main project's version changes (0.2.2 → **0.2.200001**), so the version shows
which main project release it is built on, and every build is still newer than the one before. On a
main version ending in .0 the version itself drops the leading zeros (0.2.0, build 1 → 0.2.1), since
versions cannot start a part with 0; the release title and the What's new card show it padded, as
**0.2.000001**, so it is not mistaken for main 0.2.1. Up to 0.2.0 the build had four digits (0.1.250139). The newest
five releases are kept.

The start screen's **What's new** card lists the release you're running first: its version, and
every change it makes to the main project, by issue title (each `change/*` branch that is in the
build and not yet in the main project). That's what you're testing in it. The main project's own
release notes follow below it.

## When the main project updates

**Fork sync** runs every 6 hours, and after every push to `custom`:

1. It fast-forwards `master` to the main project's `master`.
2. It merges `master` into every `change/*` branch, so each one stays up to date for a PR.
3. It retires any change the main project now has (see below).
4. It merges `master` and every remaining `change/*` branch into `custom`.

The **Fork build** that follows publishes a new release, so your installed app updates even though
you changed nothing. Its release notes list the main project's commits under **From the main
project**, and the build comments on the open **Main project updates** issue (label `main-update`),
mentioning you, so GitHub notifies you by email or in the app. The comment also says which of your
changes the main project now has: those the sync retired (nothing to do), those it merged in another
form (choose which version to keep), and your open changes whose files its new commits edit (check
whether it now does the same thing; if so, drop yours as below). A build with only your own changes
says nothing there. Unsubscribe from that issue to stop the notices.

If a merge conflicts, it is skipped, never forced, and everything else is still synced. An issue
labelled **sync-conflict** names the branch, the files and the commands to fix it. After you push
the fix, the next sync closes that issue.

To fix a conflict on your computer you need the main project as a remote, once:

```bash
git remote add upstream https://github.com/ColbyGallagher/redcolumn.git
```

## Sending a change back to the main project

1. Add the **ready-for-upstream** label to the change's issue.
2. The workflow checks that the branch is up to date with the main project and has commits, then
   comments with a link that opens a pull request to the main project, plus the main project's
   checklist.
3. Read [CONTRIBUTING.md](CONTRIBUTING.md) first. Anything bigger than a small fix needs an agreed issue in the
   main project before the PR. The *Fork change* issue has the same fields as the main project's
   template, so you can copy it across.
4. After the main project merges it, the sync takes care of the rest (next section).

## What is in the main project, and what is only here

- **Only here:** every open `change/*` branch. The start screen's *What's new* card lists them, by
  issue title: the changes in your build that the main project does not have. A change whose issue
  is closed (superseded, or dropped) is left off the card.
- **In the main project:** a change whose code `master` already has adds nothing to it any more,
  however the main project merged it (squashed, merged or rewritten to the same code). The sync
  checks every branch for this: it deletes such a branch, labels its issue **upstreamed** and closes
  it, with a comment. Nothing needs removing from `custom`, which has the same code through
  `master`, so nothing is doubled up.
- **Merged, but changed:** when the main project merged the change's pull request with edits (or
  wrote its own version), the branch still differs from `master`, and `custom` keeps this fork's
  version wherever the two differ. The sync opens a **sync-conflict** issue, *Upstreamed with
  changes*, with the commands to switch `custom` to the main project's version; a person decides.
- A feature the main project builds on its own, with no pull request from here, cannot be spotted
  automatically: if it does what one of your changes does, drop your change as below.

To **drop** a change (no longer wanted, or replaced by the main project's version), undo its own
changes on `custom`, then delete its branch and close its issue:

```bash
git switch custom
git pull
git diff origin/master...origin/change/<n>-<slug> | git apply -R --3way
# check and test, then
git commit -am "Drop change #<n>: <why>"
git push
git push origin --delete change/<n>-<slug>
```

(`git revert` of one merge commit is not enough: the sync merges each branch into `custom` again
every time it changes.)

## Labels

| Label | Meaning |
|---|---|
| `fork-change` | An issue for one change. Creates its branch. |
| `ready-for-upstream` | The change is ready to send to the main project. |
| `sync-conflict` | Opened by the sync when a merge needs a person. |
| `upstreamed` | The main project has the change (set by the sync, which also closes the issue). |
| `main-update` | The issue where each build that takes in the main project's changes is reported. |

## One-time setup

- **Actions** must be enabled on the fork (Actions tab → enable), for *Fork sync* and *Fork change*.
- **Disable the main project's workflows** in the fork: *CI*, *CodeQL* and *Scorecard* (Actions tab →
  the workflow → "…" → Disable workflow). Otherwise every sync push runs the main project's full CI
  here, and any failure on the main project's side emails you. Your changes still get that CI when
  you open a pull request to the main project, because it runs there. Before that, check them with
  `pnpm verify:fast`.
- **Workflow file updates**: the built-in token cannot push commits that change `.github/workflows`.
  When the main project changes its workflows, the sync opens a *Sync push refused* issue. To let it
  handle those itself, create a fine-grained personal access token for this repository only, with
  **Contents: read and write** and **Workflows: read and write**. Save it as the repository secret
  `SYNC_TOKEN` (Settings → Secrets and variables → Actions).
