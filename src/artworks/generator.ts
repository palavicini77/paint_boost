import type {
  ArtworkRegionDef,
  BuiltArtwork,
  LayerArtworkData,
  LayerDef,
  MaterialDef,
  RegionRuntimeMeta,
  RegionShape,
  RgbColor,
} from '../core/types';
import { getMaterial } from '../materials/palette';

export const DEFAULT_MEDITERRANEAN_LAYERS: ReadonlyArray<LayerDef> = [
  { index: 1, name: 'Cielo y horizonte', roman: 'I', parallax: 0.15 },
  { index: 2, name: 'Mar y acantilados', roman: 'II', parallax: 0.35, ambientKey: 'sea' },
  { index: 3, name: 'Pueblo, arcos y terrazas', roman: 'III', parallax: 0.65, ambientKey: 'village' },
  { index: 4, name: 'Primer plano', roman: 'IV', parallax: 1.0, ambientKey: 'foliage' },
  { index: 5, name: 'Luz y atmósfera', roman: 'V', parallax: 1.15, ambientKey: 'lanterns' },
];

export interface SceneBlueprint {
  readonly id: string;
  readonly title: string;
  readonly world: string;
  readonly width: number;
  readonly height: number;
  readonly layers: ReadonlyArray<LayerDef>;
  readonly palette: ReadonlyArray<MaterialDef>;
  readonly regions: ReadonlyArray<ArtworkRegionDef>;
}

interface IntRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function getShapeBounds(shape: RegionShape, width: number, height: number, pad = 6): IntRect {
  let minX = 0;
  let minY = 0;
  let maxX = width;
  let maxY = height;

  switch (shape.kind) {
    case 'rect': {
      minX = shape.x;
      minY = shape.y;
      maxX = shape.x + shape.w;
      maxY = shape.y + shape.h;
      break;
    }
    case 'ellipse': {
      const r = Math.max(shape.rx, shape.ry);
      const rx = shape.rotation ? r : shape.rx;
      const ry = shape.rotation ? r : shape.ry;
      minX = shape.cx - rx;
      minY = shape.cy - ry;
      maxX = shape.cx + rx;
      maxY = shape.cy + ry;
      break;
    }
    case 'poly': {
      minX = Infinity;
      minY = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      for (const [px, py] of shape.points) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
      break;
    }
    case 'dome': {
      minX = shape.cx - shape.rx;
      maxX = shape.cx + shape.rx;
      minY = shape.baseY - shape.ry * 1.24;
      maxY = shape.baseY;
      break;
    }
    case 'archFrame': {
      minX = shape.x;
      minY = shape.y;
      maxX = shape.x + shape.w;
      maxY = shape.y + shape.h;
      break;
    }
    case 'path': {
      minX = shape.bounds[0];
      minY = shape.bounds[1];
      maxX = shape.bounds[2];
      maxY = shape.bounds[3];
      break;
    }
  }

  const x0 = Math.max(0, Math.floor(minX - pad));
  const y0 = Math.max(0, Math.floor(minY - pad));
  const x1 = Math.min(width, Math.ceil(maxX + pad));
  const y1 = Math.min(height, Math.ceil(maxY + pad));
  return {
    x: x0,
    y: y0,
    w: Math.max(0, x1 - x0),
    h: Math.max(0, y1 - y0),
  };
}

function traceShape(ctx: CanvasRenderingContext2D, shape: RegionShape): void {
  ctx.beginPath();
  switch (shape.kind) {
    case 'rect': {
      const r = shape.r ?? 0;
      if (r > 0 && typeof ctx.roundRect === 'function') {
        ctx.roundRect(shape.x, shape.y, shape.w, shape.h, r);
      } else {
        ctx.rect(shape.x, shape.y, shape.w, shape.h);
      }
      break;
    }
    case 'ellipse': {
      ctx.ellipse(shape.cx, shape.cy, shape.rx, shape.ry, shape.rotation ?? 0, 0, Math.PI * 2);
      break;
    }
    case 'poly': {
      const first = shape.points[0];
      if (!first) return;
      ctx.moveTo(first[0], first[1]);
      for (let i = 1; i < shape.points.length; i++) {
        const pt = shape.points[i];
        if (pt) ctx.lineTo(pt[0], pt[1]);
      }
      ctx.closePath();
      break;
    }
    case 'dome': {
      ctx.moveTo(shape.cx - shape.rx, shape.baseY);
      ctx.bezierCurveTo(
        shape.cx - shape.rx,
        shape.baseY - shape.ry * 0.92,
        shape.cx - shape.rx * 0.42,
        shape.baseY - shape.ry * 1.15,
        shape.cx,
        shape.baseY - shape.ry * 1.18,
      );
      ctx.bezierCurveTo(
        shape.cx + shape.rx * 0.42,
        shape.baseY - shape.ry * 1.15,
        shape.cx + shape.rx,
        shape.baseY - shape.ry * 0.92,
        shape.cx + shape.rx,
        shape.baseY,
      );
      ctx.closePath();
      break;
    }
    case 'archFrame': {
      ctx.rect(shape.x, shape.y, shape.w, shape.h);
      const ox = shape.openingX;
      const oy = shape.openingY;
      const ow = shape.openingW;
      const oh = shape.openingH;
      const r = Math.min(shape.openingArchR, ow * 0.5, oh * 0.6);
      const archCenterX = ox + ow * 0.5;
      const archCenterY = oy + r;

      ctx.moveTo(ox, oy + oh);
      ctx.lineTo(ox, archCenterY);
      ctx.arc(archCenterX, archCenterY, r, Math.PI, 0, false);
      ctx.lineTo(ox + ow, oy + oh);
      ctx.closePath();
      break;
    }
    case 'path': {
      shape.commands(ctx);
      break;
    }
  }
}

function shiftRgb(rgb: RgbColor, shift: number): RgbColor {
  if (shift === 0) return rgb;
  const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
  return [clamp(rgb[0] + shift), clamp(rgb[1] + shift), clamp(rgb[2] + shift)];
}

/**
 * Punto interior garantizado dentro de la región usando el tramo horizontal
 * contiguo más largo cercano al centroide vertical.
 */
function computeInteriorLabelPoint(
  idBuffer: Uint16Array,
  width: number,
  height: number,
  regionId: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  centroidX: number,
  centroidY: number,
): readonly [number, number] {
  const sampleRows: number[] = [];
  const rowSpan = maxY - minY;
  const preferredY = Math.round(centroidY);
  sampleRows.push(preferredY);

  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    sampleRows.push(Math.round(minY + (rowSpan * i) / steps));
  }

  let bestScore = -1;
  let bestX = Math.round(centroidX);
  let bestY = preferredY;

  for (const y of sampleRows) {
    if (y < 0 || y >= height) continue;
    const rowOffset = y * width;
    let runStart = -1;
    let runLen = 0;

    for (let x = minX; x <= maxX + 1; x++) {
      const inside = x <= maxX && x >= 0 && x < width && idBuffer[rowOffset + x] === regionId;
      if (inside) {
        if (runStart < 0) runStart = x;
        runLen++;
      } else if (runStart >= 0) {
        const midX = runStart + (runLen - 1) * 0.5;
        const distPenalty = Math.abs(y - centroidY) * 0.45 + Math.abs(midX - centroidX) * 0.25;
        const score = runLen - distPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestX = midX;
          bestY = y;
        }
        runStart = -1;
        runLen = 0;
      }
    }
  }

  return [bestX / width, bestY / height];
}

export function buildArtworkFromBlueprint(blueprint: SceneBlueprint): BuiltArtwork {
  const { width, height } = blueprint;
  const pixelCount = width * height;

  // Validar IDs únicos y dentro del rango de la textura de estado (1..511).
  const seenIds = new Set<number>();
  for (const def of blueprint.regions) {
    if (def.id <= 0 || def.id >= 512) {
      throw new Error(`regionId fuera de rango (1..511): ${def.id} en ${blueprint.id}`);
    }
    if (seenIds.has(def.id)) {
      throw new Error(`regionId duplicado: ${def.id} en ${blueprint.id}`);
    }
    seenIds.add(def.id);
  }

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!maskCtx) {
    throw new Error('No se pudo inicializar Canvas2D para generar los ID-Maps.');
  }

  const regionsByLayer = new Map<number, ArtworkRegionDef[]>();
  for (const layerDef of blueprint.layers) {
    regionsByLayer.set(layerDef.index, []);
  }
  for (const def of blueprint.regions) {
    let list = regionsByLayer.get(def.layer);
    if (!list) {
      list = [];
      regionsByLayer.set(def.layer, list);
    }
    list.push(def);
  }

  const builtLayers: LayerArtworkData[] = [];
  const layerByIndex = new Map<number, LayerArtworkData>();
  const allRegions: RegionRuntimeMeta[] = [];
  const regionById = new Map<number, RegionRuntimeMeta>();

  interface Acc {
    count: number;
    sumX: number;
    sumY: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }

  for (const layerDef of blueprint.layers) {
    const defs = regionsByLayer.get(layerDef.index) ?? [];
    const idBuffer = new Uint16Array(pixelCount);

    const linesCanvas = document.createElement('canvas');
    linesCanvas.width = width;
    linesCanvas.height = height;
    const linesCtx = linesCanvas.getContext('2d');
    if (!linesCtx) {
      throw new Error('No se pudo inicializar Canvas2D para los contornos de capa.');
    }
    linesCtx.clearRect(0, 0, width, height);
    linesCtx.lineJoin = 'round';
    linesCtx.lineCap = 'round';
    linesCtx.strokeStyle = '#3C4654';

    const defById = new Map<number, ArtworkRegionDef>();

    for (const def of defs) {
      defById.set(def.id, def);
      const bounds = getShapeBounds(def.shape, width, height, 6);
      if (bounds.w <= 0 || bounds.h <= 0) continue;

      // 1. Limpiar y rasterizar únicamente el bounding box de esta región.
      maskCtx.clearRect(bounds.x, bounds.y, bounds.w, bounds.h);
      maskCtx.fillStyle = '#FFFFFF';
      traceShape(maskCtx, def.shape);
      if (def.shape.kind === 'archFrame') {
        maskCtx.fill('evenodd');
      } else {
        maskCtx.fill();
      }

      const img = maskCtx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h).data;
      for (let ly = 0; ly < bounds.h; ly++) {
        const destRow = (bounds.y + ly) * width + bounds.x;
        const srcRow = ly * bounds.w;
        for (let lx = 0; lx < bounds.w; lx++) {
          const alpha = img[(srcRow + lx) * 4 + 3] ?? 0;
          if (alpha >= 128) {
            idBuffer[destRow + lx] = def.id;
          }
        }
      }

      // 2. Limpiar trazos previos cubiertos dentro de la misma capa y dibujar borde actual.
      if (!def.omitStroke || (def.opacity ?? 1) >= 0.99) {
        linesCtx.save();
        linesCtx.globalCompositeOperation = 'destination-out';
        traceShape(linesCtx, def.shape);
        if (def.shape.kind === 'archFrame') {
          linesCtx.fill('evenodd');
        } else {
          linesCtx.fill();
        }
        linesCtx.restore();
      }

      if (!def.omitStroke) {
        linesCtx.save();
        linesCtx.lineWidth = def.strokeWidth ?? (layerDef.index === 5 ? 1.8 : 2.3);
        traceShape(linesCtx, def.shape);
        linesCtx.stroke();
        linesCtx.restore();
      }
    }

    // Estadísticas por región visible en esta capa y construcción de textura RGBA8.
    const stats = new Map<number, Acc>();
    const idTextureData = new Uint8Array(pixelCount * 4);

    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        const idx = rowOffset + x;
        const regionId = idBuffer[idx] ?? 0;
        if (regionId <= 0) continue;

        const def = defById.get(regionId);
        const mat = def ? getMaterial(def.materialId) : undefined;
        const matIndex = mat ? mat.shaderType : 0;

        const texOff = idx * 4;
        idTextureData[texOff] = regionId & 255;
        idTextureData[texOff + 1] = (regionId >> 8) & 255;
        idTextureData[texOff + 2] = matIndex;
        idTextureData[texOff + 3] = 255;

        let acc = stats.get(regionId);
        if (!acc) {
          acc = { count: 0, sumX: 0, sumY: 0, minX: x, minY: y, maxX: x, maxY: y };
          stats.set(regionId, acc);
        }
        acc.count++;
        acc.sumX += x;
        acc.sumY += y;
        if (x < acc.minX) acc.minX = x;
        if (y < acc.minY) acc.minY = y;
        if (x > acc.maxX) acc.maxX = x;
        if (y > acc.maxY) acc.maxY = y;
      }
    }

    for (const def of defs) {
      const acc = stats.get(def.id);
      if (!acc || acc.count < 24) continue;

      const mat = getMaterial(def.materialId);
      const centroidX = acc.sumX / acc.count;
      const centroidY = acc.sumY / acc.count;
      const [labelU, labelV] = computeInteriorLabelPoint(
        idBuffer,
        width,
        height,
        def.id,
        acc.minX,
        acc.minY,
        acc.maxX,
        acc.maxY,
        centroidX,
        centroidY,
      );

      const meta: RegionRuntimeMeta = {
        id: def.id,
        layer: def.layer,
        numberId: def.numberId,
        materialId: def.materialId,
        materialIndex: mat.shaderType,
        semanticGroup: def.semanticGroup,
        areaPx: acc.count,
        areaNorm: acc.count / pixelCount,
        bbox: {
          minU: acc.minX / width,
          minV: acc.minY / height,
          maxU: (acc.maxX + 1) / width,
          maxV: (acc.maxY + 1) / height,
        },
        labelU,
        labelV,
        baseRgb: shiftRgb(mat.baseRgb, def.tintShift ?? 0),
        opacity: def.opacity ?? 1,
        fillDurationMs: mat.fillDurationMs,
      };

      allRegions.push(meta);
      regionById.set(meta.id, meta);
    }

    const layerData: LayerArtworkData = {
      index: layerDef.index,
      name: layerDef.name,
      roman: layerDef.roman,
      parallax: layerDef.parallax,
      ambientKey: layerDef.ambientKey,
      idBuffer,
      idTextureData,
      linesCanvas,
    };
    builtLayers.push(layerData);
    layerByIndex.set(layerDef.index, layerData);
  }

  return {
    id: blueprint.id,
    title: blueprint.title,
    world: blueprint.world,
    width,
    height,
    aspectRatio: width / height,
    layers: builtLayers,
    layerByIndex,
    regions: allRegions,
    regionById,
    palette: blueprint.palette,
  };
}
