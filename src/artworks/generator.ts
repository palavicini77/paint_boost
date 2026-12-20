import type {
  ArtworkRegionDef,
  BuiltArtwork,
  MaterialDef,
  RegionRuntimeMeta,
  RegionShape,
  RgbColor,
} from '../core/types';
import { getMaterial } from '../materials/palette';

export interface SceneBlueprint {
  readonly id: string;
  readonly title: string;
  readonly world: string;
  readonly width: number;
  readonly height: number;
  readonly palette: ReadonlyArray<MaterialDef>;
  readonly regions: ReadonlyArray<ArtworkRegionDef>;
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
      // Marco exterior horario.
      ctx.rect(shape.x, shape.y, shape.w, shape.h);

      // Vano interior con arco superior en sentido antihorario (evenodd).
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
 * Encuentra un punto interior garantizado dentro de la región usando el tramo
 * horizontal contiguo más ancho alrededor del centroide vertical.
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
  const idBuffer = new Uint16Array(pixelCount);

  // Canvas temporal para rasterizar cada máscara de forma aislada (sin artefactos de AA).
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = width;
  maskCanvas.height = height;
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!maskCtx) {
    throw new Error('No se pudo inicializar el contexto Canvas2D para generar el ID-Map.');
  }

  // Canvas de contornos suaves anti-aliased.
  const linesCanvas = document.createElement('canvas');
  linesCanvas.width = width;
  linesCanvas.height = height;
  const linesCtx = linesCanvas.getContext('2d');
  if (!linesCtx) {
    throw new Error('No se pudo inicializar el contexto Canvas2D para los contornos.');
  }
  linesCtx.clearRect(0, 0, width, height);
  linesCtx.lineJoin = 'round';
  linesCtx.lineCap = 'round';
  linesCtx.strokeStyle = '#3C4654';

  const defById = new Map<number, ArtworkRegionDef>();

  // Ordenamos por capa y conservamos el orden de declaración dentro de cada capa.
  const ordered = [...blueprint.regions].sort((a, b) => a.layer - b.layer);

  for (const def of ordered) {
    defById.set(def.id, def);

    // 1. Estampar máscara binaria en idBuffer usando umbral alpha >= 128.
    maskCtx.clearRect(0, 0, width, height);
    maskCtx.fillStyle = '#FFFFFF';
    traceShape(maskCtx, def.shape);
    if (def.shape.kind === 'archFrame') {
      maskCtx.fill('evenodd');
    } else {
      maskCtx.fill();
    }

    const img = maskCtx.getImageData(0, 0, width, height).data;
    for (let i = 0; i < pixelCount; i++) {
      const alpha = img[i * 4 + 3] ?? 0;
      if (alpha >= 128) {
        idBuffer[i] = def.id;
      }
    }

    // 2. Limpiar trazos previos cubiertos por esta nueva región opaca y trazar el borde actual.
    linesCtx.save();
    linesCtx.globalCompositeOperation = 'destination-out';
    traceShape(linesCtx, def.shape);
    if (def.shape.kind === 'archFrame') {
      linesCtx.fill('evenodd');
    } else {
      linesCtx.fill();
    }
    linesCtx.restore();

    if (!def.omitStroke) {
      linesCtx.save();
      linesCtx.lineWidth = def.strokeWidth ?? 2.4;
      traceShape(linesCtx, def.shape);
      linesCtx.stroke();
      linesCtx.restore();
    }
  }

  // Marco perimetral fino.
  linesCtx.save();
  linesCtx.lineWidth = 3;
  linesCtx.strokeStyle = 'rgba(60, 70, 84, 0.55)';
  linesCtx.strokeRect(1.5, 1.5, width - 3, height - 3);
  linesCtx.restore();

  // Estadísticas exactas posteriores al estampado (solo regiones visibles).
  interface Acc {
    count: number;
    sumX: number;
    sumY: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }

  const stats = new Map<number, Acc>();
  const idTextureData = new Uint8Array(pixelCount * 4);

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x;
      const regionId = idBuffer[idx] ?? 0;
      const texOff = idx * 4;

      if (regionId > 0) {
        const def = defById.get(regionId);
        const mat = def ? getMaterial(def.materialId) : undefined;
        const matIndex = mat ? mat.shaderType : 0;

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
      } else {
        idTextureData[texOff + 3] = 255;
      }
    }
  }

  const regions: RegionRuntimeMeta[] = [];
  const regionById = new Map<number, RegionRuntimeMeta>();

  for (const def of ordered) {
    const acc = stats.get(def.id);
    if (!acc || acc.count < 24) continue; // Ignorar regiones completamente cubiertas.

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
      fillDurationMs: mat.fillDurationMs,
    };

    regions.push(meta);
    regionById.set(meta.id, meta);
  }

  return {
    id: blueprint.id,
    title: blueprint.title,
    world: blueprint.world,
    width,
    height,
    aspectRatio: width / height,
    idBuffer,
    idTextureData,
    linesCanvas,
    regions,
    regionById,
    palette: blueprint.palette,
  };
}
