import { year, currentFocusSnippet, architectureSnippet, foundationsSnippet } from './content-snippets';
import type { SiteContent } from './site-content.type';

export const esContent: SiteContent = {
  home: {
    metaTitle: 'Ingeniero full-stack senior y líder técnico',
    metaDescription:
      'Ingeniero full-stack senior y líder técnico enfocado en plataformas escalables, arquitectura reutilizable y flujos de trabajo potenciados por IA.',
    heroBadge: 'Disponible para roles senior de ingeniería y liderazgo',
    heroTitleLine1: 'Software pensado para',
    heroTitleLine2: 'salir a producción y escalar.',
    heroSubtitle:
      'Soy Michael Villalba, ingeniero full-stack senior y líder técnico enfocado en plataformas web escalables, arquitectura reutilizable, experiencia de desarrollo y flujos de trabajo potenciados por IA.',
    heroPrimaryCta: 'Ver proyectos',
    heroSecondaryCta: 'Currículum',
    journeyTitle: 'Trayectoria',
    worksTitle: 'Proyectos seleccionados',
    worksSubtitle: 'Fintech, plataformas internas y arquitectura de producto con restricciones reales de entrega.',
    worksLinkLabel: 'Ver GitHub',
    featuresTitle: 'Lo que aporto',
    featuresSubtitle:
      'Arquitectura, ejecución y acompañamiento técnico construidos a lo largo de más de una década entregando software.',
    journeyItems: [
      {
        year: '2022',
        role: 'Líder técnico / Ingeniero full-stack senior',
        company: 'AB InBev',
        description:
          'Liderando la arquitectura frontend y backend de plataformas internas, con bases reutilizables, monorepos Nx, microfrontends, continuidad operativa entre ERP y operación e iniciativas de GenAI.',
      },
      {
        year: '2021',
        role: 'Director de Tecnología',
        company: 'Solidus Capital',
        description:
          'Dirección técnica para productos fintech y de remesas, equilibrando arquitectura, ejecución y liderazgo de equipo en entornos con múltiples integraciones.',
      },
      {
        year: '2020',
        role: 'Líder de capítulo',
        company: 'Kavak',
        description:
          'Ayudé a destrabar la autenticación en Angular con AWS Cognito y contribuí a la adopción de un monorepo con Nx en un entorno de alto crecimiento.',
      },
      {
        year: '2018',
        role: 'Líder técnico',
        company: 'Avanttia / CONTPAQi',
        description:
          'Conecté objetivos de negocio con arquitectura y ejecución, mejorando la velocidad de entrega mediante mejores patrones, estructura y bases reutilizables.',
      },
    ],
    features: [
      {
        title: 'Arquitectura de plataforma',
        subtitle: 'Monorepos, microfrontends y bases compartidas',
        badge: 'Sistemas escalables',
        lines: ['Monorepos con Nx', 'Patrones de microfrontend', 'Validación y contratos de API'],
        tone: 'emerald',
      },
      {
        title: 'Velocidad de entrega',
        subtitle: 'MVPs sin sacrificar mantenibilidad',
        badge: 'Enfoque en ejecución',
        lines: [
          'De arquitectura a MVP en meses',
          'Plantillas y utilidades reutilizables',
          'Sistemas que siguen funcionando con el tiempo',
        ],
        tone: 'blue',
      },
      {
        title: 'Liderazgo técnico',
        subtitle: 'Puente entre producto, negocio e ingeniería',
        badge: 'Liderazgo cercano',
        lines: [
          'Contratación y mentoría',
          'Revisiones de código y estándares',
          'Decisiones más claras para los equipos',
        ],
        tone: 'neutral',
      },
      {
        title: 'Flujos de trabajo con IA',
        subtitle: 'Uso pragmático de agentes y herramientas con LLMs',
        badge: 'Enfoque actual',
        lines: [
          'Productividad de desarrolladores',
          'Experimentos con agentes',
          'Capacidades de producto asistidas por IA',
        ],
        tone: 'blue',
      },
    ],
  },
  projects: {
    metaTitle: 'Proyectos',
    pageLabel: `// 2017 - ${year} // PROYECTOS`,
    titleLine1: 'Sistemas y',
    titleLine2: 'proyectos seleccionados.',
    metaDescription:
      'Explora proyectos de Michael Villalba en fintech, plataformas web y herramientas internas, con decisiones técnicas y vistas previas de trabajos públicos.',
    description:
      'Una selección curada de plataformas, herramientas internas y productos fintech. Cada proyecto mantiene una presentación concisa, pero muestra vistas previas cuando el trabajo puede compartirse públicamente.',
    filters: [
      { label: 'TODOS', value: 'ALL' },
      { label: 'FINTECH', value: 'FINTECH' },
      { label: 'PLATAFORMA', value: 'PLATFORM' },
      { label: 'INTERNO', value: 'INTERNAL' },
    ],
    statusLabel: 'Resumen del proyecto',
    screenshotLabel: 'Vista previa',
    privatePreviewLabel: 'Vista previa privada',
    privatePreviewDescription:
      'Este trabajo está cubierto por NDA, por eso la capa visual se mantiene oculta aunque la arquitectura y la pila tecnológica sigan siendo visibles.',
  },
  resume: {
    metaTitle: 'Currículum',
    metaDescription:
      'Currículum de Michael Villalba, ingeniero full-stack senior y líder técnico con experiencia en fintech, SaaS, sistemas empresariales y flujos con IA.',
    pageLabel: '',
    name: 'Michael Villalba Sotelo',
    headline: 'Ingeniero Full-Stack Senior | Líder técnico | Arquitecto de software con IA aplicada',
    summary:
      'Ingeniero full-stack y líder técnico con más de 11 años de experiencia construyendo plataformas web, sistemas internos, motores de automatización y arquitecturas orientadas a la experiencia de desarrollo en fintech, e-commerce, SaaS, entornos empresariales e iniciativas de IA.',
    location: 'Ciudad de México, México',
    email: 'visomi.dev@gmail.com',
    phone: '+52 220 377 2419',
    website: 'visomi.dev',
    github: 'github.com/visomi-dev',
    linkedin: 'linkedin.com/in/visomi',
    experienceLabel: 'Experiencia',
    stackLabel: 'Capacidades técnicas',
    mentoringLabel: 'Mentoría',
    freelanceLabel: 'Freelance seleccionado',
    educationLabel: 'Educación',
    languagesLabel: 'Idiomas',
    experience: [
      {
        company: 'AB InBev (Grupo Modelo)',
        role: 'Líder técnico / Ingeniero full-stack senior',
        date: 'Ago 2022 - Presente',
        location: 'México',
        items: [
          'Lideré la arquitectura frontend y backend de plataformas internas, priorizando bases reutilizables, sistemas de diseño, monorepos Nx, microfrontends y límites claros entre dominios.',
          'Diseñé la arquitectura y el modelo de entrega de una plataforma de continuidad operativa entre sistemas ERP y la operación, diseñada para mantener el trabajo activo cuando se perdía la conexión con el ERP, con plantillas compartidas, validación, middleware, servicios de dominio y contratos preparados para OpenAPI.',
          'Impulsé la evolución desde aplicaciones fragmentadas hacia un monorepo con Nx y patrones de microfrontend para mejorar escalabilidad, despliegues y reutilización.',
          'Diseñé y construí una plataforma de GenAI para flujos impulsados por agentes, combinando superficies React, servicios de dominio en Python, CrewAI, SDKs nativos de modelos y servicios reutilizables.',
          'Entregué un motor de web scraping configurable como iniciativa de automatización transitoria y acotada con NestJS, Puppeteer, BullMQ, Redis y SQLite; llegó a MVP en 3 meses y a producción en 6 meses.',
          'Creé bases reutilizables de frontend y backend para estandarizar la entrega entre equipos y mantener la automatización mediante actualizaciones ligeras basadas en configuración.',
        ],
      },
      {
        company: 'Solidus Capital',
        role: 'Director de Tecnología',
        date: 'Jul 2021 - Jul 2022',
        location: 'México',
        items: [
          'Lideré ingeniería para productos fintech y vinculados con cripto, incluyendo plataformas de seguimiento patrimonial y productos de remesas con múltiples integraciones.',
          'Definí la dirección técnica de una plataforma orientada al cliente con flujos KYC / KYB, estructuras de holdings e integraciones con servicios externos.',
          'Coordiné desarrolladores y socios externos mientras participaba directamente en arquitectura, contratación, revisiones de código y resolución técnica.',
          'Regresé como freelancer para reactivar el producto Mesada, actualizando el frontend de React 15 a React 17, corrigiendo problemas de backend y preparando la app para App Store y Play Store.',
        ],
      },
      {
        company: 'Kavak',
        role: 'Líder de capítulo',
        date: 'Ago 2020 - Abr 2021',
        location: 'México',
        items: [
          'Lideré iniciativas técnicas de frontend en un entorno de crecimiento acelerado mientras seguía contribuyendo de forma directa.',
          'Implementé autenticación con AWS Cognito en Angular 12 en una fase temprana en la que esa integración había bloqueado al equipo.',
          'Contribuí a la adopción de un monorepo con Nx y a mejoras estructurales de frontend en un producto de gran escala.',
        ],
      },
      {
        company: 'Avanttia / CONTPAQi',
        role: 'Líder técnico',
        date: 'Oct 2018 - Ago 2020',
        location: 'México',
        items: [
          'Fui el puente entre objetivos de negocio, arquitectura y ejecución diaria para productos fiscales y financieros.',
          'Definí prácticas de ingeniería, estándares de arquitectura y flujos de desarrollo para un equipo que trabajaba en cobranza, cuentas por pagar y facturación.',
          'Arquitecté y entregué un sistema de facturación en 1 mes usando microservicios con Node.js, Vue, PostgreSQL y MongoDB, ayudando a abrir una nueva oportunidad de ingresos.',
          'Mejoré la experiencia de desarrollo y la velocidad de entrega mediante una arquitectura más clara, guía técnica y patrones reutilizables.',
        ],
      },
      {
        company: 'Creze',
        role: 'Líder técnico',
        date: 'Jun 2017 - Oct 2018',
        location: 'México',
        items: [
          'Transicioné de infraestructura y soporte hacia el desarrollo profesional de software y avancé rápidamente hacia liderazgo técnico.',
          'Aprendí React, JSX, Node.js y webpack con rapidez, y entregué el sitio solicitado en aproximadamente una semana.',
          'Fui promovido a líder técnico en 6 meses y lideré un equipo pequeño de 3 desarrolladores construyendo aplicaciones web y tableros internos para seguimiento de crédito y operaciones KYC / KYB.',
        ],
      },
      {
        company: 'DataVoice y Enlaza Comunicaciones',
        role: 'Ingeniero de soporte técnico / Soporte de sistemas',
        date: 'Jul 2014 - May 2017',
        location: 'México',
        items: [
          'Construí una base sólida en Linux, Windows, redes, telefonía, servidores y automatización antes de moverme por completo hacia la ingeniería de software.',
          'Avancé desde responsabilidades de becario hasta trabajo de soporte de alta confianza, incluyendo configuración de software, administración de servidores, diagnóstico de fallas y manejo de incidentes críticos.',
          'Automaticé tareas operativas con Python, Django, scripts, dashboards y herramientas CLI mientras trabajaba con telefonía e infraestructura.',
        ],
      },
    ],
    skillGroups: [
      {
        label: 'Lenguajes',
        items: ['TypeScript', 'JavaScript', 'Python', 'C#', 'Go', 'SQL', 'HTML', 'CSS'],
      },
      {
        label: 'Frontend',
        items: ['React', 'React Router', 'Angular', 'Redux', 'Vue', 'Tailwind CSS', 'ShadCN UI', 'Storybook'],
      },
      {
        label: 'Backend',
        items: [
          'Node.js',
          'Express',
          'NestJS',
          'Koa',
          'Django',
          'Azure Functions',
          'GraphQL',
          'REST APIs',
          'WebSockets',
        ],
      },
      {
        label: 'Arquitectura',
        items: [
          'Monorepos con Nx',
          'Microfrontends',
          'Bibliotecas compartidas',
          'Patrones de middleware',
          'Servicios de dominio',
          'Contratos de API',
          'OpenAPI',
        ],
      },
      {
        label: 'Datos e infraestructura',
        items: ['PostgreSQL', 'MySQL', 'SQL Server', 'MongoDB', 'Redis', 'SQLite', 'Azure', 'AWS', 'Ubuntu', 'Nginx'],
      },
      {
        label: 'Herramientas e IA',
        items: [
          'Zod',
          'ESLint',
          'Prettier',
          'Sonar',
          'Snyk',
          'Husky',
          'BullMQ',
          'Puppeteer',
          'Agentes de IA',
          'CrewAI',
          'Integraciones OpenAI',
        ],
      },
    ],
    mentoring: [
      'Mentor de desarrollo web en Kodemia entre feb 2019 y jul 2022, enseñando flujos de trabajo prácticos a personas que querían entrar a la industria.',
      'Varios desarrolladores a quienes acompañé avanzaron después hacia roles senior y de liderazgo técnico, algo que sigo considerando uno de mis logros más valiosos.',
    ],
    freelance: [
      'Construcción de una aplicación de recolección y reciclaje con Angular, NestJS, Prisma y PostgreSQL.',
      'Construcción de Circular-E con un socio cercano: una plataforma de recolección de reciclaje y cashback con Angular SSR, NestJS, Prisma, Redis y despliegue sobre AWS.',
      'Desarrollo de un sistema full-stack integrado con telefonía usando Angular, Express, Prisma, Asterisk Realtime, eventos AMI, APIs REST, WebSockets y despliegue local en Ubuntu / Nginx.',
      'Entrega de un sistema de administración de personas y usuarios con React, C#, Azure Web Apps y Azure Pipelines.',
      'Refactor de una plataforma social de apuestas hacia un monorepo con Nx, React, Express, Supabase, BullMQ, Redis y despliegue móvil con Capacitor.',
      'Construcción de una aplicación de remesas para Bolivia usando React, Express, Supabase, BullMQ e integraciones con Bridge.',
    ],
    education: {
      title: 'Bachillerato general',
      school: 'Bachillerato técnico en computación cursado hasta cuarto semestre',
      date: 'Completado',
    },
    languages: ['Español: Nativo', 'Inglés: Dominio profesional de trabajo (aprox. B2 en lectura y escritura)'],
    footerCopyright: `© ${year} MICHAEL VILLALBA. TODOS LOS DERECHOS RESERVADOS.`,
    footerNote: 'DISEÑADO PARA ATS',
  },
  journey: {
    metaDescription:
      'Una trayectoria curada sobre el crecimiento de Michael Villalba desde soporte y sistemas hacia arquitectura, liderazgo técnico y entrega potenciada por IA.',
    pageLabel: `// 2011 - ${year} // TRAYECTORIA`,
    pageTitle: 'Trayectoria de Ingeniería',
    pageDescription:
      'La historia detrás del trabajo: curiosidad por las computadoras, base en sistemas y soporte, crecimiento rápido hacia la ingeniería de software y un enfoque actual en arquitectura escalable, mentoría y entrega potenciada por IA.',
    stats: [
      { label: 'Años construyendo', value: '11+' },
      { label: 'Nivel actual', value: 'Senior / Lead' },
      { label: 'Enfoque central', value: 'Arquitectura + DX' },
      { label: 'SO principal', value: 'Linux' },
    ],
    entries: [
      {
        year: '2022',
        eyebrow: 'Etapa actual',
        title: 'Automatización, reutilización y pensamiento de plataforma a escala',
        badge: 'AB INBEV // ACTIVO',
        description:
          'En AB InBev el enfoque se volvió más amplio y más duradero: arquitectura frontend y backend para una plataforma de continuidad operativa entre sistemas ERP y la operación, un sistema de diseño con bases reutilizables para múltiples equipos, patrones de monorepo con Nx y microfrontends, y una plataforma de GenAI que combina frontends en React, servicios en Python y flujos con agentes. El scraping fue una automatización transitoria dentro de ese trabajo, no el centro de mi perfil.',
        metrics: [
          { label: 'Ventana MVP', value: '3 meses' },
          { label: 'Foco de arquitectura', value: 'Continuidad operativa', meta: 'ERP + operación' },
          { label: 'Enfoque actual', value: 'Plataforma GenAI', meta: 'React + Python + agentes' },
        ],
        progress: [
          { label: 'Bases reutilizables', value: '82%', percentage: 82 },
          { label: 'Foco de entrega con IA', value: '88%', percentage: 88 },
        ],
        codeTitle: 'platform/current-focus.ts',
        code: currentFocusSnippet,
        codeLang: 'ts',
        tags: [
          'NestJS',
          'Puppeteer',
          'BullMQ',
          'Redis',
          'SQLite',
          'React',
          'React Router v7',
          'Zustand',
          'Zod',
          'React Hook Form',
          'ESLint',
          'PostgreSQL',
          'Python',
          'SQLAlchemy',
          'FastAPI',
          'Alembic',
          'CrewAI',
          'Nx',
        ],
      },
      {
        year: '2017',
        eyebrow: 'Aceleración',
        title: 'De autodidacta a líder técnico',
        description:
          'Creze, Avanttia, Kavak y Solidus Capital marcaron la transición de un perfil técnico muy involucrado en la ejecución hacia arquitectura y liderazgo. El hilo conductor fue la velocidad con estructura: aprender stacks nuevos rápidamente, traducir objetivos de negocio a ejecución técnica y crear sistemas más claros para que los equipos avanzaran con menos fricción.',
        progress: [
          { label: 'Velocidad de entrega', value: 'Alta', percentage: 78 },
          { label: 'Enfoque en DX', value: 'Fuerte', percentage: 86 },
        ],
        codeTitle: 'workspace/blueprint.txt',
        code: architectureSnippet,
        codeLang: 'text',
        tags: ['React', 'Vue', 'Angular', 'Node.js', 'AWS Cognito', 'Microservicios'],
      },
      {
        year: '2014',
        eyebrow: 'Fundamentos',
        title: 'Soporte, Linux, automatización y el paso hacia el software',
        description:
          'La etapa inicial no fue glamorosa, pero sí formativa. El trabajo de soporte construyó una intuición profunda sobre Linux, telefonía, redes y resolución de fallas. Los problemas operativos repetitivos se fueron transformando en scripts, dashboards y automatizaciones, haciendo que el salto a la ingeniería de software se sintiera menos como un cambio brusco y más como una extensión natural de resolver problemas.',
        codeTitle: 'foundations/automation.py',
        code: foundationsSnippet,
        codeLang: 'py',
        tags: ['Linux', 'Asterisk', 'Python', 'Django', 'Herramientas CLI'],
      },
    ],
  },
  featuredProjects: [],
  projectsList: [],
};
