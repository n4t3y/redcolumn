import { expect, test, type App } from '../support/app.ts';
import type { Pt } from '../support/driver.ts';

// Right-click a polylength › Split: two polylengths that meet at the inner vertex nearest the click,
// each with its own total. plan.pdf is calibrated at 100 pt = 10 ft.
const PATH: Pt[] = [
  [300, 450],
  [500, 450],
  [500, 550],
  [600, 550],
];

/** Right-clicks a page point on the line and chooses Split. */
async function splitAt(app: App, p: Pt) {
  const at = await app.at(p);
  await app.page.mouse.click(at.x, at.y, { button: 'right' });
  await app.page.getByRole('menuitem', { name: 'Split', exact: true }).click();
}

const totals = async (app: App) => (await app.markups()).map((m) => m.measurement).sort();

test.afterEach(async ({ app }) => {
  expect(app.errors).toEqual([]);
});

test('Split makes two polylengths at the corner nearest the click; undo or Join makes one again', async ({ app }) => {
  await app.open('plan.pdf');
  await app.calibrate();
  await app.tool('polylength');
  await app.clicks(PATH, 'enter');
  // 200 + 100 + 100 pt = 400 pt = 40 ft.
  expect(await totals(app)).toEqual([`40'-0"`]);
  await app.tool('select');

  // On the second section, 20 pt above its lower corner (500, 550) and 80 below the upper one.
  await splitAt(app, [500, 530]);
  const parts = await app.markups();
  expect(parts.map((m) => m.type)).toEqual(['polylength', 'polylength']);
  // Up to (500, 550): 200 + 100 pt = 30 ft; from it: 100 pt = 10 ft.
  expect(await totals(app)).toEqual([`10'-0"`, `30'-0"`]);
  expect(parts.map((m) => m.points.length).sort()).toEqual([2, 3]);

  await app.page.keyboard.press('Control+z');
  await expect.poll(() => totals(app)).toEqual([`40'-0"`]);

  // Near the start (an end, not a corner): the nearest corner is (500, 450), 180 pt away. 200 pt and 200 pt.
  await splitAt(app, [320, 450]);
  await expect.poll(() => totals(app)).toEqual([`20'-0"`, `20'-0"`]);

  // Both selected, right-click one › Join: their ends meet at (500, 450), so they are one 40 ft run again.
  const ids = (await app.markups()).map((m) => m.id);
  await app.page.evaluate((all) => window.__nb.tools.select(all), ids);
  const at = await app.at([400, 450]);
  await app.page.mouse.click(at.x, at.y, { button: 'right' });
  await app.page.getByRole('menuitem', { name: 'Join', exact: false }).first().click();
  await expect.poll(() => totals(app)).toEqual([`40'-0"`]);
  expect((await app.markups())[0]!.points).toHaveLength(4);
});
