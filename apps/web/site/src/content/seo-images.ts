import type { Locale, PageId } from '../i18n/translations';

type SeoImage = {
  alt: string;
  image: string;
};

const IMAGE_VERSION = '2026-04-10';

const appendVersion = (path: string) => `${path}?v=${IMAGE_VERSION.replace(/\//g, '.')}`;

const seoImagesByPage: Record<Exclude<PageId, 'privacy'>, Record<Locale, SeoImage>> = {
  blog: {
    en: {
      alt: 'Engineering blog preview for visomi.dev',
      image: appendVersion('/images/seo/en/blog.png'),
    },
    es: {
      alt: 'Vista previa del blog de ingeniería de visomi.dev',
      image: appendVersion('/images/seo/es/blog.png'),
    },
  },
  contact: {
    en: {
      alt: 'Contact page preview for visomi.dev',
      image: appendVersion('/images/seo/en/contact.png'),
    },
    es: {
      alt: 'Vista previa de la página de contacto de visomi.dev',
      image: appendVersion('/images/seo/es/contact.png'),
    },
  },
  home: {
    en: {
      alt: 'visomi.dev home page preview',
      image: appendVersion('/images/seo/en/home.png'),
    },
    es: {
      alt: 'Vista previa del inicio de visomi.dev',
      image: appendVersion('/images/seo/es/home.png'),
    },
  },
  journey: {
    en: {
      alt: 'Career journey page preview for visomi.dev',
      image: appendVersion('/images/seo/en/journey.png'),
    },
    es: {
      alt: 'Vista previa de la página de trayectoria de visomi.dev',
      image: appendVersion('/images/seo/es/journey.png'),
    },
  },
  projects: {
    en: {
      alt: 'Projects case studies preview for visomi.dev',
      image: appendVersion('/images/seo/en/projects.png'),
    },
    es: {
      alt: 'Vista previa de casos de estudio de visomi.dev',
      image: appendVersion('/images/seo/es/projects.png'),
    },
  },
  resume: {
    en: {
      alt: 'Resume page preview for visomi.dev',
      image: appendVersion('/images/seo/en/resume.png'),
    },
    es: {
      alt: 'Vista previa del currículum de visomi.dev',
      image: appendVersion('/images/seo/es/resume.png'),
    },
  },
  stack: {
    en: {
      alt: 'Visomi Stack architecture preview',
      image: appendVersion('/images/seo/en/stack.png'),
    },
    es: {
      alt: 'Vista previa de la arquitectura de Visomi Stack',
      image: appendVersion('/images/seo/es/stack.png'),
    },
  },
};

const getSeoImage = (page: PageId, locale: Locale) => seoImagesByPage[page === 'privacy' ? 'home' : page][locale];

export { getSeoImage };
