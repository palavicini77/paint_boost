# Dirección de Arte y Audio

## 1. Identidad visual: Arquitectura Mediterránea

La firma estética de **Paint Boost** combina dos mundos complementarios:
- **Composición limpia y editorial** (siluetas claras y elegantes inspiradas en pósters de viaje de lujo y en *Monument Valley*).
- **Materialidad táctil y pictórica** (papel de algodón artesanal, vetas de acuarela, espesor de óleo y destellos metálicos inspirados en *Gris*).

El resultado no debe verse como vectores digitales fríos ni como un dibujo emborronado: **líneas arquitectónicas nítidas llenas de materia viva**.

### Principios visuales
- **Lienzo base cálido:** papel color hueso/arena muy suave (`#F5EFE4`) con grano microscópico continuo visible incluso en las zonas pintadas.
- **Líneas de contorno elegantes:** grafito cálido o azul grisáceo suave (`#3C4654` a baja opacidad), nunca negro puro (`#000000`). Las regiones ya pintadas atenúan el contorno para integrarse de forma pictórica.
- **Contraste de luz mediterránea:** paredes claras enfrentadas a sombras azuladas frescas y acentos vibrantes (cobalto, terracota, buganvilla, oro).
- **Jerarquía de capas:** ligero contraste tonal y nitidez descendente hacia el fondo para reforzar la sensación espacial.

---

## 2. Materiales mediterráneos y paleta base

Paleta de referencia para la atmósfera base **"Mediodía en el Egeo"**:

| ID | Material | Color base (Hex) | Acento / Borde (Hex) | Comportamiento visual y shader |
| --- | --- | --- | --- | --- |
| `limewash` | Cal blanca rugosa | `#F8F4EC` | `#E3DBCC` | Mate, micro-grano mineral, sutil variación de luz y sombra según textura de pared. |
| `lime_shadow` | Sombra de cal azulada | `#9EB3CC` | `#6F88AA` | Lavado translúcido frío que respira profundidad y realza la cal iluminada. |
| `aegean_watercolor` | Acuarela azul Egeo | `#1E6FA8` | `#0F4C7A` | Flujo líquido suave, efecto *bloom*, sedimentación de pigmento en los bordes y textura húmeda temporal. |
| `terracotta_oil` | Terracota al óleo | `#C86446` | `#8F3F2B` | Pigmento denso con relieve (*impasto* simulado mediante normal procedural) y luz rasante cálida. |
| `ceramic_glaze` | Cerámica esmaltada | `#3CA6A6` | `#1F6E75` | Superficie satinada con brillo especular suave que responde a la posición del cursor. |
| `bougainvillea` | Buganvilla orgánica | `#C93B72` | `#8C214B` | Saturación vibrante, motas orgánicas tipo pétalo y leve variación cromática interna. |
| `olive_foliage` | Follaje mediterráneo | `#6E8B5E` | `#465E3B` | Acuarela terrosa cálida con grano orgánico y movimiento de brisa en capa viva. |
| `gold_leaf` | Pan de oro / Luz solar | `#E5B85B` | `#B8862D` | Reflejo metálico anisotrópico ligado al ángulo del cursor y pulso emisivo sutil en faroles. |

### Atmósferas alternativas (*Horas del Sol*)
- **Atardecer Terracota:** desplaza la temperatura general hacia ámbar, coral y sombras malva; incrementa el brillo de `gold_leaf`.
- **Noche de Faroles:** convierte el lienzo y sombras hacia índigo profundo (`#17223B`); `gold_leaf` adquiere emisión cálida con halo suave (*bloom*).
- **Alba Pastel:** reduce la saturación un 20–30% y aporta tintes rosados y lavanda sobre una bruma aérea ligera.

---

## 3. Movimiento, *parallax* y micro-interacciones

### Ratios de *parallax* por capa
Desplazamiento máximo controlado respecto a la posición normalizada del cursor (`-1` a `+1`) para evitar mareo:

| Capa | Contenido | Factor X/Y aprox. | Efecto adicional |
| --- | --- | --- | --- |
| 1 | Cielo y horizonte | `0.15x` | Deriva muy lenta de nubes. |
| 2 | Mar y acantilados | `0.35x` | Ondulación horizontal y destellos solares. |
| 3 | Pueblo, arcos y terrazas | `0.65x` | Veleros/aves en plano intermedio. |
| 4 | Primer plano | `1.00x` | Mecido suave de buganvillas y hojas. |
| 5 | Luz y atmósfera | `1.15x` | Motas doradas y halos suaves de faroles. |

### Micro-interacciones clave
- **Expansión líquida:** 450–750 ms con curva *ease-out* orgánica y frente de onda irregular (ruido simplex/fbm) que se detiene con precisión en el borde de la celda.
- **Brillo de material completado:** cuando se pintan todas las regiones de un mismo número, una onda translúcida recorre el cuadro conectando brevemente sus piezas con un destello armónico.
- **Gota de Resonancia (*Flujo*):** breve dilatación temporal (*slow-mo* sutil de ~0.6 s), onda expansiva radial circular que revela regiones cercanas en cascada y vibración suave de cámara casi imperceptible.
- **Números:** tipografía editorial con serifa fina o geométrica humanista de alta legibilidad; se desvanecen suavemente (`fade-out` de 250 ms) apenas la pintura cubre el centroide.

---

## 4. Dirección de audio procedural y reactivo

El audio se construye sobre **Web Audio API** para mantener descargas ligeras, cero bucles monótonos y respuesta directa al gesto del jugador.

### 4.1 Sonidos táctiles (SFX)
Cada material posee una firma sonora suave y orgánica, filtrada según la velocidad del pincel y el tamaño de la región:
- **Cal blanca:** roce fino y seco similar a tiza o pincel suave sobre papel rugoso.
- **Acuarela Egeo:** gota cristalina amortiguada + expansión líquida sutil.
- **Terracota al óleo:** trazo denso y cálido con graves suaves.
- **Cerámica esmaltada:** toque vítreo/cerámico delicado de agudos redondeados.
- **Pan de oro:** campana armónica muy tenue y brillante.
- **Buganvilla / follaje:** susurro suave de papel y hoja.

### 4.2 Paisaje sonoro y música adaptativa (*Flujo*)
- **Cama ambiental constante:** brisa marina lejana y olas suaves con modulación muy lenta (nunca cansa).
- **Capas adaptativas por *Armonía*:**
  - *Nivel bajo:* pad cálido etéreo + notas aisladas en escala pentatónica mayor mediterránea.
  - *Nivel medio:* arpegios delicados de guitarra acústica / laúd suave sincronizados con cada pincelada encadenada.
  - *Nivel alto:* marimba / armónicos cristalinos y un ligero brillo estéreo al activar la *Gota de Resonancia*.
- **Control respetuoso:** botón de silencio siempre accesible, fade-in suave tras la primera interacción del usuario (cumpliendo políticas de autoplay de navegadores).
