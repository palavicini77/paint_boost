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

Obras actuales incluidas:
- **Terraza sobre el Egeo** *(Acuarela y gouache · 26 colores · 420 regiones)*.
- **Callejón de Amalfi** *(Óleo impresionista · 28 colores · 440 regiones)*.

## Modos de juego

| Modo | Fase | Enfoque | Descripción |
| --- | --- | --- | --- |
| **Atelier** | Fase 1 | Principal · Zen por capas | Pinta el paisaje en 5 capítulos de profundidad sin reloj ni presión. |
| **Flujo** | Fase 1 | Variante · Zen-Arcade | Todas las capas activas, barra de *Armonía*, audio adaptativo y *Gota de Resonancia* en cámara lenta. |
| **Bruma** | Fase 1 | Variante · Misterio 2D | El lienzo parte cubierto por neblina luminosa que se despeja alrededor de tu pincel. |
| **Horas del Sol** | Fase 1 | Variante · Desbloqueable | Re-ilumina obras completadas: *Mediodía en el Egeo*, *Atardecer Terracota*, *Noche de Faroles* y *Alba Pastel*. |
| **Diorama Blanco** | Fase 2 | Futuro · 3D | Maqueta arquitectónica blanca mediterránea que se revela lanzando los mismos pigmentos. |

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
npm.cmd run typecheck  # Verificación estricta de TypeScript
npm.cmd run build      # Typecheck + build de producción en dist/
npm.cmd run preview    # Vista previa del build
```

## Estado actual

- **Hito actual:** pivote a **Obras Realistas (Opción A)** completado tras el Hito 3.
- **Pipeline de arte real:** `npm.cmd run convert:artwork` transforma ilustraciones/pinturas reales en `art.jpg`, `id-map.png` (sin pérdida), `lines.png` y `artwork.json` con paletas ricas (26–28 colores) y fusión de micro-regiones.
- **Legibilidad y ergonomía editorial:** *Distance Transform* (Chamfer 3–4) para centrar cada número en el círculo inscrito máximo, **tramado diagonal en GPU**, **brújula guía** (`G`) con auto-zoom adaptativo, **miniatura de referencia fija** (no ampliable), **enfoque por bloques 3×2** o **recuadro libre (`Z`)**, **paleta lateral *slim*** con filtro *"Solo en vista/zona"*, barra superior con **iconos SVG**, **cuentagotas (`Alt + clic`)** y micro-aviso al tocar otro número.
- **Modos activos (Fase 1):** **Atelier** (zen clásico), **Flujo** (Armonía, audio adaptativo y *Gota de Resonancia* `Q`), **Bruma** (neblina luminosa con aura) y **Horas del Sol** (4 atmósferas), más persistencia local `v2`, timelapse (~8 s) y postal PNG.
- **Próximo paso:** iniciar `Hito 4 — Colección y Lanzamiento de Fase 1` (más temáticas/estilos, galería editorial visual, pulido móvil y despliegue estático).
