import type { AtmosphereDef, AtmosphereId } from '../core/types';

export const ATMOSPHERES: ReadonlyArray<AtmosphereDef> = [
  {
    id: 'noon',
    name: 'Mediodía en el Egeo',
    shortName: 'Mediodía',
    description: 'Cal luminosa, sombras azul cobalto y mar turquesa.',
    uiTheme: 'light',
    previewHex: '#1E6FA8',
    deskRgb: [0.915, 0.882, 0.824],
    paperRgb: [0.962, 0.938, 0.896],
    lineRgb: [0.235, 0.275, 0.329],
    tintRgb: [1.0, 0.99, 0.97],
    params: [0.0, 1.0, 1.0, 0.0],
  },
  {
    id: 'sunset',
    name: 'Atardecer Terracota',
    shortName: 'Atardecer',
    description: 'Luz rasante ámbar y coral con sombras malva cálidas.',
    uiTheme: 'light',
    previewHex: '#D8734A',
    deskRgb: [0.89, 0.78, 0.69],
    paperRgb: [0.97, 0.89, 0.79],
    lineRgb: [0.33, 0.21, 0.22],
    tintRgb: [1.0, 0.78, 0.58],
    params: [0.26, 1.12, 0.98, 0.25],
  },
  {
    id: 'night',
    name: 'Noche de Faroles',
    shortName: 'Noche',
    description: 'Índigo profundo donde faroles y pan de oro resplandecen.',
    uiTheme: 'dark',
    previewHex: '#1C2B4D',
    deskRgb: [0.075, 0.098, 0.165],
    paperRgb: [0.135, 0.175, 0.275],
    lineRgb: [0.64, 0.72, 0.86],
    tintRgb: [0.46, 0.58, 0.88],
    params: [0.56, 0.86, 0.62, 1.0],
  },
  {
    id: 'dawn',
    name: 'Alba Pastel',
    shortName: 'Alba',
    description: 'Bruma marina rosada con tonos lavanda y cal serena.',
    uiTheme: 'light',
    previewHex: '#C598B8',
    deskRgb: [0.91, 0.86, 0.87],
    paperRgb: [0.975, 0.942, 0.948],
    lineRgb: [0.31, 0.29, 0.37],
    tintRgb: [0.96, 0.84, 0.94],
    params: [0.22, 0.78, 1.04, 0.12],
  },
];

export const ATMOSPHERE_BY_ID: ReadonlyMap<AtmosphereId, AtmosphereDef> = new Map(
  ATMOSPHERES.map((item) => [item.id, item]),
);

export function getAtmosphere(id: AtmosphereId): AtmosphereDef {
  return ATMOSPHERE_BY_ID.get(id) ?? ATMOSPHERES[0]!;
}
