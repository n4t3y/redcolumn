#!/usr/bin/env bash
# For agents testing a branch in a worktree without leaving the main checkout (FORK-AGENTS.md, step 5):
#   .github/fork/worktree-modules.sh <main checkout> <worktree>
# Gives every workspace folder of the worktree a node_modules whose packages are links into the main
# checkout's, except the workspace's own @nb/* packages, which point at the worktree's sources (a plain
# symlinked node_modules would test the main checkout's packages instead). Run `pnpm install
# --frozen-lockfile` in the main checkout first if the branch's pnpm-lock.yaml differs.
set -euo pipefail
M=$(cd "$1" && pwd); W=$(cd "$2" && pwd)
cd "$M"
for d in . apps/* packages/* e2e; do
  [ -d "$M/$d/node_modules" ] && [ -d "$W/$d" ] || continue
  rm -rf "$W/$d/node_modules"; mkdir -p "$W/$d/node_modules"
  for e in "$M/$d/node_modules"/* "$M/$d/node_modules"/.[!.]*; do
    [ -e "$e" ] || [ -L "$e" ] || continue
    n=$(basename "$e"); [ "$n" = "@nb" ] && continue
    ln -s "$e" "$W/$d/node_modules/$n"
  done
  if [ -d "$M/$d/node_modules/@nb" ]; then
    mkdir -p "$W/$d/node_modules/@nb"
    for e in "$M/$d/node_modules/@nb"/*; do
      t=$(readlink -f "$e"); ln -s "$W/${t#"$M"/}" "$W/$d/node_modules/@nb/$(basename "$e")"
    done
  fi
done
