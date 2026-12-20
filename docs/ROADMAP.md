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

## Hito 5 — Fase 2: Modo *"Diorama Blanco"* (3D)
**Estado:** Futuro

- [ ] Evaluar e integrar módulo Three.js con carga diferida (`src/diorama/`).
- [ ] Construir primera maqueta arquitectónica blanca mediterránea en 3D.
- [ ] Adaptar los materiales de *Paint Boost* a proyección de pintura en tiempo real sobre geometría 3D.
- [ ] Implementar cámara orbital suave, sombras dinámicas e iluminación atmosférica.
- [ ] Conectar desbloqueos entre obras 2D completadas y sus equivalentes en 3D.

**Criterio de salida:** prototipo jugable del modo *Diorama Blanco* manteniendo la identidad sensorial de la Fase 1.
