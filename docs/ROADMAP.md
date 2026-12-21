# Roadmap de Paint Boost

Este documento rastrea el progreso real del proyecto por hitos. Cada vez que se complete un entregable, se actualiza su casilla (`[x]`) y se registra el cambio en `CHANGELOG.md`.

---

## Hito 0 — Fundación, Documentación y Repositorio
**Estado:** Completado

- [x] Definir concepto central (*Pintar por números* evolucionado, zen + acento arcade).
- [x] Acordar arquitectura de modos (*Atelier*, *Flujo*, *Bruma*, *Horas del Sol* y *Diorama Blanco*).
- [x] Definir primer mundo (*Arquitectura Mediterránea*) y obra piloto (*"Terraza sobre el Egeo"*).
- [x] Crear documentación fundacional (`README.md`, `GDD`, dirección de arte/audio, arquitectura, roadmap y convenciones).
- [x] Crear configuración base del repositorio (`.gitignore`, `.editorconfig`).
- [x] Inicializar repositorio Git en rama `main`, vincular `origin` y realizar commit inicial.

**Criterio de salida:** documentación coherente, enlazada y versionada en Git.

---

## Hito 1 — Base Técnica y Motor de Pintura 2D (MVP)
**Estado:** Completado

- [x] Inicializar proyecto Vite + TypeScript estricto + estructura base de `src/`.
- [x] Configurar lienzo WebGL2 con gestión de `devicePixelRatio`, resize y bucle de renderizado.
- [x] Implementar cámara 2D con zoom suave, *pan* con inercia y botón de reencuadre.
- [x] Implementar cargador y lector `O(1)` de *Region ID-Map* + `artwork.json`.
- [x] Construir `regionStateTexture` y shader base de expansión líquida dentro de bordes.
- [x] Implementar selección de número/color y pincel fluido (clic + arrastre seguro interpolado).
- [x] Preparar una escena de prueba geométrica mediterránea mínima para validar el MVP.

**Criterio de salida:** se puede cargar una escena de prueba, hacer zoom/pan y pintar zonas por número con animación líquida a 60 FPS sin salirse de los bordes.

---

## Hito 2 — Materiales, Capas y Cuadro Piloto (*"Terraza sobre el Egeo"*)
**Estado:** Completado

- [x] Implementar pipeline de 5 capas con *parallax* suave y desvanecimiento inteligente de números.
- [x] Desarrollar shaders para los materiales mediterráneos (cal, sombra azulada, acuarela Egeo, terracota al óleo, cerámica esmaltada, buganvilla, follaje y pan de oro).
- [x] Producir e integrar el activo final del cuadro piloto **"Terraza sobre el Egeo"** (180–320 regiones).
- [x] Implementar disparadores de animación ambiental (agua, veleros, aves, brisa y faroles).
- [x] Integrar audio táctil procedural base (Web Audio API) con firma sonora por material.
- [x] Completar **Modo *Atelier*** de principio a fin (progresión por las 5 capas).
- [x] Implementar **Timelapse automático** (~8 s) y exportación de postal final en PNG limpio.

**Criterio de salida:** *"Terraza sobre el Egeo"* es jugable de inicio a fin en modo *Atelier* con calidad visual y sonora de galería.

---

## Hito 3 — Modos Variantes y Pulido Zen-Arcade
**Estado:** Completado

- [x] Implementar **Modo *Flujo*** (todas las capas activas, barra de *Armonía*, música adaptativa por capas y *Gota de Resonancia* en cámara lenta).
- [x] Implementar **Modo *Bruma*** (neblina blanca luminosa con aura dinámica alrededor del cursor).
- [x] Implementar **Modo *Horas del Sol*** (desbloqueo y cambio de shaders/atmósfera: *Mediodía*, *Atardecer Terracota*, *Noche de Faroles*, *Alba Pastel*).
- [x] Añadir brújula / pulso guía suave para localizar últimas regiones pendientes.
- [x] Implementar persistencia local de progreso, desbloqueos y preferencias.
- [x] Añadir soporte de `prefers-reduced-motion` y verificación de contraste/accesibilidad.

**Criterio de salida:** los 4 modos de Fase 1 funcionan sobre la obra piloto y guardan el progreso correctamente en el navegador.

---

## Hito 3.5 — Pivote a Obras Realistas y Legibilidad (Opción A)
**Estado:** Completado

- [x] Construir pipeline `tools/convert-artwork.mjs` (suavizado bilateral preservando bordes + K-Means++ en CIELAB + fusión de micro-regiones + Chamfer 3–4 Distance Transform).
- [x] Reemplazar escenas geométricas por obras pictóricas realistas (*"Terraza sobre el Egeo"* en acuarela/gouache con 26 colores y *"Callejón de Amalfi"* en óleo impresionista con 28 colores).
- [x] Adaptar motor WebGL2 para revelar la pincelada y sombreado reales (`uArtTex`) con `STATE_TEX_WIDTH = 2048`.
- [x] Añadir **tramado diagonal editorial en GPU** para identificar regiones pequeñas del color activo y **auto-zoom proporcional** en la brújula guía (`G`).
- [x] Rediseñar paleta inferior deslizable con flechas, rueda horizontal y reordenamiento automático de colores completados.
- [x] Actualizar persistencia a `paint_boost:v2:progress:*` para evitar mezclas con IDs geométricos antiguos.

**Criterio de salida:** dos obras realistas en distintos estilos pictóricos cargan rápido, se ven como cuadros de galería al revelarse y permiten localizar/pintar incluso zonas pequeñas con comodidad.

---

## Hito 4 — Colección Multi-temática y Lanzamiento de Fase 1
**Estado:** Completado

- [x] Definir catálogo por categorías (*Paisajes reales*, *Paisajes ficticios* y *Arquitectura*) e incorporar 3–5 nuevas obras en distintos estilos pictóricos.
- [x] Diseñar pantalla de galería editorial y selector de modos/atmósferas.
- [x] Afinar onboarding instantáneo sin tutoriales invasivos.
- [x] Optimizar experiencia táctil/móvil (gesto pellizco, ergonomía de paleta y presupuestos de textura).
- [x] Realizar pruebas de rendimiento, calidad visual y compatibilidad en navegadores principales.
- [x] Preparar despliegue estático público de la Fase 1.

**Criterio de salida:** colección multi-temática completa (6 obras), galería editorial, onboarding discreto, verificación automatizada y workflow de despliegue público listos para GitHub Pages.

---

## Hito 4.5 — Técnicas de Pintura (4+2), 5 Dificultades y Panel de Logros
**Estado:** Completado

- [x] Reemplazar modos *Atelier / Flujo / Bruma* por 6 técnicas pictóricas en GPU y audio procedural (4 base + 2 desbloqueables por escena).
- [x] Generar 5 niveles de dificultad reales (`d1..d5`, de 16/210 a 66/2.500) para las 6 obras (30 paquetes compartiendo `art.jpg`).
- [x] Ampliar textura de estado GPU a `2048×12` (hasta 8.191 regiones) y adaptar zoom/bloques guía (`3×2`, `4×3`, `5×4`).
- [x] Implementar **Panel de Logros** por temática con estrellas de dificultad y sellos de técnicas.
- [x] Migrar persistencia automática a `v3` (`obra + dificultad + técnica`) y actualizar `verify-catalog.mjs`.

**Criterio de salida:** rejugabilidad real por técnica y dificultad, con medallero ordenado y despliegue automático en GitHub Pages.

---

## Hito 4.8 — Cierre Gold de Fase 1 (Pulido Sensorial, Respaldo y PWA)
**Estado:** Completado

- [x] Doble clic / doble toque para zoom rápido inteligente, auto-avance dentro de la zona activa y micro-celebración al completar bloques (`zoneCompleted`).
- [x] Respaldo y restauración completa del progreso en `.json` desde Ajustes.
- [x] Banda sonora zen generativa opcional en Web Audio API (independiente de los efectos de pincel).
- [x] Favicon SVG propio, metadatos Open Graph y manifiesto PWA instalable.
- [x] Superficies físicas del lienzo sin pintar, micro-partículas y estelas diferenciadas por cada una de las 6 técnicas.
- [x] Micro-animaciones táctiles (`swatchPop`, `colorCompleteGlow`, `sheetEnter`, `fadeLift`) respetando `prefers-reduced-motion`.
- [x] Breve descripción editorial de cada obra en la miniatura guía, la portada y la Ficha de Obra.

**Criterio de salida:** Fase 1 cerrada con acabado de galería, instalable como web app y lista para iniciar el desarrollo 3D.

---

## Hito 5 — Fase 2: Modo *"Maquetas 3D"* (Construcción estilo *Pocket World 3D*)
**Estado:** Completado

- [x] Evaluar e integrar módulo Three.js con carga diferida (`src/diorama/`).
- [x] Rediseñar la Fase 2 hacia **construcción de maquetas pieza por pieza** en 5 etapas narrativas (*"Terraza sobre el Egeo"*, 49 piezas compuestas con texturas procedurales).
- [x] Implementar **bandeja inferior con miniaturas 3D reales**, *drag & drop* desde la bandeja o clic-encaje con imán magnético, caída elástica, polvo dorado y audio táctil por material.
- [x] Incorporar modos **Relajado** (siluetas guía + orientación automática) y **Artesano** (rotación manual de 90° con `E`/`Q` y sin siluetas fijas hasta acercar o usar Brújula `G`).
- [x] Integrar cámara orbital suave, *Horas del Sol* 3D, **Timelapse constructivo en cascada (~9 s)**, postal PNG, persistencia `v2` y medalla en **Logros**.

**Criterio de salida:** maqueta 3D constructiva jugable de principio a fin, con identidad táctil propia y complementaria al modo 2D.

---

## Hito 6 — Fase 3: Expansión de la Biblioteca 2D
**Estado:** Futuro

- [ ] Equilibrar la categoría **Arquitectura** incorporando nuevas obras icónicas (puentes, bibliotecas históricas, faros costeros, estaciones clásicas).
- [ ] Ampliar subtemáticas de **Paisajes reales** (montañas, desiertos, costas nórdicas) y **Paisajes ficticios** (arquitectura surrealista, mundos nocturnos).
- [ ] Añadir filtros/etiquetas por estilo pictórico y dificultad favorita dentro de la colección.
- [ ] Evaluar descarga bajo demanda o paquetes temáticos para mantener tiempos de carga livianos al crecer el catálogo.

**Criterio de salida:** biblioteca 2D equilibrada y ampliada con nuevas series temáticas sin degradar el rendimiento de carga.
