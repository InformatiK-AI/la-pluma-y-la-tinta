# Contrato técnico

Permite que arte, código y audio avancen a la vez. Los números son supuestos iniciales y se corrigen en la fase 1. Un cambio lo aprueba `disenador-juego`, se anota al final y se copia a `src/reglas/contract.ts`.

## Imagen

| Tema | Valor |
|---|---|
| Pantalla | 1280 × 720, escalada sin deformar |
| Cuadro del ratón | 192 × 192 píxeles, origen entre los pies, mirando a la derecha |
| Cuadro del monstruo | 512 × 512 píxeles, mismo origen |
| Hojas | `public/arte/<nombre>.webp` (WebP sin pérdida) y `public/arte/<nombre>.json`, en formato atlas de Phaser. Si no caben en una textura de 4096 × 4096, se usa el formato multiatlas, con páginas adicionales `<nombre>-2.webp`, `<nombre>-3.webp` y así, y un solo `.json` |
| Nombre de cada cuadro | `<animacion>_<numero>`, con dos cifras desde `00` |
| Efectos que dibuja el motor | Trazo de tinta de los golpes y brillo de la pluma cargada; no van en las hojas. Sin animaciones de aterrizaje ni de carga |

**Ratón:** `quieto`, `correr`, `saltar`, `caer`, `golpe`, `golpe_cargado`, `absorber`, `herido`, `derrota`.

**Monstruo:** `quieto`, `aviso_1`, `aviso_2`, `aviso_3`, `ataque_1`, `ataque_2`, `ataque_3`, `cansado`, `herido`, `derrota`.

## Juego

| Tema | Valor |
|---|---|
| Vida del ratón | Según el modo (ver "Modos de dificultad") |
| Vida del monstruo | Según el modo |
| Daño del golpe | 1 |
| Daño del golpe cargado | 2 |
| Aviso de cada ataque | 700 ms o más |
| Pausa del monstruo para golpearlo | 1.200 ms o más |
| Salto después de dejar el borde | 100 ms |
| Salto recordado antes de caer | 120 ms |
| Desde el tercer intento, solo en Fácil | Avisos y pausas 20 % más largos, con una frase en pantalla |
| Invulnerabilidad del ratón tras un daño | 1.200 ms |
| Ancho de un charco | 192 píxeles |
| Velocidad dentro de un charco | La mitad |

## Movimiento del ratón

| Tema | Valor |
|---|---|
| Caja del cuerpo | 48 × 96 píxeles |
| Velocidad al correr | 300 px/s |
| Aceleración y frenado | 2.400 px/s² |
| Gravedad | 1.800 px/s² |
| Velocidad inicial de salto | 720 px/s |
| Velocidad máxima de caída | 900 px/s |

## Duración de las animaciones del ratón

El detalle (intervalo activo, daño y cancelación) está en `docs/diseno.md`.

| Animación | Duración |
|---|---|
| `quieto` | 1.600 ms, en bucle |
| `correr` | 500 ms, en bucle |
| `saltar` | 400 ms, mantiene el último cuadro |
| `caer` | 400 ms, mantiene el último cuadro |
| `golpe` | 450 ms: impacto de 100 a 200 |
| `golpe_cargado` | 700 ms: impacto de 250 a 400 |
| `absorber` | 600 ms |
| `herido` | 400 ms |
| `derrota` | 1.200 ms |

## Modos de dificultad

Modo propuesto al pulsar "Jugar": Normal. El detalle está en `docs/diseno.md`.

| Tema | Fácil | Normal | Difícil |
|---|---|---|---|
| Vida del ratón | 5 | 4 | 3 |
| Vida del monstruo | 16 | 28 | 36 |
| Fase 2 con vida | 8 o menos | 14 o menos | 24 o menos |
| `quieto` antes de cada ciclo | 800 ms | 500 ms | 300 ms |
| `quieto` dentro de una pareja | 400 ms | 300 ms | 200 ms |

## Ataques del monstruo

Aviso y pausa: Fácil / Normal / Difícil, en ms.

| Ataque | Aviso | Ataque | Pausa posterior |
|---|---|---|---|
| 1. Manotazo | 1.100 / 950 / 900 | 300 ms | 1.800 / 1.300 / 1.200 |
| 2. Gota de tinta | 1.200 / 1.200 / 1.200 | 500 ms | 1.800 / 1.300 / 1.200 |
| 3. Ola | 1.100 / 850 / 750 | 300 ms | 2.200 / 1.500 / 1.200 |

El monstruo mira a la izquierda y solo recibe daño durante la pausa.

## Controles

| Acción | Teclado | Mando estándar |
|---|---|---|
| Moverse | Flechas o A y D | Palanca izquierda o cruceta |
| Saltar | Espacio | Botón inferior |
| Golpear | J | Botón izquierdo |
| Absorber | K | Botón derecho |

Las teclas son un supuesto. El jugador puede cambiarlas en las opciones.

## Cambios

| Fecha | Cambio | Motivo |
|---|---|---|
| 2026-12-26 | Se agregan movimiento, duraciones de las animaciones del ratón, charcos, invulnerabilidad y tiempos de los ataques (F1-01) | El control, el arte y el audio usan los mismos números. No cambia ningún valor anterior |
| 2026-12-26 | El aviso de la gota pasa de 900 a 1.200 ms (F1-01, revisión) | Que se pueda salir de la sombra caminando dentro de un charco, sin la ayuda del tercer intento |
| 2026-12-26 | El trazo de los golpes y el brillo de la carga los dibuja el motor, fuera de las hojas del ratón (F1-01) | El cuadro de 192 píxeles no cubre las zonas de golpe. No cambia ningún valor anterior ni agrega animaciones |
| 2026-12-26 | Tres modos de dificultad (Fácil, Normal y Difícil) con vida, avisos, pausas y fase 2 propios. La ayuda del tercer intento queda solo en Fácil. Las pausas de Fácil suben de 1.600 / 1.600 / 2.000 a 1.800 / 1.800 / 2.200 ms. Cambian la vida del monstruo en Normal y Difícil | Pedido del usuario: dificultad cercana a la de la obra de referencia, con modos. Los mínimos de aviso y pausa no cambian |
| 2026-12-26 | Las hojas pueden repartirse en varias páginas, en formato multiatlas de Phaser (F2-01) | El atlas del monstruo no cabe en una textura de 4096 × 4096. No cambia ningún número |
| 2026-12-27 | Las hojas pasan de PNG a WebP sin pérdida (aspecto, ronda 5; aprobado por `disenador-juego` si los píxeles no cambian) | Liberan 1,1 MB. Comprobado en las tres hojas: mismo alfa y mismo color en todo píxel visible. No cambia ningún número ni el atlas |
