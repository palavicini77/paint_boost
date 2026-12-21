import * as THREE from 'three';

import type { AssemblyPieceDef } from './types';

/**
 * Renderiza miniaturas 3D isométricas reales (256×256 PNG data URL) con luz de
 * estudio + mapa de entorno IBL reutilizando el `WebGLRenderer` principal.
 */
export function generatePieceThumbnails(
  renderer: THREE.WebGLRenderer,
  pieces: ReadonlyArray<AssemblyPieceDef>,
  envMap?: THREE.Texture | null,
): Map<string, string> {
  const result = new Map<string, string>();
  const unique = new Map<string, AssemblyPieceDef>();
  for (const p of pieces) {
    if (!unique.has(p.groupKey)) unique.set(p.groupKey, p);
  }

  const size = 256;
  const thumbScene = new THREE.Scene();
  if (envMap) {
    thumbScene.environment = envMap;
    thumbScene.environmentIntensity = 0.78;
  }

  const hemi = new THREE.HemisphereLight('#F2F7FC', '#C8B89E', 1.25);
  thumbScene.add(hemi);
  const keyLight = new THREE.DirectionalLight('#FFF6E6', 1.9);
  keyLight.position.set(5, 8, 6);
  thumbScene.add(keyLight);
  const rimLight = new THREE.DirectionalLight('#9AC2EB', 0.7);
  rimLight.position.set(-6, 4, -5);
  thumbScene.add(rimLight);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPixelRatio = renderer.getPixelRatio();
  const prevAutoClear = renderer.autoClear;
  const prevShadowEnabled = renderer.shadowMap.enabled;

  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.shadowMap.enabled = false;
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 0);

  const box = new THREE.Box3();
  const center = new THREE.Vector3();
  const dims = new THREE.Vector3();

  for (const [groupKey, piece] of unique) {
    const model = piece.buildMesh();
    model.rotation.y = piece.targetRotationY;
    thumbScene.add(model);

    box.setFromObject(model);
    box.getCenter(center);
    box.getSize(dims);
    model.position.sub(center);

    const maxDim = Math.max(dims.x, dims.y, dims.z, 0.4);
    const dist = (maxDim / (2 * Math.tan(THREE.MathUtils.degToRad(16)))) * 1.48;
    const dir = new THREE.Vector3(0.66, 0.5, 0.78).normalize();
    camera.position.copy(dir).multiplyScalar(dist);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);

    renderer.clear();
    renderer.render(thumbScene, camera);
    try {
      result.set(groupKey, renderer.domElement.toDataURL('image/png'));
    } catch {
      result.set(groupKey, '');
    }

    thumbScene.remove(model);
  }

  renderer.setPixelRatio(prevPixelRatio);
  renderer.setSize(Math.max(1, prevSize.x), Math.max(1, prevSize.y), false);
  renderer.shadowMap.enabled = prevShadowEnabled;
  renderer.autoClear = prevAutoClear;

  return result;
}
