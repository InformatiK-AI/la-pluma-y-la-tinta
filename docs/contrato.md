# Contrato técnico

Permite que arte, código y audio avancen a la vez. Los números son supuestos iniciales y se corrigen en la fase 1. Un cambio lo aprueba `disenador-juego`, se anota al final y se copia a `src/reglas/contract.ts`.

## Imagen

| Tema | Valor |
|---|---|
| Pantalla | 1280 × 720, escalada sin deformar |
| Cuadro del ratón | 192 × 192 píxeles, origen entre los pies, mirando a la derecha |
| Cuadro del monstruo | 512 × 512 píxeles, mismo origen |
| Hojas | `public/arte/<nombre>.png` y `public/arte/<nombre>.json`, en formato atlas de Phaser |
| Nombre de cada cuadro | `<animacion>_<numero>`, con dos cifras desde `00` |

**Ratón:** `quieto`, `correr`, `saltar`, `caer`, `golpe`, `golpe_cargado`, `absorber`, `herido`, `derrota`.

**Monstruo:** `quieto`, `aviso_1`, `aviso_2`, `aviso_3`, `ataque_1`, `ataque_2`, `ataque_3`, `cansado`, `herido`, `derrota`.

## Juego

| Tema | Valor |
|---|---|
| Vida del ratón | 5 |
| Vida del monstruo | 16 |
| Daño del golpe | 1 |
| Daño del golpe cargado | 2 |
| Aviso de cada ataque | 700 ms o más |
| Pausa del monstruo para golpearlo | 1.200 ms o más |
| Salto después de dejar el borde | 100 ms |
| Salto recordado antes de caer | 120 ms |
| Desde el tercer intento | Avisos y pausas 20 % más largos, con una frase en pantalla |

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
