import type * as THREE from 'three';

const basePath = import.meta.env.BASE_URL;
const vertexShaderUrl = `${basePath}assets/home/background/background.vert`;
const fragmentShaderUrl = `${basePath}assets/home/background/background.frag`;
const timeStep = 1 / 60;
const maxPixelRatio = 1.5;
const contextAttributes = { antialias: false, alpha: true, powerPreference: 'low-power' } as const;

type BackgroundState = {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  renderer: THREE.WebGLRenderer;
  material: THREE.ShaderMaterial;
  geometry: THREE.PlaneGeometry;
  resolution: THREE.Vector2;
  darkBackground: HTMLElement;
};

type Cleanup = () => void;

let state: BackgroundState | null = null;
let frameId: number | null = null;
let isRunning = false;
const cleanups: Cleanup[] = [];
let shadersPromise: Promise<[string, string] | null> | undefined;
let threePromise: Promise<Awaited<ReturnType<typeof importThree>> | null> | undefined;

const stopLoop = () => {
  isRunning = false;

  if (frameId !== null) {
    window.cancelAnimationFrame(frameId);
    frameId = null;
  }
};

const startLoop = () => {
  if (!state || isRunning) {
    return;
  }

  isRunning = true;

  const tick = () => {
    if (!isRunning || !state) {
      return;
    }

    state.material.uniforms.iTime.value += timeStep;
    state.renderer.render(state.scene, state.camera);
    frameId = window.requestAnimationFrame(tick);
  };

  frameId = window.requestAnimationFrame(tick);
};

const syncLoop = () => {
  if (!state) {
    return;
  }

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const shouldRender = !document.hidden && !state.darkBackground.classList.contains('hidden') && !reduced;

  if (shouldRender) {
    startLoop();

    return;
  }

  stopLoop();

  if (reduced) {
    state.renderer.render(state.scene, state.camera);
  }
};

const teardown = () => {
  stopLoop();

  while (cleanups.length > 0) {
    const cleanup = cleanups.pop();

    cleanup?.();
  }

  if (state) {
    state.renderer.dispose();
    state.material.dispose();
    state.geometry.dispose();
    state.renderer.domElement.remove();
    state = null;
  }
};

const loadShader = async (url: string) => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`Background shader request failed with status ${response.status}`);
  }

  return response.text();
};

const loadShaders = () =>
  (shadersPromise ??= Promise.all([loadShader(vertexShaderUrl), loadShader(fragmentShaderUrl)]).catch((error) => {
    shadersPromise = undefined;
    console.error('Failed to load background shaders:', error);

    return null;
  }));

const importThree = async () => {
  const { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } =
    await import('three');

  return { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer };
};

const loadThree = () =>
  (threePromise ??= importThree().catch((error) => {
    threePromise = undefined;
    console.error('Failed to load the background renderer:', error);

    return null;
  }));

const supportsWebGL2 = () => {
  const probe = document
    .createElement('canvas')
    .getContext('webgl2', contextAttributes) as WebGL2RenderingContext | null;

  probe?.getExtension('WEBGL_lose_context')?.loseContext();

  return probe !== null;
};

export const initBackground = async () => {
  teardown();

  const lightBackground = document.getElementById('light-bg');
  const darkBackground = document.getElementById('dark-bg');

  if (!lightBackground || !darkBackground) {
    return;
  }

  const html = document.documentElement;
  const isDarkOnLoad = html.classList.contains('dark');

  if (isDarkOnLoad) {
    lightBackground.classList.add('hidden');
    darkBackground.classList.remove('hidden');
  } else {
    darkBackground.classList.add('hidden');
    lightBackground.classList.remove('hidden');
  }

  let transitionTimer: ReturnType<typeof setTimeout> | undefined;
  let previousDark = isDarkOnLoad;
  const themeObserver = new MutationObserver(() => {
    const isDark = html.classList.contains('dark');

    if (isDark === previousDark) {
      return;
    }

    previousDark = isDark;
    clearTimeout(transitionTimer);
    const incoming = isDark ? darkBackground : lightBackground;
    const outgoing = isDark ? lightBackground : darkBackground;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const duration = Number(getComputedStyle(html).getPropertyValue('--ui-theme-duration-ms'));

    incoming.classList.remove('hidden', 'bg-upward-leave');
    outgoing.classList.remove('bg-upward-enter');

    if (reduced) {
      incoming.classList.remove('bg-upward-enter');
      outgoing.classList.add('hidden');
      outgoing.classList.remove('bg-upward-leave');
      syncLoop();

      return;
    }

    incoming.classList.add('bg-upward-enter');
    outgoing.classList.add('bg-upward-leave');
    syncLoop();
    transitionTimer = setTimeout(() => {
      outgoing.classList.add('hidden');
      incoming.classList.remove('bg-upward-enter');
      outgoing.classList.remove('bg-upward-leave');
      syncLoop();
    }, duration);
  });

  themeObserver.observe(html, { attributes: true, attributeFilter: ['class'] });
  cleanups.push(() => {
    themeObserver.disconnect();
    clearTimeout(transitionTimer);
  });

  if (!threePromise && !supportsWebGL2()) {
    return;
  }

  const controller = new AbortController();

  cleanups.push(() => controller.abort());

  // The document owns the downloads. Each page owns only its renderer.
  const [shaders, three] = await Promise.all([loadShaders(), loadThree()]);

  if (controller.signal.aborted || !shaders || !three) {
    return;
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', contextAttributes) as WebGL2RenderingContext | null;

  if (!context) {
    return;
  }

  const [vertexShader, fragmentShader] = shaders;
  const { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } = three;

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const resolution = new Vector2(window.innerWidth, window.innerHeight);

  const material = new ShaderMaterial({
    uniforms: {
      iTime: { value: 0 },
      iResolution: { value: resolution },
    },
    vertexShader,
    fragmentShader,
  });

  const geometry = new PlaneGeometry(2, 2);
  const mesh = new Mesh(geometry, material);

  scene.add(mesh);

  let renderer: THREE.WebGLRenderer;

  try {
    renderer = new WebGLRenderer({
      canvas,
      context,
      ...contextAttributes,
    });
  } catch {
    geometry.dispose();
    material.dispose();

    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPixelRatio));
  renderer.setSize(resolution.x, resolution.y);
  darkBackground.appendChild(renderer.domElement);

  state = { scene, camera, renderer, material, geometry, resolution, darkBackground };
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  motion?.addEventListener?.('change', syncLoop);
  cleanups.push(() => motion?.removeEventListener?.('change', syncLoop));

  const onResize = () => {
    if (!state) {
      return;
    }

    const width = window.innerWidth;
    const height = window.innerHeight;

    renderer.setSize(width, height);
    resolution.set(width, height);
  };

  window.addEventListener('resize', onResize);
  cleanups.push(() => window.removeEventListener('resize', onResize));

  const onVisibilityChange = () => syncLoop();

  document.addEventListener('visibilitychange', onVisibilityChange);
  cleanups.push(() => document.removeEventListener('visibilitychange', onVisibilityChange));

  const io = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];

      if (entry?.isIntersecting === false) {
        stopLoop();

        return;
      }

      syncLoop();
    },
    { threshold: 0 },
  );

  io.observe(darkBackground);
  cleanups.push(() => io.disconnect());

  syncLoop();
};

export const destroyBackground = () => teardown();

export const __resetBackgroundForTesting = () => {
  teardown();
  shadersPromise = undefined;
  threePromise = undefined;
};

const start = () => {
  void initBackground();
};

document.addEventListener('astro:before-swap', teardown);
document.addEventListener('astro:page-load', start);
