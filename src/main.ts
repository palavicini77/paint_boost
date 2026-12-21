import './ui/styles.css';

import { ARTWORK_CATALOG, getArtworkSummary } from './artworks/catalog';
import { SoundEngine } from './audio/soundEngine';
import { PaintState } from './core/state';
import { StorageService } from './core/storage';
import type {
  AtmosphereId,
  DifficultyLevel,
  PaintingTechnique,
  UiTheme,
  UserPreferences,
} from './core/types';
import { AmbientOverlay } from './engine/ambientOverlay';
import { Camera2D } from './engine/camera';
import { CompassGuide } from './engine/compass';
import { RegionIdMap } from './engine/idMap';
import { NumbersOverlay } from './engine/numbersOverlay';
import { PaintController } from './engine/painter';
import { WebGL2PaintRenderer } from './engine/renderer';
import { TimelapseController } from './engine/timelapse';
import { getDifficulty } from './materials/difficulties';
import { getTechnique, hasUnlockedBonusTechniques, isTechniqueUnlocked } from './materials/techniques';
import type { DioramaSessionHandle } from './diorama/types';
import { AtelierMode } from './modes/atelierMode';
import { HomeScreen, type HomeTab } from './ui/homeScreen';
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
  overlay.hidden = true;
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

  const initialSummary = getArtworkSummary(prefs.lastArtworkId);
  if (initialSummary.id !== prefs.lastArtworkId) {
    prefs = { ...prefs, lastArtworkId: initialSummary.id };
  }
  if (!isTechniqueUnlocked(prefs.lastArtworkId, prefs.lastTechnique, unlocks)) {
    prefs = { ...prefs, lastTechnique: 'watercolor' };
  }

  const canUseAtmosphere = (atm: AtmosphereId): boolean =>
    atm === 'noon' || unlocks.sunHoursUnlocked || unlocks.previewUnlocked;
  if (!canUseAtmosphere(prefs.lastAtmosphere)) {
    prefs = { ...prefs, lastAtmosphere: 'noon' };
  }
  document.documentElement.dataset.theme = prefs.uiTheme;

  const sound = new SoundEngine();
  sound.setMuted(prefs.muted);
  sound.setAmbientMusicEnabled(prefs.ambientMusic);

  const ambient = new AmbientOverlay(ambientCanvas);
  const overlay = new NumbersOverlay(numbersCanvas);
  const compass = new CompassGuide();

  // Estado perezoso: se inicializa WebGL2 y la obra solo cuando el usuario pulsa "Pintar" / "Continuar".
  let state: PaintState | null = null;
  let idMap: RegionIdMap | null = null;
  let camera: Camera2D | null = null;
  let renderer: WebGL2PaintRenderer | null = null;
  let atelier: AtelierMode | null = null;
  let timelapse: TimelapseController | null = null;
  let controller: PaintController | null = null;
  let hud: HudController | null = null;
  let onboarding: OnboardingRibbon | null = null;
  let dioramaSession: DioramaSessionHandle | null = null;
  let activeMode: '2d' | '3d' | 'none' = 'none';
  let homeScreen: HomeScreen;
  let stateUnsubs: Array<() => void> = [];

  const set2dLayerVisible = (visible: boolean): void => {
    glCanvas.hidden = !visible;
    ambientCanvas.hidden = !visible;
    numbersCanvas.hidden = !visible;
    hudRoot.hidden = !visible;
  };
  set2dLayerVisible(false);

  const startMs = performance.now();
  let lastMs = startMs;
  let simTimeSec = 0;
  let isFirstResize = true;
  let switchToken = 0;

  const saveCurrentProgress = (immediate = false): void => {
    if (!state) return;
    const snapshot = {
      version: 3 as const,
      artworkId: state.artwork.id,
      difficulty: state.artwork.difficulty,
      technique: state.technique,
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

  const handleResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (camera) {
      camera.setViewport(width, height, isFirstResize);
      isFirstResize = false;
    }
    if (renderer) renderer.resize(width, height);
    ambient.resize(width, height);
    overlay.resize(width, height);
    dioramaSession?.resize();
  };

  const updatePreferences = (partial: Partial<UserPreferences>): void => {
    prefs = { ...prefs, ...partial };
    storage.savePreferences(prefs);
    if (state) {
      if (partial.reducedMotionOverride !== undefined) {
        state.setReducedMotionOverride(partial.reducedMotionOverride);
      }
      if (partial.highContrastNumbers !== undefined) {
        state.setHighContrastNumbers(partial.highContrastNumbers);
      }
    }
    if (partial.muted !== undefined) {
      sound.setMuted(partial.muted);
    }
    if (partial.uiTheme !== undefined) {
      document.documentElement.dataset.theme = partial.uiTheme;
    }
    if (partial.ambientMusic !== undefined) {
      sound.unlock();
      sound.setAmbientMusicEnabled(partial.ambientMusic);
    }
    hud?.syncPreferences(prefs);
    dioramaSession?.syncPreferences(prefs);
    homeScreen.syncState(unlocks, prefs, state, activeMode);
  };

  const exportBackup = (): void => {
    saveCurrentProgress(true);
    dioramaSession?.flushSave();
    const json = storage.exportBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const dateTag = new Date().toISOString().slice(0, 10);
    downloadBlob(blob, `paint-boost-respaldo-${dateTag}.json`);
    hud?.showToast('Respaldo descargado (.json)');
  };

  const importBackup = (file: File): void => {
    void file
      .text()
      .then((raw) => {
        const result = storage.importBackupJson(raw);
        prefs = storage.loadPreferences();
        unlocks = storage.loadUnlocks();
        document.documentElement.dataset.theme = prefs.uiTheme;
        sound.setMuted(prefs.muted);
        sound.setAmbientMusicEnabled(prefs.ambientMusic);
        hud?.updateUnlocks(unlocks);
        hud?.syncPreferences(prefs);
        dioramaSession?.syncUnlocks(unlocks);
        dioramaSession?.syncPreferences(prefs);
        homeScreen.syncState(unlocks, prefs, state, activeMode);
        hud?.showToast(
          `Respaldo importado · ${result.importedSessions} lienzos y ★ ${result.restoredStars}`,
        );
        if (state && activeMode === '2d' && !homeScreen.isOpen) {
          void enterCanvasSession(state.artwork.id, state.artwork.difficulty, state.technique, true);
        }
      })
      .catch((err) => {
        console.error(err);
        hud?.showToast('Archivo de respaldo no válido');
      });
  };

  const toggleMute = (): boolean => {
    sound.unlock();
    const muted = sound.toggleMute();
    updatePreferences({ muted });
    hud?.syncMuteButton(muted);
    dioramaSession?.syncMute(muted);
    return muted;
  };

  const toggleTheme = (): UiTheme => {
    const next: UiTheme = prefs.uiTheme === 'dark' ? 'light' : 'dark';
    updatePreferences({ uiTheme: next });
    return next;
  };

  const selectAtmosphere = (atmosphere: AtmosphereId): void => {
    if (!canUseAtmosphere(atmosphere)) return;
    updatePreferences({ lastAtmosphere: atmosphere });
    state?.setAtmosphere(atmosphere);
    homeScreen.syncState(unlocks, prefs, state, activeMode);
  };

  const unlockPreviewAtmospheres = (): void => {
    unlocks = { ...unlocks, previewUnlocked: true };
    storage.saveUnlocks(unlocks);
    hud?.updateUnlocks(unlocks);
    dioramaSession?.syncUnlocks(unlocks);
    homeScreen.syncState(unlocks, prefs, state, activeMode);
    hud?.showToast('Vista previa de Luz del cuadro activada');
  };

  const triggerCompass = (): void => {
    if (!state || !camera) return;
    sound.unlock();
    const found = compass.trigger(state, camera, performance.now());
    if (found) {
      sound.playCompassPing();
    } else {
      hud?.showToast('No quedan regiones pendientes');
    }
  };

  const nextVisibleColor = (): void => {
    if (!state || !camera) return;
    sound.unlock();
    const rect = state.focusRect ?? camera.getVisibleArtworkRect();
    const next = state.findNextVisibleUnpaintedNumber(rect, state.activeNumberId);
    if (next !== null) {
      state.setActiveNumber(next);
      state.setToolMode('paint');
    } else {
      hud?.showToast('No quedan colores pendientes');
    }
  };

  const reframeAll = (): void => {
    if (!state || !camera) return;
    state.setFocusRect(null);
    state.setFilterPaletteToView(false);
    camera.reframe();
  };

  const handleEyedropperPick = (numberId: number): void => {
    if (!state) return;
    const color = state.artwork.palette.find((c) => c.numberId === numberId);
    sound.playCompassPing();
    if (color) {
      hud?.showToast(`Cuentagotas · ${color.numberId} ${color.name}`);
    }
  };

  const openMenu = (tab: HomeTab): void => {
    saveCurrentProgress(true);
    dioramaSession?.flushSave();
    dioramaSession?.pause();
    set2dLayerVisible(false);
    homeScreen.open({ activeState: state, activeMode, unlocks, prefs, tab });
  };

  const enterDioramaSession = async (dioramaId: string): Promise<void> => {
    saveCurrentProgress(true);
    sound.setSeaAmbientActive(false);
    set2dLayerVisible(false);

    if (dioramaSession && dioramaSession.dioramaId === dioramaId) {
      activeMode = '3d';
      homeScreen.close();
      dioramaSession.syncUnlocks(unlocks);
      dioramaSession.syncPreferences(prefs);
      dioramaSession.resume();
      return;
    }

    loadingOverlay.hidden = false;
    const loadingCard = loadingOverlay.querySelector('.loading-card');
    if (loadingCard) loadingCard.textContent = 'Preparando maqueta 3D...';

    try {
      const { createDioramaSession } = await import('./diorama/dioramaSession');
      if (dioramaSession) {
        dioramaSession.dispose();
        dioramaSession = null;
      }

      dioramaSession = createDioramaSession({
        container: app,
        dioramaId,
        storage,
        sound,
        prefs,
        unlocks,
        callbacks: {
          onExitToMenu: (tab) => openMenu(tab),
          onToggleMute: toggleMute,
          onToggleTheme: toggleTheme,
          onSelectAtmosphere: selectAtmosphere,
          onUnlockPreviewAtmospheres: unlockPreviewAtmospheres,
          onUpdatePreferences: updatePreferences,
          onExportBackup: exportBackup,
          onImportBackup: importBackup,
          onDioramaCompleted: (completedId, _title, firstTime) => {
            const set = new Set(unlocks.completedDioramaIds);
            set.add(completedId);
            unlocks = {
              ...unlocks,
              completedDioramaIds: [...set],
              sunHoursUnlocked: true,
            };
            storage.saveUnlocks(unlocks);
            hud?.updateUnlocks(unlocks);
            dioramaSession?.syncUnlocks(unlocks);
            homeScreen.syncState(unlocks, prefs, state, activeMode);
            if (firstTime) {
              hud?.showToast('¡Maqueta 3D registrada en Logros!');
            }
          },
        },
      });

      activeMode = '3d';
      homeScreen.close();
      homeScreen.syncState(unlocks, prefs, state, activeMode);
      dioramaSession.resume();
    } catch (err) {
      console.error(err);
      showFatalError(
        err instanceof Error ? err.message : 'No se pudo cargar la maqueta 3D.',
      );
    } finally {
      if (loadingCard) loadingCard.textContent = 'Preparando lienzo...';
      loadingOverlay.hidden = true;
    }
  };

  const wireState = (targetState: PaintState): void => {
    for (const unsub of stateUnsubs) unsub();
    stateUnsubs = [
      targetState.events.on('regionPainted', ({ materialId, areaNorm, originU, originV, colorHex }) => {
        sound.playTechniquePaint(targetState.technique, materialId, areaNorm);
        ambient.spawnPaintBurst(
          originU,
          originV,
          colorHex,
          targetState.technique,
          performance.now(),
          targetState.reducedMotion,
        );
        onboarding?.sync(targetState, prefs.onboardingDismissed);
        saveCurrentProgress(false);
      }),
      targetState.events.on('activeNumberChanged', () => {
        sound.playUiTick();
        saveCurrentProgress(false);
      }),
      targetState.events.on('zoneCompleted', ({ label, rect }) => {
        if (targetState.isCompleted) return;
        sound.playZoneComplete();
        ambient.triggerZoneFlash(rect, performance.now());
        hud?.showToast(`${label} completada · 100%`);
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

        const artId = targetState.artwork.id;
        const hadBonusBefore = hasUnlockedBonusTechniques(artId, unlocks);
        const firstSunUnlock = !unlocks.sunHoursUnlocked;

        const completedArtSet = new Set(unlocks.completedArtworkIds);
        completedArtSet.add(artId);

        const completedDifficulties = { ...unlocks.completedDifficulties };
        const diffSet = new Set<DifficultyLevel>(completedDifficulties[artId] ?? []);
        diffSet.add(targetState.artwork.difficulty);
        completedDifficulties[artId] = [...diffSet].sort((a, b) => a - b);

        const completedTechniques = { ...unlocks.completedTechniques };
        const techSet = new Set<PaintingTechnique>(completedTechniques[artId] ?? []);
        techSet.add(targetState.technique);
        completedTechniques[artId] = [...techSet];

        unlocks = {
          version: 2,
          completedArtworkIds: [...completedArtSet],
          completedDioramaIds: unlocks.completedDioramaIds,
          completedDifficulties,
          completedTechniques,
          sunHoursUnlocked: true,
          previewUnlocked: unlocks.previewUnlocked,
        };
        storage.saveUnlocks(unlocks);
        hud?.updateUnlocks(unlocks);
        dioramaSession?.syncUnlocks(unlocks);
        homeScreen.syncState(unlocks, prefs, state, activeMode);

        const unlockedBonusNow = !hadBonusBefore && hasUnlockedBonusTechniques(artId, unlocks);
        if (unlockedBonusNow) {
          hud?.showToast(
            `¡Desbloqueaste Pastel Negro y Puntillismo en "${targetState.artwork.title}"!`,
          );
        } else if (firstSunUnlock) {
          hud?.showToast('¡Desbloqueaste Horas del Sol y tu primera estrella!');
        } else {
          hud?.showToast(
            `★ Nv. ${targetState.artwork.difficulty} y ${getTechnique(targetState.technique).shortName} registrados en Logros`,
          );
        }

        window.setTimeout(() => {
          if (state === targetState && targetState.isCompleted && !targetState.wasRestoredCompleted) {
            timelapse?.start(performance.now());
          }
        }, 700);
      }),
      targetState.events.on('stateReset', () => {
        timelapse?.stop();
        compass.clear();
        overlay.clearTrail();
        ambient.clearEffects();
        sound.setSeaAmbientActive(false);
        storage.clearProgress(
          targetState.artwork.id,
          targetState.artwork.difficulty,
          targetState.technique,
        );
        onboarding?.sync(targetState, prefs.onboardingDismissed);
      }),
    ];
  };

  const createStateFor = async (
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
  ): Promise<{ state: PaintState; idMap: RegionIdMap }> => {
    const summary = getArtworkSummary(artworkId);
    const artwork = await summary.load(difficulty);
    const safeTech = isTechniqueUnlocked(artwork.id, technique, unlocks)
      ? technique
      : 'watercolor';

    const nextState = new PaintState(artwork, {
      technique: safeTech,
      atmosphere: prefs.lastAtmosphere,
      reducedMotionOverride: prefs.reducedMotionOverride,
      highContrastNumbers: prefs.highContrastNumbers,
    });

    const saved = storage.loadProgress(artwork.id, difficulty, safeTech);
    if (saved && saved.strokes.length > 0) {
      nextState.restoreFromStrokes(saved.strokes, saved.activeNumberId);
      if (nextState.isAmbientAwake('sea')) {
        sound.setSeaAmbientActive(true);
      }
    }

    const nextIdMap = new RegionIdMap(artwork);
    return { state: nextState, idMap: nextIdMap };
  };

  const enterCanvasSession = async (
    artworkId: string,
    difficulty: DifficultyLevel,
    technique: PaintingTechnique,
    forceReload = false,
  ): Promise<void> => {
    const safeTech = isTechniqueUnlocked(artworkId, technique, unlocks)
      ? technique
      : 'watercolor';

    // Si ya es el lienzo cargado en memoria, simplemente volver al instante.
    if (
      !forceReload &&
      state &&
      state.artwork.id === artworkId &&
      state.artwork.difficulty === difficulty &&
      state.technique === safeTech
    ) {
      dioramaSession?.pause();
      activeMode = '2d';
      set2dLayerVisible(true);
      homeScreen.close();
      handleResize();
      return;
    }

    const token = ++switchToken;
    loadingOverlay.hidden = false;
    saveCurrentProgress(true);
    storage.cancelPendingSave();

    try {
      const next = await createStateFor(artworkId, difficulty, safeTech);
      if (token !== switchToken) {
        next.state.dispose();
        return;
      }

      if (state) {
        timelapse?.stop();
        compass.clear();
        atelier?.dispose();
        state.dispose();
        overlay.clearTrail();
        sound.setSeaAmbientActive(false);
      }

      updatePreferences({
        lastArtworkId: artworkId,
        lastDifficulty: difficulty,
        lastTechnique: safeTech,
      });

      state = next.state;
      idMap = next.idMap;

      if (!camera || !renderer || !hud || !controller || !onboarding) {
        camera = new Camera2D(state.artwork.aspectRatio);
        camera.setMaxRelativeZoom(getDifficulty(state.artwork.difficulty).maxRelativeZoom);
        renderer = new WebGL2PaintRenderer(glCanvas, state.artwork);
        atelier = new AtelierMode(state, () => camera?.getVisibleArtworkRect() ?? { minU: 0, minV: 0, maxU: 1, maxV: 1 });
        timelapse = new TimelapseController(state, camera);

        controller = new PaintController(
          glCanvas,
          state,
          camera,
          idMap,
          overlay,
          sound,
          {
            onToggleMute: toggleMute,
            onTriggerCompass: triggerCompass,
            onNextVisibleColor: nextVisibleColor,
            onReframe: reframeAll,
            onEyedropperPick: handleEyedropperPick,
            isOverlayOpen: () => homeScreen.isOpen,
          },
        );

        onboarding = new OnboardingRibbon(hudRoot, () => {
          updatePreferences({ onboardingDismissed: true });
        });

        hud = new HudController(hudRoot, glCanvas, ARTWORK_CATALOG, state, camera, unlocks, {
          onOpenHome: () => openMenu('collection'),
          onOpenAchievements: () => openMenu('achievements'),
          onSelectArtwork: (id) => {
            if (!state) return;
            void enterCanvasSession(id, state.artwork.difficulty, state.technique);
          },
          onSelectDifficulty: (diff) => {
            if (!state || diff === state.artwork.difficulty) return;
            void enterCanvasSession(state.artwork.id, diff, state.technique);
          },
          onSelectTechnique: (tech) => {
            if (!state || tech === state.technique) return;
            if (!isTechniqueUnlocked(state.artwork.id, tech, unlocks)) {
              hud?.showToast('Completa las 4 técnicas base en esta obra para desbloquearla');
              return;
            }
            void enterCanvasSession(state.artwork.id, state.artwork.difficulty, tech);
          },
          onSelectAtmosphere: selectAtmosphere,
          onUnlockPreviewAtmospheres: unlockPreviewAtmospheres,
          onToggleMute: toggleMute,
          onTriggerCompass: triggerCompass,
          onNextVisibleColor: nextVisibleColor,
          onReframe: reframeAll,
          onReplayTimelapse: () => timelapse?.start(performance.now()),
          onSkipTimelapse: () => timelapse?.stop(),
          onExportPostcard: async () => {
            if (!state || !renderer) throw new Error('Lienzo no inicializado');
            const nowMs = performance.now();
            const blob = await renderer.exportPostcardBlob(state, (nowMs - startMs) / 1000, nowMs);
            downloadBlob(
              blob,
              `${state.artwork.id}-nv${state.artwork.difficulty}-${state.technique}-${state.atmosphere}-postal.png`,
            );
          },
          onResetArtwork: () => state?.reset(),
          onUpdatePreferences: updatePreferences,
          onExportBackup: exportBackup,
          onImportBackup: importBackup,
        });
        hud.syncPreferences(prefs);
      } else {
        renderer.loadArtwork(state.artwork);
        camera.setMaxRelativeZoom(getDifficulty(state.artwork.difficulty).maxRelativeZoom);
        camera.setArtworkAspect(state.artwork.aspectRatio);
        atelier = new AtelierMode(state, () => camera?.getVisibleArtworkRect() ?? { minU: 0, minV: 0, maxU: 1, maxV: 1 });
        timelapse = new TimelapseController(state, camera);
        controller.setContext(state, idMap);
        hud.attachState(state);
        hud.updateUnlocks(unlocks);
        hud.syncPreferences(prefs);
      }

      wireState(state);
      dioramaSession?.pause();
      activeMode = '2d';
      set2dLayerVisible(true);
      homeScreen.close();
      homeScreen.syncState(unlocks, prefs, state, activeMode);
      onboarding.sync(state, prefs.onboardingDismissed);
      handleResize();
    } catch (err) {
      console.error(err);
      showFatalError(
        err instanceof Error ? err.message : 'No se pudo cargar la obra seleccionada.',
      );
    } finally {
      if (token === switchToken) {
        loadingOverlay.hidden = true;
      }
    }
  };

  // Montar la pantalla inicial inmediatamente (0 descargas pesadas al abrir).
  homeScreen = new HomeScreen(app, ARTWORK_CATALOG, storage, {
    onStartSession: (artworkId, difficulty, technique) => {
      sound.unlock();
      void enterCanvasSession(artworkId, difficulty, technique);
    },
    onStartDiorama: (dioramaId) => {
      sound.unlock();
      void enterDioramaSession(dioramaId);
    },
    onResumeActiveCanvas: () => {
      sound.unlock();
      if (activeMode === '3d' && dioramaSession) {
        set2dLayerVisible(false);
        homeScreen.close();
        dioramaSession.resume();
        return;
      }
      if (state) {
        activeMode = '2d';
        dioramaSession?.pause();
        set2dLayerVisible(true);
        homeScreen.close();
        handleResize();
      }
    },
    onToggleTheme: toggleTheme,
    onToggleMute: toggleMute,
    onUpdatePreferences: updatePreferences,
    onExportBackup: exportBackup,
    onImportBackup: importBackup,
  });

  homeScreen.open({ activeState: null, activeMode: 'none', unlocks, prefs, tab: 'home' });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && homeScreen.isOpen) {
      homeScreen.handleEscape();
    }
  });

  window.addEventListener('resize', handleResize);

  const frame = (nowMs: number): void => {
    const rawDtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    if (!homeScreen.isOpen && activeMode === '2d' && state && camera && renderer) {
      simTimeSec += rawDtSec;
      timelapse?.update(nowMs);
      camera.update(rawDtSec, state.reducedMotion);

      renderer.render(state, camera, controller?.pointerUv ?? [0.5, 0.5], simTimeSec, nowMs, prefs.uiTheme);
      ambient.render(state, camera, controller?.pointerNorm ?? [0.5, 0.5], simTimeSec, nowMs);
      overlay.render(state, camera, compass, nowMs);
      hud?.updateViewportIndicator(camera.getVisibleArtworkRect());
    }

    window.requestAnimationFrame(frame);
  };

  window.requestAnimationFrame(frame);

  window.addEventListener('beforeunload', () => {
    saveCurrentProgress(true);
    dioramaSession?.dispose();
    timelapse?.stop();
    atelier?.dispose();
    state?.dispose();
    sound.dispose();
    renderer?.dispose();
  });
}

void bootstrap().catch((error: unknown) => {
  const message =
    error instanceof Error
      ? error.message
      : 'Ocurrió un error inesperado al inicializar Paint Boost.';
  showFatalError(message);
  console.error(error);
});
