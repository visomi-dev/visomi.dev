import type { ImageMetadata } from 'astro';

import type { Locale } from '../i18n/translations';

import { projectScreenshotAssets } from './project-screenshot-assets';
import type { Project, ProjectScreenshot } from './site-content.type';

const createScreenshots = (assets: ImageMetadata[], alts: string[]): ProjectScreenshot[] =>
  assets.map((src, index) => ({ src, alt: alts[index] ?? '' }));

export const projects: Record<Locale, Project[]> = {
  en: [
    {
      slug: 'nive',
      title: 'Nive: A Plan for Every Payday',
      website: { url: 'https://www.gonive.com/en/', label: 'gonive.com' },
      role: 'Software Architect & Full Stack Engineer',
      year: '2026',
      category: 'FINTECH',
      icon: 'pi-chart-pie',
      summary:
        'Stop worrying about making it to payday. Nive splits your money between spending, debt, and savings, shows how much you have left, and helps you decide which card to pay first.',
      technologies: ['Angular', 'Astro', 'Express', 'PostgreSQL', 'Socket.IO', 'MCP'],
      highlights: [
        { label: 'Focus', value: 'Budget by paycheck, week, or month' },
        { label: 'Privacy', value: 'Encrypted data only you can open' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.nive, [
        'Nive home page with an example paycheck split',
        'Nive budget, debt, and savings plans',
        'Nive shared household expenses',
        'Nive getting started guide',
      ]),
    },
    {
      slug: 'visomi-stack',
      title: 'Visomi Stack: A Foundation for Web Products',
      website: { url: 'https://stack.visomi.dev/en/', label: 'stack.visomi.dev' },
      role: 'Software Architect & Full Stack Engineer',
      year: '2026',
      category: 'PLATFORM',
      icon: 'pi-box',
      summary:
        'A reusable base for starting web products with the common parts in place: public site, app, API, accounts, background jobs, and observability in one TypeScript workspace.',
      technologies: ['Angular', 'Astro', 'Express', 'PostgreSQL', 'Nx', 'BullMQ'],
      highlights: [
        { label: 'Scope', value: 'Website, app, API, and jobs in one repo' },
        { label: 'In use', value: 'Nive is built on it' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets['visomi-stack'], [
        'Visomi Stack home page',
        'Visomi Stack architecture overview',
        'Visomi Stack component catalog',
        'Visomi Stack sign-in options',
      ]),
    },
    {
      slug: 'pixora',
      title: 'Pixora: A Framework for Web Games',
      website: { url: 'https://pixora.visomi.dev/en/', label: 'pixora.visomi.dev' },
      role: 'Software Architect & Full Stack Engineer',
      year: '2026',
      category: 'PLATFORM',
      icon: 'pi-play-circle',
      summary:
        'An open source TypeScript framework for building web games with PixiJS. Change a signal and the objects that use it update on screen, with scenes, input, interface, and assets already covered.',
      technologies: ['TypeScript', 'PixiJS', 'Signals', 'Astro', 'Nx'],
      highlights: [
        { label: 'Status', value: 'Version 1.0 in alpha' },
        { label: 'Example', value: 'Lantern Harbor, playable in the browser' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.pixora, [
        'Pixora home page',
        'Pixora signals demo with live controls',
        'Lantern Harbor, a game built with Pixora',
        'Pixora first game guide',
      ]),
    },
    {
      slug: 'guira',
      title: 'LATAM Cross-Border Payments Platform',
      role: 'Software Architect & Full Stack Engineer',
      year: '2025',
      category: 'FINTECH',
      icon: 'pi-send',
      summary:
        'MVP for a fintech platform that lets individuals and businesses in Latin America pay international providers in USD using local-to-USDC conversion and Bridge payouts.',
      technologies: ['React Router v7', 'Supabase', 'Prisma', 'Docker', 'Edge Functions'],
      highlights: [
        { label: 'Focus', value: 'KYC / KYB onboarding' },
        { label: 'Scope', value: 'MVP architecture + admin review' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.guira, [
        'Guira welcome screen',
        'Guira sign up flow',
        'Guira KYC document step',
        'Guira admin KYC review list',
      ]),
    },
    {
      slug: 'linne',
      title: 'Linne Social Sports Picks Platform',
      role: 'Software Architect & Full Stack Engineer',
      year: '2025',
      category: 'PLATFORM',
      icon: 'pi-video',
      summary:
        'Refactor of an auto-generated social betting product into a production-ready platform with controlled data flows, worker-based processing, and a shared web/mobile experience.',
      technologies: ['React', 'Node.js', 'PostgreSQL', 'Zustand', 'Capacitor', 'BullMQ'],
      highlights: [
        { label: 'Upgrade', value: 'AI screenshot processing' },
        { label: 'Reach', value: 'Web + mobile stories flow' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.linne, [
        'Linne home screen',
        'Linne ticket feed',
        'Linne story creation with video',
        'Linne profile history view',
      ]),
    },
    {
      slug: 'mesada',
      title: 'Money Transfers Between the U.S. and Mexico',
      role: 'Full Stack Software Engineer',
      year: '2022',
      category: 'FINTECH',
      icon: 'pi-wallet',
      summary:
        'Migration, maintenance, and deployment work for a remittance platform that improved performance and stability across web and hybrid app surfaces while keeping KYC and transfer flows operational.',
      technologies: ['React', 'React Native', 'Django REST', 'Celery', 'Postgres', 'EC2'],
      highlights: [
        { label: 'Delivery', value: 'App Store + Play Store' },
        { label: 'Outcome', value: 'Legacy upgrade and stabilization' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.mesada, [
        'Mesada marketing website',
        'Mesada send money flow',
        'Mesada transaction history',
        'Mesada transaction summary',
      ]),
    },
    {
      slug: 'data-go',
      title: 'Omnichannel Call Center SaaS',
      role: 'Software Architect & Full Stack Engineer',
      year: '2024',
      category: 'PLATFORM',
      icon: 'pi-desktop',
      summary:
        'MVP for a call center platform oriented to agents and supervisors, including architecture definition, stack selection, UI design, implementation kickoff, and technical handoff.',
      technologies: ['Angular', 'Express', 'Prisma', 'MySQL', 'AWS Cognito', 'Figma'],
      highlights: [
        { label: 'Focus', value: 'Agent + supervisor operations' },
        { label: 'Handoff', value: 'Docs and team training' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets['data-go'], [
        'Data Go dashboard view',
        'Data Go operational dashboard',
        'Data Go phone workspace',
        'Data Go login screen',
      ]),
    },
    {
      slug: 'circular-e',
      title: 'Circular-E Recycling Pickup Platform',
      role: 'Product Engineer & Technical Partner',
      year: '2023',
      category: 'PLATFORM',
      icon: 'pi-refresh',
      summary:
        'Built with a close collaborator, Circular-E combined a public recycling experience with account, scheduling, and cashback flows so users could request home pickup of recyclable materials and track their impact.',
      technologies: ['Angular SSR', 'NestJS', 'Prisma', 'Tailwind CSS', 'AWS', 'Redis'],
      highlights: [
        { label: 'Flow', value: 'Pickup scheduling + cashback' },
        { label: 'Surface', value: 'Public site + user dashboard' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets['circular-e'], [
        'Circular-E pickup scheduling flow on mobile',
        'Circular-E recyclable material selection screen',
      ]),
    },
    {
      slug: 'people-search',
      title: 'Person Lookup System',
      role: 'Software Architect & Full Stack Engineer',
      year: '2024',
      category: 'INTERNAL',
      icon: 'pi-lock',
      summary:
        'Internal people search platform backed by SQL Server, a React SPA, and a C# .NET API, delivered with automated Azure deployment and kept intentionally high level because the client work is under NDA.',
      technologies: ['React', 'ShadCN UI', 'C# .NET Core', 'SQL Server', 'Azure Web App', 'Azure Pipelines'],
      highlights: [
        { label: 'Visibility', value: 'Internal-only product' },
        { label: 'Release', value: 'CI / CD on Azure' },
      ],
      screenshots: [],
      privatePreview: true,
    },
  ],
  es: [
    {
      slug: 'nive',
      title: 'Nive: un plan para cada quincena',
      website: { url: 'https://www.gonive.com/es/', label: 'gonive.com' },
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2026',
      category: 'FINTECH',
      icon: 'pi-chart-pie',
      summary:
        'Para dejar de preocuparte por llegar a la quincena. Nive reparte tu dinero entre gastos, deudas y ahorro, te muestra cuánto te queda y te ayuda a decidir qué tarjeta pagar primero.',
      technologies: ['Angular', 'Astro', 'Express', 'PostgreSQL', 'Socket.IO', 'MCP'],
      highlights: [
        { label: 'Enfoque', value: 'Presupuesto por quincena, semana o mes' },
        { label: 'Privacidad', value: 'Datos cifrados que solo tú puedes abrir' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.nive, [
        'Portada de Nive con una quincena de ejemplo',
        'Presupuesto, deudas y ahorro en Nive',
        'Gastos compartidos del hogar en Nive',
        'Guía para empezar a usar Nive',
      ]),
    },
    {
      slug: 'visomi-stack',
      title: 'Visomi Stack: base para productos web',
      website: { url: 'https://stack.visomi.dev/es/', label: 'stack.visomi.dev' },
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2026',
      category: 'PLATFORM',
      icon: 'pi-box',
      summary:
        'Una base reutilizable para empezar productos web con lo común ya resuelto: sitio público, aplicación, API, cuentas, tareas en segundo plano y observabilidad en un solo espacio de trabajo con TypeScript.',
      technologies: ['Angular', 'Astro', 'Express', 'PostgreSQL', 'Nx', 'BullMQ'],
      highlights: [
        { label: 'Alcance', value: 'Sitio, app, API y tareas en un solo repo' },
        { label: 'En uso', value: 'Nive está construido sobre esta base' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets['visomi-stack'], [
        'Portada de Visomi Stack',
        'Arquitectura de Visomi Stack',
        'Catálogo de componentes de Visomi Stack',
        'Opciones de acceso de Visomi Stack',
      ]),
    },
    {
      slug: 'pixora',
      title: 'Pixora: framework para juegos web',
      website: { url: 'https://pixora.visomi.dev/es/', label: 'pixora.visomi.dev' },
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2026',
      category: 'PLATFORM',
      icon: 'pi-play-circle',
      summary:
        'Un framework de código abierto en TypeScript para crear juegos web con PixiJS. Cambias una señal y los objetos que la usan se actualizan en pantalla, con escenas, controles, interfaz y recursos ya resueltos.',
      technologies: ['TypeScript', 'PixiJS', 'Signals', 'Astro', 'Nx'],
      highlights: [
        { label: 'Estado', value: 'Versión 1.0 en alfa' },
        { label: 'Ejemplo', value: 'Lantern Harbor, jugable en el navegador' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.pixora, [
        'Portada de Pixora',
        'Demostración de señales de Pixora con controles',
        'Lantern Harbor, un juego hecho con Pixora',
        'Guía del primer juego con Pixora',
      ]),
    },
    {
      slug: 'guira',
      title: 'Plataforma Fintech de Pagos Internacionales para LATAM',
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2025',
      category: 'FINTECH',
      icon: 'pi-send',
      summary:
        'MVP de una plataforma fintech para que personas y empresas en Latinoamérica paguen a proveedores internacionales en USD mediante conversión local a USDC y desembolsos con Bridge.',
      technologies: ['React Router v7', 'Supabase', 'Prisma', 'Docker', 'Edge Functions'],
      highlights: [
        { label: 'Enfoque', value: 'Onboarding KYC / KYB' },
        { label: 'Alcance', value: 'Arquitectura MVP + panel de revisión' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.guira, [
        'Pantalla de bienvenida de Guira',
        'Flujo de registro de Guira',
        'Paso de documentos KYC de Guira',
        'Lista de revisión KYC de Guira',
      ]),
    },
    {
      slug: 'linne',
      title: 'Linne Plataforma Social de Picks Deportivos',
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2025',
      category: 'PLATFORM',
      icon: 'pi-video',
      summary:
        'Refactor de un producto social generado automáticamente hacia una plataforma lista para producción, con flujos de datos controlados, procesamiento asíncrono y una experiencia compartida entre web y mobile.',
      technologies: ['React', 'Node.js', 'PostgreSQL', 'Zustand', 'Capacitor', 'BullMQ'],
      highlights: [
        { label: 'Mejora', value: 'Procesamiento de capturas con IA' },
        { label: 'Alcance', value: 'Historias en web + mobile' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.linne, [
        'Pantalla principal de Linne',
        'Feed de tickets de Linne',
        'Creación de historias con video en Linne',
        'Historial de perfil en Linne',
      ]),
    },
    {
      slug: 'mesada',
      title: 'App de Remesas entre Estados Unidos y México',
      role: 'Full Stack Software Engineer',
      year: '2022',
      category: 'FINTECH',
      icon: 'pi-wallet',
      summary:
        'Migración, mantenimiento y despliegue de una plataforma de remesas que mejoró rendimiento y estabilidad en web y app híbrida, conservando operativos los flujos de KYC y transferencias.',
      technologies: ['React', 'React Native', 'Django REST', 'Celery', 'Postgres', 'EC2'],
      highlights: [
        { label: 'Entrega', value: 'App Store + Play Store' },
        { label: 'Resultado', value: 'Upgrade y estabilización' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets.mesada, [
        'Sitio público de Mesada',
        'Flujo de envío de dinero en Mesada',
        'Historial de transacciones de Mesada',
        'Resumen de transacción de Mesada',
      ]),
    },
    {
      slug: 'data-go',
      title: 'SaaS Omnicanal para Call Center',
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2024',
      category: 'PLATFORM',
      icon: 'pi-desktop',
      summary:
        'MVP de una plataforma para call center orientada a agentes y supervisores, incluyendo definición de arquitectura, selección de stack, diseño de interfaz, implementación inicial y transferencia técnica.',
      technologies: ['Angular', 'Express', 'Prisma', 'MySQL', 'AWS Cognito', 'Figma'],
      highlights: [
        { label: 'Enfoque', value: 'Operación de agentes y supervisores' },
        { label: 'Handoff', value: 'Documentación y capacitación' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets['data-go'], [
        'Dashboard de Data Go',
        'Dashboard operativo de Data Go',
        'Workspace telefónico de Data Go',
        'Pantalla de acceso de Data Go',
      ]),
    },
    {
      slug: 'circular-e',
      title: 'Circular-E Plataforma de Recolección de Reciclaje',
      role: 'Product Engineer y socio técnico',
      year: '2023',
      category: 'PLATFORM',
      icon: 'pi-refresh',
      summary:
        'Construido junto con un colaborador cercano, Circular-E combinaba una experiencia pública de reciclaje con flujos de cuenta, agenda y cashback para solicitar la recolección de materiales reciclables a domicilio y dar seguimiento al impacto del usuario.',
      technologies: ['Angular SSR', 'NestJS', 'Prisma', 'Tailwind CSS', 'AWS', 'Redis'],
      highlights: [
        { label: 'Flujo', value: 'Agenda de recolección + cashback' },
        { label: 'Superficie', value: 'Sitio público + dashboard de usuario' },
      ],
      screenshots: createScreenshots(projectScreenshotAssets['circular-e'], [
        'Flujo mobile de agenda de recolección en Circular-E',
        'Pantalla de selección de materiales reciclables en Circular-E',
      ]),
    },
    {
      slug: 'people-search',
      title: 'Sistema de Búsqueda de Personas',
      role: 'Arquitecto de software e ingeniero full-stack',
      year: '2024',
      category: 'INTERNAL',
      icon: 'pi-lock',
      summary:
        'Plataforma interna de búsqueda de personas respaldada por SQL Server, un SPA en React y una API en C# .NET, entregada con despliegue automatizado en Azure y mostrada solo a alto nivel por NDA.',
      technologies: ['React', 'ShadCN UI', 'C# .NET Core', 'SQL Server', 'Azure Web App', 'Azure Pipelines'],
      highlights: [
        { label: 'Visibilidad', value: 'Producto interno' },
        { label: 'Release', value: 'CI / CD en Azure' },
      ],
      screenshots: [],
      privatePreview: true,
    },
  ],
};
