import type { ArtworkRegionDef, BuiltArtwork, MaterialId, RegionShape } from '../core/types';
import { MEDITERRANEAN_PALETTE } from '../materials/palette';
import { buildArtworkFromBlueprint, DEFAULT_MEDITERRANEAN_LAYERS } from './generator';

const W = 1600;
const H = 1000;

const MAT_NUM: Readonly<Record<MaterialId, number>> = {
  limewash: 1,
  lime_shadow: 2,
  aegean_watercolor: 3,
  terracotta_oil: 4,
  ceramic_glaze: 5,
  bougainvillea: 6,
  olive_foliage: 7,
  gold_leaf: 8,
};

function createRegionBuilder() {
  const regions: ArtworkRegionDef[] = [];
  let nextId = 1;

  function add(
    layer: number,
    materialId: MaterialId,
    semanticGroup: string,
    shape: RegionShape,
    opts?: {
      tintShift?: number;
      opacity?: number;
      strokeWidth?: number;
      omitStroke?: boolean;
    },
  ): void {
    regions.push({
      id: nextId++,
      layer,
      numberId: MAT_NUM[materialId],
      materialId,
      semanticGroup,
      shape,
      tintShift: opts?.tintShift,
      opacity: opts?.opacity,
      strokeWidth: opts?.strokeWidth,
      omitStroke: opts?.omitStroke,
    });
  }

  function addHouse(
    layer: number,
    x: number,
    y: number,
    w: number,
    h: number,
    sideW: number,
    opts?: {
      roof?: 'flat' | 'gable' | 'dome';
      door?: boolean;
      windows?: number;
      tint?: number;
      group?: string;
    },
  ): void {
    const group = opts?.group ?? 'village_houses';
    // Fachada encalada frontal
    add(layer, 'limewash', group, { kind: 'rect', x, y, w, h, r: 2 }, { tintShift: opts?.tint ?? 0 });
    // Muro lateral en sombra
    if (sideW > 0) {
      const skew = Math.round(h * 0.08);
      add(
        layer,
        'lime_shadow',
        group,
        {
          kind: 'poly',
          points: [
            [x + w, y],
            [x + w + sideW, y + skew],
            [x + w + sideW, y + h],
            [x + w, y + h],
          ],
        },
        { tintShift: opts?.tint ? opts.tint * 0.6 : 0 },
      );
    }
    // Cubierta / cúpula
    if (opts?.roof === 'gable') {
      add(layer, 'terracotta_oil', 'roofs', {
        kind: 'poly',
        points: [
          [x - 8, y + 2],
          [x + w * 0.52, y - Math.max(26, w * 0.24)],
          [x + w + sideW * 0.85, y + Math.round(h * 0.07)],
        ],
      });
    } else if (opts?.roof === 'dome') {
      const rx = w * 0.44;
      const ry = rx * 0.88;
      const cx = x + w * 0.5;
      add(layer, 'limewash', 'dome_drum', {
        kind: 'rect',
        x: cx - rx - 4,
        y: y - 18,
        w: (rx + 4) * 2,
        h: 22,
        r: 2,
      });
      add(layer, 'aegean_watercolor', 'domes', {
        kind: 'dome',
        cx,
        baseY: y - 16,
        rx,
        ry,
      });
      add(layer, 'gold_leaf', 'dome_finial', {
        kind: 'ellipse',
        cx,
        cy: y - 16 - ry * 1.18 - 10,
        rx: 9,
        ry: 9,
      });
    } else {
      add(layer, 'lime_shadow', 'roofs', {
        kind: 'poly',
        points: [
          [x - 2, y],
          [x + 12, y - 12],
          [x + w + sideW - 2, y - 6],
          [x + w + sideW, y + Math.round(h * 0.08)],
        ],
      }, { tintShift: 0.04 });
    }
    // Puerta arqueada
    if (opts?.door) {
      const dw = Math.max(26, Math.min(44, w * 0.3));
      const dh = Math.max(46, Math.min(72, h * 0.52));
      add(layer, 'ceramic_glaze', 'doors', {
        kind: 'rect',
        x: x + (w - dw) * 0.5,
        y: y + h - dh,
        w: dw,
        h: dh,
        r: Math.round(dw * 0.48),
      });
    }
    // Ventanas
    const winCount = opts?.windows ?? 0;
    if (winCount > 0) {
      const ww = Math.max(20, Math.min(28, w / (winCount + 2.2)));
      const wh = Math.max(28, Math.min(36, h * 0.28));
      const gap = (w - winCount * ww) / (winCount + 1);
      for (let i = 0; i < winCount; i++) {
        add(layer, 'ceramic_glaze', 'windows', {
          kind: 'rect',
          x: x + gap + i * (ww + gap),
          y: y + h * 0.22,
          w: ww,
          h: wh,
          r: 4,
        }, { tintShift: i % 2 === 0 ? 0.02 : -0.04 });
      }
    }
  }

  function addSailboat(x: number, y: number, scale: number, hullMat: MaterialId): void {
    // Casco
    add(2, hullMat, 'sailboat', {
      kind: 'poly',
      points: [
        [x - 42 * scale, y],
        [x + 48 * scale, y],
        [x + 34 * scale, y + 18 * scale],
        [x - 30 * scale, y + 18 * scale],
      ],
    });
    // Vela mayor
    add(2, 'limewash', 'sailboat', {
      kind: 'poly',
      points: [
        [x - 4 * scale, y - 4 * scale],
        [x - 4 * scale, y - 92 * scale],
        [x - 40 * scale, y - 10 * scale],
      ],
    });
    // Foque
    add(2, 'limewash', 'sailboat', {
      kind: 'poly',
      points: [
        [x + 4 * scale, y - 4 * scale],
        [x + 4 * scale, y - 74 * scale],
        [x + 38 * scale, y - 8 * scale],
      ],
    }, { tintShift: -0.03 });
  }

  function addLantern(x: number, y: number, scale: number): void {
    // Sombrero del farol
    add(5, 'terracotta_oil', 'lanterns', {
      kind: 'poly',
      points: [
        [x - 28 * scale, y - 18 * scale],
        [x, y - 42 * scale],
        [x + 28 * scale, y - 18 * scale],
      ],
    }, { tintShift: -0.08 });
    // Cuerpo de cristal dorado
    add(5, 'gold_leaf', 'lanterns', {
      kind: 'poly',
      points: [
        [x - 22 * scale, y - 18 * scale],
        [x + 22 * scale, y - 18 * scale],
        [x + 15 * scale, y + 26 * scale],
        [x - 15 * scale, y + 26 * scale],
      ],
    }, { tintShift: 0.04 });
    // Base del farol
    add(5, 'terracotta_oil', 'lanterns', {
      kind: 'poly',
      points: [
        [x - 16 * scale, y + 26 * scale],
        [x + 16 * scale, y + 26 * scale],
        [x, y + 40 * scale],
      ],
    }, { tintShift: -0.08 });
  }

  return { regions, add, addHouse, addSailboat, addLantern };
}

/**
 * Obra piloto del Hito 2: "Terraza sobre el Egeo"
 * Composición editorial mediterránea en 5 capas (~215 regiones) a 1600x1000.
 */
export function buildTerrazaSobreElEgeo(): BuiltArtwork {
  const { regions, add, addHouse, addSailboat, addLantern } = createRegionBuilder();

  // =========================================================================
  // CAPA 1: Cielo y horizonte (~32 regiones)
  // =========================================================================
  const skyBands: ReadonlyArray<{
    y0: number;
    y1: number;
    mat: MaterialId;
    splits: number[];
    tint: number;
  }> = [
    { y0: 0, y1: 115, mat: 'lime_shadow', splits: [0, 340, 720, 1080, 1380, W], tint: 0.09 },
    { y0: 115, y1: 235, mat: 'lime_shadow', splits: [0, 420, 820, 1210, W], tint: 0.14 },
    { y0: 235, y1: 350, mat: 'limewash', splits: [0, 390, 790, 1180, W], tint: 0.02 },
    { y0: 350, y1: 455, mat: 'limewash', splits: [0, 310, 620, 960, 1290, W], tint: 0.04 },
  ];

  for (const band of skyBands) {
    for (let i = 0; i < band.splits.length - 1; i++) {
      const x0 = band.splits[i] ?? 0;
      const x1 = band.splits[i + 1] ?? W;
      const shift = (i % 2 === 0 ? 0.015 : -0.015) + band.tint;
      add(1, band.mat, 'sky', { kind: 'rect', x: x0, y: band.y0, w: x1 - x0, h: band.y1 - band.y0 + 2 }, {
        tintShift: shift,
        strokeWidth: 1.5,
      });
    }
  }

  // Sol mediterráneo y aureolas cálidas
  add(1, 'gold_leaf', 'sun', { kind: 'ellipse', cx: 800, cy: 235, rx: 148, ry: 148 }, { tintShift: 0.09, opacity: 0.55 });
  add(1, 'gold_leaf', 'sun', { kind: 'ellipse', cx: 800, cy: 235, rx: 102, ry: 102 }, { tintShift: 0.05 });
  add(1, 'limewash', 'sun', { kind: 'ellipse', cx: 800, cy: 235, rx: 64, ry: 64 }, { tintShift: 0.04 });

  // Nubes estilizadas izquierda
  add(1, 'lime_shadow', 'clouds', { kind: 'ellipse', cx: 430, cy: 175, rx: 120, ry: 28 }, { tintShift: 0.08 });
  add(1, 'limewash', 'clouds', { kind: 'ellipse', cx: 385, cy: 158, rx: 94, ry: 26 });
  add(1, 'limewash', 'clouds', { kind: 'ellipse', cx: 482, cy: 162, rx: 72, ry: 22 });
  add(1, 'limewash', 'clouds', { kind: 'ellipse', cx: 560, cy: 270, rx: 86, ry: 20 });
  add(1, 'lime_shadow', 'clouds', { kind: 'ellipse', cx: 585, cy: 284, rx: 64, ry: 14 }, { tintShift: 0.1 });

  // Nubes estilizadas derecha
  add(1, 'lime_shadow', 'clouds', { kind: 'ellipse', cx: 1145, cy: 168, rx: 132, ry: 30 }, { tintShift: 0.08 });
  add(1, 'limewash', 'clouds', { kind: 'ellipse', cx: 1090, cy: 150, rx: 96, ry: 26 });
  add(1, 'limewash', 'clouds', { kind: 'ellipse', cx: 1196, cy: 156, rx: 84, ry: 24 });
  add(1, 'limewash', 'clouds', { kind: 'ellipse', cx: 1038, cy: 255, rx: 78, ry: 18 });
  add(1, 'lime_shadow', 'clouds', { kind: 'ellipse', cx: 1068, cy: 268, rx: 56, ry: 12 }, { tintShift: 0.1 });

  // =========================================================================
  // CAPA 2: Mar Egeo, islas lejanas, acantilados y veleros (~40 regiones)
  // =========================================================================
  const seaBands: ReadonlyArray<{
    y0: number;
    y1: number;
    mat: MaterialId;
    splits: number[];
    tint: number;
  }> = [
    { y0: 448, y1: 515, mat: 'aegean_watercolor', splits: [0, 320, 640, 960, 1280, W], tint: 0.07 },
    { y0: 515, y1: 590, mat: 'aegean_watercolor', splits: [0, 290, 580, 880, 1210, W], tint: 0.01 },
    { y0: 590, y1: 668, mat: 'aegean_watercolor', splits: [0, 360, 720, 1080, W], tint: -0.04 },
    { y0: 668, y1: 760, mat: 'ceramic_glaze', splits: [0, 340, 700, 1040, 1340, W], tint: -0.02 },
    { y0: 760, y1: H, mat: 'ceramic_glaze', splits: [0, 520, 1080, W], tint: -0.06 },
  ];

  for (const band of seaBands) {
    for (let i = 0; i < band.splits.length - 1; i++) {
      const x0 = band.splits[i] ?? 0;
      const x1 = band.splits[i + 1] ?? W;
      add(2, band.mat, 'sea', { kind: 'rect', x: x0, y: band.y0, w: x1 - x0, h: band.y1 - band.y0 + 2 }, {
        tintShift: band.tint + (i % 2 === 0 ? 0.018 : -0.018),
        strokeWidth: 1.6,
      });
    }
  }

  // Camino de sol dorado sobre el mar
  add(2, 'gold_leaf', 'sun_reflection', { kind: 'poly', points: [[732, 452], [868, 452], [912, 488], [688, 488]] }, { tintShift: 0.05 });
  add(2, 'gold_leaf', 'sun_reflection', { kind: 'ellipse', cx: 800, cy: 506, rx: 146, ry: 18 }, { tintShift: 0.03 });
  add(2, 'gold_leaf', 'sun_reflection', { kind: 'ellipse', cx: 798, cy: 544, rx: 112, ry: 16 });
  add(2, 'gold_leaf', 'sun_reflection', { kind: 'ellipse', cx: 806, cy: 582, rx: 86, ry: 14 }, { tintShift: -0.02 });
  add(2, 'gold_leaf', 'sun_reflection', { kind: 'ellipse', cx: 796, cy: 618, rx: 58, ry: 12 }, { tintShift: -0.03 });

  // Isla lejana izquierda (laderas en luz y sombra)
  add(2, 'lime_shadow', 'island', {
    kind: 'poly',
    points: [[245, 452], [350, 386], [460, 412], [548, 452]],
  }, { tintShift: -0.04 });
  add(2, 'limewash', 'island', {
    kind: 'poly',
    points: [[350, 386], [412, 400], [435, 452], [315, 452]],
  }, { tintShift: -0.06 });
  add(2, 'lime_shadow', 'island', {
    kind: 'poly',
    points: [[412, 400], [505, 426], [562, 452], [435, 452]],
  }, { tintShift: -0.1 });

  // Isla lejana derecha
  add(2, 'lime_shadow', 'island', {
    kind: 'poly',
    points: [[1020, 452], [1135, 392], [1238, 422], [1345, 452]],
  }, { tintShift: -0.06 });
  add(2, 'limewash', 'island', {
    kind: 'poly',
    points: [[1092, 414], [1165, 402], [1210, 452], [1072, 452]],
  }, { tintShift: -0.08 });

  // Acantilado rocoso izquierdo (facetas de terracota y olivo)
  add(2, 'terracotta_oil', 'cliff', {
    kind: 'poly',
    points: [[120, 720], [225, 560], [390, 595], [460, 735]],
  }, { tintShift: -0.08 });
  add(2, 'terracotta_oil', 'cliff', {
    kind: 'poly',
    points: [[225, 560], [360, 578], [418, 665], [270, 680]],
  }, { tintShift: -0.02 });
  add(2, 'olive_foliage', 'cliff_scrub', { kind: 'ellipse', cx: 335, cy: 562, rx: 58, ry: 22 }, { tintShift: -0.05 });

  // Acantilado rocoso derecho (base del pueblo)
  add(2, 'terracotta_oil', 'cliff', {
    kind: 'poly',
    points: [[960, 710], [1045, 545], [1320, 520], [1480, 720]],
  }, { tintShift: -0.1 });
  add(2, 'terracotta_oil', 'cliff', {
    kind: 'poly',
    points: [[1010, 620], [1145, 570], [1290, 608], [1380, 705]],
  }, { tintShift: -0.04 });
  add(2, 'terracotta_oil', 'cliff', {
    kind: 'poly',
    points: [[1115, 548], [1248, 525], [1340, 575], [1210, 595]],
  }, { tintShift: 0.02 });
  add(2, 'olive_foliage', 'cliff_scrub', { kind: 'ellipse', cx: 1085, cy: 556, rx: 54, ry: 24 }, { tintShift: -0.04 });
  add(2, 'olive_foliage', 'cliff_scrub', { kind: 'ellipse', cx: 1218, cy: 534, rx: 48, ry: 22 });

  // Dos veleros navegando por el Egeo
  addSailboat(612, 486, 0.86, 'terracotta_oil');
  addSailboat(938, 536, 0.72, 'ceramic_glaze');

  // =========================================================================
  // CAPA 3: Pueblo cicládico, cúpulas, molino y terrazas (~60 regiones)
  // =========================================================================
  // Muros de contención escalonados en el acantilado derecho
  add(3, 'limewash', 'terrace_walls', {
    kind: 'poly',
    points: [[965, 560], [1290, 538], [1290, 608], [965, 624]],
  }, { tintShift: -0.02 });
  add(3, 'lime_shadow', 'terrace_walls', {
    kind: 'poly',
    points: [[1005, 608], [1335, 592], [1335, 660], [1005, 672]],
  }, { tintShift: 0.02 });

  // Grupo de casas derechas altas (iglesia + cúpulas)
  addHouse(3, 1080, 344, 134, 118, 44, { roof: 'dome', windows: 2, group: 'village_church' });
  addHouse(3, 1212, 368, 96, 104, 34, { roof: 'gable', windows: 1, tint: 0.01 });
  addHouse(3, 988, 412, 112, 108, 36, { roof: 'flat', door: true, windows: 2 });
  addHouse(3, 1118, 448, 128, 112, 42, { roof: 'dome', door: true, windows: 1, group: 'village_church' });
  addHouse(3, 1244, 466, 98, 94, 34, { roof: 'flat', windows: 2, tint: -0.02 });
  addHouse(3, 942, 496, 96, 86, 30, { roof: 'gable', door: true });

  // Grupo de casas y molino en el flanco izquierdo
  addHouse(3, 304, 444, 106, 96, 34, { roof: 'dome', door: true, windows: 1, group: 'village_west' });
  addHouse(3, 410, 478, 94, 86, 30, { roof: 'flat', windows: 2, tint: -0.01 });
  addHouse(3, 250, 504, 86, 78, 28, { roof: 'gable', windows: 1 });

  // Molino de viento cicládico icónico (izquierda alta)
  add(3, 'limewash', 'windmill', {
    kind: 'poly',
    points: [[470, 492], [486, 376], [546, 376], [562, 492]],
  });
  add(3, 'lime_shadow', 'windmill', {
    kind: 'poly',
    points: [[546, 376], [562, 492], [582, 492], [564, 384]],
  });
  add(3, 'terracotta_oil', 'windmill', {
    kind: 'poly',
    points: [[478, 378], [520, 326], [568, 378]],
  });
  add(3, 'ceramic_glaze', 'windmill', { kind: 'rect', x: 504, y: 440, w: 28, h: 52, r: 12 });
  // Cuatro aspas del molino
  add(3, 'limewash', 'windmill_sails', {
    kind: 'poly',
    points: [[522, 358], [456, 300], [472, 286], [534, 348]],
  });
  add(3, 'limewash', 'windmill_sails', {
    kind: 'poly',
    points: [[522, 358], [586, 300], [600, 316], [534, 370]],
  });
  add(3, 'limewash', 'windmill_sails', {
    kind: 'poly',
    points: [[522, 358], [578, 422], [560, 434], [510, 370]],
  });
  add(3, 'limewash', 'windmill_sails', {
    kind: 'poly',
    points: [[522, 358], [462, 420], [450, 404], [510, 348]],
  });
  add(3, 'gold_leaf', 'windmill', { kind: 'ellipse', cx: 522, cy: 358, rx: 12, ry: 12 });

  // Cipreses y olivos entre las casitas del pueblo
  add(3, 'olive_foliage', 'village_trees', { kind: 'ellipse', cx: 454, cy: 486, rx: 18, ry: 48 }, { tintShift: -0.05 });
  add(3, 'olive_foliage', 'village_trees', { kind: 'ellipse', cx: 1054, cy: 472, rx: 20, ry: 46 }, { tintShift: -0.04 });
  add(3, 'olive_foliage', 'village_trees', { kind: 'ellipse', cx: 1234, cy: 446, rx: 18, ry: 40 });
  add(3, 'bougainvillea', 'village_flowers', { kind: 'ellipse', cx: 1094, cy: 498, rx: 32, ry: 20 });
  add(3, 'bougainvillea', 'village_flowers', { kind: 'ellipse', cx: 392, cy: 520, rx: 28, ry: 18 });

  // Campanario discreto junto a la iglesia derecha
  add(3, 'limewash', 'belltower', { kind: 'rect', x: 1022, y: 318, w: 50, h: 98, r: 3 });
  add(3, 'aegean_watercolor', 'belltower', { kind: 'rect', x: 1034, y: 344, w: 26, h: 36, r: 12 });
  add(3, 'gold_leaf', 'belltower', { kind: 'ellipse', cx: 1047, cy: 306, rx: 10, ry: 10 });

  // =========================================================================
  // CAPA 4: Primer plano — terraza, arco, escalones, gato, macetas y buganvillas (~62 regiones)
  // =========================================================================
  // Suelo enlosado de la terraza (filas con perspectiva)
  const tileRows: ReadonlyArray<{ y0: number; y1: number; cols: number; baseShift: number }> = [
    { y0: 668, y1: 726, cols: 6, baseShift: 0.06 },
    { y0: 726, y1: 792, cols: 5, baseShift: 0.02 },
    { y0: 792, y1: 868, cols: 4, baseShift: -0.02 },
  ];
  for (let r = 0; r < tileRows.length; r++) {
    const row = tileRows[r];
    if (!row) continue;
    const xLeftTop = 210 - r * 36;
    const xRightTop = 1390 + r * 36;
    const xLeftBot = 210 - (r + 1) * 36;
    const xRightBot = 1390 + (r + 1) * 36;
    for (let c = 0; c < row.cols; c++) {
      const t0 = c / row.cols;
      const t1 = (c + 1) / row.cols;
      const isAccent = (r === 1 && (c === 1 || c === 3)) || (r === 2 && c === 2);
      add(4, isAccent ? 'ceramic_glaze' : 'terracotta_oil', 'terrace_floor', {
        kind: 'poly',
        points: [
          [xLeftTop + (xRightTop - xLeftTop) * t0, row.y0],
          [xLeftTop + (xRightTop - xLeftTop) * t1, row.y0],
          [xLeftBot + (xRightBot - xLeftBot) * t1, row.y1],
          [xLeftBot + (xRightBot - xLeftBot) * t0, row.y1],
        ],
      }, { tintShift: row.baseShift + (c % 2 === 0 ? 0.02 : -0.02) });
    }
  }

  // Escalones frontales encalados y en sombra
  add(4, 'limewash', 'steps', { kind: 'rect', x: 260, y: 864, w: 540, h: 48 });
  add(4, 'limewash', 'steps', { kind: 'rect', x: 800, y: 864, w: 540, h: 48 }, { tintShift: -0.02 });
  add(4, 'lime_shadow', 'steps', { kind: 'rect', x: 220, y: 912, w: 580, h: 44 });
  add(4, 'lime_shadow', 'steps', { kind: 'rect', x: 800, y: 912, w: 580, h: 44 }, { tintShift: -0.03 });
  add(4, 'limewash', 'steps', { kind: 'rect', x: 180, y: 956, w: 1240, h: 44 }, { tintShift: -0.03 });

  // Balaustradas laterales con remate
  add(4, 'limewash', 'balustrade', { kind: 'rect', x: 230, y: 604, w: 290, h: 72, r: 4 });
  add(4, 'lime_shadow', 'balustrade', { kind: 'rect', x: 222, y: 586, w: 306, h: 22, r: 6 }, { tintShift: 0.05 });
  add(4, 'limewash', 'balustrade', { kind: 'rect', x: 1080, y: 604, w: 290, h: 72, r: 4 });
  add(4, 'lime_shadow', 'balustrade', { kind: 'rect', x: 1072, y: 586, w: 306, h: 22, r: 6 }, { tintShift: 0.05 });

  // Pilastras de la balaustrada
  add(4, 'limewash', 'balustrade', { kind: 'rect', x: 500, y: 570, w: 56, h: 112, r: 4 });
  add(4, 'lime_shadow', 'balustrade', { kind: 'rect', x: 492, y: 556, w: 72, h: 18, r: 4 }, { tintShift: 0.04 });
  add(4, 'limewash', 'balustrade', { kind: 'rect', x: 1044, y: 570, w: 56, h: 112, r: 4 });
  add(4, 'lime_shadow', 'balustrade', { kind: 'rect', x: 1036, y: 556, w: 72, h: 18, r: 4 }, { tintShift: 0.04 });

  // Gran arco encalado frontal
  add(4, 'limewash', 'main_arch', {
    kind: 'archFrame',
    x: 0,
    y: 0,
    w: W,
    h: H,
    openingX: 250,
    openingY: 82,
    openingW: 1100,
    openingH: 922,
    openingArchR: 550,
  }, { strokeWidth: 3.4 });

  // Bloques decorativos e intradós en sombra del gran arco
  add(4, 'lime_shadow', 'main_arch_shadow', {
    kind: 'poly',
    points: [[250, 620], [308, 620], [308, H], [250, H]],
  });
  add(4, 'lime_shadow', 'main_arch_shadow', {
    kind: 'poly',
    points: [[1292, 620], [1350, 620], [1350, H], [1292, H]],
  });
  // Paneles arquitectónicos laterales para dar textura y ritmo de pintado
  add(4, 'lime_shadow', 'arch_panels', { kind: 'rect', x: 36, y: 660, w: 174, h: 280, r: 8 }, { tintShift: 0.08 });
  add(4, 'lime_shadow', 'arch_panels', { kind: 'rect', x: 1390, y: 660, w: 174, h: 280, r: 8 }, { tintShift: 0.08 });
  // Azulejos enmarcados en los muros laterales
  add(4, 'ceramic_glaze', 'wall_tiles', { kind: 'rect', x: 64, y: 716, w: 118, h: 118, r: 10 });
  add(4, 'gold_leaf', 'wall_tiles', { kind: 'ellipse', cx: 123, cy: 775, rx: 32, ry: 32 });
  add(4, 'ceramic_glaze', 'wall_tiles', { kind: 'rect', x: 1418, y: 716, w: 118, h: 118, r: 10 });
  add(4, 'gold_leaf', 'wall_tiles', { kind: 'ellipse', cx: 1477, cy: 775, rx: 32, ry: 32 });

  // Gato dormido acurrucado en el escalón derecho
  add(4, 'gold_leaf', 'cat', { kind: 'ellipse', cx: 1002, cy: 848, rx: 46, ry: 26 }, { tintShift: -0.06 });
  add(4, 'limewash', 'cat', { kind: 'ellipse', cx: 992, cy: 854, rx: 28, ry: 15 }, { tintShift: -0.02 });
  add(4, 'gold_leaf', 'cat', { kind: 'ellipse', cx: 960, cy: 836, rx: 20, ry: 17 }, { tintShift: -0.04 });
  add(4, 'terracotta_oil', 'cat', { kind: 'poly', points: [[945, 824], [952, 804], [964, 822]] }, { tintShift: 0.04 });
  add(4, 'terracotta_oil', 'cat', { kind: 'poly', points: [[962, 821], [972, 804], [978, 825]] }, { tintShift: 0.04 });

  // Maceta izquierda (terracota con borde) + planta de olivo
  add(4, 'terracotta_oil', 'pots', {
    kind: 'poly',
    points: [[364, 718], [486, 718], [464, 836], [386, 836]],
  });
  add(4, 'terracotta_oil', 'pots', { kind: 'rect', x: 350, y: 696, w: 150, h: 28, r: 6 }, { tintShift: 0.05 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 425, cy: 626, rx: 72, ry: 58 }, { tintShift: -0.04 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 368, cy: 648, rx: 48, ry: 38 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 482, cy: 648, rx: 46, ry: 36 }, { tintShift: 0.05 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 425, cy: 572, rx: 48, ry: 34 }, { tintShift: 0.06 });

  // Maceta pequeña junto a la balaustrada izquierda
  add(4, 'ceramic_glaze', 'pots', {
    kind: 'poly',
    points: [[516, 740], [588, 740], [576, 816], [528, 816]],
  }, { tintShift: 0.03 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 552, cy: 706, rx: 38, ry: 30 }, { tintShift: 0.04 });

  // Maceta derecha grande (terracota) + limonero con limones dorados
  add(4, 'terracotta_oil', 'pots', {
    kind: 'poly',
    points: [[1120, 710], [1248, 710], [1224, 836], [1144, 836]],
  }, { tintShift: -0.02 });
  add(4, 'terracotta_oil', 'pots', { kind: 'rect', x: 1106, y: 688, w: 156, h: 28, r: 6 }, { tintShift: 0.04 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1184, cy: 616, rx: 76, ry: 60 }, { tintShift: -0.05 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1126, cy: 640, rx: 48, ry: 36 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1244, cy: 640, rx: 48, ry: 36 }, { tintShift: 0.04 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1184, cy: 560, rx: 52, ry: 36 }, { tintShift: 0.05 });
  add(4, 'gold_leaf', 'lemons', { kind: 'ellipse', cx: 1152, cy: 608, rx: 14, ry: 12 });
  add(4, 'gold_leaf', 'lemons', { kind: 'ellipse', cx: 1218, cy: 618, rx: 13, ry: 11 });
  add(4, 'gold_leaf', 'lemons', { kind: 'ellipse', cx: 1184, cy: 572, rx: 12, ry: 11 });

  // Cascada exuberante de buganvilla superior izquierda
  const bougLeft: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [390, 178, 108, 66, 0.0],
    [515, 134, 88, 52, 0.04],
    [312, 266, 86, 74, -0.05],
    [276, 366, 68, 72, 0.03],
    [388, 290, 62, 46, -0.03],
    [474, 212, 60, 44, 0.05],
    [614, 104, 68, 40, -0.02],
  ];
  for (const [cx, cy, rx, ry, tint] of bougLeft) {
    add(4, 'bougainvillea', 'bougainvillea', { kind: 'ellipse', cx, cy, rx, ry }, { tintShift: tint });
  }
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 432, cy: 256, rx: 54, ry: 30, rotation: -0.4 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 344, cy: 368, rx: 46, ry: 26, rotation: 0.35 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 560, cy: 170, rx: 44, ry: 24, rotation: -0.25 });

  // Cascada exuberante de buganvilla superior derecha
  const bougRight: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [1205, 184, 104, 64, 0.0],
    [1082, 136, 86, 52, 0.04],
    [1284, 272, 82, 72, -0.04],
    [1318, 368, 66, 68, 0.03],
    [1208, 296, 58, 44, -0.05],
    [1122, 216, 58, 42, 0.05],
    [986, 106, 64, 38, -0.02],
  ];
  for (const [cx, cy, rx, ry, tint] of bougRight) {
    add(4, 'bougainvillea', 'bougainvillea', { kind: 'ellipse', cx, cy, rx, ry }, { tintShift: tint });
  }
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1164, cy: 262, rx: 52, ry: 30, rotation: 0.4 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1252, cy: 372, rx: 46, ry: 26, rotation: -0.35 });
  add(4, 'olive_foliage', 'foliage', { kind: 'ellipse', cx: 1038, cy: 172, rx: 44, ry: 24, rotation: 0.25 });

  // =========================================================================
  // CAPA 5: Luz, sombras proyectadas, rayos solares y faroles (~26 regiones)
  // =========================================================================
  // Rayos diagonales cálidos del sol atravesando el arco (translúcidos)
  add(5, 'gold_leaf', 'sunbeams', {
    kind: 'poly',
    points: [[720, 120], [835, 120], [640, 860], [450, 860]],
  }, { opacity: 0.22, omitStroke: false, strokeWidth: 1.4, tintShift: 0.08 });
  add(5, 'gold_leaf', 'sunbeams', {
    kind: 'poly',
    points: [[845, 160], [935, 185], [880, 860], [725, 860]],
  }, { opacity: 0.18, strokeWidth: 1.4, tintShift: 0.08 });
  add(5, 'gold_leaf', 'sunbeams', {
    kind: 'poly',
    points: [[955, 220], [1020, 260], [1110, 820], [970, 820]],
  }, { opacity: 0.16, strokeWidth: 1.4, tintShift: 0.08 });

  // Sombras frescas proyectadas sobre la terraza
  add(5, 'lime_shadow', 'cast_shadows', {
    kind: 'poly',
    points: [[386, 836], [464, 836], [568, 864], [430, 864]],
  }, { opacity: 0.42, strokeWidth: 1.4, tintShift: -0.06 });
  add(5, 'lime_shadow', 'cast_shadows', {
    kind: 'poly',
    points: [[1144, 836], [1224, 836], [1310, 864], [1180, 864]],
  }, { opacity: 0.42, strokeWidth: 1.4, tintShift: -0.06 });
  add(5, 'lime_shadow', 'cast_shadows', {
    kind: 'poly',
    points: [[250, 676], [360, 740], [295, 796], [225, 720]],
  }, { opacity: 0.34, strokeWidth: 1.4, tintShift: -0.05 });

  // Tres faroles mediterráneos detallados (izquierdo, derecho y superior central)
  addLantern(124, 424, 1.15);
  addLantern(1476, 424, 1.15);
  addLantern(800, 148, 0.88);

  // Destellos dorados en el agua y borde del arco
  add(5, 'gold_leaf', 'sparkles', { kind: 'ellipse', cx: 696, cy: 528, rx: 28, ry: 12 }, { opacity: 0.82 });
  add(5, 'gold_leaf', 'sparkles', { kind: 'ellipse', cx: 882, cy: 562, rx: 24, ry: 11 }, { opacity: 0.82 });
  add(5, 'gold_leaf', 'sparkles', { kind: 'ellipse', cx: 742, cy: 616, rx: 26, ry: 11 }, { opacity: 0.78 });
  add(5, 'gold_leaf', 'sparkles', { kind: 'ellipse', cx: 848, cy: 652, rx: 22, ry: 10 }, { opacity: 0.76 });

  // Placas ornamentales superiores
  add(5, 'ceramic_glaze', 'arch_ornaments', { kind: 'ellipse', cx: 124, cy: 264, rx: 28, ry: 28 });
  add(5, 'ceramic_glaze', 'arch_ornaments', { kind: 'ellipse', cx: 1476, cy: 264, rx: 28, ry: 28 });
  add(5, 'gold_leaf', 'arch_ornaments', { kind: 'ellipse', cx: 124, cy: 264, rx: 14, ry: 14 });
  add(5, 'gold_leaf', 'arch_ornaments', { kind: 'ellipse', cx: 1476, cy: 264, rx: 14, ry: 14 });

  // Acentos suaves de luz sobre la barandilla
  add(5, 'limewash', 'highlights', { kind: 'rect', x: 248, y: 588, w: 204, h: 16, r: 4 }, { opacity: 0.65 });
  add(5, 'limewash', 'highlights', { kind: 'rect', x: 1148, y: 588, w: 204, h: 16, r: 4 }, { opacity: 0.65 });

  return buildArtworkFromBlueprint({
    id: 'terraza-sobre-el-egeo',
    title: 'Terraza sobre el Egeo',
    world: 'Arquitectura Mediterránea',
    width: W,
    height: H,
    layers: DEFAULT_MEDITERRANEAN_LAYERS,
    palette: MEDITERRANEAN_PALETTE,
    regions,
  });
}
