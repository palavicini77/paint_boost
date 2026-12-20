import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CATALOG_PATH = path.join(ROOT, 'src', 'artworks', 'catalog.ts');
const ARTWORKS_DIR = path.join(ROOT, 'public', 'artworks');
const ROOT_FILES = ['art.jpg', 'thumb.jpg'];
const LEVEL_FILES = ['id-map.png', 'lines.png', 'artwork.json'];

const MAX_THUMB_KB = 65;
const LEVEL_EXPECTATIONS = {
  1: { colors: 16, regions: 210, minRadius: 7.0, maxTotalKB: 420 },
  2: { colors: 26, regions: 430, minRadius: 5.0, maxTotalKB: 560 },
  3: { colors: 38, regions: 880, minRadius: 3.5, maxTotalKB: 820 },
  4: { colors: 52, regions: 1550, minRadius: 2.5, maxTotalKB: 1100 },
  5: { colors: 66, regions: 2500, minRadius: 2.0, maxTotalKB: 1500 },
};

function parseArtworkIds(src) {
  const startIdx = src.indexOf('export const ARTWORK_CATALOG');
  const sliced = startIdx >= 0 ? src.slice(startIdx) : src;
  const ids = [];
  const regex = /id:\s*'([^']+)'/g;
  let match;
  while ((match = regex.exec(sliced)) !== null) {
    ids.push(match[1]);
  }
  return ids;
}

function main() {
  const catalogSrc = fs.readFileSync(CATALOG_PATH, 'utf8');
  const ids = parseArtworkIds(catalogSrc);
  const errors = [];
  const summary = [];

  if (ids.length !== 6) {
    errors.push(`Se esperaban 6 obras en src/artworks/catalog.ts y se encontraron ${ids.length}.`);
  }

  let verifiedBundles = 0;

  for (const id of ids) {
    const dir = path.join(ARTWORKS_DIR, id);
    if (!fs.existsSync(dir)) {
      errors.push(`[${id}] No existe la carpeta ${dir}`);
      continue;
    }

    let thumbKB = 0;
    let artKB = 0;
    for (const file of ROOT_FILES) {
      const fp = path.join(dir, file);
      if (!fs.existsSync(fp)) {
        errors.push(`[${id}] Falta archivo raíz obligatorio: ${file}`);
      } else {
        const kb = Math.round(fs.statSync(fp).size / 1024);
        if (file === 'thumb.jpg') thumbKB = kb;
        if (file === 'art.jpg') artKB = kb;
      }
    }
    if (thumbKB > MAX_THUMB_KB) {
      errors.push(`[${id}] thumb.jpg pesa ${thumbKB} KB (máximo ${MAX_THUMB_KB} KB).`);
    }

    const row = { id, artKB, thumbKB };

    for (const level of [1, 2, 3, 4, 5]) {
      const exp = LEVEL_EXPECTATIONS[level];
      const levelDir = path.join(dir, `d${level}`);
      if (!fs.existsSync(levelDir)) {
        errors.push(`[${id}/d${level}] Falta la carpeta de dificultad.`);
        continue;
      }

      let bundleBytes = 0;
      for (const file of LEVEL_FILES) {
        const fp = path.join(levelDir, file);
        if (!fs.existsSync(fp)) {
          errors.push(`[${id}/d${level}] Falta archivo obligatorio: ${file}`);
        } else {
          bundleBytes += fs.statSync(fp).size;
        }
      }
      const totalKB = Math.round(bundleBytes / 1024);
      if (totalKB > exp.maxTotalKB) {
        errors.push(`[${id}/d${level}] Peso ${totalKB} KB excede máximo ${exp.maxTotalKB} KB.`);
      }

      const jsonPath = path.join(levelDir, 'artwork.json');
      if (!fs.existsSync(jsonPath)) continue;

      const data = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      const paletteIds = new Set(data.palette.map((c) => c.numberId));

      if (data.palette.length !== exp.colors) {
        errors.push(`[${id}/d${level}] Tiene ${data.palette.length} colores (esperado ${exp.colors}).`);
      }
      if (data.regions.length !== exp.regions) {
        errors.push(`[${id}/d${level}] Tiene ${data.regions.length} regiones (esperado ${exp.regions}).`);
      }

      const seenIds = new Set();
      let minRadius = Infinity;
      for (const r of data.regions) {
        if (!Number.isInteger(r.id) || r.id < 1 || r.id >= 8192) {
          errors.push(`[${id}/d${level}] ID de región fuera de rango 1..8191: ${r.id}`);
          break;
        }
        if (seenIds.has(r.id)) {
          errors.push(`[${id}/d${level}] ID de región duplicado: ${r.id}`);
          break;
        }
        seenIds.add(r.id);

        if (!paletteIds.has(r.numberId)) {
          errors.push(`[${id}/d${level}] Región ${r.id} referencia numberId inexistente: ${r.numberId}`);
          break;
        }
        if (typeof r.inscribedRadiusPx === 'number' && r.inscribedRadiusPx < minRadius) {
          minRadius = r.inscribedRadiusPx;
        }
        if (r.labelU < 0 || r.labelU > 1 || r.labelV < 0 || r.labelV > 1) {
          errors.push(`[${id}/d${level}] Región ${r.id} tiene labelU/labelV fuera de [0, 1].`);
          break;
        }
      }

      if (minRadius < exp.minRadius) {
        errors.push(
          `[${id}/d${level}] Radio inscrito mínimo ${minRadius.toFixed(2)} px (< ${exp.minRadius} px).`,
        );
      }

      row[`d${level}`] = `${data.palette.length}c/${data.regions.length}r (${totalKB}K)`;
      verifiedBundles++;
    }

    summary.push(row);
  }

  console.table(summary);

  if (errors.length > 0) {
    console.error('\nErrores encontrados en la verificación del catálogo:');
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`\nOK: ${ids.length} obras y ${verifiedBundles} paquetes de dificultad verificados.`);
}

main();
