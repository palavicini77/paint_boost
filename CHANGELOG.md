# Registro de cambios

Todos los cambios notables de **Paint Boost** se documentarán en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto seguirá [Semantic Versioning](https://semver.org/lang/es/) a partir de su primera versión jugable.

## [2.2.0] — Salto gráfico de "Maquetas 3D" (Opción A + C)

### Added
- **Iluminación de estudio real (IBL):** mapa de entorno procedural (`PMREMGenerator` + `RoomEnvironment`) modulado por *Horas del Sol* para reflejos reales en cúpulas cobalto, agua, cerámica y latón.
- **Texturas PBR 512×512 (`map` + `bumpMap`):** cal encalada, mampostería caliza, baldosas de terracota, **tejas árabes acanaladas**, tablones de cedro, lona a rayas azul/crema, cerámica esmaltada y hierro forjado.
- **Shader de mar Egeo vivo:** degradado de profundidad turquesa → azul Egeo, ondas/cáusticas animadas y **espuma blanca abrazando la costa y escollos**.
- **Fantasmas holograma con aristas luminosas (`EdgesGeometry`):** relleno sutil translúcido + contorno azul/verde/ámbar que deja ver con claridad la arquitectura bajo la silueta.
- **Halos aditivos en faroles** para *Atardecer*, *Alba* y *Noche*, **miniaturas 3D a 256×256 con IBL** y cargador opcional diferido `src/diorama/glbLoader.ts` listo para futuras piezas `.glb`.

### Changed
- **Reconstrucción escultórica de *"Terraza sobre el Egeo"*** (mismos 49 `pieceId` compatibles con progreso `v2`): pedestal de nogal biselado con placa dorada, acantilados orgánicos esculpidos, arquitectura con esquinas redondeadas (`RoundedBoxGeometry`), cúpulas y macetas/ánforas torneadas (`LatheGeometry`), tambor con 6 ventanitas, balcones con barrotes, toldos a rayas, escalera con gato dormido, rincón de café, escalera curva en el molino, aspas con entramado, puertas/ventanas detalladas con jardineras, árboles ramificados con copas frondosas y veleros con casco curvo y velas infladas.

## [2.1.0] — Fase 2 (Giro Constructivo): "Maquetas 3D" estilo Pocket World

### Changed
- **Giro de pintar diorama a construir la maqueta pieza por pieza:** reemplazado el pintado por números 3D por un kit artesanal de **5 etapas y 49 piezas compuestas** (*"Terraza sobre el Egeo"*) con texturas procedurales generadas en `<canvas>` (cal, piedra, terracota, madera de cedro, agua y cerámica).
- **Sección renombrada a `Maquetas 3D`** en *El Salón del Atelier*, portada, Ficha de Obra y *Logros*.
- **Persistencia `paint_boost:v2:diorama:*`** registrando el orden de piezas ensambladas (`placements`) y el modo preferido (*Relajado* / *Artesano*).

### Added
- **Bandeja inferior con miniaturas 3D reales** (`src/diorama/thumbnailRenderer.ts`), agrupación por tipo (`×2`, `×3`, `×4`) e interacción híbrida (*arrastrar directo a la escena 3D* o *clic en tarjeta → clic en encaje*).
- **Modos `Relajado` y `Artesano`:** siluetas fantasma guía y giro automático en *Relajado*; sin fantasmas fijos y rotación manual de 90° (`E`/`Q` o botón `90°`) con feedback verde/ámbar en *Artesano*.
- **Sensación táctil (*juice*):** animación de caída elástica (*spring-drop*), partículas de polvo dorado al encajar, audio táctil de ensamblaje por material en `SoundEngine` (`playAssemblyPick`, `playAssemblyRotate`, `playAssemblySnap`, `playStageComplete`), despertar progresivo por etapa y **Timelapse constructivo en cascada (~9 s)**.

### Removed
- Eliminado `src/diorama/dioramaNumbersOverlay.ts` (ya no se usan números flotantes en 3D).

## [2.0.0] — Fase 2: Modo "Diorama Blanco" (3D)

### Added
- **Módulo Three.js con carga diferida (`src/diorama/`):** `three` se empaqueta en un *chunk* independiente que solo se descarga al abrir una maqueta 3D, preservando el peso inicial del modo 2D.
- **Primera maqueta protagonista — *"Terraza sobre el Egeo"* (3D):** isla cicládica procedural en yeso blanco mate con aristas editoriales y **112 piezas pintables** (gran arco, pérgola, capilla de cúpulas cobalto, casas escalonadas, molino con aspas giratorias, muelle, 2 veleros, olivo, cipreses, cascadas de buganvilla y faroles con luces reales).
- **Materiales PBR con expansión líquida 3D:** 10 materiales físicos numerados (*Cal blanca, Piedra caliza, Mar Egeo, Cobalto, Terracota, Cerámica turquesa, Buganvilla, Olivo, Cedro y Pan de oro/faroles*) extendiendo `MeshStandardMaterial` vía `onBeforeCompile` desde el punto exacto del clic (`hitOrigin`), con borde húmedo, ondas en el mar y emisión cálida nocturna.
- **Interacción y UX 3D:** cámara orbital amortiguada (ratón y táctil), alternador *Órbita / Pincel continuo*, etiquetas numéricas con oclusión real por raycast, brújula orbital (`G`), cuentagotas (`Alt + clic`), atajos (`1–0`, `R`, `N`, `V`, `M`), timelapse orbital (~8 s) y exportación de postal PNG.
- **Integración con *El Salón del Atelier*, persistencia y Logros:** nueva pestaña **Diorama 3D** (disponible desde el inicio), banda destacada en *Inicio*, acceso directo desde la Ficha de Obra 2D, guardado automático `paint_boost:v1:diorama:*`, respaldo `.json` compatible hacia atrás y medalla en Logros.

## [1.0.1] — Separación Tema del Atelier / Luz del cuadro y reflejo solo al completar

### Changed
- **Separado Tema del Atelier (`light` / `dark`) de Luz del cuadro (`noon` / `sunset` / `night` / `dawn`):**
  - El botón Sol/Luna del menú y el toggle **Tema oscuro del Atelier** en Ajustes cambian únicamente la interfaz y el fondo del escritorio (`data-theme`).
  - **Luz del cuadro** vive exclusivamente en el lienzo/postal y ya no altera el color de los botones ni menús del sitio.
- **Reflejo de luz interactivo exclusivo de obra completada (`uInteractiveLight`):** desactivado el reflejo especular, la refracción dinámica, el brillo variable del oro y el parallax del ratón mientras se pinta para evitar distracciones; se encienden suavemente solo al llegar al 100%.

## [1.0.0] — Cierre Gold de Fase 1

### Added
- **Pulido de flujo para niveles altos:** doble clic / doble toque para zoom rápido inteligente, auto-avance al siguiente color pendiente **dentro de la zona/vista actual**, detección `O(1)` de bloques completados (`zoneCompleted`) con destello dorado y acorde suave.
- **Respaldo portátil (`.json`):** botones **Exportar respaldo** e **Importar respaldo** en Ajustes (tanto en el menú inicial como en el lienzo) para copiar o restaurar preferencias, estrellas y lienzos.
- **Música ambiente zen generativa opcional** (`SoundEngine.setAmbientMusicEnabled`) independiente de los efectos de pincel.
- **Acabado web/PWA:** favicon SVG (`public/favicon.svg`), manifiesto Web App (`public/manifest.webmanifest`) y metadatos Open Graph / Twitter Card en `index.html`.
- **Descripciones cercanas por obra** mostradas en la portada protagonista, la Ficha de Obra y el pie editorial de la miniatura guía fija.
- **Identidad visual y sensorial por técnica:** superficies físicas distintas del lienzo sin pintar (algodón, lino tejido, mesa de luz, fibras *washi*, pizarra negra y cartulina bristol), micro-partículas (`AmbientOverlay.spawnPaintBurst`), estelas de pincel diferenciadas y micro-animaciones táctiles (`swatchPop`, `colorCompleteGlow`, `sheetEnter`, `fadeLift`).
- **Fase 3 documentada** en `docs/ROADMAP.md` (*Expansión de la Biblioteca 2D*).

## [0.5.1] — Pantalla Inicial Editorial ("El Salón del Atelier") y Ficha de Obra

### Added
- **Pantalla inicial de pantalla completa** (`src/ui/homeScreen.ts`) con navegación superior limpia (**Inicio · Colección · Logros**), acceso en vivo a **Horas del Sol**, **Audio**, **Ajustes** y contador global `★ X/30`.
- **Portada protagonista** que detecta automáticamente tu obra en curso para retomarla en 1 clic (`Continuar pintando`), más tarjetas por temática y acceso rápido al catálogo.
- **Ficha de Obra en 2 pasos**: al elegir una pintura se abre un panel elegante donde seleccionas primero la **Dificultad (Nv. 1–5)** y luego el **Tipo de pintura (4 base + 2 desbloqueables)**, mostrando el avance exacto de esa combinación.
- Helpers de inspección de progreso en `StorageService` (`findAllProgress`, `findLatestInProgress`, `findBestProgressForArtwork`).

### Changed
- **Carga diferida de WebGL2** (`src/main.ts`): el sitio abre instantáneamente en el menú sin bloquearse descargando imágenes pesadas ni consumiendo GPU mientras exploras la colección.
- Reemplazado el antiguo modal `src/ui/gallery.ts` por la pantalla inicial dedicada; el botón superior izquierdo del lienzo pasa a ser **Menú**.

## [0.5.0] — Técnicas de Pintura (4+2), 5 Niveles de Dificultad y Panel de Logros

### Added
- **6 técnicas de pintura reales en GPU + audio procedural** (`src/materials/techniques.ts`, `src/materials/shaders.ts`, `src/audio/soundEngine.ts`):
  - Base: **Acuarela sobre algodón**, **Óleo con espátula (*Impasto*)**, **Vitral / Mosaico** y **Tinta y Oro (*Kintsugi*)**.
  - Desbloqueables por escena (al completar las 4 base): **Pastel sobre Negro** y **Puntillismo**.
- **5 niveles de dificultad pre-generados** para las 6 obras (**30 paquetes `d1..d5`** compartiendo `art.jpg` y `thumb.jpg`):
  - Nv. 1 *Sereno* (16 tonos / 210 div.), Nv. 2 *Clásico* (26 / 430), Nv. 3 *Detallado* (38 / 880), Nv. 4 *Maestro* (52 / 1.550) y Nv. 5 *Experto* (66 / 2.500).
- **Panel de Logros interactivo** integrado en la Galería (`src/ui/gallery.ts`) con resumen global, agrupación por temática, 5 estrellas de dificultad y 6 sellos de técnica clicables por obra.
- **Ergonomía para niveles altos:** cuadrícula de bloques adaptativa (`3×2`, `4×3`, `5×4`), zoom máximo adaptativo (hasta `18×` en Nv. 5), líneas guía más finas en Nv. 4–5 y botón/atajo `N` (*Siguiente color pendiente en vista*).

### Changed
- **Textura de estado GPU 2D (`2048×12`)** ampliando la capacidad del motor de 2.047 a **8.191 regiones**.
- **Persistencia automática `v3`** (`paint_boost:v3:progress:<obra>:d<nivel>:<técnica>`) con migración automática de obras `v1` ya completadas a `Nv. 2 · Acuarela`.
- Reemplazados los antiguos modos *Atelier / Flujo / Bruma* por **Técnicas de Pintura** independientes (**Opción A**); eliminado `src/modes/flujoMode.ts` y pase de overlay obsoleto.

## [0.4.0] — Hito 4: Colección Multi-temática y Lanzamiento de Fase 1

### Added
- **Catálogo multi-temático de 6 obras** en 3 categorías (`Paisajes reales`, `Paisajes ficticios` y `Arquitectura`) con 4 nuevas pinturas en distintos estilos:
  - **Bosque de Otoño en Kioto** (*Acuarela japonesa*, 26 tonos, 420 regiones).
  - **Observatorio en las Nubes** (*Gouache pictórico*, 28 tonos, 430 regiones).
  - **Jardín de Cristal** (*Acrílico luminoso*, 28 tonos, 440 regiones).
  - **Puente al Atardecer** (*Óleo con espátula*, 26 tonos, 420 regiones).
- **Miniaturas ligeras (`thumb.jpg`)** generadas por `tools/convert-artwork.mjs` (con soporte `--thumb-only` para preservar el progreso de obras existentes), todas entre 36 y 58 KB.
- **Galería del Atelier** (`src/ui/gallery.ts`): modal editorial responsivo con filtros por categoría, selector integrado de modo (`Atelier`, `Flujo`, `Bruma`), selector compacto de *Horas del Sol* y estado/porcentaje guardado en vivo por `(obra, modo)`.
- **Onboarding instantáneo no invasivo** (`src/ui/onboarding.ts`): cinta discreta de 1 línea adaptable a táctil/escritorio que se auto-oculta y persiste (`onboardingDismissed`) tras pintar 3 regiones.
- **Verificador automatizado del catálogo** (`tools/verify-catalog.mjs`, `npm run verify`) validando archivos, esquema, rangos de color/región, radios inscritos `>= 5.0 px` y presupuestos de peso.
- **Despliegue estático automatizado** con GitHub Pages (`.github/workflows/deploy.yml`).

### Changed
- **Ergonomía táctil y móvil:** retardo inteligente de 60 ms solo para inicio de toque (`pointerType === 'touch'`) para evitar pinceladas accidentales al iniciar pellizco de 2 dedos, `safe-area-inset-bottom` en la barra móvil, menú `<select>` agrupado por `<optgroup>` y bloqueo de atajos cuando la galería está abierta.
- **Robustez WebGL2:** verificación explícita de `gl.MAX_TEXTURE_SIZE >= 2048` al iniciar `WebGL2PaintRenderer`.
- **Limpieza:** eliminado módulo obsoleto sin uso `src/engine/parallax.ts`.

## [Unreleased]

### Added
- **Pulido de UX editorial, paleta lateral *slim* y trabajo por zonas:**
  - **Miniatura de referencia fija (no ampliable)** en la esquina inferior izquierda con rectángulo dorado sincronizado al encuadre, opción de ocultar y ocultamiento automático en modo *Bruma*.
  - **Enfoque por zonas / bloques:** cuadrícula sugerida **3×2** con `%` por bloque y botón *Siguiente zona* sobre la miniatura, además de herramienta **Enmarcar área (`Z`)** para arrastrar un rectángulo libre y hacer zoom exacto sobre cualquier sector (con velo suave fuera del área enfocada).
  - **Paleta lateral vertical *slim* (Opción A)** (`src/ui/hud.ts`, `src/ui/styles.css`): pastillas compactas de `36×36 px` a la derecha con micro-barra de progreso, tooltip editorial lateral, colores completados al final y **filtro "Solo en vista/zona"**.
  - **Iconos SVG minimalistas** (`src/ui/icons.ts`) en la barra superior para reducir ruido visual.
  - **Cuentagotas rápido (`Alt + clic`)** para seleccionar al instante el color de cualquier celda.
  - **Micro-aviso fugaz junto al cursor** al tocar una celda sin pintar de otro número.

### Changed
- **Pivote a Obras Realistas (Opción A) y mejora de legibilidad:**
  - Reemplazadas las escenas geométricas procedurales por pinturas realistas reveladas en GPU (`uArtTex`), con paletas ricas de **26–28 colores** desacopladas de las familias de material/audio.
  - Nuevo pipeline CLI `tools/convert-artwork.mjs` (`npm.cmd run convert:artwork`) con suavizado bilateral preservando bordes, K-Means++ determinista en espacio CIELAB, fusión automática de micro-regiones y **Distance Transform (Chamfer 3–4)** para calcular el verdadero *Polo de Inaccesibilidad* (`inscribedRadiusPx`) de cada celda.
  - Incorporadas dos obras mediterráneas realistas en estilos distintos: **"Terraza sobre el Egeo"** (*Acuarela y gouache*, 26 colores, 420 regiones) y **"Callejón de Amalfi"** (*Óleo impresionista*, 28 colores, 440 regiones).
  - Solución integral para zonas pequeñas: **tramado diagonal editorial en GPU** para todas las celdas pendientes del número activo, escalado de números según `inscribedRadiusPx`, punto guía para micro-celdas lejanas y **auto-zoom adaptativo** en la brújula (`G`).
  - Paleta inferior rediseñada para 24–36 tonos (scroll horizontal con flechas/rueda, centrado suave y desplazamiento automático de colores completados al final).
  - Textura de estado GPU ampliada a `2048×3` y clave de progreso actualizada a `paint_boost:v2:progress:*`.

### Added
- **Hito 3 — Modos Variantes y Pulido Zen-Arcade:**
  - **Modo *Flujo*** (`src/modes/flujoMode.ts`): las 5 capas activas simultáneamente con *hit-test* inteligente que atraviesa capas translúcidas, medidor de *Armonía*, música adaptativa por capas en `SoundEngine` (pad suave, arpegios y armónicos de marimba), **Gota de Resonancia** (`Q`) con onda expansiva en GPU y cámara lenta, más métricas suaves de Fluidez y Precisión.
  - **Modo *Bruma***: shader de neblina marina perlada (`OVERLAY_EFFECTS_FRAGMENT_SHADER`) que se aparta alrededor del cursor y revela contornos y números sin pintar mientras las zonas ya pintadas permanecen nítidas.
  - **Modo *Horas del Sol*** (`src/materials/atmospheres.ts`): 4 atmósferas con gradación cromática en WebGL2 y temas CSS adaptativos (*Mediodía*, *Atardecer Terracota*, *Noche de Faroles* con pan de oro emisivo y estrellas/luciérnagas, y *Alba Pastel*), desbloqueables al completar cualquier obra (con opción de vista previa) y reflejadas en la postal PNG exportada.
  - **Brújula guía** (`src/engine/compass.ts`, atajo `G`): enfoca suavemente una región pendiente prioritaria con pulso concéntrico y flechas direccionales cuando quedan ≤ 3 regiones fuera de encuadre.
  - **Persistencia local** (`src/core/storage.ts`): almacenamiento versionado (`paint_boost:v1:*`) de progreso por `(obra, modo)` conservando trazos para el timelapse, desbloqueos, récords suaves de *Flujo* y preferencias.
  - **Accesibilidad y contraste:** popover de ajustes con toggles de *Movimiento reducido* (combinado con `prefers-reduced-motion`) y *Alto contraste en números*, además de oclusión multicapa en `NumbersOverlay` para que no se superpongan etiquetas.
- **Hito 2 — Materiales, Capas y Cuadro Piloto (*"Terraza sobre el Egeo"*):**
  - Pipeline WebGL2 multipase de **5 capas independientes con *parallax* sincronizado** entre renderizado, *hit-test* `O(1)`, capa ambiental y etiquetas numéricas (`src/engine/parallax.ts`, `src/engine/renderer.ts`, `src/engine/idMap.ts`).
  - Textura de estado `uRegionState` ampliada a 3 filas (`512×3`, `RGBA32F`) con soporte para `opacity` translúcida, onda luminosa de material completado (`flashWave`) y bandera de despertar ambiental (`ambientAwake`).
  - Shaders GLSL ES 3.00 mejorados para los 8 materiales mediterráneos (cal mineral, sombra azulada, acuarela Egeo con ondulación viva, terracota *impasto*, cerámica esmaltada especular, buganvilla, follaje de olivo y pan de oro emisivo) y capas futuras en trazo fino de lápiz.
  - Generador optimizado por *bounding box* (`src/artworks/generator.ts`) con validación de IDs únicos y generación de texturas por capa.
  - Obra piloto **"Terraza sobre el Egeo"** (`1600×1000`, 249 regiones equilibradas en las 5 capas) y catálogo (`src/artworks/catalog.ts`) que mantiene *"Patio del Sol"* como estudio rápido.
  - Capa ambiental viva (`src/engine/ambientOverlay.ts`): destellos solares en el mar, aves en el horizonte, pétalos de buganvilla, respiración sutil del gato dormido, halos de faroles y motas doradas en rayos solares.
  - Audio táctil procedural con Web Audio API (`src/audio/soundEngine.ts`): firma sonora diferenciada por material, acordes de capítulo/obra y brisa marina ambiental al despertar el mar (atajo `M` para silenciar).
  - Modo **Atelier** completo (`src/modes/atelierMode.ts`) con indicador de capítulos I–V, avance automático entre materiales y capítulos, y toasts poéticos.
  - **Timelapse automático** (~8 s) al completar la obra (`src/engine/timelapse.ts`) con barra de progreso y botón *Omitir*, más exportación de **postal PNG** a resolución nativa mediante framebuffer offscreen.
- **Hito 1 — Base Técnica y Motor de Pintura 2D (MVP):**
  - Proyecto Vite + TypeScript estricto (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`).
  - Arquitectura modular en `src/` (`core/`, `materials/`, `artworks/`, `engine/`, `ui/`).
  - Generador de *Region ID-Map* (`Uint16Array` sin artefactos de anti-aliasing) y textura de contornos (`linesCanvas`) con punto interior garantizado para cada etiqueta numérica.
  - Renderizador WebGL2 (`GLSL ES 3.00`) con `uRegionState` (`RGBA32F`), grano procedural de papel artesanal, expansión líquida orgánica dentro de los bordes y acabados base para los 8 materiales mediterráneos.
  - Cámara 2D con amortiguación suave, zoom hacia el cursor, *pan* (botón derecho/central, `Espacio` o modo Mover) y pellizco táctil.
  - Controlador de pintura fluida con hit-testing `O(1)`, clic y arrastre interpolado seguro sin salirse de la línea.
  - Overlay nítido de números (`NumbersOverlay`) con halo en material activo, desvanecimiento al pintar y estela de pincel.
  - Escena piloto geométrica mediterránea *"Patio del Sol"* (57 regiones) y HUD editorial flotante con anillos de progreso, atajos (`1`–`8`, `R`, `+`/`-`, `H`) y soporte `prefers-reduced-motion`.
- Estructura inicial de configuración del repositorio (`.gitignore` y `.editorconfig`).
- Documentación fundacional del proyecto:
  - `README.md` con visión, modos de juego, stack planeado e índice documental.
  - `docs/GAME_DESIGN.md` con el GDD completo, mecánicas del núcleo, modos (*Atelier*, *Flujo*, *Bruma*, *Horas del Sol*, *Diorama Blanco*) y ficha del cuadro piloto *"Terraza sobre el Egeo"*.
  - `docs/ART_AND_AUDIO_DIRECTION.md` con la dirección visual de *Arquitectura Mediterránea*, materiales, animación ambiental y diseño de audio procedural.
  - `docs/ARCHITECTURE.md` con la arquitectura WebGL2/TypeScript, diseño de *Region ID-Map* + JSON, persistencia local y presupuestos de rendimiento.
  - `docs/ROADMAP.md` con la hoja de ruta de los hitos 0 a 5.
  - `docs/CONVENTIONS.md` con estrategia de ramas, Conventional Commits en español y reglas de mantenimiento.
