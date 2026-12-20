import type { BuiltArtwork, LayerArtworkData } from '../core/types';
import { computeLayerParallax } from './parallax';

export interface HitResult {
  readonly regionId: number;
  readonly sampleU: number;
  readonly sampleV: number;
}

/**
 * Lectura O(1) de región por capa compensando el desplazamiento exacto de parallax.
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
      if (regionId > 0) {
        return { regionId, sampleU: su, sampleV: sv };
      }
    }

    return { regionId: 0, sampleU: frameU, sampleV: frameV };
  }
}
