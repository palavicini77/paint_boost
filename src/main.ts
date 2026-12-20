import './ui/styles.css';

import { ARTWORK_CATALOG, getArtworkSummary } from './artworks/catalog';
import { SoundEngine } from './audio/soundEngine';
import { PaintState } from './core/state';
import { StorageService } from './core/storage';
import type { AtmosphereId, GameMode, UserPreferences } from './core/types';
import { AmbientOverlay } from './engine/ambientOverlay';
import { Camera2D } from './engine/camera';
import { CompassGuide } from './engine/compass';
import { RegionIdMap } from './engine/idMap';
import { NumbersOverlay } from './engine/numbersOverlay';
import { PaintController } from './engine/painter';
import { WebGL2PaintRenderer } from './engine/renderer';
import { TimelapseController } from './engine/timelapse';
import { AtelierMode } from './modes/atelierMode';
import { FlujoMode } from './modes/flujoMode';
import { GalleryOverlay } from './ui/gallery';
import { HudController } from './ui/hud';
import { OnboardingRibbon } from './ui/onboarding';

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

function createLoadingOverlay(app: HTMLElement): HTMLDivElement {
  const overlay = document.createElement('div');
  overlay.className = 'loading-overlay';
  const card = document.createElement('div');
  card.className = 'loading-card';
  card.textContent = 'Preparando lienzo...';
  overlay.append(card);
  app.append(overlay);
  return overlay;
}

async function bootstrap(): Promise<void> {
  const app = document.getElementById('app');
  const glCanvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const ambientCanvas = document.getElementById('ambient-canvas') as HTMLCanvasElement | null;
  const numbersCanvas = document.getElementById('numbers-canvas') as HTMLCanvasElement | null;
  const hudRoot = document.getElementById('hud') as HTMLElement | null;

  if (!app || !glCanvas || !ambientCanvas || !numbersCanvas || !hudRoot) {
    throw new Error('No se encontraron los elementos base del lienzo en index.html.');
  }

  const loadingOverlay = createLoadingOverlay(app);

  const storage = new StorageService();
  let prefs = storage.loadPreferences();
  let unlocks = storage.loadUnlocks();

  // Validar que la obra guardada exista en el catálogo actual.
  const initialSummary = getArtworkSummary(prefs.lastArtworkId);
  if (initialSummary.id !== prefs.lastArtworkId) {
    prefs = { ...prefs, lastArtworkId: initialSummary.id };
  }

  const canUseAtmosphere = (atm: AtmosphereId): boolean =>
    atm === 'noon' || unlocks.sunHoursUnlocked || unlocks.previewUnlocked;

  if (!canUseAtmosphere(prefs.lastAtmosphere)) {
    prefs = { ...prefs, lastAtmosphere: 'noon' };
  }

  document.documentElement.dataset.atmosphere = prefs.lastAtmosphere;

  const sound = new SoundEngine();
  sound.setMuted(prefs.muted);

  const ambient = new AmbientOverlay(ambientCanvas);
  const overlay = new NumbersOverlay(numbersCanvas);
  const compass = new CompassGuide();

  const createStateFor = async (
    artworkId: string,
    mode: GameMode,
  ): Promise<{ state: PaintState; idMap: RegionIdMap }> => {
    const summary = getArtworkSummary(artworkId);
    const artwork = await summary.load();
    const state = new PaintState(artwork, {
      mode,
      atmosphere: prefs.lastAtmosphere,
      reducedMotionOverride: prefs.reducedMotionOverride,
      highContrastNumbers: prefs.highContrastNumbers,
    });

    const saved = storage.loadProgress(artwork.id, mode);
    if (saved && saved.strokes.length > 0) {
      state.restoreFromStrokes(saved.strokes, saved.activeNumberId);
      if (state.isAmbientAwake('sea')) {
        sound.setSeaAmbientActive(true);
      }
    }

    const idMap = new RegionIdMap(artwork);
    return { state, idMap };
  };

  const initial = await createStateFor(prefs.lastArtworkId, prefs.lastMode);
  let state = initial.state;
  let idMap = initial.idMap;
  const camera = new Camera2D(state.artwork.aspectRatio);
  const renderer = new WebGL2PaintRenderer(glCanvas, state.artwork);
  let atelier = new AtelierMode(state);
  let flujo = new FlujoMode(state, sound);
  let timelapse = new TimelapseController(state, camera);
  let stateUnsubs: Array<() => void> = [];

  const startMs = performance.now();
  let lastMs = startMs;

  const saveCurrentProgress = (immediate = false): void => {
    const snapshot = {
      version: 2 as const,
      artworkId: state.artwork.id,
      mode: state.gameMode,
      strokes: state.strokes,
      activeNumberId: state.activeNumberId,
      completed: state.isCompleted,
      updatedAt: Date.now(),
    };
    if (immediate) {
      storage.saveProgress(snapshot);
    } else {
      storage.scheduleSaveProgress(snapshot, 300);
    }
  };

  let hud: HudController;
  let gallery: GalleryOverlay;
  let onboarding: OnboardingRibbon;

  const wireState = (targetState: PaintState): void => {
    for (const unsub of stateUnsubs) unsub();
    stateUnsubs = [
      targetState.events.on('regionPainted', ({ materialId, areaNorm }) => {
        sound.playMaterialPaint(materialId, areaNorm);
        onboarding.sync(targetState, prefs.onboardingDismissed);
        saveCurrentProgress(false);
      }),
      targetState.events.on('activeNumberChanged', () => {
        saveCurrentProgress(false);
      }),
      targetState.events.on('numberCompleted', () => {
        sound.playNumberComplete();
      }),
      targetState.events.on('ambientAwakened', (key) => {
        if (key === 'sea') sound.setSeaAmbientActive(true);
      }),
      targetState.events.on('artworkCompleted', () => {
        sound.playArtworkComplete();
        saveCurrentProgress(true);

        const completedSet = new Set(unlocks.completedArtworkIds);
        completedSet.add(targetState.artwork.id);
        const flujoBest = { ...unlocks.flujoBest };
        if (targetState.gameMode === 'flujo') {
          const metrics = flujo.metrics;
          const prev = flujoBest[targetState.artwork.id];
          if (!prev || metrics.peakStreak > prev.peakStreak || metrics.precisionPct > prev.precisionPct) {
            flujoBest[targetState.artwork.id] = {
              peakStreak: Math.max(prev?.peakStreak ?? 0, metrics.peakStreak),
              precisionPct: Math.max(prev?.precisionPct ?? 0, metrics.precisionPct),
            };
          }
        }
        const firstUnlock = !unlocks.sunHoursUnlocked;
        unlocks = {
          version: 1,
          completedArtworkIds: [...completedSet],
          sunHoursUnlocked: true,
          previewUnlocked: unlocks.previewUnlocked,
          flujoBest,
        };
        storage.saveUnlocks(unlocks);
        hud.updateUnlocks(unlocks);
        gallery.syncUnlocks(unlocks, state.atmosphere);
        if (firstUnlock) {
          hud.showToast('Desbloqueaste Horas del Sol');
        }

        window.setTimeout(() => {
          if (state === targetState && targetState.isCompleted && !targetState.wasRestoredCompleted) {
            timelapse.start(performance.now());
          }
        }, 700);
      }),
      targetState.events.on('stateReset', () => {
        timelapse.stop();
        compass.clear();
        overlay.clearTrail();
        sound.setSeaAmbientActive(false);
        storage.clearProgress(targetState.artwork.id, targetState.gameMode);
        onboarding.sync(targetState, prefs.onboardingDismissed);
      }),
    ];
  };

  const updatePreferences = (partial: Partial<UserPreferences>): void => {
    prefs = { ...prefs, ...partial };
    storage.savePreferences(prefs);
    if (partial.reducedMotionOverride !== undefined) {
      state.setReducedMotionOverride(partial.reducedMotionOverride);
    }
    if (partial.highContrastNumbers !== undefined) {
      state.setHighContrastNumbers(partial.highContrastNumbers);
    }
    if (partial.muted !== undefined) {
      sound.setMuted(partial.muted);
    }
  };

  const toggleMute = (): boolean => {
    sound.unlock();
    const muted = sound.toggleMute();
    updatePreferences({ muted });
    hud.syncMuteButton(muted);
    return muted;
  };

  const triggerCompass = (): void => {
    sound.unlock();
    const found = compass.trigger(state, camera, performance.now());
    if (found) {
      sound.playCompassPing();
    } else {
      hud.showToast('No quedan regiones pendientes');
    }
  };

  const toggleResonance = (): void => {
    sound.unlock();
    flujo.toggleArmResonance();
  };

  const reframeAll = (): void => {
    state.setFocusRect(null);
    state.setFilterPaletteToView(false);
    camera.reframe();
  };

  const handleEyedropperPick = (numberId: number): void => {
    const color = state.artwork.palette.find((c) => c.numberId === numberId);
    sound.playCompassPing();
    if (color) {
      hud.showToast(`Cuentagotas · ${color.numberId} ${color.name}`);
    }
  };

  const controller = new PaintController(
    glCanvas,
    state,
    camera,
    idMap,
    overlay,
    sound,
    flujo,
    {
      onToggleMute: toggleMute,
      onTriggerCompass: triggerCompass,
      onToggleResonance: toggleResonance,
      onReframe: reframeAll,
      onEyedropperPick: handleEyedropperPick,
      isOverlayOpen: () => gallery.isOpen,
    },
  );

  let switchToken = 0;
  const switchSession = async (artworkId: string, mode: GameMode): Promise<void> => {
    const token = ++switchToken;
    loadingOverlay.hidden = false;
    saveCurrentProgress(true);
    storage.cancelPendingSave();

    try {
      const next = await createStateFor(artworkId, mode);
      if (token !== switchToken) {
        next.state.dispose();
        return;
      }

      timelapse.stop();
      compass.clear();
      flujo.dispose();
      atelier.dispose();
      state.dispose();
      overlay.clearTrail();
      sound.setSeaAmbientActive(false);

      updatePreferences({ lastArtworkId: artworkId, lastMode: mode });

      state = next.state;
      idMap = next.idMap;
      renderer.loadArtwork(state.artwork);
      camera.setArtworkAspect(state.artwork.aspectRatio);
      atelier = new AtelierMode(state);
      flujo = new FlujoMode(state, sound);
      timelapse = new TimelapseController(state, camera);
      controller.setContext(state, idMap, flujo);
      wireState(state);
      hud.attachState(state);
      hud.updateUnlocks(unlocks);
      gallery.syncUnlocks(unlocks, state.atmosphere);
      onboarding.sync(state, prefs.onboardingDismissed);
    } catch (err) {
      console.error(err);
      hud.showToast('No se pudo cargar la obra seleccionada');
    } finally {
      if (token === switchToken) {
        loadingOverlay.hidden = true;
      }
    }
  };

  const selectAtmosphere = (atmosphere: AtmosphereId): void => {
    if (!canUseAtmosphere(atmosphere)) return;
    updatePreferences({ lastAtmosphere: atmosphere });
    state.setAtmosphere(atmosphere);
    gallery.syncUnlocks(unlocks, atmosphere);
  };

  const unlockPreviewAtmospheres = (): void => {
    unlocks = { ...unlocks, previewUnlocked: true };
    storage.saveUnlocks(unlocks);
    hud.updateUnlocks(unlocks);
    gallery.syncUnlocks(unlocks, state.atmosphere);
    hud.showToast('Vista previa de Horas del Sol activada');
  };

  onboarding = new OnboardingRibbon(hudRoot, () => {
    updatePreferences({ onboardingDismissed: true });
  });

  gallery = new GalleryOverlay(hudRoot, ARTWORK_CATALOG, storage, {
    onSelectSession: (artworkId, mode) => {
      if (artworkId === state.artwork.id && mode === state.gameMode) return;
      void switchSession(artworkId, mode);
    },
    onSelectAtmosphere: selectAtmosphere,
    onUnlockPreviewAtmospheres: unlockPreviewAtmospheres,
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && gallery.isOpen) {
      gallery.close();
    }
  });

  hud = new HudController(hudRoot, glCanvas, ARTWORK_CATALOG, state, camera, unlocks, {
    onOpenGallery: () => {
      gallery.open(state, unlocks);
    },
    onSelectArtwork: (artworkId) => {
      void switchSession(artworkId, state.gameMode);
    },
    onSelectMode: (mode) => {
      if (mode === state.gameMode) return;
      void switchSession(state.artwork.id, mode);
    },
    onSelectAtmosphere: selectAtmosphere,
    onUnlockPreviewAtmospheres: unlockPreviewAtmospheres,
    onToggleMute: toggleMute,
    onTriggerCompass: triggerCompass,
    onToggleResonance: toggleResonance,
    onReframe: reframeAll,
    onReplayTimelapse: () => {
      timelapse.start(performance.now());
    },
    onSkipTimelapse: () => {
      timelapse.stop();
    },
    onExportPostcard: async () => {
      const nowMs = performance.now();
      const blob = await renderer.exportPostcardBlob(state, (nowMs - startMs) / 1000, nowMs);
      downloadBlob(blob, `${state.artwork.id}-${state.atmosphere}-postal.png`);
    },
    onResetArtwork: () => {
      state.reset();
    },
    onUpdatePreferences: updatePreferences,
  });
  hud.syncMuteButton(sound.muted);
  onboarding.sync(state, prefs.onboardingDismissed);
  wireState(state);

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
  loadingOverlay.hidden = true;

  let simTimeSec = 0;

  const frame = (nowMs: number): void => {
    const rawDtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    flujo.update(rawDtSec, nowMs);
    const timeScale = flujo.getTimeScale(nowMs);
    simTimeSec += rawDtSec * timeScale;

    timelapse.update(nowMs);
    camera.update(rawDtSec, state.reducedMotion);

    const ripple = flujo.getRippleState(nowMs);
    renderer.render(state, camera, controller.pointerUv, simTimeSec, nowMs, ripple);
    ambient.render(state, camera, controller.pointerNorm, simTimeSec);
    overlay.render(state, camera, compass, controller.pointerUv, nowMs);
    hud.updateViewportIndicator(camera.getVisibleArtworkRect());

    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => {
    saveCurrentProgress(true);
    timelapse.stop();
    flujo.dispose();
    atelier.dispose();
    state.dispose();
    sound.dispose();
    renderer.dispose();
  });
}

void bootstrap().catch((error: unknown) => {
  const message =
    error instanceof Error
      ? error.message
      : 'Ocurrió un error inesperado al inicializar WebGL2.';
  showFatalError(message);
  console.error(error);
});
