# Shelfkeeper (extension-publisher): one entry point for people, agents and CI. `just` lists the recipes.

set positional-arguments := true
set quiet := true

# List the recipes
[group('help')]
default:
    just --list

# The full gate: every hook on every file (the same as CI)
[group('quality')]
q-check:
    prek run --all-files

# Quick checks on the changed files while editing
[group('quality')]
q-fast:
    prek run
