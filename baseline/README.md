# materia-baseline, copied

This directory is an exact copy of one release of
[materia-baseline](https://github.com/materia-technologies-inc/materia-baseline); `manifest.json` says which.
**Do not edit it.** A check fails when a file differs, and an update refuses to run. Make a fix there, and an addition
in this repository's own files.

| Path | What it is |
| :--- | :--------- |
| `guide/` | The style guide, starting with `30-style-guide.md` |
| `rules/agents.md` | The rules for coding agents. Import it in `CLAUDE.md`: `@materia-baseline/rules/agents.md` |
| `scripts/baseline.ts` | Checks this copy and moves it to another release |

```bash
bun materia-baseline/scripts/baseline.ts check             # is every file as it was released?
bun materia-baseline/scripts/baseline.ts check --release   # the same, compared with the release itself
bun materia-baseline/scripts/baseline.ts update            # move to the newest release
```
