import { expect, test, type App } from '../support/app.ts';
import type { Pt } from '../support/driver.ts';

// A polylength's segment length dragged off its segment gets a leader back to it.

test.afterEach(async ({ app }) => {
  expect(app.errors).toEqual([]);
});

/** Whether any canvas shows the markup's orange (#ea580c) within 3 px of a page point. */
async function orangeAt(app: App, p: Pt): Promise<boolean> {
  const at = await app.at(p);
  return app.page.evaluate(({ x, y }) => {
    for (const canvas of document.querySelectorAll('canvas')) {
      const r = canvas.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom || !r.width) continue;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) continue;
      const [sx, sy] = [canvas.width / r.width, canvas.height / r.height];
      const d = ctx.getImageData(Math.round((x - r.left) * sx) - 3, Math.round((y - r.top) * sy) - 3, 7, 7).data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 60 && d[i]! > 180 && d[i + 1]! > 40 && d[i + 1]! < 150 && d[i + 2]! < 90) return true;
    }
    return false;
  }, at);
}

test('dragging a segment length off its segment draws a leader back to it', async ({ app }) => {
  await app.open('plan.pdf');
  await app.calibrate();
  await app.tool('polylength');
  await app.clicks([[300, 450], [500, 450], [500, 550]], 'enter');
  const [run] = await app.markups();
  await app.tool('select');
  await app.page.evaluate((id) => window.__nb.tools.select([id]), run!.id);
  await app.page.evaluate(() => window.__nb.viewer.zoomToRect({ x: 280, y: 330, w: 240, h: 240 }, 1));
  await app.settle();

  // Between the first segment (y 450) and where its label goes (y 370): blank before the drag.
  const gap: Pt = [400, 425];
  expect(await orangeAt(app, gap)).toBe(false);

  // The first segment's label sits on its middle, (400, 450): dragged 80 up.
  await app.drag([400, 450], [400, 370]);
  await expect.poll(async () => ((await app.raw())[0]!.style as { segmentLabelShifts?: unknown[] }).segmentLabelShifts?.[0]).toBeTruthy();
  const [dx, dy] = ((await app.raw())[0]!.style as { segmentLabelShifts: [number, number][] }).segmentLabelShifts[0]!;
  expect(Math.abs(dx)).toBeLessThan(2);
  expect(dy).toBeLessThan(-70);
  // The leader runs straight down from the label's box to the segment, through the gap.
  await expect.poll(() => orangeAt(app, gap)).toBe(true);
});
