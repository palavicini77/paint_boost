# Registro de cambios

Todos los cambios notables de **Paint Boost** se documentarán en este archivo.

El formato se basa en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto seguirá [Semantic Versioning](https://semver.org/lang/es/) a partir de su primera versión jugable.

## [Unreleased]

### Added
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
