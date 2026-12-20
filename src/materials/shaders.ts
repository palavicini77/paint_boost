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

export const PAPER_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vScreenUv;
out vec4 fragColor;

uniform vec2 uViewport;
uniform float uArtworkAspect;
uniform vec3 uCamera;
uniform float uExportMode;
uniform vec3 uDeskColor;
uniform vec3 uPaperColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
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

vec2 screenToArtworkUv(vec2 screenUv) {
  vec2 screenPx = screenUv * uViewport;
  vec2 centeredPx = screenPx - uViewport * 0.5;
  float artworkH = uCamera.z;
  float artworkW = artworkH * uArtworkAspect;
  return uCamera.xy + vec2(centeredPx.x / artworkW, centeredPx.y / artworkH);
}

void main() {
  vec2 uv = screenToArtworkUv(vScreenUv);

  if (uExportMode < 0.5) {
    float deskGrain = valueNoise(vScreenUv * uViewport * 0.22);
    vec2 vignetteVec = vScreenUv - 0.5;
    float vignette = dot(vignetteVec, vignetteVec) * 0.48;
    vec3 deskColor = uDeskColor * (1.0 - vignette * 0.22) + (deskGrain - 0.5) * 0.014;

    vec2 shadowUv = uv - vec2(0.008, 0.015);
    vec2 outsideDist = max(max(-shadowUv, shadowUv - 1.0), 0.0);
    float shadowMask = exp(-length(outsideDist) * 48.0) * 0.28;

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
  vec3 paperColor = uPaperColor
    + (paperMacro - 0.5) * 0.025
    + (paperGrain - 0.5) * 0.028;

  float edgeDist = min(min(clampedUv.x, 1.0 - clampedUv.x), min(clampedUv.y, 1.0 - clampedUv.y));
  float borderShade = smoothstep(0.0, 0.014, edgeDist);
  paperColor *= mix(0.955, 1.0, borderShade);

  fragColor = vec4(clamp(paperColor, 0.0, 1.0), 1.0);
}
`;

export const LAYER_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vScreenUv;
out vec4 fragColor;

uniform vec2 uViewport;
uniform float uArtworkAspect;
uniform vec3 uCamera;
uniform vec2 uPointerUv;
uniform vec2 uParallaxOffset;
uniform float uTime;
uniform float uReducedMotion;
uniform int uLayerMode; // 0 = normal (activa/completada), 1 = futura (solo trazo suave)
uniform int uLayerIndex;

// Horas del Sol
uniform vec3 uPaperColor;
uniform vec3 uLineColor;
uniform vec3 uAtmTint;
uniform vec4 uAtmParams; // [tintStrength, saturation, brightness, goldEmissive]

// Bruma
uniform float uBrumaActive;
uniform float uBrumaRadius;

uniform sampler2D uIdMap;
uniform sampler2D uLinesTex;
uniform sampler2D uRegionState;
uniform vec3 uAccentColors[8];

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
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

  // En Noche de Faroles / Atardecer, el pan de oro resplandece cálidamente.
  if (matType == 7 && goldEmissive > 0.01) {
    float pulse = (1.0 - uReducedMotion) * 0.08 * sin(uTime * 2.4);
    float boost = 0.45 + ambientAwake * 0.35;
    vec3 warmGold = vec3(1.0, 0.85, 0.48);
    graded = mix(graded, warmGold, goldEmissive * (boost + pulse));
    graded += warmGold * goldEmissive * 0.18;
  }
  return graded;
}

vec3 applyMaterialFinish(
  vec3 baseColor,
  vec3 accentColor,
  int matType,
  vec2 uv,
  float paperGrain,
  float fineNoise,
  float macroNoise,
  float ambientAwake
) {
  vec2 lightVec = uPointerUv - uv;
  float pointerDist = length(lightVec);
  float softSpec = exp(-pointerDist * pointerDist * 13.0);
  float alive = ambientAwake * (1.0 - uReducedMotion);

  if (matType == 0) {
    float mineral = (fineNoise - 0.5) * 0.065 + (paperGrain - 0.5) * 0.045;
    float trowel = fbm(vec2(uv.x * 48.0, uv.y * 84.0));
    return mix(baseColor, accentColor, smoothstep(0.58, 0.96, trowel) * 0.24) + mineral;
  }
  if (matType == 1) {
    float wash = (macroNoise - 0.5) * 0.16;
    return mix(baseColor, accentColor, clamp(0.18 + wash, 0.0, 0.58)) + (paperGrain - 0.5) * 0.025;
  }
  if (matType == 2) {
    float ripple = alive * sin(uv.x * 44.0 + uv.y * 12.0 + uTime * 1.45) * 0.022;
    float glint = alive * pow(max(0.0, sin(uv.x * 72.0 - uTime * 1.9 + macroNoise * 5.0)), 14.0) * 0.14;
    float bloom = smoothstep(0.24, 0.78, macroNoise + ripple * 2.0);
    return mix(baseColor * 1.09, accentColor, bloom * 0.54)
      + (fineNoise - 0.5) * 0.075
      + vec3(0.85, 0.96, 1.0) * glint;
  }
  if (matType == 3) {
    float brush = fbm(vec2(uv.x * 112.0, uv.y * 36.0));
    float crossBrush = valueNoise(vec2(uv.x * 44.0, uv.y * 128.0));
    float ridge = smoothstep(0.32, 0.72, brush * 0.7 + crossBrush * 0.3);
    float lightRim = (brush - 0.5) * 0.17 + softSpec * 0.07;
    return mix(accentColor, baseColor * 1.08, 0.52 + ridge * 0.38) + lightRim;
  }
  if (matType == 4) {
    float sheen = softSpec * 0.32;
    float glazeWave = alive * sin(uv.x * 32.0 + uTime * 1.2) * 0.015;
    float glaze = smoothstep(0.22, 0.82, macroNoise + glazeWave) * 0.25;
    return mix(baseColor, accentColor, glaze) + vec3(sheen * 0.82, sheen * 0.96, sheen);
  }
  if (matType == 5) {
    float sway = alive * sin(uTime * 1.6 + uv.x * 18.0) * 0.015;
    float petals = smoothstep(0.38, 0.78, fbm((uv + vec2(sway, 0.0)) * 96.0));
    return mix(baseColor * 1.05, accentColor, petals * 0.48) + (fineNoise - 0.5) * 0.07;
  }
  if (matType == 6) {
    float sway = alive * sin(uTime * 1.3 + uv.x * 22.0 + uv.y * 8.0) * 0.012;
    float leafVar = smoothstep(0.28, 0.76, fbm((uv + vec2(sway, 0.0)) * 68.0));
    return mix(accentColor, baseColor * 1.08, 0.36 + leafVar * 0.54);
  }
  float glintBand = sin((uv.x * 18.0 - uv.y * 11.0) + (uPointerUv.x - uPointerUv.y) * 6.0);
  float glint = pow(max(0.0, glintBand * 0.5 + 0.5), 6.0) * 0.25;
  float warmPulse = alive * (0.04 + 0.05 * sin(uTime * 2.1 + uv.x * 9.0));
  float sparkle = softSpec * 0.36;
  float foil = (fineNoise - 0.5) * 0.13;
  return mix(accentColor, baseColor * 1.1, 0.56 + foil)
    + vec3(1.0, 0.94, 0.72) * (glint + sparkle + warmPulse);
}

void main() {
  vec2 frameUv = screenToArtworkUv(vScreenUv);
  if (frameUv.x < 0.0 || frameUv.x > 1.0 || frameUv.y < 0.0 || frameUv.y > 1.0) {
    discard;
  }

  vec2 uv = frameUv - uParallaxOffset;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    discard;
  }

  if (uLayerMode == 1) {
    float ghostLine = texture(uLinesTex, uv).a;
    if (ghostLine <= 0.01) discard;
    fragColor = vec4(uLineColor, ghostLine * 0.15);
    return;
  }

  // Factor de visibilidad del aura en modo Bruma (1.0 fuera de Bruma).
  float auraReveal = 1.0;
  if (uBrumaActive > 0.5) {
    vec2 diff = (frameUv - uPointerUv) * vec2(uArtworkAspect, 1.0);
    float dist = length(diff);
    auraReveal = 1.0 - smoothstep(uBrumaRadius * 0.45, uBrumaRadius * 1.25, dist);
  }

  ivec2 idSize = textureSize(uIdMap, 0);
  ivec2 idCoord = clamp(ivec2(uv * vec2(idSize)), ivec2(0), idSize - ivec2(1));
  vec4 idSample = texelFetch(uIdMap, idCoord, 0);

  int regionId = int(floor(idSample.r * 255.0 + 0.5))
               + int(floor(idSample.g * 255.0 + 0.5)) * 256;
  int matType = clamp(int(floor(idSample.b * 255.0 + 0.5)), 0, 7);

  float lineAlpha = texture(uLinesTex, uv).a;
  if (regionId <= 0 && lineAlpha <= 0.01) {
    discard;
  }

  vec3 outColor = vec3(0.0);
  float outAlpha = 0.0;
  float paintCoverage = 0.0;
  float isPaintedRegion = 0.0;

  if (regionId > 0) {
    vec4 state0 = texelFetch(uRegionState, ivec2(regionId, 0), 0);
    vec4 state1 = texelFetch(uRegionState, ivec2(regionId, 1), 0);
    vec4 state2 = texelFetch(uRegionState, ivec2(regionId, 2), 0);

    float progress = state0.r;
    vec2 originUv = state0.gb;
    float maxRadius = max(state0.a, 0.02);
    vec3 baseColor = state1.rgb;
    float isHighlighted = state1.a;
    float regionOpacity = clamp(state2.r, 0.05, 1.0);
    float flashWave = state2.g;
    float ambientAwake = state2.b;

    if (progress <= 0.0001 && isHighlighted > 0.5) {
      float pulse = uReducedMotion > 0.5 ? 0.6 : (0.5 + 0.5 * sin(uTime * 2.9));
      vec3 hintColor = applyAtmosphere(baseColor, matType, ambientAwake);
      float brumaMult = uBrumaActive > 0.5 ? mix(0.06, 1.0, auraReveal) : 1.0;
      outColor = mix(uPaperColor, hintColor, 0.28 + pulse * 0.14);
      outAlpha = (0.42 + pulse * 0.14) * brumaMult;
    }

    if (progress > 0.0001) {
      isPaintedRegion = 1.0;
      float organicNoise = fbm(uv * 28.0 + float(regionId) * 0.73);
      float paperFine = valueNoise(uv * vec2(420.0, 260.0));
      float paperFiber = valueNoise(vec2(uv.x * 160.0, uv.y * 540.0));
      float paperGrain = paperFine * 0.6 + paperFiber * 0.4;

      vec2 delta = (uv - originUv) * vec2(uArtworkAspect, 1.0);
      float maxLen = max(maxRadius * max(uArtworkAspect, 1.0), 0.03);
      float normDist = length(delta) / maxLen;

      float waveEdge = normDist + (organicNoise - 0.5) * 0.22;
      float radiusFront = mix(-0.14, 1.24, progress);
      float feather = 0.045;
      float mask = 1.0 - smoothstep(radiusFront - feather, radiusFront + feather, waveEdge);
      paintCoverage = mask * regionOpacity;

      vec3 accentColor = uAccentColors[matType];
      float fineNoise = valueNoise(uv * vec2(150.0, 95.0) + float(regionId) * 0.17);
      vec3 materialColor = applyMaterialFinish(
        baseColor,
        accentColor,
        matType,
        uv,
        paperGrain,
        fineNoise,
        organicNoise,
        ambientAwake
      );

      materialColor *= mix(0.955, 1.03, paperGrain);
      materialColor = applyAtmosphere(materialColor, matType, ambientAwake);

      if (progress < 0.995) {
        float wetRing = exp(-pow((waveEdge - radiusFront) / 0.055, 2.0));
        vec3 wetAccent = applyAtmosphere(accentColor * 0.9, matType, ambientAwake);
        materialColor = mix(materialColor, wetAccent, wetRing * 0.34);
      }

      if (flashWave > 0.005) {
        vec3 shimmer = mix(vec3(1.0, 0.96, 0.82), materialColor * 1.25, 0.35);
        materialColor = mix(materialColor, shimmer, flashWave * 0.52);
      }

      float srcAlpha = mask * regionOpacity;
      outColor = mix(outColor, materialColor, srcAlpha);
      outAlpha = max(outAlpha, srcAlpha);
    }
  }

  if (lineAlpha > 0.01) {
    float baseLineStrength = uLayerIndex == 5 ? 0.36 : 0.66;
    float paintedLineStrength = uLayerIndex == 5 ? 0.14 : 0.28;
    float lineStrength = mix(baseLineStrength, paintedLineStrength, clamp(paintCoverage, 0.0, 1.0));
    // En Bruma, los contornos aún sin pintar se esconden suavemente fuera del aura.
    if (uBrumaActive > 0.5 && isPaintedRegion < 0.5) {
      lineStrength *= mix(0.08, 1.0, auraReveal);
    }
    float la = lineAlpha * lineStrength;

    float resAlpha = la + outAlpha * (1.0 - la);
    if (resAlpha > 0.0001) {
      outColor = (uLineColor * la + outColor * outAlpha * (1.0 - la)) / resAlpha;
      outAlpha = resAlpha;
    }
  }

  if (outAlpha <= 0.004) discard;
  fragColor = vec4(clamp(outColor, 0.0, 1.0), clamp(outAlpha, 0.0, 1.0));
}
`;

export const OVERLAY_EFFECTS_FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 vScreenUv;
out vec4 fragColor;

uniform vec2 uViewport;
uniform float uArtworkAspect;
uniform vec3 uCamera;
uniform vec2 uPointerUv;
uniform float uTime;
uniform float uReducedMotion;
uniform vec3 uPaperColor;

// Bruma
uniform float uBrumaActive;
uniform float uBrumaRadius;

// Onda de Gota de Resonancia (Flujo)
uniform float uRippleActive;
uniform vec2 uRippleOrigin;
uniform float uRippleProgress;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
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
    p *= 2.02;
    amp *= 0.5;
  }
  return value;
}

vec2 screenToArtworkUv(vec2 screenUv) {
  vec2 screenPx = screenUv * uViewport;
  vec2 centeredPx = screenPx - uViewport * 0.5;
  float artworkH = uCamera.z;
  float artworkW = artworkH * uArtworkAspect;
  return uCamera.xy + vec2(centeredPx.x / artworkW, centeredPx.y / artworkH);
}

void main() {
  vec2 frameUv = screenToArtworkUv(vScreenUv);
  if (frameUv.x < 0.0 || frameUv.x > 1.0 || frameUv.y < 0.0 || frameUv.y > 1.0) {
    discard;
  }

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // 1. Neblina marina luminosa en modo Bruma que se aparta alrededor del cursor.
  if (uBrumaActive > 0.5) {
    float drift = uReducedMotion > 0.5 ? 0.0 : uTime * 0.035;
    float mist = fbm(frameUv * vec2(4.2, 3.0) + vec2(drift, -drift * 0.5));
    float mistDetail = fbm(frameUv * vec2(8.5, 6.2) - vec2(drift * 0.7, drift * 0.3));
    float density = mix(0.62, 0.94, mist * 0.65 + mistDetail * 0.35);

    vec2 diff = (frameUv - uPointerUv) * vec2(uArtworkAspect, 1.0);
    float dist = length(diff);
    float clearing = smoothstep(uBrumaRadius * 0.25, uBrumaRadius * 1.18, dist);
    float mistAlpha = density * clearing * 0.58;

    vec3 mistColor = mix(uPaperColor, vec3(0.96, 0.98, 1.0), 0.32);
    // Aura cálida muy tenue alrededor del claro del pincel.
    float rim = exp(-pow((dist - uBrumaRadius * 0.72) / 0.045, 2.0)) * 0.14;
    col = mix(mistColor, vec3(1.0, 0.97, 0.88), rim);
    alpha = max(mistAlpha, rim * 0.45);
  }

  // 2. Onda expansiva de Gota de Resonancia (modo Flujo).
  if (uRippleActive > 0.5) {
    vec2 diff = (frameUv - uRippleOrigin) * vec2(uArtworkAspect, 1.0);
    float dist = length(diff);
    float radius = mix(0.02, 0.62, uRippleProgress);
    float width = mix(0.038, 0.018, uRippleProgress);
    float ring = exp(-pow((dist - radius) / width, 2.0));
    float ring2 = exp(-pow((dist - radius * 0.72) / (width * 0.9), 2.0)) * 0.55;
    float fade = (1.0 - uRippleProgress);

    vec3 goldRing = vec3(0.98, 0.86, 0.52);
    vec3 aegeanRing = vec3(0.32, 0.76, 0.94);
    vec3 waveCol = mix(aegeanRing, goldRing, smoothstep(0.0, 1.0, ring));
    float waveAlpha = (ring + ring2) * fade * 0.68;

    float resAlpha = waveAlpha + alpha * (1.0 - waveAlpha);
    if (resAlpha > 0.0001) {
      col = (waveCol * waveAlpha + col * alpha * (1.0 - waveAlpha)) / resAlpha;
      alpha = resAlpha;
    }
  }

  if (alpha <= 0.004) discard;
  fragColor = vec4(clamp(col, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
}
`;
