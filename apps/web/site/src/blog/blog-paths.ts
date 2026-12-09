import { getPagePath, type Locale } from '../i18n/translations';

export const BLOG_PAGE_SIZE = 10;

export function blogPageNumber(segment: string | undefined): number {
  if (segment === undefined) {
    return 1;
  }

  const page = Number(segment);

  return /^[1-9][0-9]*$/.test(segment) && page > 1 && Number.isSafeInteger(blogPageOffset(page)) ? page : 0;
}

export function blogPageOffset(page: number): number {
  return (page - 1) * BLOG_PAGE_SIZE;
}

export function blogPagePath(locale: Locale, page: number): string {
  const index = getPagePath(locale, 'blog');

  return page === 1 ? index : `${index}page/${page}/`;
}

export function blogPostPath(locale: Locale, slug: string): string {
  return `${getPagePath(locale, 'blog')}${slug}/`;
}

export function blogFeedPath(locale: Locale): string {
  return `${getPagePath(locale, 'blog')}rss.xml`;
}

export function blogDate(locale: Locale, value: Date): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(value);
}
