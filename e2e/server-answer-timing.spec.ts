/**
 * @file e2e/server-answer-timing.spec.ts
 *
 * Infinite scroll in the server-side demo with each answer timing its **Server answers** select offers: at once (a
 * resolved promise), on the next task, after 0.8–1.6 s, and an error after 0.3 s. Each timing runs the same user
 * scenario: load the first page, scroll to the bottom for further pages, and stay at the bottom.
 */
import { expect, Page, test } from './test';

const PAGE_SIZE = 30;

async function openDemo(page: Page, latency: string) {
  await page.goto('/examples/server-side');
  await page.waitForSelector('.df-summary-no-data', { timeout: 10_000 });
  await page.locator('select.server-latency').selectOption(latency);
}

/** The demo's "<loaded> / <total>" counter. */
async function loadedCount(page: Page): Promise<number> {
  const text = (await page.locator('.df-grid.container').getByText(/^\d+ \/ \d+$/).textContent()) ?? '';
  return Number(text.split('/')[0]);
}

/**
 * The counter once it stopped changing: a first page that leaves the bottom of the list within 200 px of the viewport
 * is followed by further pages without a scroll.
 */
async function settledCount(page: Page): Promise<number> {
  let previous = -1;
  let current = await loadedCount(page);
  /* eslint-disable no-await-in-loop -- each reading is compared with the one before */
  while (current !== previous) {
    previous = current;
    await page.waitForTimeout(2_000);
    current = await loadedCount(page);
  }
  /* eslint-enable no-await-in-loop */
  return current;
}

async function scrollToBottom(page: Page) {
  await page.locator('.df-grid.body-grid').evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
}

/** Counts how often the loading indicator appears during `ms`. */
function loadingIndicatorsDuring(page: Page, ms: number): Promise<number> {
  return page.evaluate(
    (duration) =>
      new Promise<number>((resolve) => {
        const body = document.querySelector('.df-grid-body')!;
        let shown = !!body.querySelector('.df-summary-loading');
        let appearances = 0;
        const observer = new MutationObserver(() => {
          const now = !!body.querySelector('.df-summary-loading');
          if (now && !shown) appearances++;
          shown = now;
        });
        observer.observe(body, { childList: true, subtree: true });
        setTimeout(() => {
          observer.disconnect();
          resolve(appearances);
        }, duration);
      }),
    ms,
  );
}

test.describe('server-side demo with every server answer timing', () => {
  for (const latency of ['instant', 'next-task', 'slow']) {
    test(`pages arrive as the user scrolls to the bottom (${latency})`, async ({ page }) => {
      await openDemo(page, latency);
      await page.getByRole('button', { name: 'Load data' }).click();
      await expect.poll(() => loadedCount(page), { timeout: 5_000 }).toBeGreaterThanOrEqual(PAGE_SIZE);
      const first = await settledCount(page);

      await scrollToBottom(page);
      await expect.poll(() => loadedCount(page), { timeout: 5_000 }).toBe(first + PAGE_SIZE);
      await scrollToBottom(page);
      await expect.poll(() => loadedCount(page), { timeout: 5_000 }).toBe(first + 2 * PAGE_SIZE);

      await expect(page.locator('.df-anchored .df-grid.cell.id').last()).toBeVisible();
      await expect(page.locator('.df-summary-loading')).toHaveCount(0);
    });
  }

  test('a failing server is asked once, not again while the user stays at the bottom', async ({ page }) => {
    await openDemo(page, 'fails');
    await page.getByRole('button', { name: 'Load data' }).click();
    await expect(page.getByText('The server did not answer')).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('.df-summary-no-data')).toBeVisible();

    expect(await loadingIndicatorsDuring(page, 2_000)).toBe(0);
  });

  test('a page that fails is asked for again when the user scrolls to the bottom again', async ({ page }) => {
    await openDemo(page, 'instant');
    await page.getByRole('button', { name: 'Load data' }).click();
    await expect.poll(() => loadedCount(page), { timeout: 5_000 }).toBeGreaterThanOrEqual(PAGE_SIZE);
    const first = await settledCount(page);

    await page.locator('select.server-latency').selectOption('fails');
    await scrollToBottom(page);
    await expect(page.getByText('The server did not answer')).toBeVisible({ timeout: 5_000 });
    expect(await loadingIndicatorsDuring(page, 2_000)).toBe(0);
    expect(await loadedCount(page)).toBe(first);

    await page.locator('select.server-latency').selectOption('instant');
    await page.locator('.df-grid.body-grid').evaluate((el) => {
      el.scrollTop = 0;
    });
    await page.waitForTimeout(200);
    await scrollToBottom(page);
    await expect.poll(() => loadedCount(page), { timeout: 5_000 }).toBe(first + PAGE_SIZE);
  });
});
