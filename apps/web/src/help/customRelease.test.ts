import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOM_RELEASE, parseCustomRelease } from './customRelease.ts';

const json = (x: unknown) => JSON.stringify(x);

test('a build without VITE_EDITION_RELEASE has no custom release', () => {
  assert.equal(CUSTOM_RELEASE, null);
});

test('a custom release is read with its version, date and main-project changes', () => {
  const raw = json({ version: '0.1.250020', date: '2026-12-03', main: ['Review desktop polish and fixes (#571)', '  Desktop 0.1.25 (#572) '] });
  assert.deepEqual(parseCustomRelease(raw), {
    version: '0.1.250020',
    date: '2026-12-03',
    main: ['Review desktop polish and fixes (#571)', 'Desktop 0.1.25 (#572)'],
  });
});

test('a release with no main-project changes keeps an empty list', () => {
  assert.deepEqual(parseCustomRelease(json({ version: '0.1.250021', date: '2026-12-04', main: [] }))?.main, []);
});

test('changes that are not text, or are blank, are left out', () => {
  assert.deepEqual(parseCustomRelease(json({ version: '0.1.250021', date: '2026-12-04', main: ['A (#1)', 7, null, ' ', 'B (#2)'] }))?.main, ['A (#1)', 'B (#2)']);
});

test('a missing, malformed or wrongly shaped release is none', () => {
  for (const raw of [
    undefined,
    '',
    '   ',
    'not json',
    json(null),
    json([]),
    json({ date: '2026-12-03', main: [] }),
    json({ version: 'v0.1.2', date: '2026-12-03', main: [] }),
    json({ version: '0.1.250020', date: '3 Dec 2026', main: [] }),
    json({ version: '0.1.250020', date: '2026-12-03' }),
    json({ version: '0.1.250020', date: '2026-12-03', main: 'one change' }),
  ]) {
    assert.equal(parseCustomRelease(raw), null, String(raw));
  }
});
