# Diseño del juego

Tarea F1-01. Define cómo se juega. Los números compartidos están en `docs/contrato.md` y `src/reglas/contract.ts`; los demás van en `src/reglas/` usando los valores de aquí.

**Unidades:** píxeles (px) sobre la pantalla de 1280 × 720, velocidades en px/s, aceleraciones en px/s², tiempos en ms. La `x` crece hacia la derecha y la `y` hacia abajo. La posición de un personaje es su origen: el punto entre los pies.

## 1. El ratón

### Cuerpo y movimiento

| Dato | Valor |
|---|---|
| Caja del cuerpo y de daño | 48 × 96 (de `x−24` a `x+24`, de `y−96` a `y`) |
| Velocidad al correr | 300 |
| Aceleración y frenado, en suelo y aire | 2400 (llega a 300 en 125 ms) |
| Gravedad, al subir y al caer | 1800 |
| Velocidad inicial de salto | 720 hacia arriba |
| Velocidad máxima de caída | 900 |
| Salto después de dejar el borde | 100 |
| Salto recordado antes de tocar el suelo | 120 |

El salto siempre tiene la misma altura: no depende de cuánto se mantiene la tecla. No hay doble salto ni daño por caída.

### Alcance del salto y regla del 70 %

| Medida | Fórmula ideal | Con pasos fijos de 60 Hz (se usa esta) | 70 % | Máximo usado en el nivel |
|---|---|---|---|---|
| Altura | 720² / (2 × 1800) = 144 | 138 | 96 | **90** (65 %) |
| Tiempo en el aire | 2 × 720 / 1800 = 800 | 783 (47 pasos) | | |
| Distancia al mismo nivel | 300 × 0,8 = 240 | 235 | 164 | **140** (60 %) |

- Los valores de 60 Hz están calculados, no medidos en Phaser. F1-03 mide el salto con el control real. Si la altura medida baja de 129 o la distancia de 200, se ajustan la velocidad de salto o la carrera, no el nivel.
- Ningún salto obligatorio combina hueco y subida.
- Todo hueco tiene fondo a 90 px bajo el suelo: caer no quita vida y se sale saltando. No hay caídas mortales.

### Acciones

El nombre es el de la animación del contrato. "Activo" es el intervalo, desde que empieza la acción, en que tiene efecto.

| Animación | Cuándo | Duración | Activo | Daño | Cuándo se puede cancelar |
|---|---|---|---|---|---|
| `quieto` | Sin entrada, en el suelo | Bucle de 1600 | Siempre | 0 | En cualquier momento |
| `correr` | Se mueve en el suelo | Bucle de 500 | Siempre | 0 | En cualquier momento |
| `saltar` | Mientras sube | 400; mantiene el último cuadro | Siempre | 0 | Golpe en el aire; herido |
| `caer` | Mientras baja | 400; mantiene el último cuadro | Siempre | 0 | Golpe en el aire; herido; al tocar el suelo |
| `golpe` | Golpear sin carga | 450: preparación 100, impacto 100, recuperación 250 | 100 a 200 | 1 | Saltar, en cualquier momento (si es antes de 100, no hay impacto). Otro golpe, solo al terminar |
| `golpe_cargado` | Golpear con carga | 700: preparación 250, impacto 150, recuperación 300 | 250 a 400 | 2 | Saltar antes de 250 (conserva la carga) o después de 400. De 250 a 400 no |
| `absorber` | Absorber junto a un charco, en el suelo | 600 | Efecto al llegar a 600 | 0 | Saltar o recibir daño lo anulan: no cambia nada |
| `herido` | Al recibir daño | 400; sin control los primeros 250 | Invulnerable 1200 | 0 | No se cancela |
| `derrota` | Vida en 0 | 1200 | No aplica | 0 | No se cancela |

- **Moverse al golpear:** se puede, a velocidad normal, sin cambiar la dirección a la que mira. Al absorber no se mueve: se ignoran las flechas.
- **Golpear en el aire:** igual que en el suelo, con los dos golpes.
- **Teclas apretadas durante otra acción:** se ignoran, salvo el salto recordado de 120 ms.
- **Zona del `golpe`,** mirando a la derecha: de `x+16` a `x+112` y de `y−104` a `y−8`. Se refleja al mirar a la izquierda.
- **Zona del `golpe_cargado`:** de `x+16` a `x+144` y de `y−120` a `y`.
- **Trazo de tinta:** el cuadro del ratón no alcanza a dibujar toda la zona. El motor (F1-03) dibuja un trazo de tinta aparte, solo mientras el golpe está activo, que sigue al ratón, se refleja con él y llega hasta el borde lejano de su zona (`x+112` o `x+144`). No es parte de la hoja del ratón y no cambia el daño.
- Cada golpe daña una sola vez a cada objetivo.
- **Empuje al ser herido:** 240 en horizontal, alejándose de lo que dañó, y 240 hacia arriba.
- Durante la invulnerabilidad el ratón parpadea (visible 100, tenue 100).

### Charcos, absorción y carga

- Un charco mide 192 de ancho y está siempre sobre el suelo, nunca sobre una plataforma. No hace daño.
- **Frena:** si el ratón está en el suelo y su `x` está dentro del charco, su velocidad máxima es la mitad (150). En el aire no frena.
- **Absorber:** si está en el suelo y su `x` está a 48 o menos del charco, la tecla inicia `absorber`. Al terminar, el charco desaparece y el ratón queda cargado. Lejos de un charco, la tecla no hace nada.
- **Carga:** es una sola, sí o no. Absorber ya cargado quita el charco y sigue con una carga.
- El ratón cargado usa las mismas animaciones `quieto` y `correr`: la carga se ve en el brillo de la punta de la pluma, que dibuja el motor encima (sección 4). Tampoco hay animación de aterrizaje: al tocar el suelo pasa a `quieto` o `correr` y suena `mouse_land`.
- La carga se gasta solo cuando el golpe cargado conecta con una mancha o daña al monstruo. Fallar o rebotar la conserva. Recibir daño la conserva. Al reaparecer se pierde.
- Los charcos del recorrido reaparecen 3000 después de absorberlos. Los de la pelea no reaparecen.

## 2. El nivel

Mundo de 10240 × 720. El suelo está en `y = 600`. "Bloque" es sólido; "arriba en 510" significa que se pisa en `y = 510`. La cámara sigue al ratón solo en horizontal, sin salir del mundo.

| Tramo | `x` | Tiempo estimado | Qué enseña | Intensidad |
|---|---|---|---|---|
| T1 Entrada | 0 a 3200 | 0:00 a 0:30 | Moverse y saltar | 0,1 |
| T2 Primer charco | 3200 a 5760 | 0:30 a 1:15 | Absorber y golpear | 0,3 |
| T3 La mancha | 5760 a 7680 | 1:15 a 1:50 | El golpe cargado rompe más | 0,5 |
| T4 Sala silenciosa | 7680 a 8960 | 1:50 a 2:00 | Que viene algo | 0,1 |
| T5 Pelea | 8960 a 10240 | 2:00 a 3:00 | Usar todo junto | 1,0 |

Las ayudas en pantalla (sección 6) aparecen al entrar en el rango indicado y se van al hacer la acción o al salir del rango.

### T1: Entrada entre estantes torcidos

| Elemento | Posición | Nota |
|---|---|---|
| Aparición inicial | `x = 160` | Pared en `x = 0` |
| Ayuda de moverse | 160 a 600 | |
| Estante caído (bloque) | 800 a 1056, arriba en 510 | Primer salto; ayuda de saltar desde 640 |
| Hueco 1 | 1440 a 1552 (112 de ancho) | Fondo en 690 |
| Escalón | 1900 a 2092, arriba en 510 | |
| Escalón alto | 2092 a 2284, arriba en 420 | Sube 90 desde el anterior |
| Escalón de bajada | 2284 a 2476, arriba en 510 | |
| Hueco 2 | 2700 a 2840 (140 de ancho) | Fondo en 690; es el salto más largo del juego |

### T2: Primer charco

| Elemento | Posición | Nota |
|---|---|---|
| Charco A | 3600 a 3792 | Primer freno; ayuda de absorber dentro de él |
| Mancha delgada | 4160 a 4256, de `y = 240` a 600 | Vida 2. No se puede saltar. Ayuda de golpear desde 3968 |
| Charco B | 4640 a 4832 | Se puede saltar o absorber |
| Estante (bloque) | 5024 a 5280, arriba en 510 | |
| Charco C | 5376 a 5568 | Práctica libre |

La mancha delgada se rompe con un golpe cargado o con dos normales. Nadie queda atascado, y el charco A sigue ahí.

### T3: La mancha que cierra el paso

| Elemento | Posición | Nota |
|---|---|---|
| Estante (bloque) | 5920 a 6176, arriba en 510 | |
| Charco D | 6408 a 6600 | Reaparece a los 3000, para cargar otra vez. Ayuda de carga aquí |
| Mancha grande | 6720 a 6848, de `y = 200` a 600 | Vida 6: tres golpes cargados o seis normales |
| Estante (bloque) | 7040 a 7232, arriba en 510 | |
| Hueco 3 | 7360 a 7480 (120 de ancho) | Fondo en 690 |

La mancha grande muestra grietas con vida 4 y 2. Cada golpe cargado avanza una etapa entera: así se ve que rompe más.

### T4: Sala silenciosa

| Elemento | Posición | Nota |
|---|---|---|
| Entrada | `x = 7680` | La música se apaga en 1500 |
| Punto de reaparición (tintero encendido) | `x = 8320` | Se activa al pasar; aparece la frase |
| Barra de vida del ratón | | Aparece aquí por primera vez |
| Puerta de la pelea | `x = 9040` | Al cruzarla se cierra el paso en 8960 y empieza la pelea |

Suelo plano, sin obstáculos.

### T5: Sala del monstruo

En esta sección, `x` es local: `x local = x del mundo − 8960`.

- La cámara queda fija en `x = 8960`.
- Suelo plano. El ratón se mueve entre `x = 24` y `x = 872` (pared en 0 y cuerpo del monstruo en 896).
- El monstruo no se desplaza. Su origen está en `x = 1016`, `y = 600`, y mira a la izquierda. Su caja de daño va de 896 a 1136 y de `y = 280` a 600.
- Tocar su cuerpo no hace daño: solo los tres ataques.
- Para alcanzarlo, el ratón debe estar en `x ≥ 784` (golpe) o `x ≥ 752` (golpe cargado).

### Comprobación de saltos obligatorios

| Salto | Medida | % del alcance (138 alto, 235 largo) |
|---|---|---|
| Estantes y escalones (todos) | 90 de alto | 65 % |
| Salir de un hueco | 90 de alto | 65 % |
| Hueco 1 | 112 | 48 % |
| Hueco 2 | 140 | 60 % |
| Hueco 3 | 120 | 51 % |

Las bajadas no exigen salto. Los charcos se pueden cruzar caminando. No hay llaves ni puertas que se puedan dejar atrás: cada mancha está en el único camino y se rompe siempre con golpes normales.

## 3. El monstruo

La vida, los avisos y las pausas dependen del modo de dificultad (ver "Modos de dificultad"); en esta sección se dan así: Fácil / Normal / Difícil.

Vida: 16 / 28 / 36. **Solo recibe daño mientras está `cansado`.** En otro momento el golpe rebota con un sonido y se conserva la carga. Un golpe cuenta si su intervalo activo empieza dentro de la pausa.

### Los tres ataques

| | 1. Manotazo | 2. Gota de tinta | 3. Ola |
|---|---|---|---|
| Aviso | `aviso_1`, 1100 / 950 / 900: levanta el brazo sobre la cabeza | `aviso_2`, 1200 en los tres modos: se hincha y echa la cabeza atrás; sombra en el suelo donde caerá | `aviso_3`, 1100 / 850 / 750: se aplasta contra el suelo y lo araña |
| Ataque | `ataque_1`, 300 | `ataque_2`, 500: la gota vuela y cae al final | `ataque_3`, 300: la ola sale a los 100 |
| Zona de daño | `x` 760 a 896, `y` 400 a 600 | 192 de ancho centrada en el blanco, `y` 440 a 600 | Caja de 64 de ancho y 56 de alto sobre el suelo; nace con su borde izquierdo en 896 y avanza a 420 hasta salir por la izquierda |
| Activa | Primeros 200 de `ataque_1` | 150 desde que cae | Mientras la ola está en pantalla |
| Daño | 1 | 1 | 1 |
| Cómo se evita | Alejarse a `x < 736` | Salir de la sombra | Saltarla |
| Pausa posterior (`cansado`) | 1800 / 1300 / 1200 | 1800 / 1300 / 1200 | 2200 / 1500 / 1200 |
| Charcos que deja | 1, centrado en 640, al terminar | 1, centrado en el blanco o en 640, lo que quede más a la izquierda | 0 |

- **Blanco de la gota:** la `x` del ratón al empezar el aviso, limitada entre 96 y 872. No se mueve después. La sombra y la zona de daño se centran en el blanco, así que la gota también alcanza a quien está en posición de golpear.
- **Charco de la gota:** se centra en el blanco, pero nunca más allá de 640 (`min(blanco, 640)`). Si el blanco es mayor, la tinta salpica hacia la izquierda. Así ningún charco queda donde se golpea al monstruo (`x ≥ 752`).
- **Saltar no esquiva la gota:** la zona empieza en `y = 440` y el salto sube 138. Se evita caminando.
- Puede haber 2 charcos a la vez. Si aparece un tercero, desaparece el más antiguo.
- La ola pasa por encima de los charcos sin cambiarlos.
- El aviso dura lo que diga el modo: el motor reparte los cuadros de `aviso_1` a `aviso_3` en ese tiempo. Las zonas de daño, los daños, la velocidad de la ola y la duración de los ataques no cambian entre modos.

### Conducta

1. **Entrada:** 1500 en `quieto`, sin atacar ni recibir daño.
2. **Ciclo:** `quieto` (800 / 500 / 300) → aviso → ataque → `cansado` → vuelve a empezar.
3. **Fase 1 (hasta que empieza la fase 2):** manotazo, gota, ola, siempre en ese orden y de a uno. Así cada ataque se ve solo antes de combinarse.
4. **Fase 2 (vida 8 o menos / 14 o menos / 24 o menos):** se revisa al empezar cada ciclo. Alterna dos parejas: primero gota y manotazo, luego manotazo y ola. Entre los dos ataques hay `quieto` (400 / 300 / 200), sin pausa para golpear; después del segundo viene su `cansado`. Los avisos no se acortan.
5. Al recibir daño muestra `herido` (200) sin interrumpir la cuenta de `cansado`.
6. **Vida 0:** desaparecen ola y charcos, `derrota` dura 2000 y sale el texto final.

`cansado` tiene que leerse de lejos: cabeza baja y cuerpo caído. Los tres avisos se distinguen por la silueta. `quieto` y `cansado` son bucles de 1600.

### Modos de dificultad

Los tres modos usan el mismo nivel, los mismos ataques y las mismas reglas. Solo cambian estos números, que están en `DIFFICULTIES` (`src/reglas/contract.ts`):

| Número | Fácil | Normal | Difícil |
|---|---|---|---|
| Vida del ratón | 5 | 4 | 3 |
| Vida del monstruo | 16 | 28 | 36 |
| La fase 2 empieza con vida | 8 o menos (la mitad) | 14 o menos (la mitad) | 24 o menos (dos tercios) |
| `quieto` antes de cada ciclo | 800 | 500 | 300 |
| `quieto` entre los dos ataques de una pareja | 400 | 300 | 200 |
| Aviso: manotazo / gota / ola | 1100 / 1200 / 1100 | 950 / 1200 / 850 | 900 / 1200 / 750 |
| Pausa `cansado`: manotazo / gota / ola | 1800 / 1800 / 2200 | 1300 / 1300 / 1500 | 1200 / 1200 / 1200 |
| Ayuda desde el tercer intento | Sí | No | No |

No cambian: el orden de los ataques, las parejas, los daños, las zonas de golpe y de daño, la duración de los ataques, los charcos (cuántos deja cada ataque, máximo 2, ancho y freno), la invulnerabilidad de 1200, las acciones del ratón ni el recorrido antes de la pelea. Ningún aviso baja de 700 ni ninguna pausa de 1200.

**Qué busca cada modo**

- **Fácil:** una persona que juega poco gana en tres intentos o menos. La meta del simulador de la sección 8 de la propuesta (80 % en tres intentos) se comprueba en este modo, igual que la prueba con personas de la fase 3.
- **Normal:** los errores cuestan caro y los ataques hay que aprenderlos. Perder varias veces antes de ganar es lo esperado.
- **Difícil:** para quien ya gana en Normal.

**Decisiones del usuario** (cada una se cambia en una línea):

| Decisión | Línea en `src/reglas/contract.ts` |
|---|---|
| El modo propuesto al pulsar "Jugar" es Normal | `DEFAULT_DIFFICULTY` |
| La ayuda del tercer intento existe solo en Fácil | `HELP_MODES` |

#### Ayuda desde el tercer intento (solo Fácil)

Desde el intento 3, los tres avisos y las pausas se multiplican por 1,2 (avisos 1320, 1440 y 1320; pausas 2160, 2160 y 2640). No cambia nada más. No crece en intentos posteriores. La frase de ayuda se muestra al empezar la pelea durante 3000.

El contador de intentos es uno solo para los tres modos: quien pierde dos veces en Normal y pasa a Fácil recibe la ayuda de inmediato. Se reinicia al ganar (ver "Cuándo cambia el contador de intentos").

#### Que todo aviso se pueda esquivar

Peor caso de cada ataque para una persona que reacciona en 350, calculado con pasos de 60 Hz. El margen es el tiempo que sobra.

| Ataque y peor caso | Necesita | Margen en Fácil | Margen en Normal | Margen en Difícil |
|---|---|---|---|---|
| Manotazo: ratón en `x = 872`, camina hasta `x < 736` | 867 de aviso | 233 | 83 | 33 |
| Gota: ratón en `x = 24`, camina hasta `x = 216` frenado por dos charcos | 1667 de aviso más 500 de vuelo (1700) | 33 (273 con ayuda) | 33 | 33 |
| Gota, mismo caso con un solo charco | 1600 | 100 | 100 | 100 |
| Ola: ratón en `x = 872`, tiene que saltar | 350 de aviso | 750 | 500 | 400 |

- Para saltar la ola hay una ventana de unos 340 en la que apretar salto sirve, en los tres modos.
- La gota limita la dificultad: su aviso no puede bajar de 1167 sin dejar casos sin salida. Por eso es igual en los tres modos y lo que aprieta son la vida y las pausas.
- Quien empieza a absorber justo cuando comienza un aviso queda quieto hasta 600. Saltar anula la absorción.
- Con una reacción de más de 380, el peor caso de la gota ya no tiene salida en ningún modo (salvo Fácil con ayuda), y el del manotazo tampoco en Difícil: hay que aprender a no quedar en el extremo.

#### Qué cambia respecto de la propuesta y el plan

La propuesta aprobada no se reescribe. Mientras no se actualice, vale lo siguiente:

| Texto aprobado | A qué modo aplica ahora |
|---|---|
| "Público: personas que juegan poco. Deberían ganar en dos o tres intentos" (sección 1) | Fácil |
| Simulador: 80 % gana en tres intentos o menos (sección 8; F2-05 en el plan) | Fácil. Normal y Difícil no tienen meta aprobada |
| Fase 3: 4 de 5 personas ganan en tres intentos o menos (sección 7) | Fácil. Como el juego propone Normal, a esas personas habría que pedirles que elijan Fácil |
| Ayuda desde el tercer intento (decisión 3 y sección 5) | Solo Fácil |
| Juego de unos 3 minutos | Fácil |
| Vida del monstruo 16, golpe 1 y 2 (sección 5) | La vida vale para Fácil; el daño, para los tres |

### Derrota y reaparición

1. Vida 0: `derrota` (1200), pantalla oscurecida y texto de caída.
2. Dos opciones: "Volver a intentar" (resaltada) y "Cambiar dificultad". Saltar, golpear, Enter o clic eligen la resaltada. "Cambiar dificultad" abre la pantalla de dificultad; al elegir un modo se reaparece igual que al volver a intentar, sin repetir el recorrido.
3. El ratón reaparece en `x = 8320` del mundo con la vida completa de su modo y sin carga. El monstruo vuelve a su vida completa, sin ola ni charcos. El intento sube en 1.
4. Se reabre el paso en 8960 y la cámara vuelve a seguir al ratón. La sala se cierra de nuevo, y la pelea empieza, al cruzar `x = 9040`.

Antes de la pelea no se puede perder.

#### Cuándo cambia el contador de intentos

El intento es 1 más las derrotas desde la última victoria. La ayuda es para quien todavía no logra ganar. El contador vive mientras la página está abierta; no se guarda.

| Camino | Contador |
|---|---|
| Derrota y "Volver a intentar" | Sube 1 |
| Derrota, "Cambiar dificultad" y elegir un modo | Sube 1; "Volver" no cambia nada |
| Pausa y "Salir al título", antes de la pelea o en plena pelea | No cambia: salir no suma ni borra |
| Salir al título mientras el ratón cae, antes de la pantalla de derrota | No cambia: esa caída no cuenta |
| Elegir modo desde el título | No cambia |
| Ganar, y luego "Jugar de nuevo" o "Volver al título" | Vuelve a 1, en cualquier modo |
| Salir al título mientras cae el monstruo, antes de la pantalla final | No cambia: esa victoria no cuenta |
| Recargar o cerrar la página | Vuelve a 1 |

No hay forma de recuperar vida durante la pelea.

### Duración y dificultad estimadas

Simulación con un guion desechable fuera del repositorio: 600 series por fila, con las reglas y números de arriba (gota con aviso de 1200 y blanco hasta 872), hasta 10 intentos seguidos. Los jugadores no aprenden de un intento al otro: la mejora real se ve pasando de una fila a otra. No reemplaza al simulador de `qa-publicacion` ni a personas reales.

"Reacción / error" es el tiempo en reaccionar y la parte de las esquivas y golpes que fallan. Cada casilla: gana al primer intento / en 3 o menos / en 10 o menos.

**Sin absorber**

| Jugador artificial | Fácil | Normal | Difícil |
|---|---|---|---|
| 550 / 45 % (juega muy poco) | 6 / 29 / 84 % | 0 / 0 / 0 % | 0 / 0 / 0 % |
| 500 / 35 % (juega poco) | 41 / 81 / 100 % | 0 / 0 / 0 % | 0 / 0 / 0 % |
| 350 / 20 % (el de la sección 8 de la propuesta) | 97 / 100 / 100 % | 23 / 59 / 95 % | 3 / 10 / 28 % |
| 300 / 8 % (juega seguido) | 100 / 100 / 100 % | 95 / 100 / 100 % | 58 / 93 / 100 % |
| 280 / 3 % (experto) | 100 / 100 / 100 % | 100 / 100 / 100 % | 95 / 100 / 100 % |

**Absorbiendo tinta cuando puede**

| Jugador artificial | Fácil | Normal | Difícil |
|---|---|---|---|
| 550 / 45 % | 17 / 53 / 98 % | 0 / 0 / 0 % | 0 / 0 / 0 % |
| 500 / 35 % | 65 / 95 / 100 % | 0 / 1 / 5 % | 0 / 0 / 0 % |
| 350 / 20 % | 98 / 100 / 100 % | 59 / 91 / 100 % | 0 / 2 / 4 % |
| 300 / 8 % | 100 / 100 / 100 % | 98 / 100 / 100 % | 53 / 89 / 100 % |
| 280 / 3 % | 100 / 100 / 100 % | 100 / 100 / 100 % | 93 / 100 / 100 % |

- La pelea ganada dura en promedio 30 a 60 s en Fácil, 50 a 110 s en Normal y 80 a 130 s en Difícil.
- Fácil: las pausas subieron de 1600 / 1600 / 2000 a 1800 / 1800 / 2200. Con las anteriores y la gota actual, el jugador de 500 / 35 % ganaba en tres intentos solo el 65 %; ahora, el 81 %.
- Recorrer el nivel sin detenerse toma unos 30 s; con saltos, lectura y manchas se estima 1:30 a 2:00. En Fácil el total es de 2 a 3 minutos; en Normal y Difícil, con reintentos, es más.
- Si un modo resulta difícil o fácil, se cambian primero sus pausas y después la vida del monstruo.

## 4. Pantallas, menú y opciones

| Pantalla | Contenido |
|---|---|
| Título | Nombre del juego, "Jugar", "Opciones" |
| Dificultad (al pulsar "Jugar" o "Cambiar dificultad") | "Fácil", "Normal" y "Difícil", cada una con su frase, y "Volver" (al título o a la pantalla de derrota, según desde dónde se abrió) |
| Pausa (Esc; botón Start del mando) | "Continuar", "Opciones", "Salir al título". Detiene todo. También se activa si se oculta la pestaña |
| Opciones | Controles de teclado y de mando, "Música" y "Efectos" (0 a 10; empiezan en 7 y 8), "Restablecer", "Volver" |
| Derrota | Texto de caída, "Volver a intentar" y "Cambiar dificultad" |
| Final | Textos de cierre, "Jugar de nuevo", "Volver al título" |

- Al abrir la pantalla de dificultad está resaltado el último modo elegido; la primera vez, Normal. Elegirlo empieza el juego.
- El modo se cambia desde la pantalla de derrota o, saliendo al título, al pulsar "Jugar" (el recorrido empieza de nuevo). No se cambia a mitad de una pelea. "Jugar de nuevo" conserva el modo.
- El modo no se guarda: vale mientras la página está abierta.
- Los menús se usan con flechas o W y S, Enter o Espacio para elegir, Esc para volver; con cruceta o palanca, botón inferior para elegir y derecho para volver; o con clic.
- En volumen, izquierda y derecha cambian de a 1.
- Para cambiar un control: elegir la acción y apretar la tecla o botón nuevo. Si ya estaba en uso, las dos acciones intercambian. Esc cancela y no se puede asignar. Se pueden cambiar saltar, golpear, absorber e ir a cada lado.
- Controles y volumen se guardan en el navegador (`localStorage`).
- Las ayudas muestran la tecla o el botón asignado, según lo último que se usó.

**En pantalla durante el juego:** vida del ratón (5, 4 o 3 gotas según el modo, arriba a la izquierda, desde T4), carga (la punta de la pluma brilla y aparece un icono de gota junto a la vida o, antes de T4, arriba a la izquierda), y vida del monstruo (barra con una parte por punto de vida: 16, 28 o 36, arriba al centro, solo en la pelea). Lo cargado y lo absorbible se distinguen por brillo y movimiento, no solo por color.

## 5. Eventos con sonido

| ID | Cuándo suena |
|---|---|
| `music_explore` | Bucle de ambiente, del título a T3 |
| `music_boss` | Bucle de la pelea |
| `ui_move` | Cambiar de opción en un menú |
| `ui_confirm` | Elegir una opción |
| `ui_back` | Volver o cerrar la pausa |
| `mouse_step` | Cada paso al correr (2 por ciclo de `correr`) |
| `mouse_jump` | Al saltar |
| `mouse_land` | Al tocar el suelo |
| `mouse_swing` | Impacto de `golpe` |
| `mouse_swing_charged` | Impacto de `golpe_cargado` |
| `mouse_hurt` | Al recibir daño |
| `mouse_defeat` | `derrota` del ratón |
| `puddle_enter` | Al entrar en un charco |
| `absorb_start` | Empieza a absorber (600) |
| `absorb_done` | Queda cargado |
| `blot_hit` | Golpe a una mancha |
| `blot_break` | La mancha se rompe |
| `checkpoint` | Se enciende el tintero |
| `arena_close` | Se cierra la sala |
| `boss_appear` | Entrada del monstruo |
| `boss_warn_1` | Aviso del manotazo (1100 / 950 / 900) |
| `boss_warn_2` | Aviso de la gota (1200) |
| `boss_warn_3` | Aviso de la ola (1100 / 850 / 750) |
| `boss_slam` | Cae el manotazo |
| `boss_drop_launch` | Sale la gota |
| `boss_drop_land` | Cae la gota |
| `boss_wave` | Sale la ola |
| `boss_tired` | Empieza `cansado`: invita a golpear |
| `boss_hurt` | El monstruo recibe daño |
| `boss_block` | El golpe rebota fuera de la pausa |
| `boss_phase_2` | Empieza la fase 2 |
| `boss_defeat` | `derrota` del monstruo |
| `victory` | Texto final |

Los tres `boss_warn_*` deben distinguirse entre sí y durar como máximo lo que su aviso en Difícil (900, 1200 y 750). La pantalla de dificultad usa los sonidos de menú. Ningún sonido es la única señal de algo.

## 6. Textos en pantalla

`{…}` se reemplaza por la tecla o el botón asignado.

| ID | Texto |
|---|---|
| `title` | La pluma y la tinta |
| `menu_play` | Jugar |
| `menu_options` | Opciones |
| `diff_title` | Elige la dificultad |
| `diff_easy` | Fácil |
| `diff_easy_text` | Para disfrutar sin apuro. |
| `diff_normal` | Normal |
| `diff_normal_text` | Tendrás que aprender los ataques. |
| `diff_hard` | Difícil |
| `diff_hard_text` | Cada error pesa. |
| `pause_title` | Pausa |
| `menu_resume` | Continuar |
| `menu_quit` | Salir al título |
| `opt_controls_keyboard` | Controles de teclado |
| `opt_controls_gamepad` | Controles de mando |
| `opt_left` | Ir a la izquierda |
| `opt_right` | Ir a la derecha |
| `opt_jump` | Saltar |
| `opt_hit` | Golpear |
| `opt_absorb` | Absorber |
| `opt_music` | Música |
| `opt_sfx` | Efectos |
| `opt_reset` | Restablecer |
| `menu_back` | Volver |
| `opt_press_key` | Presiona una tecla (Esc para cancelar) |
| `opt_press_button` | Presiona un botón (Esc para cancelar) |
| `tip_move` | Muévete con {izquierda} y {derecha} |
| `tip_jump` | Salta con {saltar} |
| `tip_absorb` | La tinta frena. Absórbela con {absorber} |
| `tip_hit` | Golpea la mancha con {golpear} |
| `tip_charged` | Con tinta en la pluma, el golpe rompe el doble |
| `checkpoint` | Algo respira al fondo de la sala. |
| `tip_boss` | Espera a que se canse y golpea. |
| `help` | El monstruo pierde fuerza: ahora ataca un poco más lento. |
| `defeat_title` | La tinta te venció |
| `defeat_retry` | Volver a intentar |
| `defeat_change` | Cambiar dificultad |
| `win_title` | La tinta se aquieta |
| `win_text` | La biblioteca vuelve a respirar. |
| `win_again` | Jugar de nuevo |
| `win_menu` | Volver al título |

`tip_boss` se muestra 3000 en el primer intento, al empezar la pelea. `help` solo aparece en Fácil.

## 7. Sala gris de F1-03

Una pantalla fija de 1280 × 720, con formas grises, paredes en `x = 0` y `x = 1280` y suelo en `y = 600`.

| Elemento | Posición | Sirve para probar |
|---|---|---|
| Ratón | `x = 160` | Movimiento y acciones |
| Escalón | 320 a 448, arriba en 510 | Salto de 90 y sus ayudas |
| Charco | 560 a 752 | Freno, absorción y carga; reaparece a los 3000 |
| Hueco | 832 a 972 (140), fondo en 690 | El salto más largo |
| Bloque para golpear | 1088 a 1184, de `y = 360` a 600 | Vida 6 con tres etapas; reaparece 2000 después de romperse; si el ratón ocupa ese espacio, espera a que salga |
| Lectura de estado, arriba a la izquierda | | Vida, carga, animación actual |
| Tecla H (solo en esta sala) | | Daña 1 al ratón, para probar `herido`, `derrota` y reaparición en `x = 160` |

La vida del ratón en esta sala es 5.

Pruebas mínimas: la altura y la distancia medidas del salto, y que cada acción dure lo de la tabla.
