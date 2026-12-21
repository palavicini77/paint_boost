import * as THREE from 'three';

import type { AtmosphereId } from '../core/types';
import type { DioramaAtmospherePreset } from './types';

export const DIORAMA_ATMOSPHERES: Readonly<Record<AtmosphereId, DioramaAtmospherePreset>> = {
  noon: {
    id: 'noon',
    skyTopHex: '#9AC6E8',
    skyBottomHex: '#F3ECE0',
    fogHex: '#E7E1D6',
    fogNear: 28,
    fogFar: 66,
    sunColor: '#FFF7E8',
    sunIntensity: 2.3,
    sunPosition: [13, 17, 11],
    hemiSkyColor: '#CAE6FC',
    hemiGroundColor: '#C9AE8B',
    hemiIntensity: 1.0,
    ambientColor: '#F5EFE5',
    ambientIntensity: 0.28,
    fillLightColor: '#8FBBE3',
    fillLightIntensity: 0.58,
    pedestalHex: '#6E4C34',
    lanternEmissiveIntensity: 0.35,
    lanternPointIntensity: 0.35,
  },
  sunset: {
    id: 'sunset',
    skyTopHex: '#68557E',
    skyBottomHex: '#F4A970',
    fogHex: '#DEA585',
    fogNear: 24,
    fogFar: 58,
    sunColor: '#FFAE66',
    sunIntensity: 2.55,
    sunPosition: [-15, 7.2, 11],
    hemiSkyColor: '#F7B082',
    hemiGroundColor: '#694A60',
    hemiIntensity: 0.9,
    ambientColor: '#EAC0A4',
    ambientIntensity: 0.25,
    fillLightColor: '#8B72A9',
    fillLightIntensity: 0.65,
    pedestalHex: '#593D2C',
    lanternEmissiveIntensity: 1.65,
    lanternPointIntensity: 2.4,
  },
  night: {
    id: 'night',
    skyTopHex: '#0C152B',
    skyBottomHex: '#23355F',
    fogHex: '#1A2643',
    fogNear: 22,
    fogFar: 54,
    sunColor: '#9AB8F0',
    sunIntensity: 1.05,
    sunPosition: [-10, 15, -10],
    hemiSkyColor: '#5B78B5',
    hemiGroundColor: '#1E2336',
    hemiIntensity: 0.68,
    ambientColor: '#3C4F79',
    ambientIntensity: 0.35,
    fillLightColor: '#4E6B9E',
    fillLightIntensity: 0.45,
    pedestalHex: '#2A2226',
    lanternEmissiveIntensity: 2.6,
    lanternPointIntensity: 5.5,
  },
  dawn: {
    id: 'dawn',
    skyTopHex: '#A1B4DA',
    skyBottomHex: '#F5D6DA',
    fogHex: '#E9D5DA',
    fogNear: 26,
    fogFar: 62,
    sunColor: '#FFDFD3',
    sunIntensity: 1.92,
    sunPosition: [14, 9.5, -8],
    hemiSkyColor: '#EED3E8',
    hemiGroundColor: '#B5A1AE',
    hemiIntensity: 1.04,
    ambientColor: '#EDE1E6',
    ambientIntensity: 0.32,
    fillLightColor: '#B8C2E6',
    fillLightIntensity: 0.58,
    pedestalHex: '#63483C',
    lanternEmissiveIntensity: 0.85,
    lanternPointIntensity: 1.25,
  },
};

function makeSeededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvasTex(
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeatX = 1,
  repeatY = repeatX,
  size = 512,
  isColor = true,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface CraftMaterialPalette {
  readonly plaster: THREE.MeshStandardMaterial;
  readonly plasterTrim: THREE.MeshStandardMaterial;
  readonly stone: THREE.MeshStandardMaterial;
  readonly stoneDark: THREE.MeshStandardMaterial;
  readonly terracotta: THREE.MeshStandardMaterial;
  readonly terracottaTile: THREE.MeshStandardMaterial;
  readonly terracottaRoof: THREE.MeshStandardMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly woodDark: THREE.MeshStandardMaterial;
  readonly walnut: THREE.MeshStandardMaterial;
  readonly awningStripe: THREE.MeshStandardMaterial;
  readonly cobalt: THREE.MeshStandardMaterial;
  readonly turquoise: THREE.MeshStandardMaterial;
  readonly water: THREE.MeshStandardMaterial;
  readonly waterTimeUniform: { value: number };
  readonly waterTintUniform: { value: THREE.Color };
  readonly bougainvillea: THREE.MeshStandardMaterial;
  readonly bougainvilleaLight: THREE.MeshStandardMaterial;
  readonly olive: THREE.MeshStandardMaterial;
  readonly cypress: THREE.MeshStandardMaterial;
  readonly soil: THREE.MeshStandardMaterial;
  readonly gold: THREE.MeshStandardMaterial;
  readonly ironDark: THREE.MeshStandardMaterial;
  readonly sailCloth: THREE.MeshStandardMaterial;
  readonly lanternGlow: THREE.MeshStandardMaterial;
  readonly catFur: THREE.MeshStandardMaterial;
  readonly pedestal: THREE.MeshStandardMaterial;
  readonly bird: THREE.MeshStandardMaterial;
  readonly lanternHaloTex: THREE.CanvasTexture;
  readonly dispose: () => void;
}

export function createLanternHaloTexture(): THREE.CanvasTexture {
  return makeCanvasTex(
    (ctx, s) => {
      const grad = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(255, 232, 168, 0.95)');
      grad.addColorStop(0.28, 'rgba(255, 194, 92, 0.45)');
      grad.addColorStop(0.65, 'rgba(255, 154, 48, 0.12)');
      grad.addColorStop(1, 'rgba(255, 130, 30, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    1,
    1,
    128,
    true,
  );
}

/**
 * Paleta PBR 512×512 con `map` + `bumpMap` + `roughnessMap` procedurales,
 * shader de agua mediterránea viva y materiales forjados/esmaltados para IBL.
 */
export function createCraftMaterials(): CraftMaterialPalette {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];
  const tTex = (t: THREE.CanvasTexture): THREE.CanvasTexture => {
    textures.push(t);
    return t;
  };
  const tMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Cal mediterránea con micro-relieve de llana (512×512)
  const plasterMap = tTex(
    makeCanvasTex((ctx, s) => {
      const rand = makeSeededRand(101);
      ctx.fillStyle = '#F9F4EA';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 3 + rand() * 14;
        const v = Math.round(234 + rand() * 20);
        ctx.fillStyle = `rgba(${v}, ${v - 5}, ${v - 13}, 0.14)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 2, 2, 512, true),
  );
  const plasterBump = tTex(
    makeCanvasTex((ctx, s) => {
      const rand = makeSeededRand(102);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 3200; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 1.5 + rand() * 6;
        const v = Math.round(108 + rand() * 44);
        ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.35)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 2, 2, 512, false),
  );

  // 2. Mampostería de piedra caliza con juntas profundas
  const stoneDraw = (isBump: boolean) => (ctx: CanvasRenderingContext2D, s: number) => {
    const rand = makeSeededRand(202);
    ctx.fillStyle = isBump ? '#323232' : '#7E7262';
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const rowH = s / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4;
      const offset = (r % 2) * (s / cols / 2);
      for (let c = -1; c <= cols; c++) {
        const w = s / cols;
        const x = c * w + offset + (rand() - 0.5) * 8;
        const y = r * rowH;
        const pad = 4;
        if (isBump) {
          const b = Math.round(165 + rand() * 65);
          ctx.fillStyle = `rgb(${b}, ${b}, ${b})`;
        } else {
          const d = Math.round((rand() - 0.5) * 28);
          ctx.fillStyle = `rgb(${198 + d}, ${184 + d}, ${163 + d})`;
        }
        ctx.beginPath();
        ctx.roundRect(x + pad, y + pad, w - pad * 2, rowH - pad * 2, 8);
        ctx.fill();
      }
    }
    if (!isBump) {
      for (let i = 0; i < 1800; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const v = Math.round(150 + rand() * 80);
        ctx.fillStyle = `rgba(${v}, ${v - 10}, ${v - 20}, 0.08)`;
        ctx.fillRect(x, y, 2 + rand() * 4, 2 + rand() * 4);
      }
    }
  };
  const stoneMap = tTex(makeCanvasTex(stoneDraw(false), 2, 1.5, 512, true));
  const stoneBump = tTex(makeCanvasTex(stoneDraw(true), 2, 1.5, 512, false));

  // 3. Baldosas cuadradas de terracota para terraza
  const tileDraw = (isBump: boolean) => (ctx: CanvasRenderingContext2D, s: number) => {
    const rand = makeSeededRand(303);
    ctx.fillStyle = isBump ? '#383838' : '#7E5440';
    ctx.fillRect(0, 0, s, s);
    const n = 6;
    const step = s / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (isBump) {
          const b = Math.round(180 + rand() * 48);
          ctx.fillStyle = `rgb(${b}, ${b}, ${b})`;
        } else {
          const d = Math.round((rand() - 0.5) * 26);
          ctx.fillStyle = `rgb(${202 + d}, ${106 + Math.round(d * 0.7)}, ${72 + Math.round(d * 0.5)})`;
        }
        ctx.beginPath();
        ctx.roundRect(x * step + 3, y * step + 3, step - 6, step - 6, 4);
        ctx.fill();
      }
    }
  };
  const tileMap = tTex(makeCanvasTex(tileDraw(false), 2, 2, 512, true));
  const tileBump = tTex(makeCanvasTex(tileDraw(true), 2, 2, 512, false));

  // 4. Tejas árabes acanaladas para cubiertas
  const roofDraw = (isBump: boolean) => (ctx: CanvasRenderingContext2D, s: number) => {
    const rand = makeSeededRand(317);
    ctx.fillStyle = isBump ? '#404040' : '#853D29';
    ctx.fillRect(0, 0, s, s);
    const cols = 12;
    const rows = 8;
    const colW = s / cols;
    const rowH = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * colW;
        const y = r * rowH;
        const grad = ctx.createLinearGradient(x, y, x + colW, y);
        if (isBump) {
          grad.addColorStop(0, '#505050');
          grad.addColorStop(0.5, '#F0F0F0');
          grad.addColorStop(1, '#505050');
        } else {
          const d = Math.round((rand() - 0.5) * 24);
          grad.addColorStop(0, `rgb(${155 + d}, ${72 + d * 0.5}, ${48 + d * 0.4})`);
          grad.addColorStop(0.5, `rgb(${212 + d}, ${106 + d * 0.6}, ${70 + d * 0.5})`);
          grad.addColorStop(1, `rgb(${145 + d}, ${66 + d * 0.5}, ${44 + d * 0.4})`);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(x + 1, y + 2, colW - 2, rowH - 3);
        ctx.fillStyle = isBump ? 'rgba(0,0,0,0.45)' : 'rgba(60,22,12,0.34)';
        ctx.fillRect(x, y + rowH - 5, colW, 5);
      }
    }
  };
  const roofMap = tTex(makeCanvasTex(roofDraw(false), 2, 1.5, 512, true));
  const roofBump = tTex(makeCanvasTex(roofDraw(true), 2, 1.5, 512, false));

  // 5. Tablones de cedro con vetas y clavijas
  const woodDraw = (isBump: boolean) => (ctx: CanvasRenderingContext2D, s: number) => {
    const rand = makeSeededRand(404);
    ctx.fillStyle = isBump ? '#444444' : '#5E3B21';
    ctx.fillRect(0, 0, s, s);
    const planks = 6;
    const pH = s / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * pH;
      if (isBump) {
        const b = Math.round(170 + rand() * 30);
        ctx.fillStyle = `rgb(${b}, ${b}, ${b})`;
      } else {
        const d = Math.round((rand() - 0.5) * 20);
        ctx.fillStyle = `rgb(${150 + d}, ${99 + Math.round(d * 0.7)}, ${60 + Math.round(d * 0.5)})`;
      }
      ctx.fillRect(0, y + 2, s, pH - 4);
      for (let i = 0; i < 24; i++) {
        const gy = y + 3 + rand() * (pH - 6);
        ctx.fillStyle = isBump ? 'rgba(90,90,90,0.22)' : 'rgba(66,38,18,0.18)';
        ctx.fillRect(0, gy, s, 1 + rand() * 2.5);
      }
    }
  };
  const woodMap = tTex(makeCanvasTex(woodDraw(false), 1, 1, 512, true));
  const woodBump = tTex(makeCanvasTex(woodDraw(true), 1, 1, 512, false));

  // 6. Lona a rayas azul Egeo y crema para toldos
  const awningMap = tTex(
    makeCanvasTex((ctx, s) => {
      const stripes = 10;
      const w = s / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#1F6399' : '#FAF3E4';
        ctx.fillRect(i * w, 0, w, s);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.04)';
      for (let y = 0; y < s; y += 6) {
        ctx.fillRect(0, y, s, 1.5);
      }
    }, 1, 1, 256, true),
  );

  // 7. Cerámica esmaltada con micro-ondulación sutil para reflejos IBL
  const ceramicBump = tTex(
    makeCanvasTex((ctx, s) => {
      const rand = makeSeededRand(707);
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 420; i++) {
        const x = rand() * s;
        const y = rand() * s;
        const r = 8 + rand() * 24;
        const v = Math.round(115 + rand() * 26);
        ctx.fillStyle = `rgba(${v},${v},${v},0.22)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 2, 2, 256, false),
  );

  // 8. Mar Egeo vivo con shader PBR (degradado de profundidad, olas, espuma costera)
  const waterTimeUniform = { value: 0 };
  const waterTintUniform = { value: new THREE.Color('#FFFFFF') };
  const waterMat = tMat(
    new THREE.MeshStandardMaterial({
      color: '#197AA8',
      roughness: 0.14,
      metalness: 0.14,
      envMapIntensity: 1.25,
    }),
  );
  waterMat.customProgramCacheKey = () => 'aegean-water-pbr-v2';
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterTimeUniform;
    shader.uniforms.uWaterTint = waterTintUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vec4 wpW = modelMatrix * vec4(transformed, 1.0);
vWaterWorldPos = wpW.xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWaterTime;
uniform vec3 uWaterTint;
varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
// Distancia aproximada al macizo de la isla para degradado turquesa -> azul Egeo.
vec2 p = vWaterWorldPos.xz;
float dIsland = length(vec2((p.x - 0.1) * 0.9, (p.y + 1.0) * 1.05));
float dCoveL = length(p - vec2(-2.4, 3.1));
float dCoveR = length(p - vec2(2.3, 2.5));
float shallow = clamp(smoothstep(6.2, 2.9, dIsland) + smoothstep(2.9, 1.1, dCoveL) * 0.55 + smoothstep(2.5, 0.9, dCoveR) * 0.45, 0.0, 1.0);

vec3 deepCol = vec3(0.05, 0.25, 0.44);
vec3 midCol = vec3(0.09, 0.48, 0.66);
vec3 shallowCol = vec3(0.20, 0.72, 0.78);
vec3 baseWater = mix(deepCol, midCol, smoothstep(0.0, 0.55, shallow));
baseWater = mix(baseWater, shallowCol, smoothstep(0.45, 1.0, shallow));

// Ondas y cáusticas suaves animadas
float w1 = sin(p.x * 2.4 + uWaterTime * 1.45 + p.y * 0.9);
float w2 = sin(p.y * 2.9 - uWaterTime * 1.15 + p.x * 0.8);
float w3 = sin((p.x - p.y) * 4.2 + uWaterTime * 1.8);
float shimmer = smoothstep(0.62, 0.99, 0.45 + 0.25 * w1 + 0.22 * w2 + 0.16 * w3);
baseWater += vec3(0.16, 0.24, 0.26) * shimmer * (0.28 + 0.32 * shallow);

// Anillo de espuma blanca animada junto a la costa y escollos
float rockDist = length(p - vec2(4.0, 1.0));
float foamBand = smoothstep(4.55, 4.18, dIsland) * smoothstep(3.35, 3.92, dIsland)
               + smoothstep(1.35, 0.98, rockDist) * smoothstep(0.55, 0.88, rockDist) * 0.85;
float foamNoise = 0.55 + 0.45 * sin(uWaterTime * 2.1 + p.x * 5.0 + p.y * 4.2);
float foam = clamp(foamBand * smoothstep(0.25, 0.85, foamNoise), 0.0, 0.72);
baseWater = mix(baseWater, vec3(0.92, 0.96, 0.98), foam);

diffuseColor.rgb = baseWater * uWaterTint;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
float rw = sin(vWaterWorldPos.x * 3.8 + uWaterTime * 1.7) * sin(vWaterWorldPos.z * 3.4 - uWaterTime * 1.3);
roughnessFactor = clamp(0.13 + rw * 0.055, 0.06, 0.26);`,
      );
  };

  const lanternHaloTex = tTex(createLanternHaloTexture());

  return {
    plaster: tMat(new THREE.MeshStandardMaterial({ map: plasterMap, bumpMap: plasterBump, bumpScale: 0.028, roughness: 0.88, metalness: 0.0 })),
    plasterTrim: tMat(new THREE.MeshStandardMaterial({ color: '#FFFBF3', bumpMap: plasterBump, bumpScale: 0.014, roughness: 0.8, metalness: 0.0 })),
    stone: tMat(new THREE.MeshStandardMaterial({ map: stoneMap, bumpMap: stoneBump, bumpScale: 0.065, roughness: 0.92, metalness: 0.0 })),
    stoneDark: tMat(new THREE.MeshStandardMaterial({ map: stoneMap, color: '#AEA18E', bumpMap: stoneBump, bumpScale: 0.07, roughness: 0.94, metalness: 0.0 })),
    terracotta: tMat(new THREE.MeshStandardMaterial({ color: '#CA6544', bumpMap: plasterBump, bumpScale: 0.024, roughness: 0.76, metalness: 0.0 })),
    terracottaTile: tMat(new THREE.MeshStandardMaterial({ map: tileMap, bumpMap: tileBump, bumpScale: 0.046, roughness: 0.76, metalness: 0.0 })),
    terracottaRoof: tMat(new THREE.MeshStandardMaterial({ map: roofMap, bumpMap: roofBump, bumpScale: 0.065, roughness: 0.72, metalness: 0.0 })),
    wood: tMat(new THREE.MeshStandardMaterial({ map: woodMap, bumpMap: woodBump, bumpScale: 0.036, roughness: 0.72, metalness: 0.0 })),
    woodDark: tMat(new THREE.MeshStandardMaterial({ map: woodMap, color: '#A98A6D', bumpMap: woodBump, bumpScale: 0.036, roughness: 0.78, metalness: 0.0 })),
    walnut: tMat(new THREE.MeshStandardMaterial({ map: woodMap, color: '#6D4A31', bumpMap: woodBump, bumpScale: 0.026, roughness: 0.56, metalness: 0.05 })),
    awningStripe: tMat(new THREE.MeshStandardMaterial({ map: awningMap, roughness: 0.88, metalness: 0.0, side: THREE.DoubleSide })),
    cobalt: tMat(new THREE.MeshStandardMaterial({ color: '#1854A8', bumpMap: ceramicBump, bumpScale: 0.012, roughness: 0.2, metalness: 0.1, envMapIntensity: 1.25 })),
    turquoise: tMat(new THREE.MeshStandardMaterial({ color: '#27A1A4', bumpMap: ceramicBump, bumpScale: 0.01, roughness: 0.22, metalness: 0.08, envMapIntensity: 1.15 })),
    water: waterMat,
    waterTimeUniform,
    waterTintUniform,
    bougainvillea: tMat(new THREE.MeshStandardMaterial({ color: '#C8356D', roughness: 0.74, metalness: 0.0, flatShading: true })),
    bougainvilleaLight: tMat(new THREE.MeshStandardMaterial({ color: '#E8689B', roughness: 0.72, metalness: 0.0, flatShading: true })),
    olive: tMat(new THREE.MeshStandardMaterial({ color: '#60824E', roughness: 0.82, metalness: 0.0, flatShading: true })),
    cypress: tMat(new THREE.MeshStandardMaterial({ color: '#3F633B', roughness: 0.84, metalness: 0.0, flatShading: true })),
    soil: tMat(new THREE.MeshStandardMaterial({ color: '#5A4332', roughness: 0.96, metalness: 0.0 })),
    gold: tMat(new THREE.MeshStandardMaterial({ color: '#F0BC52', roughness: 0.22, metalness: 0.86, envMapIntensity: 1.35 })),
    ironDark: tMat(new THREE.MeshStandardMaterial({ color: '#2B343E', roughness: 0.36, metalness: 0.68, envMapIntensity: 1.1 })),
    sailCloth: tMat(new THREE.MeshStandardMaterial({ color: '#FDF7EC', roughness: 0.82, metalness: 0.0, side: THREE.DoubleSide })),
    lanternGlow: tMat(
      new THREE.MeshStandardMaterial({
        color: '#FFE099',
        emissive: '#FFAE42',
        emissiveIntensity: 0.35,
        roughness: 0.24,
        metalness: 0.1,
      }),
    ),
    catFur: tMat(new THREE.MeshStandardMaterial({ color: '#D89A60', roughness: 0.86, metalness: 0.0 })),
    pedestal: tMat(new THREE.MeshStandardMaterial({ map: woodMap, color: '#6E4C34', roughness: 0.54, metalness: 0.06 })),
    bird: tMat(new THREE.MeshStandardMaterial({ color: '#FCF8F0', roughness: 0.7, metalness: 0.0 })),
    lanternHaloTex,
    dispose: () => {
      for (const tex of textures) tex.dispose();
      for (const mat of materials) mat.dispose();
    },
  };
}

export interface GhostBundle {
  readonly root: THREE.Group;
  readonly fillMeshes: THREE.Mesh[];
  readonly edgeLines: THREE.LineSegments[];
  readonly dispose: () => void;
}

/**
 * Construye una silueta holograma ultra-limpia: relleno suave translúcido +
 * contorno de aristas luminosas (`EdgesGeometry`), dejando ver siempre el detalle
 * arquitectónico que queda debajo.
 */
export function buildGhostFromGroup(
  source: THREE.Group,
  fillMat: THREE.Material,
  edgeMat: THREE.Material,
): GhostBundle {
  const root = source.clone(true);
  const fillMeshes: THREE.Mesh[] = [];
  const edgeLines: THREE.LineSegments[] = [];
  const createdGeos: THREE.BufferGeometry[] = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.material = fillMat;
    obj.castShadow = false;
    obj.receiveShadow = false;
    fillMeshes.push(obj);

    // Agregar aristas limpias solo en mallas con geometría razonable.
    const count = obj.geometry.attributes.position?.count ?? 0;
    if (count > 0 && count < 1800) {
      const edgeGeo = new THREE.EdgesGeometry(obj.geometry, 32);
      createdGeos.push(edgeGeo);
      const line = new THREE.LineSegments(edgeGeo, edgeMat);
      line.renderOrder = 3;
      obj.add(line);
      edgeLines.push(line);
    }
  });

  return {
    root,
    fillMeshes,
    edgeLines,
    dispose: () => {
      for (const g of createdGeos) g.dispose();
    },
  };
}

export function createGhostMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: '#2A84C2',
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  });
}

export function createGhostEdgeMaterial(): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: '#2D92D8',
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
}

export function createMagnetMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: '#2BB87B',
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
}

export function createMagnetEdgeMaterial(): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: '#34D18D',
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
}

export function createMisalignedMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: '#E59F2E',
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
}

export function createMisalignedEdgeMaterial(): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: '#F5B542',
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
}
