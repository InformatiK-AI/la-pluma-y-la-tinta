# F2-licencias: revisión automática de licencias

**Agente:** el del hilo (revisa `qa-publicacion`) · **Estado:** en revisión

## Qué es

El script que pide la sección 8 de la propuesta: cada archivo externo del juego tiene su fila en `docs/licencias.csv`. Corre con `npm run licencias` y forma parte de `npm run verificar`, así que GitHub lo ejecuta en cada pull request sin cambiar el flujo.

## Archivos

- `herramientas/licencias.mjs` y `herramientas/licencias.test.mjs`
- `package.json` (guiones `licencias` y `verificar`), `vite.config.ts` (Vitest también prueba `herramientas/`), `README.md` y `CLAUDE.md`

No cambia `docs/licencias.csv`, las dependencias ni GitHub Actions.

## Qué revisa

- Todo archivo de `public/`, y los de `src/` que no son código, tiene fila, salvo el arte que genera el equipo.
- Cada paquete que importa `src/` (sin contar pruebas) tiene su licencia en `public/licencias/` y la fila de ese archivo.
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
- No mira direcciones externas que el código pudiera cargar al correr, ni imágenes incrustadas dentro de `arte/`.
- El flujo de GitHub se ve recién en el pull request.

## Lo que necesita saber quien sigue

- Un archivo descargado en `public/` necesita su fila. Una herramienta nueva que genere arte propio suma su patrón en `OWN`.
- Un paquete nuevo en el juego suma su texto de licencia, su fila y su línea en `PACKAGES`.

## Revisión
