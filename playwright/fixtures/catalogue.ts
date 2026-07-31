import type { APIRequestContext } from '@playwright/test';

export type Movie = {
  title: string;
  slug: string;
  parentCode: string;
  language: string;
  duration: string;
  genre: string;
  posterUrl: string;
};

const SITE = 'https://www.gsc.com.my';

/** BUILD_ID rotates on every GSC deploy — always resolve it fresh. */
async function resolveBuildId(request: APIRequestContext): Promise<string> {
  const html = await (await request.get(`${SITE}/`)).text();
  const m = html.match(/\/_nuxt\/static\/(\d+)\//);
  if (!m) throw new Error('Could not resolve Nuxt BUILD_ID — site structure changed.');
  return m[1];
}

export async function fetchNowShowing(request: APIRequestContext): Promise<Movie[]> {
  const buildId = await resolveBuildId(request);
  const js = await (await request.get(`${SITE}/_nuxt/static/${buildId}/state.js`)).text();

  // state.js is a JS assignment, NOT JSON — it must be evaluated.
  const win: Record<string, any> = {};
  new Function('window', js)(win);

  const items = win.__NUXT__?.state?.movieList?.movieLists?.nowShowing?.items;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('now-showing list is empty — refusing to run against no data.');
  }

  return items.map((m: any) => ({
    title: String(m.title ?? '').trim(),
    slug: m.slug,
    parentCode: String(m.parent_code),
    language: m.language,
    duration: String(m.duration),
    genre: m.genre,
    posterUrl: m.poster_url,
  }));
}
