/**
 * @license
 * Copyright 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2027-01-02  Mark Stega & Claude
 *              Created
 *
 *  2027-01-02  Mark Stega & Claude
 *              Commits that change only the header or the name, which --base reported
 *
 *  2027-01-02  Mark Stega & Claude
 *              Java, Dockerfiles, a bare copyright sign, and --base beside a file that HEAD does not have.
 *              Generated files that Git ignores, the words of a notice, and folders as arguments
 */

/** Runs the header script on files in a temporary Git repository. */

import { afterAll, beforeAll, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';

import { fix, inspect, LAST_YEAR, parseSettings, updateYears, UsageError, years } from '../baseline/scripts/source-headers.ts';

const SCRIPT = resolve(import.meta.dir, '../baseline/scripts/source-headers.ts');
// Written in pieces, or the check would take the examples here for this repository's own.
const OWNER = ['Materia', 'Technologies, Inc.'].join(' ');
const MIT = { license: 'MIT', exclude: [] };
const PRIVATE = { license: 'SEE LICENSE IN License.md', exclude: [] };
const origin = () => ({ date: '2026-11-21', author: 'Ada Byron & Claude' });
const SPAN = `2026 - ${LAST_YEAR}`;
const LICENSE = `/**\n * @license\n * Copyright ${SPAN} ${OWNER}\n *\n * SPDX-License-Identifier: MIT\n */\n`;
const LOG = '/*\n *  2026-11-21  Ada Byron & Claude\n *              Created\n */\n';
const rules = (path: string, text: string) => inspect(path, text, MIT).findings.map(({ rule }) => rule);

let directory = '';

beforeAll(() => {
  directory = mkdtempSync(join(tmpdir(), 'headers-'));
});

afterAll(() => rmSync(directory, { recursive: true, force: true, maxRetries: 5 }));

test('the years', () => {
  expect(years(LAST_YEAR)).toBe(String(LAST_YEAR));
  expect(years(2024)).toBe(`2024 - ${LAST_YEAR}`);
  for (const old of ['2024-2026', '2024 - 2026', '2024–2026', '2024']) expect(updateYears(`"Copyright ${old} ${OWNER}"`)).toBe(`"Copyright 2024 - ${LAST_YEAR} ${OWNER}"`);
  expect(updateYears(`Copyright © 2024-2026 ${OWNER}`)).toBe(`Copyright © 2024 - ${LAST_YEAR} ${OWNER}`);
  expect(updateYears(`"© 2024–2026 ${OWNER}"`)).toBe(`"© 2024 - ${LAST_YEAR} ${OWNER}"`);
  expect(updateYears('Copyright 2021-2024 Google LLC')).toBe('Copyright 2021-2024 Google LLC');
});

test('a file with no header gets one, in each language, and a second run changes nothing', () => {
  expect(fix('a.ts', 'run();\n', MIT, origin)).toBe(`${LICENSE}\n${LOG}\nrun();\n`);
  const swift = fix('Package.swift', '// swift-tools-version:6.0\nimport X\n', PRIVATE, origin);
  expect(swift).toBe(`// swift-tools-version:6.0\n//\n// Copyright ${SPAN} ${OWNER}\n//\n// SPDX-License-Identifier: SEE LICENSE IN License.md\n//\n\n//  2026-11-21  Ada Byron & Claude\n//              Created\n\nimport X\n`);
  expect(fix('a.sh', '#!/bin/sh\necho\n', MIT, origin)).toBe(`#!/bin/sh\n#\n# Copyright ${SPAN} ${OWNER}\n#\n# SPDX-License-Identifier: MIT\n#\n\necho\n`);
  expect(fix('Dockerfile', '# syntax=docker/dockerfile:1\nFROM scratch\n', MIT, origin)).toBe(`# syntax=docker/dockerfile:1\n#\n# Copyright ${SPAN} ${OWNER}\n#\n# SPDX-License-Identifier: MIT\n#\n\nFROM scratch\n`);
  expect(rules('A.java', `${LICENSE}\nclass A {}\n`)).toEqual(['no-log']);
  expect(fix('a.vue', '<template/>\n', MIT, origin)).toStartWith(`<!--\n  @license\n  Copyright ${SPAN} ${OWNER}\n\n  SPDX-License-Identifier: MIT\n-->\n\n<template/>`);
  for (const path of ['a.ts', 'a.js', 'a.cs', 'a.rs', 'a.css', 'a.scss', 'a.razor', 'a.svelte', 'a.ps1', 'a.py', 'A.java', 'Dockerfile', 'web/api.Dockerfile', 'Dockerfile.api']) {
    const once = fix(path, 'body\n', MIT, origin);
    expect(rules(path, once)).toEqual([]);
    expect(fix(path, once, MIT, origin)).toBe(once);
  }
});

test('line endings and the byte order mark stay', () => {
  const fixed = fix('a.ts', '\uFEFFa();\r\nb();\r\n', MIT, origin);
  expect(fixed).toStartWith('\uFEFF/**\r\n');
  expect(fixed.replaceAll('\r\n', '')).not.toContain('\n');
});

test('what a first comment says besides the license is kept', () => {
  const fixed = fix('a.ts', `/**\n * Copyright 2026 ${OWNER} All rights reserved.\n *\n * @fileoverview Counts.\n *\n * Twice.\n */\nrun();\n`, MIT, origin);
  expect(fixed).toBe(`${LICENSE}\n${LOG}\n/**\n * @fileoverview Counts.\n *\n * Twice.\n */\nrun();\n`);
});

test('a description above our copyright line leaves the license block', () => {
  const described = `/**\n * @fileoverview Counts.\n *\n * Copyright 2026 ${OWNER} All rights reserved.\n */\nrun();\n`;
  const expected = `${LICENSE}\n${LOG}\n/**\n * @fileoverview Counts.\n */\nrun();\n`;
  expect(fix('a.ts', described, MIT, origin)).toBe(expected);
  // What 1.0.0-preview.8 made of it, and passed.
  const wrong = `${LICENSE.replace(' */\n', '')} *\n * @fileoverview Counts.\n *\n * Copyright ${SPAN} ${OWNER} All rights reserved.\n */\n\n${LOG}\nrun();\n`;
  expect(rules('a.ts', wrong)).toEqual(['license']);
  expect(fix('a.ts', wrong, MIT, origin).match(/Copyright/g)).toHaveLength(1);
  expect(rules('a.ts', fix('a.ts', wrong, MIT, origin))).toEqual(['displaced-log']);
});

test('another owner\'s notice is never changed', () => {
  const derived = `//\n// Copyright 2024-2026 ${OWNER}\n//\n// SPDX-License-Identifier: MIT\n//\n// Original copyright: Copyright 2021-2024 Google LLC\n//                     // spaced as it was\n//\n\n//  2024-02-03  Ada Byron\n//              Created\n\nclass A;\n`;
  expect(rules('a.cs', derived)).toEqual(['years']);
  expect(fix('a.cs', derived, MIT, origin)).toBe(derived.replace('2024-2026', `2024 - ${LAST_YEAR}`));
  // Its license line is wrong, so the block is written anew around the notice.
  expect(fix('a.cs', derived.replace('SPDX-License-Identifier: MIT', 'SPDX-License-Identifier: X'), MIT, origin)).toContain('//\n// Original copyright: Copyright 2021-2024 Google LLC\n//                     // spaced as it was\n//\n');
  const theirs = '/* Copyright 2019 Someone Else */\nrun();\n';
  expect(fix('a.ts', theirs, MIT, origin)).toBe(theirs);
  expect(rules('a.ts', theirs)).toEqual(['no-license']);
});

test('a notice must be one the settings list, to the space', () => {
  const notice = ['Original source: https://example.com', '', 'Original license: // One.', '                  // Two.'];
  const derived = `//\n// Copyright ${SPAN} ${OWNER}\n//\n// SPDX-License-Identifier: MIT\n//\n${notice.map((line) => `// ${line}`.trimEnd()).join('\n')}\n//\n\n//  2026-11-21  Ada Byron\n//              Created\n\nclass A;\n`;
  const found = (text: string, notices?: string[][]) => inspect('a.cs', text, { ...MIT, ...(notices && { notices }) }).findings.map(({ rule, line }) => `${rule} ${line}`);
  expect(found(derived)).toEqual([]);
  expect(found(derived, [['Another'], notice])).toEqual([]);
  for (const [from, to] of [['One.', 'one.'], ['//                   // Two.', '// // Two.'], ['//                   // Two.\n', '']] as const) expect(found(derived.replace(from, to), [notice])).toEqual(['notice 6']);
  const generated = derived.replace(/\/\/ Original source[^]*Two\./, '// This work is program generated and should not be edited.');
  expect(found(generated, [notice])).toEqual([]);
  expect(found(generated.replace('should', 'must'), [notice])).toEqual(['notice 6']);
});

test('a generated file needs no change log', () => {
  const generated = LICENSE.replace('MIT\n', 'MIT\n *\n * This work is program generated and should not be edited.\n');
  expect(rules('a.ts', `${generated}\nrun();\n`)).toEqual([]);
  expect(rules('a.ts', `${LICENSE}\nrun();\n`)).toEqual(['no-log']);
  expect(rules('a.d.ts', `${LICENSE}\nrun();\n`)).toEqual([]);
});

test('mistakes in a change log', () => {
  const log = (text: string) => rules('a.ts', `${LICENSE}\n${text}\nrun();\n`);
  expect(log(LOG)).toEqual([]);
  expect(log(LOG.replace(' */', ' *\n *  2026-12-01  Ada Byron\n *              More\n */'))).toEqual([]);
  expect(log(LOG.replace(' */', ' *  2026-12-01  Ada Byron\n *              More\n */'))).toEqual(['log']);
  expect(log(LOG.replace('11-21', '13-41'))).toEqual(['log']);
  expect(log(LOG.replace(' *              Created\n', ''))).toEqual(['log']);
  expect(log(`import 'x';\n\n${LOG}`)).toEqual(['displaced-log']);
  expect(rules('a.ts', `${LICENSE}${LOG}\nrun();\n`)).toEqual(['log']);
  expect(rules('a.ts', `${LICENSE.replace('@license', 'x')}\n${LOG}`)).toEqual(['license']);
});

test('writing a header is not a change of the code', () => {
  const notice = `/**\n * @license\n * Copyright 2026 ${OWNER}\n *\n * SPDX-License-Identifier: MIT\n *\n * Original copyright: Copyright 2021 Google LLC\n */\n\nrun();\n`;
  const described = `/**\n * Copyright 2026 ${OWNER}\n *\n * @fileoverview Runs.\n */\nrun();\n`;
  for (const before of ['run();\n', `${LOG}\nrun();\n`, notice, described]) {
    const after = fix('a.ts', before, MIT, origin);
    expect(after).not.toBe(before);
    expect(inspect('a.ts', after, MIT)).toMatchObject({ findings: [], body: inspect('a.ts', before, MIT).body });
  }
  const code = (text: string) => inspect('a.ts', `${LICENSE}\n${LOG}\n${text}`, MIT).body;
  expect(code('// run();\n')).not.toBe(code('run();\n'));
});

test('the settings', () => {
  expect(parseSettings('{ "license": "MIT", /* why */ "exclude": ["a/**"], }')).toEqual({ license: 'MIT', exclude: ['a/**'] });
  expect(parseSettings('{ "license": "MIT", "generated": ["a"], "notices": [["b", "c"]] }')).toEqual({ license: 'MIT', exclude: [], generated: ['a'], notices: [['b', 'c']] });
  for (const text of ['', '{}', '{ "license": "" }', '{ "license": "MIT", "exclude": "a" }', '{ "license": "MIT", "excluded": [] }', '{ "license": "MIT", "generated": "a" }', '{ "license": "MIT", "notices": ["a"] }', '{ "license": "MIT", "notices": [[]] }', '{']) expect(() => parseSettings(text)).toThrow(UsageError);
});

test('in a repository', () => {
  const environment: Record<string, string | undefined> = { ...process.env, GIT_CONFIG_GLOBAL: join(directory, 'none'), GIT_CONFIG_NOSYSTEM: '1', CLAUDECODE: '' };
  const git = (args: string[], date = '2026-11-21', name = 'Ada Byron') => {
    const at = `${date}T12:00:00Z`;
    const result = Bun.spawnSync(['git', '-c', `user.name=${name}`, '-c', 'user.email=a@example.com', ...args], { cwd: directory, env: { ...environment, TZ: 'UTC', GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } });
    if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  };
  const run = (...args: string[]) => {
    const result = Bun.spawnSync([process.execPath, SCRIPT, ...args], { cwd: directory, env: environment });
    return { code: result.exitCode, output: result.stdout.toString() + result.stderr.toString() };
  };
  const write = (path: string, text: string | Uint8Array) => {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), text);
  };
  const read = (path: string) => readFileSync(join(directory, path), 'utf8');

  git(['init', '-q', '-b', 'main']);
  git(['config', 'user.name', 'Ada Byron']);
  expect(run().code).toBe(2);
  write('source-headers.jsonc', '{ "license": "MIT", "exclude": ["fixtures/**"] }');
  write('a.ts', 'a();\n');
  write('source/documentation/code.ts', 'c();\n');
  write('replacement.ts', 'const unknown = "\uFFFD";\n');
  write('LICENSE', `Copyright (c) 2026 ${OWNER}\n`);
  for (const path of ['materia-baseline/b.ts', 'documentation/research/c.ts', 'fixtures/d.ts']) write(path, 'b();\n');
  git(['add', '-A']);
  git(['commit', '-q', '-m', 'One\n\nCo-Authored-By: Claude <noreply@anthropic.com>']);
  git(['mv', 'a.ts', 'renamed.ts']);
  git(['commit', '-q', '-m', 'Two'], '2026-12-01', 'Bo Chen');

  expect(run().code).toBe(1);
  expect(run('--apply').code).toBe(0);
  expect(read('renamed.ts')).toBe(`${LICENSE}\n${LOG}\na();\n`);
  expect(read('replacement.ts')).toContain('Created');
  expect(read('source/documentation/code.ts')).toContain('Created');
  expect(read('LICENSE')).toBe(`Copyright (c) ${SPAN} ${OWNER}\n`);
  for (const path of ['materia-baseline/b.ts', 'documentation/research/c.ts', 'fixtures/d.ts']) expect(read(path)).toBe('b();\n');

  write('latin.ts', new Uint8Array([0x2f, 0x2f, 0xe9, 0x0a]));
  expect(run().output).toContain('latin.ts:1  [encoding]');
  rmSync(join(directory, 'latin.ts'));

  git(['add', '-A']);
  git(['commit', '-q', '-m', 'Headers'], '2026-12-02');
  git(['checkout', '-q', '-b', 'work']);
  expect(run('--base', 'main').code).toBe(0);
  write('renamed.ts', `${read('renamed.ts')}more();\n`);
  git(['commit', '-q', '-am', 'More'], '2026-12-05');
  expect(run('--base', 'main').output).toContain('renamed.ts:1  [stale-log]');
  const entry = (author: string) => write('renamed.ts', read('renamed.ts').replace(/( \*  2026-12-05.*\n.*\n \*\n)?(?= \*\/\n\na)/, ` *\n *  2026-12-05  ${author}\n *              More\n`));
  entry('Bo Chen');
  git(['commit', '-q', '-am', 'Entry'], '2026-12-05');
  expect(run('--base', 'main').output).toContain('renamed.ts:1  [author]');
  write('renamed.ts', read('renamed.ts').replace('Bo Chen', 'Ada Byron & Claude'));
  git(['commit', '-q', '-am', 'Author'], '2026-12-05');
  expect(run('--base', 'main')).toEqual({ code: 0, output: expect.stringContaining('are right') });

  // A commit that only renames the file, or writes only the years, asks for no entry, however late it is.
  git(['mv', 'renamed.ts', 'again.ts']);
  write('again.ts', read('again.ts').replace(SPAN, '2026'));
  git(['commit', '-q', '-am', 'Rename'], '2026-12-20', 'Bo Chen');
  expect(run('--apply').code).toBe(0);
  expect(run('--base', 'main').output).toContain('are right');
  git(['commit', '-q', '-am', 'Years'], '2026-12-21');
  expect(run('--base', 'main').output).toContain('are right');
  // Nor does a file that the branch added and changed before it had a log.
  write('new.ts', 'one();\n');
  git(['add', '-A']);
  git(['commit', '-q', '-m', 'New'], '2026-12-22');
  write('new.ts', 'two();\n');
  git(['commit', '-q', '-am', 'Changed'], '2026-12-24');
  run('--apply');
  git(['commit', '-q', '-am', 'Headers'], '2026-12-26');
  expect(read('new.ts')).toContain('2026-12-22  Ada Byron\n');
  expect(run('--base', 'main').output).toContain('are right');
  write('new.ts', read('new.ts').replace('two', 'three'));
  // Beside it, a file that HEAD does not have, whose name has a space.
  write('a b.ts', `${LICENSE}\n${LOG}\nb();\n`);
  const uncommitted = run('--base', 'main').output;
  expect(uncommitted).toContain('new.ts:1  [stale-log]');
  expect(uncommitted).toContain('a b.ts:1  [stale-log]');
  expect(uncommitted).toContain('2 problems');
  rmSync(join(directory, 'a b.ts'));
  git(['commit', '-q', '-am', 'Code'], '2026-12-28');
  expect(run('--base', 'main').output).toContain('the code changed on 2026-12-28, and the newest entry is from 2026-12-22');
  git(['mv', 'new.ts', 'newer.ts']);
  git(['commit', '-q', '-m', 'Rename'], '2026-12-29');
  expect(run('--base', 'main').output).toContain('newer.ts:1  [stale-log] the code changed on 2026-12-28');

  // Generated files that Git ignores are checked when the settings name them, and never written.
  write('.gitignore', '.generated/\n');
  write('app/.generated/made.ts', 'made();\n');
  write('app/.generated/node_modules/theirs.ts', 'theirs();\n');
  write('app/.generated/right.ts', `${LICENSE}\nmade();\n`);
  expect(run().output).toContain('are right');
  write('source-headers.jsonc', '{ "license": "MIT", "exclude": ["fixtures/**"], "generated": ["app/.generated/**"] }');
  const made = run('--apply');
  expect(made.code).toBe(1);
  expect(made.output).toContain('app/.generated/made.ts:1  [no-license]');
  expect(made.output).toContain('1 problems');
  expect(read('app/.generated/made.ts')).toBe('made();\n');
  expect(run('source').output).toContain('The headers of 1 source files are right.');
  expect(run('./app/').output).toContain('1 problems');
  expect(run('nowhere').code).toBe(2);

  expect(run('--base').code).toBe(2);
  expect(run('--aply').code).toBe(2);
}, 60_000);
