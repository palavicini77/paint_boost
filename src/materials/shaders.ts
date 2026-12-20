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

// Horas del Sol
uniform vec3 uDeskColor;
uniform vec3 uPaperColor;
uniform vec3 uLineColor;
uniform vec3 uAtmTint;
uniform vec4 uAtmParams; // [tintStrength, saturation, brightness, goldEmissive]

// Bruma
uniform float uBrumaActive;
uniform float uBrumaRadius;

uniform sampler2D uArtTex;
uniform sampler2D uIdMap;
uniform sampler2D uLinesTex;
uniform sampler2D uRegionState;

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

  // En Noche de Faroles / Atardecer, los tonos dorados y cálidos luminosos resplandecen.
  if (matType == 7 && goldEmissive > 0.01) {
    float pulse = (1.0 - uReducedMotion) * 0.08 * sin(uTime * 2.4);
    float boost = 0.45 + ambientAwake * 0.35;
    vec3 warmGold = vec3(1.0, 0.87, 0.54);
    graded = mix(graded, warmGold, goldEmissive * (boost + pulse));
    graded += warmGold * goldEmissive * 0.16;
  }
  return graded;
}

vec3 enhancePaintedMaterial(vec3 artColor, int matType, vec2 uv, float paperGrain, float ambientAwake) {
  vec2 lightVec = uPointerUv - uv;
  float pointerDist = length(lightVec);
  float softSpec = exp(-pointerDist * pointerDist * 14.0);
  float alive = ambientAwake * (1.0 - uReducedMotion);

  vec3 col = artColor;

  if (matType == 2) {
    // Acuarela/agua: sutil centelleo especular y frescura cuando la escena despierta.
    float shimmer = alive * pow(max(0.0, sin(uv.x * 78.0 - uTime * 1.8 + uv.y * 24.0)), 16.0) * 0.09;
    col += vec3(0.88, 0.96, 1.0) * shimmer;
  } else if (matType == 4) {
    // Cerámica/esmalte: reflejo satinado suave al mover el cursor.
    col += vec3(0.88, 0.96, 1.0) * (softSpec * 0.14);
  } else if (matType == 7) {
    // Dorados/luces solares: brillo anisotrópico cálido.
    float glintBand = sin((uv.x * 16.0 - uv.y * 10.0) + (uPointerUv.x - uPointerUv.y) * 5.0);
    float glint = pow(max(0.0, glintBand * 0.5 + 0.5), 7.0) * 0.12;
    col += vec3(1.0, 0.94, 0.72) * (glint + softSpec * 0.16);
  } else if (matType == 3) {
    // Óleo/terracota: ligerísima luz rasante al cursor.
    col += vec3(1.0, 0.92, 0.82) * (softSpec * 0.05);
  }

  // Integración muy sutil con la textura del papel artesanal para que parezca obra real en papel.
  return col * mix(0.965, 1.025, paperGrain);
}

void main() {
  vec2 uv = screenToArtworkUv(vScreenUv);

  // Escritorio editorial exterior con sombra proyectada de la lámina.
  if (uExportMode < 0.5) {
    float deskGrain = valueNoise(vScreenUv * uViewport * 0.22);
    vec2 vignetteVec = vScreenUv - 0.5;
    float vignette = dot(vignetteVec, vignetteVec) * 0.48;
    vec3 deskColor = uDeskColor * (1.0 - vignette * 0.22) + (deskGrain - 0.5) * 0.014;

    vec2 shadowUv = uv - vec2(0.008, 0.014);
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
    + (paperMacro - 0.5) * 0.022
    + (paperGrain - 0.5) * 0.024;

  // Visibilidad del aura en modo Bruma.
  float auraReveal = 1.0;
  if (uBrumaActive > 0.5) {
    vec2 diff = (clampedUv - uPointerUv) * vec2(uArtworkAspect, 1.0);
    float dist = length(diff);
    auraReveal = 1.0 - smoothstep(uBrumaRadius * 0.45, uBrumaRadius * 1.25, dist);
  }

  // Lectura O(1) del ID-Map exacto sin pérdida.
  ivec2 idSize = textureSize(uIdMap, 0);
  ivec2 idCoord = clamp(ivec2(clampedUv * vec2(idSize)), ivec2(0), idSize - ivec2(1));
  vec4 idSample = texelFetch(uIdMap, idCoord, 0);

  int regionId = int(floor(idSample.r * 255.0 + 0.5))
               + int(floor(idSample.g * 255.0 + 0.5)) * 256;
  int matType = clamp(int(floor(idSample.b * 255.0 + 0.5)), 0, 7);

  vec3 canvasColor = paperColor;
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
    float flashWave = state2.g;
    float ambientAwake = state2.b;

    // Tramado diagonal editorial nítido para identificar al instante el número seleccionado,
    // incluso en regiones muy pequeñas antes de hacer zoom.
    if (progress <= 0.0001 && isHighlighted > 0.5) {
      float pulse = uReducedMotion > 0.5 ? 0.6 : (0.5 + 0.5 * sin(uTime * 3.0));
      float stripePhase = fract((gl_FragCoord.x + gl_FragCoord.y) / 9.0);
      float stripe = smoothstep(0.32, 0.45, stripePhase) * (1.0 - smoothstep(0.62, 0.75, stripePhase));
      float brumaMult = uBrumaActive > 0.5 ? mix(0.08, 1.0, auraReveal) : 1.0;

      // Garantizar buen contraste incluso cuando el color seleccionado es muy claro (ej. cal blanca).
      float colorLuma = dot(baseColor, vec3(0.299, 0.587, 0.114));
      vec3 hatchInk = colorLuma > 0.78
        ? vec3(0.18, 0.42, 0.62)
        : applyAtmosphere(baseColor, matType, ambientAwake);

      float fillStrength = (0.14 + pulse * 0.08) * brumaMult;
      float stripeStrength = (0.28 + pulse * 0.12) * brumaMult;
      canvasColor = mix(paperColor, hatchInk, fillStrength + stripe * stripeStrength);
    }

    if (progress > 0.0001) {
      isPaintedRegion = 1.0;
      float organicNoise = fbm(clampedUv * 26.0 + float(regionId) * 0.73);
      vec2 delta = (clampedUv - originUv) * vec2(uArtworkAspect, 1.0);
      float maxLen = max(maxRadius * max(uArtworkAspect, 1.0), 0.03);
      float normDist = length(delta) / maxLen;

      float waveEdge = normDist + (organicNoise - 0.5) * 0.22;
      float radiusFront = mix(-0.14, 1.24, progress);
      float feather = 0.04;
      float mask = 1.0 - smoothstep(radiusFront - feather, radiusFront + feather, waveEdge);
      paintCoverage = mask;

      // Revelado de la pintura realista original (pinceladas, luz y sombreado reales).
      vec3 artColor = texture(uArtTex, clampedUv).rgb;
      vec3 painted = enhancePaintedMaterial(artColor, matType, clampedUv, paperGrain, ambientAwake);
      painted = applyAtmosphere(painted, matType, ambientAwake);

      // Borde húmedo sutil en el frente de onda mientras se expande la gota.
      if (progress < 0.995) {
        float wetRing = exp(-pow((waveEdge - radiusFront) / 0.05, 2.0));
        vec3 wetTint = applyAtmosphere(baseColor * 0.85, matType, ambientAwake);
        painted = mix(painted, wetTint, wetRing * 0.34);
      }

      // Onda luminosa armónica al completar todas las celdas de este color.
      if (flashWave > 0.005) {
        vec3 shimmer = mix(vec3(1.0, 0.97, 0.86), painted * 1.22, 0.35);
        painted = mix(painted, shimmer, flashWave * 0.5);
      }

      canvasColor = mix(canvasColor, painted, mask);
    }
  }

  // Contornos finos anti-aliased teñidos dinámicamente según atmósfera.
  // Se atenúan casi por completo al pintarse para mostrar el cuadro realista sin líneas invasivas.
  float lineAlpha = texture(uLinesTex, clampedUv).a;
  if (lineAlpha > 0.01) {
    float lineStrength = mix(0.56, 0.08, paintCoverage);
    if (uBrumaActive > 0.5 && isPaintedRegion < 0.5) {
      lineStrength *= mix(0.08, 1.0, auraReveal);
    }
    canvasColor = mix(canvasColor, uLineColor, lineAlpha * lineStrength);
  }

  // Sombra interior muy sutil en los bordes del papel.
  float edgeDist = min(min(clampedUv.x, 1.0 - clampedUv.x), min(clampedUv.y, 1.0 - clampedUv.y));
  float borderShade = smoothstep(0.0, 0.01, edgeDist);
  canvasColor *= mix(0.95, 1.0, borderShade);

  fragColor = vec4(clamp(canvasColor, 0.0, 1.0), 1.0);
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

uniform float uBrumaActive;
uniform float uBrumaRadius;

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

  if (uBrumaActive > 0.5) {
    float drift = uReducedMotion > 0.5 ? 0.0 : uTime * 0.035;
    float mist = fbm(frameUv * vec2(4.2, 3.0) + vec2(drift, -drift * 0.5));
    float mistDetail = fbm(frameUv * vec2(8.5, 6.2) - vec2(drift * 0.7, drift * 0.3));
    float density = mix(0.6, 0.92, mist * 0.65 + mistDetail * 0.35);

    vec2 diff = (frameUv - uPointerUv) * vec2(uArtworkAspect, 1.0);
    float dist = length(diff);
    float clearing = smoothstep(uBrumaRadius * 0.28, uBrumaRadius * 1.18, dist);
    float mistAlpha = density * clearing * 0.54;

    vec3 mistColor = mix(uPaperColor, vec3(0.96, 0.98, 1.0), 0.32);
    float rim = exp(-pow((dist - uBrumaRadius * 0.72) / 0.045, 2.0)) * 0.14;
    col = mix(mistColor, vec3(1.0, 0.97, 0.88), rim);
    alpha = max(mistAlpha, rim * 0.45);
  }

  if (uRippleActive > 0.5) {
    vec2 diff = (frameUv - uRippleOrigin) * vec2(uArtworkAspect, 1.0);
    float dist = length(diff);
    float radius = mix(0.02, 0.62, uRippleProgress);
    float width = mix(0.038, 0.018, uRippleProgress);
    float ring = exp(-pow((dist - radius) / width, 2.0));
    float ring2 = exp(-pow((dist - radius * 0.72) / (width * 0.9), 2.0)) * 0.55;
    float fade = 1.0 - uRippleProgress;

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
