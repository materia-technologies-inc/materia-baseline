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

/** The style review's scripts: the mechanical rules, the marked-up copy, and resolving it. */

import { afterAll, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve as absolute } from 'node:path';
import process from 'node:process';

import { buildReviewCopy, normalized, sentences } from '../baseline/skills/style-review/scripts/build-review-copy.ts';
import { checkStyleGuideRules, missingSerialComma, prose, wordLists } from '../baseline/skills/style-review/scripts/check-style-guide-rules.ts';
import { datedReviewPath, normalizeForHash, pageHash, readStamp, remainingMarkup, resolve, stripDropoff, withStamp } from '../baseline/skills/style-review/scripts/resolve-review.ts';

const root = mkdtempSync(join(tmpdir(), 'style-review-test-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const temporary = () => mkdtempSync(join(root, 'case-'));
const same = (actual: unknown, expected: unknown, message?: string) => expect(actual, message).toEqual(expected);
const holds = (value: unknown, message?: string) => expect(value, message).toBeTruthy();
const matches = (value: string, pattern: RegExp) => expect(value).toMatch(pattern);

async function run(script: string, cwd: string, ...args: string[]) {
  const child = Bun.spawn([process.execPath, absolute(import.meta.dir, '../baseline/skills/style-review/scripts', script), ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  const [stdout, stderr, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { code, stdout, stderr };
}

test('the word lists are read from the guide, and a word from each is found with its section', async () => {
  const { prefer, avoid } = await wordLists();
  expect(prefer.size).toBeGreaterThan(10);
  expect(avoid.size).toBeGreaterThan(20);
  const findings = await checkStyleGuideRules([['x.md', 'We utilize it.\n\nThe colour is off.\n']]);
  expect(findings.map((finding) => finding.rule)).toEqual(expect.arrayContaining(['33 §Preferred Words and Phrasings', '30 (en-US)']));
});

test('a list of three with no serial comma is found', () => {
  for (const line of [
    'Choose red, green and blue.',
    'The button takes an icon, a badge or a tooltip.',
    'Enter, Space and Escape each act on it.',
    'It sets its label, its icon and its badge.',
    'A row reads each cell, each header and each caption.',
  ]) {
    same(missingSerialComma(line), true, line);
  }
});

test('a list with its serial comma, or no list at all, is left alone', () => {
  for (const line of [
    'Choose red, green, and blue.',
    'The button takes an icon, a badge, or a tooltip.',
    'Choose red and blue.',
  ]) {
    same(missingSerialComma(line), false, line);
  }
});

test('a comma that joins two clauses is not a list', () => {
  for (const line of [
    '- It renders a native button, so Enter and Space activate it with no extra markup. With CODE, it renders a link instead.',
    'The label wraps, but the icon and the badge stay on one line.',
    'Set the value, which the form and the server read.',
  ]) {
    same(missingSerialComma(line), false, line);
  }
});

test('a comma after an opening adverb is not a list', () => {
  for (const line of ['However, Enter and Space both activate it.', 'The badge hides. Then, the icon and the label move.']) {
    same(missingSerialComma(line), false, line);
  }
});

test('an HTML comment is not prose, on however many lines it runs', () => {
  same(prose('<!-- a note\n     leverage this -->\n\nPlain text.'), ['', '', '', 'Plain text.']);
  same(prose('Before <!-- a\nb --> after.'), ['Before ', ' after.']);
  same(prose('```html\n<!-- a sample\n```\nPlain text.'), ['', '', '', 'Plain text.']);
});

test('a comment opener inside inline code opens no comment', () => {
  same(prose('Write `<!--` to open a comment.\nWe leverage this.\n\nLast line.'), ['Write CODE to open a comment.', 'We leverage this.', '', 'Last line.']);
  same(prose('A `-->` in code closes nothing <!-- a\nb --> after.'), ['A CODE in code closes nothing ', ' after.']);
});

test('any em dash is an error, spaced or not', async () => {
  for (const line of ['A \u2014 B.', 'A\u2014B.']) {
    const findings = await checkStyleGuideRules([['x.md', `${line}\n`]]);
    same(findings.some((f) => f.severity === 'error' && f.rule === '32 \u00a7Em Dashes'), true, line);
  }
});

const roundTrip = (original: string, proposed: string) => {
  const copy = buildReviewCopy(original, proposed);
  same(normalized(resolve(copy).text), normalized(proposed));
  return copy;
};

test('a deleted section marks its heading inline, and no block spans a heading', () => {
  const copy = roundTrip('# Title\n\nKeep.\n\n## Old\n\nGone.\n\n## Next\n\nStays.\n', '# Title\n\nKeep.\n\n## Next\n\nStays.\n');
  holds(copy.includes('## ~~Old~~'));
  for (const block of copy.split(/<del>|<ins>/).slice(1)) {
    holds(!/\n#{1,6} /.test(block.split(/<\/del>|<\/ins>/)[0]!), 'a block spans a heading');
  }
});

test('a rewritten sentence sits beside its original, and the rest is left alone', () => {
  const copy = roundTrip(
    'The first sentence stays. The second one changes a little. The third stays too.\n',
    'The first sentence stays. The second one changes slightly. The third stays too.\n',
  );
  same(copy.trim(), 'The first sentence stays. ~~The second one changes a little.~~++The second one changes slightly.++ The third stays too.');
});

test('a deletion at either end of a paragraph strands no space', () => {
  roundTrip('Lead sentence goes. Middle stays here. End sentence goes.\n', 'Middle stays here.\n');
  roundTrip('Lead stays here. A rewritten middle sentence. Last one goes away.\n', 'Lead stays here. The rewritten middle sentence.\n');
});

test('a bare wrapper tag inside a deletion is dropped', () => {
  const copy = roundTrip('Text.\n\n<div class="doc-related">\n\n## Related\n\n- [A](/a)\n\n</div>\n', 'Text.\n');
  holds(!copy.includes('doc-related'));
});

test('sentences never split inside a code span or a link', () => {
  same(sentences('Call `a. B` now. See [the guide. Here](/g) too.'), ['Call `a. B` now.', 'See [the guide. Here](/g) too.']);
});

test('a table keeps its rows, and a changed cell is marked in place', () => {
  const copy = roundTrip(
    '| Name | Meaning |\n| --- | --- |\n| `a` | The old words. |\n| `b` | Stays. |\n',
    '| Name | Meaning |\n| --- | --- |\n| `a` | The new words. |\n| `b` | Stays. |\n',
  );
  holds(!copy.includes('<del>'), 'the table was replaced whole');
  holds(copy.includes('~~The old words.~~++The new words.++'));
});

test('a padded table that does not change resolves exactly, so the self-check passes', () => {
  const table = '| Name    | Value |\n| :------ | ----: |\n| a       |     1 |';
  const copy = buildReviewCopy(`# T\n\nOld sentence here.\n\n${table}\n`, `# T\n\nNew sentence here.\n\n${table}\n`);
  holds(copy.includes(table));
  same(resolve(copy).text.includes(table), true);
  same(normalized(resolve(copy).text), normalized(`# T\n\nNew sentence here.\n\n${table}\n`));
});

test('--apply refuses to overwrite an applied review copy until --new-round dates it aside', async () => {
  const dir = temporary();
  const applied = '﻿<!-- style-review:applied 2026-10-15 +1 -1 sha256:' + '0'.repeat(64) + ' -->\n# T\n\nRound one.\n';
  writeFileSync(`${dir}/doc.md`, '# T\n\nOld sentence.\n');
  writeFileSync(`${dir}/prop.md`, '# T\n\nNew sentence.\n');
  writeFileSync(`${dir}/doc.review.md`, applied);
  const output = await run('build-review-copy.ts', dir, 'doc.md', 'prop.md', '--apply');
  same(output.code, 1);
  holds(output.stderr.includes('--new-round'));
  same(readFileSync(`${dir}/doc.review.md`, 'utf8'), applied);

  // An unstamped copy is a review in progress, which the builder regenerates.
  writeFileSync(`${dir}/doc.review.md`, '# T\n\nIn progress.\n');
  const again = await run('build-review-copy.ts', dir, 'doc.md', 'prop.md', '--apply');
  same(again.code, 0);
  holds(readFileSync(`${dir}/doc.review.md`, 'utf8').includes('++New sentence.++'));
});

const BOM = '﻿';
const REVIEW = `${BOM}# Title\n\nWe ~~leverage~~ ++use++ the pipeline.\n`;
const STAMP = /^﻿<!-- style-review:applied \d{4}-\d{2}-\d{2} \+1 -1 sha256:[0-9a-f]{64} -->\n# Title/;

test('--apply writes one stamp line after the BOM, hashing the page it wrote', async () => {
  const dir = temporary();
  writeFileSync(`${dir}/doc.review.md`, REVIEW);

  const result = await run('resolve-review.ts', dir, 'doc.review.md', '--apply');
  same(result.code, 0, result.stderr);

  const copy = readFileSync(`${dir}/doc.review.md`, 'utf8');
  const page = readFileSync(`${dir}/doc.md`, 'utf8');
  matches(copy, STAMP);
  same(copy.split('\n').slice(1).join('\n'), REVIEW.slice(1), 'nothing else in the copy changes');
  same(readStamp(copy)?.sha256, await pageHash(page));
});

test('re-applying a stamped copy replaces the stamp rather than stacking it', async () => {
  const dir = temporary();
  writeFileSync(`${dir}/doc.review.md`, REVIEW);

  await run('resolve-review.ts', dir, 'doc.review.md', '--apply');
  await run('resolve-review.ts', dir, 'doc.review.md', '--apply');

  const copy = readFileSync(`${dir}/doc.review.md`, 'utf8');
  same(copy.match(/style-review:applied/g)?.length, 1);
  matches(copy, STAMP);
});

test('the stamp never reaches the page, applied or dry-run', async () => {
  const dir = temporary();
  const stamped = withStamp(REVIEW, { date: '2026-10-01', insertions: 1, deletions: 1, sha256: 'a'.repeat(64) });
  writeFileSync(`${dir}/doc.review.md`, stamped);

  same(resolve(stamped).text, `${BOM}# Title\n\nWe use the pipeline.\n`);

  const dry = await run('resolve-review.ts', dir, 'doc.review.md');
  matches(dry.stdout, /stamped: yes, applied 2026-10-01/);
  holds(!existsSync(`${dir}/doc.md`), 'a dry run writes no page');

  await run('resolve-review.ts', dir, 'doc.review.md', '--apply');
  same(readFileSync(`${dir}/doc.md`, 'utf8'), `${BOM}# Title\n\nWe use the pipeline.\n`);
});

test('the hash ignores a BOM and CRLF line endings', async () => {
  same(normalizeForHash(`${BOM}a\r\nb\r\n`), 'a\nb\n');
  same(await pageHash(`${BOM}a\r\nb\r\n`), await pageHash('a\nb\n'));
  // The SHA-256 of "a\nb\n", so the CMS's crypto.subtle digest has a fixed point to agree with.
  same(await pageHash('a\nb\n'), '911169ddaaf146aff539f58c26c489af3b892dff0fe283c1c264c65ae5aa59a2');
});

test('--stamp refuses a page that still carries review markup, and says why', async () => {
  const dir = temporary();
  writeFileSync(`${dir}/doc.review.md`, REVIEW);
  writeFileSync(`${dir}/doc.md`, REVIEW);

  const result = await run('resolve-review.ts', dir, 'doc.review.md', '--stamp');
  same(result.code, 1);
  matches(result.stderr, /still carries review markup/);
  matches(result.stderr, /~~deletions~~/);
  same(readFileSync(`${dir}/doc.review.md`, 'utf8'), REVIEW, 'the copy is not stamped');

  same(remainingMarkup('Code `a ++ b ++ c` and `~~x~~` is code.\n'), []);
  same(remainingMarkup('<p><ins>x</ins></p>').length, 1);
  same(remainingMarkup('end\n<!-- style-review:addendum -->\n').length, 1);
});

test('--stamp backfills a resolved page without touching it', async () => {
  const dir = temporary();
  const page = `${BOM}# Title\r\n\r\nWe use the pipeline.\r\n`;
  writeFileSync(`${dir}/doc.review.md`, REVIEW);
  writeFileSync(`${dir}/doc.md`, page);

  const result = await run('resolve-review.ts', dir, 'doc.review.md', '--stamp', '--date=2026-10-14');
  same(result.code, 0, result.stderr);
  same(readFileSync(`${dir}/doc.md`, 'utf8'), page);

  const stamp = readStamp(readFileSync(`${dir}/doc.review.md`, 'utf8'));
  same(stamp?.date, '2026-10-14');
  same(stamp?.sha256, await pageHash(page));
});

test('a new round dates the applied copy by its stamp, with -2 when taken', async () => {
  const taken = new Set(['x/doc.review.2026-10-01.md']);
  same(datedReviewPath('x/doc.review.md', '2026-10-01', (p) => taken.has(p)), 'x/doc.review.2026-10-01-2.md');
  same(datedReviewPath('x/doc.review.md', '2026-10-02', (p) => taken.has(p)), 'x/doc.review.2026-10-02.md');

  const dir = temporary();
  writeFileSync(`${dir}/doc.review.md`, REVIEW);
  const unstamped = await run('resolve-review.ts', dir, 'doc.review.md', '--new-round');
  same(unstamped.code, 0);
  same(readFileSync(`${dir}/doc.review.md`, 'utf8'), REVIEW, 'a review in progress stays put');

  writeFileSync(`${dir}/doc.md`, `${BOM}# Title\n\nWe use the pipeline.\n`);
  await run('resolve-review.ts', dir, 'doc.review.md', '--stamp', '--date=2026-10-01');
  writeFileSync(`${dir}/doc.review.2026-10-01.md`, 'earlier');

  const renamed = await run('resolve-review.ts', dir, 'doc.review.md', '--new-round');
  same(renamed.code, 0, renamed.stderr);
  same(readStamp(readFileSync(`${dir}/doc.review.2026-10-01-2.md`, 'utf8'))?.date, '2026-10-01');
  same(readFileSync(`${dir}/doc.review.2026-10-01.md`, 'utf8'), 'earlier');
});

test('code in every form is code: --stamp accepts it and --apply leaves it alone', () => {
  const forms = [
    '1. Step\n\n   ```ts\n   i++; j++;\n   ```\n',
    '~~~ts\nlet a = b ~~ c;\n~~~\n',
    'Text.\n\n    i++; j++;\n',
    'Use ``a ++ b ++ c`` here.\n',
  ];

  for (const page of forms) {
    same(remainingMarkup(page), [], page);
    const { text, insertions, deletions } = resolve(page);
    same([text, insertions, deletions], [page, 0, 0], page);
  }
});

test('indentation inside a list is a paragraph, so its marks still resolve', () => {
  const page = '- Item\n\n    We ~~leverage~~ ++use++ it.\n';
  same(resolve(page).text, '- Item\n\n    We use it.\n');
  same(remainingMarkup(page).length, 2);
});

test('a dollar pattern inside code survives resolving', () => {
  const page = "Read `$'` and `$&` as code; ~~drop~~ keep.\n";
  same(resolve(page).text, "Read `$'` and `$&` as code; keep.\n");
});

test('a deleted heading takes its line, and a removed block leaves one blank line', () => {
  const source = '# Title\n\nKeep this.\n\n<del>\n\n</del>\n\n## ~~Gone~~\n\n<del>\n\nGone too.\n\n</del>\n\n## Next\n\nText.\n';
  same(resolve(source).text, '# Title\n\nKeep this.\n\n## Next\n\nText.\n');
});

test('blank lines inside a fenced block survive the collapse', () => {
  const source = '~~Old.~~\n\n```text\na\n\n\n\nb\n```\n';
  same(resolve(source).text, '\n\n```text\na\n\n\n\nb\n```\n');
});

test('the attention-fade marker leaves no indent behind', () => {
  const mark = '<span class="review-caret-mark tooltip-trigger"><a class="review-caret" id="review-caret" href="#review-dropoff"><cw-icon>flag</cw-icon></a></span>';
  same(resolve(` ${mark} The build reads it.\n`).text, 'The build reads it.\n');
  same(resolve(`<p class="x"><ins>${mark} Install it.</ins></p>\n`).text, '<p class="x">Install it.</p>\n');
  same(resolve(`One ${mark} two.\n`).text, 'One two.\n');
  same(stripDropoff(`~~${mark} Old text.~~++New text.++\n`), '~~Old text.~~++New text.++\n');
});

test('tidying touches only the gap a deletion left: padding and spacing elsewhere survive', () => {
  const table = '| Name    | Value |\n| :------ | ----: |\n| a       |     1 |\n';
  const page = `# T\n\nWe ~~leverage~~ ++use++ the pipeline ~~today~~.\n\n${table}\nKeep  two spaces ( here ) : as typed.\n`;
  same(resolve(page).text, `# T\n\nWe use the pipeline.\n\n${table}\nKeep  two spaces ( here ) : as typed.\n`);
  same(resolve('A (~~old~~ new) b ~~x~~ ~~y~~ c.\n').text, 'A (new) b c.\n');
  same(resolve('One~~two~~three.\n').text, 'Onethree.\n');
});
