# materia-baseline

What every Materia Technologies repository shares, kept in one place: the pinned toolchain and the scripts that
install it, the common writing guides, the rules for documents and for source file headers, the common rules and skills for coding agents, and the
tool that copies them into a repository and keeps them current.

**Status: preview.** [ChamTerm](https://github.com/materia-technologies-inc/chamterm) uses it. The
[plan](documentation/planning/materia-baseline/materia-baseline.md) says what comes next.

## How it works

- Each release is a tag: `1.0.0-preview.1`, later `1.0.0`, `1.1.0` and so on.
- A repository that uses the baseline commits an exact copy of one release in `materia-baseline/`. A clone, a CI job
  or a worktree then has everything it needs without another download.
- The copy is never edited in place. A check fails when a file differs from the release it came from; a fix is made
  here and released.
- [`baseline/`](baseline/README.md) is what a repository gets. Everything else here is for working on the baseline.

## Using it in a repository

1. **Clone this repository** beside yours.
2. **Set up the machine,** if it has no Bun yet: `.\materia-baseline\baseline\startup.ps1` in PowerShell on Windows, or
   `bash materia-baseline/baseline/startup.sh` on macOS and Linux. It installs the whole Materia toolchain, so
   [read first](baseline/README.md#setting-up-a-machine) what it changes.
3. **Take the first copy,** from the root of your repository. It takes the newest release, whatever the clone is on:

   ```bash
   bun ../materia-baseline/baseline/scripts/baseline.ts update
   ```

4. **Import the agent rules** in your `CLAUDE.md`, with this line on its own, and delete the rules it repeats:

   ```markdown
   @materia-baseline/rules/agents.md
   ```

5. **Add `.prototools` to `.gitignore`,** and your own setup steps, such as `pnpm install`, to
   `scripts/setup-repository.ts`.
6. **Use the pinned tools in CI,** and check the copy there, in a job of its own:

   ```yaml
   steps:
     - uses: actions/checkout@v5
       with:
         fetch-depth: 0
     - uses: ./materia-baseline/actions/setup-tools
     - run: bun materia-baseline/scripts/baseline.ts check --release
     - run: bun materia-baseline/scripts/verify-pins.ts
     - run: bun materia-baseline/scripts/source-headers.ts --base origin/main
   ```

7. **Set up the issue skill:** write the repository's
   [vocabulary](baseline/skills/repository-issue/references/setup.md) and create its labels.
8. **Name the repository's license** in `source-headers.jsonc`, and [write the headers](baseline/rules/source-headers.md)
   of its source files. Run the check in your build command too.
9. **Commit `materia-baseline/` and `.claude/`** with the rest.

To move to a newer release later, run `bun materia-baseline/scripts/baseline.ts update` on a branch, and review the
difference in a pull request.

## License

[MIT](LICENSE)
