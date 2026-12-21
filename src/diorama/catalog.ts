export interface DioramaSummary {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly description: string;
  readonly category: string;
  readonly relatedArtworkId: string;
  readonly thumbUrl: string;
  readonly stageCount: number;
  readonly pieceCountEstimate: number;
}

/**
 * Catálogo liviano de Maquetas 3D (sin imports de Three.js) para mantener
 * la carga inicial del modo 2D ultraligera mediante code-splitting.
 */
export const DIORAMA_CATALOG: ReadonlyArray<DioramaSummary> = [
  {
    id: 'terraza-egeo-3d',
    title: 'Terraza sobre el Egeo',
    subtitle: 'Construcción arquitectónica 3D',
    description:
      'Construye pieza por pieza una maqueta cicládica sobre el mar Egeo: puerto, gran arco, capilla de cúpulas cobalto, molino con aspas, buganvillas, veleros y faroles vivos.',
    category: 'Arquitectura Mediterránea · 3D',
    relatedArtworkId: 'terraza-sobre-el-egeo',
    thumbUrl: './artworks/terraza-sobre-el-egeo/thumb.jpg',
    stageCount: 5,
    pieceCountEstimate: 49,
  },
];

export function getDioramaSummary(id: string): DioramaSummary {
  return DIORAMA_CATALOG.find((item) => item.id === id) ?? DIORAMA_CATALOG[0]!;
}
