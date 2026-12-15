#!/usr/bin/env bash
# Fork only. Prints, as Markdown, which of this fork's changes the main project now has: the
# change issues Fork sync retired (labelled upstreamed and closed) since <since>, and the open
# "Upstreamed with changes" reports, where the main project merged a change in another form and a
# person must choose which version custom keeps. Prints nothing if there are neither.
# Used with main-changes.sh by .github/workflows/fork-build.yml for the "Main project updates" issue.
#
#   upstreamed.sh <since>     # ISO 8601 time, e.g. the previous release's created_at
set -euo pipefail

since="$1"
repo="${GH_REPO:-${GITHUB_REPOSITORY:?}}"

retired=$(gh api "repos/${repo}/issues?labels=upstreamed&state=closed&sort=updated&direction=desc&per_page=100" \
  --jq ".[] | select(.pull_request == null and .closed_at >= \"${since}\") | \"- #\(.number) \(.title)\"")
changed=$(gh api "repos/${repo}/issues?labels=sync-conflict&state=open&per_page=100" \
  --jq '.[] | select(.title | startswith("Upstreamed with changes:")) | "- #\(.number) \(.title | sub("^Upstreamed with changes: "; ""))"')

if [ -n "$retired" ]; then
  echo "**Now in the main project, taken out of custom's own changes:**"
  echo "$retired"
  echo
  echo "Nothing to do: the main project's code is the same, so custom now gets these from it, and the sync deleted their branches."
  echo
fi
if [ -n "$changed" ]; then
  echo "**In the main project in a different form: choose which version to keep:**"
  echo "$changed"
  echo
  echo "custom still uses this fork's version where the two differ. Each issue has the commands to switch to the main project's version and drop this fork's."
  echo
fi
