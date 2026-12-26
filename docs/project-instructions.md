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
