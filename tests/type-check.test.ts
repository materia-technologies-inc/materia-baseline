/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 */

/** Type-checks the scripts as a repository's copy, where that repository's own tsconfig.json does not allow them. */

import { afterAll, beforeAll, expect, test } from 'bun:test';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';

const HERE = resolve(import.meta.dir, '..');
let repository = '';

beforeAll(() => {
  // Below node_modules, where the installed types are found without linking or copying them.
  const cache = join(HERE, 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  repository = mkdtempSync(join(cache, 'type-check-test-'));
  cpSync(join(HERE, 'baseline'), join(repository, 'materia-baseline'), { recursive: true });
  writeFileSync(join(repository, 'tsconfig.json'), JSON.stringify({ compilerOptions: { target: 'ES2021', module: 'ESNext', moduleResolution: 'bundler', types: [], strict: true, noPropertyAccessFromIndexSignature: true } }));
});

afterAll(() => rmSync(repository, { recursive: true, force: true }));

test('every script passes in a repository whose own settings would refuse it', () => {
  const scripts = [...new Bun.Glob('materia-baseline/{scripts,skills}/**/*.ts').scanSync(repository)];
  expect(scripts.length).toBeGreaterThan(10);
  const errors = scripts.flatMap((script) => {
    const { exitCode, stdout, stderr } = Bun.spawnSync([process.execPath, 'check', script], { cwd: repository });
    return exitCode === 0 ? [] : [`${script}\n${stdout}${stderr}`];
  });
  expect(errors).toEqual([]);
}, 60_000);
