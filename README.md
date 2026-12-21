# Paint Boost

> **Paint Boost** *(nombre en clave)* es un juego de navegador 2D de *pintar por números* evolucionado: conserva la claridad inmediata de pintar zonas numeradas, pero transforma cada pincelada en una experiencia táctil, viva y estéticamente cuidada.

## Visión y pilares

El objetivo es combinar la accesibilidad de un clásico zen con el acabado sensorial de una pieza indie moderna:

1. **Claridad en 3 segundos:** seleccionas un número, haces clic o arrastras el pincel y el pigmento nunca se sale de la línea.
2. **Materiales físicos reales:** no rellenas colores planos; pintas *cal blanca rugosa*, *acuarela azul Egeo*, *terracota al óleo*, *cerámica esmaltada*, *pan de oro* y *buganvilla orgánica*.
3. **Lienzos que cobran vida:** las obras se construyen en **5 capas con profundidad (*parallax*)** y despiertan gradualmente (agua en movimiento, brisa vegetal, reflejos y faroles).
4. **Cero fricción, alto deleite:** zoom cinematográfico suave, ayudas visuales discretas para regiones pequeñas y un **timelapse automático** de 8 segundos al completar cada obra.

## Colección realista y temáticas futuras

Las obras se generan a partir de **pinturas realistas en alta resolución** convertidas mediante el pipeline `tools/convert-artwork.mjs` (segmentación orgánica en CIELAB, paleta rica de **24–36 colores** y cálculo del *Polo de Inaccesibilidad* para posicionar cada número).

Temáticas previstas para la expansión:
- **Paisajes reales:** Mediterráneo, bosques, montañas, costas y valles.
- **Paisajes ficticios:** mundos abstractos, oníricos y futuristas.
- **Arquitectura:** edificios históricos, puentes, interiores y máquinas.

Obras incluidas en la colección de lanzamiento (**Fase 1 — 6 obras**):
- **Paisajes reales**
  - **Terraza sobre el Egeo** *(Acuarela y gouache · 26 tonos · 420 regiones)*.
  - **Callejón de Amalfi** *(Óleo impresionista · 28 tonos · 440 regiones)*.
  - **Bosque de Otoño en Kioto** *(Acuarela japonesa · 26 tonos · 420 regiones)*.
- **Paisajes ficticios**
  - **Observatorio en las Nubes** *(Gouache pictórico · 28 tonos · 430 regiones)*.
  - **Jardín de Cristal** *(Acrílico luminoso · 28 tonos · 440 regiones)*.
- **Arquitectura**
  - **Puente al Atardecer** *(Óleo con espátula · 26 tonos · 420 regiones)*.

## Técnicas de pintura y 5 niveles de dificultad

En lugar de modos separados por reglas abstractas, cada una de las 6 obras puede pintarse con **6 técnicas pictóricas reales en GPU + audio procedural** (progreso independiente por `(obra, dificultad, técnica)`):

| Técnica | Tipo | Acabado visual y sonoro |
| --- | --- | --- |
| **Acuarela sobre algodón** | Base | Pigmento translúcido, expansión húmeda y bordes concentrados sobre papel rugoso. |
| **Óleo con espátula (*Impasto*)** | Base | Relieve 3D simulado por *bump-mapping*, surcos de pincel y brillo aceitoso reactivo al cursor. |
| **Vitral / Mosaico** | Base | Teselas de vidrio translúcido con bisel brillante, refracción sutil y juntas metálicas de plomo. |
| **Tinta y Oro (*Kintsugi*)** | Base | Papel *washi* cálido y uniones selladas con pan de oro brillante. |
| **Pastel sobre Negro** | Desbloqueable *(4/4 base)* | Lienzo negro carbón con tiza aterciopelada de colores vibrantes. |
| **Puntillismo** | Desbloqueable *(4/4 base)* | Trama neo-impresionista de micro-puntos de pigmento puro. |

Además, cada escena cuenta con **5 niveles de dificultad** pre-generados que comparten la misma imagen base (`art.jpg`) con segmentaciones crecientes:

| Nivel | Nombre | Tonos | Divisiones | Bloques guía |
| :---: | :--- | :---: | :---: | :---: |
| **1** | **Sereno** | 16 | 210 | 3×2 |
| **2** | **Clásico** | 26 | 430 | 3×2 |
| **3** | **Detallado** | 38 | 880 | 4×3 |
| **4** | **Maestro** | 52 | 1.550 | 4×3 |
| **5** | **Experto** | 66 | 2.500 | 5×4 |

- **Pantalla inicial editorial (*El Salón del Atelier*):** menú a pantalla completa con barra superior minimalista (**Inicio · Colección · Logros**), portada protagonista para retomar en 1 clic tu obra en curso, carga diferida de WebGL2 (apertura instantánea) y **Ficha de Obra** en 2 pasos (Dificultad + Técnica) para mantener el catálogo limpio y aireado.
- **Panel de Logros:** accesible desde la barra superior del menú y del lienzo (`★ X/30`). Agrupa por temática las **5 estrellas de dificultad** y los **6 sellos de técnica** de cada obra.
- **Guardado automático:** todo el avance se guarda automáticamente en `localStorage` (`paint_boost:v3:progress:*`), con migración automática de obras completadas previamente.
- **Tema del Atelier vs. Luz del cuadro:** el tema de la interfaz (**Claro / Oscuro**) es independiente de la **Luz del cuadro** (*Natural*, *Atardecer*, *Noche*, *Alba*), que ilumina únicamente la pintura y la postal PNG. El reflejo interactivo de luz y parallax del cursor se mantienen quietos mientras pintas y se activan solo al completar la obra.

## Stack tecnológico planeado

- **Lenguaje y empaquetado:** TypeScript (modo estricto) + Vite.
- **Renderizado 2D (Fase 1):** WebGL2 con shaders GLSL personalizados para expansión líquida, materiales, *parallax* y luz dinámica.
- **Audio:** Web Audio API con síntesis procedural y capas adaptativas.
- **Renderizado 3D (Fase 2):** Three.js con carga diferida (*lazy loading*) para el modo *Diorama Blanco*.

## Documentación

- [Diseño de juego (`docs/GAME_DESIGN.md`)](docs/GAME_DESIGN.md) — bucle principal, mecánicas del núcleo, modos y ficha de *"Terraza sobre el Egeo"*.
- [Dirección de arte y audio (`docs/ART_AND_AUDIO_DIRECTION.md`)](docs/ART_AND_AUDIO_DIRECTION.md) — estética mediterránea, paleta de materiales, movimiento y audio reactivo.
- [Arquitectura técnica (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md) — estructura modular, *Region ID-Map* orientado a datos, persistencia y rendimiento.
- [Roadmap (`docs/ROADMAP.md`)](docs/ROADMAP.md) — hitos, entregables y criterios de salida de la Fase 1 y Fase 2.
- [Convenciones (`docs/CONVENTIONS.md`)](docs/CONVENTIONS.md) — ramas, commits, mantenimiento documental y estándares de código.
- [Registro de cambios (`CHANGELOG.md`)](CHANGELOG.md) — historial de avances del proyecto.

## Desarrollo local

Requisitos: Node.js 20+ (en Windows PowerShell usa `npm.cmd` si la política de ejecución bloquea `npm.ps1`).

```bash
npm.cmd install
npm.cmd run dev        # Servidor de desarrollo con HMR
npm.cmd run verify     # Verifica esquema, radios mínimos y pesos del catálogo
npm.cmd run typecheck  # Verificación estricta de TypeScript
npm.cmd run build      # Typecheck + build de producción en dist/
npm.cmd run preview    # Vista previa del build
```

## Despliegue público (GitHub Pages)

El repositorio incluye el workflow [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) que ejecuta `npm run verify` y `npm run build` en cada *push* a `main` y publica `dist/` con rutas relativas (`base: './'`).

Para activar el sitio público en `https://palavicini77.github.io/paint_boost/`:
1. Ve a **Settings → Pages** en GitHub.
2. En **Build and deployment → Source**, elige **GitHub Actions**.
3. Ejecuta el workflow o realiza un *push* a `main`.

## Estado actual

- **Hito actual:** **Fase 2 (*Maquetas 3D* constructivas) completada** junto con la **Fase 1 (Gold Master)** en producción (`https://palavicini77.github.io/paint_boost/`).
- **Motor y datos:** textura de estado GPU 2D (`2048×12`, hasta 8.191 regiones), **30 paquetes de dificultad** (`6 obras × 5 niveles`), 6 shaders de técnicas, zoom máximo adaptativo (`18×` en Nv. 5) + **módulo 3D Three.js diferido** (`src/diorama/`) estilo *Pocket World 3D* con la maqueta *"Terraza sobre el Egeo"* (5 etapas, 49 piezas compuestas con miniaturas 3D, modos *Relajado* / *Artesano* con rotación 90°, *Horas del Sol* 3D, timelapse constructivo y postal PNG).
- **Persistencia, audio y PWA:** guardado automático en `localStorage` (`v3` para 2D y `v2:diorama` para 3D) + **exportación/importación `.json`**, audio procedural de pincel/ensamblaje, música zen opcional, favicon SVG, Open Graph y manifiesto PWA.
- **Próximas fases:** **Fase 3** (expansión de la biblioteca 2D y equilibrio de *Arquitectura*) y nuevas maquetas 3D.
- **Verificación y publicación:** script `npm.cmd run verify` (`tools/verify-catalog.mjs`), smoke test sobre `vite preview` y despliegue automatizado en GitHub Pages.
- **Próximo paso:** `Hito 6 — Fase 3: Expansión de la Biblioteca 2D` y nuevas maquetas arquitectónicas 3D.
