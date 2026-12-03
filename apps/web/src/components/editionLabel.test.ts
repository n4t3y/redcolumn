import assert from 'node:assert/strict';
import test from 'node:test';
import { clearOf, EDITION_LABEL, type Box } from './editionLabel.ts';

const box = (left: number, right: number, top = 0, bottom = 36): Box => ({ left, right, top, bottom });
const label = box(900, 980, 8, 28);

test('the edition label is off unless the build sets it', () => {
  assert.equal(EDITION_LABEL, '');
});

test('the edition label fits when the controls stay clear of it and its 8 px gap', () => {
  // Tools end at 892 and search starts at 988: 8 px either side of 900..980.
  assert.equal(clearOf(label, [box(0, 892), box(988, 1400)]), true);
  assert.equal(clearOf(label, []), true);
});

test('the edition label does not fit when a control reaches it or its gap', () => {
  assert.equal(clearOf(label, [box(0, 893)]), false);
  assert.equal(clearOf(label, [box(987, 1400)]), false);
  // A control under the label, narrower than it.
  assert.equal(clearOf(label, [box(930, 950)]), false);
});

test('controls above or below the label, or with no area, do not count', () => {
  assert.equal(clearOf(label, [box(910, 970, 30, 40)]), true);
  assert.equal(clearOf(label, [box(910, 970, 0, 8)]), true);
  assert.equal(clearOf(label, [box(940, 940), box(900, 980, 20, 20)]), true);
});
