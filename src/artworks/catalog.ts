import type { ArtworkSummary } from '../core/types';
import { buildTerrazaSobreElEgeo } from './terrazaSobreElEgeo';
import { buildTestMediterraneanScene } from './testMediterraneanScene';

export const ARTWORK_CATALOG: ReadonlyArray<ArtworkSummary> = [
  {
    id: 'terraza-sobre-el-egeo',
    title: 'Terraza sobre el Egeo',
    world: 'Arquitectura Mediterránea',
    subtitle: 'Obra piloto · 5 capítulos',
    build: buildTerrazaSobreElEgeo,
  },
  {
    id: 'patio-del-sol',
    title: 'Patio del Sol',
    world: 'Arquitectura Mediterránea',
    subtitle: 'Estudio breve · 57 regiones',
    build: buildTestMediterraneanScene,
  },
];

export function getArtworkSummary(id: string): ArtworkSummary {
  const found = ARTWORK_CATALOG.find((item) => item.id === id);
  return found ?? ARTWORK_CATALOG[0]!;
}
