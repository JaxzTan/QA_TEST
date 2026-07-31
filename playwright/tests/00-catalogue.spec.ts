import { test, expect } from '@playwright/test';
import { fetchNowShowing } from '../fixtures/catalogue';

test('catalogue returns now-showing movies', async ({ request }) => {
  const movies = await fetchNowShowing(request);
  expect(movies.length).toBeGreaterThan(0);
  expect(movies[0]).toMatchObject({
    title: expect.any(String),
    parentCode: expect.stringMatching(/^\d+$/),
  });
});
