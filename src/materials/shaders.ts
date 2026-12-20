export const SHARED_VERTEX_SHADER = `#version 300 es
precision highp float;

out vec2 vScreenUv;

void main() {
  vec2 pos = vec2(
    (gl_VertexID == 1) ? 3.0 : -1.0,
    (gl_VertexID == 2) ? 3.0 : -1.0
  );
  vScreenUv = vec2(pos.x * 0.5 + 0.5, 0.5 - pos.y * 0.5);
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

export const PAINT_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vScreenUv;
out vec4 fragColor;

uniform vec2 uViewport;
uniform float uArtworkAspect;
uniform vec3 uCamera;
uniform vec2 uPointerUv;
uniform float uTime;
uniform float uReducedMotion;
uniform float uExportMode;
uniform float uInteractiveLight; // 0.0 mientras se pinta, 1.0 solo al completar la obra
uniform int uTechnique; // 0: watercolor, 1: impasto, 2: stained_glass, 3: kintsugi, 4: chalk_dark, 5: pointillism

// Horas del Sol
uniform vec3 uDeskColor;
uniform vec3 uPaperColor;
uniform vec3 uLineColor;
uniform vec3 uAtmTint;
uniform vec4 uAtmParams; // [tintStrength, saturation, brightness, goldEmissive]

uniform sampler2D uArtTex;
uniform sampler2D uIdMap;
uniform sampler2D uLinesTex;
uniform sampler2D uRegionState; // 2048 x 12 (4 filas por campo, hasta 8.191 regiones)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p *= 2.04;
    amp *= 0.5;
  }
  return value;
}

float sampleLuma(vec2 uv) {
  vec3 c = texture(uArtTex, clamp(uv, 0.0, 1.0)).rgb;
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec2 screenToArtworkUv(vec2 screenUv) {
  vec2 screenPx = screenUv * uViewport;
  vec2 centeredPx = screenPx - uViewport * 0.5;
  float artworkH = uCamera.z;
  float artworkW = artworkH * uArtworkAspect;
  return uCamera.xy + vec2(centeredPx.x / artworkW, centeredPx.y / artworkH);
}

vec3 applyAtmosphere(vec3 color, int matType, float ambientAwake) {
  float tintStrength = uAtmParams.x;
  float sat = uAtmParams.y;
  float bright = uAtmParams.z;
  float goldEmissive = uAtmParams.w;

  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  vec3 graded = mix(vec3(luma), color, sat);
  graded = mix(graded, graded * uAtmTint, tintStrength) * bright;

  if (matType == 7 && goldEmissive > 0.01) {
    float pulse = (1.0 - uReducedMotion) * 0.08 * sin(uTime * 2.4);
    float boost = 0.45 + ambientAwake * 0.35;
    vec3 warmGold = vec3(1.0, 0.87, 0.54);
    graded = mix(graded, warmGold, goldEmissive * (boost + pulse));
    graded += warmGold * goldEmissive * 0.16;
  }
  return graded;
}

vec3 boostSaturation(vec3 c, float amount) {
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  return clamp(mix(vec3(l), c, amount), 0.0, 1.0);
}

vec3 applyTechniqueFinish(
  vec3 artColor,
  int regionId,
  int matType,
  vec2 uv,
  float paperGrain,
  float lineAlpha,
  float ambientAwake
) {
  vec2 effectivePointer = mix(vec2(0.5, 0.35), uPointerUv, uInteractiveLight);
  vec2 lightVec = effectivePointer - uv;
  float pointerDist = length(lightVec);
  float softSpec = uInteractiveLight * exp(-pointerDist * pointerDist * 12.0);
  float alive = ambientAwake * (1.0 - uReducedMotion);

  if (uTechnique == 0) {
    // 0: Acuarela sobre papel de algodón rugoso
    vec3 col = boostSaturation(artColor, 1.03);
    float wash = fbm(uv * 16.0 + float(regionId) * 0.13);
    col = mix(col * 0.96, col * 1.04, wash);
    // Acumulación de pigmento húmedo cerca del borde de la celda.
    float edgePigment = smoothstep(0.05, 0.65, lineAlpha);
    col *= mix(1.0, 0.89, edgePigment * 0.72);
    if (matType == 2) {
      float shimmer = alive * pow(max(0.0, sin(uv.x * 78.0 - uTime * 1.8 + uv.y * 24.0)), 16.0) * 0.08;
      col += vec3(0.88, 0.96, 1.0) * shimmer;
    }
    return col * mix(0.955, 1.035, paperGrain);
  }

  if (uTechnique == 1) {
    // 1: Óleo con espátula (Impasto con relieve 3D simulado)
    float angle = hash21(vec2(float(regionId) * 1.7, 3.1)) * 3.14159;
    vec2 dir = vec2(cos(angle), sin(angle));
    vec2 ortho = vec2(-dir.y, dir.x);
    vec2 ridgeUv = vec2(dot(uv, dir) * 58.0, dot(uv, ortho) * 320.0);
    float strokeRidge = valueNoise(ridgeUv + float(regionId) * 0.41);

    float eps = 0.0018;
    float lx = sampleLuma(uv + vec2(eps, 0.0)) - sampleLuma(uv - vec2(eps, 0.0));
    float ly = sampleLuma(uv + vec2(0.0, eps)) - sampleLuma(uv - vec2(0.0, eps));
    vec3 normal = normalize(vec3(-lx * 5.2 - (strokeRidge - 0.5) * 0.36, -ly * 5.2, 1.0));
    vec3 lightDir = normalize(mix(
      vec3(0.35, -0.45, 0.85),
      vec3(lightVec.x * 1.8 + 0.35, lightVec.y * 1.8 - 0.45, 0.85),
      uInteractiveLight
    ));
    vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));

    float diff = clamp(dot(normal, lightDir), 0.0, 1.0);
    float spec = pow(clamp(dot(normal, halfVec), 0.0, 1.0), 26.0) * mix(0.45, 1.0, uInteractiveLight);
    float canvasWeave =
      sin(uv.x * 620.0 * uArtworkAspect) * sin(uv.y * 620.0) * 0.018;

    vec3 col = boostSaturation(artColor, 1.18) * (0.86 + diff * 0.25 + canvasWeave);
    col += vec3(1.0, 0.96, 0.88) * (spec * 0.26 + softSpec * 0.05);
    return col;
  }

  if (uTechnique == 2) {
    // 2: Vitral / Mosaico de vidrio translúcido con bisel
    vec2 refractUv = uv + (lightVec * 0.004 * uInteractiveLight) + (vec2(hash21(vec2(float(regionId), 2.0)), hash21(vec2(float(regionId), 9.0))) - 0.5) * 0.005;
    vec3 glassRaw = texture(uArtTex, clamp(refractUv, 0.0, 1.0)).rgb;
    vec3 col = boostSaturation(glassRaw, 1.24) * 1.08;

    // Gradiente de luz interna y bisel brillante en bordes de cada tesela.
    float bevel = smoothstep(0.02, 0.55, lineAlpha);
    float innerWave = valueNoise(uv * 32.0 + float(regionId) * 0.77);
    col *= mix(0.92, 1.14, innerWave * 0.7 + softSpec * 0.3);
    float glintBand = sin((uv.x * 12.0 - uv.y * 8.0) + (effectivePointer.x - effectivePointer.y) * 6.0 * uInteractiveLight);
    float glint = uInteractiveLight * pow(max(0.0, glintBand * 0.5 + 0.5), 10.0) * 0.14;
    col += vec3(0.94, 0.98, 1.0) * (glint + bevel * 0.12);
    return col;
  }

  if (uTechnique == 3) {
    // 3: Tinta y Oro (Kintsugi sobre papel washi cálido)
    float luma = dot(artColor, vec3(0.299, 0.587, 0.114));
    vec3 inkTone = mix(vec3(0.11, 0.10, 0.09), artColor * vec3(1.04, 0.99, 0.90), smoothstep(0.06, 0.85, luma));
    vec3 col = mix(inkTone, boostSaturation(artColor, 0.88) * vec3(1.02, 0.98, 0.91), 0.52);
    float washi = valueNoise(uv * vec2(180.0, 480.0)) * 0.5 + valueNoise(uv * vec2(440.0, 120.0)) * 0.5;
    col *= mix(0.94, 1.05, washi);
    // Sutil halo cálido junto a las vetas de oro.
    float goldProximity = smoothstep(0.05, 0.8, lineAlpha);
    col += vec3(0.95, 0.76, 0.32) * (goldProximity * 0.12);
    return col;
  }

  if (uTechnique == 4) {
    // 4: Pastel sobre pizarra negra carbón
    vec3 darkPaper = vec3(0.085, 0.09, 0.11);
    float chalkPore = valueNoise(uv * vec2(480.0, 340.0) * vec2(uArtworkAspect, 1.0));
    float tooth = smoothstep(0.22, 0.84, chalkPore * 0.72 + paperGrain * 0.28);
    vec3 chalkColor = boostSaturation(artColor, 1.28) * 1.12;
    return mix(darkPaper, chalkColor, mix(0.68, 1.0, tooth));
  }

  // 5: Puntillismo (Seurat neo-impresionista)
  float dotScale = 190.0;
  vec2 scaled = vec2(uv.x * dotScale * uArtworkAspect, uv.y * dotScale);
  vec2 cell = floor(scaled);
  vec2 local = fract(scaled) - 0.5;
  vec2 jitter = (hash22(cell) - 0.5) * 0.36;
  float d = length(local - jitter);
  vec2 sampleUv = (cell + 0.5 + jitter * 0.5) / vec2(dotScale * uArtworkAspect, dotScale);
  vec3 dotColor = texture(uArtTex, clamp(sampleUv, 0.0, 1.0)).rgb;
  // Ligera vibración cromática entre puntos adyacentes.
  float hueShift = (hash21(cell + 17.3) - 0.5) * 0.16;
  dotColor = boostSaturation(dotColor + vec3(hueShift, -hueShift * 0.4, -hueShift * 0.6), 1.26);
  float dotRadius = 0.40 + hash21(cell + 5.1) * 0.12;
  float dotMask = 1.0 - smoothstep(dotRadius - 0.12, dotRadius + 0.06, d);
  vec3 baseCream = mix(uPaperColor, artColor * 1.04, 0.42);
  return mix(baseCream, dotColor, dotMask * 0.92) * mix(0.97, 1.02, paperGrain);
}

void main() {
  vec2 uv = screenToArtworkUv(vScreenUv);
  bool isDarkCanvas = (uTechnique == 4);

  vec3 effectiveDesk = isDarkCanvas ? vec3(0.065, 0.072, 0.095) : uDeskColor;
  vec3 effectivePaper = uPaperColor;
  if (uTechnique == 1) {
    // Óleo impasto: lienzo de lino crudo cálido.
    effectivePaper = mix(uPaperColor, vec3(0.915, 0.885, 0.825), 0.55);
  } else if (uTechnique == 2) {
    // Vitral: pergamino translúcido frío tipo mesa de luz.
    effectivePaper = mix(uPaperColor, vec3(0.93, 0.96, 0.985), 0.65);
  } else if (uTechnique == 3) {
    // Kintsugi: papel washi artesanal marfil.
    effectivePaper = mix(uPaperColor, vec3(0.955, 0.912, 0.818), 0.45);
  } else if (uTechnique == 4) {
    // Pastel sobre negro: pizarra negro carbón.
    effectivePaper = vec3(0.095, 0.104, 0.128);
  } else if (uTechnique == 5) {
    // Puntillismo: cartulina bristol clara y nítida.
    effectivePaper = mix(uPaperColor, vec3(0.985, 0.976, 0.952), 0.62);
  }

  // Escritorio editorial exterior con sombra proyectada de la lámina.
  if (uExportMode < 0.5) {
    float deskGrain = valueNoise(vScreenUv * uViewport * 0.22);
    vec2 vignetteVec = vScreenUv - 0.5;
    float vignette = dot(vignetteVec, vignetteVec) * 0.48;
    vec3 deskColor = effectiveDesk * (1.0 - vignette * 0.22) + (deskGrain - 0.5) * 0.014;

    vec2 shadowUv = uv - vec2(0.008, 0.014);
    vec2 outsideDist = max(max(-shadowUv, shadowUv - 1.0), 0.0);
    float shadowMask = exp(-length(outsideDist) * 48.0) * (isDarkCanvas ? 0.45 : 0.28);

    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
      fragColor = vec4(clamp(deskColor * (1.0 - shadowMask), 0.0, 1.0), 1.0);
      return;
    }
  }

  vec2 clampedUv = clamp(uv, 0.0, 1.0);
  float paperMacro = fbm(clampedUv * vec2(26.0, 18.0));
  float paperFine = valueNoise(clampedUv * vec2(420.0, 260.0));
  float paperFiber = valueNoise(vec2(clampedUv.x * 160.0, clampedUv.y * 540.0));
  float paperGrain = paperFine * 0.6 + paperFiber * 0.4;
  vec3 paperColor = effectivePaper
    + (paperMacro - 0.5) * (isDarkCanvas ? 0.018 : 0.022)
    + (paperGrain - 0.5) * (isDarkCanvas ? 0.028 : 0.024);

  if (uTechnique == 1) {
    // Trama de lino tejido visible desde antes de pintar.
    float weaveX = sin(clampedUv.x * 580.0 * uArtworkAspect);
    float weaveY = sin(clampedUv.y * 580.0);
    paperColor += (weaveX * weaveY) * 0.016;
  } else if (uTechnique == 2) {
    // Luminosidad sutil de mesa de luz.
    vec2 center = clampedUv - 0.5;
    float lightFalloff = 1.0 - dot(center, center) * 0.32;
    paperColor *= mix(0.94, 1.03, lightFalloff);
  } else if (uTechnique == 3) {
    // Fibras largas de morera en papel washi.
    float fiberA = valueNoise(vec2(clampedUv.x * 38.0, clampedUv.y * 280.0));
    float fiberB = valueNoise(vec2(clampedUv.x * 260.0, clampedUv.y * 42.0));
    paperColor += ((smoothstep(0.76, 0.92, fiberA) + smoothstep(0.78, 0.93, fiberB)) * 0.024);
  } else if (uTechnique == 4) {
    // Viñeta aterciopelada en pizarra negra.
    vec2 center = clampedUv - 0.5;
    paperColor *= 1.0 - dot(center, center) * 0.42;
  }

  // Lectura O(1) del ID-Map exacto sin pérdida.
  ivec2 idSize = textureSize(uIdMap, 0);
  ivec2 idCoord = clamp(ivec2(clampedUv * vec2(idSize)), ivec2(0), idSize - ivec2(1));
  vec4 idSample = texelFetch(uIdMap, idCoord, 0);

  int regionId = int(floor(idSample.r * 255.0 + 0.5))
               + int(floor(idSample.g * 255.0 + 0.5)) * 256;
  int matType = clamp(int(floor(idSample.b * 255.0 + 0.5)), 0, 7);

  float lineAlpha = texture(uLinesTex, clampedUv).a;
  vec3 canvasColor = paperColor;
  float paintCoverage = 0.0;
  float isPaintedRegion = 0.0;

  if (regionId > 0) {
    // Textura 2D empaquetada (2048 x 12) para soportar hasta 8.191 regiones.
    int stX = regionId & 2047;
    int stRow = regionId >> 11;
    vec4 state0 = texelFetch(uRegionState, ivec2(stX, stRow), 0);
    vec4 state1 = texelFetch(uRegionState, ivec2(stX, 4 + stRow), 0);
    vec4 state2 = texelFetch(uRegionState, ivec2(stX, 8 + stRow), 0);

    float progress = state0.r;
    vec2 originUv = state0.gb;
    float maxRadius = max(state0.a, 0.02);
    vec3 baseColor = state1.rgb;
    float isHighlighted = state1.a;
    float flashWave = state2.g;
    float ambientAwake = state2.b;

    // Tramado diagonal editorial nítido para el color seleccionado.
    if (progress <= 0.0001 && isHighlighted > 0.5) {
      float pulse = uReducedMotion > 0.5 ? 0.6 : (0.5 + 0.5 * sin(uTime * 3.0));
      float stripePhase = fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0);
      float stripe = smoothstep(0.32, 0.45, stripePhase) * (1.0 - smoothstep(0.62, 0.75, stripePhase));

      float colorLuma = dot(baseColor, vec3(0.299, 0.587, 0.114));
      vec3 hatchInk;
      if (isDarkCanvas) {
        hatchInk = colorLuma < 0.28
          ? vec3(0.86, 0.72, 0.98)
          : mix(baseColor, vec3(1.0), 0.24);
      } else {
        hatchInk = colorLuma > 0.78
          ? vec3(0.18, 0.42, 0.62)
          : applyAtmosphere(baseColor, matType, ambientAwake);
      }

      float fillStrength = (isDarkCanvas ? 0.22 : 0.14) + pulse * 0.08;
      float stripeStrength = (isDarkCanvas ? 0.36 : 0.28) + pulse * 0.12;
      canvasColor = mix(paperColor, hatchInk, fillStrength + stripe * stripeStrength);
    }

    if (progress > 0.0001) {
      isPaintedRegion = 1.0;
      float noiseScale = uTechnique == 2 ? 12.0 : uTechnique == 5 ? 42.0 : 26.0;
      float organicNoise = fbm(clampedUv * noiseScale + float(regionId) * 0.73);
      vec2 delta = (clampedUv - originUv) * vec2(uArtworkAspect, 1.0);
      float maxLen = max(maxRadius * max(uArtworkAspect, 1.0), 0.03);
      float normDist = length(delta) / maxLen;

      float noiseAmp = uTechnique == 2 ? 0.04 : uTechnique == 5 ? 0.28 : 0.22;
      float waveEdge = normDist + (organicNoise - 0.5) * noiseAmp;
      float radiusFront = mix(-0.14, 1.24, progress);
      float feather = uTechnique == 2 ? 0.015 : 0.04;
      float mask = 1.0 - smoothstep(radiusFront - feather, radiusFront + feather, waveEdge);
      paintCoverage = mask;

      vec3 artColor = texture(uArtTex, clampedUv).rgb;
      vec3 painted = applyTechniqueFinish(
        artColor,
        regionId,
        matType,
        clampedUv,
        paperGrain,
        lineAlpha,
        ambientAwake
      );
      painted = applyAtmosphere(painted, matType, ambientAwake);

      // Borde húmedo / destello de expansión propio de cada técnica.
      if (progress < 0.995) {
        float wetRing = exp(-pow((waveEdge - radiusFront) / 0.05, 2.0));
        if (uTechnique == 2) {
          painted = mix(painted, vec3(1.0, 0.98, 0.92), wetRing * 0.65);
        } else if (uTechnique == 3) {
          painted = mix(painted, vec3(0.98, 0.80, 0.34), wetRing * 0.58);
        } else {
          vec3 wetTint = applyAtmosphere(baseColor * (isDarkCanvas ? 1.25 : 0.84), matType, ambientAwake);
          painted = mix(painted, wetTint, wetRing * 0.34);
        }
      }

      // Onda luminosa armónica al completar todas las celdas de este color.
      if (flashWave > 0.005) {
        vec3 shimmer = mix(vec3(1.0, 0.97, 0.86), painted * 1.22, 0.35);
        painted = mix(painted, shimmer, flashWave * 0.5);
      }

      canvasColor = mix(canvasColor, painted, mask);
    }
  }

  // Contornos adaptados a la técnica.
  if (lineAlpha > 0.01) {
    vec3 lineCol = uLineColor;
    float lineStrength = mix(0.56, 0.08, paintCoverage);

    if (uTechnique == 1) {
      // Óleo impasto: cubre las líneas casi por completo.
      lineStrength = mix(0.52, 0.04, paintCoverage);
    } else if (uTechnique == 2) {
      // Vitral: juntas metálicas oscuras de plomo permanentes.
      lineCol = vec3(0.11, 0.12, 0.14);
      lineStrength = mix(0.58, 0.90, paintCoverage);
    } else if (uTechnique == 3) {
      // Kintsugi: contornos de tinta fina que se transforman en pan de oro brillante al pintarse.
      float goldPhase = (uPointerUv.x - uPointerUv.y) * 8.0 * uInteractiveLight;
      float goldSheen = 0.55 + 0.45 * sin(clampedUv.x * 28.0 + clampedUv.y * 19.0 + goldPhase);
      vec3 kintsugiGold = mix(vec3(0.76, 0.55, 0.18), vec3(1.0, 0.89, 0.52), goldSheen);
      lineCol = mix(vec3(0.24, 0.21, 0.17), kintsugiGold, paintCoverage);
      lineStrength = mix(0.46, 0.88, paintCoverage);
    } else if (uTechnique == 4) {
      // Pastel sobre negro: contornos plateados tenues.
      lineCol = vec3(0.58, 0.62, 0.72);
      lineStrength = mix(0.44, 0.06, paintCoverage);
    } else if (uTechnique == 5) {
      // Puntillismo: desaparecen casi por completo al florecer los puntos.
      lineStrength = mix(0.48, 0.04, paintCoverage);
    }

    if (isPaintedRegion > 0.5 || uTechnique != 3) {
      canvasColor = mix(canvasColor, lineCol, lineAlpha * lineStrength);
    } else {
      canvasColor = mix(canvasColor, lineCol, lineAlpha * lineStrength);
    }
  }

  // Sombra interior muy sutil en los bordes del papel.
  float edgeDist = min(min(clampedUv.x, 1.0 - clampedUv.x), min(clampedUv.y, 1.0 - clampedUv.y));
  float borderShade = smoothstep(0.0, 0.01, edgeDist);
  canvasColor *= mix(isDarkCanvas ? 0.86 : 0.95, 1.0, borderShade);

  fragColor = vec4(clamp(canvasColor, 0.0, 1.0), 1.0);
}
`;
