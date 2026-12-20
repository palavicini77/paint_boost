/**
 * Desplazamiento UV de parallax compartido entre renderer WebGL2,
 * hit-test del RegionIdMap, capa ambiental y overlay de números.
 */
const MAX_PARALLAX_UV = 0.013;

export function computeLayerParallax(
  pointerNormX: number,
  pointerNormY: number,
  layerParallax: number,
  reducedMotion: boolean,
): readonly [number, number] {
  if (reducedMotion || layerParallax <= 0) {
    return [0, 0];
  }
  const cx = (pointerNormX - 0.5) * 2;
  const cy = (pointerNormY - 0.5) * 2;
  const clampedX = cx < -1 ? -1 : cx > 1 ? 1 : cx;
  const clampedY = cy < -1 ? -1 : cy > 1 ? 1 : cy;
  const dx = clampedX * MAX_PARALLAX_UV * layerParallax;
  const dy = clampedY * MAX_PARALLAX_UV * layerParallax;
  return [dx, dy];
}
