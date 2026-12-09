/**
 * How the ends and corners of markup lines are drawn, on screen and in saved PDFs: a preference
 * (Tools › Sketch: Join and Cap), the same for every markup. Round ends and corners by default.
 */
export type LineCap = 'butt' | 'round' | 'square';
export type LineJoin = 'miter' | 'round' | 'bevel';

export interface StrokeEnds {
  cap: LineCap;
  join: LineJoin;
}

export const STROKE_CAPS: readonly LineCap[] = ['butt', 'round', 'square'];
export const STROKE_JOINS: readonly LineJoin[] = ['miter', 'round', 'bevel'];
export const DEFAULT_STROKE_ENDS: Readonly<StrokeEnds> = { cap: 'round', join: 'round' };

const current: StrokeEnds = { ...DEFAULT_STROKE_ENDS };

/** The caps and joins markups are drawn and saved with. */
export function strokeEnds(): Readonly<StrokeEnds> {
  return current;
}

/** Sets the caps and joins of every markup drawn or saved from now on. Unknown values fall back to round. */
export function setStrokeEnds(ends: Partial<StrokeEnds>) {
  current.cap = STROKE_CAPS.includes(ends.cap as LineCap) ? (ends.cap as LineCap) : DEFAULT_STROKE_ENDS.cap;
  current.join = STROKE_JOINS.includes(ends.join as LineJoin) ? (ends.join as LineJoin) : DEFAULT_STROKE_ENDS.join;
}

/** A PDF line cap style (`J`): 0 butt, 1 round, 2 projecting square (ISO 32000-1, table 54). */
export function pdfLineCap(cap: LineCap): 0 | 1 | 2 {
  return cap === 'butt' ? 0 : cap === 'round' ? 1 : 2;
}

/** A PDF line join style (`j`): 0 miter, 1 round, 2 bevel (ISO 32000-1, table 55). */
export function pdfLineJoin(join: LineJoin): 0 | 1 | 2 {
  return join === 'miter' ? 0 : join === 'round' ? 1 : 2;
}

/** The miter limit of mitered corners: the default of both canvas and PDF (ISO 32000-1, 8.4.3.5). */
export const MITER_LIMIT = 10;

/**
 * How much further than half the line's width a line with these ends can reach past its points,
 * compared with round ends: a square end on a slanted line reaches to its corner, (√2 − 1)·w/2
 * further; a mitered corner up to (MITER_LIMIT − 1)·w/2 further. Round and bevel corners and
 * round and flat ends add nothing.
 */
export function strokeEndsOverhang(ends: Readonly<StrokeEnds>, width: number): number {
  const square = ends.cap === 'square' ? ((Math.SQRT2 - 1) * width) / 2 : 0;
  const miter = ends.join === 'miter' ? ((MITER_LIMIT - 1) * width) / 2 : 0;
  return Math.max(square, miter);
}
