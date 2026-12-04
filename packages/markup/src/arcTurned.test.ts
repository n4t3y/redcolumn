import assert from 'node:assert/strict';
import test from 'node:test';
import { PdfName, type PageMatrix, type PdfDictValue, type PdfExtras } from './bluebeam.ts';
import { importAnnotations, type ImportableAnnotation } from './import.ts';
import type { Markup, Point } from './model.ts';

// A page 100 high: page (x, y) is user (x, 100 - y).
const matrix: PageMatrix = [1, 0, 0, -1, 0, 100];
const toPage = (x: number, y: number): [number, number] => [x, 100 - y];

/** A Bluebeam arc turned clockwise by `rotation`: `box` is its ellipse's box before turning, about the middle of `rect`. */
function arc(rect: number[], box: number[], rotation: number): Markup {
  const raw: PdfDictValue = { Type: new PdfName('Annot'), Subtype: new PdfName('Circle'), IT: new PdfName('CircleArc'), C: [1, 0, 0], Rect: rect, APBBox: box, Rotation: rotation, Angle1: 0, Angle2: 90, RD: [0, 0, 0, 0] };
  const extras: PdfExtras = { pages: [{ matrix, width: 100, height: 100, annots: [raw], objectNumbers: [0], viewports: [], spaces: [] }], ocgNames: new Map(), columns: [], images: new Map() };
  const [x0, y0] = toPage(rect[0]!, rect[3]!);
  const a: ImportableAnnotation = {
    index: 0,
    subtype: 'Circle',
    rect: { x: x0, y: y0, w: rect[2]! - rect[0]!, h: rect[3]! - rect[1]! },
    color: '#ff0000',
    interior: null,
    opacity: 1,
    borderWidth: 1,
    contents: '',
    author: '',
    intent: 'CircleArc',
    cloudy: false,
    da: '',
    appData: '',
    flags: 4,
    vertices: [],
    ink: [],
    line: null,
    link: null,
  };
  const { markups } = importAnnotations(0, [a], () => null, extras);
  assert.equal(markups.length, 1);
  return markups[0]!;
}

const round6 = (v: number) => Math.round(v * 1e6) / 1e6 + 0;
const rounded = (ps: readonly Point[]) => ps.map((p) => p.map(round6));

test('a quarter-turned Bluebeam arc is an elliptical arc in its turned box', () => {
  // A 10 x 20 ellipse about (10, 5), turned 90° clockwise: 20 wide and 10 high on the page, about
  // page (10, 95). Its arc from 0° to 90° now runs from the bottom (270°) round to the right (0°).
  const m = arc([0, 0, 20, 10], [0, 0, 10, 20], 90);
  assert.equal(m.type, 'ellipticalArc');
  assert.deepEqual(rounded(m.points), [[0, 90], [20, 100]]);
  assert.deepEqual(m.arcAngles!.map(round6), [270, 0]);
});

test('a turned arc of a circle is an elliptical arc with its angles turned', () => {
  // A circle of radius 5 about (5, 5), turned 45° clockwise: the arc from 0° to 90° is now from -45° to 45°.
  const m = arc([0, 0, 10, 10], [0, 0, 10, 10], 45);
  assert.equal(m.type, 'ellipticalArc');
  assert.deepEqual(rounded(m.points), [[0, 90], [10, 100]]);
  assert.deepEqual(m.arcAngles!.map(round6), [315, 45]);
});

test('an ellipse arc at any other turn is kept as a polyline along the turned curve', () => {
  // A 10 x 20 ellipse (radii 5 and 10) turned 45° clockwise about the middle of its bounds, (s, s).
  const s = 15 / Math.SQRT2;
  const m = arc([0, 0, 2 * s, 2 * s], [0, 0, 10, 20], 45);
  assert.equal(m.type, 'polyline');
  // 90° of arc in 5° steps: 18 segments.
  assert.equal(m.points.length, 19);
  const h = Math.SQRT1_2;
  // 0° is (5, 0) from the centre, turned to (5h, -5h); 90° is (0, 10), turned to (10h, 10h).
  assert.deepEqual(rounded([m.points[0]!, m.points[18]!]), rounded([toPage(s + 5 * h, s - 5 * h), toPage(s + 10 * h, s + 10 * h)]));
  // Every point is on the ellipse: turned back 45° anticlockwise, (x / 5)² + (y / 10)² = 1.
  for (const [px, py] of m.points) {
    const [ux, uy] = [px - s, 100 - py - s];
    const [x, y] = [ux * h - uy * h, ux * h + uy * h];
    assert.ok(Math.abs((x / 5) ** 2 + (y / 10) ** 2 - 1) < 1e-9);
  }
});
