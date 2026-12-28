---
kind: plan
scope: materia
status: draft
confidence: medium
version: '1.1'
created: 2026-12-28
updated: 2026-12-28
last-reviewed: 2026-12-28
owners:
  - Mark Stega
open-questions: []
blocked-on: null
related: []
tags:
  - toolchain
  - bootstrap
  - documentation
  - agents
---

# materia-baseline

**One repository holds what every Materia repository shares, and each repository commits an exact copy of one
release.** Today these files live in Chameleon, and ChamTerm copied or retyped what it needed. Its copy of
`toolchain.jsonc` was out of date within a month. This plan replaces ChamTerm's `docs/plans/chameleon-environment.md`.

## Table of Contents

- [Requirements](#requirements)
- [Design](#design)
- [Dependency updates](#dependency-updates)
- [Phases](#phases)
- [Risks](#risks)
- [Change Log](#change-log)

## Requirements

- [ ] **Public and MIT** (Mark and Simon), so that public repositories and their outside contributors can use it.
- [ ] **Not tied to Chameleon** (Mark), although Chameleon is where the content starts.
- [ ] **Releases are tagged** as Chameleon's are (Mark): `1.0.0-preview.1`, then `1.0.0`, `1.1.0` and so on. A change is
  a new tag, never a change under an existing one.
- [ ] **The copy is tracked** (Mark): each repository commits `materia-baseline/`. A clone, a CI job and a worktree
  need no fetch step, and an update is a diff that can be reviewed.
- [ ] **The copy is exact.** Its manifest holds the release and a hash of every file, and a check fails when one
  differs. A fix is made here and released.
- [ ] **A repository adds to the baseline in its own files:** its own agent rules, guides and setup steps.
- [ ] **No private history or details.** The content starts as a snapshot, and is scanned for secrets and private
  details before each release.

**What it holds first:**

- [ ] The toolchain: `toolchain.jsonc`, the bootstrap, the startup and verify scripts, and the pages describing them.
- [ ] The common documentation guides.
- [ ] The agent rules every repository's `CLAUDE.md` needs.
- [ ] The tool that copies, checks and updates the baseline.

## Design

- **The copy tool is a small Bun script** (Mark). A trial on 2026-12-28 compared it with Copier, a template tool.
  Copier merges local edits into an update, and keeps them without a word when they do not conflict; the script
  refuses and names the file, which is what an exact copy needs. Copier also needs Python; the script needs only Bun,
  which the toolchain pins.
- **Files that must sit elsewhere** (`.editorconfig`, `.gitattributes`, `.node-version`, `global.json`, workflows) are
  written by the script and checked in the same way.
- **Agent rules** are imported: a repository's `CLAUDE.md` imports the common rules from `materia-baseline/`, then adds
  its own.
- **The toolchain is installed once per machine.** The .NET SDKs, rustup's default toolchain and the GitHub CLI are
  shared by every checkout, so the newest baseline on the machine wins, and a repository's copy states the lowest
  version it accepts.
- **A repository's own setup steps** run as a hook after the machine is ready.
- **Work here** is on short feature branches, merged to a protected `main` by pull request.

## Dependency updates

- **Toolchain pins move only on purpose** (Mark). A person changes `toolchain.jsonc` here, tries it, and releases it.
  Nothing proposes or applies a toolchain update automatically.
- **npm and NuGet packages are updated weekly, by one pull request per repository** (Mark), which that repository's CI
  tests and a person merges. A scheduled workflow runs the update script Chameleon already has, which follows a written
  policy: only upward, stable releases only, and the deliberate pins left alone. The script and the workflow move here.
  Renovate was considered and not taken: it would need a token and a second set of rules.

## Phases

### Phase 1: The first release

- [ ] The toolchain and bootstrap move here, with Chameleon's own steps left behind in its hook.
- [ ] The style guide and the common agent rules move here.
- [ ] The copy tool installs, checks and updates, with tests for a local edit, a clash and CRLF files.
- [ ] `1.0.0-preview.1` sets up a clean Windows, macOS and Linux machine.

### Phase 2: ChamTerm uses it

- [ ] ChamTerm commits the copy, and its own `toolchain.jsonc`, retyped rules and typed-in versions go.
- [ ] A second release reaches ChamTerm as a pull request.
- [ ] CI is green on every platform, and an outside contributor can build without Materia's credentials.

### Phase 3: Chameleon and its website use it

- [ ] Chameleon commits the copy and deletes its originals.
- [ ] The website's own repository starts from the baseline.

### Later

- [ ] The weekly dependency pull request, in every repository.
- [ ] The documentation tools, and one documentation MCP server that reads every repository on the machine.
- [ ] A command that sets up a new repository, and a list of the repositories using the baseline.
- [ ] Demonstration repositories use it too.

## Risks

- **A toolchain change reaches every repository on a machine at once.** A release is tried in ChamTerm, the smallest,
  before the others take it.
- **The bootstrap sets machine-wide defaults and removes old versions.** That suits Materia's machines, not every
  contributor's, so a contributor can instead install the versions that the pinned files name.
- **A bug in the baseline is copied everywhere.** Each repository updates by pull request, gated by its own CI.

## Change Log

| Date       | Version | Author              | Change  |
| :--------- | :------ | :------------------ | :------ |
| 2026-12-28 | 1.1     | Mark Stega & Claude | **Releases are numbered as Chameleon's are** (Mark), starting at `1.0.0-preview.1`<br><br>**One dependency pull request a week, not Renovate** (Mark)<br><br>**Created**, from the trial of the copy tools and Mark's decisions: public and MIT, a tracked exact copy, a Bun script, ChamTerm first |
