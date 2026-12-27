# La pluma y la tinta: propuesta de diseño e implementación

Estado: aprobada el 25 de diciembre de 2026 · Fecha de la investigación: 25 de diciembre de 2026

Copia pública: se omitieron los datos del equipo y de las cuentas de la persona responsable.

"La pluma y la tinta" es un nombre provisional.

## Resumen

Se construirá un minijuego 2D de unos 3 minutos para navegador de computador. Un ratón con una pluma cruza una biblioteca hundida, aprende a absorber tinta y se enfrenta a un monstruo de tinta.

- **Con qué:** Phaser 4.3 como motor, arte dibujado por los agentes en SVG, música y sonidos de dominio público, y GitHub Pages para jugar desde un enlace.
- **Quién:** un Project de Claude con coordinador y 6 agentes, con un máximo de 2 hilos a la vez.
- **Costo:** 0 dólares y 0 créditos. Solo consume tu plan de Claude.
- **Primera fase:** 4 hilos y una sesión tuya de juego de unos 10 minutos. No doy fecha, porque todavía no hay datos del ritmo del equipo.
- **Riesgo principal:** que el ratón se mueva rígido. Por eso se dibuja y anima primero, antes de construir el nivel.

**Decisiones aprobadas**

1. **Repositorio público** desde el inicio, con GitHub Pages para jugar.
2. **El ratón lleva capa**, que cubre casi todo el cuerpo.
3. **Ayuda discreta tras dos derrotas:** desde el tercer intento el monstruo ataca un poco más lento y el juego lo avisa con una frase.

## 1. La idea

**Objetivo.** Un juego corto y terminado, que alguien pueda abrir desde un enlace y completar sin instrucciones externas.

**Público.** Personas que juegan poco. Deberían ganar en dos o tres intentos.

**Referencia.** De Hollow Knight se toman el ritmo pausado, la atmósfera y una pelea que se aprende observando. No se toman sus personajes, su arte, sus nombres ni su mapa.

**Estilo.** Siluetas de tinta sobre papel viejo: negro, sepia, crema y un azul para la tinta que se puede absorber. El azul siempre va acompañado de un brillo y un movimiento, para no depender solo del color.

**Recorrido** (supuesto, se ajusta en la fase 1):

| Tiempo | Qué pasa | Qué aprende el jugador |
|---|---|---|
| 0:00 a 0:30 | Entrada entre estantes torcidos | Moverse y saltar |
| 0:30 a 1:15 | Primer charco de tinta que frena | Absorber con la pluma |
| 1:15 a 1:50 | Una mancha de tinta endurecida cierra el paso | El golpe cargado rompe más |
| 1:50 a 2:00 | Sala silenciosa y punto de reaparición | Que viene algo |
| 2:00 a 3:00 | Pelea con el monstruo y cierre | Usar todo junto |

**Mecánica central.** El monstruo deja charcos que frenan. El ratón los absorbe y su próximo golpe hace el doble de daño. Atacar sin absorber también sirve, pero toma más tiempo.

**Controles.** Moverse, saltar, golpear y absorber, con teclado o mando.

**Fuera de esta versión:** celular, más niveles o enemigos, partidas guardadas, cuentas, tabla de puntajes, tiendas, voces y otros idiomas.

**Presupuesto.** 0 dólares de una vez, 0 al mes, sin créditos de Higgsfield ni de otro servicio.

**Punto de partida.** Desde cero. No hay repositorio ni arte previo.

## 2. Cómo lo hacen los profesionales

**Perdonar errores sin quitar el desafío.** Celeste permite saltar un instante después de dejar el borde y recuerda el botón de salto si se aprieta antes de caer ([Maddy Thorson](https://maddymakesgames.com/articles/celeste_and_forgiveness/index.html)). Aquí se usan ambas ayudas.

**Avisar cada ataque.** El jugador necesita ver la preparación de un ataque para poder esquivarlo ([Game Developer](https://www.gamedeveloper.com/design/enemy-attacks-and-telegraphing)). El monstruo tendrá solo tres ataques y una pausa después de cada uno para golpearlo. Cada ataque se presenta solo antes de combinarse.

**Accesibilidad básica desde el inicio.** Se aplican estas pautas de [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/basic/): controles que se pueden cambiar, volumen separado para música y efectos, texto legible, y nada importante comunicado solo por color o sonido.

**Adaptación a agentes.** Los agentes no sienten si un salto es agradable. Miden tiempos, simulan peleas y revisan capturas; el gusto lo decides tú en cada fase.

## 3. Arquitectura

```mermaid
flowchart LR
  U[Tú] <--> C[Coordinador del Project]
  C --> H[Hilos en la nube]
  H <--> R[(Repositorio en GitHub)]
  R --> A[GitHub Actions: pruebas y compilación]
  A --> P[GitHub Pages: enlace para jugar]
  P --> U
```

El juego son archivos estáticos: no tiene servidor, base de datos, cuentas ni recolección de datos. La configuración de controles y volumen se guarda solo en el navegador del jugador.

**Cómo se separa el código**

| Parte | Contenido | Por qué |
|---|---|---|
| `src/reglas/` | Vida, daño, charcos, carga y conducta del monstruo, sin Phaser | Se prueba en milisegundos y permite simular peleas |
| `src/escenas/` | Lo que se ve y se oye, con Phaser | Usa las reglas, no las repite |
| `arte/` | Dibujos SVG y poses en JSON | Un cambio de forma se aplica a todos los cuadros |
| `herramientas/hojas.mjs` | Convierte los dibujos en hojas de animación | Mismo resultado en cada hilo |

**Alternativas descartadas**

| Alternativa | Por qué no |
|---|---|
| Godot 4.8 | Muy buen motor, pero hay que instalarlo en la nube y su exportación web carga un motor completo. Aquí basta una biblioteca de 408 KB comprimida |
| KAPLAY 3001 y Excalibur 1.0.1 | Son válidos, pero no encontré skills oficiales para agentes como las de Phaser |
| PixiJS 8.24 | También tiene skills oficiales, pero solo dibuja: faltarían física, escenas, sonido y mando |
| Paquetes de personajes gratuitos | No busqué uno por uno. Mezclar autores haría difícil que ratón, monstruo y escenario se vean parejos |

## 4. Herramientas

Versiones consultadas el 25 de diciembre de 2026. Se fijan exactas.

| Herramienta y versión | Para qué | Por qué esta | Licencia | Costo | Acceso | Corre en | Especialista | Fuente |
|---|---|---|---|---|---|---|---|---|
| Phaser 4.3.0 (10-12-2026) | Motor del juego | Física, mando, sonido y filtros incluidos; trae skills oficiales | MIT | 0 | Biblioteca | Nube y navegador | `especialista-phaser` | [Versión](https://github.com/phaserjs/phaser/releases/tag/v4.3.0) |
| TypeScript 7.1.2 (17-12-2026) | Lenguaje | Detecta errores antes de jugar | Apache 2.0 | 0 | CLI | Nube | `especialista-phaser` | [npm](https://www.npmjs.com/package/typescript) |
| Vite 8.4.6 (24-12-2026) | Compilar | Genera los archivos estáticos | MIT | 0 | CLI | Nube y GitHub Actions | `especialista-phaser` | [npm](https://www.npmjs.com/package/vite) |
| Biome 2.6.12 (22-12-2026) | Formato y reglas de código | Una sola herramienta | MIT o Apache 2.0 | 0 | CLI | Nube y GitHub Actions | `especialista-phaser` | [npm](https://www.npmjs.com/package/@biomejs/biome) |
| sharp 0.35.6 (28-11-2026) | Convertir SVG en hojas de animación | Mantenida y sin interfaz gráfica | Apache 2.0 | 0 | Biblioteca | Nube | `ilustrador-animador` | [npm](https://www.npmjs.com/package/sharp) |
| EB Garamond, paquete Fontsource 5.3.1 (06-12-2026) | Textos del juego | Aire de libro antiguo y buena lectura | OFL 1.1 | 0 | Archivo | Navegador | `ilustrador-animador` | [npm](https://www.npmjs.com/package/@fontsource/eb-garamond) |
| FFmpeg, versión de Ubuntu 24.04 | Recortar y convertir audio | Estándar y automatizable | LGPL o GPL | 0 | CLI | Nube | `disenador-audio` | [Sitio](https://ffmpeg.org/) |
| Kenney: RPG Audio (2014) e Impact Sounds (2019) | Pasos, páginas, golpes | 180 sonidos de dominio público | CC0 | 0 | Archivo | Repositorio | `disenador-audio` | [RPG](https://kenney.nl/assets/rpg-audio), [Impact](https://kenney.nl/assets/impact-sounds) |
| *Aquaria*, de cynicmusic (2018) | Ambiente submarino en bucle | Bucle exacto según su autor | CC0 | 0 | Archivo | Repositorio | `disenador-audio` | [OpenGameArt](https://opengameart.org/content/aquaria) |
| ZzFX 1.4.0 (01-10-2026) | Sonidos cortos que falten | Se generan con código | MIT | 0 | Biblioteca | Navegador | `disenador-audio` | [npm](https://www.npmjs.com/package/zzfx) |
| Vitest 5.1.2 (25-11-2026) | Pruebas de reglas y peleas simuladas | Compatible con Vite 8 | MIT | 0 | CLI | Nube y GitHub Actions | `qa-publicacion` | [npm](https://www.npmjs.com/package/vitest) |
| Playwright 1.66.1 (17-12-2026) | Jugar de forma automática y sacar capturas | Usa el Chrome ya instalado en la nube | Apache 2.0 | 0 | CLI | Nube y GitHub Actions | `qa-publicacion` | [npm](https://www.npmjs.com/package/@playwright/test) |
| GitHub Actions y Pages | Probar, compilar y publicar | Gratis en repositorios públicos | Servicio | 0 | CLI y web | Servicio externo | `qa-publicacion` | [Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |

**Trabajo que no cabe en la nube**

| Trabajo | Servicio externo | Tu computador | Recomendación |
|---|---|---|---|
| Medir fluidez real | Alquilar una tarjeta gráfica cuesta dinero y mediría otro equipo | Abres el enlace con `?medir=1` y el juego muestra el resultado | **Tu computador.** No instalas nada |
| Probar un mando físico | No aplica | Conectas el mando y juegas | **Tu computador**, si tienes uno. Los agentes solo pueden simularlo |
| Decidir si se siente bien | No aplica | Juegas y calificas | **Tú**, en cada fase |

Los hilos no necesitan conectarse a tu computador.

**Skills existentes que se copian**

- De Phaser 4.3.0 (MIT), incluidas en su paquete: `phaser4-core`, `game-setup-and-config`, `scenes`, `loading-assets`, `physics-arcade`, `input-keyboard-mouse-touch`, `animations`, `tweens`, `particles`, `cameras`, `filters-and-postfx`, `audio-and-sound`, `scale-and-responsive` y `time-and-timers`. Phaser advierte que los modelos conocen más la versión 3 y que sin ellas pueden escribir código que no funciona en la 4 ([README](https://github.com/phaserjs/phaser#phaser-agent-skills)).
- De [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache 2.0, commit `2edd54a2af72`): `web-game-playtest` y `level-design`. Se leen completas antes de copiarlas.

**Compatibilidad**

| Par | Qué debe coincidir | Resultado | Fuente |
|---|---|---|---|
| Paquetes npm principales | Dependencias entre sí | 132 paquetes resueltos en modo estricto, sin conflictos. No prueba que funcionen juntos | Prueba propia, sin instalar |
| Vitest 5.1.2 y Vite 8.4.6 | Versión de Vite | Compatible: admite la 8 | [npm](https://www.npmjs.com/package/vitest) |
| Vite, Vitest y Node.js de la nube | Node 22.12 o superior | La nube usa Node 22 por defecto. La versión exacta se confirma en el hilo de prueba | [Entornos](https://code.claude.com/docs/en/cloud-environments.md#installed-tools) |
| Phaser 4.3.0 y sus skills | Misma versión | Compatible: se copian del mismo paquete | [README](https://github.com/phaserjs/phaser#phaser-agent-skills) |
| Hojas de animación y Phaser | PNG con posiciones en JSON | Formato admitido por su cargador | [Skill de carga](https://github.com/phaserjs/phaser/blob/master/skills/loading-assets/SKILL.md) |
| Phaser y mando | API de mandos del navegador | Compatible. El navegador solo lo detecta después de apretar un botón | [Skill de controles](https://github.com/phaserjs/phaser/blob/master/skills/input-keyboard-mouse-touch/SKILL.md) |

**Sin verificar**

| Qué | Cómo se prueba | Si falla |
|---|---|---|
| Que Phaser dibuje con WebGL en la nube, que no tiene tarjeta gráfica documentada | Hilo de prueba: una captura con Chrome y dibujo por software | Las capturas se toman en GitHub Actions |
| Que el ratón dibujado con código se mueva bien | Hilo F1-02 y tu calificación | Plan B de la sección 7 |
| Funcionamiento en Safari | Alguien con Mac abre el enlace en la fase 3 | Se indica Chrome, Edge o Firefox como requisito |
| Descarga de los sonidos desde la nube | Hilo de prueba, con los dominios permitidos | Los descargas tú con los enlaces de la tabla |

Descarté *Underwater Ambient Pad*: también figura como CC0, pero un comentario en su página cuestiona el origen de sus sonidos.

## 5. Equipo

| Agente | Responsable de | Recibe | Entrega | A | Modelo y esfuerzo |
|---|---|---|---|---|---|
| `disenador-juego` | Reglas, nivel, pelea, dificultad y textos | Esta propuesta y tus comentarios | `docs/diseno.md` con números | Todos | Sonnet, medio |
| `ilustrador-animador` | Ratón, monstruo, biblioteca y su animación | Diseño y contrato | `arte/` y hojas de animación | `especialista-phaser` | Opus, medio |
| `especialista-phaser` | Motor, controles, combate, cámara y efectos | Diseño, hojas y audio | `src/` | `qa-publicacion` | Opus, medio |
| `disenador-audio` | Ambiente, efectos y mezcla | Lista de eventos del diseño | `public/audio/` y licencias | `especialista-phaser` | Sonnet, medio |
| `qa-publicacion` | Pruebas, revisión independiente, GitHub Actions y Pages | Cada entrega | Veredicto, capturas y enlace | Coordinador y tú | Sonnet, alto |
| `claude-specialist` | Agentes, skills, instrucciones y consumo | Fallas de los hilos | Correcciones en `.claude/` | Coordinador | Sonnet, medio |

`opus` corresponde hoy a Opus 5.6 y `sonnet` a Sonnet 5.6. Opus queda solo donde está el mayor riesgo, para cuidar tu plan.

**Coordinación.** Cada hilo produce una entrega y deja `handoffs/<ID>.md`: qué es, archivos, decisiones, cómo se comprobó y qué necesita saber el siguiente. Las objeciones van en el mismo archivo. Tras dos rondas sin acuerdo, decides tú. El flujo de publicación, que escribe `qa-publicacion`, lo revisa `especialista-phaser`.

**Contrato para trabajar en paralelo.** Va en `docs/contrato.md` desde el inicio. Los números son supuestos que se corrigen en la fase 1:

| Tema | Valor |
|---|---|
| Pantalla | 1280 × 720, escalada sin deformar |
| Cuadro del ratón | 192 × 192 píxeles, origen entre los pies, mirando a la derecha |
| Cuadro del monstruo | 512 × 512 píxeles, mismo origen |
| Animaciones del ratón | `quieto`, `correr`, `saltar`, `caer`, `golpe`, `golpe_cargado`, `absorber`, `herido`, `derrota` |
| Animaciones del monstruo | `quieto`, `aviso_1` a `aviso_3`, `ataque_1` a `ataque_3`, `cansado`, `herido`, `derrota` |
| Vida | Ratón 5; monstruo 16. Golpe 1, golpe cargado 2 |
| Aviso de cada ataque | 700 ms o más |
| Ventana para golpear | 1.200 ms o más |
| Ayudas de salto | 100 ms después del borde y 120 ms antes de caer |
| Desde el tercer intento | Avisos y ventanas 20 % más largos |

## 6. Lo que hay que crear

| Pieza | Tipo | Por qué no sirve algo existente |
|---|---|---|
| Los 6 agentes de la sección 5 | Agentes | Necesitan este contrato y estos límites |
| `entrega` | Skill | Formato único de relevo |
| `dibujo-tinta` | Skill | Paleta, trazo, poses y revisión visual propias del juego |
| `hojas.mjs` | Herramienta | Convierte estas poses al formato del contrato |
| Simulador de peleas | Prueba | Juega con las reglas de este monstruo |
| Página de inspección `?ver=arte` | Pantalla interna | Muestra cada animación en bucle para que la califiques |
| `docs/licencias.csv` | Registro | Origen y licencia de cada archivo externo |

No hace falta crear un MCP, un plugin ni usar Claude Managed Agents.

## 7. Fases

| Fase | Entregables | Termina cuando | En paralelo |
|---|---|---|---|
| **1. Ratón y control** | Diseño, ratón animado, sala gris jugable y enlace publicado | Calificas la animación y el control con 4 de 5 o más | Diseño y ratón |
| **2. Nivel completo** | Biblioteca, monstruo, pelea, sonido y textos | Se juega de principio a fin y pasan todas las pruebas de la sección 8 | Arte del monstruo y nivel; luego audio y pelea |
| **3. Prueba con personas** | Ajustes y versión final | 5 personas lo juegan, 4 ganan en tres intentos o menos y ninguna necesita explicación | Correcciones por área |

**Tareas**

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

## 8. Calidad: ciclos y evaluaciones

| Qué | Quién decide | Aprueba si | Cuándo |
|---|---|---|---|
| Reglas | Vitest | 100 % en verde | Cada cambio |
| Dificultad simulada | 300 series con un jugador artificial que reacciona en 350 ms y se equivoca en 1 de cada 5 acciones | Gana en tres intentos o menos en el 80 % de las series | Cada cambio de la pelea |
| Recorrido | Playwright | Llega al final sin errores en consola, en Chrome y Firefox | Cada cambio en la fase 2 y 3 |
| Aspecto | `qa-publicacion`, con capturas en puntos fijos y pauta: silueta, coherencia, lectura y contraste | 4 de 5 en cada punto. Tú calificas primero el ratón y el monstruo | Cada entrega de arte |
| Animación y control | Tú | 4 de 5 | Fases 1 y 2 |
| Fluidez | `?medir=1` en tu computador | 95 % de los cuadros en 20 ms o menos | Fin de cada fase |
| Peso | Script | Primera carga de 8 MB o menos (eran 6; el usuario subió el límite el 2026-12-26 para el sonido) | Cada cambio |
| Licencias | Script | Cada archivo externo tiene su fila | Cada cambio |
| Agentes | 3 tareas fijas: una de arte, una de Phaser y una de revisión | 3 de 3 | Al cambiar un agente, skill o modelo |

Los porcentajes y tiempos son metas propias. El simulador sirve para detectar extremos, no reemplaza a las personas.

**Ciclo:** producir, revisar y corregir. Máximo dos rondas, o tres para el arte. Después decides tú.

## 9. Configuración del Project

| Ajuste | Valor |
|---|---|
| Nombre | La pluma y la tinta |
| ¿En qué quieres trabajar? | Entregar un minijuego 2D de 3 minutos para navegador de computador, que una persona que juega poco complete en tres intentos o menos, sin gastar dinero ni créditos |
| Coordinador del proyecto | Activado |
| Repositorio | `la-pluma-y-la-tinta`, público, en tu cuenta de GitHub; rama `main` |
| Archivos de contexto | Ninguno aparte; todo vive en el repositorio |
| Entorno: red y dominios | `pluma-tinta`, nivel **Limited** con **Allow package managers**. Dominios: `phaser.io`, `docs.phaser.io`, `kenney.nl`, `opengameart.org`, `*.github.io`, `code.claude.com` |
| Entorno: variables | Ninguna |
| Entorno: secretos de red | Ninguno. El proyecto no usa claves |
| Modelo del coordinador | Opus 5.6 |
| Modelo y esfuerzo de los hilos | Sonnet 5.6, medio; cada agente usa el modelo de la sección 5 |
| Memoria inicial | Las decisiones de arriba, el límite de gasto en cero, lo que queda fuera y el plan B |
| Tareas programadas | Ninguna, para no consumir tu plan |

**Instrucciones del proyecto** (texto completo)

```text
OBJETIVO
Construir "La pluma y la tinta": un minijuego 2D de unos 3 minutos para navegador de computador, en Phaser 4.3.0 y TypeScript. Un ratón con una pluma cruza una biblioteca hundida y vence a un monstruo de tinta. Debe poder completarlo una persona que juega poco. La propuesta aprobada está en docs/propuesta.md, el contrato en docs/contrato.md y las tareas en docs/plan.md. Lee tu tarea, el contrato y los relevos que cite antes de empezar.

FUERA DE ALCANCE
Celular, más niveles o enemigos, partidas guardadas, cuentas, puntajes, tiendas, voces y otros idiomas. No los agregues.

EQUIPO (usa el agente que nombra la tarea)
- disenador-juego: reglas, nivel, pelea, dificultad y textos.
- ilustrador-animador: dibujos SVG y hojas de animación.
- especialista-phaser: motor, controles, combate y efectos.
- disenador-audio: ambiente, efectos y licencias.
- qa-publicacion: pruebas, revisión, GitHub Actions y Pages.
- claude-specialist: agentes, skills, instrucciones y consumo.

FORMA DE TRABAJO
- Una entrega por hilo. Parte de main y abre un pull request en borrador.
- Commits en formato Conventional Commits, sin atribución a IA ni Co-Authored-By.
- Haz commit y push del avance con frecuencia: el entorno puede perder lo no guardado.
- Máximo 2 hilos a la vez. Propón cada grupo nuevo antes de iniciarlo.
- Escribe código de Phaser 4, no de Phaser 3. Carga phaser4-core antes de tocar src/escenas.
- Las reglas del juego van en src/reglas, sin importar Phaser.
- Un cambio al contrato lo aprueba disenador-juego y se anota en docs/contrato.md.
- Código en inglés; textos del juego en español neutro, breves y claros.

ANTES DE TERMINAR
- Ejecuta npm run verificar y pega el resumen en tu mensaje final. Si algo falla o no lo probaste, dilo.
- Si cambiaste algo visible, toma capturas y míralas antes de entregarlas.
- Deja handoffs/<ID>.md con la skill entrega.
- Quien produce no aprueba. Tras dos rondas sin acuerdo, o tres de arte, decide el usuario.

GASTO: CERO
- No uses servicios de pago, pruebas gratuitas que pidan tarjeta ni créditos de ningún tipo.
- No uses ningún conector de la cuenta, en especial Higgsfield y everygen. Este proyecto no los necesita.
- Solo se admiten recursos CC0, OFL o con licencia de código abierto, o hechos por el equipo. Registra cada archivo externo en docs/licencias.csv.

ORIGINALIDAD
Hollow Knight es referencia de ritmo y atmósfera. No copies sus personajes, arte, nombres, música ni mapa, y no lo menciones dentro del juego.

REPOSITORIO PÚBLICO
Todo lo que subas se puede leer en internet. No escribas datos personales del usuario, correos, claves ni rutas de su computador.

SI FALTA ALGO
Si no puedes usar una herramienta, dominio o archivo, di exactamente qué falta y detente. No lo reemplaces ni lo simules.

PIDE APROBACIÓN DEL USUARIO PARA
Unir a main, agregar dependencias o servicios, cambiar versiones, cambiar GitHub Actions después de F1-04, publicar en otro sitio o contactar a terceros.
```

**Guion de instalación** (`scripts/cloud-setup.sh`; estimo menos de 2 minutos, se mide en el hilo de prueba)

```bash
#!/bin/bash
# Solo FFmpeg falta en la imagen de la nube. Lo demás llega con npm ci en cada hilo.
set -uo pipefail
export DEBIAN_FRONTEND=noninteractive
if ! { apt-get update -qq && apt-get install -y -qq ffmpeg; }; then
  echo "AVISO: no se pudo instalar FFmpeg. El audio queda bloqueado."
fi
echo "Node: $(node --version)"
echo "Chrome: $(google-chrome --version 2>/dev/null || echo 'no encontrado')"
echo "FFmpeg: $(ffmpeg -version 2>/dev/null | head -1 || true)"
exit 0
```

## 10. Costos

| Concepto | De una vez | Al mes | Quién paga y cuándo |
|---|---|---|---|
| Motor, herramientas, arte y sonido | 0 | 0 | Nadie |
| GitHub: repositorio público, Actions y Pages | 0 | 0 | Nadie |
| Higgsfield y otros generadores | 0 | 0 | No se usan |
| **Total** | **0** | **0** | |
| **Presupuesto** | **0** | **0** | |

No hay cobros, así que no aplican impuestos ni tipo de cambio.

**Tráfico.** GitHub Pages tiene un límite flexible de 100 GB al mes. Con 8 MB por primera carga, alcanza para unas 12.500 partidas nuevas.

**Tu plan de Claude.** Es el único consumo. El plan contempla 10 hilos de trabajo más uno de prueba, y las revisiones. No hay una cifra publicada que permita estimar cuánto gastan. Se revisa en **Project settings > Usage** al terminar F1-01 y F1-02, antes de seguir. Si llegas al límite, los hilos esperan y continúan cuando se renueva. No actives créditos de uso adicionales.

## 11. Riesgos y seguridad

| Riesgo | Señal | Respuesta |
|---|---|---|
| Animación rígida | Menos de 4 de 5 en la fase 1 | Hasta tres rondas y luego el plan B |
| La pelea es muy difícil o muy fácil | El simulador o las personas quedan fuera de la meta | Se cambian los números del contrato, no los ataques |
| Los agentes escriben código de Phaser 3 | Fallas de compilación o efectos que no aparecen | Skills oficiales y revisión de `claude-specialist` |
| No se distingue el suelo del fondo | Falla la captura en grises | Más contraste entre planos y borde claro en lo que se pisa |
| Un recurso no era realmente libre | Reclamo o duda sobre su origen | Se retira y se reemplaza con un sonido hecho con ZzFX |
| El plan de Claude se agota | Hilos en espera | Un solo hilo a la vez |

**Seguridad y privacidad**

- No hay claves, cuentas ni datos de jugadores.
- Tus conectores personales pueden llegar a los hilos. Las instrucciones prohíben usarlos, pero no es un bloqueo técnico. Para impedirlo, desactívalos en el menú **+** de un hilo; ese cambio también afecta tus otros chats.
- Las versiones quedan fijas en `package-lock.json`, y las acciones de GitHub, por su commit exacto.
- Unir un cambio a `main` publica el juego. Por eso siempre lo apruebas tú.

## 12. Lo que tienes que hacer

**Bloquea el inicio**

1. Comprobar que ves **New project** en [claude.ai/code/projects/browse](https://claude.ai/code/projects/browse). Si no aparece, inscribirte en la [lista de espera](https://claude.com/form/projects).
2. Responder las tres decisiones y aprobar esta propuesta.
3. Cuando el repositorio exista, instalar la [Claude GitHub App](https://github.com/apps/claude) y darle acceso solo a ese repositorio.

**Bloquea el cierre de la fase 1**

4. En GitHub, abrir **Settings > Pages** del repositorio y elegir **GitHub Actions** como origen.
5. Jugar unos 10 minutos y calificar la animación y el control.

**Fase 3**

6. Pedir a 5 personas que jueguen sin explicarles nada. Basta con anotar si ganaron, en qué intento y dónde se confundieron, sin guardar sus datos.

No tienes que comprar nada, crear cuentas nuevas ni entregar claves.

## 13. Qué pasa cuando apruebes

| Se crea | Dónde | Cómo se deshace |
|---|---|---|
| Repositorio público `la-pluma-y-la-tinta` con esta propuesta, contrato, plan, `CLAUDE.md`, 6 agentes, 2 skills propias, 16 copiadas, guion de instalación y proyecto vacío de Phaser | Tu cuenta de GitHub | Lo borras en GitHub |
| Entorno `pluma-tinta` con la red y el guion de la sección 9 | claude.ai/code | Se archiva |
| Project "La pluma y la tinta" con coordinador, instrucciones y memoria | claude.ai/code | Se pausa, se archiva o se borra. Borrarlo es permanente |
| Un hilo de prueba y luego F1-01 y F1-02 | El Project | Se detienen y se cierran sus ramas |
| Sitio público del juego, al terminar F1-04 | GitHub Pages | Se desactiva en la configuración del repositorio |

El hilo de prueba no cambia el juego. Comprueba Node, Chrome, FFmpeg, los agentes, las skills, los dominios y una captura de Phaser. Al crear tu primer Project, Claude puede iniciar por su cuenta un hilo que explora el repositorio, y también consume tu plan.

La aprobación no autoriza gastar, usar tus conectores, publicar en otros sitios ni unir cambios a `main` sin tu visto bueno.

## Fuentes

Consultadas el 25 de diciembre de 2026. Las demás están enlazadas junto a cada dato.

- Claude: [Projects](https://code.claude.com/docs/en/claude-projects.md), [entornos en la nube](https://code.claude.com/docs/en/cloud-environments.md), [modelos](https://code.claude.com/docs/en/model-config.md)
- Phaser: [repositorio](https://github.com/phaserjs/phaser), [skills](https://github.com/phaserjs/skills), [documentación para agentes](https://phaser.io/llms.txt)
- Publicación: [crear un sitio en GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site), [precios de Render](https://render.com/pricing), [tráfico en Render](https://render.com/docs/outbound-bandwidth)
- Recursos: [licencia de Kenney](https://kenney.nl/support), [Underwater Ambient Pad](https://opengameart.org/content/underwater-ambient-pad)
- Alternativas: [Godot para web](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html), [KAPLAY](https://www.npmjs.com/package/kaplay), [Excalibur](https://www.npmjs.com/package/excalibur), [PixiJS](https://www.npmjs.com/package/pixi.js)
