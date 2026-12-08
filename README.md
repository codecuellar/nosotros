> **Modo actual: sin login y con toda la agenda compartida, por decisión del dueño.** Cualquier dispositivo con acceso al puerto por Wi-Fi o Tailscale puede ver y modificar recuerdos, fotos y compromisos completos. No habilitar Funnel ni publicar este puerto en Internet. No hay selector de identidad ni detalles privados por persona.

# Nuestro rincón · Agus & Mi amor

Web privada de pareja: calendario, ideas, Polaroids y collages A4. Conserva el diseño romántico original y los temas estacionales. **Ahora necesita el servidor Python: GitHub Pages no ejecuta la API.** No hay servicios externos para datos, registro público ni dependencias Python de terceros.

## Instalación actual

- Moto G6 Plus / Termux, Python 3.14, SQLite; servidor en `~/nosotros`.
- Escucha en `0.0.0.0:8787`, por LAN y Tailscale, sin abrir puertos del router. HTTP funciona, pero en Wi-Fi no cifra credenciales: usar sólo redes confiables y preferir HTTPS.
- Base, fotos, copias y estado de Tailscale fuera del repo: `~/nosotros-private/`.
- Las cuentas anteriores se conservan en SQLite por compatibilidad, pero no se usan ni se solicitan. No se borró ningún recuerdo.
- Los recuerdos existentes se conservan; las migraciones son aditivas. El JSON original y los respaldos permanecen fuera de GitHub.
- Activación HTTPS pendiente de autorizar el nuevo nodo `nosotros-moto` en la cuenta de su dueño. No se inventa una URL antes de que Tailscale la asigne.

**Guía completa:** [README-SERVIDOR.md](README-SERVIDOR.md): instalación, usuarios, importación, inicio, logs, backups y comandos Serve/Funnel en 443.

## CONFIG

Editar el objeto `CONFIG` al comienzo de `index.html`:

```js
nombres: ['Agus', 'Mi amor'],
bienvenida: 'Hay lugares que no son lugares. Son personas. Y el mío sos vos.',
bienvenidaMs: 5500,
tema: 'auto',
mesesFiestas: [11, 12, 1],
maxFotoPx: 1200,
calidadFoto: 0.85,
marca_privadaEmoji: '▫️',
```

`feriados` admite fechas `MM-DD` anuales o `AAAA-MM-DD` exactas. Confirmar traslados y puentes cada año. El selector de tema también se comparte como dato de la pareja. Los nombres se configuran en el código; no son los usuarios de login.

## Datos y modo sin conexión

IndexedDB conserva datos, fotos redimensionadas y una cola durable. Al reconectar, al abrir y cada cuatro segundos se envían pendientes y se consultan cambios desde el último cursor. IDs estables + `updated_at` por registro; gana el más reciente. Los borrados conservan `deleted_at`, evitando que reaparezcan por reintentos antiguos.

Fotos JPEG/PNG verificadas en el servidor, máximo **3 MB por foto** después del redimensionado. Datos y fotos no requieren cookies ni contraseñas. Se mantienen las comprobaciones de origen/CSRF y el bloqueo de archivos internos. Las fotos offline viven en IndexedDB, no en el caché público del service worker. Este último sólo se registra en contextos seguros.

PWA: abrir una vez con conexión, sin login; en Safari usar Compartir → Añadir a pantalla de inicio desde HTTPS. **iOS no garantiza sincronización con la aplicación cerrada**; se retoma al abrirla. Con servidor caído puede usarse la copia local en un contexto seguro. No borrar datos del navegador con pendientes sin exportarlos primero. Los datos offline no están cifrados en el navegador.

Ajustes permite exportar/importar JSON y migrar localStorage antiguo del **mismo origen**. Importar incorpora IDs faltantes sin duplicar ni borrar recuerdos actuales. GitHub Pages y el dominio privado tienen almacenamientos distintos: para pasar datos del primero al segundo se usa el JSON, no es posible leer automáticamente almacenamiento de otro dominio. El respaldo de esta instalación ya se migró desde terminal.

## Nuevas funciones

- **Series y películas:** dentro de Planes por hacer. Plataforma y póster opcionales, sugerido por, estado, comentarios, notas de ambos de 1 a 5 y progreso de temporada/episodio. Filtros y búsqueda incluidos. Los enlaces de póster se cargan directamente desde su origen: requieren conexión; subir la imagen permite guardarla offline.
- **Planes y calendario:** un ítem sigue siendo el mismo registro de su lista. Las actividades lo referencian mediante `ideaId`; la fecha y el estado planificado se derivan de esa relación. Desde un día se pueden seleccionar varios pendientes. Quitar una asignación conserva el historial cancelado y devuelve el ítem a pendiente.
- **Agenda compartida:** rangos de días y horarios opcionales. Cada compromiso puede indicar Agus o Agos para distinguir sus colores, pero cualquiera puede ver el título completo, editar o eliminar. No hay opción de privacidad por persona. Las etiquetas históricas de privacidad se conservan sin ocultar contenido. Los días posibles no tienen compromisos de ninguno; domingos y feriados configurados tienen prioridad visual.
- **Marcas:** opcionales, discretas y sincronizadas por día. Se configura el símbolo en `CONFIG.marca_privadaEmoji`; «Ocultar marcas» se guarda sólo en ese dispositivo.

Los medios amplían el JSON de `list_items`; `agenda_personal` y `marca_privada` son tablas nuevas. Todas usan el contador de sincronización, `updated_at` y `deleted_at` actuales. No se borran ni recrean tablas existentes. Se conserva IndexedDB y su cola; el service worker actualiza el shell sin cachear API ni fotos privadas.

Importar un JSON incorpora compromisos de ambos, sin duplicar IDs. Los respaldos del servidor contienen todas las tablas. Al quitar el login se conserva la cola local y se solicita una lectura completa para recuperar títulos antes ocultos, sin borrar recuerdos ni fotos.

## Inicio y mantenimiento

En el Moto:

```bash
cd ~/nosotros
bash server-ops/start.sh start
bash server-ops/start.sh status
# Sólo nuestra app, sin detener las demás:
bash server-ops/start.sh stop
```

Termux:Boot tiene una entrada independiente y tmux supervisa la app cada cinco segundos. Respaldos diarios de SQLite + fotos, conserva los últimos siete. No se reinicia el teléfono para probar Boot porque aloja otras apps. Android aún puede suspender Termux: excluirlo del ahorro de batería y mantener el teléfono conectado.

Logs y copia desde la PC:

```bash
ssh moto 'tail -n 100 -f ~/logs/nosotros.log'
scp -r 'moto:~/nosotros-private/respaldos' './Copias-Nosotros/'
```

La guía del servidor incluye copia manual, restauración segura y configuración HTTPS. Ni el repositorio ni GitHub contienen la base, fotos, contraseñas, JSON privado o estado de Tailscale.

## Arte ASCII e introducción

- Intro original en Canvas 2D: árbol 3D denso por etapas, nieve, estrella, cinta, base, regalos y adornos. Construcción y texto: 11,5 segundos. Después espera **5 segundos con TODO el texto visible** y hace un fundido de 520 ms. No se puede saltear. Si falla, el acceso se libera como máximo a los 20 segundos; con movimiento reducido muestra la escena estática y el texto completo durante 5 segundos.
- En `CONFIG.asciiIntro`, `mode` admite `auto`, `christmas` y `romantic`. Automático: árbol del 1 de noviembre al 6 de enero; corazón el resto del año. `durationMs` configura construcción/texto, `holdMs: 5000` la pausa de lectura, `maxPoints: 20000` limita puntos y `dpr: 1.5` limita resolución.
- Fecha local en español de Argentina; Navidad usa días civiles, sin errores por horario de verano. El 24 muestra Nochebuena, el 25 Feliz Navidad y después cuenta hacia el año siguiente.
- Tile **Arte ASCII**: ilustraciones originales, repetición del árbol completo y conversor de fotos. Permite elegir una foto del álbum o un archivo local, ancho, alfabeto y monocromo/color.
- **Guardar en galería** incorpora el PNG resultante como una foto normal con leyenda `ASCII · …`. Usa la misma cola offline, sincronización, respaldos y Polaroids. Elegir un archivo no sube automáticamente la foto original. También permite descargar PNG e imprimir en A4.
- Sin CDN, registro, claves ni dependencias nuevas. Renderer con atlas de glifos, cuadrícula de caracteres, buffer de profundidad, límite de puntos/DPR y objetivo de 30 fps. Las pruebas de emulación no garantizan rendimiento en un teléfono físico.
- Investigación y licencias: [CREDITOS.md](CREDITOS.md). La implementación final es propia; no se copió código del reel ni de los repositorios investigados.
- Respaldos previos en `respaldo/pre-ascii/`, excluidos de Git. El despliegue valida todos los archivos antes de reiniciar únicamente `nosotros`; si falla, restaura el código anterior sin reemplazar recuerdos nuevos.

## Frases y decoración animada

Las nueve citas proporcionadas están en `LITERARY_QUOTES`, dentro de `index.html`.
Inicio, Planes y Fotos muestran **la misma única frase** durante cada bloque de 12 horas;
cambia a las 00:00 y 12:00 de Argentina. El orden pseudoaleatorio es compartido entre
dispositivos con el reloj correcto, estable al recargar y sin repetir frases consecutivas.
No requiere guardar preferencias ni modificar SQLite. La página abierta actualiza la frase
con un temporizador y también al volver de segundo plano. Tipografía serif local, sin CDN.
Las luces titilan de forma escalonada y el arbolito SVG se balancea con adornos animados;
se respeta la preferencia de movimiento reducido.

## Verificación

Contrato del service worker, sin datos personales:

```bash
node server-ops/verify-sw.cjs
```

La verificación ASCII se realiza con SQLite temporal, dos contextos de navegador sin cookies de autenticación, PNG sintético y Chromium/WebKit. Incluye fechas, intro no salteable, conversión, PNG/A4 y recepción desde el segundo dispositivo, además de recarga offline. Evidencias y herramientas locales se excluyen de Git. Las pruebas históricas de autenticación corresponden al modo anterior; no describen el acceso actual sin contraseña.

## Archivos y seguridad

`index.html` conserva la presentación; `sync.js` implementa persistencia compartida; `server/` contiene API, administración y copias; `server-ops/` contiene scripts Termux y Tailscale; `manifest.json`, `sw.js` e íconos permiten el arranque offline. La versión anterior está guardada localmente como `respaldo/index-localstorage.html`, fuera del commit. Los originales del directorio padre no se modificaron.

Para instalar desde cero: clonar el repo, seguir la guía de servidor e iniciar con datos fuera del repositorio. No es necesario crear cuentas. Nunca publicar `data/`, `uploads/`, `.env`, `respaldo/`, `respaldos/` ni claves de Tailscale. El código es público; los recuerdos quedan en el Moto y son accesibles a quienes alcancen su puerto por LAN/Tailscale.
