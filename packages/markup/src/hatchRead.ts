import { HATCH_PATTERNS, hatchScaleOf, resolveHatch, type HatchPattern } from './hatches';
import type { MarkupStyle } from './model';

/**
 * Reading a hatch back from what Revu (and redcolumn's export) writes on a shape: /PatternName, the
 * pattern's name in Revu's standard set, which is also ours; /PatternColor; and the /Pattern tiling
 * stream, whose tile size gives the scale.
 */

/** Our standard pattern of that name ("Diagonal Up", "10% Dots"), or null. */
export function standardHatchNamed(name: string | null | undefined): HatchPattern | null {
  const wanted = name?.trim().toLowerCase();
  if (!wanted) return null;
  const found = HATCH_PATTERNS.find((p) => p.value !== 'none' && p.label.toLowerCase() === wanted);
  return found && found.value !== 'none' ? found.value : null;
}

/**
 * The edge of one tile on the page, in points: a tiling pattern's /XStep through its /Matrix. Revu
 * keeps the tile at 18 and scales /Matrix; redcolumn scales the tile and leaves /Matrix alone.
 */
export function patternTile(xStep: number | null, matrix: readonly number[] | null): number | null {
  if (xStep === null || !(Math.abs(xStep) > 0)) return null;
  const [a, b, c, d] = matrix && matrix.length >= 4 ? matrix : [1, 0, 0, 1];
  const scale = Math.sqrt(Math.abs(a! * d! - b! * c!));
  return scale > 0 ? Math.abs(xStep) * scale : null;
}

/**
 * The hatch style for a shape: `hatch` from the name; `hatchColor` only when it differs from the
 * line colour (unset follows it, which is how our export writes an unset one); `hatchScale` in
 * percent from the tile size, left unset at 100. Nothing for a name outside the standard set.
 */
export function hatchStyle(name: string | null | undefined, color: string | null, stroke: string | null, tile: number | null): Partial<MarkupStyle> {
  const hatch = standardHatchNamed(name);
  if (!hatch) return {};
  const def = resolveHatch(hatch)!;
  const percent = tile ? hatchScaleOf(Math.round((tile / (def.size * def.scaleX)) * 100)) : 100;
  return {
    hatch,
    ...(color && color.toLowerCase() !== stroke?.toLowerCase() ? { hatchColor: color } : {}),
    ...(percent !== 100 ? { hatchScale: percent } : {}),
  };
}
