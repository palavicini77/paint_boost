import type { BuiltArtwork, LayerArtworkData, RegionRuntimeMeta } from '../core/types';
import { computeLayerParallax } from './parallax';

export interface HitResult {
  readonly regionId: number;
  readonly sampleU: number;
  readonly sampleV: number;
}

export interface MultiLayerHitOptions {
  readonly regionById: ReadonlyMap<number, RegionRuntimeMeta>;
  readonly activeNumberId: number;
  readonly isPainted: (regionId: number) => boolean;
}

/**
 * Lectura O(1) de región por capa compensando el desplazamiento exacto de parallax.
 * En modos multicapa (Flujo / Bruma), atraviesa regiones translúcidas (opacity < 0.85)
 * que ya están pintadas o no coinciden con el número activo.
 */
export class RegionIdMap {
  readonly width: number;
  readonly height: number;
  private readonly layersDesc: ReadonlyArray<LayerArtworkData>;
  private readonly layerByIndex: ReadonlyMap<number, LayerArtworkData>;

  constructor(artwork: BuiltArtwork) {
    this.width = artwork.width;
    this.height = artwork.height;
    this.layersDesc = [...artwork.layers].sort((a, b) => b.index - a.index);
    this.layerByIndex = artwork.layerByIndex;
  }

  private sampleLayer(layer: LayerArtworkData, sampleU: number, sampleV: number): number {
    if (sampleU < 0 || sampleU >= 1 || sampleV < 0 || sampleV >= 1) return 0;
    const x = Math.min(this.width - 1, Math.max(0, Math.floor(sampleU * this.width)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor(sampleV * this.height)));
    return layer.idBuffer[y * this.width + x] ?? 0;
  }

  hitTest(
    frameU: number,
    frameV: number,
    pointerNorm: readonly [number, number],
    activeLayer: number | null,
    reducedMotion: boolean,
    multiOpts?: MultiLayerHitOptions,
  ): HitResult {
    if (frameU < 0 || frameU >= 1 || frameV < 0 || frameV >= 1) {
      return { regionId: 0, sampleU: frameU, sampleV: frameV };
    }

    if (activeLayer !== null) {
      const layer = this.layerByIndex.get(activeLayer);
      if (!layer) return { regionId: 0, sampleU: frameU, sampleV: frameV };
      const [px, py] = computeLayerParallax(
        pointerNorm[0],
        pointerNorm[1],
        layer.parallax,
        reducedMotion,
      );
      const su = frameU - px;
      const sv = frameV - py;
      const regionId = this.sampleLayer(layer, su, sv);
      return { regionId, sampleU: su, sampleV: sv };
    }

    let firstFallback: HitResult | null = null;

    for (const layer of this.layersDesc) {
      const [px, py] = computeLayerParallax(
        pointerNorm[0],
        pointerNorm[1],
        layer.parallax,
        reducedMotion,
      );
      const su = frameU - px;
      const sv = frameV - py;
      const regionId = this.sampleLayer(layer, su, sv);
      if (regionId <= 0) continue;

      if (!multiOpts) {
        return { regionId, sampleU: su, sampleV: sv };
      }

      const meta = multiOpts.regionById.get(regionId);
      if (!meta) continue;

      const isMatchAndUnpainted =
        meta.numberId === multiOpts.activeNumberId && !multiOpts.isPainted(regionId);
      if (isMatchAndUnpainted) {
        return { regionId, sampleU: su, sampleV: sv };
      }

      if (!firstFallback) {
        firstFallback = { regionId, sampleU: su, sampleV: sv };
      }

      // Permitir atravesar regiones translúcidas (ej. rayos solares y sombras de Capa 5).
      if (meta.opacity < 0.85) {
        continue;
      }

      return { regionId, sampleU: su, sampleV: sv };
    }

    return firstFallback ?? { regionId: 0, sampleU: frameU, sampleV: frameV };
  }

  /**
   * Devuelve true si el punto (frameU, frameV) de `layerIndex` queda tapado
   * por una región opaca (`opacity >= 0.85`) de una capa superior.
   */
  isOccludedByHigherOpaqueLayer(
    frameU: number,
    frameV: number,
    layerIndex: number,
    pointerNorm: readonly [number, number],
    reducedMotion: boolean,
    regionById: ReadonlyMap<number, RegionRuntimeMeta>,
  ): boolean {
    for (const layer of this.layersDesc) {
      if (layer.index <= layerIndex) break;
      const [px, py] = computeLayerParallax(
        pointerNorm[0],
        pointerNorm[1],
        layer.parallax,
        reducedMotion,
      );
      const id = this.sampleLayer(layer, frameU - px, frameV - py);
      if (id <= 0) continue;
      const meta = regionById.get(id);
      if (meta && meta.opacity >= 0.85) {
        return true;
      }
    }
    return false;
  }
}
