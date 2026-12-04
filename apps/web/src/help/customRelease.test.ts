import assert from 'node:assert/strict';
import test from 'node:test';
import { CUSTOM_RELEASE, parseCustomRelease } from './customRelease.ts';

const json = (x: unknown) => JSON.stringify(x);

test('a build without VITE_EDITION_RELEASE has no custom release', () => {
  assert.equal(CUSTOM_RELEASE, null);
});

test('a custom release is read with its version, date and changes from the main project', () => {
  const raw = json({ version: '0.1.250022', date: '2026-12-04', changes: ['Preference to enlarge the page strip (#2)', '  Page layout icons are squashed (#4) '] });
  assert.deepEqual(parseCustomRelease(raw), {
    version: '0.1.250022',
    date: '2026-12-04',
    changes: ['Preference to enlarge the page strip (#2)', 'Page layout icons are squashed (#4)'],
  });
});

test('a release that changes nothing keeps an empty list', () => {
  assert.deepEqual(parseCustomRelease(json({ version: '0.1.250022', date: '2026-12-04', changes: [] }))?.changes, []);
});

test('changes that are not text, or are blank, are left out', () => {
  assert.deepEqual(parseCustomRelease(json({ version: '0.1.250022', date: '2026-12-04', changes: ['A (#1)', 7, null, ' ', 'B (#2)'] }))?.changes, ['A (#1)', 'B (#2)']);
});

test('a missing, malformed or wrongly shaped release is none', () => {
  for (const raw of [
    undefined,
    '',
    '   ',
    'not json',
    json(null),
    json([]),
    json({ date: '2026-12-04', changes: [] }),
    json({ version: 'v0.1.2', date: '2026-12-04', changes: [] }),
    json({ version: '0.1.250022', date: '4 Dec 2026', changes: [] }),
    json({ version: '0.1.250022', date: '2026-12-04' }),
    json({ version: '0.1.250022', date: '2026-12-04', changes: 'one change' }),
    // The earlier shape, which listed the main project's own changes since the previous release.
    json({ version: '0.1.250021', date: '2026-12-03', main: ['A (#1)'] }),
  ]) {
    assert.equal(parseCustomRelease(raw), null, String(raw));
  }
});
