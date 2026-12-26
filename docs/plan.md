# Plan de tareas

Las fases y sus criterios de cierre están en la sección 7 de `docs/propuesta.md`; las pruebas, en la sección 8. Máximo 2 hilos a la vez. El usuario aprueba cada unión a `main` y cada grupo nuevo de hilos.

## Tareas

| ID | Agente | Depende de | Entrega | Prueba de terminado |
|---|---|---|---|---|
| F1-01 | `disenador-juego` | Nada | Plano del nivel, números y tres ataques | Cada acción y ataque tiene duración, daño y ventana |
| F1-02 | `ilustrador-animador` | Nada | `hojas.mjs` y las nueve animaciones del ratón | Todas cumplen el contrato y se ven en `?ver=arte` |
| F1-03 | `especialista-phaser` | F1-01, F1-02 | Sala gris con ratón, charco y un bloque para golpear | Pruebas en verde con teclado y mando simulado |
| F1-04 | `qa-publicacion` | F1-03 | Pruebas automáticas y publicación | El enlace abre y pasa la prueba de humo |
| F2-01 | `ilustrador-animador` | Fase 1 | Monstruo animado | Cumple el contrato; los tres avisos se distinguen en silueta |
| F2-02 | `especialista-phaser` | Fase 1 | Nivel completo con formas grises | Se recorre de inicio a sala final |
| F2-03 | `ilustrador-animador` | F2-01 | Biblioteca: fondos, estantes y agua | Se distingue qué se puede pisar en una captura en grises |
| F2-04 | `disenador-audio` | F1-01 | Ambiente, efectos y mezcla | Cada evento suena; licencias completas |
| F2-05 | `especialista-phaser` | F2-01 a F2-04 | Pelea, arte, sonido, menú y opciones | Pasa la sección 8 |
| F3-01 | `disenador-juego` y luego `especialista-phaser` | Tus pruebas con personas | Ajustes de dificultad y claridad | Se cumple el criterio de la fase 3 |

`qa-publicacion` revisa cada entrega antes de unirla. Lo hace como subagente dentro del hilo del autor: parte con contexto propio, no edita y no hace falta abrir otro hilo.

**Primer grupo de hilos:** F1-01 y F1-02.

**Plan B, incluido en la aprobación.** Si tras tres rondas la animación del ratón queda bajo 4, se cambia a una silueta más simple: capa, orejas y pluma, sin piernas visibles y con movimiento de rebote. No tiene costo.

## Antes de dar una tarea por terminada

1. `npm run verificar` pasa.
2. Se cumple la prueba de terminado de la tabla.
3. `handoffs/<ID>.md` está completo y `qa-publicacion` lo aprobó.
4. El pull request está listo para que el usuario lo revise.

## Lo que hace el usuario

- Al cerrar F1-04: en GitHub, **Settings > Pages**, elegir **GitHub Actions** como origen.
- Al cerrar la fase 1: jugar unos 10 minutos y calificar la animación y el control.
- En la fase 3: pedir a 5 personas que jueguen sin explicación.
