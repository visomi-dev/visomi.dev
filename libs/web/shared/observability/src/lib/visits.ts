export const visitPeriods = [7, 30] as const;

export type VisitPeriod = (typeof visitPeriods)[number];
export type VisitLocale = 'en' | 'es';
export type VisitPage = { page: string; locale: VisitLocale };
export type VisitCount = VisitPage & { day: string; views: number };
export type VisitSummary =
  { state: 'disabled' | 'unavailable' } | { state: 'ready'; period: VisitPeriod; firstDay: string; days: VisitCount[] };

export const siteVisitPages = ['home', 'journey', 'projects', 'resume', 'contact', 'blog', 'stack'] as const;

export function siteVisitPage(path: string): VisitPage | undefined {
  // Aggregate blog lists and articles without sending their individual slugs.
  const blog = /^\/(es\/)?blog\/(?:[a-z0-9]+(?:-[a-z0-9]+)*\/|page\/(?:[2-9]|[1-9]\d+)\/)?$/.exec(path);

  if (blog) {
    return { locale: blog[1] ? 'es' : 'en', page: 'blog' };
  }

  const match = /^\/(es\/)?(?:(journey|projects|resume|contact|stack)\/)?$/.exec(path);

  return match ? { locale: match[1] ? 'es' : 'en', page: match[2] ?? 'home' } : undefined;
}
