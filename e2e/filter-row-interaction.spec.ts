import { expect, type Locator, type Page, test } from './test';

import { waitForGridSettled } from './grid-settled';

// Scenario tests of the filter row as a user works with it in the full-featured demo: every filter is checked again
// after the user leaves the field (Tab, a click elsewhere) and comes back, not only right after typing.

test.use({ viewport: { width: 1400, height: 1000 } });

const grid = (page: Page) => page.locator('.df-grid.container').first();
const filterCell = (page: Page, column: string) => grid(page).locator(`[data-section="filter"] .filter-cell.${column}`);
const filterInput = (page: Page, column: string) => filterCell(page, column).locator('input:not([type="hidden"])');
// the text of a column's cells in the rendered record rows
const columnValues = (page: Page, column: string) =>
  grid(page).locator(`.body-grid .df-anchored .df-grid.cell.${column}`).allInnerTexts();

async function openDemo(page: Page) {
  await page.goto('/examples/table');
  await page.waitForSelector('.body-grid .df-anchored .df-grid.cell.title', { timeout: 20_000 });
  expect(await waitForGridSettled(page), 'the grid did not settle').toBe(true);
}

// the user clicks the demo's toolbar title, outside of every field
async function clickElsewhere(page: Page) {
  await grid(page).getByText('Music Library').click();
}

async function isFocused(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => el === document.activeElement);
}

async function expectEveryValue(page: Page, column: string, check: (value: string) => boolean) {
  await expect
    .poll(async () => {
      const values = await columnValues(page, column);
      return values.length > 0 && values.every(check);
    })
    .toBe(true);
}

test.describe('filter row', () => {
  test.beforeEach(async ({ page }) => openDemo(page));

  test('a text filter keeps its text and its rows after Tab and after coming back', async ({ page }) => {
    const title = filterInput(page, 'title');
    await title.click();
    await page.keyboard.type('love');
    await expectEveryValue(page, 'title', (v) => v.toLowerCase().includes('love'));

    await page.keyboard.press('Tab');
    expect(await isFocused(title)).toBe(false);
    await expect(title).toHaveValue('love');
    await expectEveryValue(page, 'title', (v) => v.toLowerCase().includes('love'));

    await title.click();
    await expect(title).toHaveValue('love');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Delete');
    await clickElsewhere(page);
    await expect(title).toHaveValue('');
    await expect.poll(async () => (await columnValues(page, 'title')).some((v) => !v.toLowerCase().includes('love'))).toBe(true);
  });

  test('a number filter keeps its value after a click elsewhere and after coming back', async ({ page }) => {
    const year = filterInput(page, 'year');
    await year.click();
    await page.keyboard.type('1999');
    await expectEveryValue(page, 'year', (v) => v === '1999');

    await clickElsewhere(page);
    await expect(year).toHaveValue('1999');
    await expectEveryValue(page, 'year', (v) => v === '1999');

    await year.click();
    await expect(year).toHaveValue('1999');
    await page.keyboard.press('Tab');
    await expect(year).toHaveValue('1999');
    await expectEveryValue(page, 'year', (v) => v === '1999');
  });

  test('the choices filter picks with the keyboard and keeps its chips after Tab and coming back', async ({ page }) => {
    const languages = filterInput(page, 'language');
    const chips = filterCell(page, 'language').locator('.v-chip');
    await languages.click();
    const menu = page.locator('.v-overlay-container .v-overlay--active');
    await expect(menu.getByRole('option', { name: /^Slovenian$/ })).toBeVisible();

    await page.keyboard.type('Slov');
    await page.keyboard.press('Enter');
    await expect(chips).toHaveCount(1);
    await expect(chips.first()).toContainText('Slovenian');
    await expectEveryValue(page, 'language', (v) => v === 'Slovenian');

    // Escape closes the menu; Tab then reaches the field's clear button and the next Tab leaves the cell
    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(filterCell(page, 'language').getByRole('button', { name: 'Clear' })).toBeFocused();
    await page.keyboard.press('Tab');
    expect(await filterCell(page, 'language').evaluate((cell) => cell.contains(document.activeElement))).toBe(false);
    await expect(chips).toHaveCount(1);
    await expectEveryValue(page, 'language', (v) => v === 'Slovenian');

    // back into the field with Shift+Tab, then out with a click elsewhere
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(languages).toBeFocused();
    await expect(chips).toHaveCount(1);
    await clickElsewhere(page);
    await expect(languages).not.toBeFocused();
    await expect(chips).toHaveCount(1);
    await expectEveryValue(page, 'language', (v) => v === 'Slovenian');
  });

  test('Tab with the choices menu open closes the menu and leaves the cell; typing and Tab picks', async ({ page }) => {
    const languages = filterInput(page, 'language');
    const cell = filterCell(page, 'language');
    const chips = cell.locator('.v-chip');
    const menu = page.locator('.v-overlay-container .v-overlay--active');
    await languages.click();
    await expect(menu.getByRole('option', { name: /^Slovenian$/ })).toBeVisible();

    await page.keyboard.type('Slov');
    await page.keyboard.press('Enter');
    await expect(chips).toHaveCount(1);
    await expectEveryValue(page, 'language', (v) => v === 'Slovenian');

    // Tab without Escape: the menu closes and focus leaves the cell, skipping the clear button
    await expect(menu).toHaveCount(1);
    await page.keyboard.press('Tab');
    await expect(menu).toHaveCount(0);
    expect(await cell.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    await expect(chips).toHaveCount(1);
    await expectEveryValue(page, 'language', (v) => v === 'Slovenian');

    // typed text and Tab pick the highlighted choice
    await cell.locator('.v-autocomplete__menu-icon').click();
    await expect(menu.getByRole('option', { name: /^German$/ })).toBeVisible();
    await page.keyboard.type('Germ');
    await page.keyboard.press('Tab');
    await expect(menu).toHaveCount(0);
    await expect(chips).toHaveCount(2);
    await expect(chips.nth(1)).toContainText('German');
    expect(await cell.evaluate((el) => el.contains(document.activeElement))).toBe(false);
    await expect
      .poll(async () => [...new Set(await columnValues(page, 'language'))].sort())
      .toEqual(['German', 'Slovenian']);
  });

  test('every filter field fits inside its filter cell', async ({ page }) => {
    const cells = grid(page).locator('[data-section="filter"] .filter-cell');
    const boxes = await cells.evaluateAll((elements) =>
      elements
        .filter((cell) => cell.querySelector('.v-field'))
        .map((cell) => {
          const outer = cell.getBoundingClientRect();
          const field = cell.querySelector('.v-field')!.getBoundingClientRect();
          return {
            column: cell.className,
            fits:
              field.top >= outer.top - 0.5 &&
              field.bottom <= outer.bottom + 0.5 &&
              field.left >= outer.left - 0.5 &&
              field.right <= outer.right + 0.5,
            height: field.height,
          };
        }),
    );
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) {
      expect(box.fits, `${box.column} overflows its cell`).toBe(true);
      expect(box.height, `${box.column} has no height`).toBeGreaterThan(10);
    }
  });
});
