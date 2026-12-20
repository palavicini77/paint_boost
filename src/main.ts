import './ui/styles.css';

import { buildTestMediterraneanScene } from './artworks/testMediterraneanScene';
import { PaintState } from './core/state';
import { Camera2D } from './engine/camera';
import { RegionIdMap } from './engine/idMap';
import { NumbersOverlay } from './engine/numbersOverlay';
import { PaintController } from './engine/painter';
import { WebGL2PaintRenderer } from './engine/renderer';
import { HudController } from './ui/hud';

function showFatalError(message: string): void {
  const app = document.getElementById('app');
  if (!app) return;
  app.innerHTML = `
    <div class="error-panel">
      <div class="error-box">
        <h1>No se pudo iniciar el lienzo</h1>
        <p>${message}</p>
      </div>
    </div>
  `;
}

function bootstrap(): void {
  const glCanvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const numbersCanvas = document.getElementById('numbers-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud') as HTMLElement | null;

  if (!glCanvas || !numbersCanvas || !hudRoot) {
    throw new Error('No se encontraron los elementos base del lienzo en index.html.');
  }

  const artwork = buildTestMediterraneanScene();
  const state = new PaintState(artwork);
  const idMap = new RegionIdMap(artwork);
  const camera = new Camera2D(artwork.aspectRatio);
  const renderer = new WebGL2PaintRenderer(glCanvas, artwork);
  const overlay = new NumbersOverlay(numbersCanvas);
  const controller = new PaintController(glCanvas, state, camera, idMap, overlay);
  new HudController(hudRoot, glCanvas, state, camera);

  let isFirstResize = true;
  const handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.setViewport(width, height, isFirstResize);
    renderer.resize(width, height);
    overlay.resize(width, height);
    isFirstResize = false;
  };

  window.addEventListener('resize', handleResize);
  handleResize();

  const startMs = performance.now();
  let lastMs = startMs;

  const frame = (nowMs: number): void => {
    const dtSec = Math.max(0.001, (nowMs - lastMs) / 1000);
    lastMs = nowMs;

    camera.update(dtSec, state.reducedMotion);
    renderer.render(state, camera, controller.pointerUv, (nowMs - startMs) / 1000, nowMs);
    overlay.render(state, camera, nowMs);

    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);
}

try {
  bootstrap();
} catch (error) {
  const message =
    error instanceof Error
      ? error.message
      : 'Ocurrió un error inesperado al inicializar WebGL2.';
  showFatalError(message);
  console.error(error);
}
