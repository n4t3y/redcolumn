/** A thumbnail's box on screen (a DOMRect will do). */
export interface ThumbBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Whether thumbnails sit side by side: the neighbour starts on the same row. */
export function sideBySide(box: ThumbBox, neighbour: ThumbBox | null | undefined): boolean {
  return !!neighbour && Math.abs(neighbour.top - box.top) < 1;
}

/**
 * Where something dropped on thumbnail `page` goes, as a page index of the document before the
 * drop: the first half of the thumbnail drops before it (`page`), the second half after it
 * (`page + 1`). In one column the halves are top and bottom; side by side they are left and right,
 * the right half being "after" unless the panel reads right to left.
 */
export function thumbDropIndex(page: number, box: ThumbBox, x: number, y: number, layout: { sideBySide: boolean; rtl?: boolean }): number {
  const after = layout.sideBySide ? (x > box.left + box.width / 2) !== !!layout.rtl : y > box.top + box.height / 2;
  return after ? page + 1 : page;
}
