# La pluma y la tinta

Minijuego 2D para navegador de computador con Phaser 4.3.0, TypeScript y Vite. Es un sitio estático, sin servidor ni datos de jugadores.

## Comandos

- `npm ci`: instala las versiones fijas. Hazlo al empezar cada hilo. En la nube, antepone `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`.
- `npm run verificar`: formato, licencias, tipos, pruebas y compilación. Debe pasar antes de entregar.
- `npm run build && npm run captura`: abre el juego en Chrome y guarda `capturas/inicio.png`. En la nube usa `CHROME_PATH`.

## Dónde va cada cosa

| Ruta | Contenido |
|---|---|
| `src/reglas/` | Reglas del juego, sin importar Phaser |
| `src/escenas/` | Escenas de Phaser; usan las reglas |
| `arte/` | Dibujos SVG y poses |
| `public/arte/`, `public/audio/` | Archivos generados o elegidos que carga el juego |
| `herramientas/` | Guiones de Node |
| `docs/contrato.md` | Medidas, nombres y números compartidos |
| `handoffs/` | Un registro por entrega |

Los números del contrato se repiten en `src/reglas/contract.ts`. Cambia ambos en el mismo pull request.

## Convenciones

- Código, nombres y comentarios en inglés. Documentos y textos del juego en español neutro.
- Conventional Commits, sin atribución a IA ni `Co-Authored-By`.
- Versiones exactas en `package.json`. Una dependencia nueva requiere aprobación del usuario.
- El repositorio es público: no subas claves, correos, datos personales ni rutas locales.
