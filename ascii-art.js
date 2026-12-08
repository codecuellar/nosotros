/* Nosotros · Taller ASCII. Se carga después de los helpers de index.html y sync.js. */
(() => {
  'use strict';
  const MAX_BYTES = 3 * 1024 * 1024;
  const MIME = /^(image\/(?:png|jpeg|webp|gif|avif|bmp))$/i;
  const DATA = /^data:image\/(?:png|jpeg|webp|gif|avif|bmp);base64,/i;
  const alphabets = {classic: ' .:-=+*#%@', blocks: ' ░▒▓█', fine: ' .,:;irsXA253hMHGS#9B&@'};
  const pieces = [
    {title: 'Un arbolito para dos', note: 'La mejor luz es encontrarnos.', art: [
      '            *', '           /+\\', '          /o *\\', '         /_ + _\\', '        / * o + \\', '       /o + * o \\', '      /____+______\\', '           | |', '        ___|_|___', '       [__]   [__]', '      vos  +  yo']},
    {title: 'Abrigo de corazón', note: 'Un poquito de vos en cada invierno.', art: [
      '      ** **     ** **', '    **     ** **     **', '   *         *         *', '   *     VOS + YO       *', '    *                 *', '      *             *', '        *         *', '          *     *', '            * *', '             *']},
    {title: 'Mi regalo favorito', note: 'No entra en una caja: sos vos.', art: [
      '        __      __', '       /  \\    /  \\', '       \\___\\__/___/', '      .-----++-----.', '      |  *  ||  *  |', '    .-+-----++-----+-.', '    |       ||       |', '    |  PARA || VOS   |', '    |       ||       |', '    +-------++-------+']},
    {title: 'Frío afuera, amor adentro', note: 'Nuestro muñeco pide un abrazo.', art: [
      '        _______', '       |_______|', '        (o > o)', '       /(  v  )\\', '   ---/==/==/==\\---', '     /    o     \\', '    (     o      )', '     \\__________/', '      /  *  *  \\', '     (  ABRAZO  )', '      \\________/']},
    {title: 'La misma estrella', note: 'Aunque estemos lejos, miramos la misma luz.', art: [
      '             /\\', '            /  \\', '       ____/    \\____', '       \\            /', '        \\  JUNTOS  /', '        /          \\', '       /____    ____\\', '            \\  /', '             \\/', '         .   +   .']},
    {title: 'Nuestra casita', note: 'Hogar es donde te quedás conmigo.', art: [
      '     *       .        *', '           /\\     ~', '          /  \\   | |', '         /____\\__|_|', '        /            \\', '       /______________\\', '       |  []      []  |', '       |      __     |', '       |  +  |  | +  |', '       |_____|__|____|', '        huellitas de dos']}
  ];
  let root = null, observer = null, epoch = 0, busy = false, file = null, result = null;
  const find = id => root?.querySelector('#' + id);
  const pause = () => new Promise(resolve => setTimeout(resolve, 0));
  const active = token => token === epoch && root?.isConnected && root.classList.contains('on') && view === 'ascii';
  const status = message => { if (find('asciiStatus')) find('asciiStatus').textContent = message; };
  const localPhotos = () => state.photos.filter(photo => DATA.test(images[photo.id] || ''));

  function photoOptions() {
    const select = find('asciiPhoto');
    if (!select || document.activeElement === select) return;
    const selected = select.value;
    const photos = localPhotos();
    select.innerHTML = '<option value="">Elegí una foto guardada…</option>' + photos.map((photo, index) =>
      `<option value="${esc(photo.id)}">${esc((photo.caption || 'Recuerdo ' + (index + 1)).slice(0, 100))}</option>`).join('');
    if (photos.some(photo => photo.id === selected)) select.value = selected;
  }

  function controls() {
    if (!root) return;
    root.setAttribute('aria-busy', String(busy));
    ['asciiFile', 'asciiPhoto', 'asciiWidth', 'asciiCharset', 'asciiColor', 'asciiConvert'].forEach(id => {
      if (find(id)) find(id).disabled = busy;
    });
    ['asciiSave', 'asciiPNG', 'asciiPrint'].forEach(id => {
      if (find(id)) find(id).disabled = busy || !result || (id === 'asciiSave' && !!result.savedId);
    });
  }

  function render() {
    const host = document.getElementById('v-ascii');
    if (!host) return;
    if (host === root && find('asciiConvert')) { photoOptions(); controls(); return; }
    epoch++;
    observer?.disconnect();
    root = host;
    root.innerHTML = `<header class="sectionhead ascii-heading"><div><p class="ascii-eyebrow">HECHO DE LETRAS, LLENO DE NOSOTROS</p><h2>Pequeños trazos de amor</h2><p>Navidad, abrazos y recuerdos, un carácter a la vez.</p></div><button type="button" class="ascii-button ascii-replay">Volver a ver el arbolito</button></header>
      <div class="ascii-gallery" aria-label="Galería de ilustraciones originales en caracteres">${pieces.map((piece, index) => `<article class="ascii-card" style="--ascii-delay:${index * .35}s"><span class="ascii-card-number" aria-hidden="true">0${index + 1}</span><pre role="img" aria-label="${esc(piece.title)}">${esc(piece.art.join('\n'))}</pre><h3>${esc(piece.title)}</h3><p>${esc(piece.note)}</p></article>`).join('')}</div>
      <section class="ascii-workshop" aria-labelledby="asciiWorkshopTitle"><div class="ascii-workshop-intro"><p class="ascii-eyebrow">DE FOTO A RECUERDO TIPOGRÁFICO</p><h3 id="asciiWorkshopTitle">Tu foto, en otro idioma</h3><p>Elegí una foto o probá con un archivo de este dispositivo. El original nuevo no se sube: solo se comparte el resultado si tocás Guardar.</p></div>
      <div class="ascii-workspace"><div class="ascii-settings">
        <label for="asciiPhoto">Una foto de nuestros recuerdos</label><select id="asciiPhoto"><option value="">Elegí una foto guardada…</option></select>
        <span class="ascii-or">o una imagen de este dispositivo</span><label for="asciiFile">Archivo local (PNG, JPG, WebP, GIF, AVIF o BMP)</label><input id="asciiFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp" aria-describedby="asciiPrivacy"><small id="asciiPrivacy">Máximo 30 MB. Se procesa aquí, sin enviar el original.</small>
        <label for="asciiWidth">Detalle · columnas (40 a 140)</label><input id="asciiWidth" type="number" min="40" max="140" step="1" value="90" inputmode="numeric">
        <label for="asciiCharset">Familia de caracteres</label><select id="asciiCharset"><option value="classic">Clásicos · @%#*+=-:.</option><option value="blocks">Bloques · █▓▒░</option><option value="fine">Detalle fino · letras y símbolos</option></select>
        <label for="asciiColor">Tinta sobre fondo negro</label><select id="asciiColor"><option value="mono">Blanco y negro</option><option value="color">Colores de la foto</option></select>
        <button type="button" class="ascii-button ascii-primary" id="asciiConvert">Crear mi ASCII</button>
      </div><div class="ascii-output"><div class="ascii-canvas-wrap"><canvas id="asciiCanvas" width="600" height="400" role="img" aria-label="Vista previa de tu foto convertida a caracteres" hidden>Tu navegador necesita admitir canvas para convertir fotos.</canvas><p id="asciiPlaceholder">Un recuerdo nuevo<br><span>empieza con una foto.</span></p></div><p id="asciiStatus" role="status" aria-live="polite">Tu resultado aparecerá acá. Las imágenes muy verticales usan menos columnas para mantener la proporción.</p>
        <label for="asciiCaption">Unas palabras para este recuerdo</label><input id="asciiCaption" type="text" maxlength="240" value="Nuestro recuerdo, letra por letra" placeholder="Escribí un pie de foto…">
        <div class="ascii-actions"><button type="button" class="ascii-button ascii-primary" id="asciiSave" disabled>Guardar en recuerdos</button><button type="button" class="ascii-button" id="asciiPNG" disabled>Descargar PNG</button><button type="button" class="ascii-button" id="asciiPrint" disabled>Imprimir A4</button><button type="button" class="ascii-button ascii-open-photos">Ver nuestros recuerdos</button></div>
      </div></div></section>`;
    find('asciiFile').addEventListener('change', event => {
      file = event.target.files[0] || null;
      if (file) { find('asciiPhoto').value = ''; status('Archivo local elegido. Tocá Crear mi ASCII para probarlo.'); }
    });
    find('asciiPhoto').addEventListener('change', () => {
      if (find('asciiPhoto').value) { file = null; find('asciiFile').value = ''; }
    });
    find('asciiWidth').addEventListener('change', () => {
      find('asciiWidth').value = columns();
    });
    find('asciiConvert').addEventListener('click', convert);
    find('asciiSave').addEventListener('click', save);
    find('asciiPNG').addEventListener('click', download);
    find('asciiPrint').addEventListener('click', print);
    root.querySelector('.ascii-open-photos').addEventListener('click', () => go('photos'));
    root.querySelector('.ascii-replay').addEventListener('click', () => {
      if (window.AsciiIntro?.replay) window.AsciiIntro.replay();
      else toast('El arbolito todavía se está preparando.');
    });
    observer = new MutationObserver(() => {
      if (!root.classList.contains('on')) epoch++;
    });
    observer.observe(root, {attributes: true, attributeFilter: ['class']});
    photoOptions();
    if (result) showResult();
    controls();
  }

  function columns() {
    const n = Number(find('asciiWidth')?.value);
    return Math.max(40, Math.min(140, Math.round(Number.isFinite(n) && n ? n : 90)));
  }

  function showResult() {
    const canvas = find('asciiCanvas');
    if (!canvas || !result) return;
    canvas.width = result.canvas.width;
    canvas.height = result.canvas.height;
    canvas.getContext('2d').drawImage(result.canvas, 0, 0);
    canvas.hidden = false;
    find('asciiPlaceholder').hidden = true;
    status(`${result.cols} columnas × ${result.rows} filas · ${canvas.width} × ${canvas.height} px · ${Math.ceil(result.blob.size / 1024)} KB. ${result.savedId ? 'Guardado en nuestros recuerdos.' : 'Listo para guardar, descargar o imprimir.'}`);
  }

  const pngBlob = canvas => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('No se pudo crear el PNG.')), 'image/png'));
  const dataURL = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(blob);
  });

  async function convert() {
    if (busy) return toast('Esperá a que termine la operación actual.');
    if (!root || view !== 'ascii' || !root.classList.contains('on')) return;
    const sourceFile = file, selected = find('asciiPhoto').value;
    if (!sourceFile && !selected) return toast('Elegí una foto guardada o un archivo local.');
    if (sourceFile && (!MIME.test(sourceFile.type) || sourceFile.size > 30 * 1024 * 1024)) {
      return toast('Usá una imagen PNG, JPG, WebP, GIF, AVIF o BMP de hasta 30 MB.');
    }
    const source = sourceFile ? null : images[selected];
    if (!sourceFile && !DATA.test(source || '')) return toast('Esa foto todavía no está disponible en este dispositivo.');
    const requestedCols = columns(), charset = alphabets[find('asciiCharset').value] || alphabets.classic;
    const color = find('asciiColor').value === 'color', token = ++epoch;
    find('asciiWidth').value = requestedCols;
    busy = true; controls(); status('Dibujando tu recuerdo, carácter a carácter…');
    toast('Preparando tu foto en ASCII…');
    let objectURL;
    try {
      await pause();
      if (!active(token)) return;
      objectURL = sourceFile ? URL.createObjectURL(sourceFile) : null;
      // Local files are not sent to Shared and are never put in the shared photo cache.
      const image = sourceFile ? await new Promise((resolve, reject) => {
        const im = new Image(); im.onload = () => resolve(im); im.onerror = () => reject(new Error('No se pudo abrir la imagen. Probá con JPG o PNG.')); im.src = objectURL;
      }) : await loadImage(source);
      if (!active(token)) return;
      const width = image.naturalWidth, height = image.naturalHeight;
      if (!width || !height || width * height > 60000000) throw new Error('La imagen es demasiado grande. Reducila a menos de 60 megapíxeles.');
      // A glyph is half as wide as it is tall. Cap portrait rows before allocating canvases.
      const aspect = height / width;
      const cols = Math.min(requestedCols, Math.max(1, Math.floor(150 / (aspect * .5))));
      const rows = Math.max(1, Math.min(150, Math.round(cols * aspect * .5)));
      const sample = document.createElement('canvas'); sample.width = cols; sample.height = rows;
      const ctx = sample.getContext('2d', {willReadFrequently: true});
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cols, rows);
      // Contain extreme panoramas/portraits without stretching or cutting the original.
      const scale = Math.min(cols / width, rows * 2 / height);
      const dw = width * scale, dh = height * scale / 2;
      ctx.drawImage(image, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
      const pixels = ctx.getImageData(0, 0, cols, rows).data;
      const cell = Math.max(4, Math.min(8, Math.floor(1200 / cols), Math.floor(1200 / (rows * 2))));
      const output = document.createElement('canvas'); output.width = cols * cell; output.height = rows * cell * 2;
      const ink = output.getContext('2d');
      ink.fillStyle = '#000'; ink.fillRect(0, 0, output.width, output.height);
      ink.font = `${cell * 2}px "Courier New", monospace`;
      ink.textAlign = 'center'; ink.textBaseline = 'middle';
      for (let y = 0; y < rows; y++) {
        if (y % 20 === 0) { await pause(); if (!active(token)) return; }
        for (let x = 0; x < cols; x++) {
          const p = (y * cols + x) * 4, r = pixels[p], g = pixels[p + 1], b = pixels[p + 2];
          const brightness = (.2126 * r + .7152 * g + .0722 * b) / 255;
          const glyph = charset[Math.round(brightness * (charset.length - 1))];
          if (glyph === ' ') continue;
          ink.fillStyle = color ? `rgb(${r},${g},${b})` : '#fff';
          // maxWidth keeps wide Unicode blocks inside their fixed-width cell.
          ink.fillText(glyph, (x + .5) * cell, (y + .5) * cell * 2, cell);
        }
      }
      const blob = await pngBlob(output);
      if (!active(token)) return;
      if (blob.size >= MAX_BYTES) throw new Error('El resultado supera 3 MB. Probá menos columnas o blanco y negro.');
      result = {canvas: output, blob, cols, rows, savedId: null};
      showResult(); toast('Tu recuerdo ASCII está listo ♥');
      return {width: output.width, height: output.height, columns: cols, rows, bytes: blob.size};
    } catch (error) {
      if (active(token)) { status('No pudimos convertir esta imagen. Tu último resultado se conserva.'); toast(error.message || 'No se pudo convertir la imagen.'); }
    } finally {
      if (objectURL) URL.revokeObjectURL(objectURL);
      busy = false; controls();
    }
  }

  async function save() {
    if (busy) return toast('Esperá a que termine la operación actual.');
    if (!result) return toast('Primero creá tu recuerdo ASCII.');
    if (result.savedId) return toast('Este resultado ya está en nuestros recuerdos.');
    if (typeof Shared === 'undefined' || Shared.locked || !db) return toast('Esperá a que abra el almacenamiento local.');
    const captured = result, captionText = (find('asciiCaption')?.value || '').trim().replace(/^ASCII\s*[·:—-]?\s*/i, '');
    const caption = 'ASCII · ' + (captionText || 'Nuestro recuerdo, letra por letra');
    const token = epoch;
    busy = true; controls(); toast('Guardando el resultado en nuestros recuerdos…');
    try {
      const png = await dataURL(captured.blob);
      if (!active(token)) return;
      const id = uid();
      await Shared.putPhoto(id, png, true);
      // Once the durable blob is written, finish its metadata even if navigation changed.
      if (!update(s => s.photos.unshift({id, caption, date: today(), rotation: 0}))) {
        throw new Error('No se pudo guardar el recuerdo. Descargá el PNG para conservarlo.');
      }
      captured.savedId = id;
      Promise.resolve(Shared.sync()).catch(() => { /* Shared retains its existing offline queue. */ });
      if (active(token)) { showResult(); photoOptions(); toast('Guardado ♥ Se sincroniza con nuestros recuerdos.'); }
      return id;
    } catch (error) {
      toast(error.message || 'No se pudo guardar. Podés descargar el PNG.');
    } finally { busy = false; controls(); }
  }

  function download() {
    if (busy) return toast('Esperá a que termine la operación actual.');
    if (!result) return toast('Primero creá tu recuerdo ASCII.');
    downloadBlob(result.blob, 'nuestro-recuerdo-ascii-' + today() + '.png');
    toast('PNG listo para llevar ♥');
  }

  async function print() {
    if (busy) return toast('Esperá a que termine la operación actual.');
    if (!result) return toast('Primero creá tu recuerdo ASCII.');
    const captured = result, token = epoch;
    busy = true; controls();
    let url;
    try {
      toast('Preparando la hoja A4…');
      url = URL.createObjectURL(captured.blob);
      const image = new Image();
      image.alt = (find('asciiCaption')?.value || 'Nuestro recuerdo ASCII').trim();
      image.src = url; await image.decode();
      if (!active(token)) return;
      const printArea = document.getElementById('printArea');
      if (!printArea) throw new Error('No se encontró el área de impresión.');
      printArea.replaceChildren(image);
      // The existing @page and #printArea rules provide a single, uncropped A4 sheet.
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (active(token)) window.print();
    } catch (error) { if (active(token)) toast('No se pudo imprimir. Probá descargar el PNG.'); }
    finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 60000); busy = false; controls(); }
  }

  window.renderAsciiArt = render;
  window.AsciiArt = Object.freeze({convert, save, download, print});
})();
