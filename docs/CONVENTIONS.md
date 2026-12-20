# Convenciones del Proyecto

## 1. Estrategia de ramas

- `main`: rama principal estable; siempre debe contener un estado coherente y funcional (o documentación consistente en el Hito 0).
- `feat/<nombre-corto>`: nuevas mecánicas, shaders, modos o pantallas (ej. `feat/region-id-map`).
- `fix/<nombre-corto>`: corrección de errores (ej. `fix/zoom-pinch-offset`).
- `docs/<nombre-corto>`: cambios exclusivamente documentales.
- `art/<nombre-obra>`: incorporación o ajuste de activos de paisajes (ej. `art/terraza-egeo`).

---

## 2. Formato de commits

Se utiliza **Conventional Commits** en español, en modo imperativo y sin punto final:

```text
<tipo>(<alcance opcional>): <descripción breve en español>
```

### Tipos permitidos
- `feat`: nueva funcionalidad o mecánica.
- `fix`: corrección de error.
- `docs`: cambios en documentación.
- `art`: nuevos paisajes, mapas de regiones, paletas o audio.
- `refactor`: reorganización de código sin cambiar comportamiento.
- `perf`: optimización de rendimiento o shaders.
- `style`: formato y estilo de código sin cambios lógicos.
- `chore`: configuración, dependencias o tareas de mantenimiento.

### Ejemplos
- `docs: inicializar estructura, documentacion y roadmap de paint_boost`
- `feat(engine): implementar lectura O(1) de region id-map`
- `feat(materials): agregar shader de acuarela azul egeo`
- `art(terraza-egeo): integrar capas 1 a 5 y metadatos json`

---

## 3. Mantenimiento documental

Para mantener el repositorio ordenado a lo largo del desarrollo:
1. Toda decisión importante de diseño o arquitectura se refleja primero o junto al cambio en `docs/`.
2. Al cerrar una tarea del roadmap, marcarla como `[x]` en [ROADMAP.md](ROADMAP.md).
3. Registrar cambios visibles o estructurales bajo `[Unreleased]` en [CHANGELOG.md](../CHANGELOG.md).
4. Los enlaces internos en Markdown deben ser relativos y verificados.

---

## 4. Estándares base de código y activos

- **Formato general:** regido por `.editorconfig` (UTF-8, LF, indentación de 2 espacios, salto de línea final).
- **TypeScript:** modo estricto habilitado; evitar `any` salvo justificación explícita.
- **Shaders GLSL:** nombres descriptivos para *uniforms* y *varyings*; comentar brevemente fórmulas de ruido o iluminación no evidentes.
- **Activos de obras:**
  - `ID-Map` siempre en **PNG sin pérdida** (nunca JPEG/WebP con pérdida para evitar corrupción de IDs).
  - Nombres en `kebab-case` ASCII sin tildes ni espacios (ej. `terraza-sobre-el-egeo`).
  - Validar la correspondencia entre todos los IDs de `artwork.json` y los píxeles del `ID-Map` antes de integrar una obra nueva.
