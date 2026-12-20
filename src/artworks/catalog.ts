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

const STANDARD_LEVELS = {
  1: { colorCount: 16, regionCount: 210 },
  2: { colorCount: 26, regionCount: 430 },
  3: { colorCount: 38, regionCount: 880 },
  4: { colorCount: 52, regionCount: 1550 },
  5: { colorCount: 66, regionCount: 2500 },
} as const;

export const ARTWORK_CATALOG: ReadonlyArray<ArtworkSummary> = [
  {
    id: 'terraza-sobre-el-egeo',
    title: 'Terraza sobre el Egeo',
    description: 'Una terraza blanca bañada por el sol del mediodía, con cúpulas azules y buganvillas frente al mar sereno.',
    category: 'Paisajes reales · Mediterráneo',
    categoryGroup: 'paisajes-reales',
    styleLabel: 'Acuarela y gouache',
    thumbUrl: './artworks/terraza-sobre-el-egeo/thumb.jpg',
    levels: STANDARD_LEVELS,
    load: (difficulty) => loadArtworkFromPublic('terraza-sobre-el-egeo', difficulty),
  },
  {
    id: 'callejon-de-amalfi',
    title: 'Callejón de Amalfi',
    description: 'Escaleras de piedra tibia, macetas en flor y fachadas ocre que descienden hacia la costa italiana.',
    category: 'Paisajes reales · Mediterráneo',
    categoryGroup: 'paisajes-reales',
    styleLabel: 'Óleo impresionista',
    thumbUrl: './artworks/callejon-de-amalfi/thumb.jpg',
    levels: STANDARD_LEVELS,
    load: (difficulty) => loadArtworkFromPublic('callejon-de-amalfi', difficulty),
  },
  {
    id: 'bosque-otono-kioto',
    title: 'Bosque de Otoño en Kioto',
    description: 'Un sendero de arces carmesí y un puente rojo guían la mirada hacia una pagoda envuelta en bruma.',
    category: 'Paisajes reales · Bosques',
    categoryGroup: 'paisajes-reales',
    styleLabel: 'Acuarela japonesa',
    thumbUrl: './artworks/bosque-otono-kioto/thumb.jpg',
    levels: STANDARD_LEVELS,
    load: (difficulty) => loadArtworkFromPublic('bosque-otono-kioto', difficulty),
  },
  {
    id: 'observatorio-en-las-nubes',
    title: 'Observatorio en las Nubes',
    description: 'Cúpulas de bronce y jardines suspendidos sobre un peñasco que flota encima de un océano dorado de nubes.',
    category: 'Paisajes ficticios · Fantasía',
    categoryGroup: 'paisajes-ficticios',
    styleLabel: 'Gouache pictórico',
    thumbUrl: './artworks/observatorio-en-las-nubes/thumb.jpg',
    levels: STANDARD_LEVELS,
    load: (difficulty) => loadArtworkFromPublic('observatorio-en-las-nubes', difficulty),
  },
  {
    id: 'jardin-cristal-neon',
    title: 'Jardín de Cristal',
    description: 'Invernadero futurista de arcos blancos donde la flora luminosa se refleja en aguas calmas al anochecer.',
    category: 'Paisajes ficticios · Futurista',
    categoryGroup: 'paisajes-ficticios',
    styleLabel: 'Acrílico luminoso',
    thumbUrl: './artworks/jardin-cristal-neon/thumb.jpg',
    levels: STANDARD_LEVELS,
    load: (difficulty) => loadArtworkFromPublic('jardin-cristal-neon', difficulty),
  },
  {
    id: 'puente-piedra-atardecer',
    title: 'Puente al Atardecer',
    description: 'Arcos históricos de piedra y faroles encendidos reflejándose en el río mientras cae la luz cobriza.',
    category: 'Arquitectura · Histórica',
    categoryGroup: 'arquitectura',
    styleLabel: 'Óleo con espátula',
    thumbUrl: './artworks/puente-piedra-atardecer/thumb.jpg',
    levels: STANDARD_LEVELS,
    load: (difficulty) => loadArtworkFromPublic('puente-piedra-atardecer', difficulty),
  },
];

export function getArtworkSummary(id: string): ArtworkSummary {
  const found = ARTWORK_CATALOG.find((item) => item.id === id);
  return found ?? ARTWORK_CATALOG[0]!;
}
