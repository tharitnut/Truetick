import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function signInTestUser(page: Page) {
  const loginRes = await page.request.post('/api/test-auth', {
    data: {
      userId: 'e2e-user-main',
      email: 'e2e-main@truetick.local',
      name: 'E2E Main Tester',
    },
  });
  expect(loginRes.ok()).toBe(true);
}

async function assertNoSeriousA11yViolations(page: Page, routeName: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
    .analyze();

  const seriousOrCritical = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );

  expect(
    seriousOrCritical,
    `Accessibility violations on ${routeName}: ${JSON.stringify(
      seriousOrCritical.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
      null,
      2
    )}`
  ).toEqual([]);
}

test.describe('Phase 7 E2E: Main flow, failure modes, and accessibility', () => {
  test('full mock flow: sign in -> follow AAPL -> stock provenance, news & analysis', async ({
    page,
  }) => {
    await signInTestUser(page);

    await page.goto('/watchlist');
    await expect(page.getByText(/SAMPLE DATA/i)).toBeVisible();

    const existingRow = page.locator('tbody tr', { hasText: 'AAPL' });
    if ((await existingRow.count()) === 0) {
      const searchBox = page.getByPlaceholder(/Search by ticker/i);
      await searchBox.fill('AAPL');
      const followButton = page.locator('li', { hasText: 'AAPL' }).getByRole('button', {
        name: 'Follow',
      });
      await expect(followButton).toBeVisible();
      await followButton.click();
    }

    const aaplRow = page.locator('tbody tr', { hasText: 'AAPL' });
    await expect(aaplRow).toBeVisible();
    await aaplRow.getByRole('link', { name: /AAPL/i }).click();

    await expect(page).toHaveURL(/\/stocks\/US\/AAPL/);
    await expect(page.getByText(/SAMPLE DATA/i)).toBeVisible();
    await expect(page.getByText(/USD/).first()).toBeVisible();
    await expect(page.getByText(/mock-provider/i).first()).toBeVisible();

    // News tab: tier badges + rel="noopener noreferrer"
    await page.getByRole('tab', { name: /News/i }).click();
    await expect(page.getByText(/Tier A|Tier B/i).first()).toBeVisible();
    const firstNewsLink = page.locator('a[rel*="noopener"][rel*="noreferrer"]').first();
    await expect(firstNewsLink).toBeVisible();

    // Analysis tab: indicator summary + non-advice disclaimer
    await page.getByRole('tab', { name: /Analysis/i }).click();
    await expect(page.getByText(/Informational only, not investment advice/i).first()).toBeVisible();
    await expect(page.getByText(/RSI|SMA|EMA/i).first()).toBeVisible();
  });

  test('failure mode: API 500 on stock detail renders error state and retry button', async ({
    page,
  }) => {
    await signInTestUser(page);

    await page.goto('/stocks/US/AAPL');
    await expect(page.getByText(/USD/).first()).toBeVisible();

    let shouldFail = true;
    await page.route('**/api/stocks/US/AAPL*range=1Y*', async (route) => {
      if (shouldFail) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Upstream provider timeout' }),
        });
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: '1Y' }).click();
    const retryButton = page.getByRole('button', { name: /Retry/i });
    await expect(retryButton).toBeVisible({ timeout: 10_000 });

    shouldFail = false;
    await retryButton.click();
    await expect(retryButton).toHaveCount(0);
    await expect(page.getByText(/USD/).first()).toBeVisible();
  });

  test('accessibility: no serious or critical axe violations on core routes', async ({
    page,
  }) => {
    await signInTestUser(page);

    await page.goto('/sources');
    await expect(page.getByRole('heading', { name: /Data sources and limitations/i })).toBeVisible();
    await assertNoSeriousA11yViolations(page, '/sources');

    await page.goto('/dashboard');
    await expect(page.getByText(/SAMPLE DATA/i)).toBeVisible();
    await assertNoSeriousA11yViolations(page, '/dashboard');

    await page.goto('/watchlist');
    await expect(page.getByRole('heading', { name: /My Watchlist/i })).toBeVisible();
    await assertNoSeriousA11yViolations(page, '/watchlist');

    await page.goto('/stocks/US/AAPL');
    await expect(page.getByText(/USD/).first()).toBeVisible();
    await assertNoSeriousA11yViolations(page, '/stocks/US/AAPL');
  });
});
