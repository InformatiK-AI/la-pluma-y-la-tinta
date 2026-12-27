# La pluma y la tinta

Minijuego 2D de unos 3 minutos para navegador de computador. Un ratón con una pluma cruza una biblioteca hundida, aprende a absorber tinta y se enfrenta a un monstruo de tinta.

Está en construcción. Por ahora se puede recorrer el nivel completo, con formas grises, hasta la sala final. La pelea todavía no existe.

## Probarlo en tu computador

Necesitas Node.js 22.12 o superior.

```bash
npm ci
npm run dev
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Abre el juego en modo de desarrollo |
| `npm run verificar` | Revisa formato, licencias, tipos y pruebas, y compila |
| `npm run licencias` | Comprueba que cada archivo externo del juego esté en `docs/licencias.csv` con una licencia admitida: CC0, OFL o de código abierto |
| `npm run archivo` | Crea `archivo/juego.html`: el juego en un solo archivo, que se abre con doble clic y sin conexión |
| `npm run prueba:sala` | Tras compilar, juega la sala de prueba (`?ver=sala`) en Chrome con teclado y mando simulado, y mide el salto y las acciones |
| `npm run captura` | Abre la versión compilada en Chrome y guarda una captura en `capturas/` |
| `npm run prueba:navegador` | Tras compilar, corre las pruebas de navegador en Chrome y Firefox |

## Vistas

Se agregan al final de la dirección del juego.

| Vista | Qué muestra |
|---|---|
| `?medir=1` | El nivel con la fluidez: el resultado queda fijo al llegar a la sala final. La meta es 95 % de los cuadros en 20 ms o menos |
| `?ver=sala` | La sala de prueba del control, con daño en la tecla H |
| `?ver=arte` | Las animaciones, una por una |

## Pruebas y publicación

Cada pull request corre `npm run verificar` y las pruebas de navegador. Cada cambio en `main`, además, publica el juego en GitHub Pages y prueba el enlace.

Para correr solo Chrome, o para probar un sitio ya publicado:

```bash
npm run prueba:navegador -- --project=chrome
GAME_URL=https://<cuenta>.github.io/<repositorio>/ npm run prueba:navegador -- smoke
# La primera vez, para correr Firefox en un computador:
npx playwright install firefox
```

Las capturas quedan en `capturas/navegador/`. `CHROME_PATH` elige otro Chrome.

## Documentos

- [Propuesta](docs/propuesta.md)
- [Contrato técnico](docs/contrato.md)
- [Plan de tareas](docs/plan.md)
- [Licencias de recursos externos](docs/licencias.csv)

Hecho con [Phaser](https://phaser.io). Las skills copiadas en `.claude/skills/` conservan su licencia: MIT las de Phaser y Apache 2.0 `web-game-playtest` y `level-design`.
