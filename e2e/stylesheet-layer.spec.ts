import { expect, test } from './test';

import { openA11yDemo } from './a11y-helpers';

// The grid's stylesheet is in the cascade layer `vuetify-overrides.dynamicforms-vue-grid`: Vuetify's utility classes and
// the application's unlayered rules override it whatever their specificity.

test("a Vuetify utility class on the grid overrides the grid's own rule", async ({ page }) => {
  await openA11yDemo(page);
  const grid = page.locator('.df-grid.container').first();
  await expect(grid).toHaveCSS('overflow-x', 'auto');
  await grid.evaluate((el) => el.classList.add('overflow-x-hidden'));
  await expect(grid).toHaveCSS('overflow-x', 'hidden');
});

test("an application rule of lower specificity overrides the grid's own rule", async ({ page }) => {
  await openA11yDemo(page);
  const grid = page.locator('.df-grid.container').first();
  await expect(grid).toHaveCSS('position', 'relative');
  await page.addStyleTag({ content: '.df-component { position: static; }' });
  await expect(grid).toHaveCSS('position', 'static');
});
