import { expect, openRibbonGroup, test } from '../support/app.ts';

// Markup Format › Polylength › Total length: a polylength can show only its segment lengths.

test.use({ toolbar: 'ribbon' });

test.afterEach(async ({ app }) => {
  expect(app.errors).toEqual([]);
});

test('unticking Total length hides a polylength’s total and keeps its value', async ({ app }) => {
  await app.open('plan.pdf');
  await app.calibrate();
  await app.tool('polylength');
  // 200 + 100 pt at 100 pt = 10 ft: 30 ft.
  await app.clicks([[300, 450], [500, 450], [500, 550]], 'enter');
  const [run] = await app.markups();
  await app.tool('select');
  await app.page.evaluate((id) => window.__nb.tools.select([id]), run!.id);
  await expect(app.page.locator('.ribbon, .rb-tabs').getByRole('tab', { name: 'Markup Format' })).toHaveAttribute('aria-selected', 'true');
  await openRibbonGroup(app, 'Polylength');

  const total = app.page.getByRole('checkbox', { name: 'Total length' });
  await expect(total).toBeChecked();
  await total.uncheck();
  const style = async () => ((await app.raw())[0]!.style as { showTotalLabel?: boolean }).showTotalLabel;
  await expect.poll(style).toBe(false);
  // The measurement itself is unchanged.
  expect((await app.markups())[0]!.measurement).toBe(`30'-0"`);

  // Ticked again: back to the default (shown), with no setting left on the markup.
  await openRibbonGroup(app, 'Polylength');
  await expect(total).not.toBeChecked();
  await total.check();
  await expect.poll(style).toBeUndefined();
});
