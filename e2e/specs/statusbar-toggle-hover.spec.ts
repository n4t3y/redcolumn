import { expect, test } from '../support/app.ts';

// A status bar toggle that is on keeps its teal while the pointer is over it, so clicking one
// shows at once that it turned on; hover only deepens the teal a little. Off toggles keep the
// neutral hover tint. The same problem as the Markups list's selected row (#574).
// The teals are the .status-toggle.on rules' own values in features.css.
const ON = 'rgba(20, 163, 154, 0.28)';
const ON_HOVER = 'rgba(20, 163, 154, 0.36)';

test.describe('status bar toggle hover', () => {
  test('an on toggle stays teal under the pointer, slightly deeper', async ({ app }) => {
    await app.open('plan.pdf');
    const bar = app.page.locator('.statusbar');
    const snapMarkup = bar.getByRole('button', { name: 'Snap Markup', exact: true });
    const polar = bar.getByRole('button', { name: 'Polar', exact: true });
    await expect(snapMarkup).toBeEnabled();
    await expect(polar).toBeEnabled();

    // Start with both off (the defaults may have either on).
    for (const b of [snapMarkup, polar]) {
      if ((await b.getAttribute('aria-pressed')) === 'true') await b.click();
      await expect(b).toHaveAttribute('aria-pressed', 'false');
    }

    const background = (b: typeof polar) => b.evaluate((el) => getComputedStyle(el).backgroundColor);

    // Turn Snap Markup on and leave the pointer on it: it shows on at once.
    await snapMarkup.hover();
    await snapMarkup.click();
    await expect(snapMarkup).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => background(snapMarkup)).toBe(ON_HOVER);

    // Pointer on an off toggle: that one gets the neutral hover tint, Snap Markup the plain teal.
    await polar.hover();
    await expect.poll(() => background(snapMarkup)).toBe(ON);
    const offHover = await background(polar);
    expect(offHover).not.toBe(ON);
    expect(offHover).not.toBe(ON_HOVER);
    expect(offHover).not.toBe('rgba(0, 0, 0, 0)');

    // Turning it off under the pointer drops the teal at once.
    await snapMarkup.hover();
    await snapMarkup.click();
    await expect(snapMarkup).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => background(snapMarkup)).toBe(offHover);
  });
});
