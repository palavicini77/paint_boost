import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, 'src', 'artworks', 'catalog.ts');
const ARTWORKS_DIR = path.join(ROOT, 'public', 'artworks');
const REQUIRED_FILES = ['art.jpg', 'thumb.jpg', 'id-map.png', 'lines.png', 'artwork.json'];

const MAX_THUMB_KB = 65;
const MAX_TOTAL_KB = 950;
const MIN_COLORS = 24;
const MAX_COLORS = 32;
const MIN_REGIONS = 250;
const MAX_REGIONS = 460;
const MIN_INSCRIBED_RADIUS = 5.0;

function parseCatalogEntries(src) {
  const startIdx = src.indexOf('export const ARTWORK_CATALOG');
  const sliced = startIdx >= 0 ? src.slice(startIdx) : src;
  const entries = [];
  const blockRegex = /\{\s*id:\s*'([^']+)'[\s\S]*?colorCount:\s*(\d+)[\s\S]*?regionCount:\s*(\d+)[\s\S]*?thumbUrl:\s*'([^']+)'[\s\S]*?\}/g;
  let match;
  while ((match = blockRegex.exec(sliced)) !== null) {
    entries.push({
      id: match[1],
      colorCount: Number(match[2]),
      regionCount: Number(match[3]),
      thumbUrl: match[4],
    });
  }
  return entries;
}

function main() {
  const catalogSrc = fs.readFileSync(CATALOG_PATH, 'utf8');
  const entries = parseCatalogEntries(catalogSrc);
  const errors = [];
  const summary = [];

  if (entries.length !== 6) {
    errors.push(`Se esperaban 6 obras en src/artworks/catalog.ts y se encontraron ${entries.length}.`);
  }

  for (const entry of entries) {
    const dir = path.join(ARTWORKS_DIR, entry.id);
    if (!fs.existsSync(dir)) {
      errors.push(`[${entry.id}] No existe la carpeta ${dir}`);
      continue;
    }

    let totalBytes = 0;
    let thumbKB = 0;
    for (const file of REQUIRED_FILES) {
      const filePath = path.join(dir, file);
      if (!fs.existsSync(filePath)) {
        errors.push(`[${entry.id}] Falta el archivo obligatorio: ${file}`);
      } else {
        const size = fs.statSync(filePath).size;
        totalBytes += size;
        if (file === 'thumb.jpg') thumbKB = Math.round(size / 1024);
      }
    }

    const totalKB = Math.round(totalBytes / 1024);
    if (thumbKB > MAX_THUMB_KB) {
      errors.push(`[${entry.id}] thumb.jpg pesa ${thumbKB} KB (máximo ${MAX_THUMB_KB} KB).`);
    }
    if (totalKB > MAX_TOTAL_KB) {
      errors.push(`[${entry.id}] Peso total ${totalKB} KB (máximo ${MAX_TOTAL_KB} KB).`);
    }

    const jsonPath = path.join(dir, 'artwork.json');
    if (!fs.existsSync(jsonPath)) continue;

    const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    const paletteIds = new Set(data.palette.map((c) => c.numberId));

    if (data.palette.length < MIN_COLORS || data.palette.length > MAX_COLORS) {
      errors.push(
        `[${entry.id}] Paleta tiene ${data.palette.length} colores (esperado ${MIN_COLORS}–${MAX_COLORS}).`,
      );
    }
    if (data.regions.length < MIN_REGIONS || data.regions.length > MAX_REGIONS) {
      errors.push(
        `[${entry.id}] Tiene ${data.regions.length} regiones (esperado ${MIN_REGIONS}–${MAX_REGIONS}).`,
      );
    }
    if (entry.colorCount !== data.palette.length) {
      errors.push(
        `[${entry.id}] catalog.ts indica colorCount=${entry.colorCount}, pero artwork.json tiene ${data.palette.length}.`,
      );
    }
    if (entry.regionCount !== data.regions.length) {
      errors.push(
        `[${entry.id}] catalog.ts indica regionCount=${entry.regionCount}, pero artwork.json tiene ${data.regions.length}.`,
      );
    }
    if (entry.thumbUrl !== `./artworks/${entry.id}/thumb.jpg`) {
      errors.push(`[${entry.id}] thumbUrl inesperado: ${entry.thumbUrl}`);
    }

    const seenIds = new Set();
    let minRadius = Infinity;
    for (const r of data.regions) {
      if (!Number.isInteger(r.id) || r.id < 1 || r.id >= 2048) {
        errors.push(`[${entry.id}] ID de región fuera de rango 1..2047: ${r.id}`);
        break;
      }
      if (seenIds.has(r.id)) {
        errors.push(`[${entry.id}] ID de región duplicado: ${r.id}`);
        break;
      }
      seenIds.add(r.id);

      if (!paletteIds.has(r.numberId)) {
        errors.push(`[${entry.id}] Región ${r.id} referencia numberId inexistente: ${r.numberId}`);
        break;
      }
      if (typeof r.inscribedRadiusPx === 'number' && r.inscribedRadiusPx < minRadius) {
        minRadius = r.inscribedRadiusPx;
      }
      if (r.labelU < 0 || r.labelU > 1 || r.labelV < 0 || r.labelV > 1) {
        errors.push(`[${entry.id}] Región ${r.id} tiene labelU/labelV fuera de [0, 1].`);
        break;
      }
    }

    if (minRadius < MIN_INSCRIBED_RADIUS) {
      errors.push(
        `[${entry.id}] Radio inscrito mínimo ${minRadius.toFixed(2)} px (< ${MIN_INSCRIBED_RADIUS} px).`,
      );
    }

    summary.push({
      id: entry.id,
      colors: data.palette.length,
      regions: data.regions.length,
      minRadiusPx: Number(minRadius.toFixed(2)),
      thumbKB,
      totalKB,
    });
  }

  console.table(summary);

  if (errors.length > 0) {
    console.error('\nErrores encontrados en la verificación del catálogo:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`\nOK: ${summary.length} obras verificadas dentro de presupuesto y esquema.`);
}

main();
