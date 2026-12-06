/* Extensiones de Nosotros. Sin dependencias; se carga después de sync.js. */
(() => {
  'use strict';
  const original = {renderIdeas, ideaForm, toggleIdea, renderCalendar, openDay, eventStatus, finishEvent, deleteEvent};
  const mediaTypes = ['serie', 'pelicula'];
  const statusLabels = {pending:'Por ver', watching:'Viendo', done:'Vista'};
  let search = '', mediaFilter = 'all', onlyFree = false, batch = null;
  const ownerName = owner => owner === 'agus' ? 'Agus' : owner === 'amor' ? 'Agos' : 'Sin indicar';
  const me = () => typeof Shared !== 'undefined' ? Shared.username : null;
  const media = idea => mediaTypes.includes(idea?.category);
  const linked = event => event.ideaId || event.linkedideaId || event.linkedIdeaId;
  const pending = idea => !idea.done && (!media(idea) || idea.media?.status !== 'done');
  const attrs = (action, values = {}) => `data-feature="${esc(action)}" ${Object.entries(values).map(([key,value]) => `data-${key}="${esc(String(value))}"`).join(' ')}`;
  const button = (label, action, values = {}, cls = 'textbtn') => `<button type="button" class="${cls}" ${attrs(action,values)}>${esc(label)}</button>`;
  const normalized = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
  const assignments = id => state.events.filter(event => linked(event) === id && event.status !== 'cancelled');
  const agendaFor = date => (state.agenda || []).filter(item => item.start_date <= date && (item.end_date || item.start_date) >= date);
  const isFree = date => agendaFor(date).length === 0;
  const markEmoji = date => String(state.marca_privada?.[date]?.emoji || CONFIG.marca_privadaEmoji || '·').slice(0,12);
  const marksHidden = () => typeof Shared !== 'undefined' && !!Shared.hideMarks;
  const publicPoster = item => {
    const photo = item.media?.posterPhotoId;
    if(photo && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(images[photo] || '')) return images[photo];
    return safeURL(item.media?.posterURL || '') || '';
  };
  function syncIdea(s, id) {
    const idea = s.ideas.find(item => item.id === id);
    if(!idea) return;
    const events = s.events.filter(event => linked(event) === id && event.status !== 'cancelled');
    idea.done = events.some(event => event.status === 'done');
    if(media(idea)) {
      idea.media = {...(idea.media || {}), type:idea.category,
        status:idea.done ? 'done' : idea.media?.status === 'watching' ? 'watching' : 'pending'};
    }
  }
  function completeLinked(s, id, done) {
    s.events.filter(event => linked(event) === id && event.status !== 'cancelled').forEach(event => {event.status = done ? 'done' : 'planned';});
  }
  function assignedHTML(item) {
    const events = assignments(item.id);
    return events.length ? `<div class="feature-assigned">${events.map(event => `<div><small>En calendario: ${esc(fd(event.date))}${event.time ? ' · '+esc(event.time) : ''}</small>${button('Quitar asignación','unassign',{id:event.id})}</div>`).join('')}</div>` : '';
  }
  function ideaHTML(item) {
    const m = item.media || {}, done = !pending(item), poster = media(item) ? publicPoster(item) : '';
    const url = safeURL(item.url || '');
    return `<article class="idea${done ? ' done' : ''}${media(item) ? ' media-idea' : ''}" data-idea-id="${esc(item.id)}"><button class="check" role="checkbox" aria-checked="${done}" aria-label="${esc((done ? 'Marcar pendiente: ' : 'Marcar hecha: ')+item.title)}" ${attrs('toggle',{id:item.id})}>${done ? '✓' : ''}</button>${poster ? `<img class="media-poster" src="${esc(poster)}" alt="${esc('Póster de '+item.title)}" loading="lazy" referrerpolicy="no-referrer">` : ''}<div class="body"><small>${esc(catName(item.category))}${media(item) ? ' · '+esc(statusLabels[m.status] || 'Por ver') : ''}</small><b>${esc(item.title)}</b>${media(item) ? `<div class="media-meta">${m.platform ? `<span>${esc(m.platform)}</span>` : ''}<span>Sugerida por ${esc(ownerName(m.suggestedBy))}</span>${item.category === 'serie' ? `<span>Temporada ${esc(String(m.season || 1))} · episodio ${esc(String(m.episode || 1))}</span>` : ''}</div>${done ? `<p class="media-ratings">Agus: ${esc(String(m.ratings?.agus || '—'))}/5 · Agos: ${esc(String(m.ratings?.amor || '—'))}/5</p>` : ''}${m.comments ? `<p class="media-comments">${esc(m.comments)}</p>` : ''}` : ''}${url ? `<a class="textbtn" href="${esc(url)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Abrir enlace ↗</a>` : ''}${assignedHTML(item)}<div class="row feature-actions">${pending(item) ? button('Asignar a un día','assign',{id:item.id}) : ''}${button('Editar','edit-idea',{id:item.id})}${button('Eliminar','delete-idea',{id:item.id})}</div></div></article>`;
  }
  renderIdeas = function() {
    // Conserva los accesos, categorías y formularios originales; amplía la lista.
    original.renderIdeas();
    const root = $('#v-ideas');
    root.querySelectorAll('.idea, .empty').forEach(node => node.remove());
    const controls = document.createElement('div');
    controls.className = 'feature-filters';
    controls.innerHTML = `<label>Buscar ideas<input id="featureIdeaSearch" type="search" maxlength="200" placeholder="Título, plataforma o comentario" value="${esc(search)}"></label><label>Estado<select id="featureIdeaStatus"><option value="all">Todos los estados</option><option value="pending">Pendientes / por ver</option><option value="watching">Viendo</option><option value="done">Hechas / vistas</option></select></label>`;
    const randomButton = root.querySelector('.textbtn');
    if(randomButton) randomButton.before(controls); else root.append(controls);
    $('#featureIdeaStatus').value = mediaFilter;
    const list = document.createElement('div'); list.id = 'featureIdeaList'; root.append(list);
    function paint() {
      const query = normalized(search);
      const visible = state.ideas.filter(item => (filter === 'all' || item.category === filter) &&
        (!query || normalized([item.title,item.media?.platform,item.media?.comments,catName(item.category)].join(' ')).includes(query)) &&
        (mediaFilter === 'all' || (mediaFilter === 'done' ? !pending(item) : mediaFilter === 'watching' ? media(item) && item.media?.status === 'watching' && pending(item) : pending(item) && item.media?.status !== 'watching')))
        .sort((a,b) => Number(!pending(a))-Number(!pending(b)));
      list.innerHTML = visible.map(ideaHTML).join('') || '<div class="empty">No hay ideas con estos filtros.</div>';
    }
    $('#featureIdeaSearch').oninput = event => {search = event.target.value; paint();};
    $('#featureIdeaStatus').onchange = event => {mediaFilter = event.target.value; paint();};
    paint();
  };
  function mediaFields(item) {
    const m = item?.media || {};
    return `<fieldset id="featureMediaFields" class="feature-fieldset"><legend>Para ver juntos</legend><div class="form-grid"><div><label class="field" for="mediaPlatform">Plataforma</label><input id="mediaPlatform" maxlength="120" value="${esc(m.platform || '')}" placeholder="Netflix, cine…"></div><div><label class="field" for="mediaSuggested">Sugerida por</label><select id="mediaSuggested"><option value="agus">Agus</option><option value="amor">Agos</option></select></div></div><label class="field" for="mediaStatus">Estado</label><select id="mediaStatus"><option value="pending">Por ver</option><option value="watching">Viendo</option><option value="done">Vista</option></select><div id="mediaEpisodes" class="form-grid"><div><label class="field" for="mediaSeason">Temporada</label><input id="mediaSeason" type="number" min="1" max="9999" step="1" value="${esc(String(m.season || 1))}"></div><div><label class="field" for="mediaEpisode">Episodio</label><input id="mediaEpisode" type="number" min="1" max="99999" step="1" value="${esc(String(m.episode || 1))}"></div></div><div id="mediaRatingFields" class="form-grid">${['agus','amor'].map(owner => `<div><label class="field" for="mediaRating-${owner}">Nota de ${ownerName(owner)}</label><select id="mediaRating-${owner}"><option value="">Sin puntuar</option>${[1,2,3,4,5].map(value => `<option value="${value}" ${m.ratings?.[owner] === value ? 'selected' : ''}>${value} / 5</option>`).join('')}</select></div>`).join('')}</div><label class="field" for="mediaComments">Comentarios</label><textarea id="mediaComments" maxlength="5000">${esc(m.comments || '')}</textarea><label class="field" for="mediaPosterURL">Póster: enlace opcional</label><input id="mediaPosterURL" type="url" maxlength="2000" placeholder="https://…" value="${esc(m.posterURL || '')}"><label class="field" for="mediaPosterFile">O subir un póster</label><input id="mediaPosterFile" type="file" accept="image/jpeg,image/png,image/webp"><small class="muted">Se reduce a 1200 px y también se guarda en las fotos compartidas.</small>${m.posterPhotoId ? '<label class="feature-check"><input id="mediaRemovePoster" type="checkbox"> Quitar póster guardado de esta idea</label>' : ''}</fieldset>`;
  }
  ideaForm = function(id = null) {
    original.ideaForm(id);
    const item = state.ideas.find(idea => idea.id === id), form = $('#ideaForm');
    form.querySelector('.form-actions').insertAdjacentHTML('beforebegin',mediaFields(item));
    $('#mediaSuggested').value = item?.media?.suggestedBy || me() || 'agus';
    $('#mediaStatus').value = item?.media?.status || (item?.done ? 'done' : 'pending');
    function visibility() {
      const type = $('#ideaCategory').value, enabled = mediaTypes.includes(type);
      $('#featureMediaFields').hidden = !enabled;
      $('#featureMediaFields').disabled = !enabled;
      $('#mediaEpisodes').hidden = type !== 'serie';
      $('#mediaRatingFields').hidden = $('#mediaStatus').value !== 'done';
    }
    $('#ideaCategory').onchange = visibility; $('#mediaStatus').onchange = visibility; visibility();
    let saving = false;
    form.onsubmit = async event => {
      event.preventDefault(); if(saving) return;
      const title = $('#ideaTitle').value.trim(), category = $('#ideaCategory').value, url = safeURL($('#ideaURL').value.trim());
      if(!title || title.length > 500 || !CATS.some(cat => cat[0] === category)) return toast('Revisá el título y la categoría.');
      if(url === null) return toast('Usá un enlace http:// o https://.');
      const next = {...(item || {}),id:item?.id || uid(), title,category,url,done:!!item?.done};
      let photo = null, photoData = null;
      if(media(next)) {
        const posterURL = safeURL($('#mediaPosterURL').value.trim()), season = Number($('#mediaSeason').value), episode = Number($('#mediaEpisode').value);
        if(posterURL === null) return toast('El póster necesita un enlace http:// o https://.');
        if(category === 'serie' && (!Number.isInteger(season) || season < 1 || season > 9999 || !Number.isInteger(episode) || episode < 1 || episode > 99999)) return toast('Revisá la temporada y el episodio.');
        const status = $('#mediaStatus').value, suggestedBy = $('#mediaSuggested').value;
        if(!['pending','watching','done'].includes(status) || !['agus','amor'].includes(suggestedBy)) return toast('Revisá los datos.');
        const ratings = {};
        for(const owner of ['agus','amor']) {const value = $('#mediaRating-'+owner).value; ratings[owner] = value ? Number(value) : null; if(value && ![1,2,3,4,5].includes(ratings[owner])) return toast('Las notas van del 1 al 5.');}
        next.done = status === 'done';
        next.media = {...(item?.media || {}),type:category,platform:$('#mediaPlatform').value.trim().slice(0,120),suggestedBy,status,ratings,comments:$('#mediaComments').value.slice(0,5000),season:category === 'serie' ? season : 1,episode:category === 'serie' ? episode : 1,posterURL,posterPhotoId:$('#mediaRemovePoster')?.checked ? null : item?.media?.posterPhotoId || null};
        const file = $('#mediaPosterFile').files[0];
        if(file) {
          saving = true; form.querySelector('[type=submit]').disabled = true;
          try {
            // shrink es el compresor compartido. El segundo paso garantiza 1200
            // sin mutar CONFIG mientras otras cargas puedan estar en curso.
            let data = await shrink(file);
            const image = await loadImage(data), scale = Math.min(1,1200/Math.max(image.naturalWidth,image.naturalHeight));
            if(scale < 1) {const canvas = document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/jpeg',CONFIG.calidadFoto || .85);}
            const photoId = uid(); await Shared.putPhoto(photoId,data,true);
            photo = {id:photoId,caption:title.slice(0,300),date:today(),rotation:0}; photoData=data; next.media.posterPhotoId=photoId;
          } catch(error) {saving=false;form.querySelector('[type=submit]').disabled=false;return toast(error.message || 'No se pudo guardar el póster.');}
        }
      }
      const saved = update(s => {
        const index = s.ideas.findIndex(idea => idea.id === next.id);
        if(index < 0) s.ideas.unshift(next); else s.ideas[index] = next;
        if(photo) s.photos.unshift(photo);
        completeLinked(s,next.id,next.done);
      });
      if(saved) {if(photo) images[photo.id]=photoData;if(next.done && !item?.done) celebrate();closeModal();refresh();toast('Idea guardada ♥');}
      else {saving=false; const submit=form.querySelector('[type=submit]');if(submit)submit.disabled=false;}
    };
  };
  toggleIdea = function(id) {
    const idea = state.ideas.find(item => item.id === id); if(!idea) return;
    if(!media(idea)) {
      original.toggleIdea(id);
      update(s => completeLinked(s,id,!!s.ideas.find(item => item.id === id)?.done));
      refresh(); return;
    }
    const done = pending(idea);
    if(update(s => {const item=s.ideas.find(i=>i.id===id);item.done=done;item.media={...(item.media || {}),type:item.category,status:done?'done':'pending'};completeLinked(s,id,done);})) {
      if(done) celebrate();refresh();toast(done ? '¡Una más compartida! Pueden dejar sus notas ♥' : 'De vuelta a las pendientes');
      if(done) ideaForm(id);
    }
  };
  // Los formularios originales siguen resolviendo sus conflictos originales.
  // Estos wrappers propagan el resultado a la única idea vinculada.
  eventStatus = function(id,status) {
    const old = state.events.find(event => event.id === id); if(!old) return;
    original.eventStatus(id,status);
    const current = state.events.find(event => event.id === id);
    if(!current || current.status !== status || !linked(current)) return;
    update(s => {
      if(status === 'done') completeLinked(s,linked(current),true);
      if(status === 'planned' && old.status === 'done') completeLinked(s,linked(current),false);
      syncIdea(s,linked(current));
    });
    refresh();if($('#modal').open) openDay(old.date);
  };
  finishEvent = function(mode) {
    const event = pendingEvent ? clone(pendingEvent) : null;
    const affected = event ? new Set(state.events.filter(item => item.date === event.date).map(linked).filter(Boolean)) : new Set();
    original.finishEvent(mode);
    if(!event || pendingEvent || !state.events.some(item => item.id === event.id)) return;
    if(linked(event)) affected.add(linked(event));
    if(affected.size) {update(s => affected.forEach(id => syncIdea(s,id)));refresh();}
  };
  deleteEvent = function(id) {
    const event = state.events.find(item => item.id === id); original.deleteEvent(id);
    if(event && linked(event) && !state.events.some(item => item.id === id)) {update(s => syncIdea(s,linked(event)));refresh();if($('#modal').open)openDay(event.date);}
  };
  function unassign(id) {
    const event = state.events.find(item => item.id === id); if(!event || !linked(event)) return;
    if(update(s => {s.events.find(item => item.id === id).status='cancelled';syncIdea(s,linked(event));})) {refresh();if($('#modal').open)openDay(event.date);toast('La idea vuelve a pendientes.');}
  }
  function pendingPicker(date) {
    if(!validDate(date)) return;
    batch = {date,selected:new Set(),query:'',categories:new Set(CATS.map(cat=>cat[0]))};
    modal('Cargar plan pendiente',`<p class="muted">${esc(fd(date))} · elegí una o varias ideas.</p><label class="field" for="pendingSearch">Buscar</label><input id="pendingSearch" type="search" maxlength="200" placeholder="Buscar entre todos los pendientes"><div class="feature-category-checks">${CATS.map(([category,label])=>`<label><input type="checkbox" data-pending-category="${esc(category)}" checked> ${esc(label)}</label>`).join('')}</div><div id="pendingChoices" class="pending-choices"></div><p id="pendingCount" class="muted" aria-live="polite"></p><div class="form-actions">${button('Volver','day',{date},'btn soft')}${button('Asignar selección','save-batch',{},'btn primary')}</div>`);
    function paint() {
      const choices = state.ideas.filter(item => pending(item) && batch.categories.has(item.category) && normalized([item.title,item.media?.platform].join(' ')).includes(normalized(batch.query)));
      $('#pendingChoices').innerHTML = choices.map(item => `<label class="pending-choice"><input type="checkbox" data-pending-id="${esc(item.id)}" ${batch.selected.has(item.id) ? 'checked' : ''}><span><b>${esc(item.title)}</b><small>${esc(catName(item.category))}${assignments(item.id).length ? ' · '+esc(assignments(item.id).map(e=>fd(e.date)).join(' · ')) : ''}</small></span></label>`).join('') || '<p class="empty">No hay pendientes con estos filtros.</p>';
      $('#pendingCount').textContent = batch.selected.size+' seleccionadas';
    }
    $('#pendingSearch').oninput = event => {batch.query=event.target.value;paint();};
    $('#modalBody').onchange = event => {
      if(!batch) return;
      if(event.target.hasAttribute('data-pending-category')) {const category=event.target.dataset.pendingCategory;if(event.target.checked)batch.categories.add(category);else batch.categories.delete(category);paint();}
      if(event.target.hasAttribute('data-pending-id')) {const id=event.target.dataset.pendingId;if(event.target.checked)batch.selected.add(id);else batch.selected.delete(id);$('#pendingCount').textContent=batch.selected.size+' seleccionadas';}
    };
    paint();
  }
  function saveBatch(mode) {
    if(!batch?.selected.size) return toast('Elegí al menos una idea.');
    const selected = state.ideas.filter(item => batch.selected.has(item.id) && pending(item));
    if(!selected.length) return toast('Estas ideas ya no están pendientes.');
    const ids = new Set(selected.map(item=>item.id)), date=batch.date;
    const conflicts = state.events.filter(event => event.date === date && event.status !== 'cancelled' && !ids.has(linked(event)));
    if(!mode && conflicts.length) {
      modal('Ese día ya tienen un plan',`<p>${esc(fd(date))}</p><div class="quote">${conflicts.map(event=>esc(event.title)).join('<br>')}</div><p>Vas a cargar ${selected.length} ${selected.length === 1 ? 'idea' : 'ideas'}. Reemplazar conserva todos los planes seleccionados y guarda los anteriores como cancelados.</p><div class="stack">${button('Reemplazar anteriores','batch-replace',{},'btn primary')}${button('Mantener ambas actividades','batch-both',{},'btn soft')}${button('Cancelar · no guardar cambios','day',{date},'btn ghost')}</div>`);return;
    }
    if(update(s => {
      const affected=new Set();
      if(mode === 'replace') s.events.filter(event=>event.date===date && event.status!=='cancelled' && !ids.has(linked(event))).forEach(event=>{event.status='cancelled';if(linked(event))affected.add(linked(event));});
      selected.forEach(item => {
        if(s.events.some(event=>event.date===date && linked(event)===item.id && event.status!=='cancelled')) return;
        s.events.push({id:uid(),title:item.title.slice(0,180),date,time:'',category:item.category,notes:item.url || '',status:'planned',ideaId:item.id});
      });
      affected.forEach(id=>syncIdea(s,id));
    })) {batch=null;refresh();openDay(date);toast('Selección agregada al calendario ♥');}
  }
  function agendaCard(item) {
    const mine = item.owner === me(), privateOther = item.private && !mine;
    return `<article class="agenda-entry agenda-${item.owner === 'agus' ? 'agus' : 'amor'}"><div class="row between"><b>${esc(privateOther ? (item.owner === 'amor' ? 'Ocupada' : 'Ocupado') : item.title || 'Ocupado')}</b><small>${esc(ownerName(item.owner))}</small></div><small>${esc(item.start_date)}${item.end_date && item.end_date !== item.start_date ? ' → '+esc(item.end_date) : ''}${item.start_time ? ' · '+esc(item.start_time) : ''}${item.end_time ? '–'+esc(item.end_time) : ''}${mine && item.private ? ' · Privado' : ''}</small>${mine ? `<div class="row">${button('Editar','edit-agenda',{id:item.id})}${button('Eliminar','delete-agenda',{id:item.id})}</div>` : ''}</article>`;
  }
  function agendaForm(id=null,date=today()) {
    const username = me(); if(!['agus','amor'].includes(username)) return toast('Ingresá para cargar tu agenda.');
    const item=(state.agenda || []).find(entry=>entry.id===id);
    if(id && (!item || item.owner !== username)) return toast('Solo podés editar tu agenda.');
    modal(item ? 'Editar mi agenda' : 'Agregar a mi agenda',`<form id="featureAgendaForm"><p class="agenda-owner agenda-${username}">Agenda de ${esc(ownerName(username))}</p><label class="field" for="agendaTitle">Título</label><input id="agendaTitle" maxlength="180" required autofocus value="${esc(item?.title || '')}" placeholder="Trabajo, estudio…"><div class="form-grid"><div><label class="field" for="agendaStart">Desde</label><input id="agendaStart" type="date" required value="${esc(item?.start_date || date)}"></div><div><label class="field" for="agendaEnd">Hasta (opcional)</label><input id="agendaEnd" type="date" value="${esc(item?.end_date || '')}"></div><div><label class="field" for="agendaStartTime">Hora desde (opcional)</label><input id="agendaStartTime" type="time" value="${esc(item?.start_time || '')}"></div><div><label class="field" for="agendaEndTime">Hora hasta (opcional)</label><input id="agendaEndTime" type="time" value="${esc(item?.end_time || '')}"></div></div><label class="feature-check"><input id="agendaPrivate" type="checkbox" ${item?.private ? 'checked' : ''}> Privado · la otra persona solo ve «Ocupado»</label><div class="form-actions">${button('Volver','day',{date},'btn soft')}<button type="submit" class="btn primary">Guardar agenda</button></div></form>`);
    $('#featureAgendaForm').onsubmit = event => {
      event.preventDefault();
      if(me() !== username) return toast('La sesión cambió. Volvé a ingresar.');
      const title=$('#agendaTitle').value.trim(),start_date=$('#agendaStart').value,end_date=$('#agendaEnd').value || start_date,start_time=$('#agendaStartTime').value,end_time=$('#agendaEndTime').value;
      if(!title || title.length>180 || !validDate(start_date) || !validDate(end_date) || end_date<start_date) return toast('Revisá el título y el rango de fechas.');
      if(start_date===end_date && start_time && end_time && end_time<=start_time) return toast('La hora final debe ser posterior a la inicial.');
      const next={id:item?.id || uid(),owner:username,title,start_date,end_date,start_time,end_time,private:$('#agendaPrivate').checked};
      if(update(s=>{s.agenda ||= [];const index=s.agenda.findIndex(entry=>entry.id===next.id);if(index<0)s.agenda.push(next);else if(s.agenda[index].owner===username)s.agenda[index]=next;})) {refresh();openDay(date);toast('Agenda guardada.');}
    };
  }
  function deleteAgenda(id) {
    const item=(state.agenda || []).find(entry=>entry.id===id);
    if(!item || item.owner!==me()) return toast('Solo podés eliminar tu agenda.');
    if(!confirm('¿Eliminar esta entrada de tu agenda?')) return;
    if(update(s=>{s.agenda=(s.agenda || []).filter(entry=>entry.id!==id || entry.owner!==me());})) {refresh();openDay(item.start_date);toast('Entrada eliminada.');}
  }
  renderCalendar = function() {
    original.renderCalendar();
    const root=$('#v-cal'), top=root.querySelector('.sectionhead');
    const tools=document.createElement('div');tools.className='feature-calendar-tools';
    tools.innerHTML=`<label class="feature-check"><input id="featureOnlyFree" type="checkbox" ${onlyFree ? 'checked' : ''}> Solo días posibles</label>${button('Agregar mi agenda','new-agenda',{},'btn soft')}<small class="muted">Sin agenda de ninguno · <span class="agenda-key-agus">Agus</span> / <span class="agenda-key-amor">Agos</span></small>`;
    if(top)top.after(tools);else root.prepend(tools);
    $('#featureOnlyFree').onchange=event=>{onlyFree=event.target.checked;renderCalendar();};
    root.querySelectorAll('.day[onclick]').forEach(day=>{
      const date=/openDay\(['"](\d{4,6}-\d{2}-\d{2})['"]\)/.exec(day.getAttribute('onclick'))?.[1];
      if(!date) return;
      const free=isFree(date), agenda=agendaFor(date);
      day.classList.toggle('freeday',free);if(!free)day.classList.remove('free');day.classList.toggle('feature-day-hidden',onlyFree&&!free);
      if(onlyFree&&!free){day.setAttribute('aria-hidden','true');day.tabIndex=-1;}
      if(free)day.setAttribute('aria-label',day.getAttribute('aria-label')+' · Sin agenda de ambos');
      const owners=[...new Set(agenda.map(item=>item.owner))];
      if(owners.length) {const dots=document.createElement('span');dots.className='agenda-dots';dots.setAttribute('aria-hidden','true');dots.innerHTML=owners.filter(owner=>['agus','amor'].includes(owner)).map(owner=>`<i class="agenda-dot agenda-${owner}"></i>`).join('');day.append(dots);day.setAttribute('aria-label',day.getAttribute('aria-label')+' · Agenda: '+owners.map(ownerName).join(', '));}
      if(!marksHidden() && state.marca_privada?.[date]) {const mark=document.createElement('span');mark.className='feature-day-mark';mark.textContent=markEmoji(date);mark.setAttribute('aria-hidden','true');day.append(mark);}
    });
  };
  openDay = function(date) {
    original.openDay(date);
    if(!validDate(date))return;
    const section=document.createElement('section');section.className='feature-day-detail';
    section.innerHTML=`<div class="row between feature-day-actions">${button('Cargar plan pendiente','pick',{date},'btn primary')}<button type="button" class="feature-mark-button" aria-label="Marca" aria-pressed="${!!state.marca_privada?.[date]}" ${attrs('mark',{date})} ${marksHidden() ? 'hidden' : ''}>${esc(markEmoji(date))}</button></div><h3>Agenda del día</h3>${agendaFor(date).map(agendaCard).join('') || '<p class="muted">Sin agenda de ambos. Un día posible para compartir.</p>'}${button('Agregar a mi agenda','new-agenda',{date},'btn soft')}`;
    $('#modalBody').prepend(section);
  };
  function toggleMark(date) {
    if(!validDate(date) || marksHidden())return;
    if(update(s=>{s.marca_privada ||= {};if(s.marca_privada[date])delete s.marca_privada[date];else s.marca_privada[date]={emoji:String(CONFIG.marca_privadaEmoji || '·').slice(0,12)};})) {refresh();openDay(date);}
  }
  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-feature]');if(!target)return;
    const {feature,id,date}=target.dataset;
    const actions={toggle:()=>toggleIdea(id),'edit-idea':()=>ideaForm(id),'delete-idea':()=>deleteIdea(id),assign:()=>eventForm(null,null,id),unassign:()=>unassign(id),day:()=>{batch=null;openDay(date);},pick:()=>pendingPicker(date),'save-batch':()=>saveBatch(),'batch-replace':()=>saveBatch('replace'),'batch-both':()=>saveBatch('both'),'new-agenda':()=>agendaForm(null,date || today()),'edit-agenda':()=>agendaForm(id,date || (state.agenda || []).find(item=>item.id===id)?.start_date || today()),'delete-agenda':()=>deleteAgenda(id),mark:()=>toggleMark(date)};
    if(actions[feature]) {event.preventDefault();actions[feature]();}
  });
})();
