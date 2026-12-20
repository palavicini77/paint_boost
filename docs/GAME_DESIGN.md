# Documento de Diseño de Juego (GDD)

## 1. Filosofía y bucle principal

> **"Fácil de entender en 3 segundos, imposible de soltar."**

*Paint Boost* parte de la claridad universal de **pintar por números** y reemplaza el relleno plano por una experiencia táctil, artística y reactiva. Cada gesto debe resultar placentero incluso sin presión de tiempo ni penalizaciones punitivas.

### Bucle principal (*core loop*)
1. **Observar:** el jugador contempla el lienzo enmarcado sobre papel artesanal, con regiones delimitadas y números sutiles.
2. **Seleccionar:** elige un material/número de la paleta editorial inferior. Las regiones compatibles pulsan con una luz muy tenue.
3. **Pintar:** hace clic para soltar una gota o **arrastra el pincel** con fluidez por el lienzo; el pigmento fluye de forma orgánica solo dentro de los bordes correctos.
4. **Despertar:** al completar grupos semánticos o un material completo, una onda recorre la obra y el paisaje cobra vida (movimiento, reflejos, luz).
5. **Admirar:** al completar el 100%, se reproduce automáticamente un **timelapse de 8 segundos** mostrando el nacimiento del cuadro, listo para guardar como postal o re-iluminar en otro modo.

---

## 2. Mecánicas del núcleo (siempre activas)

Estas mecánicas forman el ADN de *Paint Boost* y están presentes en todos los modos de la Fase 1:

### 2.1 Pintura líquida orgánica
- Al pintar una región no ocurre un cambio instantáneo de color: el pigmento nace en el punto exacto del cursor (o en el centroide si es relleno automático) y se expande como fluido viscoso hasta tocar los bordes de la celda.
- Cada material tiene su propia curva de expansión, borde húmedo temporal y grano superficial (ver [Dirección de arte y audio](ART_AND_AUDIO_DIRECTION.md)).

### 2.2 Paleta de materiales físicos
En lugar de colores planos, cada número de la paleta representa un material con comportamiento óptico distinto:
- **Cal blanca rugosa** (mate, micro-relieve mineral).
- **Acuarela azul Egeo** (translúcida, bordes de pigmento concentrado).
- **Terracota al óleo** (cuerpo denso, relieve tipo *impasto* con luz rasante).
- **Cerámica / azulejo esmaltado** (reflejo especular reactivo al movimiento del cursor).
- **Pan de oro / luz solar** (brillo metálico dinámico y calidez emisiva).
- **Buganvilla orgánica** (satinado vibrante con sutil variación cromática).

### 2.3 Pincel fluido (clic + arrastre seguro)
- **Clic simple:** pinta la región bajo el cursor con efecto de gota expansiva.
- **Arrastre continuo:** mantener pulsado y deslizar deja una estela sutil de pincelada y va pintando todas las regiones que coincidan con el número activo. Nunca pinta zonas equivocadas ni se sale de la línea.
- **Cambio rápido:** teclas numéricas (`1`–`9`), rueda del ratón opcional sobre la paleta o clic directo.

### 2.4 Composición en 5 capas con *parallax*
- Cada paisaje está estructurado en **5 capas de profundidad** que se desplazan suavemente según la posición del cursor (o inclinación/pan táctil en móvil).
- La sensación es la de mirar un teatrino ilustrado o una ventana viva al Mediterráneo.

### 2.5 Despertar ambiental
- A medida que se completan grupos semánticos (ej. todo el mar, un racimo de buganvillas, los faroles), se activan micro-animaciones persistentes: ondulación y destellos en el agua, mecido suave de hojas, veleros lejanos, aves cruzando el horizonte y luz cálida encendiéndose en ventanas.

### 2.6 Zoom cinematográfico y encuadre
- Zoom suave con inercia (rueda, pellizco táctil o controles mínimos) y desplazamiento (*pan*) fluido.
- Al alejar el zoom, los números se atenúan de forma inteligente para revelar el cuadro limpio.
- Un botón discreto reencuadra la obra completa con una transición elegante.

### 2.7 Timelapse final y postal
- Durante la partida se registra de forma ligera el orden, posición inicial y marca de tiempo de cada región pintada.
- Al finalizar, el juego reproduce automáticamente un resumen acelerado de **~8 segundos** con opción de **guardar la imagen final** (PNG de alta calidad sin interfaz ni números) o volver a ver el timelapse.

---

## 3. Modos de juego

Los modos comparten el mismo núcleo visual y los mismos paisajes; cada variante modifica el **ritmo**, la **visibilidad** o la **atmósfera**.

### 3.1 *Atelier* — Modo principal (Zen clásico)
- **Progresión:** lienzo realista completo (Opción A) sin recortes artificiales en capas. Paleta rica de **24–36 colores naturales** con tramado diagonal guía para detectar al instante cada celda del color seleccionado.
- **Ritmo:** cero reloj, cero penalizaciones. Ideal para sesiones contemplativas admirando cómo la pintura real cobra vida progresivamente.
- **Cierre:** al completar el 100% de la obra se reproduce el timelapse automático (~8 s) y se desbloquea *Horas del Sol*.

### 3.2 *Flujo* — Variante Zen-Arcade
- **Progresión:** todas las capas están disponibles a la vez, permitiendo saltar libremente entre zonas del mismo material.
- **Medidor de Armonía:** encadenar regiones del mismo número mediante trazos fluidos y constantes incrementa la *Armonía* (sin *Game Over* si se detiene; solo decae suavemente).
  - La música ambiental suma capas instrumentales reactivas conforme sube la *Armonía* (guitarra acústica, marimba, brisa marina).
- **Gota de Resonancia:** al llenar la *Armonía*, se carga una *Gota de Resonancia*. El jugador la lanza en cualquier punto del lienzo para desatar una onda expansiva en cámara lenta que pinta automáticamente un racimo de micro-zonas cercanas del mismo número.
- **Métricas de disfrute:** al finalizar se muestra una lectura estética de *Fluidez* y *Precisión* (nunca castigadora).

### 3.3 *Bruma* — Variante contemplativa y misterio 2D
- **Premisa:** el lienzo inicia cubierto por una neblina blanca, marina y luminosa que oculta casi toda la composición y sus números.
- **Mecánica:** alrededor del pincel se abre un **aura suave** que disipa parcialmente la bruma, revelando contornos y números cercanos. Al pintar una región, la zona despejada permanece nítida de forma permanente.
- **Ritmo:** exploración pausada y sensorial, enfocada en la sorpresa de ir descubriendo la arquitectura oculta.

### 3.4 *Horas del Sol* — Variante desbloqueable (Re-iluminación)
- **Desbloqueo:** se habilita para cada paisaje una vez completado en su luz base.
- **Atmósferas disponibles:**
  1. **Mediodía en el Egeo** *(base)*: cal luminosa, sombras azul cobalto y mar turquesa.
  2. **Atardecer Terracota:** luz rasante ámbar/coral, sombras violetas y mar dorado.
  3. **Noche de Faroles:** cielos índigo profundo donde ventanas, guirnaldas y faroles pasan a pintarse con pigmento dorado emisivo.
  4. **Alba Pastel:** neblina rosada y tonos mineral-lavanda suaves.
- **Impacto real:** cada atmósfera reasigna tonos, shaders de iluminación y variación ambiental de la banda sonora.

### 3.5 *Diorama Blanco* — Visión futura (Fase 2 · 3D)
- Los paisajes mediterráneos de la Fase 1 evolucionan a maquetas arquitectónicas blancas en 3D.
- El jugador puede orbitar alrededor del pueblo y lanzar o deslizar los mismos materiales físicos para revelar escaleras, cúpulas, sombras reales y profundidad espacial.

---

## 4. Obra piloto: *"Terraza sobre el Egeo"*

Primer paisaje de referencia del mundo **Arquitectura Mediterránea**. Pensado para validar todas las mecánicas del núcleo, los materiales y las animaciones ambientales.

### 4.1 Estructura de las 5 capas

| Capa | Nombre | Contenido principal |
| --- | --- | --- |
| **1** | Cielo y horizonte | Cielo degradado luminoso, nubes suaves estilizadas y línea cálida del horizonte. |
| **2** | Mar y acantilados | Mar turquesa con bandas de profundidad, islote lejano, acantilados rocosos y dos veleros diminutos. |
| **3** | Pueblo, arcos y terrazas | Casitas blancas escalonadas, cúpulas azul cobalto, molino mediterráneo, puertas celestes/ocre y balcones. |
| **4** | Primer plano | Gran arco de cal blanca que enmarca la escena, escalera con macetas de terracota, un gato dormido en un escalón y cascada superior de buganvillas fucsia. |
| **5** | Luz y atmósfera | Sombras azules proyectadas sobre la cal, reflejos solares sobre el mar, rayos cálidos diagonales y faroles cálidos. |

### 4.2 Paleta de materiales / números (referencia inicial)

1. `1` — **Cal blanca luminosa** (muros principales y arco).
2. `2` — **Sombra azulada de cal** (volúmenes arquitectónicos y profundidad).
3. `3` — **Acuarela azul Egeo** (mar y cúpulas icónicas).
4. `4` — **Terracota al óleo** (tejados, macetas y escalones).
5. `5` — **Cerámica esmaltada celeste / turquesa** (puertas, contraventanas y azulejos).
6. `6` — **Buganvilla orgánica** (flores fucsia en cascada y acentos vivos).
7. `7` — **Follaje de olivo / limonero** (verdes cálidos y salvia).
8. `8` — **Pan de oro / Luz solar** (faroles, reflejos marinos y detalles metálicos).

### 4.3 Disparadores de animación ambiental
- Al completar el **mar (capa 2):** movimiento ondulatorio sutil, destellos especulares y balanceo de veleros.
- Al completar **cúpulas y pueblo (capa 3):** aves pequeñas cruzando lentamente el horizonte.
- Al completar **buganvillas y vegetación (capa 4):** brisa suave que mece racimos y hojas; ligero parpadeo o respiración del gato dormido.
- Al completar **capa de luz (capa 5):** encendido progresivo de faroles cálidos y motas doradas flotando en los rayos solares.

### 4.4 Densidad objetivo de regiones
- **Total piloto:** entre **180 y 320 regiones** distribuidas equilibradamente entre las 5 capas (~35–75 por capa).
- **Duración deseada:** **12 a 20 minutos** en modo *Atelier* para una sesión completa y relajante.
- **Tamaño mínimo de región:** suficientemente legible a zoom 1x–2.5x; ninguna micro-región debería ser invisible o frustrante al hacer clic.

---

## 5. UX anti-frustración y accesibilidad

- **Brújula / pulso guía suave:** cuando quedan pocas regiones de un número (≤ 3) o el usuario pulsa un botón discreto de ayuda, un anillo luminoso y sutil guía la mirada y opcionalmente centra la cámara en la siguiente región pendiente.
- **Tolerancia táctil y de ratón:** área de detección cómoda para regiones pequeñas sin sacrificar precisión al arrastrar.
- **Interfaz editorial mínima:** paleta flotante limpia, indicador circular de progreso y controles esenciales (reencuadrar, ayuda, sonido, modo). Cero barras ruidosas o pop-ups invasivos.
- **Soporte de daltonismo:** los números y la diferenciación textural de cada material permiten jugar cómodamente sin depender únicamente del matiz de color.
- **Preferencia de movimiento reducido:** respetar `prefers-reduced-motion` reduciendo el *parallax*, la cámara lenta y los brillos intensos cuando el usuario lo solicite.
