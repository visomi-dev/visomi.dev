import type { BrowserUsageEvent } from './activity';
import type { BrowserConsent } from './consent';
import { siteVisitPage } from './visits';

export function trackSiteActivity(
  browser: Window,
  consent: BrowserConsent,
  send: (event: BrowserUsageEvent, permit: string) => void,
): () => void {
  let previousPath: string | undefined;

  const update = () => {
    const path = browser.location.pathname;
    const page = siteVisitPage(path);
    const permit = consent.permit();

    if (path === previousPath) {
      return;
    }

    if (!page || !permit) {
      previousPath = path;

      return;
    }

    if (browser.document.visibilityState === 'visible') {
      previousPath = path;
      send(page.page === 'blog' ? 'blog_opened' : 'site_opened', permit);
    }
  };

  browser.document.addEventListener('astro:page-load', update);
  browser.document.addEventListener('visibilitychange', update);
  update();

  return () => {
    browser.document.removeEventListener('astro:page-load', update);
    browser.document.removeEventListener('visibilitychange', update);
  };
}
