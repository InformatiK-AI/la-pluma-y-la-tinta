# Sonido

Tarea F2-04, segunda versión. La primera (música y efectos sintetizados en código) recibió 1 de 5 del usuario: sonaba básica, no como un juego de estudio. Todo se hizo de nuevo a partir de grabaciones.

`src/reglas/sounds.ts` (sin Phaser) dice, por evento, qué archivos usa, su volumen y si se repite. F2-05 los conecta. **Nadie del equipo puede escucharlos: solo se midieron. El gusto lo decide el usuario.**

## Origen

Todas las grabaciones son CC0 (`docs/licencias.csv`, una fila por archivo y paquete).

- **Efectos y voces:** capas de grabaciones de OpenGameArt: paquetes de rubberduck y artisticdude, páginas de libro (StarNinjas), papel (Luckius), lamentos (qubodup) y rugido (trazzz123). Las campanas, tambores, arpa y metales orquestales son de VSCO 2 CE.
- **Monstruo:** voces de criaturas superpuestas con copias más graves, armónicos para que se oigan en parlantes chicos, gong y bombo.
- **Ambiente común:** una misma reverberación, "biblioteca hundida", calculada en el guion (cola de 2,2 s que pierde agudos).
- **Música al recorrer:** *Aquaria*, de cynicmusic, entera (43,96 s), con gotas y páginas muy lejanas.
- **Música de la pelea:** composición propia de 20 compases (re menor, 108 por minuto, 44,4 s): cuerdas graves en corcheas, timbales, bombo, trombones, trompas y violines en trémolo, con muestras de [VSCO 2 CE](https://github.com/sgossner/VSCO-2-CE) (CC0 según su archivo `LICENSE`). Es la única fuente fuera de OpenGameArt.
- **Victoria:** fanfarria propia con las mismas muestras.

Los archivos descargados de OpenGameArt no traen texto de licencia: vale la que declara cada página, revisada el 2026-12-26. No se usaron Kenney, "Underwater Ambient Pad" ni puertas derivadas de freesound.

La página de escucha ofrece además otra opción para cada música, que no está en el juego: *Determined Pursuit* (Emma_MA) para la pelea y *Dark Shrine* (yd, qubodup) para recorrer, ambas CC0.

## Eventos

"Pico" es el pico real en dBFS y "Sonoridad" en LUFS (integrada en la música, momentánea máxima en los efectos; mediana si hay variaciones), antes del volumen. Medido con FFmpeg sobre los OGG.

| Evento | Archivo | Volumen | Bucle | Duración | Pico | Sonoridad |
|---|---|---|---|---|---|---|
| `music_explore` | `musica-explorar.ogg` | 0,65 | Sí | 44,97 s | −6,8 | −18,0 |
| `music_boss` | `musica-pelea.ogg` | 0,75 | Sí | 45,45 s | −5,0 | −18,0 |
| `ui_move` | `menu-mover-1` a `-2.ogg` | 0,63 | No | 0,17 s | −1,1 | −21,1 |
| `ui_confirm` | `menu-elegir.ogg` | 0,50 | No | 0,81 s | −1,2 | −13,0 |
| `ui_back` | `menu-volver.ogg` | 0,31 | No | 0,71 s | −1,2 | −9,9 |
| `mouse_step` | `raton-paso-1` a `-5.ogg` | 0,49 | No | 0,25 s | −1,3 | −24,8 |
| `mouse_jump` | `raton-salto-1` a `-3.ogg` | 0,62 | No | 0,37 s | −0,7 | −18,8 |
| `mouse_land` | `raton-caida-1` a `-3.ogg` | 0,68 | No | 0,43 s | −1,3 | −18,6 |
| `mouse_swing` | `raton-golpe-1` a `-3.ogg` | 1,00 | No | 0,39 s | −0,8 | −20,2 |
| `mouse_swing_charged` | `raton-golpe-cargado-1` a `-2.ogg` | 0,98 | No | 0,96 s | −1,3 | −15,8 |
| `mouse_hurt` | `raton-dano-1` a `-3.ogg` | 1,00 | No | 0,51 s | −1,0 | −15,1 |
| `mouse_defeat` | `raton-derrota.ogg` | 0,70 | No | 2,11 s | −0,6 | −11,9 |
| `puddle_enter` | `charco.ogg` | 0,85 | No | 0,66 s | −1,4 | −19,6 |
| `absorb_start` | `absorber-inicio.ogg` | 0,66 | No | 0,67 s | −1,2 | −15,4 |
| `absorb_done` | `absorber-listo.ogg` | 0,61 | No | 1,21 s | −1,2 | −12,7 |
| `blot_hit` | `mancha-golpe-1` a `-3.ogg` | 1,00 | No | 0,46 s | −1,1 | −16,5 |
| `blot_break` | `mancha-rota.ogg` | 1,00 | No | 1,31 s | −1,2 | −16,2 |
| `checkpoint` | `tintero.ogg` | 0,52 | No | 2,41 s | −1,3 | −10,4 |
| `arena_close` | `sala-cierra.ogg` | 1,00 | No | 2,30 s | −0,8 | −14,1 |
| `boss_appear` | `monstruo-aparece.ogg` | 1,00 | No | 3,61 s | −1,1 | −11,2 |
| `boss_warn_1` | `aviso-manotazo.ogg` | 0,98 | No | 0,89 s | −1,3 | −11,8 |
| `boss_warn_2` | `aviso-gota.ogg` | 0,99 | No | 1,18 s | −1,2 | −12,4 |
| `boss_warn_3` | `aviso-ola.ogg` | 1,00 | No | 0,74 s | −1,1 | −14,7 |
| `boss_slam` | `manotazo-1` a `-2.ogg` | 1,00 | No | 1,21 s | −1,3 | −13,4 |
| `boss_drop_launch` | `gota-sale.ogg` | 1,00 | No | 0,71 s | −1,0 | −18,5 |
| `boss_drop_land` | `gota-cae-1` a `-2.ogg` | 1,00 | No | 0,91 s | −0,7 | −15,0 |
| `boss_wave` | `ola.ogg` | 0,99 | No | 1,61 s | −1,0 | −14,9 |
| `boss_tired` | `cansado.ogg` | 0,66 | No | 1,71 s | −1,2 | −11,4 |
| `boss_hurt` | `monstruo-herido-1` a `-3.ogg` | 0,90 | No | 0,96 s | −0,5 | −12,1 |
| `boss_block` | `rebote-1` a `-2.ogg` | 0,92 | No | 0,61 s | −0,9 | −14,3 |
| `boss_phase_2` | `monstruo-fase-2.ogg` | 1,00 | No | 3,21 s | −0,9 | −11,0 |
| `boss_defeat` | `monstruo-derrota.ogg` | 1,00 | No | 4,74 s | −1,4 | −11,0 |
| `victory` | `victoria.ogg` | 0,78 | No | 4,21 s | −1,3 | −10,9 |

## Mezcla

- "Música" y "Efectos" van de 0 a 10 y empiezan en 7 y 8 (`DEFAULT_VOLUMES`).
- Ganancia final = volumen de la tabla × `HEADROOM` (0,65) × ajuste / 10 (`gain(id, ajuste)`).
- Mezclas de la página, generadas en Chrome:

| Mezcla | Ajustes 7 y 8 | Ajustes 10 y 10 |
|---|---|---|
| Recorrido (17,5 s) | pico −5,6 dBFS, −21,9 LUFS | pico −3,5 dBFS, −19,5 LUFS |
| Pelea (24 s) | pico −3,4 dBFS, −16,4 LUFS | pico −0,3 dBFS, −14,4 LUFS |

- Varios sonidos fuertes a la vez con los volúmenes en 10 podrían pasar el máximo en algún instante.
- **Parlantes chicos:** parte de la energía sobre 150 Hz: música al recorrer 79 %, pelea 72 %, aparición del monstruo 64 %. Lo más grave se pierde en un portátil, pero queda contenido audible.
- **Bucles:** cada archivo de música lleva medio segundo del bucle antes y después. Decodificados en Chrome, el salto en la unión (0,025 o menos) es menor que los saltos normales de la propia música, y lo que sigue al inicio coincide con lo que sigue al final (diferencia de −16 a −23 dB, propia de la compresión).

## Cómo conectarlo (F2-05)

1. **Carga.** Para cada nombre de `files`: `this.load.audio(nombre, soundPath(nombre))`.
2. **Variaciones.** Antes de tocar, `pickFile(id, anterior, Math.random)`: no repite el archivo recién usado. Guardar el último de cada evento.
3. **Bucles.** No usar `loop: true` sobre el archivo entero. `sound.addMarker({ name: 'bucle', start, duration: end - start, config: { loop: true } })` y `sound.play('bucle', { volume })`, con `start` y `end` de `loop`. Así lo programa Phaser 4.3 sin corte; no se probó dentro del juego.
4. **Desbloqueo del navegador.** No suena nada hasta la primera tecla o clic. Si `this.sound.locked`, empezar la música en `this.sound.once(Phaser.Sound.Events.UNLOCKED, ...)`. Un botón de mando no siempre cuenta como gesto: probarlo.
5. **Pasos.** `mouse_step` dos veces por ciclo de `correr` (cada 250 ms), solo en el suelo.
6. **Música.** Una sola instancia que sobreviva a cambios de escena. Al entrar en `x = 7680`, `music_explore` baja a 0 en `MUSIC_FADE_MS` (1500) y se detiene. `music_explore` suena desde el título. `music_boss` empieza al cerrarse la sala (`x = 9040`) y se detiene al morir y con `boss_defeat`. Al reintentar no suena música: el ratón reaparece en la sala silenciosa y `music_boss` vuelve a empezar cuando la sala se cierra otra vez. Tras `victory` hay silencio; con "Jugar de nuevo", "Volver al título" o "Salir al título" empieza otra vez `music_explore`. Entre ambas hay silencio. Al cambiar el ajuste de volumen, actualizar la que suena.
7. **Cortar sonidos.** Detener `absorb_start` si se anula la absorción, y los `boss_warn_*` si el monstruo cae durante el aviso. Los avisos duran como máximo el aviso de Difícil; en otros modos terminan antes que la animación.
8. **Pausa.** Pausar todo (`this.sound.pauseAll()`), menos los sonidos de menú.
9. **HTML único.** `herramientas/archivo.mjs` ya incrusta los `.ogg` de `public/` (suma cerca de 2,1 MB a ese archivo). Comprobar que el cargador de Phaser los lee desde `embeddedFiles`; no se probó.
10. **Safari anterior a 18.4** no reproduce Opus en OGG: el juego quedaría sin sonido y debe seguir sin error.

## Peso y recodificación

`public/audio/` pesa **1.556.781 bytes** en 54 archivos (música 1.134.794; efectos 421.987). El presupuesto de trabajo es 1,8 MB y lo comprueba una prueba.

El juego, con el monstruo y sin audio, mide unos 5,86 MB. El límite de la primera carga es 8.000.000 bytes (`pruebas/smoke.spec.ts`; el usuario lo subió de 6 MB el 2026-12-26). La biblioteca (F2-03, en otra rama) suma unos 0,41 MB; con ella y este audio quedaría cerca de 7,83 MB.

```
node herramientas/sonidos/crear.mjs                 # 1,8 MB como máximo
node herramientas/sonidos/crear.mjs --peso 900000   # más comprimido
node herramientas/sonidos/crear.mjs --peso 140000   # lo que cabe hoy
```

Necesita FFmpeg con libopus, curl y unzip. Descarga las fuentes a una carpeta temporal fuera del repositorio (`SONIDOS_CACHE` la cambia), comprueba su huella SHA-256 y reescribe `public/audio/` y sus filas de licencias. Mismas fuentes y mismo FFmpeg dan los mismos archivos.

**A 140 KB** (probado: 123.543 bytes, mismos 54 archivos): música mono a 7 kbit/s y efectos a 6 kbit/s. Se pierde casi todo lo que está sobre 4 kHz (el golpe de pluma baja de 14 kHz a 4 kHz de ancho), el estéreo y la definición de la orquesta; sonaría como una llamada telefónica. La página trae tres ejemplos para juzgarlo.

## Página para escuchar

Tras `crear.mjs`, `node herramientas/sonidos.mjs` genera `archivo/sonidos.html`, que abre con doble clic y usa los archivos y volúmenes del juego.
