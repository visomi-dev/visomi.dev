import { expect, it, vi } from 'vitest';

import { createBrowserConsent } from './consent';
import { trackSiteActivity } from './site-activity';

it('emits once per visible client navigation across public locales without backfilling the first opt-in', () => {
  let stored: string | null = null;
  const location = new URL('https://frontend.example.test/');
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const host = Object.assign(new EventTarget(), {
    document,
    location,
    navigator: {},
    localStorage: { getItem: () => stored },
  }) as unknown as Window;
  const consent = createBrowserConsent(host);
  const report = vi.fn();
  const stop = trackSiteActivity(host, consent, report);
  const navigate = (path: string) => {
    location.pathname = path;
    document.dispatchEvent(new Event('astro:page-load'));
  };

  stored = 'accept:1-2-3-4';
  document.dispatchEvent(new Event('astro:page-load'));
  expect(report).not.toHaveBeenCalled();
  navigate('/es/');
  navigate('/es/');
  navigate('/blog/');
  document.visibilityState = 'hidden';
  navigate('/blog/synthetic-slug/');
  navigate('/es/blog/page/2/');
  expect(report.mock.calls.map(([event]) => event)).toEqual(['site_opened', 'blog_opened']);
  document.visibilityState = 'visible';
  document.dispatchEvent(new Event('visibilitychange'));
  navigate('/es/blog/rss.xml');
  navigate('/es/blog/articulo-sintetico/');
  expect(report.mock.calls.map(([event]) => event)).toEqual([
    'site_opened',
    'blog_opened',
    'blog_opened',
    'blog_opened',
  ]);
  stop();
  consent.stop();
});
