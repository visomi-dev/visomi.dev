import type { Locale } from '../i18n/translations';

import { enContent } from './content-en';
import { esContent } from './content-es';
import { projects } from './project-content';
import type { SiteContent } from './site-content.type';

const featuredProjectSlugs = ['nive', 'visomi-stack', 'pixora', 'guira', 'linne', 'data-go'];

const getFeaturedProjects = (locale: Locale) =>
  featuredProjectSlugs.map((slug) => {
    const project = projects[locale].find((project) => project.slug === slug);

    if (!project) {
      throw new Error(`Missing featured project "${slug}" for locale "${locale}"`);
    }

    return project;
  });

const content: Record<Locale, SiteContent> = { en: enContent, es: esContent };

content.en.projectsList = projects.en;
content.en.featuredProjects = getFeaturedProjects('en');
content.es.projectsList = projects.es;
content.es.featuredProjects = getFeaturedProjects('es');

export const getSiteContent = (locale: Locale) => content[locale];
