import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { exportWithAnnotations } from './export.ts';
import { DEFAULT_STYLES, type Markup, type MarkupType, type Point } from './model.ts';
import { drawMarkup } from './render.ts';
import { DEFAULT_STROKE_ENDS, pdfLineCap, pdfLineJoin, setStrokeEnds, strokeEnds, strokeEndsOverhang } from './strokeEnds.ts';
import { assertValidPdf } from '../test/qpdf.ts';

afterEach(() => setStrokeEnds(DEFAULT_STROKE_ENDS));

const markup = (type: MarkupType, points: Point[], style: Partial<Markup['style']> = {}): Markup => ({
  id: 'm1',
  type,
  pageIndex: 0,
  points,
  style: { ...DEFAULT_STYLES[type], width: 2, ...style },
  status: 'none',
  author: 'Tester',
  createdAt: 1,
  modifiedAt: 1,
});

// A corner: right 100 pt, then down 100 pt.
const corner = (style: Partial<Markup['style']> = {}) => markup('polyline', [[100, 100], [200, 100], [200, 200]], style);

async function exported(m: Markup): Promise<{ bytes: Uint8Array; content: string; rect: number[] }> {
  const doc = await PDFDocument.create();
  doc.addPage([400, 400]);
  const bytes = await exportWithAnnotations((await doc.save()).buffer as ArrayBuffer, [m]);
  const out = await PDFDocument.load(bytes);
  const annot = out.context.lookup(out.getPage(0).node.Annots()!.get(0), PDFDict);
  const rect = annot.lookup(PDFName.of('Rect'), PDFArray).asArray().map((n) => (n as PDFNumber).asNumber());
  const content = out.context
    .enumerateIndirectObjects()
    .flatMap(([, o]) => (o instanceof PDFRawStream && o.dict.get(PDFName.of('Subtype')) === PDFName.of('Form') ? [Buffer.from(decodePDFRawStream(o).decode()).toString('latin1')] : []))
    .join('\n');
  return { bytes, content, rect };
}

test('the PDF numbers of caps and joins are those of ISO 32000-1 (tables 54 and 55)', () => {
  assert.deepEqual([pdfLineCap('butt'), pdfLineCap('round'), pdfLineCap('square')], [0, 1, 2]);
  assert.deepEqual([pdfLineJoin('miter'), pdfLineJoin('round'), pdfLineJoin('bevel')], [0, 1, 2]);
});

test('round ends and corners by default; an unknown value falls back to round', () => {
  assert.deepEqual({ ...strokeEnds() }, { cap: 'round', join: 'round' });
  setStrokeEnds({ cap: 'square', join: 'bevel' });
  assert.deepEqual({ ...strokeEnds() }, { cap: 'square', join: 'bevel' });
  setStrokeEnds({ cap: 'pointy' as never, join: undefined });
  assert.deepEqual({ ...strokeEnds() }, { cap: 'round', join: 'round' });
});

test('how far square ends and mitered corners reach past round ones', () => {
  // Width 2: a square end on a slanted line reaches its corner, √2 · 1 from the point, √2 − 1 past a round one;
  // a mitered corner up to the miter limit, 10 · 1, 9 past a round one.
  assert.equal(strokeEndsOverhang({ cap: 'round', join: 'round' }, 2), 0);
  assert.equal(strokeEndsOverhang({ cap: 'butt', join: 'bevel' }, 2), 0);
  assert.ok(Math.abs(strokeEndsOverhang({ cap: 'square', join: 'round' }, 2) - (Math.SQRT2 - 1)) < 1e-12);
  assert.equal(strokeEndsOverhang({ cap: 'square', join: 'miter' }, 2), 9);
});

test('with the defaults the appearance is written with round caps and joins, as before', async () => {
  const { content, bytes } = await exported(corner());
  assert.match(content, /\n2 w\n1 J 1 j\n/);
  assertValidPdf(bytes, 'round');
});

test('the chosen cap and join are written into the appearance', async () => {
  setStrokeEnds({ cap: 'butt', join: 'miter' });
  const flat = await exported(corner());
  assert.match(flat.content, /\n2 w\n0 J 0 j\n/);
  assertValidPdf(flat.bytes, 'butt/miter');

  setStrokeEnds({ cap: 'square', join: 'bevel' });
  const square = await exported(corner());
  assert.match(square.content, /\n2 w\n2 J 2 j\n/);
  assertValidPdf(square.bytes, 'square/bevel');
});

test('a highlighter keeps flat ends and an exact dash pattern flat dashes, whatever the cap', async () => {
  setStrokeEnds({ cap: 'square', join: 'round' });
  const hl = await exported(markup('highlighter', [[100, 100], [200, 100]]));
  assert.match(hl.content, /\n2 J 1 j\n[^\n]*RG\n0 J\n/);
  const dashed = await exported(corner({ dashArray: [6, 3] }));
  assert.match(dashed.content, /\[6 3\] 0 d\s+0 J/);
});

test('Rect grows by how far mitered corners can reach', async () => {
  const round = await exported(corner());
  setStrokeEnds({ cap: 'butt', join: 'miter' });
  const miter = await exported(corner());
  // Width 2, miter limit 10: 9 pt further on every side (worked out above).
  const grown = miter.rect.map((v, i) => v - round.rect[i]!);
  for (const [i, d] of grown.entries()) assert.ok(Math.abs(d - (i < 2 ? -9 : 9)) < 1e-3, `side ${i}: ${d}`);
});

/** A canvas context that records the cap and join each stroke is drawn with. */
function recordingContext() {
  const strokes: { cap: unknown; join: unknown }[] = [];
  const stack: Record<string | symbol, unknown>[] = [];
  let t: Record<string | symbol, unknown> = { lineCap: 'butt', lineJoin: 'miter' };
  const ctx = new Proxy({}, {
    get(_, key) {
      if (key in t) return t[key];
      if (key === 'measureText') return () => ({ width: 10 });
      if (key === 'stroke') return () => strokes.push({ cap: t.lineCap, join: t.lineJoin });
      if (key === 'save') return () => stack.push({ ...t });
      if (key === 'restore') return () => (t = stack.pop() ?? t);
      return () => undefined;
    },
    set(_, key, value) {
      t[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, strokes };
}

test('markups are drawn on screen with the chosen cap and join', () => {
  const plain = recordingContext();
  drawMarkup(plain.ctx, corner());
  assert.deepEqual(plain.strokes, [{ cap: 'round', join: 'round' }]);

  setStrokeEnds({ cap: 'butt', join: 'bevel' });
  const flat = recordingContext();
  drawMarkup(flat.ctx, corner());
  assert.deepEqual(flat.strokes, [{ cap: 'butt', join: 'bevel' }]);

  const hl = recordingContext();
  drawMarkup(hl.ctx, markup('highlighter', [[100, 100], [200, 100]]));
  assert.deepEqual(hl.strokes.map((s) => s.cap), ['butt']);
});
