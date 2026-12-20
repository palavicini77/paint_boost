import type { ArtworkCategoryGroup, ArtworkSummary } from '../core/types';
import { loadArtworkFromPublic } from './loader';

export type ArtworkFilterId = 'all' | ArtworkCategoryGroup;

export interface ArtworkCategoryOption {
  readonly id: ArtworkFilterId;
  readonly label: string;
}

export const ARTWORK_CATEGORIES: ReadonlyArray<ArtworkCategoryOption> = [
  { id: 'all', label: 'Todas' },
  { id: 'paisajes-reales', label: 'Paisajes reales' },
  { id: 'paisajes-ficticios', label: 'Paisajes ficticios' },
  { id: 'arquitectura', label: 'Arquitectura' },
];

export const ARTWORK_CATALOG: ReadonlyArray<ArtworkSummary> = [
  {
    id: 'terraza-sobre-el-egeo',
    title: 'Terraza sobre el Egeo',
    category: 'Paisajes reales · Mediterráneo',
    categoryGroup: 'paisajes-reales',
    styleLabel: 'Acuarela y gouache',
    colorCount: 26,
    regionCount: 420,
    thumbUrl: './artworks/terraza-sobre-el-egeo/thumb.jpg',
    load: () => loadArtworkFromPublic('terraza-sobre-el-egeo'),
  },
  {
    id: 'callejon-de-amalfi',
    title: 'Callejón de Amalfi',
    category: 'Paisajes reales · Mediterráneo',
    categoryGroup: 'paisajes-reales',
    styleLabel: 'Óleo impresionista',
    colorCount: 28,
    regionCount: 440,
    thumbUrl: './artworks/callejon-de-amalfi/thumb.jpg',
    load: () => loadArtworkFromPublic('callejon-de-amalfi'),
  },
  {
    id: 'bosque-otono-kioto',
    title: 'Bosque de Otoño en Kioto',
    category: 'Paisajes reales · Bosques',
    categoryGroup: 'paisajes-reales',
    styleLabel: 'Acuarela japonesa',
    colorCount: 26,
    regionCount: 420,
    thumbUrl: './artworks/bosque-otono-kioto/thumb.jpg',
    load: () => loadArtworkFromPublic('bosque-otono-kioto'),
  },
  {
    id: 'observatorio-en-las-nubes',
    title: 'Observatorio en las Nubes',
    category: 'Paisajes ficticios · Fantasía',
    categoryGroup: 'paisajes-ficticios',
    styleLabel: 'Gouache pictórico',
    colorCount: 28,
    regionCount: 430,
    thumbUrl: './artworks/observatorio-en-las-nubes/thumb.jpg',
    load: () => loadArtworkFromPublic('observatorio-en-las-nubes'),
  },
  {
    id: 'jardin-cristal-neon',
    title: 'Jardín de Cristal',
    category: 'Paisajes ficticios · Futurista',
    categoryGroup: 'paisajes-ficticios',
    styleLabel: 'Acrílico luminoso',
    colorCount: 28,
    regionCount: 440,
    thumbUrl: './artworks/jardin-cristal-neon/thumb.jpg',
    load: () => loadArtworkFromPublic('jardin-cristal-neon'),
  },
  {
    id: 'puente-piedra-atardecer',
    title: 'Puente al Atardecer',
    category: 'Arquitectura · Histórica',
    categoryGroup: 'arquitectura',
    styleLabel: 'Óleo con espátula',
    colorCount: 26,
    regionCount: 420,
    thumbUrl: './artworks/puente-piedra-atardecer/thumb.jpg',
    load: () => loadArtworkFromPublic('puente-piedra-atardecer'),
  },
];

export function getArtworkSummary(id: string): ArtworkSummary {
  const found = ARTWORK_CATALOG.find((item) => item.id === id);
  return found ?? ARTWORK_CATALOG[0]!;
}
