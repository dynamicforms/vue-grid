import { expect, type Locator, test } from './test';

import { openA11yDemo } from './a11y-helpers';

// The grid's own icons are 1.5em of their parent's text, the size of a v-icon, through the `df-component` class of
// the grid's root element and the stylesheet of @dynamicforms/vuetify-inputs.

async function sizeInEm(icon: Locator): Promise<{ width: number; height: number }> {
  return icon.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const fontSize = Number.parseFloat(getComputedStyle(el.parentElement!).fontSize);
    return { width: box.width / fontSize, height: box.height / fontSize };
  });
}

async function expectVIconSize(icon: Locator) {
  await expect(icon.locator('svg')).toBeVisible();
  const size = await sizeInEm(icon);
  expect(size.width).toBeCloseTo(1.5, 1);
  expect(size.height).toBeCloseTo(1.5, 1);
}

test('the selection bar icons are 1.5em', async ({ page }) => {
  await openA11yDemo(page);
  await page.getByRole('cell', { name: 'Track 003', exact: true }).click({ modifiers: ['Shift'] });
  const status = page.getByRole('status');
  await expectVIconSize(status.getByRole('button', { name: /cancel selection/i }));
  await expectVIconSize(status.getByRole('button', { name: /invert selection/i }));
});

test('the no-data icon is 1.5em', async ({ page }) => {
  await openA11yDemo(page);
  await page.getByRole('button', { name: 'Remove all records' }).click();
  await expectVIconSize(page.locator('.df-summary-no-data .cached-icon-wrapper'));
});
