# Créditos e investigación ASCII

## Implementación de este proyecto

La introducción de puntos/caracteres y el conversor de fotografías a ASCII son implementaciones originales para **Nuestro rincón**. Se utilizan Canvas 2D y APIs nativas del navegador: no se incorpora Three.js, aalib.js ni una biblioteca externa de conversión o partículas.

**Código externo copiado de los repositorios investigados: 0 fragmentos.** La investigación sirve como referencia conceptual, no como atribución de código incorporado. No se incorporaron dependencias GPL ni proyectos sin licencia verificable.

## Repositorios investigados

Las licencias siguientes fueron descargadas realmente desde sus URLs raw oficiales durante esta tarea; no se dedujeron sólo de la etiqueta de GitHub.

| Repositorio / autor | Licencia verificada | Fuente de licencia | Decisión |
| --- | --- | --- | --- |
| [three.js / AsciiEffect](https://github.com/mrdoob/three.js), autores de three.js (repositorio de mrdoob) | MIT; copyright «2010-2026 three.js authors» en el archivo consultado | [LICENSE raw](https://raw.githubusercontent.com/mrdoob/three.js/dev/LICENSE) | Referencia de efecto ASCII por luminancia y caracteres. No se copia código, no se incluye la biblioteca. |
| [aalib.js](https://github.com/mir3z/aalib.js), mir3z; titular «mirz» | MIT; copyright 2017 mirz | [LICENSE raw](https://raw.githubusercontent.com/mir3z/aalib.js/master/LICENSE) | Referencia de conversión de imágenes a ASCII en JavaScript. No se copia código ni se añade dependencia. |
| [ctree.js](https://github.com/MarketingPipeline/ctree.js), Marketing Pipeline | MIT; copyright 2024 Marketing Pipeline | [LICENSE raw](https://raw.githubusercontent.com/MarketingPipeline/ctree.js/main/LICENSE) | Referencia de árbol navideño ASCII para terminal; no es el renderer web utilizado. No se copia código. |

`AsciiEffect` documenta referencias propias a jsascii y Canvas-ASCII-Art. No se incorporó su implementación ni sus referencias transitivas; la licencia del repositorio principal no se utiliza como autorización genérica para copiar cualquier dependencia.

## Búsquedas y descartes

Se consultó la API pública de GitHub con `urllib.request`, sin token:

- [`ASCIIChristmasJS`](https://api.github.com/search/repositories?q=ASCIIChristmasJS): la respuesta obtenida tuvo 0 resultados. No se presenta como un proyecto encontrado ni como una licencia verificada.
- [`ascii christmas javascript`](https://api.github.com/search/repositories?q=ascii+christmas+javascript): permitió identificar `MarketingPipeline/ctree.js`; su licencia MIT se verificó además por descarga raw.
- [`aalib.js`](https://api.github.com/search/repositories?q=aalib.js): identificó `mir3z/aalib.js`; licencia MIT verificada por separado. No confundirlo con otros repositorios homónimos.
- [`image-to-ascii user:matthewrayfield`](https://api.github.com/search/repositories?q=image-to-ascii+user:matthewrayfield): 0 resultados; la URL candidata `https://raw.githubusercontent.com/matthewrayfield/image-to-ascii/master/LICENSE` devolvió 404. No se considera fuente licenciada ni se utiliza código de esa referencia no confirmada.
- [`ASCIIChristmas`](https://api.github.com/search/repositories?q=ASCIIChristmas): apareció `D-Ende/AsciiChristmasTree` sin licencia declarada en la respuesta. Descartado, sin copia de código. Una etiqueta ausente no establece que el repositorio sea reutilizable.

Algunas consultas de metadatos de repositorios devolvieron **HTTP 403 / rate limit exceeded**. Se deja constancia de esa limitación: no se inventaron resultados ni licencias para cubrirlas. Las tres licencias MIT listadas arriba sí devolvieron HTTP 200 con el texto completo. Las URLs apuntan a ramas móviles y describen lo observado en esta investigación, no un compromiso de licencia de futuras revisiones.

## Alcance

Este documento registra únicamente la investigación e implementación ASCII de esta tarea. No modifica la titularidad o licencia general del proyecto ni sustituye una auditoría de dependencias de todo el repositorio. Si en el futuro se incorpora código de terceros, habrá que conservar los avisos y satisfacer las condiciones de la licencia exacta de la revisión utilizada.
