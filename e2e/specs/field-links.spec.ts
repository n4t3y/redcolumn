import { expect, test, type App } from '../support/app.ts';
import { PLAN, type Pt } from '../support/driver.ts';

// Linking to markup values: a room's Wall Length column follows the wall measurements it is
// linked to (Properties › Custom Columns › 🔗), and loses a link when its wall is deleted.

const r = PLAN.room;
const room: Pt[] = [
  [r.x, r.y],
  [r.x + r.w, r.y],
  [r.x + r.w, r.y + r.h],
  [r.x, r.y + r.h],
  [r.x, r.y],
];

type Raw = { id: string; type: string; points: Pt[]; fields?: Record<string, string>; fieldLinks?: Record<string, { sources: { id: string; key: string }[]; value: string }> };
const raw = async (app: App) => (await app.raw()) as unknown as Raw[];
const roomOf = async (app: App) => (await raw(app)).find((m) => m.type === 'area')!;

async function addWallLengthColumn(app: App) {
  await app.page.evaluate(() => {
    const store = window.__nb.tools.store as unknown as { columnSet(): { statuses: unknown[] }; setColumnSet(set: object): void };
    store.setColumnSet({ columns: [{ id: 'wl', name: 'Wall Length', type: 'number' }], statuses: store.columnSet().statuses });
  });
}

test.describe('linking to markup values', () => {
  test('a field linked to two walls shows their total, follows them, and loses a deleted wall', async ({ app }) => {
    await app.open('plan.pdf');
    await app.calibrate();
    await addWallLengthColumn(app);
    await app.tool('area');
    await app.clicks(room);
    // Two walls at the plan's 100 pt = 10 ft: 200 pt is 20 ft, 100 pt is 10 ft.
    await app.tool('length');
    await app.clicks([[300, 450], [500, 450]], 'enter');
    await app.tool('length');
    await app.clicks([[300, 500], [400, 500]], 'enter');
    const walls = (await raw(app)).filter((m) => m.type === 'length');
    expect(walls).toHaveLength(2);
    // Clicked points land a hair off whole page points: tell the walls apart by their run.
    const run = (m: Raw) => Math.abs(m.points[1]![0] - m.points[0]![0]);
    const [long, short] = run(walls[0]!) > run(walls[1]!) ? [walls[0]!, walls[1]!] : [walls[1]!, walls[0]!];

    // Select the room and link its Wall Length to both walls.
    await app.page.evaluate((id) => window.__nb.tools.select([id]), (await roomOf(app)).id);
    await app.page.getByRole('button', { name: 'Properties', exact: true }).click();
    const props = app.page.locator('.props-panel');
    await props.getByRole('button', { name: 'Link Wall Length to markups' }).click();
    const dialog = app.page.getByRole('form', { name: 'Link to Markups' });
    const boxes = dialog.getByRole('checkbox');
    await expect(boxes).toHaveCount(2);
    await boxes.nth(0).check();
    await boxes.nth(1).check();
    // 20 ft + 10 ft.
    await expect(dialog.getByText('Total: 30')).toBeVisible();
    await dialog.getByRole('button', { name: 'Link' }).click();
    await expect.poll(async () => (await roomOf(app)).fields?.wl).toBe('30');
    expect((await roomOf(app)).fieldLinks?.wl?.sources.map((s) => [s.id, s.key]).sort()).toEqual([[long.id, 'measurement'], [short.id, 'measurement']].sort());
    // Linked, the field cannot be typed into: it shows the value with its link.
    await expect(props.getByText('🔗 30')).toBeVisible();

    // The short wall stretched to 150 pt (15 ft): the field follows, 20 + 15 = 35.
    await app.page.evaluate((id) => window.__nb.tools.store.update(id, { points: [[300, 500], [450, 500]] }), short.id);
    await expect.poll(async () => (await roomOf(app)).fields?.wl).toBe('35');

    // The long wall deleted: its link goes, and the field is the short wall's 15 ft alone.
    await app.page.evaluate(() => window.__nb.tools.store.checkpoint());
    await app.page.evaluate((id) => window.__nb.tools.select([id]), long.id);
    await app.cmd('edit.delete');
    await expect.poll(async () => (await roomOf(app)).fieldLinks?.wl?.sources.map((s) => s.id)).toEqual([short.id]);
    await expect.poll(async () => (await roomOf(app)).fields?.wl).toBe('15');

    // Undo brings the wall and its link back.
    await app.cmd('edit.undo');
    await expect.poll(async () => (await roomOf(app)).fieldLinks?.wl?.sources.length).toBe(2);
    await expect.poll(async () => (await roomOf(app)).fields?.wl).toBe('35');

    // Unlink keeps the value as a plain one.
    await app.page.evaluate((id) => window.__nb.tools.select([id]), (await roomOf(app)).id);
    await props.getByRole('button', { name: 'Unlink' }).click();
    await expect.poll(async () => (await roomOf(app)).fieldLinks).toBeUndefined();
    expect((await roomOf(app)).fields?.wl).toBe('35');
  });

  test('a link that would make a field depend on itself is refused', async ({ app }) => {
    await app.open('plan.pdf');
    await app.calibrate();
    await addWallLengthColumn(app);
    await app.tool('area');
    await app.clicks(room);
    await app.tool('area');
    await app.clicks([[300, 450], [400, 450], [400, 550], [300, 550], [300, 450]]);
    const [a, b] = (await raw(app)).filter((m) => m.type === 'area');
    // B's Wall Length already follows A's; A's Wall Length is then linked to B's.
    await app.page.evaluate(([a, b]) => window.__nb.tools.store.update(b!, { fields: { wl: '0' }, fieldLinks: { wl: { sources: [{ id: a!, key: 'custom:wl' }], value: '0' } } }), [a!.id, b!.id]);
    await app.page.evaluate((id) => window.__nb.tools.select([id]), a!.id);
    await app.page.getByRole('button', { name: 'Properties', exact: true }).click();
    await app.page.locator('.props-panel').getByRole('button', { name: 'Link Wall Length to markups' }).click();
    const dialog = app.page.getByRole('form', { name: 'Link to Markups' });
    const row = dialog.getByRole('listitem');
    await expect(row).toHaveCount(1);
    await row.getByRole('checkbox').check();
    await row.getByRole('combobox').selectOption('custom:wl');
    await dialog.getByRole('button', { name: 'Link' }).click();
    await expect(dialog.getByRole('alert')).toHaveText('This link would make the field depend on itself.');
    expect((await raw(app)).find((m) => m.id === a!.id)!.fieldLinks).toBeUndefined();
  });
});
