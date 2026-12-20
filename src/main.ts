import './ui/styles.css';

import { ARTWORK_CATALOG, getArtworkSummary } from './artworks/catalog';
import { SoundEngine } from './audio/soundEngine';
import { PaintState } from './core/state';
import { AmbientOverlay } from './engine/ambientOverlay';
import { Camera2D } from './engine/camera';
import { RegionIdMap } from './engine/idMap';
import { NumbersOverlay } from './engine/numbersOverlay';
import { PaintController } from './engine/painter';
import { WebGL2PaintRenderer } from './engine/renderer';
import { TimelapseController } from './engine/timelapse';
import { AtelierMode } from './modes/atelierMode';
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

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function bootstrap(): void {
  const glCanvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const ambientCanvas = document.getElementById('ambient-canvas') as HTMLCanvasElement | null;
  const numbersCanvas = document.getElementById('numbers-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud') as HTMLElement | null;

  if (!glCanvas || !ambientCanvas || !numbersCanvas || !hudRoot) {
    throw new Error('No se encontraron los elementos base del lienzo en index.html.');
  }

  const sound = new SoundEngine();
  const ambient = new AmbientOverlay(ambientCanvas);
  const overlay = new NumbersOverlay(numbersCanvas);

  let artwork = getArtworkSummary('terraza-sobre-el-egeo').build();
  let state = new PaintState(artwork);
  let idMap = new RegionIdMap(artwork);
  const camera = new Camera2D(artwork.aspectRatio);
  const renderer = new WebGL2PaintRenderer(glCanvas, artwork);
  let atelier = new AtelierMode(state);
  let timelapse = new TimelapseController(state, camera);
  let audioUnsubs: Array<() => void> = [];

  const startMs = performance.now();
  let lastMs = startMs;

  const wireAudio = (targetState: PaintState): void => {
    for (const unsub of audioUnsubs) unsub();
    audioUnsubs = [
      targetState.events.on('regionPainted', ({ materialId, areaNorm }) => {
        sound.playMaterialPaint(materialId, areaNorm);
      }),
      targetState.events.on('numberCompleted', () => {
        sound.playNumberComplete();
      }),
      targetState.events.on('layerCompleted', ({ layerIndex }) => {
        sound.playLayerComplete(layerIndex);
      }),
      targetState.events.on('ambientAwakened', (key) => {
        if (key === 'sea') sound.setSeaAmbientActive(true);
      }),
      targetState.events.on('artworkCompleted', () => {
        sound.playArtworkComplete();
        window.setTimeout(() => {
          if (state === targetState && targetState.isCompleted) {
            timelapse.start(performance.now());
          }
        }, 650);
      }),
      targetState.events.on('stateReset', () => {
        timelapse.stop();
        overlay.clearTrail();
        sound.setSeaAmbientActive(false);
      }),
    ];
  };

  let hud: HudController;

  const toggleMute = (): boolean => {
    sound.unlock();
    const muted = sound.toggleMute();
    hud.syncMuteButton(muted);
    return muted;
  };

  const controller = new PaintController(
    glCanvas,
    state,
    camera,
    idMap,
    overlay,
    sound,
    toggleMute,
  );

  const loadArtworkById = (artworkId: string): void => {
    const summary = getArtworkSummary(artworkId);
    timelapse.stop();
    atelier.dispose();
    state.dispose();
    overlay.clearTrail();
    sound.setSeaAmbientActive(false);

    artwork = summary.build();
    state = new PaintState(artwork);
    idMap = new RegionIdMap(artwork);
    renderer.loadArtwork(artwork);
    camera.reframe(true);
    atelier = new AtelierMode(state);
    timelapse = new TimelapseController(state, camera);
    controller.setContext(state, idMap);
    wireAudio(state);
    hud.attachState(state);
  };

  hud = new HudController(hudRoot, glCanvas, ARTWORK_CATALOG, state, camera, {
    onSelectArtwork: loadArtworkById,
    onToggleMute: toggleMute,
    onReplayTimelapse: () => {
      timelapse.start(performance.now());
    },
    onSkipTimelapse: () => {
      timelapse.stop();
    },
    onExportPostcard: async () => {
      const nowMs = performance.now();
      const blob = await renderer.exportPostcardBlob(state, (nowMs - startMs) / 1000, nowMs);
      downloadBlob(blob, `${state.artwork.id}-postal.png`);
    },
  });
  hud.syncMuteButton(sound.muted);
  wireAudio(state);

  let isFirstResize = true;
  const handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.setViewport(width, height, isFirstResize);
    renderer.resize(width, height);
    ambient.resize(width, height);
    overlay.resize(width, height);
    isFirstResize = false;
  };

  window.addEventListener('resize', handleResize);
  handleResize();

  const frame = (nowMs: number): void => {
    const dtSec = Math.max(0.001, (nowMs - lastMs) / 1000);
    lastMs = nowMs;
    const timeSec = (nowMs - startMs) / 1000;

    timelapse.update(nowMs);
    camera.update(dtSec, state.reducedMotion);
    renderer.render(state, camera, controller.pointerUv, controller.pointerNorm, timeSec, nowMs);
    ambient.render(state, camera, controller.pointerNorm, timeSec);
    overlay.render(state, camera, controller.pointerNorm, nowMs);

    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => {
    timelapse.stop();
    atelier.dispose();
    state.dispose();
    sound.dispose();
    renderer.dispose();
  });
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
