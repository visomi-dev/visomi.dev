import { describe, expect, it, vi } from 'vitest';

import { getSiteContent } from './site-content';

vi.mock('./project-screenshot-assets', () => ({
  projectScreenshotAssets: {
    nive: [
      { src: '/nive/home.png' },
      { src: '/nive/plan.png' },
      { src: '/nive/household.png' },
      { src: '/nive/getting-started.png' },
    ],
    'visomi-stack': [
      { src: '/visomi-stack/home.png' },
      { src: '/visomi-stack/architecture.png' },
      { src: '/visomi-stack/components.png' },
      { src: '/visomi-stack/sign-in.png' },
    ],
    pixora: [
      { src: '/pixora/home.png' },
      { src: '/pixora/signals.png' },
      { src: '/pixora/lantern-harbor.png' },
      { src: '/pixora/first-game.png' },
    ],
    'circular-e': [{ src: '/circular-e-1.png' }, { src: '/circular-e-2.png' }],
    guira: [{ src: '/guira-1.png' }, { src: '/guira-2.png' }, { src: '/guira-3.png' }, { src: '/guira-4.png' }],
    linne: [{ src: '/linne-1.png' }, { src: '/linne-2.png' }, { src: '/linne-3.png' }, { src: '/linne-4.png' }],
    mesada: [{ src: '/mesada-1.png' }, { src: '/mesada-2.png' }, { src: '/mesada-3.png' }, { src: '/mesada-4.png' }],
    'data-go': [
      { src: '/data-go-1.png' },
      { src: '/data-go-2.png' },
      { src: '/data-go-3.png' },
      { src: '/data-go-4.png' },
    ],
  },
}));

describe('site content', () => {
  it('returns populated english content', () => {
    const content = getSiteContent('en');

    expect(content.home.heroTitleLine1).toBe('Architecting software');
    expect(content.projectsList.length).toBeGreaterThan(0);
    expect(content.featuredProjects).toHaveLength(6);
    expect(content.projectsList[0]?.screenshots[0]?.alt).toBeTruthy();
  });

  it('returns populated spanish content', () => {
    const content = getSiteContent('es');

    expect(content.home.heroTitleLine1).toBe('Software pensado para');
    expect(content.resume.languagesLabel).toBe('Idiomas');
    expect(content.projectsList.length).toBeGreaterThan(0);
    expect(content.featuredProjects).toHaveLength(6);
  });

  it('keeps featured projects aligned with the projects list', () => {
    const english = getSiteContent('en');
    const spanish = getSiteContent('es');
    const featuredSlugs = ['nive', 'visomi-stack', 'pixora', 'guira', 'linne', 'data-go'];

    expect(english.featuredProjects.map((project) => project.slug)).toEqual(featuredSlugs);
    expect(spanish.featuredProjects.map((project) => project.slug)).toEqual(featuredSlugs);
  });

  it('lists projects in the same order in both locales', () => {
    const englishSlugs = getSiteContent('en').projectsList.map((project) => project.slug);
    const spanishSlugs = getSiteContent('es').projectsList.map((project) => project.slug);

    expect(englishSlugs).toEqual([
      'nive',
      'visomi-stack',
      'pixora',
      'guira',
      'linne',
      'mesada',
      'data-go',
      'circular-e',
      'people-search',
    ]);
    expect(spanishSlugs).toEqual(englishSlugs);
  });

  it.each(['en', 'es'] as const)('only lists websites for Nive, Visomi Stack, and Pixora in %s', (locale) => {
    const { projectsList } = getSiteContent(locale);

    expect(Object.fromEntries(projectsList.map(({ slug, website }) => [slug, website]))).toStrictEqual({
      nive: { url: `https://www.gonive.com/${locale}/`, label: 'gonive.com' },
      'visomi-stack': { url: `https://stack.visomi.dev/${locale}/`, label: 'stack.visomi.dev' },
      pixora: { url: `https://pixora.visomi.dev/${locale}/`, label: 'pixora.visomi.dev' },
      guira: undefined,
      linne: undefined,
      mesada: undefined,
      'data-go': undefined,
      'circular-e': undefined,
      'people-search': undefined,
    });
  });

  it.each(['en', 'es'] as const)('provides alt text for every public project screenshot in %s', (locale) => {
    const publicProjects = getSiteContent(locale).projectsList.filter((project) => !project.privatePreview);

    for (const { slug, screenshots } of publicProjects) {
      expect(screenshots.length, `${slug} screenshot count`).toBeGreaterThan(0);
      expect(
        screenshots.filter(({ alt }) => alt.trim()),
        `${slug} non-empty alt text count`,
      ).toHaveLength(screenshots.length);
    }
  });
});
