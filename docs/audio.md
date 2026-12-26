# Sonido

Tarea F2-04. Los sonidos se definen en `src/reglas/sounds.ts` (sin Phaser): por evento, cómo se hace, su volumen y si se repite. F2-05 los conecta. **Nadie del equipo puede escucharlos: solo se midieron. El gusto lo decide el usuario.**

## Origen

- **Música:** dos bucles originales, compuestos y sintetizados en `src/reglas/music.ts`. No pesan como archivo.
- **Efectos:** recetas de ZzFX propias, en `sounds.ts`.
- **Monstruo** (aparece, fase 2, herido, derrota): cuatro OGG (Opus mono, 24 kbit/s) hechos a partir de sonidos CC0 de OpenGameArt, más graves y con eco. Ver `docs/licencias.csv`.

No se usó *Aquaria* ni otra música externa: un bucle de 30 s en OGG no cabía en el límite de 6 MB.

## Eventos

"Pico" y "Sonoridad" (LUFS) son del sonido antes de aplicar el volumen: integrada en los bucles y momentánea máxima en los efectos.

| Evento | Archivo o receta | Volumen | Bucle | Duración | Pico | Sonoridad |
|---|---|---|---|---|---|---|
| `music_explore` | código, `music.ts` ('explore') | 0,48 | Sí | 32,0 s | -0,9 | -14,5 |
| `music_boss` | código, `music.ts` ('boss') | 0,87 | Sí | 19,2 s | -0,9 | -17,7 |
| `ui_move` | código, ZzFX | 0,66 | No | 40 ms | -0,9 | -22,4 |
| `ui_confirm` | código, ZzFX | 0,5 | No | 300 ms | -0,9 | -13,1 |
| `ui_back` | código, ZzFX | 0,45 | No | 245 ms | -0,9 | -13,2 |
| `mouse_step` | código, ZzFX | 0,55 | No | 45 ms | -0,9 | -26,8 |
| `mouse_jump` | código, ZzFX | 0,48 | No | 140 ms | -0,9 | -15,6 |
| `mouse_land` | código, ZzFX | 0,64 | No | 90 ms | -0,9 | -21,2 |
| `mouse_swing` | código, ZzFX | 0,73 | No | 130 ms | -0,9 | -16,3 |
| `mouse_swing_charged` | código, ZzFX | 0,8 | No | 290 ms | -0,9 | -13,1 |
| `mouse_hurt` | código, ZzFX | 1 | No | 190 ms | -0,9 | -19,4 |
| `mouse_defeat` | código, ZzFX | 0,53 | No | 1190 ms | -0,9 | -8,6 |
| `puddle_enter` | código, ZzFX | 0,56 | No | 200 ms | -0,9 | -16,0 |
| `absorb_start` | código, ZzFX | 0,32 | No | 600 ms | -0,9 | -9,2 |
| `absorb_done` | código, ZzFX | 0,58 | No | 540 ms | -0,9 | -10,4 |
| `blot_hit` | código, ZzFX | 1 | No | 140 ms | -0,9 | -18,9 |
| `blot_break` | código, ZzFX | 0,99 | No | 410 ms | -0,9 | -14,0 |
| `checkpoint` | código, ZzFX | 0,43 | No | 1330 ms | -0,9 | -9,7 |
| `arena_close` | código, ZzFX | 1 | No | 1030 ms | -0,9 | -18,8 |
| `boss_appear` | `public/audio/monstruo-aparece.ogg` | 1 | No | 2086 ms | -1,6 | -16,5 |
| `boss_warn_1` | código, ZzFX | 1 | No | 890 ms | -0,9 | -14,2 |
| `boss_warn_2` | código, ZzFX | 0,92 | No | 1100 ms | -0,9 | -12,3 |
| `boss_warn_3` | código, ZzFX | 0,64 | No | 665 ms | -0,9 | -9,2 |
| `boss_slam` | código, ZzFX | 1 | No | 380 ms | -0,9 | -18,1 |
| `boss_drop_launch` | código, ZzFX | 0,55 | No | 310 ms | -0,9 | -11,8 |
| `boss_drop_land` | código, ZzFX | 1 | No | 310 ms | -0,9 | -15,8 |
| `boss_wave` | código, ZzFX | 0,72 | No | 1100 ms | -0,9 | -13,2 |
| `boss_tired` | código, ZzFX | 0,82 | No | 740 ms | -0,9 | -13,3 |
| `boss_hurt` | `public/audio/monstruo-herido.ogg` | 0,75 | No | 743 ms | -1,1 | -11,6 |
| `boss_block` | código, ZzFX | 0,88 | No | 160 ms | -0,9 | -17,0 |
| `boss_phase_2` | `public/audio/monstruo-fase-2.ogg` | 1 | No | 1874 ms | -1,7 | -14,4 |
| `boss_defeat` | `public/audio/monstruo-derrota.ogg` | 1 | No | 2352 ms | -1,5 | -13,8 |
| `victory` | código, ZzFX | 0,78 | No | 2480 ms | -0,9 | -10,9 |

## Mezcla

- "Música" y "Efectos" van de 0 a 10 y empiezan en 7 y 8 (`DEFAULT_VOLUMES`).
- Ganancia final = volumen de la tabla × ajuste / 10 (`gain(id, ajuste)`).
- Mezcla de prueba con esos ajustes, medida con FFmpeg: recorrido (16 s) pico −0,6 dBFS y −20,8 LUFS; pelea (20 s) pico −1,7 dBFS y −18,3 LUFS. No satura, con poco margen en el recorrido.

## Cómo conectarlo (F2-05)

1. **Carga de archivos.** Para cada sonido con `source.kind === 'file'`: `this.load.audio(id, source.path)`.
2. **Sonidos en código.** `render(id, build)` devuelve las muestras y su frecuencia, con `build = (...p) => ZZFX.buildSamples(...p)` de `zzfx`. Copiarlas a un `AudioBuffer` creado con el contexto de `this.sound` y guardarlo con `this.cache.audio.add(id, buffer)`. Después `this.sound.add(id)` sirve igual que con un archivo. No usar `zzfx()` para tocar: se saltaría los volúmenes. Requiere Web Audio (el modo normal de Phaser).
3. **Tiempo de preparación.** Generar todo toma cerca de 2 s en la nube, casi todo la música. Hacerlo después de mostrar el título y repartido en varios cuadros, o el juego se congela ese tiempo.
4. **`zzfx` al importarse** crea un segundo `AudioContext` que no se usa. Chrome puede avisarlo en consola; comprobar que la prueba de humo no lo trate como error.
5. **Desbloqueo del navegador.** No suena nada hasta la primera tecla o clic. Si `this.sound.locked`, empezar la música en `this.sound.once(Phaser.Sound.Events.UNLOCKED, ...)`. Un botón de mando no siempre cuenta como gesto: probarlo.
6. **Pasos.** `mouse_step` dos veces por ciclo de `correr` (cada 250 ms), solo en el suelo.
7. **Música.** `play({ loop: true, volume: gain(id, ajuste) })`, una sola instancia que sobreviva a cambios de escena. Al entrar en `x = 7680`, `music_explore` baja a 0 en `MUSIC_FADE_MS` (1500) y se detiene. `music_boss` empieza al cerrarse la sala. Se detiene al morir (vuelve al reintentar) y con `boss_defeat`. No hay cruce: entre ambas hay silencio. Al cambiar el ajuste de volumen, actualizar la que suena.
8. **Cortar sonidos.** Detener `absorb_start` si se anula la absorción, y los `boss_warn_*` si el monstruo cae durante el aviso. Los avisos duran como máximo el aviso de Difícil; en otros modos terminan antes que la animación.
9. **Pausa.** Pausar todo (`this.sound.pauseAll()`), menos los sonidos de menú.
10. **HTML único.** `herramientas/archivo.mjs` ya incrusta los `.ogg` de `public/`. Comprobar que el cargador de Phaser los lee desde `embeddedFiles` como hace con las imágenes; no se probó.

## Peso

| Parte | Bytes |
|---|---|
| Cuatro OGG de `public/audio/` | 20.788 |
| Código de sonido con ZzFX, minificado (estimado con un empaquetado aparte) | cerca de 18.000 |

Con el monstruo de F2-01 la primera carga quedaría cerca de 5,97 MB de un máximo de 6.000.000 bytes (`pruebas/smoke.spec.ts`). Queda muy poco para el resto, en especial para el arte de F2-03.

## Página para escuchar

`node herramientas/sonidos.mjs` genera `archivo/sonidos.html`, que abre con doble clic y usa el mismo código que el juego.
