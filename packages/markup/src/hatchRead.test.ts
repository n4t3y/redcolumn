import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
import { PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import { APP_DATA_KEY } from './bluebeam.ts';
import { importAnnotations, type ImportableAnnotation } from './import.ts';
import { DEFAULT_STYLES, type Markup, type MarkupStyle, type MarkupType } from './model.ts';
import { exportWithAnnotations } from './export.ts';
import { readPdfExtras } from './pdfExtras.ts';
import { hatchStyle, patternTile, standardHatchNamed } from './hatchRead.ts';
import { parseBtx } from './toolchest.ts';
import { assertValidPdf } from '../test/qpdf.ts';

test('a standard pattern is found by the name Revu writes', () => {
  assert.equal(standardHatchNamed('10% Dots'), 'dots10');
  assert.equal(standardHatchNamed(' diagonal up '), 'diagonalUp');
  assert.equal(standardHatchNamed('Insulation'), null);
  assert.equal(standardHatchNamed(''), null);
});

test('the tile size comes from /XStep through /Matrix, and the scale from the tile', () => {
  assert.equal(patternTile(18, null), 18);
  assert.equal(patternTile(27, [1, 0, 0, 1, 0, 0]), 27);
  // Revu keeps /XStep 18 and turns and scales /Matrix: [0 -2 2 0] has determinant 0·0 - (-2·2) = 4,
  // so one tile is 18 × √4 = 36 points.
  assert.equal(patternTile(18, [0, -2, 2, 0, 0, 0]), 36);
  assert.equal(patternTile(0, null), null);
  // A 36 pt tile against the standard 18 pt one: 200 %. The same colour as the line is left unset.
  assert.deepEqual(hatchStyle('Diagonal Up', '#0000ff', '#0000FF', 36), { hatch: 'diagonalUp', hatchScale: 200 });
  // 18 pt is 100 %, also left unset; a colour of its own is kept.
  assert.deepEqual(hatchStyle('Brick', '#00ff00', '#ff0000', 18), { hatch: 'brick', hatchColor: '#00ff00' });
  assert.deepEqual(hatchStyle('Insulation', '#00ff00', '#ff0000', 18), {});
});

const annotation = (objectNumber: number): ImportableAnnotation => ({
  index: 0,
  objectNumber,
  subtype: 'Square',
  // Rect [50 300 90 340] on a 400 high page: from (50, 60), 40 × 40.
  rect: { x: 50, y: 60, w: 40, h: 40 },
  color: '#ff0000',
  interior: null,
  opacity: 1,
  borderWidth: 1,
  contents: '',
  author: '',
  intent: '',
  cloudy: false,
  da: '',
  appData: '',
  flags: 4,
  vertices: [],
  ink: [],
  line: null,
  link: null,
});

/** A square hatched as Revu writes it: an 18 pt tile scaled ×1.5 by /Matrix, in its own colour. */
async function revuHatchedSquare() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  const ctx = doc.context;
  const pattern = ctx.register(ctx.flateStream('0 0 18 18 re W n 1 w 0 0 m 18 18 l S', { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 18, 18], XStep: 18, YStep: 18, Matrix: [1.5, 0, 0, 1.5, 0, 0], Resources: {} }));
  const square = ctx.register(
    ctx.obj({ Type: 'Annot', Subtype: 'Square', C: [1, 0, 0], IC: [1, 1, 0], Rect: [50, 300, 90, 340], BS: { W: 1 }, Pattern: pattern, PatternName: PDFString.of('Diagonal Down'), PatternColor: [0, 0, 1] }),
  );
  page.node.set(PDFName.of('Annots'), ctx.obj([square]));
  const bytes = await doc.save();
  const extras = (await readPdfExtras(bytes))!;
  const { markups } = importAnnotations(0, [annotation(square.objectNumber)], () => null, extras);
  return { bytes, markup: markups[0]! };
}

test('a Revu hatch on a PDF square imports as the same pattern, colour and scale', async () => {
  const { markup } = await revuHatchedSquare();
  assert.equal(markup.type, 'rect');
  // 18 × 1.5 = 27 pt a tile: 150 %. Blue (#0000ff) is not the red line colour, so it is kept.
  assert.deepEqual([markup.style.hatch, markup.style.hatchColor, markup.style.hatchScale, markup.style.fill], ['diagonalDown', '#0000ff', 150, '#ffff00']);
});

test('a hatched Revu square saved unchanged is written back exactly as it was', async () => {
  const { bytes, markup } = await revuHatchedSquare();
  const same = await exportWithAnnotations(bytes.slice().buffer as ArrayBuffer, [markup], { imported: { 0: [0] } });
  assertValidPdf(same, 'unchanged hatched square');
  const dicts = async (b: Uint8Array) => {
    const d = await PDFDocument.load(b);
    return d.getPage(0).node.Annots()!.asArray().map((r) => d.context.lookup(r, PDFDict).toString());
  };
  assert.deepEqual(await dicts(same), await dicts(bytes));
});

test("redcolumn's own hatch reads back from its PDF keys alone", async () => {
  const doc = await PDFDocument.create();
  doc.addPage([400, 400]);
  const m: Markup = {
    id: 'h',
    type: 'rect',
    pageIndex: 0,
    points: [[50, 60], [90, 100]],
    style: { ...DEFAULT_STYLES.rect, stroke: '#ff0000', hatch: 'dots20', hatchScale: 150, hatchColor: '#00ff00' },
    status: 'none',
    author: '',
    createdAt: 0,
    modifiedAt: 0,
  };
  const bytes = await exportWithAnnotations((await doc.save()).buffer as ArrayBuffer, [m]);
  assertValidPdf(bytes, 'hatched rectangle');
  const extras = (await readPdfExtras(bytes))!;
  const raw = { ...extras.pages[0]!.annots[0]! };
  // Without our own copy of the markup: as another reader sees it.
  delete raw[APP_DATA_KEY];
  const { markups } = importAnnotations(0, [annotation(0)], () => null, { ...extras, pages: [{ ...extras.pages[0]!, annots: [raw] }] });
  // Our tile at 150 % is 18 × 1.5 = 27 pt with an unscaled /Matrix.
  assert.deepEqual([markups[0]!.style.hatch, markups[0]!.style.hatchColor, markups[0]!.style.hatchScale], ['dots20', '#00ff00', 150]);
});

test('a hatched tool set shape places hatched', async () => {
  const base: MarkupStyle = { stroke: '#e11d48', fill: null, width: 1, opacity: 1 };
  const defaults = new Proxy({} as Record<MarkupType, MarkupStyle>, { get: () => base });
  const hexZ = (b: Buffer) => deflateSync(b).toString('hex').toUpperCase();
  const lines = Buffer.from('0 0 18 18 re W n 0 9 m 18 9 l S', 'latin1');
  const pattern = Buffer.concat([Buffer.from(`<</Type/Pattern/PatternType 1/PaintType 1/TilingType 1/BBox[0 0 18 18]/XStep 18/YStep 18/Matrix[0 -0.5 0.5 0 0 0]/Length ${lines.length}>>\nstream\n`, 'latin1'), lines, Buffer.from('\nendstream', 'latin1')]);
  const dict = '<</Subtype/Square/Rect[0 0 20 20]/C[0 0 0]/IC[1 1 1]/Pattern/BBObjPtr_HATCH/PatternName(Horizontal)/PatternColor[0 0 0]>>';
  const xml = `<BluebeamRevuToolSet><Title>T</Title><ToolChestItem><Name>Box</Name><Type>Bluebeam.PDF.Annotations.AnnotationSquare</Type><Raw>${hexZ(Buffer.from(dict, 'latin1'))}</Raw><Resources><ID>${hexZ(Buffer.from('HATCH'))}</ID><Data>${hexZ(pattern)}</Data></Resources></ToolChestItem></BluebeamRevuToolSet>`;
  const tool = (await parseBtx(xml, defaults)).items[0]!;
  // A quarter turn halved: determinant 0·0 - (-0.5·0.5) = 0.25, a 9 pt tile, 50 %. Black as the line: unset.
  assert.deepEqual([tool.style.hatch, tool.style.hatchScale, tool.style.hatchColor], ['horizontal', 50, undefined]);
});
