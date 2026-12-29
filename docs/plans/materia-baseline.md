---
kind: plan
scope: materia
status: draft
confidence: medium
version: '1.2'
created: 2026-12-28
updated: 2026-12-29
last-reviewed: 2026-12-29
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
- **There is one toolchain, for every repository** (Mark). The tools are installed once per machine, so a list per
  repository would add a choice that a machine cannot honor. Every Materia machine gets all of it. A CI job installs
  only what it needs, in the versions the shared `toolchain.jsonc` names, and an outside contributor installs the three
  that a repository's `CONTRIBUTING.md` names.
- **A machine never moves backward.** Two repositories on it can hold different releases. The bootstrap records the
  release it set the machine up with, and an older copy leaves the shared tools alone. Bun, Node, PNPM and Moon install
  side by side, so each repository still gets its own.
- **A repository's own setup steps** are its `scripts/setup-repository.ts`, which runs after the machine is ready.
  Chameleon's holds its `global.json` files, the private package feed, and the website's and test site's installs.
- **Administrator rights are asked for only when a step needs them.** Chameleon's bootstrap runs whole as
  administrator on Windows; this one runs only the .NET installs, long paths and the machine `PATH` that way.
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

- [x] The toolchain and bootstrap are here, without Chameleon's own steps.
- [x] The style guide and the common agent rules are here.
- [x] The copy tool installs, checks and updates, with tests for a local edit, a clash and CRLF files.
- [x] `1.0.0-preview.1` sets up a clean Windows, macOS and Linux machine.

### Phase 2: ChamTerm uses it

- [x] ChamTerm commits the copy, and its own `toolchain.jsonc`, retyped rules and typed-in versions go.
- [x] A second release reaches ChamTerm as a pull request.
- [x] CI is green on every platform, and an outside contributor can build without Materia's credentials.

### Phase 3: Chameleon and its website use it

- [x] The baseline does what Chameleon's bootstrap did that others need: it checks `global.json`, lists superseded
  .NET SDKs and browsers, and sets up a CI runner that serves branches with different pins.
- [x] What the review of Chameleon's move found in the baseline is fixed: an older copy gets its own .NET SDKs,
  `check --release` compares with this repository, and a kept runner cleans up without a step that can hang.
- [x] A new machine can be set up after Proto's makers renamed themselves, and the smaller defects from the review of
  Chameleon's second update are fixed.
- [ ] Chameleon commits the copy and deletes its originals, before its website is split out.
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
| 2026-12-29 | 1.2     | Mark Stega & Claude | **Phase 3 lists the fix** for Proto's plugins, which moved to a new address |
| 2026-12-28 | 1.1     | Mark Stega & Claude | **Phase 3 lists the fixes** from the review of Chameleon's move<br><br>**Phase 2 is done**, and Chameleon moves to the baseline before its website is split out (Mark)<br><br>**Phase 1 is done, and ChamTerm uses the first release**<br><br>**One toolchain for every repository, one bootstrap, and a setup script per repository** (Mark)<br><br>**Releases are numbered as Chameleon's are** (Mark), starting at `1.0.0-preview.1`<br><br>**One dependency pull request a week, not Renovate** (Mark)<br><br>**Created**, from the trial of the copy tools and Mark's decisions: public and MIT, a tracked exact copy, a Bun script, ChamTerm first |
