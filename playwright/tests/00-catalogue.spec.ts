import { test, expect } from '@playwright/test';
import { fetchNowShowing } from '../fixtures/catalogue';

/**
 * FIXTURE TEST — verifies the suite's test-data source before anything uses it.
 *
 * Every other spec resolves its expected movies from GSC's published now-showing
 * list at runtime (no hardcoded titles, because the catalogue rotates weekly).
 * If that resolution breaks — GSC changes its build layout, or the payload shape
 * moves — this test fails first and explains why the rest of the suite went odd.
 */
test('catalogue returns now-showing movies', async ({ request }) => {
  const movies = await fetchNowShowing(request);
  expect(movies.length).toBeGreaterThan(0);
  expect(movies[0]).toMatchObject({
    title: expect.any(String),
    parentCode: expect.stringMatching(/^\d+$/),
  });
});
