import { expect, test } from '@playwright/test';

test.describe('Auth & Watchlist flow', () => {
  test('redirects unauthenticated users, allows test sign-in, follow AAPL, and unfollow', async ({
    page,
  }) => {
    // 1. Protected route redirects to /login when signed out
    await page.goto('/watchlist');
    await expect(page).toHaveURL(/\/login/);

    // 2. Sign in via test-only auth endpoint (active only when ENABLE_TEST_AUTH=true)
    const loginRes = await page.request.post('/api/test-auth', {
      data: {
        userId: 'e2e-user-1',
        email: 'e2e@truetick.local',
        name: 'E2E Tester',
      },
    });
    expect(loginRes.ok()).toBe(true);

    // 3. Navigate to /watchlist and verify SAMPLE DATA banner + empty or table state
    await page.goto('/watchlist');
    await expect(page).toHaveURL(/\/watchlist/);
    await expect(page.getByText(/SAMPLE DATA/i)).toBeVisible();

    // Clean up AAPL if left over from a prior local run
    const existingRow = page.locator('tbody tr', { hasText: 'AAPL' });
    if ((await existingRow.count()) > 0) {
      await existingRow.getByRole('button', { name: 'Unfollow' }).click();
      await expect(existingRow).toHaveCount(0);
    }

    // 4. Search "AAPL" and follow
    const searchBox = page.getByPlaceholder(/Search by ticker/i);
    await searchBox.fill('AAPL');
    const followButton = page.locator('li', { hasText: 'AAPL' }).getByRole('button', {
      name: 'Follow',
    });
    await expect(followButton).toBeVisible();
    await followButton.click();

    // 5. Appears in watchlist with USD price and provenance
    const aaplRow = page.locator('tbody tr', { hasText: 'AAPL' });
    await expect(aaplRow).toBeVisible();
    await expect(aaplRow).toContainText('USD');

    // 6. Unfollow removes AAPL from watchlist
    await aaplRow.getByRole('button', { name: 'Unfollow' }).click();
    await expect(aaplRow).toHaveCount(0);

    // 7. Sign out blocks access to /watchlist again
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/watchlist');
    await expect(page).toHaveURL(/\/login/);
  });
});
