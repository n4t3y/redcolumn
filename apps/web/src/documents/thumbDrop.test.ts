import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sideBySide, thumbDropIndex } from './thumbDrop.ts';

// Thumbnail of page index 1: 100 wide, 140 high, at (20, 200). Middle: x 70, y 270.
const box = { left: 20, top: 200, width: 100, height: 140 };

test('in one column the top half drops before the page and the bottom half after it', () => {
  const column = { sideBySide: false };
  assert.equal(thumbDropIndex(1, box, 70, 210, column), 1); // 10 below the top
  assert.equal(thumbDropIndex(1, box, 70, 269, column), 1); // just above the middle
  assert.equal(thumbDropIndex(1, box, 70, 271, column), 2); // just below it
  assert.equal(thumbDropIndex(1, box, 115, 330, column), 2); // near the bottom; x does not matter
});

test('side by side the left half drops before the page and the right half after it', () => {
  const row = { sideBySide: true };
  assert.equal(thumbDropIndex(1, box, 30, 330, row), 1); // left edge, low down: y does not matter
  assert.equal(thumbDropIndex(1, box, 110, 210, row), 2); // right edge, high up
});

test('side by side, right to left: the right half comes first', () => {
  const row = { sideBySide: true, rtl: true };
  assert.equal(thumbDropIndex(1, box, 110, 270, row), 1);
  assert.equal(thumbDropIndex(1, box, 30, 270, row), 2);
});

test('thumbnails are side by side when the neighbour starts on the same row', () => {
  assert.equal(sideBySide(box, { left: 130, top: 200, width: 100, height: 140 }), true); // to its right
  assert.equal(sideBySide(box, { left: 20, top: 350, width: 100, height: 140 }), false); // below it
  assert.equal(sideBySide(box, null), false); // a single page
});
