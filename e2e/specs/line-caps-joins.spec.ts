import { expect, test, type App } from '../support/app.ts';

// Preferences › Tools › Sketch › Line Join and Line End: how the corners and ends of markup lines are
// drawn (packages/markup/src/strokeEnds.ts). Round by default; the choice is kept between launches.

/** A thick corner, so its end and its corner show clearly. */
const addCorner = (app: App) =>
  app.page.evaluate(() =>
    (window.__nb.tools.store as unknown as { add(m: object): void }).add({ id: 'e2e-corner', type: 'polyline', pageIndex: 0, points: [[200, 200], [320, 200], [320, 320]], style: { stroke: '#dc2626', width: 12, opacity: 1 }, author: 'Reviewer', createdAt: 1, modifiedAt: 1, status: 'none' }),
  );

/**
 * Whether the screen is red at page points near the line (zoomed in on it). Worked out from the
 * corner above, 12 pt wide (6 pt either side of its middle line):
 * - (195, 200) is 5 pt before its start point: inside a round end (radius 6), outside a flat one;
 * - (325, 195) is 7.07 pt from its corner (320, 200): outside a round corner (radius 6), inside a
 *   mitered one, whose outer corner is (326, 194).
 */
async function redAt(app: App, points: readonly [number, number][]): Promise<boolean[]> {
  await app.page.evaluate(() => window.__nb.viewer.zoomToRect({ x: 180, y: 180, w: 160, h: 160 }, 1.1));
  await app.page.waitForTimeout(400);
  const out: boolean[] = [];
  for (const p of points) {
    const at = await app.at(p);
    const png = await app.page.screenshot({ clip: { x: Math.round(at.x), y: Math.round(at.y), width: 1, height: 1 } });
    const [r, g, b] = await app.page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      return [...ctx.getImageData(0, 0, 1, 1).data];
    }, png.toString('base64'));
    out.push(r! > 180 && g! < 90 && b! < 90);
  }
  return out;
}

const PROBES: [number, number][] = [[195, 200], [325, 195]];

async function openSketchPreferences(app: App) {
  await app.cmd('file.preferences');
  await app.page.getByRole('tab', { name: 'Tools', exact: true }).click();
  await app.page.getByRole('tab', { name: 'Sketch', exact: true }).click();
}

test('Line Join and Line End redraw markups and are kept after a reload', async ({ app }) => {
  await app.open('plan.pdf');
  await addCorner(app);
  // Round: the end reaches back past the start point; the corner is rounded off.
  await expect.poll(() => redAt(app, PROBES)).toEqual([true, false]);

  await openSketchPreferences(app);
  await expect(app.page.getByRole('radio', { name: 'Round join' })).toHaveAttribute('aria-checked', 'true');
  await expect(app.page.getByRole('radio', { name: 'Round end' })).toHaveAttribute('aria-checked', 'true');
  await app.page.getByRole('radio', { name: 'Miter join' }).click();
  await app.page.getByRole('radio', { name: 'Flush end' }).click();
  await expect(app.page.getByRole('radio', { name: 'Miter join' })).toHaveAttribute('aria-checked', 'true');
  await expect(app.page.getByRole('radio', { name: 'Flush end' })).toHaveAttribute('aria-checked', 'true');
  await expect(app.page.getByRole('radio', { name: 'Round end' })).toHaveAttribute('aria-checked', 'false');
  // Cancel leaves them as they were.
  await app.page.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(await redAt(app, PROBES)).toEqual([true, false]);

  await openSketchPreferences(app);
  await app.page.getByRole('radio', { name: 'Miter join' }).click();
  await app.page.getByRole('radio', { name: 'Flush end' }).click();
  await app.page.getByRole('button', { name: 'Save', exact: true }).click();
  // Flat: the line stops at its start point; mitered: the corner is square.
  await expect.poll(() => redAt(app, PROBES)).toEqual([false, true]);

  // After a restart the line is drawn as it was left.
  await app.page.reload();
  await app.page.waitForFunction(() => !!window.__nb?.commands);
  await app.open('plan.pdf');
  await addCorner(app);
  await expect.poll(() => redAt(app, PROBES)).toEqual([false, true]);
  await openSketchPreferences(app);
  await expect(app.page.getByRole('radio', { name: 'Miter join' })).toHaveAttribute('aria-checked', 'true');
  await expect(app.page.getByRole('radio', { name: 'Flush end' })).toHaveAttribute('aria-checked', 'true');
  expect(app.errors).toEqual([]);
});
