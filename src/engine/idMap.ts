import type { BuiltArtwork } from '../core/types';

/**
 * Lectura O(1) de región bajo un punto UV normalizado (0..1) del lienzo.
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

  hitTest(u: number, v: number): number {
    if (u < 0 || u >= 1 || v < 0 || v >= 1) {
      return 0;
    }
    const x = Math.min(this.width - 1, Math.max(0, Math.floor(u * this.width)));
    const y = Math.min(this.height - 1, Math.max(0, Math.floor(v * this.height)));
    return this.buffer[y * this.width + x] ?? 0;
  }
}
