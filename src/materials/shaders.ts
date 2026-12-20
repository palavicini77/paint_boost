export const PAINT_VERTEX_SHADER = `#version 300 es
precision highp float;

out vec2 vScreenUv;

void main() {
  // Triángulo fullscreen sin necesidad de VBO adicional.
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
uniform vec3 uCamera; // (centerU, centerV, zoomPxPerArtworkHeight)
uniform vec2 uPointerUv;
uniform float uTime;
uniform float uReducedMotion;

uniform sampler2D uIdMap;
uniform sampler2D uLinesTex;
uniform sampler2D uRegionState;

uniform vec3 uAccentColors[8];

// Ruido hash y value noise ligero para grano de papel y expansión líquida.
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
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
  vec2 deltaUv = vec2(centeredPx.x / artworkW, centeredPx.y / artworkH);
  return uCamera.xy + deltaUv;
}

vec3 applyMaterialFinish(
  vec3 baseColor,
  vec3 accentColor,
  int matType,
  vec2 uv,
  float paperGrain,
  float fineNoise,
  float macroNoise
) {
  vec2 lightVec = uPointerUv - uv;
  float pointerDist = length(lightVec);
  float softSpec = exp(-pointerDist * pointerDist * 14.0);

  if (matType == 0) {
    // Cal blanca rugosa: mate con micro-relieve mineral.
    float mineral = (fineNoise - 0.5) * 0.06 + (paperGrain - 0.5) * 0.04;
    return mix(baseColor, accentColor, smoothstep(0.65, 1.0, fineNoise) * 0.2) + mineral;
  }
  if (matType == 1) {
    // Sombra azulada de cal: lavado fresco con leve gradiente atmosférico.
    float wash = (macroNoise - 0.5) * 0.14;
    return mix(baseColor, accentColor, clamp(0.18 + wash, 0.0, 0.55));
  }
  if (matType == 2) {
    // Acuarela azul Egeo: blooms orgánicos y riqueza tonal.
    float bloom = smoothstep(0.28, 0.78, macroNoise);
    float pigment = (fineNoise - 0.5) * 0.08;
    float gentleShimmer = (1.0 - uReducedMotion) * sin(uv.x * 38.0 + uTime * 1.1) * 0.012;
    return mix(baseColor * 1.08, accentColor, bloom * 0.52) + pigment + gentleShimmer;
  }
  if (matType == 3) {
    // Terracota al óleo: trazo denso con relieve tipo impasto simulado.
    float brush = fbm(vec2(uv.x * 95.0, uv.y * 32.0));
    float ridge = smoothstep(0.35, 0.7, brush);
    float lightRim = (brush - 0.5) * 0.16;
    return mix(accentColor, baseColor * 1.06, 0.55 + ridge * 0.35) + lightRim;
  }
  if (matType == 4) {
    // Cerámica esmaltada: superficie satinada con reflejo suave al cursor.
    float sheen = softSpec * 0.26;
    float glaze = smoothstep(0.2, 0.8, macroNoise) * 0.22;
    return mix(baseColor, accentColor, glaze) + vec3(sheen * 0.85, sheen, sheen);
  }
  if (matType == 5) {
    // Buganvilla orgánica: motas de pétalo y vitalidad cromática.
    float petals = smoothstep(0.42, 0.78, fbm(uv * 88.0));
    return mix(baseColor, accentColor, petals * 0.45) + (fineNoise - 0.5) * 0.06;
  }
  if (matType == 6) {
    // Follaje de olivo: acuarela terrosa cálida con motas suaves.
    float leafVar = smoothstep(0.3, 0.75, fbm(uv * 64.0));
    return mix(accentColor, baseColor * 1.06, 0.38 + leafVar * 0.5);
  }
  // matType == 7: Pan de oro / Luz solar metálica con brillo dinámico.
  float glintBand = sin((uv.x * 16.0 - uv.y * 10.0) + (uPointerUv.x - uPointerUv.y) * 5.0);
  float glint = pow(max(0.0, glintBand * 0.5 + 0.5), 6.0) * 0.22;
  float sparkle = softSpec * 0.34;
  float foil = (fineNoise - 0.5) * 0.12;
  return mix(accentColor, baseColor * 1.08, 0.58 + foil) + vec3(1.0, 0.94, 0.74) * (glint + sparkle);
}

void main() {
  vec2 uv = screenToArtworkUv(vScreenUv);

  // Fondo de escritorio cálido de taller mediterráneo.
  float deskGrain = valueNoise(vScreenUv * uViewport * 0.22);
  vec2 vignetteVec = vScreenUv - 0.5;
  float vignette = dot(vignetteVec, vignetteVec) * 0.45;
  vec3 deskColor = vec3(0.915, 0.882, 0.824) - vignette * 0.09 + (deskGrain - 0.5) * 0.014;

  // Sombra suave proyectada por la lámina de papel artesanal.
  vec2 shadowUv = uv - vec2(0.008, 0.014);
  vec2 outsideDist = max(max(-shadowUv, shadowUv - 1.0), 0.0);
  float shadowMask = exp(-length(outsideDist) * 52.0) * 0.22;

  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(deskColor * (1.0 - shadowMask), 1.0);
    return;
  }

  // Papel de algodón base.
  float paperMacro = fbm(uv * vec2(26.0, 18.0));
  float paperFine = valueNoise(uv * vec2(420.0, 260.0));
  float paperFiber = valueNoise(vec2(uv.x * 160.0, uv.y * 540.0));
  float paperGrain = paperFine * 0.6 + paperFiber * 0.4;
  vec3 paperColor = vec3(0.961, 0.937, 0.894) + (paperMacro - 0.5) * 0.025 + (paperGrain - 0.5) * 0.028;

  // Lectura O(1) del mapa de IDs (NEAREST).
  ivec2 idSize = textureSize(uIdMap, 0);
  ivec2 idCoord = clamp(ivec2(uv * vec2(idSize)), ivec2(0), idSize - ivec2(1));
  vec4 idSample = texelFetch(uIdMap, idCoord, 0);

  int regionId = int(floor(idSample.r * 255.0 + 0.5))
               + int(floor(idSample.g * 255.0 + 0.5)) * 256;
  int matType = clamp(int(floor(idSample.b * 255.0 + 0.5)), 0, 7);

  vec3 canvasColor = paperColor;
  float paintCoverage = 0.0;

  if (regionId > 0) {
    vec4 state0 = texelFetch(uRegionState, ivec2(regionId, 0), 0);
    vec4 state1 = texelFetch(uRegionState, ivec2(regionId, 1), 0);

    float progress = state0.r;
    vec2 originUv = state0.gb;
    float maxRadius = max(state0.a, 0.02);
    vec3 baseColor = state1.rgb;
    float isHighlighted = state1.a;

    // Pulso muy sutil sobre las regiones sin pintar del número seleccionado.
    if (progress <= 0.0001 && isHighlighted > 0.5) {
      float pulse = uReducedMotion > 0.5 ? 0.6 : (0.5 + 0.5 * sin(uTime * 2.8));
      vec3 hintTint = mix(paperColor, baseColor, 0.14 + pulse * 0.08);
      canvasColor = hintTint;
    }

    if (progress > 0.0001) {
      // Expansión líquida orgánica desde el punto de clic con frente irregular.
      float organicNoise = fbm(uv * 28.0 + float(regionId) * 0.73);
      vec2 delta = (uv - originUv) * vec2(uArtworkAspect, 1.0);
      float maxLen = max(maxRadius * max(uArtworkAspect, 1.0), 0.03);
      float normDist = length(delta) / maxLen;

      float waveEdge = normDist + (organicNoise - 0.5) * 0.22;
      float radiusFront = mix(-0.14, 1.24, progress);
      float feather = 0.045;
      float mask = 1.0 - smoothstep(radiusFront - feather, radiusFront + feather, waveEdge);
      paintCoverage = mask;

      // Acabado específico del material.
      vec3 accentColor = uAccentColors[matType];
      float fineNoise = valueNoise(uv * vec2(150.0, 95.0) + float(regionId) * 0.17);
      vec3 materialColor = applyMaterialFinish(
        baseColor,
        accentColor,
        matType,
        uv,
        paperGrain,
        fineNoise,
        organicNoise
      );

      // Integración sutil con la textura del papel artesanal.
      materialColor *= mix(0.955, 1.03, paperGrain);

      // Borde húmedo temporal justo en el frente de onda mientras la pintura avanza.
      if (progress < 0.995) {
        float wetRing = exp(-pow((waveEdge - radiusFront) / 0.055, 2.0));
        materialColor = mix(materialColor, accentColor * 0.92, wetRing * 0.34);
      }

      canvasColor = mix(canvasColor, materialColor, mask);
    }
  }

  // Contorno artístico en grafito cálido, atenuado al integrarse con la pintura.
  float lineAlpha = texture(uLinesTex, uv).a;
  vec3 lineColor = vec3(0.235, 0.275, 0.329);
  float lineStrength = mix(0.68, 0.28, paintCoverage);
  canvasColor = mix(canvasColor, lineColor, lineAlpha * lineStrength);

  // Marco interior editorial muy sutil en los bordes del papel.
  float edgeDist = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  float borderShade = smoothstep(0.0, 0.012, edgeDist);
  canvasColor *= mix(0.96, 1.0, borderShade);

  fragColor = vec4(clamp(canvasColor, 0.0, 1.0), 1.0);
}
`;
