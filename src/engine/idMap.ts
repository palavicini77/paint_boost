import type { BuiltArtwork } from '../core/types';

export interface HitResult {
  readonly regionId: number;
  readonly sampleU: number;
  readonly sampleV: number;
}

/**
 * Lectura O(1) directa sobre el mapa sin pérdida de regiones de la obra.
 */
export class RegionIdMap {
  readonly width: number;
  readonly height: number;
  private readonly buffer: Uint16Array;

  constructor(artwork: BuiltArtwork) {
    this.width = artwork.width;
    this.height = artwork.height;
    this.buffer = artwork.idBuffer;
  }

  hitTest(frameU: number, frameV: number): HitResult {
    if (frameU < 0 || frameU >= 1 || frameV < 0 || frameV >= 1) {
      return { regionId: 0, sampleU: frameU, sampleV: frameV };
    }
    const x = Math.min(this.width - 1, Math.max(0, Math.floor(frameU * this.width)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor(frameV * this.height)));
    const regionId = this.buffer[y * this.width + x] ?? 0;
    return { regionId, sampleU: frameU, sampleV: frameV };
  }
}
