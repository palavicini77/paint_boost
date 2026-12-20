import type { ArtworkSummary } from '../core/types';
import { loadArtworkFromPublic } from './loader';

export const ARTWORK_CATALOG: ReadonlyArray<ArtworkSummary> = [
  {
    id: 'terraza-sobre-el-egeo',
    title: 'Terraza sobre el Egeo',
    category: 'Paisajes reales · Mediterráneo',
    styleLabel: 'Acuarela y gouache',
    colorCount: 26,
    regionCount: 420,
    load: () => loadArtworkFromPublic('terraza-sobre-el-egeo'),
  },
  {
    id: 'callejon-de-amalfi',
    title: 'Callejón de Amalfi',
    category: 'Paisajes reales · Mediterráneo',
    styleLabel: 'Óleo impresionista',
    colorCount: 28,
    regionCount: 440,
    load: () => loadArtworkFromPublic('callejon-de-amalfi'),
  },
];

export function getArtworkSummary(id: string): ArtworkSummary {
  const found = ARTWORK_CATALOG.find((item) => item.id === id);
  return found ?? ARTWORK_CATALOG[0]!;
}
