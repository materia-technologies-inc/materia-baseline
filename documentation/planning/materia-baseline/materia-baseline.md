---
kind: plan
scope: cross-cutting
status: draft
confidence: medium
version: '1.8'
created: 2026-12-28
updated: 2027-01-02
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
- [ ] The skills that are not about one product: filing issues and reviewing prose.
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
- **Skills** hold what is the same everywhere, and read what is particular from the repository's own files. Claude Code
  finds a skill only in `.claude/skills/`, so the script writes each `SKILL.md` there too and checks it. A skill about one
  product stays in that product's repository (Mark).
- **There is one toolchain, for every repository** (Mark). The tools are installed once per machine, so a list per
  repository would add a choice that a machine cannot honor. Every Materia machine gets all of it. A CI job installs
  only what it needs, in the versions the shared `toolchain.jsonc` names, and an outside contributor installs the three
  that a repository's `CONTRIBUTING.md` names.
- **A machine never moves backward.** Two repositories on it can hold different releases. The bootstrap records the
  release it set the machine up with, and an older copy leaves the shared tools alone. Bun, Node, PNPM and Moon install
  side by side, so each repository still gets its own.
- **A repository's own setup steps** are its `scripts/setup-repository.ts`, which runs after the machine is ready.
- **Administrator rights are asked for only when a step needs them.** On Windows, those are the .NET installs,
  long paths and the machine `PATH`.
- **Work here** is on short feature branches, merged to a protected `main` by pull request.

## Dependency updates

- **Toolchain pins move only on purpose** (Mark). A person changes `toolchain.jsonc` here, tries it, and releases it.
  Nothing proposes or applies a toolchain update automatically.
- **npm and NuGet packages are updated weekly, by one pull request per repository** (Mark), which that repository's CI
  tests and a person merges. A scheduled workflow runs an update script, which follows a written policy: only upward,
  stable releases only, and the deliberate pins left alone. The script and the workflow will be here.
  Renovate was considered and not taken: it would need a token and a second set of rules.

## Phases

Each phase names the releases made for it. A pull request that is meant for a release adds that release here.

### Phase 1: The first release

- [x] The toolchain and bootstrap are here, without Chameleon's own steps.
- [x] The style guide and the common agent rules are here.
- [x] The copy tool installs, checks and updates, with tests for a local edit, a clash and CRLF files.
- [x] `1.0.0-preview.1` (2026-12-28, #1) holds all of this, and sets up a clean Windows, macOS and Linux machine.

### Phase 2: ChamTerm uses it

- [x] ChamTerm commits the copy, and its own `toolchain.jsonc`, retyped rules and typed-in versions go.
- [x] `1.0.0-preview.2` (2026-12-28, #2): the setup checks that the .NET `wasm-tools` workload's files are there, and the
  README says how a repository starts using the baseline.
- [x] That second release reaches ChamTerm as a pull request.
- [x] CI is green on every platform, and an outside contributor can build without Materia's credentials.

### Phase 3: Chameleon and its website use it

- [x] `1.0.0-preview.3` (2026-12-28, #3): the setup does more of what every repository needs. It checks `global.json`,
  lists superseded .NET SDKs and browsers, and sets up a CI runner that serves branches with different
  pins.
- [x] `1.0.0-preview.4` (2026-12-28, #4) fixes what Chameleon's move found: an older copy gets its own .NET SDKs,
  `check --release` compares with this repository, `verify-pins` asks for a version in a `global.json` that names
  none, and a kept runner cleans up without a step that can hang.
- [x] `1.0.0-preview.5` (2026-12-29, #5): a new machine can be set up after Proto's makers renamed themselves. The first
  downloads are tried three times, an older .NET SDK leaves a newer `dotnet` program alone, and `verify-pins` reads any
  valid `global.json`.
- [x] `1.0.0-preview.6` (2026-12-31, #6) brings the first shared skills, which ChamTerm needs (Mark), and fixes what
  `1.0.0-preview.5` left:
  - [x] `repository-issue` files GitHub issues, and each repository names its own areas and sources.
  - [x] `style-review` reviews a document against the style guide.
  - [x] The copy tool writes each `SKILL.md` to `.claude/skills/` and checks it.
  - [x] `bootstrap-environment.ts` sets `PROTO_BUILTIN_REGISTRY_NAMESPACE` itself, for a repository that runs it without
    the startup script. The README names the `proto` commands that need it.
  - [x] A preview .NET SDK ranks below its own release, so the newer one's `dotnet` program stays.
  - [x] `startup.sh` prints its `dotnet-install` commands with the oldest SDK first, whatever the order of the pins.
  - [x] The prune removes a pack and its workload record together, even when its deadline falls between them.
  - [x] `startup.ps1` ends with the first error when every try of a download fails, not with what that try left behind.
- [x] `1.0.0-preview.7` (2027-01-02, #7) brings the shared documentation rules, and fixes what was found in taking
  `1.0.0-preview.6`:
  - [x] `rules/documentation.md` says where a document goes, what header it carries and how its changes are
    recorded (Mark).
  - [x] The scripts pass `bun check` inside a repository's copy, which has its own `tsconfig.json`. Before, the
    repository's applied to them, and might not allow `.ts` imports.
  - [x] The README says that a repository with its own US spelling check must exempt
    `skills/style-review/scripts/word-map.ts`, whose British spellings are its data.
  - [x] The CI setup action uses `pnpm/action-setup@v6`, which runs on Node 24 and supports PNPM 12. The older one made
    GitHub warn in every job that Node 20 is deprecated.
  - [x] No document here names a document in a private repository (Mark).
- [x] `1.0.0-preview.8` (2027-01-02, #8):
  - [x] The documentation rules keep every private file out of a public repository's documents, not only private
    documents (Mark).
- [x] Chameleon commits the copy and deletes its originals, before its website is split out.
- [x] ChamTerm takes `1.0.0-preview.6`, and gets its issue vocabulary and labels (on its branch `ct-1228`).
- [x] Chameleon takes `1.0.0-preview.6`, and keeps only what is its own.
  - [x] **The rules for source file headers are shared** (Mark): a license block, MIT in a public repository, and a change
    log. They came from Chameleon, and the other repositories did not follow them.
  - [x] `scripts/source-headers.ts` checks the headers, and writes the missing ones from Git's history.
  - [x] **Copyright lines end with 2027** (Mark), written `2026 - 2027`.
- [x] `1.0.0-preview.9` (2027-01-02, #9):
  - [x] `source-headers.ts --base` asks for an entry only when a commit changed the code. It also asked when a commit
    wrote only the header or renamed the file, which ChamTerm found: 151 false reports.
  - [x] A description above our copyright line leaves the license block. It was taken for another owner's notice.
  - [x] Code in a folder named `documentation/` is checked. Only the documents' own folders are left out.
- [ ] `1.0.0-preview.10`:
  - [x] `source-headers.ts --base` is fast with thousands of uncommitted files. It took minutes on Windows.
  - [x] The script reads `.java` files and Dockerfiles, and updates a year that follows a bare copyright sign.
  - [x] Every build runs the header check (Mark). The script can check one project's folder.
  - [x] The settings can name generated files that Git ignores, and the exact words of other owners' notices. Chameleon
    then needs no header check of its own (Mark).
  - [x] `--base` no longer blames a branch for an entry its base branch brought, a change it took back or a bot's
    commit. It sees a change to a line of operators alone, and a date in the future fails. Chameleon's review found these.
  - [x] `--apply` does not date a new file from an unrelated one that Git pairs with it.
  - [x] A test that once passed its time limit on a slow Windows runner has longer.
- [x] Every repository that uses the baseline takes `1.0.0-preview.9`, and updates the headers of all its source files
  (Mark), each on its work branch. Chameleon keeps its own build check until it takes
  `1.0.0-preview.10`.
- [ ] The website's own repository starts from the baseline.

### Later

- [ ] The weekly dependency pull request, in every repository.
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
| 2027-01-02 | 1.8     | Mark Stega & Claude | **`1.0.0-preview.10` puts the header check in every build** and covers what Chameleon's own still did (Mark), with three smaller changes<br><br>**Every repository has taken `1.0.0-preview.9`**, which is released<br><br>**`1.0.0-preview.9` is planned**, to fix three faults in the header script that taking `1.0.0-preview.8` found<br><br>**`1.0.0-preview.8` is released**<br><br>**`1.0.0-preview.8` shares the rules for source file headers**, and every repository takes it (Mark)<br><br>**Private files are not named here either** (Mark), and `1.0.0-preview.8` puts that in the shared rules<br><br>**`1.0.0-preview.7` is released**<br><br>**`1.0.0-preview.7` is to be released, and every repository takes it** (Mark)<br><br>**Documents in private repositories are no longer named here** (Mark)<br><br>**`1.0.0-preview.7` also ends GitHub's Node 20 warning** in the CI setup action (Mark) |
| 2027-01-01 | 1.7     | Mark Stega & Claude | **`1.0.0-preview.7` also brings the documentation rules** (Mark) |
| 2026-12-31 | 1.6     | Mark Stega & Claude | **This plan moves** from `docs/plans/` to `documentation/planning/`, the layout that Materia's repositories share (Mark)<br><br>**ChamTerm and Chameleon have taken `1.0.0-preview.6`** (Mark), each on its work branch<br><br>**`1.0.0-preview.7` is planned** (Mark), with two fixes that Chameleon's move to `1.0.0-preview.6` found<br><br>**`1.0.0-preview.6` is released** |
| 2026-12-30 | 1.4     | Mark Stega & Claude | **Two skills move here, in `1.0.0-preview.6`** (Mark): `repository-issue` and `style-review` |
| 2026-12-29 | 1.3     | Mark Stega & Claude | **Chameleon uses the shared guide and rules, and its originals are deleted**<br><br>**Every release is listed under the phase it was made for** (Mark), with its date and pull request<br><br>**`1.0.0-preview.6` is prepared, and waits** (Mark): it fixes what `1.0.0-preview.5` left<br><br>**Phase 3 lists the fix** for Proto's plugins, which moved to a new address |
| 2026-12-28 | 1.1     | Mark Stega & Claude | **Phase 3 lists the fixes** from Chameleon's move<br><br>**Phase 2 is done**, and Chameleon moves to the baseline before its website is split out (Mark)<br><br>**Phase 1 is done, and ChamTerm uses the first release**<br><br>**One toolchain for every repository, one bootstrap, and a setup script per repository** (Mark)<br><br>**Releases are numbered as Chameleon's are** (Mark), starting at `1.0.0-preview.1`<br><br>**One dependency pull request a week, not Renovate** (Mark)<br><br>**Created**, from the trial of the copy tools and Mark's decisions: public and MIT, a tracked exact copy, a Bun script, ChamTerm first |
