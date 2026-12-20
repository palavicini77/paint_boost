import type { ArtworkColorDef, BuiltArtwork, RegionRuntimeMeta } from '../core/types';

interface RawArtworkJson {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly styleLabel: string;
  readonly width: number;
  readonly height: number;
  readonly palette: ReadonlyArray<ArtworkColorDef>;
  readonly regions: ReadonlyArray<RegionRuntimeMeta>;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`No se pudo cargar la imagen: ${src}`));
    img.src = src;
  });
}

function extractIdBuffers(
  img: HTMLImageElement,
  width: number,
  height: number,
): { idBuffer: Uint16Array; idTextureData: Uint8Array } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('No se pudo inicializar Canvas2D para decodificar id-map.png.');
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, width, height);
  const raw = ctx.getImageData(0, 0, width, height).data;

  const pixelCount = width * height;
  const idBuffer = new Uint16Array(pixelCount);
  const idTextureData = new Uint8Array(raw.length);
  idTextureData.set(raw);

  for (let i = 0; i < pixelCount; i++) {
    const off = i * 4;
    const low = raw[off] ?? 0;
    const high = raw[off + 1] ?? 0;
    idBuffer[i] = low + high * 256;
  }

  return { idBuffer, idTextureData };
}

/**
 * Carga una obra realista desde `public/artworks/<id>/`:
 * - artwork.json (paleta rica + regiones con Polo de Inaccesibilidad)
 * - art.jpg (pintura original revelada al pintar)
 * - id-map.png (mapa sin pérdida de IDs de región)
 * - lines.png (contornos suaves en blanco sobre alfa)
 */
export async function loadArtworkFromPublic(artworkId: string): Promise<BuiltArtwork> {
  const base = `./artworks/${artworkId}`;
  const jsonRes = await fetch(`${base}/artwork.json`);
  if (!jsonRes.ok) {
    throw new Error(`No se encontró metadata para la obra "${artworkId}" (${jsonRes.status}).`);
  }
  const meta = (await jsonRes.json()) as RawArtworkJson;

  const [artImage, idImage, linesImage] = await Promise.all([
    loadImageElement(`${base}/art.jpg`),
    loadImageElement(`${base}/id-map.png`),
    loadImageElement(`${base}/lines.png`),
  ]);

  const { idBuffer, idTextureData } = extractIdBuffers(idImage, meta.width, meta.height);
  const regionById = new Map<number, RegionRuntimeMeta>();
  for (const r of meta.regions) {
    regionById.set(r.id, r);
  }

  return {
    id: meta.id,
    title: meta.title,
    category: meta.category,
    styleLabel: meta.styleLabel,
    width: meta.width,
    height: meta.height,
    aspectRatio: meta.width / meta.height,
    artImage,
    idBuffer,
    idTextureData,
    linesImage,
    regions: meta.regions,
    regionById,
    palette: meta.palette,
  };
}
