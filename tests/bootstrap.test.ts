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

/**
 * @fileoverview Tests the parts of the bootstrap that decide what to install. The setup workflow runs the bootstrap
 * itself on clean machines.
 */

import { afterAll, describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import {
  extractJqVersion,
  fileSha256,
  getGhArtifactInfo,
  getJqArtifact,
  getMingwArtifact,
  getPinnedRustToolchain,
  getRustHostTriple,
  installProtoTool,
  isPinnedRustToolchain,
  loadToolchainConfig,
  PROTO_PLUGINS,
  requiredDotnetSdks,
  toolsMissingShims,
  validateToolchainConfig,
  WINDOWS_GNU_HOST
} from '../baseline/scripts/bootstrap-environment/environment-utilities.ts';
import { bootstrapScope, copiedRelease, machineRelease, recordMachineRelease } from '../baseline/scripts/bootstrap-environment/machine-release.ts';
import { compareReleases } from '../baseline/scripts/releases.ts';
import { pinProblems, withPins } from '../baseline/scripts/verify-pins.ts';

const directory = mkdtempSync(join(tmpdir(), 'materia-bootstrap-'));
afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe('an older copy of the baseline', () => {
  test('leaves the machine alone', () => {
    expect(bootstrapScope('1.0.0-preview.1', '1.0.0-preview.2')).toBe('repository-only');
    expect(bootstrapScope('1.0.0-preview.9', '1.0.0')).toBe('repository-only');
    expect(bootstrapScope('1.9.0', '1.10.0')).toBe('repository-only');
  });

  test('is not one with the same release, a newer one, or nothing to compare', () => {
    expect(bootstrapScope('1.0.0', '1.0.0')).toBe('full');
    expect(bootstrapScope('1.0.0', '1.0.0-preview.12')).toBe('full');
    expect(bootstrapScope('1.0.0', null)).toBe('full');
    expect(bootstrapScope(null, '1.0.0')).toBe('full');
    expect(bootstrapScope('1.0.0', 'damaged')).toBe('full');
  });

  test('is compared with the release the machine records', () => {
    const file = join(directory, 'nested', 'baseline-release');
    expect(machineRelease(file)).toBeNull();
    recordMachineRelease(null, file);
    expect(machineRelease(file)).toBeNull();
    recordMachineRelease('1.2.0', file);
    expect(machineRelease(file)).toBe('1.2.0');
  });

  test('reads its own release from its manifest, and has none in materia-baseline itself', () => {
    const manifest = join(directory, 'manifest.json');
    expect(copiedRelease(manifest)).toBeNull();
    writeFileSync(manifest, JSON.stringify({ source: 'x', release: '1.0.0-preview.3', files: {} }));
    expect(copiedRelease(manifest)).toBe('1.0.0-preview.3');
  });
});

test('releases are ordered by number, with previews before their full release', () => {
  const ordered = ['1.0.0-preview.2', '1.0.0-preview.10', '1.0.0', '1.0.1-preview.1', '1.0.1', '1.10.0', '2.0.0-preview.1'];
  expect(ordered.toReversed().sort(compareReleases)).toEqual(ordered);
  expect(() => compareReleases('v1', '1.0.0')).toThrow("'v1'");
});

describe('toolchain.jsonc', () => {
  test('has every pin in its expected shape', () => {
    expect(requiredDotnetSdks(loadToolchainConfig().dotnet).length).toBeGreaterThan(0);
  });

  test('is refused, by the name of the pin, when one is missing or is a range', () => {
    const config = loadToolchainConfig();
    expect(() => validateToolchainConfig({ ...config, node: undefined }, 'pins')).toThrow("'node' is missing");
    expect(() => validateToolchainConfig({ ...config, bun: '^1.4.5' }, 'pins')).toThrow("'bun' is '^1.4.5'");
    expect(() => requiredDotnetSdks('10.0.404,11')).toThrow('11');
    expect(requiredDotnetSdks('10.0.404, 11.0.100-rc.1.25451.107')).toEqual(['10.0.404', '11.0.100-rc.1.25451.107']);
  });

  test('pins a different hash for the jq binary of every platform', () => {
    const config = loadToolchainConfig();
    const hashes = ['linux', 'darwin', 'win32'].flatMap((os) => ['x64', 'arm64'].map((cpu) => config[getJqArtifact(config.jq, os, cpu).sha256Key]));
    expect(new Set(hashes).size).toBe(6);
  });
});

describe('the tools', () => {
  test('jq is the release binary for the platform, and an unknown platform is refused by name', () => {
    expect(getJqArtifact('1.8.2', 'win32', 'x64').downloadUrl).toBe('https://github.com/jqlang/jq/releases/download/jq-1.8.2/jq-windows-amd64.exe');
    expect(getJqArtifact('1.8.2', 'darwin', 'arm64')).toMatchObject({ assetName: 'jq-macos-arm64', sha256Key: 'jqSha256MacosArm64' });
    expect(() => getJqArtifact('1.8.2', 'freebsd', 'x64')).toThrow('freebsd/x64');
  });

  test('a suffixed jq is not the release', () => {
    expect(extractJqVersion('jq-1.8.2\n')).toBe('1.8.2');
    expect(() => extractJqVersion('jq-1.8.2-dirty')).toThrow();
  });

  test('gh is unpacked into its own version directory', () => {
    expect(getGhArtifactInfo('2.92.0').binDirectory.replaceAll('\\', '/')).toEndWith('/.materia/tools/gh/2.92.0/bin');
  });

  test("a file's hash is its lowercase SHA-256, and an unreadable file has none", () => {
    const file = join(directory, 'jq.txt');
    writeFileSync(file, 'jq');
    expect(fileSha256(file)).toBe('c84d384f2a25cca2a8fde5eb61b0f81f728e5f778a232211b176ea80143877bc');
    expect(fileSha256(join(directory, 'none'))).toBeNull();
  });

  test("Rust is the GNU-host toolchain on Windows x64 only, and rustup's own host elsewhere", () => {
    expect(getRustHostTriple('win32', 'x64')).toBe(WINDOWS_GNU_HOST);
    expect(getRustHostTriple('win32', 'arm64')).toBeNull();
    expect(getRustHostTriple('linux', 'x64')).toBeNull();
    expect(getPinnedRustToolchain('1.100.1', WINDOWS_GNU_HOST)).toBe('1.100.1-x86_64-pc-windows-gnu');
    expect(isPinnedRustToolchain('1.100.1-x86_64-pc-windows-msvc', '1.100.1', WINDOWS_GNU_HOST)).toBe(false);
    expect(isPinnedRustToolchain('1.100.1-aarch64-apple-darwin', '1.100.1', null)).toBe(true);
    expect(isPinnedRustToolchain('1.100.10-aarch64-apple-darwin', '1.100.1', null)).toBe(false);
  });

  test('gcc is the archive its hash was taken from', () => {
    expect(getMingwArtifact('16.2.0-rt_v14-rev1').archiveName).toBe('x86_64-16.2.0-release-posix-seh-msvcrt-rt_v14-rev1.7z');
  });
});

describe('installing a tool through Proto', () => {
  /** An install that fails the first `failures` times. The pauses are recorded, not slept. */
  function attempt(failures: number, present = false) {
    let calls = 0;
    const pauses: number[] = [];
    const install = () => { if (++calls <= failures) throw new Error('download failed'); };
    return { outcome: installProtoTool(install, () => present, { sleep: (ms) => void pauses.push(ms) }), calls, pauses };
  }

  test('retries a failed download twice, waiting longer each time', () => {
    expect(attempt(0)).toEqual({ outcome: 'installed', calls: 1, pauses: [] });
    expect(attempt(2)).toEqual({ outcome: 'installed', calls: 3, pauses: [5_000, 15_000] });
  });

  test('gives up after three, and says whether an earlier install is still there', () => {
    expect(attempt(5)).toMatchObject({ outcome: 'missing', calls: 3 });
    expect(attempt(5, true).outcome).toBe('failed-but-present');
  });

  test("uses the plugin versions of the pinned Proto, so a new Proto pin needs PROTO_PLUGINS checked", () => {
    expect(loadToolchainConfig().proto).toBe('0.64.0');
    expect(Object.keys(PROTO_PLUGINS)).toEqual(['bun', 'node', 'pnpm', 'moon']);
  });

  test('names each tool that has no shim', () => {
    expect(toolsMissingShims(['bun', 'node', 'moon'], (tool) => tool !== 'moon')).toEqual(['moon']);
  });
});

describe('the startup scripts', () => {
  const windows = process.platform === 'win32';
  const file = (path: string) => fileURLToPath(new URL(`../baseline/${path}`, import.meta.url));
  /** One function's text, from a script that cannot be loaded without running it. */
  const functionOf = (path: string, start: string) => {
    const text = readFileSync(file(path), 'utf8');
    const from = text.indexOf(start);
    expect(from).toBeGreaterThan(-1);
    return text.slice(from, text.indexOf('\n}\n', from) + 3);
  };
  const lines = (command: string, args: string[]) => {
    const { status, stdout, stderr } = spawnSync(command, args, { encoding: 'utf8' });
    expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
    return stdout.trim().split(/\r?\n/);
  };
  const powershell = (script: string) => lines('powershell', ['-NoProfile', '-Command', `Set-StrictMode -Version Latest; $ErrorActionPreference = 'Stop'\n${script}`]);

  // The SDK that is there, the one to install, and whether the first is newer.
  const CASES: [string, string, boolean][] = [
    ['11.0.100', '10.0.404', true],
    ['10.0.404', '11.0.100', false],
    ['10.0.404', '10.0.100', true],
    ['11.0.100', '11.0.100-rc.2.26473.1', true],
    ['11.0.100-rc.2.26473.1', '11.0.100', false],
    ['11.0.100-rc.1.26425.128', '11.0.100-preview.7.26365.1', true],
    ['11.0.100-preview.7.26365.1', '11.0.100-rc.1.26425.128', false],
    ['11.0.100-preview.10.1', '11.0.100-preview.9.1', true],
    ['NuGetFallbackFolder', '10.0.404', false],
  ];
  const roots = () => CASES.map(([there], index) => {
    const root = join(directory, `dotnet-${index}`);
    mkdirSync(join(root, 'sdk', there), { recursive: true });
    return root;
  });

  test.skipIf(!windows)('keep the dotnet program of a newer SDK, on Windows', () => {
    const calls = roots().map((root, index) => `Test-NewerSdk '${root}' '${CASES[index]![1]}'`);
    expect(powershell(`. '${file('scripts/bootstrap-environment/machine-wide.ps1')}'\n${calls.join('\n')}\nTest-NewerSdk 'Z:\\none' '10.0.404'`))
      .toEqual([...CASES.map(([, , newer]) => (newer ? 'True' : 'False')), 'False']);
  });

  test.skipIf(windows)('keep the dotnet program of a newer SDK, and name the oldest first, on macOS and Linux', () => {
    const text = readFileSync(file('startup.sh'), 'utf8');
    const functions = `${/^sort_sdks\(\) .*$/m.exec(text)![0]}\n${functionOf('startup.sh', 'has_newer_sdk() {')}`;
    const calls = roots().map((root, index) => `if has_newer_sdk '${root}' '${CASES[index]![1]}'; then echo true; else echo false; fi`);
    expect(lines('bash', ['-c', `set -euo pipefail\n${functions}\n${calls.join('\n')}\nif has_newer_sdk /none 10.0.404; then echo true; else echo false; fi`]))
      .toEqual([...CASES.map(([, , newer]) => String(newer)), 'false']);
    expect(lines('bash', ['-c', `set -euo pipefail\n${functions}\nprintf '11.0.100 10.0.404 11.0.100-rc.1.2 ' | tr ' ' '\\n' | sort_sdks`]))
      .toEqual(['10.0.404', '11.0.100-rc.1.2', '11.0.100']);
  });

  test.skipIf(!windows)('try a download three times, and end with the first error', () => {
    const retries = functionOf('startup.ps1', 'function Invoke-WithRetries');
    const script = (body: string) => powershell(`function Start-Sleep([int]$Seconds) { "pause $Seconds" }\nfunction Write-Host { }\n${retries}\n$script:n = 0\n${body}`);
    expect(script("Invoke-WithRetries { $script:n++; if ($script:n -lt 3) { throw 'no' }; 'done' }")).toEqual(['pause 5', 'pause 15', 'done']);
    expect(script('try { Invoke-WithRetries { $script:n++; throw "error $script:n" } } catch { "$_ after $script:n" }')).toEqual(['pause 5', 'pause 15', 'error 1 after 3']);
  });
});

describe('a version named outside toolchain.jsonc', () => {
  const pins = { bun: '1.4.5', dotnet: '10.0.404,11.0.100', node: '26.13.1', pnpm: '12.24.0', rust: '1.100.1' };

  test('passes when it is the pin', () => {
    expect(pinProblems('.node-version', '26.13.1\n', pins)).toEqual([]);
    expect(pinProblems('rust-toolchain.toml', '[toolchain]\nchannel = "1.100.1"\n', pins)).toEqual([]);
    expect(pinProblems('app/package.json', '{"packageManager":"pnpm@12.24.0+sha512.abc","devDependencies":{"@types/bun":"1.4.5"}}', pins)).toEqual([]);
    expect(pinProblems('package.json', '{"name":"x"}', pins)).toEqual([]);
    expect(pinProblems('global.json', '{"sdk":{"version":"10.0.404","rollForward":"latestPatch"}}', pins)).toEqual([]);
    expect(pinProblems('site/global.json', '{"sdk":{"version":"11.0.100"}}', pins)).toEqual([]);
    const two = { ...pins, dotnet: '10.0.404,10.0.500' };
    expect(pinProblems('global.json', '{"sdk":{"version":"10.0.404"}}', two)).toEqual([]);
    expect(pinProblems('global.json', '{"tools":{"version":"1.2.3"},"sdk":{"version":"10.0.404"}}', pins)).toEqual([]);
  });

  test('is reported when it is not, a range included', () => {
    expect(pinProblems('.node-version', 'v26.0.0', pins)).toEqual(['.node-version: Node is 26.0.0, and the pin is 26.13.1']);
    expect(pinProblems('src/rust-toolchain.toml', 'channel = "stable"', pins)).toHaveLength(1);
    expect(pinProblems('package.json', '{"packageManager":"pnpm@11.0.0","devDependencies":{"@types/bun":"^1.4.5"}}', pins)).toHaveLength(2);
    expect(pinProblems('global.json', '{"sdk":{"version":"10.0.300"}}', pins)).toEqual(['global.json: the .NET SDK is 10.0.300, and the pin is 10.0.404']);
    expect(pinProblems('global.json', '{"sdk":{"version":"9.0.100"}}', pins)).toEqual(['global.json: the .NET SDK is 9.0.100, and the pin is one of 10.0.404,11.0.100']);
  });

  test('is asked for when a global.json names none', () => {
    for (const text of ['{"msbuild-sdks":{}}', '{"sdk":{"rollForward":"latestPatch"}}', '{"sdk":{},"tools":{"version":"10.0.404"}}']) {
      expect(pinProblems('global.json', text, pins)).toEqual(['global.json: it names no .NET SDK version, so any SDK is used. Name one of 10.0.404,11.0.100']);
      expect(withPins('global.json', text, pins)).toBe(text);
    }
  });

  test('is found in a global.json with comments, other versions and objects before it', () => {
    const file = (version: string) => `{
      // "sdk": { "version": "9.0.100" },
      "msbuild-sdks": { "sdk": { "version": "1.0.0" }, "version": "2.0.0" },
      "sdk": { /* "version": "9.0.200" */ "paths": [".dotnet", "$host$"], "x": { "version": "3.0.0" }, "errorMessage": "see \\"version\\": {",
        "version": "${version}" }
    }`;
    expect(pinProblems('global.json', file('10.0.300'), pins)).toEqual(['global.json: the .NET SDK is 10.0.300, and the pin is 10.0.404']);
    expect(withPins('global.json', file('10.0.300'), pins)).toBe(file('10.0.404'));
    expect(pinProblems('global.json', '{ // "sdk": { "version": "10.0.404" }\n}', pins)).toHaveLength(1);
  });

  test('becomes the last pinned SDK of its major', () => {
    const two = { ...pins, dotnet: '10.0.404,10.0.500,11.0.100' };
    expect(withPins('global.json', '{"sdk":{"version":"10.0.300"}}', two)).toBe('{"sdk":{"version":"10.0.500"}}');
  });

  test('is corrected in place, and nothing else in the file moves', () => {
    const corrected: [string, string, string][] = [
      ['.node-version', 'v26.0.0\n', '26.13.1\n'],
      ['rust-toolchain.toml', '[toolchain]\nchannel = "stable"\nprofile = "minimal"\n', '[toolchain]\nchannel = "1.100.1"\nprofile = "minimal"\n'],
      ['global.json', '\uFEFF{\r\n  "sdk": { "version": "10.0.300", "rollForward": "latestPatch" }\r\n}', '\uFEFF{\r\n  "sdk": { "version": "10.0.404", "rollForward": "latestPatch" }\r\n}'],
      ['package.json', '{"version":"3.0.0","packageManager":"pnpm@11.0.0+sha512.abc","devDependencies":{"@types/bun":"^1.4.0","lit":"^3.0.0"}}', '{"version":"3.0.0","packageManager":"pnpm@12.24.0","devDependencies":{"@types/bun":"1.4.5","lit":"^3.0.0"}}'],
      ['package.json', '{"packageManager":"pnpm@12.24.0+sha512.abc","devDependencies":{"@types/bun":"1.4.0"}}', '{"packageManager":"pnpm@12.24.0+sha512.abc","devDependencies":{"@types/bun":"1.4.5"}}'],
    ];
    for (const [path, before, after] of corrected) {
      expect(withPins(path, before, pins)).toBe(after);
      expect(pinProblems(path, after, pins)).toEqual([]);
    }
  });

  test('is left for a person when no .NET of that major is pinned', () => {
    const text = '{"sdk":{"version":"9.0.100"}}';
    expect(withPins('global.json', text, pins)).toBe(text);
  });
});
