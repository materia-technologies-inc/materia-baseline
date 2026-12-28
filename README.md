# materia-baseline

What every Materia Technologies repository shares, kept in one place: the pinned toolchain and the scripts that
install it, the common writing guides, the common rules for coding agents, and the tool that copies them into a
repository and keeps them current.

**Status: planning.** Nothing here can be used yet. The [plan](docs/plans/materia-baseline.md) says what comes first.

## How it will work

- Each release is a tag: `1.0.0-preview.1`, later `1.0.0`, `1.1.0` and so on.
- A repository that uses the baseline commits an exact copy of one release in `materia-baseline/`. A clone, a CI job
  or a worktree then has everything it needs without another download.
- The copy is never edited in place. A check fails when a file differs from the release it came from; a fix is made
  here and released.

## License

[MIT](LICENSE)
