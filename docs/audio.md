# Sonido

Tarea F2-04, tercera versión. La primera (sintetizada en código) recibió 1 de 5 del usuario; la segunda, hecha de nuevo con grabaciones, 4 de 5 ("mucho mejor, creo que todavía puede ser mejor"). Después precisó que lo que menos le convence es **el ambiente y la música**. La tercera tiene un ambiente de biblioteca hundida y música nueva, además del pulido de 25 efectos.

`src/reglas/sounds.ts` (sin Phaser) dice, por evento, qué archivos usa, su volumen y si se repite; `AMBIENCE` y `AMBIENCE_DETAILS` describen el ambiente. `src/reglas/mixer.ts` decide la música y sus niveles, y `src/escenas/SoundScene.ts` lo hace sonar en el juego. **Nadie del equipo puede escucharlos: solo se midieron. El gusto lo decide el usuario.**

## Origen

Todas las grabaciones son CC0 (`docs/licencias.csv`, una fila por archivo y paquete).

- **Efectos y voces:** capas de grabaciones de OpenGameArt: paquetes de rubberduck y artisticdude, páginas de libro (StarNinjas), papel (Luckius), lamentos (qubodup) y rugido (trazzz123). Las campanas, tambores, arpa y metales orquestales son de VSCO 2 CE.
- **Monstruo:** voces de criaturas superpuestas con copias más graves, armónicos para que se oigan en parlantes chicos, gong y bombo.
- **Ambiente común:** una misma reverberación, "biblioteca hundida", calculada en el guion (cola de 2,2 s que pierde agudos).
- **Música al recorrer:** *Underwater Theme II*, de Cleyton Kauffman, tramo de 52,35 s que se repite (desde 2,8 s de la pista).
- **Música de la pelea:** composición propia en `herramientas/sonidos/pelea.mjs`, tocada con las muestras de VSCO 2 CE: 24 compases a 132 por minuto (43,6 s) en re menor. Cellos en corcheas (acentos 3+3+2), contrabajo en cada tiempo, un latido de timbal, trémolo de violines y, desde el segundo tercio, una trompa lejana. Sin platillos ni golpes sueltos, con menos nivel cerca de las voces de los avisos.
- **Ambiente:** agua lenta y burbujas (rubberduck), viento de *Loopable Dungeon Ambience* (JaggedStone) y aire grave calculado, en un bucle de 32 s. Detalles: gotas de *Dripping water loop* (Independent.nu), crujidos de *Tree Creaking* (AntumDeluge), papel (StarNinjas, Luckius), burbujas (rubberduck) y lamentos (qubodup), con eco.
- **Victoria:** fanfarria propia con las mismas muestras.

De lo descargado de OpenGameArt, solo el zip de *Underwater Theme II* trae texto de licencia (CC0, coincide con su página). Para el resto vale la que declara cada página, revisada el 2026-12-26 y, para las pistas de esta ronda, el 2026-12-27; todas declaran solo CC0. No se usaron Kenney, "Underwater Ambient Pad" ni puertas derivadas de freesound.

La página de escucha ofrece además estas opciones, que **no están en el juego ni en el repositorio** (por eso no figuran en `docs/licencias.csv`); todas CC0, revisadas el 2026-12-27:

| Opción | Pista | Autor |
|---|---|---|
| Recorrer B | [Ruined City Theme](https://opengameart.org/content/ruined-city-theme) (su zip trae texto CC0) | Cleyton Kauffman |
| Recorrer C | [Crystal Cave](https://opengameart.org/content/crystal-cave-song18) | cynicmusic |
| La que sonaba antes en la pelea | [Epic Boss Battle](https://opengameart.org/content/boss-battle-music) | Juhani Junkala (SubspaceAudio) |
| Pelea B | [Epic Endgame Cinematic](https://opengameart.org/content/epic-endgame-cinematic) | cynicmusic |
| Pelea C | [Sinister Boss Appears](https://opengameart.org/content/sinister-boss-appears) | cynicmusic |

Si el usuario elige una de ellas: en `herramientas/sonidos/musica.mjs`, cambiar la clave de `explore` o `boss`, mover su paquete a las fuentes del juego (`recent` en `crear.mjs`), regenerar y actualizar `loop.end` en `sounds.ts`.

## Eventos

"Pico" es el pico real en dBFS y "Sonoridad" en LUFS (integrada en la música, momentánea máxima en los efectos; mediana si hay variaciones), antes del volumen. Medido con FFmpeg sobre los OGG.

| Evento | Archivo | Volumen | Bucle | Duración | Pico | Sonoridad |
|---|---|---|---|---|---|---|
| `music_explore` | `musica-explorar.ogg` | 0,65 | Sí | 53,36 s | −5,8 | −18,0 |
| `music_boss` | `musica-pelea.ogg` | 0,90 | Sí | 44,64 s | −5,7 | −18,0 |
| `ui_move` | `menu-mover-1` a `-2.ogg` | 0,75 | No | 0,24 s | −0,7 | −16,6 |
| `ui_confirm` | `menu-elegir.ogg` | 0,50 | No | 0,81 s | −1,2 | −13,0 |
| `ui_back` | `menu-volver.ogg` | 0,31 | No | 0,71 s | −1,2 | −9,9 |
| `mouse_step` | `raton-paso-1` a `-5.ogg` | 0,75 | No | 0,24 s | −1,4 | −24,4 |
| `mouse_jump` | `raton-salto-1` a `-3.ogg` | 0,62 | No | 0,37 s | −0,7 | −18,8 |
| `mouse_land` | `raton-caida-1` a `-3.ogg` | 0,68 | No | 0,42 s | −1,4 | −19,9 |
| `mouse_swing` | `raton-golpe-1` a `-3.ogg` | 1,00 | No | 0,40 s | −0,8 | −18,6 |
| `mouse_swing_charged` | `raton-golpe-cargado-1` a `-2.ogg` | 0,98 | No | 0,96 s | −1,3 | −15,8 |
| `mouse_hurt` | `raton-dano-1` a `-3.ogg` | 1,00 | No | 0,51 s | −1,0 | −15,1 |
| `mouse_defeat` | `raton-derrota.ogg` | 0,70 | No | 2,11 s | −0,6 | −11,9 |
| `puddle_enter` | `charco.ogg` | 0,85 | No | 0,66 s | −1,4 | −19,6 |
| `absorb_start` | `absorber-inicio.ogg` | 0,66 | No | 0,67 s | −1,2 | −15,4 |
| `absorb_done` | `absorber-listo.ogg` | 0,61 | No | 1,21 s | −1,2 | −12,7 |
| `blot_hit` | `mancha-golpe-1` a `-3.ogg` | 1,00 | No | 0,45 s | −0,9 | −15,1 |
| `blot_break` | `mancha-rota.ogg` | 1,00 | No | 1,31 s | −1,2 | −16,2 |
| `checkpoint` | `tintero.ogg` | 0,52 | No | 2,41 s | −1,3 | −10,4 |
| `arena_close` | `sala-cierra.ogg` | 1,00 | No | 2,30 s | −0,8 | −14,1 |
| `boss_appear` | `monstruo-aparece.ogg` | 1,00 | No | 3,60 s | −0,9 | −11,4 |
| `boss_warn_1` | `aviso-manotazo.ogg` | 1,00 | No | 0,88 s | −1,2 | −10,8 |
| `boss_warn_2` | `aviso-gota.ogg` | 1,00 | No | 1,17 s | −1,2 | −10,9 |
| `boss_warn_3` | `aviso-ola.ogg` | 1,00 | No | 0,73 s | −1,1 | −10,0 |
| `boss_slam` | `manotazo-1` a `-2.ogg` | 1,00 | No | 1,20 s | −0,9 | −13,4 |
| `boss_drop_launch` | `gota-sale.ogg` | 1,00 | No | 0,70 s | −1,2 | −15,6 |
| `boss_drop_land` | `gota-cae-1` a `-2.ogg` | 1,00 | No | 0,91 s | −0,7 | −15,0 |
| `boss_wave` | `ola.ogg` | 0,99 | No | 1,61 s | −1,0 | −14,9 |
| `boss_tired` | `cansado.ogg` | 0,66 | No | 1,71 s | −1,2 | −11,4 |
| `boss_hurt` | `monstruo-herido-1` a `-3.ogg` | 0,90 | No | 0,96 s | −0,5 | −12,1 |
| `boss_block` | `rebote-1` a `-2.ogg` | 0,92 | No | 0,61 s | −0,9 | −14,3 |
| `boss_phase_2` | `monstruo-fase-2.ogg` | 1,00 | No | 3,20 s | −1,1 | −11,2 |
| `boss_defeat` | `monstruo-derrota.ogg` | 1,00 | No | 4,83 s | −1,0 | −11,3 |
| `victory` | `victoria.ogg` | 0,78 | No | 4,21 s | −1,3 | −10,9 |

## Ambiente (nuevo)

No son eventos de `docs/diseno.md`, sección 5, y ese documento no se tocó. **Para F2-05:** conectarlos con estos nombres; si el diseño debe listarlos, lo decide `disenador-juego`.

| Nombre | Archivo | Volumen | Peso al azar | Duración | Pico | Sonoridad |
|---|---|---|---|---|---|---|
| `AMBIENCE.bed` | `ambiente-biblioteca.ogg` | 0,60 | Siempre, en bucle | 33,00 s | −11,6 | −25,3 |
| `ambient_drip` | `ambiente-gota-1` a `-4.ogg` | 1,00 | 5 | 1,1 a 1,4 s | −4,2 | −22 |
| `ambient_creak` | `ambiente-crujido-1` a `-3.ogg` | 1,00 | 2 | 1,9 a 3,0 s | −5,6 | −24 |
| `ambient_paper` | `ambiente-papel-1` a `-3.ogg` | 0,90 | 2 | 1,5 s | −4,7 | −25 |
| `ambient_bubbles` | `ambiente-burbujas-1` a `-2.ogg` | 0,90 | 2 | 2,7 a 2,8 s | −8,0 | −24 |
| `ambient_moan` | `ambiente-lamento-1` a `-2.ogg` | 1,00 | 1 | 3,4 a 5,0 s | −7,7 | −24 |

Entre un detalle y el siguiente pasan de 2,2 a 6,5 s; cada uno suena en un punto al azar entre izquierda y derecha (hasta 0,7). Usan el volumen de "Efectos". Con los ajustes iniciales, el fondo queda unos 7 dB por debajo de la música de recorrer. Con un corte en 300 Hz (parlantes chicos) pierde 2,4 dB.

- "Música" y "Efectos" van de 0 a 10 y empiezan en 7 y 8 (`DEFAULT_VOLUMES`).
- Ganancia final = volumen de la tabla × `HEADROOM` (0,65) × ajuste / 10 (`gain(id, ajuste)`).
- **La música y el fondo bajan en los avisos** (`MUSIC_DUCK`): mientras suenan los tres avisos, la aparición o el enfurecimiento del monstruo, quedan en 0,75 de su ganancia (unos 2,5 dB menos). Bajan en 120 ms y vuelven en 900 ms al terminar el sonido.
- **En la pelea varios efectos suenan más bajo** (`FIGHT_LEVELS` en `sounds.ts`, de 0,45 a 0,80 de su ganancia): pasos, salto, golpes, charcos, absorber y los sonidos del monstruo que no avisan. Fuera de la pelea no cambian. Los avisos, la aparición, el enfurecimiento, la derrota y la victoria quedan enteros. Durante la pelea no suenan los detalles del ambiente.
- Cuánto superan los avisos al momento más fuerte de la música de la pelea, con 7 y 8, en dB (LUFS momentáneos) y **antes** de bajar la música:

| Aviso | Sin corte | Con corte en 300 Hz |
|---|---|---|
| Manotazo | 6,2 | 9,8 |
| Gota | 6,2 | 10,9 |
| Ola | 7,1 | 11,6 |

- Mezclas de la página, generadas en Chrome, 25 veces cada una (las variaciones son al azar). Pico mayor:

| Mezcla | Ajustes 7 y 8 | Ajustes 10 y 10 |
|---|---|---|
| Recorrido (30 s) | −2,1 dBFS, sin recorte | 0,0 dBFS, sin recorte |
| Pelea (24 s), versión anterior de la mezcla | −2,3 dBFS, sin recorte | −0,2 dBFS, sin recorte |

- Varios sonidos fuertes a la vez con los volúmenes en 10, fuera de esas mezclas, podrían pasar el máximo en algún instante. Con 10 y 10 ya casi no queda margen.
- **Parlantes chicos:** con un corte en 300 Hz, la aparición del monstruo pierde 3,9 dB (antes 8,6), su derrota 3,4 (antes 5,7), el enfurecimiento 2,6 (antes 4,1) y el aviso de manotazo 2,4 (antes 6,7).
- **Variaciones:** los cinco pasos quedan a 0,7 dB entre sí (antes 5,5).
- **Bucles:** cada archivo lleva medio segundo del bucle antes y después, y lo que sigue al tramo se funde con su inicio. Salto en la unión, medido con FFmpeg: 0,025 al recorrer, 0,014 en la pelea y 0,018 en el fondo, menor que los saltos grandes de cada señal (0,046, 0,036 y 0,022). Que la unión no se note musicalmente hay que oírlo.

## Qué cambió en la tercera versión

| Sonido | Cambio |
|---|---|
| Ambiente | Nuevo: fondo en bucle y 14 detalles sueltos |
| Música al recorrer | *Underwater Theme II* en lugar de *Aquaria* |
| Música de la pelea | *Epic Boss Battle* en lugar de la composición propia; volumen 0,65 |
| Aviso de manotazo | Dos trombones a un semitono que crecen hasta el golpe, crujido de madera, más densidad y armónicos medios |
| Aviso de gota | Más densidad: suena más alto, mismo dibujo de burbujas |
| Aviso de ola | Una trompa en cada uno de los tres golpes, el último más agudo, y tambor de freno |
| Monstruo aparece, se enfurece y cae | Copia saturada del cuerpo grave entre 450 y 3.000 Hz (`presence`, en `dsp.mjs`) |
| Manotazo | Astillas de madera y armónicos medios |
| Sale la gota | Más densa y con medios: antes quedaba cerca del nivel de la música |
| Golpe con la pluma | Gota de tinta que salta al final y sonido más denso |
| Golpe a la mancha | Las tres variaciones igualadas y con más medios |
| Pasos | Menos golpe grave, más papel y tela, igualados y más altos (volumen 0,75) |
| Caída | Toque de madera y armónicos medios |
| Pasar de opción | Se añade una nota corta de arpa y sube el volumen (0,75) |

## Cómo conectarlo (F2-05)

Hecho en `src/escenas/SoundScene.ts`; queda como descripción de cómo suena. Diferencias: `music_boss` usa los niveles de arriba y se corta en 400 ms (como en las mezclas de la página de escucha), el fondo cambia de nivel en 1500 ms y los sonidos que solo se oyen en la sala final (`isFightSound`) se piden al empezar a jugar, no al abrir la página.

1. **Carga.** Para cada nombre de `files`: `this.load.audio(nombre, soundPath(nombre))`.
2. **Variaciones.** Antes de tocar, `pickFile(id, anterior, Math.random)`: no repite el archivo recién usado. Guardar el último de cada evento.
3. **Bucles.** No usar `loop: true` sobre el archivo entero. `sound.addMarker({ name: 'bucle', start, duration: end - start, config: { loop: true } })` y `sound.play('bucle', { volume })`, con `start` y `end` de `loop`. Así lo programa Phaser 4.3 sin corte; no se probó dentro del juego.
4. **Desbloqueo del navegador.** No suena nada hasta la primera tecla o clic. Si `this.sound.locked`, empezar la música en `this.sound.once(Phaser.Sound.Events.UNLOCKED, ...)`. Un botón de mando no siempre cuenta como gesto: probarlo.
5. **Pasos.** `mouse_step` dos veces por ciclo de `correr` (cada 250 ms), solo en el suelo.
6. **Ambiente.** El fondo (`AMBIENCE.bed`) empieza con `music_explore`, se repite con marcador como la música y sobrevive a los cambios de escena; **sigue sonando en la sala silenciosa** y durante la pelea baja a `AMBIENCE.bossBedLevel` (0,35). Ganancia: `ambienceGain(volumen, ajusteDeEfectos)`. Para los detalles, `nextDetail(archivoAnterior, Math.random)` da archivo, espera y posición: programar con el reloj de Phaser y tocar con `{ volume: ambienceGain(AMBIENCE_DETAILS[id].volume, ajuste), pan }`. Cargar también estos archivos. El fondo se pausa con el resto y baja con `MUSIC_DUCK`.
7. **Música.** Una sola instancia que sobreviva a cambios de escena. Al entrar en `x = 7680`, `music_explore` baja a 0 en `MUSIC_FADE_MS` (1500) y se detiene. `music_explore` suena desde el título. `music_boss` empieza al cerrarse la sala (`x = 9040`) y se detiene al morir y con `boss_defeat`. Al reintentar no suena música: el ratón reaparece en la sala silenciosa y `music_boss` vuelve a empezar cuando la sala se cierra otra vez. Tras `victory` hay silencio; con "Jugar de nuevo", "Volver al título" o "Salir al título" empieza otra vez `music_explore`. Entre ambas hay silencio. Al cambiar el ajuste de volumen, actualizar la que suena.
8. **Bajar la música.** Al tocar un sonido de `MUSIC_DUCK.sounds`, llevar la música a `gain('music_boss', ajuste) × MUSIC_DUCK.level` en `attackMs`, y devolverla en `releaseMs` cuando el sonido termina o se detiene. Si llegan dos seguidos, manda el último.
9. **Cortar sonidos.** Detener `absorb_start` si se anula la absorción, y los `boss_warn_*` si el monstruo cae durante el aviso. Los avisos duran como máximo el aviso de Difícil; en otros modos terminan antes que la animación.
10. **Pausa.** Pausar todo (`this.sound.pauseAll()`), menos los sonidos de menú.
11. **HTML único.** `herramientas/archivo.mjs` ya incrusta los `.ogg` de `public/` (suma cerca de 2,1 MB a ese archivo). Comprobar que el cargador de Phaser los lee desde `embeddedFiles`; no se probó.
12. **Safari anterior a 18.4** no reproduce Opus en OGG: el juego quedaría sin sonido y debe seguir sin error.

## Peso y recodificación

`public/audio/` pesa **1.572.685 bytes** en 69 archivos (música 842.459; ambiente 294.000; efectos 426.364). La música bajó de 96 a 68 kbit/s para hacer sitio al ambiente. El presupuesto de trabajo es 1,65 MB y lo comprueba una prueba.

Los sonidos de la sala final se cargan después del título. El límite de la primera carga es 8.000.000 bytes (`pruebas/smoke.spec.ts`). Medido con el sonido: 6,77 MB; con la biblioteca (PR 9), 7,18 MB.

```
node herramientas/sonidos/crear.mjs                 # calidad normal (1,57 MB)
node herramientas/sonidos/crear.mjs --peso 900000   # más comprimido
```

Necesita FFmpeg con libopus, curl y unzip. Descarga las fuentes a una carpeta temporal fuera del repositorio (`SONIDOS_CACHE` la cambia), comprueba su huella SHA-256 y reescribe `public/audio/` y sus filas de licencias. Mismas fuentes y mismo FFmpeg dan los mismos archivos.

## Página para escuchar

Tras `crear.mjs`, `node herramientas/sonidos.mjs` genera `archivo/sonidos.html`, que abre con doble clic y usa los archivos y volúmenes del juego. Arriba van las mezclas, el ambiente y las opciones de música; "Prefiero esta" hace que las mezclas usen la elegida y la anota en el texto para copiar. Marca lo que cambió desde la versión calificada y deja escuchar cómo sonaba antes (lo lee del historial de git, commit `a882a2d`).
