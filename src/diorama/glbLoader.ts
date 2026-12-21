import type * as THREE from 'three';

const gltfCache = new Map<string, Promise<THREE.Group>>();

/**
 * Cargador opcional y diferido de modelos `.glb` (Opción C).
 * Mantiene `GLTFLoader` fuera del bundle inicial si ninguna maqueta lo invoca.
 */
export async function loadGlbPieceGroup(
  url: string,
  nodeName?: string,
): Promise<THREE.Group> {
  let pending = gltfCache.get(url);
  if (!pending) {
    pending = (async () => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      return gltf.scene;
    })();
    gltfCache.set(url, pending);
  }

  const root = await pending;
  if (!nodeName) {
    return root.clone(true);
  }
  const match = root.getObjectByName(nodeName);
  if (!match) {
    throw new Error(`No se encontró el nodo "${nodeName}" dentro de ${url}`);
  }
  return match.clone(true) as THREE.Group;
}
