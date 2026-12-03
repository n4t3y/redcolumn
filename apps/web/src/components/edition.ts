/**
 * The edition label: a word such as CUSTOM shown centred at the top of the window, so a build made
 * from a fork can be told apart from the official redcolumn. It is set at build time with
 * VITE_EDITION_LABEL; official builds leave it unset and show nothing.
 */
export const EDITION_LABEL = ((import.meta.env?.VITE_EDITION_LABEL as string | undefined) ?? '').trim();

/** A box on screen, in CSS pixels. */
export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * True when `label`, widened by `gap` on each side, overlaps none of `others` (the top bar's
 * controls). Boxes with no area (hidden controls) are ignored.
 */
export function clearOf(label: Box, others: readonly Box[], gap = 8): boolean {
  return others.every(
    (o) => o.right <= o.left || o.bottom <= o.top || o.right <= label.left - gap || o.left >= label.right + gap || o.bottom <= label.top || o.top >= label.bottom,
  );
}
