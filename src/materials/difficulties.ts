import type { DifficultyDef, DifficultyLevel } from '../core/types';

export const DIFFICULTIES: ReadonlyArray<DifficultyDef> = [
  {
    level: 1,
    name: 'Sereno',
    shortName: 'Nv. 1',
    description: '16 tonos y 210 piezas amplias para una sesión relajada.',
    gridCols: 3,
    gridRows: 2,
    maxRelativeZoom: 8,
  },
  {
    level: 2,
    name: 'Clásico',
    shortName: 'Nv. 2',
    description: '26 tonos y 430 divisiones equilibradas.',
    gridCols: 3,
    gridRows: 2,
    maxRelativeZoom: 9,
  },
  {
    level: 3,
    name: 'Detallado',
    shortName: 'Nv. 3',
    description: '38 tonos y 880 divisiones con mayor riqueza de luz y sombra.',
    gridCols: 4,
    gridRows: 3,
    maxRelativeZoom: 12,
  },
  {
    level: 4,
    name: 'Maestro',
    shortName: 'Nv. 4',
    description: '52 tonos y 1.550 divisiones finas para trabajar por sectores.',
    gridCols: 4,
    gridRows: 3,
    maxRelativeZoom: 15,
  },
  {
    level: 5,
    name: 'Experto',
    shortName: 'Nv. 5',
    description: '66 tonos y 2.500 divisiones de alta precisión y micro-matices.',
    gridCols: 5,
    gridRows: 4,
    maxRelativeZoom: 18,
  },
];

const DIFFICULTY_MAP = new Map<DifficultyLevel, DifficultyDef>(DIFFICULTIES.map((d) => [d.level, d]));

export function getDifficulty(level: DifficultyLevel): DifficultyDef {
  return DIFFICULTY_MAP.get(level) ?? DIFFICULTIES[1]!;
}
