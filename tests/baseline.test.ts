/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 *
 *  2027-01-02  Mark Stega & Claude
 *              More time for each test, for a slow Windows runner
 */

/** Runs the copy tool as a repository would, against a small baseline with three releases and a preview. */

import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';

// Each test starts Git many times, which once took more than Bun's 5 seconds on a slow Windows runner.
setDefaultTimeout(30_000);

const TOOL = resolve(import.meta.dir, '../baseline/scripts/baseline.ts');
let root = '';
let source = '';
let repository = '';
let count = 0;

function run(command: string[], cwd: string): { code: number; output: string } {
  const result = Bun.spawnSync(command, { cwd });
  return { code: result.exitCode, output: result.stdout.toString() + result.stderr.toString() };
}

function git(cwd: string, ...args: string[]): void {
  const { code, output } = run(['git', '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], cwd);
  if (code !== 0) throw new Error(output);
}

const tool = (...args: string[]) => run([process.execPath, TOOL, ...args], repository);
const install = (tag: string) => expect(tool('update', tag, '--from', source)).toMatchObject({ code: 0 });
const inCopy = (file: string) => join(repository, 'materia-baseline', file);
const read = (file: string) => readFileSync(inCopy(file), 'utf8');

function release(tag: string, files: Record<string, string | null>): void {
  for (const [file, content] of Object.entries(files)) {
    const path = join(source, 'baseline', file);
    if (content === null) rmSync(path);
    else writeFileSync(path, content);
  }
  git(source, 'add', '-A');
  git(source, 'commit', '-qm', tag);
  git(source, 'tag', tag);
}

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'baseline-test-'));
  source = join(root, 'source');
  mkdirSync(join(source, 'baseline', 'rules'), { recursive: true });
  git(source, 'init', '-q', '-b', 'main');
  writeFileSync(join(source, '.gitattributes'), '* text=auto eol=lf\n');
  release('1.2.0', { 'top.txt': 'top\n', 'rules/common.md': 'one\ntwo\n', 'rules/retired.md': 'old\n' });
  release('1.9.0', { 'rules/common.md': 'one\nTWO\n', 'rules/retired.md': null, 'rules/added.md': 'new\n' });
  release('1.10.0', { 'top.txt': 'newest\n' });
  release('1.11.0-preview.1', { 'top.txt': 'preview\n' });
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

beforeEach(() => {
  repository = join(root, `repository-${count++}`);
  mkdirSync(repository);
  git(repository, 'init', '-q', '-b', 'main');
});

test('a first install is an exact copy, and check passes', () => {
  install('1.2.0');
  expect(read('rules/common.md')).toBe('one\ntwo\n');
  expect(JSON.parse(read('manifest.json'))).toMatchObject({ release: '1.2.0', source });
  expect(tool('check')).toMatchObject({ code: 0 });
  expect(tool('check', '--release', '--from', source)).toMatchObject({ code: 0 });
});

test('an update changes, adds and removes files', () => {
  install('1.2.0');
  expect(tool('update', '1.9.0')).toMatchObject({ code: 0 });
  expect(read('rules/common.md')).toBe('one\nTWO\n');
  expect(read('rules/added.md')).toBe('new\n');
  expect(existsSync(inCopy('rules/retired.md'))).toBe(false);
  expect(tool('check')).toMatchObject({ code: 0 });
});

test('without a tag, update takes the highest release by number, and no preview', () => {
  install('1.2.0');
  expect(tool('update')).toMatchObject({ code: 0 });
  expect(JSON.parse(read('manifest.json')).release).toBe('1.10.0');
  expect(read('top.txt')).toBe('newest\n');
});

test('previews are ordered by number, come before their full release, and are taken only from a preview or nothing', () => {
  const previews = join(root, 'previews');
  mkdirSync(join(previews, 'baseline'), { recursive: true });
  git(previews, 'init', '-q', '-b', 'main');
  const tag = (name: string) => {
    writeFileSync(join(previews, 'baseline', 'top.txt'), `${name}\n`);
    git(previews, 'add', '-A');
    git(previews, 'commit', '-qm', name);
    git(previews, 'tag', name);
  };
  const update = () => {
    expect(tool('update', '--from', previews)).toMatchObject({ code: 0 });
    return read('top.txt').trim();
  };
  ['1.0.0-preview.2', '1.0.0-preview.10'].forEach(tag);
  expect(update()).toBe('1.0.0-preview.10');
  tag('1.0.0');
  expect(update()).toBe('1.0.0');
  tag('1.1.0-preview.1');
  expect(update()).toBe('1.0.0');
  expect(tool('update', '1.1.0-preview.1')).toMatchObject({ code: 0 });
  tag('1.1.0-preview.2');
  expect(update()).toBe('1.1.0-preview.2');
});

const localChanges: [string, string, () => void][] = [
  // The release does not touch this file: a merging tool would keep the edit and say nothing.
  ['an edit to a file the release does not change', 'edited: materia-baseline/top.txt', () => appendFileSync(inCopy('top.txt'), 'mine\n')],
  ['an edit to a line the release changes', 'edited: materia-baseline/rules/common.md', () => writeFileSync(inCopy('rules/common.md'), 'one\nmine\n')],
  ['a removed file', 'missing: materia-baseline/top.txt', () => rmSync(inCopy('top.txt'))],
  ['an added file', 'not from the baseline: materia-baseline/rules/mine.md', () => writeFileSync(inCopy('rules/mine.md'), 'mine\n')]
];
for (const [name, message, change] of localChanges) {
  test(`${name} fails the check, and update refuses and changes nothing`, () => {
    install('1.2.0');
    change();
    const checked = tool('check');
    expect(checked.code).toBe(1);
    expect(checked.output).toContain(message);
    const updated = tool('update', '1.9.0');
    expect(updated.code).toBe(1);
    expect(updated.output).toContain(message);
    expect(JSON.parse(read('manifest.json')).release).toBe('1.2.0');
    expect(existsSync(inCopy('rules/added.md'))).toBe(false);
  });
}

test('CRLF line endings are not an edit', () => {
  install('1.2.0');
  writeFileSync(inCopy('rules/common.md'), 'one\r\ntwo\r\n');
  expect(tool('check')).toMatchObject({ code: 0 });
  expect(tool('update', '1.9.0')).toMatchObject({ code: 0 });
});

test('check --release finds an edit whose hash was written into the manifest too', () => {
  install('1.2.0');
  appendFileSync(inCopy('top.txt'), 'mine\n');
  const manifest = JSON.parse(read('manifest.json'));
  manifest.files['top.txt'] = new Bun.CryptoHasher('sha256').update('top\nmine\n').digest('hex');
  writeFileSync(inCopy('manifest.json'), JSON.stringify(manifest));
  expect(tool('check')).toMatchObject({ code: 0 });
  const checked = tool('check', '--release', '--from', source);
  expect(checked.code).toBe(1);
  expect(checked.output).toContain('edited: materia-baseline/top.txt');
});

test('check --release does not believe a manifest that names another source, or something that is not a release', () => {
  install('1.2.0');
  // Offline: it stops before it reads materia-baseline.
  const elsewhere = tool('check', '--release');
  expect(elsewhere.code).toBe(1);
  expect(elsewhere.output).toContain('not from https://github.com/materia-technologies-inc/materia-baseline.git');
  git(source, 'branch', '-f', 'mine', '1.2.0');
  expect(tool('update', 'mine')).toMatchObject({ code: 0 });
  const branch = tool('check', '--release', '--from', source);
  expect(branch.code).toBe(1);
  expect(branch.output).toContain("'mine', which is not a release");
});

test('a branch with the name of a release is not taken for it', () => {
  git(source, 'branch', '-f', '1.2.0', '1.10.0');
  try {
    install('1.2.0');
    expect(read('top.txt')).toBe('top\n');
  } finally {
    git(source, 'update-ref', '-d', 'refs/heads/1.2.0');
  }
});

test('a directory of the same name that is not a copy is left alone', () => {
  mkdirSync(join(repository, 'materia-baseline'));
  writeFileSync(inCopy('mine.txt'), 'mine\n');
  expect(tool('update', '1.2.0', '--from', source).code).toBe(1);
  expect(read('mine.txt')).toBe('mine\n');
  expect(existsSync(inCopy('top.txt'))).toBe(false);
});

test('a release that does not exist changes nothing', () => {
  install('1.2.0');
  expect(tool('update', '9.9.9').code).toBe(1);
  expect(JSON.parse(read('manifest.json')).release).toBe('1.2.0');
  expect(tool('check')).toMatchObject({ code: 0 });
});

describe('a skill', () => {
  const SKILL = 'skills/demo/SKILL.md';
  const placed = () => join(repository, '.claude', SKILL);
  const skills = () => join(root, 'skills-source');
  const take = (tag: string) => tool('update', tag, '--from', skills());

  beforeAll(() => {
    mkdirSync(join(skills(), 'baseline', 'skills', 'demo'), { recursive: true });
    git(skills(), 'init', '-q', '-b', 'main');
    writeFileSync(join(skills(), '.gitattributes'), '* text=auto eol=lf\n');
    const tag = (name: string, skill: string | null) => {
      writeFileSync(join(skills(), 'baseline', 'top.txt'), `${name}\n`);
      if (skill === null) rmSync(join(skills(), 'baseline', SKILL));
      else writeFileSync(join(skills(), 'baseline', SKILL), skill);
      writeFileSync(join(skills(), 'baseline', 'skills', 'demo', 'help.md'), 'help\n');
      git(skills(), 'add', '-A');
      git(skills(), 'commit', '-qm', name);
      git(skills(), 'tag', name);
    };
    tag('1.0.0', 'one\n');
    tag('1.1.0', 'two\n');
    tag('1.2.0', null);
  });

  test('is placed where Claude Code finds it, moves with an update, and goes when the release drops it', () => {
    expect(take('1.0.0')).toMatchObject({ code: 0 });
    expect(readFileSync(placed(), 'utf8')).toBe('one\n');
    expect(existsSync(join(repository, '.claude/skills/demo/help.md'))).toBe(false);
    expect(tool('check')).toMatchObject({ code: 0 });
    expect(take('1.1.0')).toMatchObject({ code: 0 });
    expect(readFileSync(placed(), 'utf8')).toBe('two\n');
    expect(tool('check', '--release', '--from', skills())).toMatchObject({ code: 0 });
    expect(take('1.2.0')).toMatchObject({ code: 0 });
    expect(existsSync(placed())).toBe(false);
    expect(tool('check')).toMatchObject({ code: 0 });
  });

  test('that was edited where it is placed fails the check, and update keeps the edit', () => {
    take('1.0.0');
    appendFileSync(placed(), 'mine\n');
    expect(tool('check')).toMatchObject({ code: 1, output: expect.stringContaining('edited: .claude/skills/demo/SKILL.md') });
    expect(take('1.1.0').code).toBe(1);
    expect(readFileSync(placed(), 'utf8')).toBe('one\nmine\n');
    expect(read('top.txt')).toBe('1.0.0\n');
  });

  test('of the same name that the repository already has is left alone', () => {
    mkdirSync(join(repository, '.claude/skills/demo'), { recursive: true });
    writeFileSync(placed(), 'mine\n');
    expect(take('1.0.0')).toMatchObject({ code: 1, output: expect.stringContaining('.claude/skills/demo/SKILL.md') });
    expect(readFileSync(placed(), 'utf8')).toBe('mine\n');
    expect(existsSync(inCopy('top.txt'))).toBe(false);
  });

  test('that an older copy tool did not place fails the check, and the same update again places it', () => {
    take('1.0.0');
    rmSync(placed());
    expect(tool('check')).toMatchObject({ code: 1, output: expect.stringContaining('update 1.0.0') });
    expect(take('1.0.0')).toMatchObject({ code: 0 });
    expect(tool('check')).toMatchObject({ code: 0 });
  });

  test('with CRLF line endings is not an edit', () => {
    take('1.0.0');
    writeFileSync(placed(), 'one\r\n');
    expect(tool('check')).toMatchObject({ code: 0 });
    expect(take('1.1.0')).toMatchObject({ code: 0 });
  });
});

test('wrong arguments are refused', () => {
  for (const args of [[], ['upgrade'], ['check', '--relase'], ['check', '--from', source], ['check', '--release', '--from'], ['update', '--form', source], ['update', '1.2.0', '--from']]) {
    const result = tool(...args);
    expect(result.code).toBe(1);
    expect(result.output).toContain('Usage:');
  }
});
