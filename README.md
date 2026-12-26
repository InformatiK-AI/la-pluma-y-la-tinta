# La pluma y la tinta

Minijuego 2D de unos 3 minutos para navegador de computador. Un ratón con una pluma cruza una biblioteca hundida, aprende a absorber tinta y se enfrenta a un monstruo de tinta.

Está en construcción. Por ahora se puede probar una sala gris con el ratón, un charco y un bloque para golpear.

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
| `npm run verificar` | Revisa formato, tipos y pruebas, y compila |
| `npm run archivo` | Crea `archivo/sala.html`: el juego en un solo archivo, que se abre con doble clic y sin conexión |
| `npm run prueba:sala` | Tras compilar, juega la sala en Chrome con teclado y mando simulado, y mide el salto y las acciones |
| `npm run captura` | Abre la versión compilada en Chrome y guarda una captura en `capturas/` |

## Documentos

- [Propuesta](docs/propuesta.md)
- [Contrato técnico](docs/contrato.md)
- [Plan de tareas](docs/plan.md)
- [Licencias de recursos externos](docs/licencias.csv)

Hecho con [Phaser](https://phaser.io). Las skills copiadas en `.claude/skills/` conservan su licencia: MIT las de Phaser y Apache 2.0 `web-game-playtest` y `level-design`.
