import type { PaintingTechnique, TechniqueDef, UnlockData } from '../core/types';

export const TECHNIQUES: ReadonlyArray<TechniqueDef> = [
  {
    id: 'watercolor',
    shaderIndex: 0,
    name: 'Acuarela sobre algodón',
    shortName: 'Acuarela',
    description: 'Pigmento translúcido con expansión húmeda y bordes concentrados sobre papel rugoso.',
    unlockable: false,
    fillDurationScale: 1.0,
    darkCanvas: false,
    accentHex: '#2B78A6',
  },
  {
    id: 'impasto',
    shaderIndex: 1,
    name: 'Óleo con espátula',
    shortName: 'Óleo Impasto',
    description: 'Relieve táctil 3D, surcos de pincel y brillo aceitoso que reacciona al cursor.',
    unlockable: false,
    fillDurationScale: 1.12,
    darkCanvas: false,
    accentHex: '#B95A3A',
  },
  {
    id: 'stained_glass',
    shaderIndex: 2,
    name: 'Vitral / Mosaico',
    shortName: 'Vitral',
    description: 'Teselas de vidrio translúcido con bisel luminoso y juntas metálicas de plomo.',
    unlockable: false,
    fillDurationScale: 0.72,
    darkCanvas: false,
    accentHex: '#358C8A',
  },
  {
    id: 'kintsugi',
    shaderIndex: 3,
    name: 'Tinta y Oro (Kintsugi)',
    shortName: 'Tinta y Oro',
    description: 'Estampa cálida sobre papel washi con todas las uniones selladas en pan de oro.',
    unlockable: false,
    fillDurationScale: 0.92,
    darkCanvas: false,
    accentHex: '#C99732',
  },
  {
    id: 'chalk_dark',
    shaderIndex: 4,
    name: 'Pastel sobre Negro',
    shortName: 'Pastel Negro',
    description: 'Tiza aterciopelada vibrante que emerge desde un lienzo negro carbón.',
    unlockable: true,
    fillDurationScale: 0.98,
    darkCanvas: true,
    accentHex: '#8C62B5',
  },
  {
    id: 'pointillism',
    shaderIndex: 5,
    name: 'Puntillismo',
    shortName: 'Puntillismo',
    description: 'Trama neo-impresionista de micro-puntos de pigmento puro que se funden a distancia.',
    unlockable: true,
    fillDurationScale: 1.05,
    darkCanvas: false,
    accentHex: '#467D52',
  },
];

export const BASE_TECHNIQUES: ReadonlyArray<TechniqueDef> = TECHNIQUES.filter((t) => !t.unlockable);
export const BONUS_TECHNIQUES: ReadonlyArray<TechniqueDef> = TECHNIQUES.filter((t) => t.unlockable);

const TECHNIQUE_MAP = new Map<PaintingTechnique, TechniqueDef>(TECHNIQUES.map((t) => [t.id, t]));

export function getTechnique(id: PaintingTechnique): TechniqueDef {
  return TECHNIQUE_MAP.get(id) ?? TECHNIQUES[0]!;
}

export function getBaseTechniquesCompletedCount(artworkId: string, unlocks: UnlockData): number {
  const completed = unlocks.completedTechniques[artworkId];
  if (!completed || completed.length === 0) return 0;
  const set = new Set<PaintingTechnique>(completed);
  let count = 0;
  for (const tech of BASE_TECHNIQUES) {
    if (set.has(tech.id)) count++;
  }
  return count;
}

export function hasUnlockedBonusTechniques(artworkId: string, unlocks: UnlockData): boolean {
  return getBaseTechniquesCompletedCount(artworkId, unlocks) >= BASE_TECHNIQUES.length;
}

export function isTechniqueUnlocked(
  artworkId: string,
  technique: PaintingTechnique,
  unlocks: UnlockData,
): boolean {
  const def = getTechnique(technique);
  if (!def.unlockable) return true;
  return hasUnlockedBonusTechniques(artworkId, unlocks);
}
