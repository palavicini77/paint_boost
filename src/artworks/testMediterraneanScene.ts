import type { ArtworkRegionDef, BuiltArtwork } from '../core/types';
import { MEDITERRANEAN_PALETTE } from '../materials/palette';
import { buildArtworkFromBlueprint, DEFAULT_MEDITERRANEAN_LAYERS } from './generator';

const W = 1280;
const H = 800;

/**
 * Escena geométrica piloto del Hito 1: "Patio del Sol".
 * Diseñada en capas de atrás hacia delante (45+ regiones legibles) para validar
 * el motor WebGL2, los 8 materiales mediterráneos, el pincel fluido y el zoom.
 */
const REGIONS: ReadonlyArray<ArtworkRegionDef> = [
  // =========================================================================
  // CAPA 1: Cielo, sol y nubes
  // =========================================================================
  {
    id: 1,
    layer: 1,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'sky',
    tintShift: 0.08,
    shape: { kind: 'rect', x: 0, y: 0, w: W, h: 170 },
  },
  {
    id: 2,
    layer: 1,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'sky',
    tintShift: 0.02,
    shape: { kind: 'rect', x: 0, y: 165, w: W, h: 205 },
  },
  {
    id: 3,
    layer: 1,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'sun',
    tintShift: 0.02,
    shape: { kind: 'ellipse', cx: 645, cy: 205, rx: 108, ry: 108 },
  },
  {
    id: 4,
    layer: 1,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'clouds',
    shape: { kind: 'ellipse', cx: 365, cy: 135, rx: 112, ry: 34 },
  },
  {
    id: 5,
    layer: 1,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'clouds',
    shape: { kind: 'ellipse', cx: 880, cy: 160, rx: 120, ry: 32 },
  },
  {
    id: 6,
    layer: 1,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'clouds',
    tintShift: 0.05,
    shape: { kind: 'ellipse', cx: 935, cy: 178, rx: 74, ry: 18 },
  },

  // =========================================================================
  // CAPA 2: Mar Egeo, horizonte, reflejo solar, islote y veleros
  // =========================================================================
  {
    id: 7,
    layer: 2,
    numberId: 3,
    materialId: 'aegean_watercolor',
    semanticGroup: 'sea',
    tintShift: 0.05,
    shape: { kind: 'rect', x: 0, y: 360, w: W, h: 110 },
  },
  {
    id: 8,
    layer: 2,
    numberId: 3,
    materialId: 'aegean_watercolor',
    semanticGroup: 'sea',
    tintShift: -0.02,
    shape: { kind: 'rect', x: 0, y: 465, w: W, h: 145 },
  },
  {
    id: 9,
    layer: 2,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'sea_shallows',
    tintShift: -0.02,
    shape: { kind: 'rect', x: 0, y: 605, w: W, h: 195 },
  },
  {
    id: 10,
    layer: 2,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'island',
    tintShift: -0.06,
    shape: {
      kind: 'poly',
      points: [
        [240, 368],
        [345, 314],
        [455, 326],
        [540, 368],
      ],
    },
  },
  {
    id: 11,
    layer: 2,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'sun_reflection',
    shape: {
      kind: 'poly',
      points: [
        [585, 368],
        [705, 368],
        [742, 412],
        [548, 412],
      ],
    },
  },
  {
    id: 12,
    layer: 2,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'sun_reflection',
    shape: { kind: 'ellipse', cx: 645, cy: 446, rx: 118, ry: 16 },
  },
  {
    id: 13,
    layer: 2,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'sun_reflection',
    shape: { kind: 'ellipse', cx: 635, cy: 492, rx: 74, ry: 12 },
  },
  // Velero
  {
    id: 14,
    layer: 2,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'sailboat',
    shape: {
      kind: 'poly',
      points: [
        [515, 392],
        [546, 336],
        [546, 392],
      ],
    },
  },
  {
    id: 15,
    layer: 2,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'sailboat',
    shape: {
      kind: 'poly',
      points: [
        [508, 394],
        [558, 394],
        [548, 408],
        [518, 408],
      ],
    },
  },

  // =========================================================================
  // CAPA 3: Acantilado, casas cicládicas, cúpulas azules y detalles
  // =========================================================================
  {
    id: 16,
    layer: 3,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'cliff',
    tintShift: -0.05,
    shape: {
      kind: 'poly',
      points: [
        [680, 560],
        [775, 488],
        [980, 480],
        [1110, 565],
      ],
    },
  },
  // Casa central-derecha principal
  {
    id: 17,
    layer: 3,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'village_houses',
    shape: { kind: 'rect', x: 735, y: 370, w: 145, h: 155, r: 4 },
  },
  {
    id: 18,
    layer: 3,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'village_houses',
    shape: {
      kind: 'poly',
      points: [
        [880, 370],
        [950, 392],
        [950, 525],
        [880, 525],
      ],
    },
  },
  {
    id: 19,
    layer: 3,
    numberId: 3,
    materialId: 'aegean_watercolor',
    semanticGroup: 'domes',
    shape: { kind: 'dome', cx: 810, baseY: 372, rx: 64, ry: 60 },
  },
  // Casa derecha alta
  {
    id: 20,
    layer: 3,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'village_houses',
    shape: { kind: 'rect', x: 895, y: 300, w: 112, h: 132, r: 4 },
  },
  {
    id: 21,
    layer: 3,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'roofs',
    shape: {
      kind: 'poly',
      points: [
        [884, 304],
        [952, 260],
        [1020, 304],
      ],
    },
  },
  // Puerta y ventanas casa central
  {
    id: 22,
    layer: 3,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'doors',
    shape: { kind: 'rect', x: 780, y: 446, w: 46, h: 78, r: 22 },
  },
  {
    id: 23,
    layer: 3,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'windows',
    shape: { kind: 'rect', x: 924, y: 344, w: 38, h: 48, r: 6 },
  },
  // Casa izquierda del fondo
  {
    id: 24,
    layer: 3,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'village_houses',
    shape: { kind: 'rect', x: 305, y: 416, w: 128, h: 124, r: 4 },
  },
  {
    id: 25,
    layer: 3,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'village_houses',
    shape: {
      kind: 'poly',
      points: [
        [433, 416],
        [492, 434],
        [492, 540],
        [433, 540],
      ],
    },
  },
  {
    id: 26,
    layer: 3,
    numberId: 3,
    materialId: 'aegean_watercolor',
    semanticGroup: 'domes',
    shape: { kind: 'dome', cx: 368, baseY: 418, rx: 56, ry: 52 },
  },
  {
    id: 27,
    layer: 3,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'dome_finial',
    shape: { kind: 'ellipse', cx: 810, cy: 294, rx: 14, ry: 14 },
  },
  {
    id: 28,
    layer: 3,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'doors',
    shape: { kind: 'rect', x: 350, y: 472, w: 40, h: 66, r: 16 },
  },
  {
    id: 29,
    layer: 3,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'roofs',
    shape: {
      kind: 'poly',
      points: [
        [432, 418],
        [498, 438],
        [498, 454],
        [432, 434],
      ],
    },
  },

  // =========================================================================
  // CAPA 4: Terraza, escalones, gran arco encalado, macetas, olivos y buganvillas
  // =========================================================================
  // Suelo de la terraza
  {
    id: 30,
    layer: 4,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'terrace_floor',
    tintShift: 0.04,
    shape: {
      kind: 'poly',
      points: [
        [150, 560],
        [1130, 560],
        [1280, 680],
        [0, 680],
      ],
    },
  },
  // Escalones frontales
  {
    id: 31,
    layer: 4,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'steps',
    shape: { kind: 'rect', x: 250, y: 668, w: 780, h: 52 },
  },
  {
    id: 32,
    layer: 4,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'steps',
    shape: { kind: 'rect', x: 200, y: 720, w: 880, h: 80 },
  },
  // Balaustrada izquierda y derecha
  {
    id: 33,
    layer: 4,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'balustrade',
    shape: { kind: 'rect', x: 180, y: 510, w: 280, h: 66, r: 6 },
  },
  {
    id: 34,
    layer: 4,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'balustrade',
    shape: { kind: 'rect', x: 820, y: 510, w: 280, h: 66, r: 6 },
  },
  // Gran arco encalado frontal que enmarca el paisaje
  {
    id: 35,
    layer: 4,
    numberId: 1,
    materialId: 'limewash',
    semanticGroup: 'main_arch',
    shape: {
      kind: 'archFrame',
      x: 0,
      y: 0,
      w: W,
      h: H,
      openingX: 205,
      openingY: 72,
      openingW: 870,
      openingH: 730,
      openingArchR: 435,
    },
    strokeWidth: 3.2,
  },
  // Intrados / sombra interior del arco (banda izquierda)
  {
    id: 36,
    layer: 4,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'main_arch_shadow',
    shape: {
      kind: 'poly',
      points: [
        [205, 500],
        [252, 500],
        [252, 800],
        [205, 800],
      ],
    },
  },
  // Intrados / sombra interior del arco (banda derecha)
  {
    id: 37,
    layer: 4,
    numberId: 2,
    materialId: 'lime_shadow',
    semanticGroup: 'main_arch_shadow',
    shape: {
      kind: 'poly',
      points: [
        [1028, 500],
        [1075, 500],
        [1075, 800],
        [1028, 800],
      ],
    },
  },
  // Maceta izquierda (cuerpo + borde)
  {
    id: 38,
    layer: 4,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'pots',
    shape: {
      kind: 'poly',
      points: [
        [292, 600],
        [388, 600],
        [372, 692],
        [308, 692],
      ],
    },
  },
  {
    id: 39,
    layer: 4,
    numberId: 4,
    materialId: 'terracotta_oil',
    semanticGroup: 'pots',
    tintShift: 0.06,
    shape: { kind: 'rect', x: 280, y: 582, w: 120, h: 24, r: 6 },
  },
  // Planta de olivo en maceta izquierda
  {
    id: 40,
    layer: 4,
    numberId: 7,
    materialId: 'olive_foliage',
    semanticGroup: 'foliage',
    shape: { kind: 'ellipse', cx: 340, cy: 528, rx: 56, ry: 48 },
  },
  {
    id: 41,
    layer: 4,
    numberId: 7,
    materialId: 'olive_foliage',
    semanticGroup: 'foliage',
    tintShift: 0.05,
    shape: { kind: 'ellipse', cx: 392, cy: 548, rx: 44, ry: 36 },
  },
  // Maceta derecha (cerámica esmaltada)
  {
    id: 42,
    layer: 4,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'pots',
    shape: {
      kind: 'poly',
      points: [
        [892, 598],
        [990, 598],
        [972, 692],
        [910, 692],
      ],
    },
  },
  // Follaje de limonero derecho
  {
    id: 43,
    layer: 4,
    numberId: 7,
    materialId: 'olive_foliage',
    semanticGroup: 'foliage',
    shape: { kind: 'ellipse', cx: 942, cy: 534, rx: 58, ry: 46 },
  },
  {
    id: 44,
    layer: 4,
    numberId: 7,
    materialId: 'olive_foliage',
    semanticGroup: 'foliage',
    tintShift: -0.05,
    shape: { kind: 'ellipse', cx: 886, cy: 556, rx: 42, ry: 32 },
  },
  // Cascada de buganvilla superior izquierda
  {
    id: 45,
    layer: 4,
    numberId: 6,
    materialId: 'bougainvillea',
    semanticGroup: 'bougainvillea',
    shape: { kind: 'ellipse', cx: 292, cy: 170, rx: 102, ry: 68 },
  },
  {
    id: 46,
    layer: 4,
    numberId: 6,
    materialId: 'bougainvillea',
    semanticGroup: 'bougainvillea',
    tintShift: -0.04,
    shape: { kind: 'ellipse', cx: 235, cy: 266, rx: 70, ry: 82 },
  },
  {
    id: 47,
    layer: 4,
    numberId: 6,
    materialId: 'bougainvillea',
    semanticGroup: 'bougainvillea',
    tintShift: 0.04,
    shape: { kind: 'ellipse', cx: 405, cy: 120, rx: 78, ry: 48 },
  },
  // Cascada de buganvilla derecha
  {
    id: 48,
    layer: 4,
    numberId: 6,
    materialId: 'bougainvillea',
    semanticGroup: 'bougainvillea',
    shape: { kind: 'ellipse', cx: 985, cy: 196, rx: 88, ry: 62 },
  },
  {
    id: 49,
    layer: 4,
    numberId: 6,
    materialId: 'bougainvillea',
    semanticGroup: 'bougainvillea',
    tintShift: -0.05,
    shape: { kind: 'ellipse', cx: 1035, cy: 286, rx: 60, ry: 72 },
  },
  // Hojas de acento junto a las buganvillas
  {
    id: 50,
    layer: 4,
    numberId: 7,
    materialId: 'olive_foliage',
    semanticGroup: 'foliage',
    shape: { kind: 'ellipse', cx: 342, cy: 232, rx: 46, ry: 30, rotation: -0.45 },
  },
  {
    id: 51,
    layer: 4,
    numberId: 7,
    materialId: 'olive_foliage',
    semanticGroup: 'foliage',
    shape: { kind: 'ellipse', cx: 938, cy: 256, rx: 44, ry: 28, rotation: 0.45 },
  },

  // =========================================================================
  // CAPA 5: Faroles dorados y acentos de cerámica
  // =========================================================================
  {
    id: 52,
    layer: 5,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'lanterns',
    shape: { kind: 'ellipse', cx: 106, cy: 360, rx: 38, ry: 50 },
  },
  {
    id: 53,
    layer: 5,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'lanterns',
    shape: { kind: 'ellipse', cx: 1174, cy: 360, rx: 38, ry: 50 },
  },
  {
    id: 54,
    layer: 5,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'tiles',
    shape: { kind: 'rect', x: 56, y: 540, w: 96, h: 96, r: 10 },
  },
  {
    id: 55,
    layer: 5,
    numberId: 5,
    materialId: 'ceramic_glaze',
    semanticGroup: 'tiles',
    shape: { kind: 'rect', x: 1128, y: 540, w: 96, h: 96, r: 10 },
  },
  // Detalle solar en la maceta / azulejo derecho e izquierdo
  {
    id: 56,
    layer: 5,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'tiles',
    shape: { kind: 'ellipse', cx: 104, cy: 588, rx: 24, ry: 24 },
  },
  {
    id: 57,
    layer: 5,
    numberId: 8,
    materialId: 'gold_leaf',
    semanticGroup: 'tiles',
    shape: { kind: 'ellipse', cx: 1176, cy: 588, rx: 24, ry: 24 },
  },
];

export function buildTestMediterraneanScene(): BuiltArtwork {
  return buildArtworkFromBlueprint({
    id: 'patio-del-sol',
    title: 'Patio del Sol',
    world: 'Arquitectura Mediterránea',
    width: W,
    height: H,
    layers: DEFAULT_MEDITERRANEAN_LAYERS,
    palette: MEDITERRANEAN_PALETTE,
    regions: REGIONS,
  });
}
