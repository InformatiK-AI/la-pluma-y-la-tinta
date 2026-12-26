---
name: dibujo-tinta
description: Estilo visual y método de animación de La pluma y la tinta. Úsala al crear, cambiar o revisar dibujos SVG, poses, hojas de animación o fondos.
---

# Dibujo de tinta

## Paleta

| Uso | Color |
|---|---|
| Tinta: personajes y primer plano | `#1b1712` |
| Sepia: planos medios | `#6b5638` |
| Papel claro | `#e8dcc0` |
| Papel en sombra | `#c9b88f` |
| Tinta que se puede absorber | `#2f5d8a` |

El azul queda reservado para lo que se absorbe y siempre va con brillo y movimiento, para no depender solo del color.

## Trazo

- La silueta debe reconocerse rellena de negro y a 64 píxeles de alto.
- Bordes algo irregulares, como tinta en papel poroso. El mismo borde se mantiene entre cuadros: si cambia al azar, tiembla.
- Detalle interior mínimo: ojos, filo de la pluma y pliegues de la capa.
- Lo que se pisa lleva un borde claro. Al pasar la captura a grises, suelo y fondo deben distinguirse.

## Animación

- Las piezas se mueven desde su articulación. Las poses guardan ángulos, posición y escala por pieza.
- Cada acción tiene anticipación, movimiento y recuperación. El golpe es rápido y su recuperación, visible.
- Orejas, cola y capa llegan entre uno y tres cuadros después que el cuerpo.
- El cuerpo se estira al subir y se aplasta al caer, sin cambiar de volumen.
- `quieto` respira: nunca es un solo cuadro.
- Los tres avisos del monstruo se distinguen por la silueta, sin color ni sonido.

## Revisión

1. Genera una tira con todos los cuadros de la animación y ábrela como imagen.
2. Compara el primer y el último cuadro de cada bucle.
3. Revisa silueta, coherencia, lectura y contraste, de 1 a 5. Corrige lo que esté bajo 4.
4. Máximo tres rondas. Después decide el usuario.
