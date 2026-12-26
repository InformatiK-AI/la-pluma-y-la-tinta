# F1-01-dificultad: modos Fácil, Normal y Difícil

**Agente:** disenador-juego · **Estado:** aprobado

## Qué es

Cambio pedido por el usuario sobre el diseño ya unido: la dificultad de Normal se acerca a la de la obra que sirve de referencia, con modos Fácil, Normal y Difícil.

## Archivos

- `docs/diseno.md`
- `docs/contrato.md`
- `src/reglas/contract.ts` y `src/reglas/contract.test.ts`

## Decisiones

- Del usuario: Normal viene propuesto y la ayuda del tercer intento existe solo en Fácil.
- Los números de cada modo están en `docs/contrato.md`.
- Las metas de la propuesta (ganar en tres intentos o menos) aplican solo a Fácil.

## Cómo se comprobó

- `npm run verificar` en verde (5 pruebas y compilación).
- Peleas simuladas por modo con un guion desechable; la tabla está en `docs/diseno.md`.

## Lo que no se probó

- Nada en Phaser ni con personas. El guion no modela aprendizaje.

## Lo que necesita saber quien sigue

- F2-01 y F2-04: los avisos del monstruo duran distinto en cada modo.
- Las animaciones del ratón y las zonas de golpe no cambian.

## Revisión

**Agente:** qa-publicacion · **Ronda:** 1 · **Veredicto:** devuelto, con una sola objeción de texto. Las reglas, los números y el código pasan.

### Objeción 1: el diseño da por pendiente una decisión ya tomada

- **Archivo:** `docs/diseno.md`, "Modos de dificultad", bloque "Decisiones provisionales (el usuario aún responde...)"; y "Qué cambia respecto de la propuesta y el plan", fila de la fase 3 ("o proponer Fácil por defecto").
- **Cómo se reproduce:** `grep -nE "provisionales|aún responde|Fácil por defecto" docs/diseno.md`.
- **Qué incumple:** el usuario ya eligió "Normal; ayuda solo en Fácil". El documento dice lo contrario y no coincide con "Decisiones" de este relevo.
- **Para aprobar:** presentar ambas decisiones como tomadas por el usuario y quitar la opción de proponer Fácil por defecto.

### Comprobado

- `npm run verificar` en verde: 5 pruebas y compilación.
- Vida, fase 2, `quieto`, avisos, ataques, pausas, ayuda y modo propuesto coinciden entre `docs/diseno.md`, `docs/contrato.md` y `src/reglas/contract.ts`. No queda código que use `HEALTH` ni `MONSTER_ATTACKS`.
- Guion propio desechable a 60 Hz, reacción de 350 ms, en los tres modos:
  - Manotazo: sin casos sin salida; sobran 233, 83 y 33 ms.
  - Gota: sin casos sin salida para toda posición inicial y las parejas de charcos probadas, incluido `x = 24` contra la pared. El peor caso necesita 1667 de 1700 ms.
  - Ola: se puede saltar desde toda posición; ventana de 333 a 367 ms.
  - Parejas de la fase 2: la zona del primer ataque se apaga antes del segundo aviso (150 ms frente a 200 o más de `quieto` en la gota), así que cada pareja se reduce a los casos anteriores.
- Atascos y carga: el cuerpo a cuerpo sigue dañando sin charcos; manotazo y gota dejan charcos en todos los modos; en `x` de 752 a 784 caben absorber (600) y el inicio del golpe cargado (250) dentro de la pausa más corta (1200). Las vidas nuevas no cambian estas reglas.
- Sin cambios visibles: no correspondían capturas ni pauta visual.

### Observaciones que no bloquean

- `docs/diseno.md`, "Que todo aviso se pueda esquivar": la fila "un solo charco 1600" no es el peor caso. Un charco de gota centrado en 120 cubre de 24 a 216 y ya da 1667.
- `docs/diseno.md`, "Derrota y reaparición": "clic eligen la resaltada" se puede leer como que un clic en "Cambiar dificultad" elige reintentar.
- En Normal y Difícil la ola sigue en pantalla cuando empieza el aviso siguiente (en Difícil, con el borde en `x = 182`). Sigue siendo esquivable saltando; no está escrito en el diseño.
- `src/reglas/contract.test.ts`: la comprobación de la ola (350 menor o igual que el aviso) no prueba la ventana de salto.

### Para decidir el usuario

- La meta del simulador (sección 8) y la de la fase 3 quedan solo en Fácil. Normal y Difícil no tienen meta.
- La fase 3 pide jugar "sin explicación", pero el juego propone Normal: falta decidir si a esas personas se les pide elegir Fácil.

No reproduje la tabla de peleas simuladas: su guion no está en el repositorio. Cómo se siente la dificultad solo lo puede calificar el usuario jugando.

**Respuesta a la objeción 1:** corregido en `docs/diseno.md`: las decisiones figuran como del usuario y se quitó "o proponer Fácil por defecto".
