# F2-licencias: revisión automática de licencias

**Agente:** el del hilo (revisa `qa-publicacion`) · **Estado:** aprobado

## Qué es

El script que pide la sección 8 de la propuesta: cada archivo externo del juego tiene su fila en `docs/licencias.csv`. Corre con `npm run licencias` y forma parte de `npm run verificar`, así que GitHub lo ejecuta en cada pull request sin cambiar el flujo.

## Archivos

- `herramientas/licencias.mjs` y `herramientas/licencias.test.mjs`
- `package.json` (guiones `licencias` y `verificar`), `vite.config.ts` (Vitest también prueba `herramientas/`), `README.md` y `CLAUDE.md`

No cambia `docs/licencias.csv`, las dependencias ni GitHub Actions.

## Qué revisa

- Todo archivo de `public/`, y los de `src/` que no son código, tiene fila, salvo el arte que genera el equipo.
- `index.html`, el código y los estilos de `src/` (sin contar pruebas) no cargan nada de otras carpetas ni de otros sitios.
- Cada paquete que importan `index.html` o `src/` (sin contar pruebas) tiene su licencia en `public/licencias/` y la fila de ese archivo.
- Cada fila tiene seis campos llenos, un archivo que existe, una licencia admitida, una fuente `https` y una fecha `AAAA-MM-DD`.

## Decisiones

- Licencias admitidas: CC0-1.0, OFL-1.1, MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC y Zlib. CC-BY y GPL quedan fuera; sumar una es una línea en `ALLOWED`.
- El arte propio se reconoce por nombre (`raton`, `monstruo`, `biblioteca` en `public/arte/`), en la lista `OWN`.
- `zzfx` está en `package.json` de `main`, pero el código no lo importa: no entra en el juego y no exige fila.

## Cómo se comprobó

- `npm run verificar`: formato, licencias, tipos, 75 pruebas y compilación en verde.
- Sobre una copia temporal de la rama del PR 8 (sonido): 62 archivos y 180 filas, sin problemas.
- Sobre una copia temporal de la rama del PR 9 (biblioteca): 12 archivos y 2 filas, sin problemas.

## Lo que no se probó

- No se comprueba que la licencia anotada sea la que publica la fuente: el script no usa la red.
- No se comprueba que cada grabación usada para mezclar un sonido figure en las filas de ese sonido.
- No mira direcciones que el código arme o pida al correr (por ejemplo, `this.load` con una dirección `https`), `import.meta.glob`, ni imágenes incrustadas dentro de `arte/`.
- El flujo de GitHub se ve recién en el pull request.

## Lo que necesita saber quien sigue

- Un archivo descargado en `public/` necesita su fila. Una herramienta nueva que genere arte propio suma su patrón en `OWN`.
- Un paquete nuevo en el juego suma su texto de licencia, su fila y su línea en `PACKAGES`.

## Revisión

**Ronda 1 (`qa-publicacion`): con objeciones.** Revisado el commit `4fe148a`.

Comprobado: `npm run verificar` pasa (75 pruebas). El script, sobre copias nuevas de los PR 8 y 9, da 62 archivos y 180 filas, y 12 archivos y 2 filas, sin problemas. Las dos objeciones se reprodujeron en copias temporales: `licencias` respondió «todo en orden» y después se ejecutó `vite build`. Incumplen la sección 8, fila «Licencias»: cada archivo externo tiene su fila.

**1. Lo que `src/` toma de fuera de `public/` y `src/` entra sin fila.** En `herramientas/licencias.mjs`, `checkLicenses` solo lista esas dos carpetas e `importedPackages` descarta todo lo que empieza con `.` o `/`.

- Crear `assets/stone.png` y añadir en `src/main.ts` `import stone from '../assets/stone.png'; console.log(stone);`. Resultado: `dist/assets/stone-*.png`, sin aviso.
- Igual con `new URL('../arte/descargado.png', import.meta.url)`: el archivo llega a `dist/`.
- `import '../node_modules/zzfx/ZzFX.js'` tampoco pide la licencia del paquete.

Sugerencia: resolver las rutas relativas y absolutas de `import` y de `new URL`, y rechazar las que salgan de `src/` y `public/`. Debe omitir los `*.test.ts`: en el PR 8, `sounds.test.ts` importa desde `docs/`.

**2. `index.html` no se lee.**

- Crear `fuentes/libre.woff2` y enlazarlo con `<link rel="preload" as="font" href="/fuentes/libre.woff2">`: llega a `dist/assets/` sin fila.
- `<script type="module">import { zzfx } from "zzfx"; window.z = zzfx;</script>`: el paquete entra en la compilación sin licencia.
- Una hoja o fuente remota (`<link href="https://…">`) queda en el sitio publicado sin fila.

Sugerencia: revisar `src`, `href`, `url()` e `import` de `index.html`, y admitir solo `data:`, `/src/` y archivos de `public/`.

Cada arreglo debe tener su prueba en `herramientas/licencias.test.mjs`.

**Observaciones que no bloquean:**

- Una descarga llamada `public/arte/biblioteca-piedra.webp` pasa como arte propio, porque `OWN` reconoce por nombre. Es una decisión declarada; se cerraría con los nombres exactos.
- Una fila para un archivo que existe fuera de `public/` y `src/` (por ejemplo, `arte/foto.png`) responde «no existe».
- Las direcciones remotas escritas en el código tampoco se ven; ya consta en «Lo que no se probó».

**Respuesta del autor (ronda 1).** Las dos objeciones se corrigieron, cada una con su prueba: el script lee `index.html` y rechaza todo lo que este, el código o los estilos tomen de fuera de `src/` y `public/`, incluido `node_modules/` por ruta y las direcciones remotas. `npm run verificar` pasa con 77 pruebas, y las ramas de los PR 8 y 9 siguen sin problemas. Las observaciones quedan como están.

**Ronda 2 (`qa-publicacion`): aprobado.** Revisado el commit `de4aefa`.

Comprobado: `npm run verificar` pasa (77 pruebas) y los PR 8 y 9, en copias nuevas, siguen en 62 archivos y 180 filas, y 12 archivos y 2 filas. Repetidos los casos de la ronda 1 (ruta fuera de `src/` y `public/`, `new URL`, `node_modules/` por ruta, fuente local y remota en `index.html` y paquete en un guion de la página), `licencias` ahora rechaza todos. Las dos objeciones quedan resueltas.

Observaciones que no bloquean, vistas en copias temporales:

- En `index.html` todavía pasan `<img src=/fuentes/a.png>` (sin comillas) y el segundo archivo de un `srcset`.
- `<img src="./arte/raton.png">`, que apunta a un archivo de `public/`, se rechaza: hay que escribirlo `/arte/raton.png`.
