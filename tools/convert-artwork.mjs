import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

// ---------------------------------------------------------------------------
// CLI parsing
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token || !token.startsWith('--')) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) {
      args[key] = next;
      i++;
    } else {
      args[key] = 'true';
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const inputPath = args.input;
const outDir = args.out;
const artworkId = args.id ?? path.basename(outDir ?? 'artwork');
const title = args.title ?? artworkId;
const category = args.category ?? 'Paisajes reales · Mediterráneo';
const styleLabel = args.style ?? 'Acuarela realista';
const numColors = Math.max(8, Math.min(80, Number(args.colors ?? 26)));
const targetW = Number(args.width ?? 1200);
const targetH = Number(args.height ?? 800);
const minArea = Number(args.minArea ?? 420);
const maxRegions = Number(args.maxRegions ?? 440);
const minInscribedRadius = Number(args.minRadius ?? 5.5);

const thumbOnly = args['thumb-only'] === 'true';
const allDifficulties = args['all-difficulties'] === 'true';

if (thumbOnly || allDifficulties) {
  if (!outDir) {
    console.error(
      'Uso: node tools/convert-artwork.mjs --thumb-only|--all-difficulties --out <dir> [--id <id>]',
    );
    process.exit(1);
  }
} else if (!inputPath || !outDir) {
  console.error(
    'Uso: node tools/convert-artwork.mjs --input <ruta.jpg|png> --out <dir> --id <id> --title <titulo> --category <cat> --style <estilo> --colors 26 --width 1200 --height 800',
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Deterministic PRNG (Mulberry32)
// ---------------------------------------------------------------------------
function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Color space conversions (sRGB <-> CIELAB & HSL)
// ---------------------------------------------------------------------------
function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToLab(r, g, b) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = (0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb) / 1.0;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function rgbToHsl(r, g, b) {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const l = (max + min) * 0.5;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rf:
        h = (gf - bf) / d + (gf < bf ? 6 : 0);
        break;
      case gf:
        h = (bf - rf) / d + 2;
        break;
      default:
        h = (rf - gf) / d + 4;
        break;
    }
    h *= 60;
  }
  return [h, s, l];
}

function rgbToHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

function classifyMaterial(r, g, b) {
  const [h, s, l] = rgbToHsl(r, g, b);
  if (l > 0.84 && s < 0.22) {
    return { id: 'limewash', index: 0, fillDurationMs: 520, name: 'Cal luminosa' };
  }
  if (l < 0.28 && s < 0.28) {
    return { id: 'lime_shadow', index: 1, fillDurationMs: 560, name: 'Sombra profunda' };
  }
  if (s < 0.19) {
    if (h >= 180 && h <= 260) {
      return { id: 'lime_shadow', index: 1, fillDurationMs: 560, name: 'Sombra azulada' };
    }
    return l > 0.58
      ? { id: 'limewash', index: 0, fillDurationMs: 530, name: 'Piedra clara' }
      : { id: 'lime_shadow', index: 1, fillDurationMs: 560, name: 'Piedra cálida' };
  }
  if (h >= 305 || h <= 14) {
    return l > 0.52
      ? { id: 'bougainvillea', index: 5, fillDurationMs: 580, name: 'Buganvilla' }
      : { id: 'terracotta_oil', index: 3, fillDurationMs: 600, name: 'Carmesí terracota' };
  }
  if (h > 14 && h <= 38) {
    return l > 0.62
      ? { id: 'limewash', index: 0, fillDurationMs: 540, name: 'Ocre claro' }
      : { id: 'terracotta_oil', index: 3, fillDurationMs: 600, name: 'Terracota' };
  }
  if (h > 38 && h <= 64) {
    return l > 0.58
      ? { id: 'gold_leaf', index: 7, fillDurationMs: 510, name: 'Luz dorada' }
      : { id: 'olive_foliage', index: 6, fillDurationMs: 580, name: 'Ocre olivo' };
  }
  if (h > 64 && h <= 155) {
    return { id: 'olive_foliage', index: 6, fillDurationMs: 580, name: 'Follaje verde' };
  }
  if (h > 155 && h <= 198) {
    return { id: 'ceramic_glaze', index: 4, fillDurationMs: 530, name: 'Turquesa esmalte' };
  }
  return l > 0.72
    ? { id: 'aegean_watercolor', index: 2, fillDurationMs: 620, name: 'Cielo celeste' }
    : { id: 'aegean_watercolor', index: 2, fillDurationMs: 620, name: 'Azul Egeo' };
}

function descriptiveColorName(r, g, b, baseName) {
  const [, , l] = rgbToHsl(r, g, b);
  if (l > 0.88) return `${baseName} muy clara`;
  if (l > 0.72) return `${baseName} clara`;
  if (l < 0.28) return `${baseName} oscura`;
  if (l < 0.44) return `${baseName} profunda`;
  return baseName;
}

// ---------------------------------------------------------------------------
// Image IO and resizing
// ---------------------------------------------------------------------------
function loadImage(filePath) {
  const buf = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') {
    return jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 });
  }
  if (ext === '.png') {
    const png = PNG.sync.read(buf);
    return { width: png.width, height: png.height, data: png.data };
  }
  throw new Error(`Formato no soportado: ${ext}`);
}

function resizeCoverBilinear(src, dstW, dstH) {
  const srcAspect = src.width / src.height;
  const dstAspect = dstW / dstH;
  let cropX = 0;
  let cropY = 0;
  let cropW = src.width;
  let cropH = src.height;

  if (srcAspect > dstAspect) {
    cropW = src.height * dstAspect;
    cropX = (src.width - cropW) * 0.5;
  } else if (srcAspect < dstAspect) {
    cropH = src.width / dstAspect;
    cropY = (src.height - cropH) * 0.5;
  }

  const out = new Uint8Array(dstW * dstH * 4);
  for (let y = 0; y < dstH; y++) {
    const sy = cropY + ((y + 0.5) / dstH) * cropH - 0.5;
    const y0 = Math.max(0, Math.min(src.height - 1, Math.floor(sy)));
    const y1 = Math.min(src.height - 1, y0 + 1);
    const fy = Math.max(0, Math.min(1, sy - y0));

    for (let x = 0; x < dstW; x++) {
      const sx = cropX + ((x + 0.5) / dstW) * cropW - 0.5;
      const x0 = Math.max(0, Math.min(src.width - 1, Math.floor(sx)));
      const x1 = Math.min(src.width - 1, x0 + 1);
      const fx = Math.max(0, Math.min(1, sx - x0));

      const i00 = (y0 * src.width + x0) * 4;
      const i10 = (y0 * src.width + x1) * 4;
      const i01 = (y1 * src.width + x0) * 4;
      const i11 = (y1 * src.width + x1) * 4;
      const dstIdx = (y * dstW + x) * 4;

      for (let c = 0; c < 3; c++) {
        const top = src.data[i00 + c] * (1 - fx) + src.data[i10 + c] * fx;
        const bot = src.data[i01 + c] * (1 - fx) + src.data[i11 + c] * fx;
        out[dstIdx + c] = Math.round(top * (1 - fy) + bot * fy);
      }
      out[dstIdx + 3] = 255;
    }
  }
  return { width: dstW, height: dstH, data: out };
}

// Fast bilateral filter (preserves crisp architectural & botanical edges).
function bilateralSmooth(srcData, w, h, radius = 2, sigmaRange = 30) {
  const out = new Uint8Array(srcData.length);
  const inv2SigmaR = 1 / (2 * sigmaRange * sigmaRange);

  for (let y = 0; y < h; y++) {
    const yMin = Math.max(0, y - radius);
    const yMax = Math.min(h - 1, y + radius);
    for (let x = 0; x < w; x++) {
      const xMin = Math.max(0, x - radius);
      const xMax = Math.min(w - 1, x + radius);
      const ci = (y * w + x) * 4;
      const cr = srcData[ci];
      const cg = srcData[ci + 1];
      const cb = srcData[ci + 2];

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;

      for (let ny = yMin; ny <= yMax; ny++) {
        const dy2 = (ny - y) * (ny - y);
        for (let nx = xMin; nx <= xMax; nx++) {
          const ni = (ny * w + nx) * 4;
          const dr = srcData[ni] - cr;
          const dg = srcData[ni + 1] - cg;
          const db = srcData[ni + 2] - cb;
          const rangeDist2 = dr * dr + dg * dg + db * db;
          const dx2 = (nx - x) * (nx - x);
          const weight = Math.exp(-0.18 * (dx2 + dy2) - rangeDist2 * inv2SigmaR);
          sumR += srcData[ni] * weight;
          sumG += srcData[ni + 1] * weight;
          sumB += srcData[ni + 2] * weight;
          sumW += weight;
        }
      }

      out[ci] = Math.round(sumR / sumW);
      out[ci + 1] = Math.round(sumG / sumW);
      out[ci + 2] = Math.round(sumB / sumW);
      out[ci + 3] = 255;
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// CIELAB K-Means++
// ---------------------------------------------------------------------------
function runKMeansLab(rgba, w, h, k, iterations = 18) {
  const rng = createRng(42026);
  const pixelCount = w * h;
  const stride = Math.max(1, Math.floor(pixelCount / 18000));
  const samples = [];

  for (let i = 0; i < pixelCount; i += stride) {
    const off = i * 4;
    samples.push(rgbToLab(rgba[off], rgba[off + 1], rgba[off + 2]));
  }

  // K-Means++ initialization
  const centroids = [samples[Math.floor(rng() * samples.length)].slice()];
  const minDists = new Float64Array(samples.length).fill(Infinity);

  while (centroids.length < k) {
    const last = centroids[centroids.length - 1];
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const dl = s[0] - last[0];
      const da = s[1] - last[1];
      const db = s[2] - last[2];
      const d2 = dl * dl + da * da + db * db;
      if (d2 < minDists[i]) minDists[i] = d2;
      sum += minDists[i];
    }
    let pick = rng() * sum;
    let chosen = samples[samples.length - 1];
    for (let i = 0; i < samples.length; i++) {
      pick -= minDists[i];
      if (pick <= 0) {
        chosen = samples[i];
        break;
      }
    }
    centroids.push(chosen.slice());
  }

  const counts = new Float64Array(k);
  const sums = Array.from({ length: k }, () => [0, 0, 0]);

  for (let iter = 0; iter < iterations; iter++) {
    counts.fill(0);
    for (let c = 0; c < k; c++) {
      sums[c][0] = 0;
      sums[c][1] = 0;
      sums[c][2] = 0;
    }

    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      let bestC = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const cen = centroids[c];
        const dl = s[0] - cen[0];
        const da = s[1] - cen[1];
        const db = s[2] - cen[2];
        const d2 = dl * dl + da * da + db * db;
        if (d2 < bestD) {
          bestD = d2;
          bestC = c;
        }
      }
      counts[bestC]++;
      sums[bestC][0] += s[0];
      sums[bestC][1] += s[1];
      sums[bestC][2] += s[2];
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c][0] = sums[c][0] / counts[c];
        centroids[c][1] = sums[c][1] / counts[c];
        centroids[c][2] = sums[c][2] / counts[c];
      }
    }
  }

  // Assign every pixel and compute exact average sRGB per cluster.
  const clusterMap = new Uint16Array(pixelCount);
  const rgbSum = Array.from({ length: k }, () => [0, 0, 0]);
  const rgbCount = new Uint32Array(k);

  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    const r = rgba[off];
    const g = rgba[off + 1];
    const b = rgba[off + 2];
    const lab = rgbToLab(r, g, b);

    let bestC = 0;
    let bestD = Infinity;
    for (let c = 0; c < k; c++) {
      const cen = centroids[c];
      const dl = lab[0] - cen[0];
      const da = lab[1] - cen[1];
      const db = lab[2] - cen[2];
      const d2 = dl * dl + da * da + db * db;
      if (d2 < bestD) {
        bestD = d2;
        bestC = c;
      }
    }
    clusterMap[i] = bestC;
    rgbSum[bestC][0] += r;
    rgbSum[bestC][1] += g;
    rgbSum[bestC][2] += b;
    rgbCount[bestC]++;
  }

  const palette = [];
  for (let c = 0; c < k; c++) {
    if (rgbCount[c] === 0) continue;
    const r = Math.round(rgbSum[c][0] / rgbCount[c]);
    const g = Math.round(rgbSum[c][1] / rgbCount[c]);
    const b = Math.round(rgbSum[c][2] / rgbCount[c]);
    const [h, s, l] = rgbToHsl(r, g, b);
    palette.push({
      oldIndex: c,
      r,
      g,
      b,
      lab: rgbToLab(r, g, b),
      h,
      s,
      l,
    });
  }

  // Sort harmoniously: neutrals first (light->dark), then by hue group.
  palette.sort((a, b) => {
    const aNeutral = a.s < 0.16 ? 0 : 1;
    const bNeutral = b.s < 0.16 ? 0 : 1;
    if (aNeutral !== bNeutral) return aNeutral - bNeutral;
    if (aNeutral === 0) return b.l - a.l;
    const aHueBin = Math.floor(a.h / 38);
    const bHueBin = Math.floor(b.h / 38);
    if (aHueBin !== bHueBin) return aHueBin - bHueBin;
    return b.l - a.l;
  });

  const remap = new Uint16Array(k);
  const finalPalette = palette.map((item, idx) => {
    remap[item.oldIndex] = idx;
    const mat = classifyMaterial(item.r, item.g, item.b);
    return {
      numberId: idx + 1,
      name: descriptiveColorName(item.r, item.g, item.b, mat.name),
      hex: rgbToHex(item.r, item.g, item.b),
      rgb: [
        Number((item.r / 255).toFixed(4)),
        Number((item.g / 255).toFixed(4)),
        Number((item.b / 255).toFixed(4)),
      ],
      lab: item.lab,
      materialId: mat.id,
      materialIndex: mat.index,
      fillDurationMs: mat.fillDurationMs,
    };
  });

  for (let i = 0; i < pixelCount; i++) {
    clusterMap[i] = remap[clusterMap[i]];
  }

  return { clusterMap, palette: finalPalette };
}

// ---------------------------------------------------------------------------
// Connected components + iterative merging + Chamfer 3-4 Distance Transform
// ---------------------------------------------------------------------------
function labelConnectedComponents(colorMap, w, h) {
  const pixelCount = w * h;
  const labels = new Int32Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  const compColor = [0];
  const compArea = [0];
  let nextId = 1;

  for (let i = 0; i < pixelCount; i++) {
    if (labels[i] !== 0) continue;
    const targetColor = colorMap[i];
    const id = nextId++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = id;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;

      if (x > 0 && labels[idx - 1] === 0 && colorMap[idx - 1] === targetColor) {
        labels[idx - 1] = id;
        queue[tail++] = idx - 1;
      }
      if (x + 1 < w && labels[idx + 1] === 0 && colorMap[idx + 1] === targetColor) {
        labels[idx + 1] = id;
        queue[tail++] = idx + 1;
      }
      if (y > 0 && labels[idx - w] === 0 && colorMap[idx - w] === targetColor) {
        labels[idx - w] = id;
        queue[tail++] = idx - w;
      }
      if (y + 1 < h && labels[idx + w] === 0 && colorMap[idx + w] === targetColor) {
        labels[idx + w] = id;
        queue[tail++] = idx + w;
      }
    }

    compColor.push(targetColor);
    compArea.push(tail);
  }

  return { labels, compColor, compArea, count: nextId - 1 };
}

function labDist(a, b) {
  const dl = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

/**
 * Chamfer 3-4 Distance Transform per region using local bbox.
 * Returns { maxRadiusPx, bestX, bestY } (true Pole of Inaccessibility approximation).
 */
function computeRegionPole(labels, w, h, id, minX, minY, maxX, maxY) {
  const bw = maxX - minX + 3;
  const bh = maxY - minY + 3;
  const dist = new Int32Array(bw * bh);
  const INF = 1e8;

  for (let ly = 0; ly < bh; ly++) {
    const gy = minY - 1 + ly;
    for (let lx = 0; lx < bw; lx++) {
      const gx = minX - 1 + lx;
      if (gx >= 0 && gx < w && gy >= 0 && gy < h && labels[gy * w + gx] === id) {
        dist[ly * bw + lx] = INF;
      } else {
        dist[ly * bw + lx] = 0;
      }
    }
  }

  // Forward pass
  for (let ly = 1; ly < bh - 1; ly++) {
    const row = ly * bw;
    const prev = (ly - 1) * bw;
    for (let lx = 1; lx < bw - 1; lx++) {
      const i = row + lx;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (dist[i - 1] + 3 < d) d = dist[i - 1] + 3;
      if (dist[prev + lx] + 3 < d) d = dist[prev + lx] + 3;
      if (dist[prev + lx - 1] + 4 < d) d = dist[prev + lx - 1] + 4;
      if (dist[prev + lx + 1] + 4 < d) d = dist[prev + lx + 1] + 4;
      dist[i] = d;
    }
  }

  // Backward pass + find max
  let bestD = -1;
  let bestLx = 1;
  let bestLy = 1;

  for (let ly = bh - 2; ly >= 1; ly--) {
    const row = ly * bw;
    const next = (ly + 1) * bw;
    for (let lx = bw - 2; lx >= 1; lx--) {
      const i = row + lx;
      if (dist[i] === 0) continue;
      let d = dist[i];
      if (dist[i + 1] + 3 < d) d = dist[i + 1] + 3;
      if (dist[next + lx] + 3 < d) d = dist[next + lx] + 3;
      if (dist[next + lx - 1] + 4 < d) d = dist[next + lx - 1] + 4;
      if (dist[next + lx + 1] + 4 < d) d = dist[next + lx + 1] + 4;
      dist[i] = d;
      if (d > bestD) {
        bestD = d;
        bestLx = lx;
        bestLy = ly;
      }
    }
  }

  return {
    inscribedRadiusPx: Math.max(1, bestD / 3),
    bestX: minX - 1 + bestLx,
    bestY: minY - 1 + bestLy,
  };
}

function buildStatsAndAdjacency(labels, w, h, maxId) {
  const area = new Int32Array(maxId + 1);
  const minX = new Int32Array(maxId + 1).fill(w);
  const minY = new Int32Array(maxId + 1).fill(h);
  const maxX = new Int32Array(maxId + 1).fill(-1);
  const maxY = new Int32Array(maxId + 1).fill(-1);
  const adj = Array.from({ length: maxId + 1 }, () => new Map());

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const id = labels[row + x];
      area[id]++;
      if (x < minX[id]) minX[id] = x;
      if (y < minY[id]) minY[id] = y;
      if (x > maxX[id]) maxX[id] = x;
      if (y > maxY[id]) maxY[id] = y;

      if (x + 1 < w) {
        const right = labels[row + x + 1];
        if (right !== id) {
          adj[id].set(right, (adj[id].get(right) ?? 0) + 1);
          adj[right].set(id, (adj[right].get(id) ?? 0) + 1);
        }
      }
      if (y + 1 < h) {
        const down = labels[row + w + x];
        if (down !== id) {
          adj[id].set(down, (adj[id].get(down) ?? 0) + 1);
          adj[down].set(id, (adj[down].get(id) ?? 0) + 1);
        }
      }
    }
  }
  return { area, minX, minY, maxX, maxY, adj };
}

function mergeSmallAndThinRegions(labels, compColor, palette, w, h, minAreaPx, minRadiusPx, maxCount) {
  const maxId = compColor.length - 1;
  const parent = new Int32Array(maxId + 1);
  for (let i = 1; i <= maxId; i++) parent[i] = i;

  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };

  let { area, minX, minY, maxX, maxY, adj } = buildStatsAndAdjacency(labels, w, h, maxId);

  const pickBestNeighbor = (rootId) => {
    const myColor = palette[compColor[rootId]].lab;
    const neighbors = adj[rootId];
    let bestTarget = -1;
    let bestScore = Infinity;

    for (const [rawNb, borderLen] of neighbors.entries()) {
      const nb = find(rawNb);
      if (nb === rootId || area[nb] === 0) continue;
      const d = labDist(myColor, palette[compColor[nb]].lab);
      // Prefer similar CIELAB color with longer shared boundary.
      const score = d / (1 + Math.log1p(borderLen) * 0.28);
      if (score < bestScore) {
        bestScore = score;
        bestTarget = nb;
      }
    }
    return bestTarget;
  };

  const mergeInto = (src, dst) => {
    parent[src] = dst;
    area[dst] += area[src];
    area[src] = 0;
    if (minX[src] < minX[dst]) minX[dst] = minX[src];
    if (minY[src] < minY[dst]) minY[dst] = minY[src];
    if (maxX[src] > maxX[dst]) maxX[dst] = maxX[src];
    if (maxY[src] > maxY[dst]) maxY[dst] = maxY[src];

    for (const [rawNb, len] of adj[src].entries()) {
      const nb = find(rawNb);
      if (nb === src || nb === dst || area[nb] === 0) continue;
      adj[dst].set(nb, (adj[dst].get(nb) ?? 0) + len);
      adj[nb].set(dst, (adj[nb].get(dst) ?? 0) + len);
    }
    adj[src].clear();
  };

  // Pass 1: merge all micro-regions strictly smaller than minAreaPx (smallest first).
  const activeIds = [];
  for (let i = 1; i <= maxId; i++) {
    if (area[i] > 0) activeIds.push(i);
  }
  activeIds.sort((a, b) => area[a] - area[b]);

  for (const id of activeIds) {
    const r = find(id);
    if (area[r] === 0 || area[r] >= minAreaPx) continue;
    const dst = pickBestNeighbor(r);
    if (dst > 0) mergeInto(r, dst);
  }

  // Rewrite labels with merged roots.
  for (let i = 0; i < labels.length; i++) {
    labels[i] = find(labels[i]);
  }

  // Pass 2: merge thin slivers whose inscribed radius < minRadiusPx.
  for (let pass = 0; pass < 3; pass++) {
    const stats = buildStatsAndAdjacency(labels, w, h, maxId);
    area = stats.area;
    minX = stats.minX;
    minY = stats.minY;
    maxX = stats.maxX;
    maxY = stats.maxY;
    adj = stats.adj;
    for (let i = 1; i <= maxId; i++) parent[i] = i;

    const candidates = [];
    for (let i = 1; i <= maxId; i++) {
      if (area[i] === 0) continue;
      const pole = computeRegionPole(labels, w, h, i, minX[i], minY[i], maxX[i], maxY[i]);
      if (pole.inscribedRadiusPx < minRadiusPx) {
        candidates.push({ id: i, area: area[i], radius: pole.inscribedRadiusPx });
      }
    }
    if (candidates.length === 0) break;
    candidates.sort((a, b) => a.radius - b.radius || a.area - b.area);

    let mergedAny = false;
    for (const c of candidates) {
      const r = find(c.id);
      if (area[r] === 0) continue;
      const dst = pickBestNeighbor(r);
      if (dst > 0) {
        mergeInto(r, dst);
        mergedAny = true;
      }
    }
    if (!mergedAny) break;
    for (let i = 0; i < labels.length; i++) {
      labels[i] = find(labels[i]);
    }
  }

  // Pass 3: enforce maxCount cap cleanly by merging smallest regions first.
  const statsFinal = buildStatsAndAdjacency(labels, w, h, maxId);
  area = statsFinal.area;
  minX = statsFinal.minX;
  minY = statsFinal.minY;
  maxX = statsFinal.maxX;
  maxY = statsFinal.maxY;
  adj = statsFinal.adj;
  for (let i = 1; i <= maxId; i++) parent[i] = i;

  let alive = [];
  for (let i = 1; i <= maxId; i++) {
    if (area[i] > 0) alive.push(i);
  }
  while (alive.length > maxCount) {
    alive.sort((a, b) => area[a] - area[b]);
    const smallest = find(alive[0]);
    const dst = pickBestNeighbor(smallest);
    if (dst <= 0) break;
    mergeInto(smallest, dst);
    alive = alive.filter((id) => find(id) === id && area[id] > 0);
  }

  for (let i = 0; i < labels.length; i++) {
    labels[i] = find(labels[i]);
  }

  // Re-index consecutively 1..N.
  const remap = new Int32Array(maxId + 1);
  const newColor = [0];
  let count = 0;
  for (let i = 0; i < labels.length; i++) {
    const oldId = labels[i];
    if (remap[oldId] === 0) {
      count++;
      remap[oldId] = count;
      newColor.push(compColor[oldId]);
    }
    labels[i] = remap[oldId];
  }

  return { labels, compColor: newColor, regionCount: count };
}

// ---------------------------------------------------------------------------
// Main pipeline
// ---------------------------------------------------------------------------
function writeThumbnail(srcImg, targetDir) {
  const thumbW = 480;
  const thumbH = Math.max(1, Math.round((thumbW * srcImg.height) / srcImg.width));
  const thumbImg = resizeCoverBilinear(srcImg, thumbW, thumbH);
  const thumbJpg = jpeg.encode({ width: thumbW, height: thumbH, data: thumbImg.data }, 74);
  const thumbPath = path.join(targetDir, 'thumb.jpg');
  fs.writeFileSync(thumbPath, thumbJpg.data);
  return Math.round(fs.statSync(thumbPath).size / 1024);
}

const DIFFICULTY_PRESETS = [
  { level: 1, name: 'Sereno', colors: 16, minArea: 780, maxRegions: 210, minRadius: 7.5 },
  { level: 2, name: 'Clásico', colors: 26, minArea: 420, maxRegions: 430, minRadius: 5.5 },
  { level: 3, name: 'Detallado', colors: 38, minArea: 210, maxRegions: 880, minRadius: 4.0 },
  { level: 4, name: 'Maestro', colors: 52, minArea: 115, maxRegions: 1550, minRadius: 3.0 },
  { level: 5, name: 'Experto', colors: 66, minArea: 68, maxRegions: 2500, minRadius: 2.3 },
];

function generateDifficultyBundle(smoothed, width, height, targetDir, meta, cfg) {
  fs.mkdirSync(targetDir, { recursive: true });
  const { clusterMap, palette } = runKMeansLab(smoothed, width, height, cfg.colors, 18);
  const cc = labelConnectedComponents(clusterMap, width, height);

  const merged = mergeSmallAndThinRegions(
    cc.labels,
    cc.compColor,
    palette,
    width,
    height,
    cfg.minArea,
    cfg.minRadius,
    cfg.maxRegions,
  );
  const { labels, compColor, regionCount } = merged;
  if (regionCount >= 8192) {
    throw new Error(`Demasiadas regiones (${regionCount}); límite de textura es 8191.`);
  }

  const finalStats = buildStatsAndAdjacency(labels, width, height, regionCount);
  const pixelCount = width * height;
  const regions = [];
  const radii = [];

  for (let id = 1; id <= regionCount; id++) {
    const areaPx = finalStats.area[id];
    if (areaPx === 0) continue;

    const colorIdx = compColor[id];
    const colorDef = palette[colorIdx];
    const pole = computeRegionPole(
      labels,
      width,
      height,
      id,
      finalStats.minX[id],
      finalStats.minY[id],
      finalStats.maxX[id],
      finalStats.maxY[id],
    );
    radii.push(pole.inscribedRadiusPx);

    regions.push({
      id,
      numberId: colorDef.numberId,
      materialId: colorDef.materialId,
      materialIndex: colorDef.materialIndex,
      areaPx,
      areaNorm: Number((areaPx / pixelCount).toFixed(6)),
      bbox: {
        minU: Number((finalStats.minX[id] / width).toFixed(5)),
        minV: Number((finalStats.minY[id] / height).toFixed(5)),
        maxU: Number(((finalStats.maxX[id] + 1) / width).toFixed(5)),
        maxV: Number(((finalStats.maxY[id] + 1) / height).toFixed(5)),
      },
      labelU: Number(((pole.bestX + 0.5) / width).toFixed(5)),
      labelV: Number(((pole.bestY + 0.5) / height).toFixed(5)),
      inscribedRadiusPx: Number(pole.inscribedRadiusPx.toFixed(2)),
      baseRgb: colorDef.rgb,
      fillDurationMs: colorDef.fillDurationMs,
    });
  }

  // Write lossless id-map.png (R = id low, G = id high, B = materialIndex, A = 255).
  const idPng = new PNG({ width, height });
  for (let i = 0; i < pixelCount; i++) {
    const id = labels[i];
    const matIdx = palette[compColor[id]].materialIndex;
    const off = i * 4;
    idPng.data[off] = id & 255;
    idPng.data[off + 1] = (id >> 8) & 255;
    idPng.data[off + 2] = matIdx;
    idPng.data[off + 3] = 255;
  }
  fs.writeFileSync(path.join(targetDir, 'id-map.png'), PNG.sync.write(idPng));

  // Write soft anti-aliased white-on-alpha lines.png (finer lines on high difficulty).
  const neighborAlpha = cfg.level >= 4 ? 0.32 : 0.55;
  const maxAlpha = cfg.level >= 4 ? 215 : 235;
  const edgeRaw = new Float32Array(pixelCount);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const id = labels[row + x];
      let diff = false;
      if (x + 1 < width && labels[row + x + 1] !== id) diff = true;
      else if (y + 1 < height && labels[row + width + x] !== id) diff = true;
      if (diff) {
        edgeRaw[row + x] = 1.0;
        if (x + 1 < width) edgeRaw[row + x + 1] = Math.max(edgeRaw[row + x + 1], neighborAlpha);
        if (y + 1 < height) edgeRaw[row + width + x] = Math.max(edgeRaw[row + width + x], neighborAlpha);
      }
    }
  }
  const linesPng = new PNG({ width, height });
  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    linesPng.data[off] = 255;
    linesPng.data[off + 1] = 255;
    linesPng.data[off + 2] = 255;
    linesPng.data[off + 3] = Math.round(Math.min(1, edgeRaw[i]) * maxAlpha);
  }
  fs.writeFileSync(path.join(targetDir, 'lines.png'), PNG.sync.write(linesPng));

  // Write artwork.json (strip internal lab field from palette).
  const artworkJson = {
    id: meta.id,
    title: meta.title,
    category: meta.category,
    styleLabel: meta.styleLabel,
    difficulty: cfg.level,
    width,
    height,
    palette: palette.map(({ lab: _lab, ...rest }) => rest),
    regions,
  };
  fs.writeFileSync(path.join(targetDir, 'artwork.json'), JSON.stringify(artworkJson));

  radii.sort((a, b) => a - b);
  const minR = radii[0] ?? 0;
  const medR = radii[Math.floor(radii.length / 2)] ?? 0;
  const idMapKB = Math.round(fs.statSync(path.join(targetDir, 'id-map.png')).size / 1024);
  const linesKB = Math.round(fs.statSync(path.join(targetDir, 'lines.png')).size / 1024);
  const jsonKB = Math.round(fs.statSync(path.join(targetDir, 'artwork.json')).size / 1024);

  return {
    colors: palette.length,
    regions: regions.length,
    initialComponents: cc.count,
    minAreaPx: Math.min(...regions.map((r) => r.areaPx)),
    minInscribedRadiusPx: Number(minR.toFixed(2)),
    medianInscribedRadiusPx: Number(medR.toFixed(2)),
    idMapKB,
    linesKB,
    jsonKB,
    totalKB: idMapKB + linesKB + jsonKB,
  };
}

if (thumbOnly) {
  const artPath = path.join(outDir, 'art.jpg');
  const existingArt = loadImage(artPath);
  const thumbKB = writeThumbnail(existingArt, outDir);
  console.log(JSON.stringify({ id: artworkId, thumbKB }, null, 2));
  process.exit(0);
}

if (allDifficulties) {
  const t0 = Date.now();
  const artPath = path.join(outDir, 'art.jpg');
  const existingArt = loadImage(artPath);
  let meta = { id: artworkId, title, category, styleLabel };
  const rootJsonPath = path.join(outDir, 'artwork.json');
  const d2JsonPath = path.join(outDir, 'd2', 'artwork.json');
  const metaSrcPath = fs.existsSync(rootJsonPath)
    ? rootJsonPath
    : fs.existsSync(d2JsonPath)
      ? d2JsonPath
      : null;
  if (metaSrcPath) {
    const existingMeta = JSON.parse(fs.readFileSync(metaSrcPath, 'utf8'));
    meta = {
      id: existingMeta.id ?? artworkId,
      title: existingMeta.title ?? title,
      category: existingMeta.category ?? category,
      styleLabel: existingMeta.styleLabel ?? styleLabel,
    };
  }

  let smoothed = bilateralSmooth(existingArt.data, existingArt.width, existingArt.height, 2, 32);
  smoothed = bilateralSmooth(smoothed, existingArt.width, existingArt.height, 2, 26);

  const levels = {};
  for (const cfg of DIFFICULTY_PRESETS) {
    const levelDir = path.join(outDir, `d${cfg.level}`);
    levels[cfg.level] = generateDifficultyBundle(
      smoothed,
      existingArt.width,
      existingArt.height,
      levelDir,
      meta,
      cfg,
    );
  }

  console.log(
    JSON.stringify(
      {
        id: meta.id,
        elapsedMs: Date.now() - t0,
        levels,
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

console.log(`Convirtiendo "${title}" desde ${inputPath}...`);
const t0 = Date.now();
const rawImg = loadImage(inputPath);
const resized = resizeCoverBilinear(rawImg, targetW, targetH);

fs.mkdirSync(outDir, { recursive: true });

// Save clean high-res painting (revealed as the player paints).
const artJpg = jpeg.encode({ width: targetW, height: targetH, data: resized.data }, 90);
fs.writeFileSync(path.join(outDir, 'art.jpg'), artJpg.data);
const thumbKB = writeThumbnail(resized, outDir);

// Smooth working copy preserving edges for clean paint-by-numbers regions.
let smoothed = bilateralSmooth(resized.data, targetW, targetH, 2, 32);
smoothed = bilateralSmooth(smoothed, targetW, targetH, 2, 26);

const stats = generateDifficultyBundle(
  smoothed,
  targetW,
  targetH,
  outDir,
  { id: artworkId, title, category, styleLabel },
  {
    level: Number(args.difficulty ?? 2),
    colors: numColors,
    minArea,
    maxRegions,
    minRadius: minInscribedRadius,
  },
);

console.log(
  JSON.stringify(
    {
      id: artworkId,
      elapsedMs: Date.now() - t0,
      ...stats,
      sizes: {
        artKB: Math.round(fs.statSync(path.join(outDir, 'art.jpg')).size / 1024),
        thumbKB,
        idMapKB: stats.idMapKB,
        linesKB: stats.linesKB,
        jsonKB: stats.jsonKB,
      },
    },
    null,
    2,
  ),
);
