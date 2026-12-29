# MandoLab

![Esquema de marcha y paro dibujado con MandoLab](img/marcha-paro.svg)

Editor y simulador de esquemas eléctricos de mando y automatismos. Funciona en el navegador, sin
instalar nada y sin conexión.

**[Usar MandoLab en línea](https://fulgenl.github.io/mandolab/)**, sin descargar nada.

## Empezar en tu equipo

1. [Descarga el ZIP](https://github.com/Fulgenl/mandolab/releases/download/v1.3.0/MandoLab-1.3.0.zip) y descomprime la carpeta entera.
2. Abre `index.html` con doble clic.
3. Pulsa «Ver ejemplos», carga uno y ejecútalo con `F5`.

La guía completa está en `guia.html`, también en inglés, francés, alemán, italiano, portugués y ruso
(`guia-en.html` … `guia-ru.html`).

## Qué hace

- 60 componentes con símbolos según UNE-EN 60617 y trece esquemas de ejemplo.
- Simulación de contactores, temporizadores, sensores, térmicos, diferenciales y cortocircuitos.
  Las cargas resistivas en serie, como dos lámparas, comparten la tensión.
- Práctica guiada con tres retos que se corrigen ejecutando el circuito.
- Cálculo orientativo de la caída de tensión y de la corriente de cortocircuito, con reactancia,
  arranque de motores y sugerencia de sección.
- Autómata compacto programable, con vista en contactos.
- Neumática: cilindros, válvulas, reguladores y electroválvulas.
- Medidas de voltios, amperios y ohmios, animación del recorrido de la corriente y lecturas que se
  pueden mover u ocultar.
- Interfaz y PDF en español, inglés, francés, alemán, italiano, portugués y ruso.
- Proyectos de varias páginas, revisión del esquema y lista de piezas y cables.
- Importa `.cad` de CADe SIMU y `.dxf` de texto. Exporta PDF, SVG, PNG y CSV.
- Los datos se quedan en tu equipo: no hay cuentas, telemetría ni servidores.

## Navegadores

Comprobado en Microsoft Edge y en Firefox 162, en Windows. Chrome usa el mismo motor que Edge. Safari, Linux y
macOS no se han probado. Está pensado para una ventana de al menos 980 px de ancho, con ratón y teclado.
Las guías traducidas están revisadas de forma automática; falta que las lea un hablante nativo de cada idioma.

## Límites

El cálculo de cables es orientativo: usa una reactancia fija de 0,08 Ω/km y un arranque estándar de motor
(6 veces la corriente nominal y coseno 0,35), y no elige protecciones. La sección que sugiere es una
orientación, no un proyecto. La práctica corrige el cableado, no la calidad del montaje.
Los termostatos, presostatos y el flotador se accionan a mano: no leen una temperatura, presión o nivel
reales ni tienen consigna numérica. El autómata no imita a ninguna marca ni se conecta a equipos reales, y el
aire se simula sin presiones ni caudales exactos. Es una herramienta para aprender y diseñar: antes de montar
una instalación real, el esquema debe revisarlo un técnico cualificado.

## Fallos y sugerencias

Abre un aviso en [Issues](https://github.com/Fulgenl/mandolab/issues) y cuenta qué hacías, qué esperabas y qué
pasó. Si adjuntas un plano, revisa antes que no lleve datos personales: será público.

## Créditos

- **Fulgenl:** idea, dirección del proyecto y pruebas con planos reales.
- **DejaVu Sans:** letra usada en los PDF en ruso ([licencia](js/io/LICENSE-DejaVu.txt)).
- **Claude (Anthropic) y DeepSeek:** programación asistida por inteligencia artificial.

Mencionarlos no implica que Anthropic o DeepSeek respalden el proyecto.

## Licencia

Copyright (C) 2026 Fulgenl. Software libre bajo la [GNU GPL v3](LICENSE): puedes usarlo, modificarlo y
compartirlo; si repartes una versión modificada, debe llevar la misma licencia y su código. Se ofrece sin
garantía.

MandoLab es un proyecto independiente, sin relación con CADe SIMU ni con su autor.
