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
| Rojo del ratón: capa y cuello | `#9b2c20` |
| Rojo en sombra y forro | `#5e1813`, `#4a130f` |
| Rojo iluminado | `#d2552f`, `#b8381f` |
| Luz de la tela | `#f6b48e` |
| Oro: brillo de la pluma, plumín y broche | `#e2b866`, en sombra `#7f5f2e` |
| Raquis de la pluma | `#f4ead0` |

El azul queda reservado para lo que se absorbe y siempre va con brillo y movimiento, para no depender solo del color.

El rojo y el oro son solo del ratón: ni el monstruo ni el escenario los usan. Su brillo es luz reflejada: cálido, dibujado dentro del contorno de tinta y sin halo. Así no se confunde con el azul ni con el brillo de carga.

## Trazo

- La silueta debe reconocerse rellena de negro y a 64 píxeles de alto.
- Bordes algo irregulares, como tinta en papel poroso. El mismo borde se mantiene entre cuadros: si cambia al azar, tiembla.
- Detalle interior mínimo: ojos, filo de la pluma, y pliegues y luces de la capa.
- Lo que se pisa lleva un borde claro. Al pasar la captura a grises, suelo y fondo deben distinguirse.
- Excepción aprobada por el usuario: la piedra (losas, pedestal, postes, columnas, galerías y estatua) lleva fotos reales de `arte/piedra/`, que aplica `herramientas/piedra.mjs`. La foto solo da grano y grietas: el color, el contorno y el borde claro siguen siendo del dibujo, y la luz es la del juego. Nada más lleva fotos: ni madera, ni libros, ni personajes.

## Animación

- Las piezas se mueven desde su articulación. Cada canal (cadera, pecho, mano...) tiene su propia pista en milisegundos: si todos comparten las mismas claves, parece un títere.
- La capa es una malla con peso, y brazos, piernas y cola se curvan. No los conviertas en piezas rígidas.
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
