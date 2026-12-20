import type { MaterialDef, MaterialId, RgbColor } from '../core/types';

function hexToRgb(hex: string): RgbColor {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

export const MEDITERRANEAN_PALETTE: ReadonlyArray<MaterialDef> = [
  {
    id: 'limewash',
    numberId: 1,
    shaderType: 0,
    name: 'Cal blanca',
    baseHex: '#F8F4EC',
    accentHex: '#E3DBCC',
    baseRgb: hexToRgb('#F8F4EC'),
    accentRgb: hexToRgb('#E3DBCC'),
    fillDurationMs: 560,
  },
  {
    id: 'lime_shadow',
    numberId: 2,
    shaderType: 1,
    name: 'Sombra de cal',
    baseHex: '#9EB3CC',
    accentHex: '#6F88AA',
    baseRgb: hexToRgb('#9EB3CC'),
    accentRgb: hexToRgb('#6F88AA'),
    fillDurationMs: 590,
  },
  {
    id: 'aegean_watercolor',
    numberId: 3,
    shaderType: 2,
    name: 'Acuarela Egeo',
    baseHex: '#1E6FA8',
    accentHex: '#0F4C7A',
    baseRgb: hexToRgb('#1E6FA8'),
    accentRgb: hexToRgb('#0F4C7A'),
    fillDurationMs: 680,
  },
  {
    id: 'terracotta_oil',
    numberId: 4,
    shaderType: 3,
    name: 'Terracota óleo',
    baseHex: '#C86446',
    accentHex: '#8F3F2B',
    baseRgb: hexToRgb('#C86446'),
    accentRgb: hexToRgb('#8F3F2B'),
    fillDurationMs: 620,
  },
  {
    id: 'ceramic_glaze',
    numberId: 5,
    shaderType: 4,
    name: 'Cerámica',
    baseHex: '#3CA6A6',
    accentHex: '#1F6E75',
    baseRgb: hexToRgb('#3CA6A6'),
    accentRgb: hexToRgb('#1F6E75'),
    fillDurationMs: 540,
  },
  {
    id: 'bougainvillea',
    numberId: 6,
    shaderType: 5,
    name: 'Buganvilla',
    baseHex: '#C93B72',
    accentHex: '#8C214B',
    baseRgb: hexToRgb('#C93B72'),
    accentRgb: hexToRgb('#8C214B'),
    fillDurationMs: 600,
  },
  {
    id: 'olive_foliage',
    numberId: 7,
    shaderType: 6,
    name: 'Olivo',
    baseHex: '#6E8B5E',
    accentHex: '#465E3B',
    baseRgb: hexToRgb('#6E8B5E'),
    accentRgb: hexToRgb('#465E3B'),
    fillDurationMs: 620,
  },
  {
    id: 'gold_leaf',
    numberId: 8,
    shaderType: 7,
    name: 'Pan de oro',
    baseHex: '#E5B85B',
    accentHex: '#B8862D',
    baseRgb: hexToRgb('#E5B85B'),
    accentRgb: hexToRgb('#B8862D'),
    fillDurationMs: 520,
  },
];

export const MATERIAL_BY_ID: ReadonlyMap<MaterialId, MaterialDef> = new Map(
  MEDITERRANEAN_PALETTE.map((mat) => [mat.id, mat]),
);

export function getMaterial(id: MaterialId): MaterialDef {
  const mat = MATERIAL_BY_ID.get(id);
  if (!mat) {
    throw new Error(`Material desconocido: ${id}`);
  }
  return mat;
}
