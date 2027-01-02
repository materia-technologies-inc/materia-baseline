/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-31  Mark Stega & Claude
 *              Created
 */

/** Runs the issue scripts in a temporary repository against a GitHub that is only in memory. */

import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';

import { main as ensureLabels } from '../baseline/skills/repository-issue/scripts/ensure-labels.ts';
import { type Gh, main as fileIssue } from '../baseline/skills/repository-issue/scripts/file-issue.ts';
import { parseSections } from '../baseline/skills/repository-issue/scripts/issue.ts';
import { managedLabels, parseVocabulary, VOCABULARY } from '../baseline/skills/repository-issue/scripts/taxonomy.ts';
import { formProblems } from '../baseline/skills/repository-issue/scripts/verify-forms.ts';

const AREAS = '"areas": { "app": { "display": "App", "description": "The app" }, "build": { "display": "Build", "description": "The build" } }';
const WITH_SOURCES = `{ ${AREAS}, "sources": { "external": { "display": "External", "description": "Outside" } }, "retiredLabels": ["bug", "wontfix"] }`;
const BODY = '### Summary\n\nIt breaks.\n\n### Where the work lands\n\nThe app.\n\n### Description\n\nDo it.\n\n### Acceptance criteria\n\nIt works.\n';
const FILE = ['--title', 'app: do the thing', '--type', 'task', '--area', 'app,build', '--assignee', 'octocat', '--body-file', 'body.md'];

const start = process.cwd();
let directory = '';
let output = '';
let issues: { number: number; title: string; body: string; labels: string[]; type?: string }[] = [];
let labels: { name: string; color: string; description: string }[] = [];
let visibility = 'PRIVATE';
/** Makes a call fail, when it returns true for its arguments. */
let failing: (args: string[], ownLogin: boolean) => boolean = () => false;
let spies: { mockRestore(): void }[] = [];

const gh: Gh = (args, ownLogin) => {
  const ok = (value: unknown) => ({ code: 0, stdout: typeof value === 'string' ? value : JSON.stringify(value), stderr: '' });
  const after = (flag: string) => args.flatMap((argument, index) => (args[index - 1] === flag ? [argument] : []));
  if (failing(args, ownLogin)) return { code: 1, stdout: '', stderr: 'gh said no' };
  const command = args.slice(0, 2).join(' ');
  const url = (number: number) => `https://github.com/acme/thing/issues/${number}`;
  if (command === 'repo view') return ok({ nameWithOwner: 'acme/thing', visibility });
  if (command === 'api orgs/acme/issue-types') return ok(['Bug', 'Feature', 'Task', 'Tech Debt'].map((name) => ({ name, node_id: `T_${name}`, is_enabled: true })));
  if (command === 'label list') return ok(labels);
  if (command === 'label create') return labels.push({ name: args[2]!, color: after('--color')[0]!, description: after('--description')[0]! }), ok('');
  if (command === 'label delete') return labels = labels.filter((label) => label.name !== args[2]), ok('');
  if (command === 'issue list') {
    const [label] = after('--label');
    const search = after('--search')[0] ?? '';
    const words = search.replace(' in:title', '').split(' ');
    const hit = issues.filter((issue) => (label ? issue.labels.includes(label) : search.includes('in:body') ? issue.body.includes(search.split('"')[1]!) : words.every((word) => issue.title.includes(word))));
    return ok(hit.map(({ number, title }) => ({ number, title, url: url(number), state: 'OPEN' })));
  }
  if (command === 'issue create') {
    issues.push({ number: issues.length + 1, title: after('--title')[0]!, body: readFileSync(after('--body-file')[0]!, 'utf8'), labels: after('--label') });
    return ok(url(issues.length));
  }
  if (command === 'issue view') return ok(`I_${args[2]}`);
  if (command === 'api graphql') {
    const type = after('-f').find((value) => value.startsWith('type='))!.slice('type=T_'.length);
    issues[Number(after('-f').find((value) => value.startsWith('id='))!.slice('id=I_'.length)) - 1]!.type = type;
    return ok(type);
  }
  throw new Error(`The test's gh does not know: ${args.join(' ')}`);
};

function run(...args: string[]): { code: number; output: string } {
  output = '';
  return { code: fileIssue(args, gh), output };
}
const tokenOf = (text: string) => /approval-token: (\w+)/.exec(text)![1]!;
/** The dry run, then the filing it allows. */
const commit = (...args: string[]) => run(...args, '--commit', '--token', tokenOf(run(...args).output));

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'issue-test-'));
  mkdirSync(join(directory, '.claude/repository-issue'), { recursive: true });
  writeFileSync(join(directory, VOCABULARY), `{ ${AREAS} }`);
  writeFileSync(join(directory, 'body.md'), BODY);
  process.chdir(directory);
  issues = [];
  labels = managedLabels(parseVocabulary(WITH_SOURCES));
  visibility = 'PRIVATE';
  failing = () => false;
  const write = (...parts: unknown[]) => void (output += `${parts.join(' ')}\n`);
  spies = [spyOn(console, 'log').mockImplementation(write), spyOn(console, 'error').mockImplementation(write)];
});

afterEach(() => {
  spies.forEach((spy) => spy.mockRestore());
  process.chdir(start);
  rmSync(directory, { recursive: true, force: true });
});

test('a dry run files nothing and shows the whole body; its token files exactly that, with type, labels and owner', () => {
  const dry = run(...FILE);
  expect(dry.code).toBe(0);
  expect(dry.output).toContain('### Acceptance criteria\n\nIt works.');
  expect(issues).toHaveLength(0);
  const filed = run(...FILE, '--commit', '--token', tokenOf(dry.output));
  expect(filed).toMatchObject({ code: 0, output: expect.stringContaining('TYPE-SET #1 Task') });
  expect(issues).toMatchObject([{ title: 'app: do the thing', type: 'Task', labels: ['area:app', 'area:build'] }]);
  expect(issues[0]!.body).toContain('### Area\n\nApp, Build\n');
  expect(issues[0]!.body).toContain('### Additional context\n\n_No response_\n');
  expect(issues[0]!.body).not.toContain('Raised by');
});

test('a draft that changed after its dry run is refused, and so is one without a token', () => {
  const token = tokenOf(run(...FILE).output);
  writeFileSync('body.md', BODY.replace('It works.', 'It works twice.'));
  expect(run(...FILE, '--commit', '--token', token).code).toBe(2);
  expect(run(...FILE, '--commit').code).toBe(2);
  expect(issues).toHaveLength(0);
});

test('a public repository is pointed out, and a private one is not', () => {
  expect(run(...FILE).output).not.toContain('PUBLIC');
  visibility = 'PUBLIC';
  expect(run(...FILE).output).toContain('Anyone can read');
});

test('sources add their section and label', () => {
  writeFileSync(VOCABULARY, WITH_SOURCES);
  expect(commit(...FILE, '--source', 'external').code).toBe(0);
  expect(issues[0]!.body).toContain('### Raised by\n\nExternal\n');
  expect(issues[0]!.labels).toContain('source:external');
});

const without = (flag: string) => FILE.filter((_, index) => FILE[index] !== flag && FILE[index - 1] !== flag);
const mistakes: [string, () => string[], string][] = [
  ['no owner', () => without('--assignee'), '--assignee is required'],
  ['an owner who is not a login', () => [...without('--assignee'), '--assignee', '@octocat'], 'not a GitHub login'],
  ['an unknown area', () => [...FILE, '--area', 'cellar'], 'Unknown --area "cellar"'],
  ['a source where there are none', () => [...FILE, '--source', 'external'], 'Unknown --source'],
  ['a label', () => [...FILE, '--label', 'mine'], 'Unknown argument: --label'],
  ['a title with no scope', () => [...without('--title'), '--title', 'do the whole thing'], '<scope>'],
  ['a type in the title', () => [...without('--title'), '--title', 'bug: the app stops'], 'Do not start the title with the type'],
  ['a placeholder', () => (writeFileSync('body.md', BODY.replace('It works.', 'TBD')), FILE), '"### Acceptance criteria" is empty'],
  ['an unknown heading', () => (writeFileSync('body.md', `${BODY}\n### Musings\n\nHm.\n`), FILE), 'no heading "### Musings"'],
  ['text above the headings', () => (writeFileSync('body.md', `Lost words.\n\n${BODY}`), FILE), 'Lost words.'],
  ['no vocabulary', () => (rmSync(VOCABULARY), FILE), 'There is no .claude/repository-issue/vocabulary.jsonc']
];
for (const [name, args, message] of mistakes) {
  test(`${name} is refused before GitHub is asked anything`, () => {
    failing = () => true;
    expect(run(...args())).toMatchObject({ code: 2, output: expect.stringContaining(message) });
  });
}

test('a heading or a comment inside a code block is part of the section', () => {
  const sample = '````markdown\n### Not a heading\n```\n<!-- optional: kept -->\n````';
  expect(parseSections(`### Summary\n\n<!-- REQUIRED: a hint -->\n\nSee \`<!-- this -->\`:\n\n${sample}\n\n### Area\n`)).toEqual([
    { title: 'Summary', content: `See \`<!-- this -->\`:\n\n${sample}` },
    { title: 'Area', content: '' }
  ]);
});

test('the printed template is accepted once its required sections are filled', () => {
  writeFileSync('body.md', run('--print-template', 'bug').output.replace(/<!-- REQUIRED: .* -->/g, 'Words.'));
  expect(run(...without('--type'), '--type', 'bug').code).toBe(0);
});

test('an issue that is already filed is not filed again, and a failed search is not taken for no duplicate', () => {
  commit(...FILE);
  const again = run(...FILE);
  expect(again.output).toContain('ALREADY FILED as #1');
  expect(run(...FILE, '--commit', '--token', tokenOf(again.output)).code).toBe(3);
  expect(issues).toHaveLength(1);
  failing = (args) => args.includes('--search');
  expect(run(...FILE).code).toBe(4);
});

test('a missing label stops the filing, and says who creates it', () => {
  labels = [];
  expect(run(...FILE)).toMatchObject({ code: 2, output: expect.stringContaining('ensure-labels.ts') });
});

test('a token that cannot read the issue types gives way to the login gh stored', () => {
  failing = (args, ownLogin) => args[0] === 'api' && !ownLogin;
  expect(commit(...FILE).code).toBe(0);
  expect(issues[0]!.type).toBe('Task');
});

test('an issue left without its type is reported, and --set-type finishes it', () => {
  failing = (args) => args[1] === 'graphql';
  expect(commit(...FILE)).toMatchObject({ code: 5, output: expect.stringContaining('--set-type --issue 1 --type task') });
  failing = () => false;
  expect(run('--set-type', '--issue', '1', '--type', 'task').code).toBe(0);
  expect(issues[0]!.type).toBe('Task');
});

test('a batch that failed partway files only the rest when it is run again, and writes every number', () => {
  writeFileSync('found.md', '\uFEFF- **First.** One.\r\n- **Second.** Two.\r\n');
  const entry = (title: string, anchor: string) => JSON.stringify({ title, type: 'task', areas: ['app'], assignees: ['octocat'], body_file: 'body.md', source_doc: 'found.md', anchor });
  writeFileSync('plan.jsonl', `${entry('app: first thing', '**First.**')}\n${entry('app: second thing', '**Second.**')}\n`);
  failing = (args) => args[1] === 'create' && args.includes('app: second thing');
  expect(commit('--batch', 'plan.jsonl').code).toBe(4);
  expect(issues).toHaveLength(1);
  failing = () => false;
  expect(commit('--batch', 'plan.jsonl')).toMatchObject({ code: 0, output: expect.stringContaining('SKIP     #1') });
  expect(issues.map((issue) => issue.title)).toEqual(['app: first thing', 'app: second thing']);
  expect(readFileSync('found.md', 'utf8')).toBe('\uFEFF- **First.** ([#1](https://github.com/acme/thing/issues/1)) One.\r\n- **Second.** ([#2](https://github.com/acme/thing/issues/2)) Two.\r\n');
});

test('an anchor that is not there exactly once is refused before anything is filed', () => {
  writeFileSync('found.md', 'same same\n');
  expect(run(...FILE, '--source-doc', 'found.md', '--anchor', 'same').code).toBe(2);
});

test('ensure-labels creates what is missing, and deletes a retired label only when no issue carries it', () => {
  writeFileSync(VOCABULARY, WITH_SOURCES);
  labels = [{ name: 'bug', color: 'ffffff', description: '' }, { name: 'wontfix', color: 'ffffff', description: '' }];
  issues = [{ number: 1, title: 'old', body: '', labels: ['bug'] }];
  expect(ensureLabels([], gh)).toBe(0);
  expect(labels).toHaveLength(2);
  expect(ensureLabels(['--prune', '--commit'], gh)).toBe(0);
  expect(labels.map((label) => label.name).sort()).toEqual(['area:app', 'area:build', 'blocked', 'bug', 'priority:low', 'priority:urgent', 'source:external']);
});

test('a form that matches passes, and a changed option, field or required mark does not', () => {
  const vocabulary = parseVocabulary(`{ ${AREAS} }`);
  const field = (label: string, required: boolean, options = '') => `  - type: ${options ? 'dropdown' : 'textarea'}\n    attributes:\n      label: ${label}\n${options}    validations:\n      required: ${required}\n`;
  const form = `name: Task\ntype: Task\nbody:\n  - type: markdown\n    attributes:\n      value: Hello\n${field('Summary', true)}${field('Area', true, '      options:\n        - App\n        - Build\n')}${field('Where the work lands', true)}${field('Description', true)}${field('Acceptance criteria', true)}${field('Additional context', false)}`;
  expect(formProblems('task', form, vocabulary)).toEqual([]);
  expect(formProblems('task', form.replace('- Build', '- Cellar'), vocabulary)).toHaveLength(1);
  expect(formProblems('task', form.replace('label: Description', 'label: Words'), vocabulary)).toHaveLength(1);
  expect(formProblems('task', form.replace('required: false', 'required: true'), vocabulary)).toHaveLength(1);
});

test('a vocabulary with a mistake is refused', () => {
  for (const text of ['{', '{}', '{ "areas": {} }', `{ ${AREAS}, "labels": [] }`, '{ "areas": { "a,b": { "display": "A", "description": "A" } } }', `{ "areas": { "a": { "display": "A", "description": "${'a'.repeat(101)}" } } }`]) {
    expect(() => parseVocabulary(text)).toThrow(VOCABULARY);
  }
});

test('the example in setup.md is a valid vocabulary', () => {
  const page = readFileSync(resolve(import.meta.dir, '../baseline/skills/repository-issue/references/setup.md'), 'utf8');
  expect(Object.keys(parseVocabulary(/```jsonc\n([\s\S]*?)```/.exec(page)![1]!).areas)).toEqual(['app', 'build']);
});
