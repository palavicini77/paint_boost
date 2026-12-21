import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import { buildTerrazaEgeoAssembly } from './builders/terrazaEgeo';
import { getDioramaSummary } from './catalog';
import { DioramaCameraController } from './dioramaCamera';
import { DioramaHud } from './dioramaHud';
import { DioramaAssemblyState } from './dioramaState';
import {
  DIORAMA_ATMOSPHERES,
  buildGhostFromGroup,
  createGhostEdgeMaterial,
  createGhostMaterial,
  createMagnetEdgeMaterial,
  createMagnetMaterial,
  createMisalignedEdgeMaterial,
  createMisalignedMaterial,
  type GhostBundle,
} from './materials';
import { generatePieceThumbnails } from './thumbnailRenderer';
import type {
  AssemblyPieceDef,
  BuiltAssemblyDiorama,
  DioramaSessionHandle,
  DioramaSessionOptions,
} from './types';
import type { AtmosphereId } from '../core/types';

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function getEnvironmentIntensity(atmosphereId: AtmosphereId): number {
  switch (atmosphereId) {
    case 'noon':
      return 0.78;
    case 'sunset':
      return 0.58;
    case 'dawn':
      return 0.68;
    case 'night':
      return 0.24;
  }
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface DropAnimation {
  pieceId: string;
  startMs: number;
  durationMs: number;
}

/**
 * Sesión aislada y diferida del modo constructivo "Maquetas 3D"
 * (inspirado en Pocket World 3D / Pocket World: New Journey).
 */
export function createDioramaSession(options: DioramaSessionOptions): DioramaSessionHandle {
  const { container, dioramaId, storage, sound, callbacks } = options;
  const summary = getDioramaSummary(dioramaId);

  let currentUnlocks = options.unlocks;
  const viewport = document.createElement('div');
  viewport.className = 'diorama-viewport';
  container.append(viewport);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = 'diorama-canvas';
  viewport.append(renderer.domElement);

  const built: BuiltAssemblyDiorama = buildTerrazaEgeoAssembly();

  // Iluminación de entorno real (IBL) para reflejos en cúpulas, mar, cerámica y latón
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  pmrem.dispose();

  // Capturar miniaturas 3D isométricas reales (256×256) con IBL
  const thumbnails = generatePieceThumbnails(renderer, built.pieces, envTarget.texture);

  const scene = new THREE.Scene();
  scene.environment = envTarget.texture;
  scene.environmentIntensity = getEnvironmentIntensity(options.prefs.lastAtmosphere);
  const initialAtm = DIORAMA_ATMOSPHERES[options.prefs.lastAtmosphere] ?? DIORAMA_ATMOSPHERES.noon;
  scene.fog = new THREE.Fog(initialAtm.fogHex, initialAtm.fogNear, initialAtm.fogFar);

  const hemiLight = new THREE.HemisphereLight(
    initialAtm.hemiSkyColor,
    initialAtm.hemiGroundColor,
    initialAtm.hemiIntensity,
  );
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(initialAtm.ambientColor, initialAtm.ambientIntensity);
  scene.add(ambientLight);

  const sunLight = new THREE.DirectionalLight(initialAtm.sunColor, initialAtm.sunIntensity);
  sunLight.position.set(initialAtm.sunPosition[0], initialAtm.sunPosition[1], initialAtm.sunPosition[2]);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 42;
  const shadowSpan = 10.5;
  sunLight.shadow.camera.left = -shadowSpan;
  sunLight.shadow.camera.right = shadowSpan;
  sunLight.shadow.camera.top = shadowSpan;
  sunLight.shadow.camera.bottom = -shadowSpan;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);

  const fillLight = new THREE.DirectionalLight(initialAtm.fillLightColor, initialAtm.fillLightIntensity);
  fillLight.position.set(-10, 6, -8);
  scene.add(fillLight);

  scene.add(built.root);

  // Materiales guía de encaje (relleno sutil + contorno luminoso)
  const ghostMat = createGhostMaterial();
  const ghostEdgeMat = createGhostEdgeMaterial();
  const magnetMat = createMagnetMaterial();
  const magnetEdgeMat = createMagnetEdgeMaterial();
  const misalignedMat = createMisalignedMaterial();
  const misalignedEdgeMat = createMisalignedEdgeMaterial();

  // Instanciar los meshes reales (ocultos hasta que se colocan) y sus fantasmas/hit-boxes
  const pieceGroups = new Map<string, THREE.Group>();
  const ghostBundles = new Map<string, GhostBundle>();
  const hitBoxes: THREE.Mesh[] = [];
  const hitBoxById = new Map<string, THREE.Mesh>();
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const pieceAnchorById = new Map<string, THREE.Vector3>();

  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3();

  for (const def of built.pieces) {
    const group = def.buildMesh();
    group.position.set(def.targetPosition[0], def.targetPosition[1], def.targetPosition[2]);
    group.rotation.y = def.targetRotationY;
    group.visible = false;
    built.root.add(group);
    pieceGroups.set(def.id, group);

    const ghost = buildGhostFromGroup(group, ghostMat, ghostEdgeMat);
    ghost.root.visible = false;
    built.root.add(ghost.root);
    ghostBundles.set(def.id, ghost);

    // Hit-box generosa para que el encaje sea cómodo tanto en ratón como en táctil
    tmpBox.setFromObject(group);
    tmpBox.getSize(tmpSize);
    tmpBox.getCenter(tmpCenter);
    const pad = 0.42;
    const hitGeo = new THREE.BoxGeometry(
      Math.max(0.95, tmpSize.x + pad),
      Math.max(0.75, tmpSize.y + pad),
      Math.max(0.95, tmpSize.z + pad),
    );
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.copy(tmpCenter);
    hitMesh.userData.pieceId = def.id;
    built.root.add(hitMesh);
    hitBoxes.push(hitMesh);
    hitBoxById.set(def.id, hitMesh);

    const anchor = new THREE.Vector3(
      def.targetPosition[0] + (def.anchorOffset?.[0] ?? 0),
      def.targetPosition[1] + (def.anchorOffset?.[1] ?? 0),
      def.targetPosition[2] + (def.anchorOffset?.[2] ?? 0),
    );
    pieceAnchorById.set(def.id, anchor);
  }

  // Vista previa flotante durante arrastre desde la bandeja
  let floatingPreview: THREE.Group | null = null;
  let floatingGroupKey: string | null = null;
  let isDraggingFromTray = false;
  let dragSnappedPieceId: string | null = null;
  let hoveredSocketId: string | null = null;
  let compassHintPieceId: string | null = null;
  let compassHintUntilMs = 0;
  let lastWrongToastMs = 0;

  // Animaciones de caída elástica y partículas
  const dropAnims = new Map<string, DropAnimation>();
  const burstParticles: BurstParticle[] = [];
  const particleGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  const particleMat = new THREE.MeshStandardMaterial({
    color: '#FFE08A',
    emissive: '#FFB942',
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  const spawnSnapBurst = (pos: THREE.Vector3, count = 14): void => {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(particleGeo, particleMat);
      mesh.position.copy(pos);
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const speed = 1.4 + Math.random() * 2.1;
      const vel = new THREE.Vector3(
        Math.cos(angle) * speed,
        1.8 + Math.random() * 2.2,
        Math.sin(angle) * speed,
      );
      scene.add(mesh);
      burstParticles.push({ mesh, vel, life: 0, maxLife: 0.48 + Math.random() * 0.25 });
    }
  };

  // Estado y cámara
  const state = new DioramaAssemblyState(built, {
    atmosphere: options.prefs.lastAtmosphere,
    reducedMotionOverride: options.prefs.reducedMotionOverride,
  });

  const saved = storage.loadDioramaProgress(summary.id);
  if (saved && saved.placements.length > 0) {
    state.restoreFromProgress(saved);
    for (const id of state.placedIds) {
      const g = pieceGroups.get(id);
      if (g) g.visible = true;
    }
    if (state.awakeKeys.has('sea')) {
      sound.setSeaAmbientActive(true);
    }
  }

  const cameraCtrl = new DioramaCameraController(
    viewport.clientWidth / Math.max(1, viewport.clientHeight),
  );

  const flushSave = (immediate = false): void => {
    const payload = {
      version: 2 as const,
      dioramaId: summary.id,
      placements: state.placements,
      difficultyMode: state.difficultyMode,
      completed: state.isCompleted,
      updatedAt: Date.now(),
    };
    if (immediate) {
      storage.saveDioramaProgress(payload);
    } else {
      storage.scheduleSaveDioramaProgress(payload, 250);
    }
  };

  const applyAtmosphere = (atmosphereId: AtmosphereId): void => {
    const preset = DIORAMA_ATMOSPHERES[atmosphereId] ?? DIORAMA_ATMOSPHERES.noon;
    viewport.style.background = `linear-gradient(180deg, ${preset.skyTopHex} 0%, ${preset.skyBottomHex} 100%)`;
    scene.fog = new THREE.Fog(preset.fogHex, preset.fogNear, preset.fogFar);
    hemiLight.color.set(preset.hemiSkyColor);
    hemiLight.groundColor.set(preset.hemiGroundColor);
    hemiLight.intensity = preset.hemiIntensity;
    ambientLight.color.set(preset.ambientColor);
    ambientLight.intensity = preset.ambientIntensity;
    sunLight.color.set(preset.sunColor);
    sunLight.intensity = preset.sunIntensity;
    sunLight.position.set(preset.sunPosition[0], preset.sunPosition[1], preset.sunPosition[2]);
    fillLight.color.set(preset.fillLightColor);
    fillLight.intensity = preset.fillLightIntensity;
    built.pedestalMaterial.color.set(preset.pedestalHex);
    built.lanternGlowMaterial.emissiveIntensity = preset.lanternEmissiveIntensity;
    scene.environmentIntensity = getEnvironmentIntensity(atmosphereId);
  };
  applyAtmosphere(state.atmosphere);

  // Timelapse constructivo (~9 s)
  let timelapseActive = false;
  let timelapseStartMs = 0;
  let timelapseLastRevealed = 0;
  const TIMELAPSE_DURATION_MS = 9000;

  const startTimelapse = (): void => {
    if (state.placements.length === 0) return;
    timelapseActive = true;
    timelapseStartMs = performance.now();
    timelapseLastRevealed = 0;
    dropAnims.clear();
    for (const g of pieceGroups.values()) g.visible = false;
    hud.setTimelapseActive(true, 0);
  };

  const stopTimelapse = (): void => {
    if (!timelapseActive) return;
    timelapseActive = false;
    dropAnims.clear();
    for (const def of built.pieces) {
      const g = pieceGroups.get(def.id);
      if (!g) continue;
      g.visible = state.isPlaced(def.id);
      g.position.set(def.targetPosition[0], def.targetPosition[1], def.targetPosition[2]);
      g.scale.setScalar(1);
    }
    hud.setTimelapseActive(false, 1);
  };

  const clearFloatingPreview = (): void => {
    if (floatingPreview) {
      scene.remove(floatingPreview);
      floatingPreview = null;
      floatingGroupKey = null;
    }
  };

  const ensureFloatingPreview = (groupKey: string): THREE.Group | null => {
    if (floatingPreview && floatingGroupKey === groupKey) return floatingPreview;
    clearFloatingPreview();
    const def = state.getPendingPiecesForGroup(groupKey)[0];
    if (!def) return null;
    const mesh = def.buildMesh();
    mesh.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    scene.add(mesh);
    floatingPreview = mesh;
    floatingGroupKey = groupKey;
    return mesh;
  };

  const triggerCompass = (): void => {
    sound.unlock();
    const pending =
      (state.selectedGroupKey ? state.getPendingPiecesForGroup(state.selectedGroupKey)[0] : null) ??
      state.getCurrentStagePendingPieces()[0] ??
      null;
    if (!pending) {
      hud.showToast('No quedan piezas pendientes');
      return;
    }
    if (state.selectedGroupKey !== pending.groupKey) {
      state.selectGroupKey(pending.groupKey);
    }
    const anchor = pieceAnchorById.get(pending.id) ?? new THREE.Vector3(...pending.targetPosition);
    cameraCtrl.focusOnPoint(
      anchor,
      new THREE.Vector3(...pending.idealViewDir),
      pending.focusDistance,
    );
    compassHintPieceId = pending.id;
    compassHintUntilMs = performance.now() + 3800;
    sound.playCompassPing();
    hud.showToast(`Encaje · ${pending.name}`);
  };

  const exportPostcard = async (): Promise<void> => {
    renderer.render(scene, cameraCtrl.camera);
    const outCanvas = document.createElement('canvas');
    outCanvas.width = renderer.domElement.width;
    outCanvas.height = renderer.domElement.height;
    const ctx = outCanvas.getContext('2d');
    if (ctx) {
      const preset = DIORAMA_ATMOSPHERES[state.atmosphere] ?? DIORAMA_ATMOSPHERES.noon;
      const grad = ctx.createLinearGradient(0, 0, 0, outCanvas.height);
      grad.addColorStop(0, preset.skyTopHex);
      grad.addColorStop(1, preset.skyBottomHex);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
      ctx.drawImage(renderer.domElement, 0, 0);
    }
    await new Promise<void>((resolve) => {
      outCanvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `${summary.id}-${state.atmosphere}-maqueta-postal.png`;
          document.body.append(link);
          link.click();
          link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          hud.showToast('Postal 3D descargada');
        }
        resolve();
      }, 'image/png');
    });
  };

  // Raycasting de sockets (prioriza los encajes compatibles con la pieza elegida)
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.4);
  const dragPoint = new THREE.Vector3();

  const pickBestSocket = (clientX: number, clientY: number): AssemblyPieceDef | null => {
    const selKey = state.selectedGroupKey;
    if (!selKey || state.isCompleted) return null;

    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, cameraCtrl.camera);

    const pending = state.getPendingPiecesForGroup(selKey);
    const matchingBoxes: THREE.Object3D[] = [];
    for (const p of pending) {
      const box = hitBoxById.get(p.id);
      if (box) matchingBoxes.push(box);
    }

    const hits = raycaster.intersectObjects(matchingBoxes, false);
    if (hits.length > 0) {
      const id = hits[0]!.object.userData.pieceId as string | undefined;
      return id ? built.pieceById.get(id) ?? null : null;
    }

    // Imán extra por proximidad en pantalla (se siente mágico en móvil y trackpad)
    let closest: AssemblyPieceDef | null = null;
    let bestPx = 56;
    const proj = new THREE.Vector3();
    for (const p of pending) {
      const anchor = pieceAnchorById.get(p.id);
      if (!anchor) continue;
      proj.copy(anchor).project(cameraCtrl.camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = rect.left + (proj.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-proj.y * 0.5 + 0.5) * rect.height;
      const dist = Math.hypot(clientX - sx, clientY - sy);
      if (dist < bestPx) {
        bestPx = dist;
        closest = p;
      }
    }
    return closest;
  };

  const tryPlaceSocket = (piece: AssemblyPieceDef): boolean => {
    const check = state.canPlacePiece(piece.id);
    if (!check.ok) {
      if (check.reason === 'rotation' && performance.now() - lastWrongToastMs > 850) {
        lastWrongToastMs = performance.now();
        sound.playAssemblyWrong();
        hud.showToast('Casi · gira la pieza 90° (pulsa E) hasta alinear');
      }
      return false;
    }
    return state.placePiece(piece.id, performance.now());
  };

  const hud = new DioramaHud(
    viewport,
    summary.title,
    state,
    thumbnails,
    currentUnlocks,
    options.prefs,
    {
      onExitToMenu: () => {
        flushSave(true);
        callbacks.onExitToMenu('diorama');
      },
      onSetMode: (mode) => {
        sound.unlock();
        sound.playUiTick();
        state.setDifficultyMode(mode);
        flushSave(false);
        hud.showToast(
          mode === 'artisan'
            ? 'Modo Artesano · rotación manual con E / 90°'
            : 'Modo Relajado · siluetas guía y giro automático',
        );
      },
      onRotatePiece: () => {
        sound.unlock();
        sound.playAssemblyRotate();
        state.rotateSelected(1);
      },
      onTriggerCompass: triggerCompass,
      onReframe: () => cameraCtrl.reframe(),
      onSelectAtmosphere: (atm) => {
        state.setAtmosphere(atm);
        applyAtmosphere(atm);
        callbacks.onSelectAtmosphere(atm);
      },
      onUnlockPreviewAtmospheres: () => callbacks.onUnlockPreviewAtmospheres(),
      onToggleMute: () => callbacks.onToggleMute(),
      onReplayTimelapse: startTimelapse,
      onSkipTimelapse: stopTimelapse,
      onExportPostcard: exportPostcard,
      onResetDiorama: () => {
        stopTimelapse();
        clearFloatingPreview();
        dropAnims.clear();
        compassHintPieceId = null;
        sound.setSeaAmbientActive(false);
        for (const g of pieceGroups.values()) g.visible = false;
        state.reset();
        storage.clearDioramaProgress(summary.id);
        hud.showToast('Pedestal listo para construir de nuevo');
      },
      onUpdatePreferences: (partial) => callbacks.onUpdatePreferences(partial),
      onToggleTheme: () => callbacks.onToggleTheme(),
      onExportBackup: () => callbacks.onExportBackup(),
      onImportBackup: (file) => callbacks.onImportBackup(file),
      onTrayDragStart: (groupKey, clientX, clientY) => {
        sound.unlock();
        sound.playAssemblyPick();
        isDraggingFromTray = true;
        dragSnappedPieceId = null;
        updateTrayDrag(groupKey, clientX, clientY);
      },
    },
  );

  const updateTrayDrag = (groupKey: string, clientX: number, clientY: number): void => {
    const preview = ensureFloatingPreview(groupKey);
    if (!preview) return;

    const socket = pickBestSocket(clientX, clientY);
    if (socket) {
      dragSnappedPieceId = socket.id;
      preview.position.set(
        socket.targetPosition[0],
        socket.targetPosition[1] + 0.08,
        socket.targetPosition[2],
      );
      preview.rotation.y =
        state.difficultyMode === 'relaxed' || socket.rotationSymmetric
          ? socket.targetRotationY
          : state.manualRotationRad;
      preview.visible = true;
      return;
    }

    dragSnappedPieceId = null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, cameraCtrl.camera);
    const sample = state.getPendingPiecesForGroup(groupKey)[0];
    dragPlane.constant = -(sample ? sample.targetPosition[1] + 0.35 : 1.5);
    if (raycaster.ray.intersectPlane(dragPlane, dragPoint)) {
      preview.position.copy(dragPoint);
      preview.rotation.y = state.difficultyMode === 'relaxed' ? 0 : state.manualRotationRad;
      preview.visible = true;
    }
  };

  // Suscripción a eventos de ensamblaje
  const unsubs = [
    state.events.on('selectionChanged', (key) => {
      if (key) sound.playAssemblyPick();
      compassHintPieceId = null;
    }),
    state.events.on('piecePlaced', ({ piece, placedCount }) => {
      const grp = pieceGroups.get(piece.id);
      if (grp) {
        grp.visible = true;
        dropAnims.set(piece.id, {
          pieceId: piece.id,
          startMs: performance.now(),
          durationMs: state.reducedMotion ? 90 : 460,
        });
      }
      const anchor = pieceAnchorById.get(piece.id) ?? new THREE.Vector3(...piece.targetPosition);
      if (!state.reducedMotion) spawnSnapBurst(anchor, 14);
      sound.playAssemblySnap(piece.soundMaterial, placedCount % 8);
      compassHintPieceId = null;
      flushSave(false);
    }),
    state.events.on('stageCompleted', (meta) => {
      if (meta.awakeKey === 'sea') sound.setSeaAmbientActive(true);
      sound.playStageComplete();
      hud.showToast(meta.awakeToast);
    }),
    state.events.on('completed', () => {
      sound.playArtworkComplete();
      clearFloatingPreview();
      flushSave(true);
      const firstTime = !currentUnlocks.completedDioramaIds.includes(summary.id);
      callbacks.onDioramaCompleted(summary.id, summary.title, firstTime);
      window.setTimeout(() => {
        if (!disposed && state.isCompleted && !state.wasRestoredCompleted) {
          startTimelapse();
        }
      }, 900);
    }),
    state.events.on('atmosphereChanged', (atm) => applyAtmosphere(atm)),
  ];

  // Interacción global (orbit, zoom, click-to-snap, drag from tray)
  const activePointers = new Map<number, { x: number; y: number }>();
  let isOrbiting = false;
  let dragButton = 0;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastPinchDist = 0;
  let movedDist = 0;

  const onCanvasPointerDown = (event: PointerEvent): void => {
    sound.unlock();
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    renderer.domElement.setPointerCapture(event.pointerId);

    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      lastPinchDist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      isOrbiting = false;
      return;
    }

    isOrbiting = true;
    dragButton = event.button;
    downX = event.clientX;
    downY = event.clientY;
    lastX = event.clientX;
    lastY = event.clientY;
    movedDist = 0;
  };

  const onGlobalPointerMove = (event: PointerEvent): void => {
    if (isDraggingFromTray && state.selectedGroupKey) {
      updateTrayDrag(state.selectedGroupKey, event.clientX, event.clientY);
      return;
    }

    if (activePointers.size === 2 && activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      if (lastPinchDist > 4 && dist > 4) cameraCtrl.zoomBy(lastPinchDist / dist);
      lastPinchDist = dist;
      return;
    }

    if (isOrbiting && activePointers.has(event.pointerId)) {
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      movedDist += Math.hypot(dx, dy);
      if (dragButton === 2 || event.shiftKey) {
        cameraCtrl.panBy(dx, dy);
      } else {
        cameraCtrl.orbitBy(dx, dy);
      }
      return;
    }

    // Hover sobre encajes en el lienzo
    if (!paused && !timelapseActive) {
      const socket = pickBestSocket(event.clientX, event.clientY);
      hoveredSocketId = socket?.id ?? null;
    }
  };

  const onGlobalPointerUp = (event: PointerEvent): void => {
    if (isDraggingFromTray) {
      isDraggingFromTray = false;
      const snappedId = dragSnappedPieceId;
      dragSnappedPieceId = null;
      clearFloatingPreview();
      if (snappedId) {
        const piece = built.pieceById.get(snappedId);
        if (piece) tryPlaceSocket(piece);
      }
      return;
    }

    if (activePointers.has(event.pointerId)) {
      activePointers.delete(event.pointerId);
      try {
        renderer.domElement.releasePointerCapture(event.pointerId);
      } catch {
        // ignorar
      }
      if (isOrbiting && movedDist < 6 && dragButton === 0 && !timelapseActive) {
        const socket = pickBestSocket(downX, downY);
        if (socket) {
          tryPlaceSocket(socket);
        }
      }
      isOrbiting = false;
    }
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    cameraCtrl.zoomBy(event.deltaY > 0 ? 1.1 : 0.91);
  };

  const onContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (paused || disposed) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.key.toLowerCase();
    if (key === 'r') {
      cameraCtrl.reframe();
    } else if (key === 'g') {
      triggerCompass();
    } else if (key === 'e') {
      sound.playAssemblyRotate();
      state.rotateSelected(1);
    } else if (key === 'q') {
      sound.playAssemblyRotate();
      state.rotateSelected(-1);
    } else if (key === 'm') {
      callbacks.onToggleMute();
    }
  };

  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
  window.addEventListener('pointermove', onGlobalPointerMove);
  window.addEventListener('pointerup', onGlobalPointerUp);
  window.addEventListener('pointercancel', onGlobalPointerUp);
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
  renderer.domElement.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('keydown', onKeyDown);

  // Bucle de renderizado
  let paused = false;
  let disposed = false;
  let rafId = 0;
  let lastMs = performance.now();
  let simTimeSec = 0;

  const resize = (): void => {
    const w = Math.max(1, viewport.clientWidth || window.innerWidth);
    const h = Math.max(1, viewport.clientHeight || window.innerHeight);
    renderer.setSize(w, h, false);
    cameraCtrl.setViewport(w, h);
  };
  resize();

  const frame = (nowMs: number): void => {
    if (disposed) return;
    rafId = window.requestAnimationFrame(frame);

    const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    if (paused) return;

    simTimeSec += dtSec;
    const preset = DIORAMA_ATMOSPHERES[state.atmosphere] ?? DIORAMA_ATMOSPHERES.noon;

    // Timelapse constructivo en cascada + órbita 360°
    if (timelapseActive) {
      const progress01 = Math.min(1, (nowMs - timelapseStartMs) / TIMELAPSE_DURATION_MS);
      const targetRevealed = Math.min(
        state.placements.length,
        Math.floor(progress01 * state.placements.length) + 1,
      );
      while (timelapseLastRevealed < targetRevealed) {
        const rec = state.placements[timelapseLastRevealed];
        if (rec) {
          const g = pieceGroups.get(rec.pieceId);
          if (g) {
            g.visible = true;
            dropAnims.set(rec.pieceId, {
              pieceId: rec.pieceId,
              startMs: nowMs,
              durationMs: 360,
            });
          }
        }
        timelapseLastRevealed++;
      }
      cameraCtrl.setTimelapsePose(progress01);
      hud.setTimelapseActive(true, progress01);
      if (progress01 >= 1) stopTimelapse();
    } else if (state.isCompleted && !isOrbiting && activePointers.size === 0 && !state.reducedMotion) {
      cameraCtrl.gentleAutoOrbit(dtSec);
    }

    cameraCtrl.update(dtSec, state.reducedMotion);

    // Actualizar animaciones elásticas de caída
    for (const [id, anim] of dropAnims) {
      const def = built.pieceById.get(id);
      const grp = pieceGroups.get(id);
      if (!def || !grp) {
        dropAnims.delete(id);
        continue;
      }
      const rawT = (nowMs - anim.startMs) / Math.max(1, anim.durationMs);
      if (rawT >= 1) {
        grp.position.set(def.targetPosition[0], def.targetPosition[1], def.targetPosition[2]);
        grp.scale.setScalar(1);
        dropAnims.delete(id);
      } else {
        const lift = (1 - easeOutCubic(rawT)) * 0.85;
        const pop = 0.88 + easeOutBack(rawT) * 0.12;
        grp.position.set(def.targetPosition[0], def.targetPosition[1] + lift, def.targetPosition[2]);
        grp.scale.setScalar(pop);
      }
    }

    // Actualizar siluetas fantasma holograma (relleno sutil + aristas luminosas)
    const selKey = state.selectedGroupKey;
    const isRelaxed = state.difficultyMode === 'relaxed';
    const pulse = 0.5 + 0.5 * Math.sin(simTimeSec * 3.8);
    ghostMat.opacity = 0.09 + pulse * 0.07;
    ghostEdgeMat.opacity = 0.48 + pulse * 0.32;

    for (const def of built.pieces) {
      const ghost = ghostBundles.get(def.id);
      if (!ghost) continue;

      if (timelapseActive || state.isCompleted || state.isPlaced(def.id)) {
        ghost.root.visible = false;
        continue;
      }

      const isCompassHint = compassHintPieceId === def.id && nowMs < compassHintUntilMs;
      const isHoveredOrSnapped = hoveredSocketId === def.id || dragSnappedPieceId === def.id;
      const matchesSelection = def.stage === state.currentStage && def.groupKey === selKey;

      const shouldShow =
        isCompassHint ||
        (matchesSelection && (isRelaxed || isHoveredOrSnapped));

      ghost.root.visible = shouldShow;
      if (!shouldShow) continue;

      let chosenFill: THREE.Material = ghostMat;
      let chosenEdge: THREE.Material = ghostEdgeMat;
      if (isHoveredOrSnapped || isCompassHint) {
        const aligned = state.isRotationAligned(def) || isCompassHint;
        chosenFill = aligned ? magnetMat : misalignedMat;
        chosenEdge = aligned ? magnetEdgeMat : misalignedEdgeMat;
      }
      for (const m of ghost.fillMeshes) m.material = chosenFill;
      for (const l of ghost.edgeLines) l.material = chosenEdge;
    }

    // Partículas de polvo dorado al encajar
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const p = burstParticles[i]!;
      p.life += dtSec;
      if (p.life >= p.maxLife) {
        scene.remove(p.mesh);
        burstParticles.splice(i, 1);
        continue;
      }
      p.vel.y -= 5.2 * dtSec;
      p.mesh.position.addScaledVector(p.vel, dtSec);
      const s = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(Math.max(0.01, s));
      p.mesh.rotation.x += dtSec * 4;
      p.mesh.rotation.y += dtSec * 3;
    }

    // Luces puntuales y halos radiales aditivos en faroles colocados
    const haloTargetBase =
      state.atmosphere === 'night' ? 0.92 : state.atmosphere === 'sunset' ? 0.58 : state.atmosphere === 'dawn' ? 0.28 : 0.0;
    for (const item of built.lanternLights) {
      const on = state.isPlaced(item.pieceId) && !timelapseActive;
      const target = on ? preset.lanternPointIntensity : 0;
      item.light.intensity = THREE.MathUtils.lerp(
        item.light.intensity,
        target,
        Math.min(1, dtSec * 4.5),
      );
      if (item.halo) {
        const hMat = item.halo.material as THREE.SpriteMaterial;
        const hTarget = on ? haloTargetBase * (0.9 + 0.1 * Math.sin(simTimeSec * 4.2)) : 0;
        hMat.opacity = THREE.MathUtils.lerp(hMat.opacity, hTarget, Math.min(1, dtSec * 5));
        item.halo.visible = hMat.opacity > 0.01;
      }
    }

    built.updateAmbient(
      simTimeSec,
      dtSec,
      state.placedIds,
      state.awakeKeys,
      state.reducedMotion,
      preset,
      pieceGroups,
    );

    renderer.render(scene, cameraCtrl.camera);
  };

  rafId = window.requestAnimationFrame(frame);

  return {
    dioramaId: summary.id,
    pause: () => {
      paused = true;
      viewport.hidden = true;
      sound.setSeaAmbientActive(false);
    },
    resume: () => {
      paused = false;
      viewport.hidden = false;
      lastMs = performance.now();
      resize();
      if (state.awakeKeys.has('sea')) sound.setSeaAmbientActive(true);
    },
    resize,
    syncPreferences: (prefs) => {
      state.setReducedMotionOverride(prefs.reducedMotionOverride);
      if (prefs.lastAtmosphere !== state.atmosphere) {
        state.setAtmosphere(prefs.lastAtmosphere);
        applyAtmosphere(prefs.lastAtmosphere);
      }
      hud.syncPreferences(prefs);
    },
    syncUnlocks: (unlocks) => {
      currentUnlocks = unlocks;
      hud.syncUnlocks(unlocks);
    },
    syncMute: (muted) => hud.syncMute(muted),
    flushSave: () => flushSave(true),
    dispose: () => {
      if (disposed) return;
      disposed = true;
      flushSave(true);
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onCanvasPointerDown);
      window.removeEventListener('pointermove', onGlobalPointerMove);
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('pointercancel', onGlobalPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      for (const unsub of unsubs) unsub();
      for (const b of ghostBundles.values()) b.dispose();
      for (const p of burstParticles) scene.remove(p.mesh);
      for (const mesh of hitBoxes) mesh.geometry.dispose();
      clearFloatingPreview();
      sound.setSeaAmbientActive(false);
      ghostMat.dispose();
      ghostEdgeMat.dispose();
      magnetMat.dispose();
      magnetEdgeMat.dispose();
      misalignedMat.dispose();
      misalignedEdgeMat.dispose();
      hitMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTarget.dispose();
      hud.dispose();
      state.dispose();
      built.dispose();
      renderer.dispose();
      viewport.remove();
    },
  };
}
