# Arquitectura Técnica

## 1. Principios arquitectónicos

- **60 FPS fluidos en navegador:** todo el renderizado pictórico intensivo (expansión líquida, grano de papel, materiales, bruma y luz) se ejecuta en GPU mediante **WebGL2 + shaders GLSL**.
- **Orientado a datos:** las obras, capas, materiales y atmósferas se definen mediante activos y metadatos JSON, permitiendo agregar paisajes sin reescribir el motor.
- **Desacople limpio:** el estado de juego (`core`), los modos (`modes`), el renderizado 2D (`engine`) y el audio (`audio`) se comunican por eventos tipados.
- **Preparado para Fase 2:** el módulo 3D (*Diorama Blanco* con Three.js) vivirá aislado y se cargará de forma diferida (*lazy loading*) para no penalizar la carga inicial de la Fase 1.

---

## 2. Stack tecnológico planeado

| Capa | Tecnología | Motivo |
| --- | --- | --- |
| Lenguaje | TypeScript (modo estricto) | Seguridad de tipos entre datos de obra, estado y shaders. |
| Build / Dev | Vite | Arranque instantáneo, HMR rápido y *code splitting* limpio. |
| Render 2D | WebGL2 (GLSL ES 3.00) | Alto rendimiento en texturas, máscaras de regiones y efectos líquidos. |
| Audio | Web Audio API | Síntesis procedural liviana y música adaptativa sin archivos pesados. |
| UI | HTML/CSS moderno (editorial) o capa liviana desacoplada | Tipografía nítida, accesibilidad y mínimo overhead sobre el lienzo. |
| Render 3D (Fase 2) | Three.js (carga diferida) | Maqueta arquitectónica blanca 3D y proyección de pintura. |

---

## 3. Estructura de carpetas propuesta

```text
paint_boost/
├── docs/                       # Documentación viva del proyecto
├── public/
│   └── artworks/               # Activos finales optimizados (ID-maps, lineart, JSON)
├── src/
│   ├── core/                   # Estado global, bus de eventos, persistencia y tipos
│   ├── engine/                 # Contexto WebGL2, cámara zoom/pan, parallax y timelapse
│   ├── materials/              # Shaders GLSL y definiciones de materiales y atmósferas
│   ├── modes/                  # Lógica desacoplada: Atelier, Flujo, Bruma, Horas del Sol
│   ├── artworks/               # Cargador de obras, validación y catálogo
│   ├── audio/                  # Motor Web Audio API (SFX por material + capas adaptativas)
│   ├── ui/                     # Paleta, controles mínimos, galería y overlays editoriales
│   ├── diorama/                # (Fase 2) Módulo Three.js cargado bajo demanda
│   └── main.ts                 # Punto de entrada
├── tools/                      # Scripts futuros de preparación/validación de obras
├── CHANGELOG.md
└── README.md
```

---

## 4. Representación orientada a datos: *Region ID-Map* + JSON

En lugar de renderizar cientos de polígonos SVG individuales con filtros costosos, cada capa de una obra utiliza una combinación muy rápida y precisa:

1. **Mapa de IDs de región (`layer-N-id.png`):** imagen sin compresión con pérdida (PNG) donde el color RGB de cada píxel codifica un `regionId` entero único (permitiendo más de 65 000 regiones por capa si se necesita; en la práctica ~35–75).
2. **Línea artística (`layer-N-lines.png`):** contorno arquitectónico limpio pre-renderizado en alta resolución (o SDF de bordes) que garantiza trazos nítidos al hacer zoom.
3. **Metadatos (`artwork.json`):** descripción semántica de la obra, sus capas, paleta y regiones.

### Esquema conceptual de `artwork.json`
```json
{
  "id": "terraza-sobre-el-egeo",
  "world": "mediterranean",
  "title": "Terraza sobre el Egeo",
  "aspectRatio": [16, 10],
  "palette": [
    { "numberId": 1, "materialId": "limewash" },
    { "numberId": 3, "materialId": "aegean_watercolor" }
  ],
  "layers": [
    { "index": 1, "name": "Cielo y horizonte", "parallax": 0.15 },
    { "index": 2, "name": "Mar y acantilados", "parallax": 0.35 }
  ],
  "regions": [
    {
      "id": 42,
      "layer": 2,
      "numberId": 3,
      "materialId": "aegean_watercolor",
      "semanticGroup": "sea_main",
      "centroid": [0.42, 0.61],
      "area": 0.034,
      "neighbors": [41, 43, 50]
    }
  ]
}
```

### Ventajas técnicas de este enfoque
- **Hit-testing `O(1)`:** para saber qué región está bajo el cursor (tanto en clic como al arrastrar el pincel), basta leer el píxel del `ID-Map` en coordenadas del lienzo (sobre un buffer en memoria), sin pruebas punto-en-polígono costosas.
- **Animación líquida en GPU por región:** una textura de estado compacta (`regionStateTexture`, indexada por `regionId`) almacena para cada celda: `estado` (vacía / pintando / completa), `tiempoInicio` y `origenXY` del clic. El shader evalúa la distancia desde `origenXY` con ruido orgánico para expandir la pintura suavemente sin jamás salir del contorno del `regionId`.
- **Materiales y re-iluminación instantánea:** cambiar de atmósfera en *Horas del Sol* solo actualiza los *uniforms* de paleta y luz en los shaders, sin re-exportar texturas de cada obra.
- **Arrastre fluido seguro:** durante el arrastre se muestrean puntos interpolados entre el frame anterior y el actual sobre el `ID-Map`, pintando únicamente regiones donde `region.numberId === activeNumberId`.
- **Timelapse ultraligero:** guardar el historial completo de una partida consiste en almacenar un arreglo compacto de tuplas `[timestampMs, regionId, originX, originY]` (unos pocos kilobytes). Reproducirlo equivale a re-inyectar esos eventos en la textura de estado acelerando el reloj.
- **Brújula y grupos semánticos:** `centroid`, `area` y `semanticGroup` permiten ocultar números al alejar el zoom, ubicar la región más pequeña pendiente y disparar animaciones ambientales al completar un grupo.

---

## 5. Flujo de renderizado (por fotograma)

1. **Actualizar estado y relojes:** avanzar animaciones líquidas activas, decaimiento de *Armonía*, aura de *Bruma* e inercia de cámara.
2. **Actualizar `regionStateTexture`:** subir solo los cambios ocurridos en el frame (regiones nuevas o completadas).
3. **Dibujar capas 1 a 5 en orden:** para cada capa con su desplazamiento de *parallax*:
   - Base de papel con grano procedural.
   - Pigmento por región evaluando el shader del material correspondiente y su máscara de expansión líquida.
   - Contorno artístico atenuado donde ya existe pintura.
   - Efectos ambientales del grupo semántico (agua, brisa, luz).
4. **Post-proceso sutil:** aura de *Bruma* (si el modo está activo), onda de *Gota de Resonancia* (*Flujo*), *bloom* suave en emisivos (`gold_leaf` nocturno) y viñeta editorial casi imperceptible.
5. **Capa de números y UI:** números proyectados desde `centroid` con *parallax* sincronizado y desvanecimiento por zoom o completado.

---

## 6. Persistencia local

Se utilizará `localStorage` (o `IndexedDB` si el catálogo crece) con claves versionadas (`paint_boost:v1:*`):
- Progreso parcial por obra y modo (lista de regiones pintadas + historial compacto de timelapse).
- Obras completadas y mejores métricas suaves en *Flujo*.
- Atmósferas desbloqueadas en *Horas del Sol*.
- Preferencias del usuario (audio, movimiento reducido, ayudas).

---

## 7. Presupuestos de rendimiento

- **Objetivo de frame rate:** 60 FPS estables en escritorio y ≥ 30–60 FPS en móvil moderno.
- **Resolución de `ID-Map` por obra:** 1200–1600 px de ancho para carga rápida y nitidez en zoom (`< 900 KB` totales por obra entre `art.jpg`, `id-map.png`, `lines.png` y `artwork.json`).
- **Textura de estado:** `STATE_TEX_WIDTH = 2048`, `STATE_TEX_HEIGHT = 3` (`RGBA32F`, `gl.NEAREST`), soportando hasta 2047 regiones orgánicas por obra.
- **Pipeline de conversión (`tools/convert-artwork.mjs`):** suavizado bilateral preservando bordes, K-Means++ determinista en CIELAB, fusión de micro-regiones/astillas y *Distance Transform* (Chamfer 3–4) para calcular `labelU`, `labelV` e `inscribedRadiusPx`.
- **Peso objetivo de carga inicial:** < 1.5 MB antes de entrar al cuadro piloto.
- **Cero dependencias de servidor:** 100% ejecutable y desplegable como sitio estático (GitHub Pages, Netlify o Cloudflare Pages).
