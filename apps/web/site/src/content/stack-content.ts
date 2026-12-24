import type { Locale } from '../i18n/translations';

type StackContent = {
  pageTitle: string;
  metaDescription: string;
  introduction: string;
  websiteLabel: string;
  repositoryLabel: string;
  sections: { id: string; heading: string; paragraphs: string[] }[];
  statusHeading: string;
  releaseBarrier: string;
  limits: string[];
};

export const stackContent: Record<Locale, StackContent> = {
  en: {
    pageTitle: 'Visomi Stack architecture',
    metaDescription:
      'Explore the Visomi Stack gateway, authentication, and persistence by domain, including how the Vault example handles encrypted data and its current limits.',
    introduction:
      'Visomi Stack is a reusable application foundation built with Nx and TypeScript. It uses Screaming Architecture and Domain-Driven Design to organize code by business domain and capability, with shared libraries for common infrastructure.',
    websiteLabel: 'Visit stack.visomi.dev',
    repositoryLabel: 'View the GitHub repository',
    sections: [
      {
        id: 'architecture',
        heading: 'One gateway',
        paragraphs: [
          'An Express gateway hosts the compiled Express API, Astro website, and Angular server-rendered app. The gateway owns the public HTTP listener and the lifecycle of its shared resources.',
          'A worker in its own process handles background jobs, which today means authentication email. Vault uses realtime cursor hints to prompt an authorized HTTP pull for encrypted changes.',
        ],
      },
      {
        id: 'authentication',
        heading: 'Authentication',
        paragraphs: [
          'The documented flows include passkeys, passwords, Google sign-in, and email one-time codes. The API also supports email verification, TOTP, backup codes, and restricted recovery and device enrollment.',
          'PostgreSQL backs sessions. API mutations require the configured origin and a session-bound CSRF token.',
        ],
      },
      {
        id: 'persistence',
        heading: 'Persistence by domain',
        paragraphs: [
          'Each domain declares where its data lives and who can read it. SaaS uses server-readable domains, zero-knowledge uses client-held keys, and hybrid combines the two. Account and session data remain service-readable in every mode.',
          'The Cloud example stores notes in PostgreSQL, with explicit grants and row-level rules for shared access. The Vault example unlocks in the browser through WebAuthn PRF or an explicit offline PIN. It encrypts changes before sync and stores backup envelopes in private S3-compatible object storage. PostgreSQL holds references and access metadata.',
        ],
      },
      {
        id: 'testing',
        heading: 'End-to-end checks',
        paragraphs: [
          'Pull requests select end-to-end specs using Nx impact and Playwright feature-area tags. When impact is unclear, the selector runs all specs in the affected projects. Pushes to main and manual CI runs use the full suites.',
        ],
      },
      {
        id: 'deployment',
        heading: 'Railway and telemetry',
        paragraphs: [
          'The gateway has a documented Railway deployment profile with a database migration step before release. OpenTelemetry trace export stays off until the private receiver is configured.',
          'Automatic browser sharing starts off and follows the visitor’s consent choice. Application telemetry uses an allowlist that excludes customer identifiers, request bodies, and tokens.',
        ],
      },
    ],
    statusHeading: 'Current status and limits',
    releaseBarrier:
      'Vault persistence is provisional. The independent cryptographic review is pending and is a release barrier for the Vault encryption and synchronization work.',
    limits: [
      'The six-digit offline PIN is a usability trade-off. Someone with a copy of the encrypted wrapper can attempt guesses offline.',
      'Vault assumes a trusted browser client. Compromised code can access plaintext or use keys while unlocked. The service can still see metadata such as sizes and timing.',
      'How to establish freshness after total device loss remains undecided. Product recovery decisions and applicable privacy wording still need approval.',
      'Physical iPhone Safari validation of the Vault example is pending.',
    ],
  },
  es: {
    pageTitle: 'Arquitectura de Visomi Stack',
    metaDescription:
      'Explora la arquitectura de Visomi Stack, su gateway, la autenticación y la persistencia por dominio, con los límites actuales del ejemplo de Vault.',
    introduction:
      'Visomi Stack es una base reutilizable para aplicaciones hecha con Nx y TypeScript. Sigue Screaming Architecture y el diseño orientado al dominio (DDD): el código se organiza por dominio y capacidad, y la infraestructura común vive en bibliotecas compartidas.',
    websiteLabel: 'Visitar stack.visomi.dev',
    repositoryLabel: 'Ver el repositorio en GitHub',
    sections: [
      {
        id: 'architecture',
        heading: 'Un solo gateway',
        paragraphs: [
          'Un gateway en Express aloja la API compilada de Express, el sitio en Astro y la aplicación Angular con renderizado en el servidor. El gateway gestiona el punto de entrada HTTP público y el ciclo de vida de sus recursos compartidos.',
          'Un worker en su propio proceso atiende las tareas en segundo plano, que hoy son los correos de autenticación. En Vault, un aviso en tiempo real indica que hay cambios cifrados. El navegador los solicita por HTTP con autorización.',
        ],
      },
      {
        id: 'authentication',
        heading: 'Autenticación',
        paragraphs: [
          'Los flujos documentados incluyen passkeys, contraseñas, inicio de sesión con Google y códigos de un solo uso por correo. La API también contempla verificación de correo, TOTP, códigos de respaldo y flujos restringidos de recuperación y registro de dispositivos.',
          'Las sesiones se guardan en PostgreSQL. Las operaciones de la API que modifican datos requieren el origen configurado y un token CSRF ligado a la sesión.',
        ],
      },
      {
        id: 'persistence',
        heading: 'Persistencia por dominio',
        paragraphs: [
          'Cada dominio define dónde se guardan sus datos y quién puede leerlos. En SaaS los puede leer el servidor autorizado. En el modelo de conocimiento cero, las claves quedan en los clientes. Un producto híbrido combina ambos modelos. El servicio conserva acceso a los datos de cuenta y sesión en todos ellos.',
          'El ejemplo Cloud guarda notas en PostgreSQL y combina permisos explícitos con reglas de acceso por fila. Vault se desbloquea en el navegador con WebAuthn PRF o con un PIN local elegido expresamente. El navegador cifra los cambios antes de sincronizarlos. El respaldo cifrado se guarda en un almacén privado de objetos compatible con S3 y PostgreSQL conserva las referencias y los metadatos de acceso.',
        ],
      },
      {
        id: 'testing',
        heading: 'Pruebas de extremo a extremo',
        paragraphs: [
          'En las solicitudes de cambio, Nx y las etiquetas de Playwright ayudan a elegir las pruebas de las áreas afectadas. Si el impacto es incierto, se ejecutan todas las pruebas de los proyectos afectados. Los cambios en la rama principal y las ejecuciones manuales de CI usan las suites completas.',
        ],
      },
      {
        id: 'deployment',
        heading: 'Railway y telemetría',
        paragraphs: [
          'El repositorio documenta un perfil de despliegue del gateway en Railway con migraciones antes de la publicación. La exportación de trazas con OpenTelemetry se activa al configurar el receptor privado.',
          'El envío automático desde el navegador empieza desactivado y depende del consentimiento de la persona. La telemetría de la aplicación excluye, entre otros campos, identificadores de clientes, cuerpos de las solicitudes y tokens.',
        ],
      },
    ],
    statusHeading: 'Estado actual y límites',
    releaseBarrier:
      'La persistencia de Vault es provisional. La revisión criptográfica independiente sigue pendiente y es un requisito para publicar el trabajo de cifrado y sincronización de Vault.',
    limits: [
      'El PIN local de seis dígitos facilita el uso sin conexión. Con una copia de la envoltura cifrada, es posible probar PIN sin conexión.',
      'Vault parte de un navegador de confianza. Si el código del cliente se ve comprometido, puede leer los datos o usar las claves mientras la bóveda está abierta. El servicio sigue viendo metadatos como el tamaño y los tiempos.',
      'Queda por decidir cómo comprobar que la copia recuperada está al día tras perder todos los dispositivos. También requieren aprobación las decisiones de recuperación del producto y el texto de privacidad aplicable.',
      'Sigue pendiente la validación del ejemplo Vault en un iPhone físico con Safari.',
    ],
  },
};
