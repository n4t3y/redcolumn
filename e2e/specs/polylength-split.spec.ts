import { expect, test, type App } from '../support/app.ts';
import type { Pt } from '../support/driver.ts';

// Right-click › Split at Vertex on a polylength's corner: two polylengths that meet there, each with
// its own total. plan.pdf is calibrated at 100 pt = 10 ft.
const PATH: Pt[] = [
  [300, 450],
  [500, 450],
  [500, 550],
  [600, 550],
];

/** Right-clicks a page point and returns the Split at Vertex item (absent where it is not offered). */
async function splitItemAt(app: App, p: Pt) {
  const at = await app.at(p);
  await app.page.mouse.click(at.x, at.y, { button: 'right' });
  await expect(app.page.getByRole('menuitem', { name: 'Flatten', exact: true })).toBeVisible();
  return app.page.getByRole('menuitem', { name: 'Split at Vertex' });
}

test.afterEach(async ({ app }) => {
  expect(app.errors).toEqual([]);
});

test('Split at Vertex makes two polylengths, each with its own total; undo joins them', async ({ app }) => {
  await app.open('plan.pdf');
  await app.calibrate();
  await app.tool('polylength');
  await app.clicks(PATH, 'enter');
  // 200 + 100 + 100 pt = 400 pt = 40 ft.
  expect((await app.markups()).map((m) => m.measurement)).toEqual([`40'-0"`]);
  await app.tool('select');

  // The path's ends have nothing to split.
  await expect(await splitItemAt(app, PATH[3]!)).toHaveCount(0);
  await app.page.keyboard.press('Escape');

  await (await splitItemAt(app, PATH[2]!)).click();
  const parts = await app.markups();
  expect(parts.map((m) => m.type)).toEqual(['polylength', 'polylength']);
  // Up to the third corner: 200 + 100 pt = 30 ft; from it: 100 pt = 10 ft.
  expect(parts.map((m) => m.measurement).sort()).toEqual([`10'-0"`, `30'-0"`]);
  expect(parts.map((m) => m.points.length).sort()).toEqual([2, 3]);

  await app.page.keyboard.press('Control+z');
  await expect.poll(async () => (await app.markups()).map((m) => m.measurement)).toEqual([`40'-0"`]);
});
