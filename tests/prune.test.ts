/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

/** @fileoverview Tests which .NET SDKs and browsers the bootstrap calls superseded, and that it keeps every other. */

import { describe as describeOn, expect, setSystemTime, test as testOn } from 'bun:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { compareVersions, executePlan, planPrune, type PruneInputs, resolveMode, sdkFeatureBand, withTimeLimit } from '../baseline/scripts/bootstrap-environment/prune-superseded-toolchains.ts';
import { buildRunnerHome, PREVIEW6, PREVIEW7, RC1 } from './prune-fixture-home.ts';

// startup.sh runs it, on macOS and Linux; its paths are theirs.
const test = testOn.skipIf(process.platform === 'win32');
const describe = describeOn.skipIf(process.platform === 'win32');

const quiet = () => {};

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function withFixture(body: (inputs: PruneInputs, root: string) => Promise<void>): Promise<void> {
  // Real path: macOS's temporary directory is a symlink, and the prune reports resolved paths.
  const root = await realpath(await mkdtemp(join(tmpdir(), 'materia-prune-')));
  try {
    await body(await buildRunnerHome(root), root);
  } finally {
    await rm(root, { recursive: true });
  }
}

/** Paths relative to the fixture root, so the expectations read like the runner's layout. */
function relative(paths: string[], root: string): string[] {
  return paths.map((p) => p.slice(root.length + 1)).sort();
}

const SUPERSEDED = [
  `home/runner/.cache/ms-playwright/chromium-1200`,
  `home/runner/.cache/ms-playwright/chromium_headless_shell-1200`,
  `home/runner/.cache/ms-playwright/firefox-1509`,
  `home/runner/.cache/ms-playwright/webkit-2248`,
  `home/runner/.dotnet/metadata/workloads/InstalledPacks/v1/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${PREVIEW6}`,
  `home/runner/.dotnet/metadata/workloads/InstalledPacks/v1/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${PREVIEW7}`,
  `home/runner/.dotnet/packs/Microsoft.NETCore.App.Ref/${PREVIEW6}`,
  `home/runner/.dotnet/packs/Microsoft.NETCore.App.Ref/${PREVIEW7}`,
  `home/runner/.dotnet/packs/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${PREVIEW6}`,
  `home/runner/.dotnet/packs/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${PREVIEW7}`,
  `home/runner/.dotnet/shared/Microsoft.AspNetCore.App/${PREVIEW6}`,
  `home/runner/.dotnet/shared/Microsoft.AspNetCore.App/${PREVIEW7}`,
  `home/runner/.dotnet/shared/Microsoft.NETCore.App/${PREVIEW6}`,
  `home/runner/.dotnet/shared/Microsoft.NETCore.App/${PREVIEW7}`,
].sort();

const PINNED = [
  'home/runner/.dotnet/sdk/10.0.401',
  'home/runner/.dotnet/sdk/11.0.100-rc.1.26425.128',
  'home/runner/.dotnet/shared/Microsoft.NETCore.App/10.0.12',
  `home/runner/.dotnet/shared/Microsoft.NETCore.App/${RC1}`,
  `home/runner/.dotnet/shared/Microsoft.AspNetCore.App/${RC1}`,
  `home/runner/.dotnet/packs/Microsoft.NETCore.App.Ref/${RC1}`,
  `home/runner/.dotnet/packs/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${RC1}`,
  'home/runner/.dotnet/packs/Microsoft.NET.Runtime.Emscripten.3.1.56.Sdk.linux-arm64/10.0.12',
  `home/runner/.dotnet/metadata/workloads/InstalledPacks/v1/Microsoft.NETCore.App.Runtime.Mono.browser-wasm/${RC1}`,
  'home/runner/.dotnet/sdk-manifests/11.0.100-preview.6',
  `home/runner/.dotnet/host/fxr/${RC1}`,
  'home/runner/.cache/ms-playwright/chromium-1228',
  'home/runner/.cache/ms-playwright/chromium_headless_shell-1228',
  'home/runner/.cache/ms-playwright/firefox-1532',
  'home/runner/.cache/ms-playwright/webkit-2311',
  'home/runner/.cache/ms-playwright/ffmpeg-1011',
  'home/runner/.cache/ms-playwright/mystery_tool-42',
];

test('the plan names exactly the superseded versions, and none of the pinned ones', async () => {
  await withFixture(async (inputs, root) => {
    const plan = await planPrune(inputs, quiet);
    expect(relative(plan.candidates.map((c) => c.path), root)).toEqual(SUPERSEDED);
    for (const c of plan.candidates) assert.ok(c.bytes > 0, `${c.path} was sized at 0 bytes`);
  });
});

test('a dry run deletes nothing', async () => {
  await withFixture(async (inputs, root) => {
    const plan = await planPrune(inputs, quiet);
    const lines: string[] = [];
    const result = await executePlan(plan, 'dry-run', (l) => lines.push(l), quiet);
    expect(result.removedBytes).toEqual(0);
    for (const path of [...SUPERSEDED, ...PINNED]) assert.ok(await exists(`${root}/${path}`), `${path} was deleted by a dry run`);
    assert.ok(lines.some((l) => l.includes('would remove')), 'a dry run must log each path it would remove');
    assert.ok(lines.some((l) => l.includes('Nothing was deleted')));
  });
});

test('delete mode removes the superseded versions, logs each with its size, and keeps every pin', async () => {
  await withFixture(async (inputs, root) => {
    const plan = await planPrune(inputs, quiet);
    const lines: string[] = [];
    const result = await executePlan(plan, 'delete', (l) => lines.push(l), quiet);
    expect(result.failures).toEqual(0);
    assert.ok(result.removedBytes > 0);
    for (const path of SUPERSEDED) {
      assert.ok(!(await exists(`${root}/${path}`)), `${path} survived delete mode`);
      assert.ok(lines.some((l) => /removed\s+\d/.test(l) && l.includes(path)), `no removal line with a size for ${path}`);
    }
    for (const path of PINNED) assert.ok(await exists(`${root}/${path}`), `${path} was deleted, but the pins need it`);

    // A second pass finds nothing: the prune is idempotent.
    expect((await planPrune(inputs, quiet)).candidates).toEqual([]);
  });
});

test('no removal starts after the deadline, and the rest is left whole for the next run', async () => {
  await withFixture(async (inputs, root) => {
    const plan = await planPrune(inputs, quiet);
    const lines: string[] = [];
    expect(await executePlan(plan, 'delete', (l) => lines.push(l), quiet, Date.now())).toEqual({ removedBytes: 0, failures: 0 });
    for (const path of SUPERSEDED) assert.ok(await exists(`${root}/${path}`), `${path} was removed after the deadline`);
    expect(lines.at(-1)).toContain(`in 0 path(s); ${SUPERSEDED.length} left for the next run`);
  });
});

testOn("a pack's workload record goes with it, although the deadline falls between them", async () => {
  const root = await mkdtemp(join(tmpdir(), 'materia-prune-'));
  try {
    const candidate = (name: string, withPrevious = false) => ({ category: '.NET' as const, path: join(root, name), bytes: 1, reason: '', withPrevious });
    const plan = { candidates: [candidate('pack'), candidate('record', true), candidate('pack2'), candidate('record2', true)], notes: [] };
    for (const { path } of plan.candidates) await mkdir(path);
    const deadline = Date.now() + 60_000;
    await executePlan(plan, 'delete', () => void setSystemTime(deadline), quiet, deadline);
    expect(await Promise.all(plan.candidates.map(({ path }) => exists(path)))).toEqual([false, false, true, true]);
  } finally {
    setSystemTime();
    await rm(root, { recursive: true });
  }
});

test('the plan marks each workload record as going with its pack', async () => {
  await withFixture(async (inputs) => {
    const { candidates } = await planPrune(inputs, quiet);
    const records = candidates.filter((c) => c.path.includes('/InstalledPacks/'));
    expect(records.length).toBeGreaterThan(0);
    for (const c of candidates) expect(c.withPrevious ?? false).toBe(records.includes(c));
  });
});

test('a runtime newer than any kept SDK bundles is kept', async () => {
  await withFixture(async (inputs) => {
    await mkdir(`${inputs.dotnetRoot}/shared/Microsoft.NETCore.App/10.0.13`);
    const plan = await planPrune(inputs, quiet);
    assert.ok(!plan.candidates.some((c) => c.path.endsWith('/10.0.13')), '10.0.13 is newer than 10.0.12 and must not be called superseded');
  });
});

test('an unpinned SDK of a major no pin covers is kept', async () => {
  await withFixture(async (inputs) => {
    await mkdir(`${inputs.dotnetRoot}/sdk/9.0.305`);
    const plan = await planPrune(inputs, quiet);
    assert.ok(!plan.candidates.some((c) => c.path.endsWith('/sdk/9.0.305')));
  });
});

describe('an unknown layout deletes nothing', () => {
  test('a .NET root with no dotnet host', async () => {
    await withFixture(async (inputs) => {
      await rm(`${inputs.dotnetRoot}/dotnet`);
      const plan = await planPrune(inputs, quiet);
      assert.ok(!plan.candidates.some((c) => c.category === '.NET'));
      assert.ok(plan.notes.some((n) => n.includes('does not have the layout')));
    });
  });
  test('a kept SDK with no bundled-versions file', async () => {
    await withFixture(async (inputs) => {
      await rm(`${inputs.dotnetRoot}/sdk/11.0.100-rc.1.26425.128/Microsoft.NETCoreSdk.BundledVersions.props`);
      const plan = await planPrune(inputs, quiet);
      assert.ok(!plan.candidates.some((c) => c.path.includes('/shared/') || c.path.includes('/packs/')));
    });
  });
  test('a pinned SDK that is not installed', async () => {
    await withFixture(async (inputs) => {
      await rm(`${inputs.dotnetRoot}/sdk/10.0.401`, { recursive: true });
      const plan = await planPrune(inputs, quiet);
      assert.ok(!plan.candidates.some((c) => c.category === '.NET'));
    });
  });
  test('a .NET root outside the home directory', async () => {
    await withFixture(async (inputs, root) => {
      const plan = await planPrune({ ...inputs, home: `${root}/someone-else` }, quiet);
      assert.ok(!plan.candidates.some((c) => c.category === '.NET'));
    });
  });
  test('no lockfile, so no Playwright pin', async () => {
    await withFixture(async (inputs) => {
      await rm(`${inputs.repoRoot}/pnpm-lock.yaml`);
      const plan = await planPrune(inputs, quiet);
      assert.ok(!plan.candidates.some((c) => c.category === 'Playwright'));
    });
  });
  test('a pinned Playwright whose browsers.json cannot be found', async () => {
    await withFixture(async (inputs) => {
      await writeFile(`${inputs.repoRoot}/pnpm-lock.yaml`, '  playwright-core@1.62.0:\n');
      const plan = await planPrune(inputs, quiet);
      assert.ok(!plan.candidates.some((c) => c.category === 'Playwright'));
    });
  });
  test('an empty home', async () => {
    const root = await mkdtemp(join(tmpdir(), 'materia-prune-empty-'));
    try {
      const plan = await planPrune({ home: root, platform: 'linux', dotnetSdks: ['10.0.401'], dotnetRoot: `${root}/.dotnet`, repoRoot: root }, quiet);
      expect(plan.candidates).toEqual([]);
    } finally {
      await rm(root, { recursive: true });
    }
  });
});

test('a newer playwright-core still on disk keeps its browsers', async () => {
  await withFixture(async (inputs, root) => {
    const other = `${root}/other-project/node_modules/playwright-core`;
    await mkdir(other, { recursive: true });
    await writeFile(`${other}/package.json`, '{"version":"1.58.2"}');
    await writeFile(`${other}/browsers.json`, JSON.stringify({ browsers: [{ name: 'chromium', revision: '1200' }] }));
    await writeFile(`${inputs.playwrightBrowsersPath}/.links/55e020686189f0da108819940c61960cc3b73375`, other);
    const plan = await planPrune(inputs, quiet);
    assert.ok(!plan.candidates.some((c) => c.path.endsWith('/chromium-1200')));
  });
});

test('the mode: the variable wins, then the marker file, then a dry run', async () => {
  const home = await mkdtemp(join(tmpdir(), 'materia-prune-mode-'));
  try {
    expect(resolveMode(undefined, home, quiet)).toEqual({ mode: 'dry-run', source: 'default' });
    await mkdir(`${home}/.materia`, { recursive: true });
    await writeFile(`${home}/.materia/prune-toolchains`, 'delete\n');
    expect(resolveMode(undefined, home, quiet).mode).toEqual('delete');
    expect(resolveMode('off', home, quiet).mode).toEqual('off');
    expect(resolveMode('DELETE', home, quiet).mode).toEqual('delete');
    expect(resolveMode('yes please', home, quiet).mode).toEqual('dry-run');
  } finally {
    await rm(home, { recursive: true });
  }
});

test('version order and feature bands', () => {
  assert.ok(compareVersions('11.0.0-preview.7.26381.103', '11.0.0-rc.1.26425.128') < 0);
  assert.ok(compareVersions('11.0.0-preview.6.26359.104', '11.0.0-preview.7.26381.103') < 0);
  assert.ok(compareVersions('11.0.0-rc.1.26425.128', '11.0.0') < 0);
  assert.ok(compareVersions('10.0.11', '10.0.12') < 0);
  expect(sdkFeatureBand('10.0.401')).toEqual('10.0.400');
  expect(sdkFeatureBand('11.0.100-rc.1.26425.128')).toEqual('11.0.100-rc.1');
});

testOn('work that never ends is given up on, and work that ends is not', async () => {
  await expect(withTimeLimit(new Promise(() => {}), 1)).rejects.toThrow('longer than');
  expect(await withTimeLimit(Promise.resolve('done'), 60_000)).toBe('done');
});

describe('run as startup.sh runs it', () => {
  const run = (env: Record<string, string>) => spawnSync(process.execPath, ['run', '--no-install', fileURLToPath(new URL('../baseline/scripts/bootstrap-environment/prune-superseded-toolchains.ts', import.meta.url))], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });

  test('it deletes nothing unless told to, and never fails', async () => {
    await withFixture(async (inputs, root) => {
      const { status, stdout } = run({ HOME: inputs.home, DOTNET_ROOT: `${root}/none`, PLAYWRIGHT_BROWSERS_PATH: inputs.playwrightBrowsersPath! });
      expect(status).toBe(0);
      expect(stdout).toContain('[PRUNE] mode: dry-run (from default)');
      for (const path of SUPERSEDED) assert.ok(await exists(`${root}/${path}`));
    });
  });

  test('off does nothing', () => {
    const { status, stdout } = run({ HOME: tmpdir(), MATERIA_PRUNE_TOOLCHAINS: 'off' });
    expect(status).toBe(0);
    expect(stdout.trim()).toBe('[PRUNE] mode: off (from MATERIA_PRUNE_TOOLCHAINS)');
  });
});
