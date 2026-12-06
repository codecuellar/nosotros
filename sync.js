/* Nuestro rincón · sincronización por registro, SQLite + IndexedDB, sin dependencias. */
'use strict';
function validateExtraData(raw, clean){
  const s=raw.state;
  const text=(v,max=5000)=>{if(typeof v!=='string'||v.length>max)throw new Error('Campo adicional inválido.');return v;};
  const id=v=>{if(typeof v!=='string'||!/^[A-Za-z0-9_-]{1,100}$/.test(v))throw new Error('Identificador adicional inválido.');return v;};
  const person=v=>{if(!['agus','amor'].includes(v))throw new Error('Persona desconocida.');return v;};
  const integer=(v,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)throw new Error('Valor numérico inválido.');return v;};
  for(const item of clean.ideas){
    const original=s.ideas.find(x=>x.id===item.id);
    if(!['serie','pelicula'].includes(item.category))continue;
    const m=original.media||{};
    const status=m.status|| (item.done?'done':'pending');if(!['pending','watching','done'].includes(status))throw new Error('Estado audiovisual inválido.');
    const posterURL=safeURL(text(m.posterURL||'',2000));if(posterURL===null)throw new Error('Enlace de póster inválido.');
    const ratings={};for(const who of ['agus','amor']){const n=m.ratings?.[who];ratings[who]=n==null?null:integer(n,1,5);}
    const posterPhotoId=m.posterPhotoId?id(m.posterPhotoId):null;
    if(posterPhotoId&&!clean.photos.some(p=>p.id===posterPhotoId))throw new Error('Falta la foto del póster.');
    item.media={type:item.category,platform:text(m.platform||'',120),suggestedBy:person(m.suggestedBy||'agus'),status,ratings,comments:text(m.comments||''),season:integer(m.season??1,1,100000),episode:integer(m.episode??1,0,100000),posterURL,posterPhotoId};item.done=status==='done';
  }
  if(s.agenda!==undefined&&!Array.isArray(s.agenda))throw new Error('Agenda inválida.');
  if((s.agenda||[]).length>20000)throw new Error('Agenda demasiado grande.');
  const seen=new Set();clean.agenda=(s.agenda||[]).map(a=>{
    const key=id(a.id);if(seen.has(key))throw new Error('Compromiso duplicado.');seen.add(key);
    if(!validDate(a.start_date)||!validDate(a.end_date)||a.end_date<a.start_date||typeof a.private!=='boolean')throw new Error('Fecha o privacidad de compromiso inválida.');
    const time=v=>{if(typeof v!=='string'||v&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(v))throw new Error('Hora inválida.');return v;};
    const start_time=time(a.start_time||''),end_time=time(a.end_time||'');
    if(a.start_date===a.end_date&&start_time&&end_time&&end_time<start_time)throw new Error('El compromiso termina antes de empezar.');
    return {id:key,owner:person(a.owner),title:text(a.title,180),start_date:a.start_date,end_date:a.end_date,start_time,end_time,private:a.private};
  });
  const marks=s.marca_privada||{};if(typeof marks!=='object'||Array.isArray(marks)||Object.keys(marks).length>30000)throw new Error('Marcas inválidas.');
  clean.marca_privada={};for(const [day,value] of Object.entries(marks)){if(!validDate(day)||!value||typeof value!=='object')throw new Error('Marca inválida.');clean.marca_privada[day]={emoji:text(value.emoji||CONFIG.marca_privadaEmoji||'·',16)};}
}

const Shared = {
  db:null, records:new Map(), pending:new Map(), pendingPhotos:new Set(), cursor:0,
  username:null, locked:true, busy:false, serial:Promise.resolve(), clock:0, offset:0,
  channel:typeof BroadcastChannel==='function'?new BroadcastChannel('nosotros-sync-v2'):null,
  async open(){
    this.db=await new Promise((resolve,reject)=>{const q=indexedDB.open('nosotros-compartido-v2',1);q.onupgradeneeded=()=>{for(const name of ['records','pending','photos','pendingPhotos','meta'])q.result.createObjectStore(name);};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
    db=this.db;
    await this.reload();
  },
  transaction(stores,fn){return new Promise((resolve,reject)=>{const tx=this.db.transaction(stores,'readwrite');try{fn(tx);}catch(e){tx.abort();reject(e);return;}tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('No se pudo guardar en este dispositivo.'));});},
  readAll(name){return new Promise((resolve,reject)=>{const out={},tx=this.db.transaction(name,'readonly'),q=tx.objectStore(name).openCursor();q.onsuccess=()=>{const c=q.result;if(c){out[c.key]=c.value;c.continue();}};tx.oncomplete=()=>resolve(out);tx.onerror=()=>reject(tx.error);});},
  async reload(){const [records,pending,photos,pendingPhotos,meta]=await Promise.all(['records','pending','photos','pendingPhotos','meta'].map(n=>this.readAll(n)));this.records=new Map(Object.entries(records));this.pending=new Map(Object.entries(pending));images=photos;this.pendingPhotos=new Set(Object.keys(pendingPhotos));this.cursor=meta.cursor||0;this.username=meta.username||null;this.lastAuth=meta.lastAuth||0;this.migrated=meta.migrated||false;this.hideMarks=!!meta.hideMarks;this.authVersion=meta.authVersion||0;this.rebuild();},
  flatten(s){const out=new Map();for(const kind of ['events','ideas','photos','agenda'])for(const item of s[kind])out.set(kind+':'+item.id,{kind,id:item.id,payload:clone(item)});for(const kind of ['days','notes','marca_privada'])for(const [id,value] of Object.entries(s[kind]))out.set(kind+':'+id,{kind,id,payload:kind==='notes'?{text:value}:kind==='marca_privada'?clone(value):{meet:!!value.meet,note:value.note||''}});out.set('collages:main',{kind:'collages',id:'main',payload:clone(s.collage)});out.set('settings:main',{kind:'settings',id:'main',payload:clone(s.settings)});return out;},
  rebuild(){const out=EMPTY();for(const r of this.records.values()){if(r.deleted_at)continue;if(['events','ideas','photos','agenda'].includes(r.kind))out[r.kind].push({...clone(r.payload),id:r.id});else if(r.kind==='days')out.days[r.id]=clone(r.payload);else if(r.kind==='notes')out.notes[r.id]=r.payload.text||'';else if(r.kind==='marca_privada')out.marca_privada[r.id]=clone(r.payload);else if(r.kind==='collages'&&r.id==='main')out.collage=clone(r.payload);else if(r.kind==='settings'&&r.id==='main')out.settings=clone(r.payload);}state=out;},
  tick(){this.clock=Math.max(Date.now()+this.offset,this.clock+1);return Math.round(this.clock);},
  commit(next){
    if(this.locked){toast('Esperá a que termine de abrir la página.');return false;}
    const before=this.flatten(state),after=this.flatten(next),changes=[];
    for(const [key,row] of after){const prior=before.get(key);if(!prior||JSON.stringify(prior.payload)!==JSON.stringify(row.payload)){const at=this.tick();changes.push({...row,updated_at:at,deleted_at:null});}}
    for(const [key,row] of before)if(!after.has(key)){const at=this.tick();changes.push({...row,updated_at:at,deleted_at:at});}
    for(const row of changes){const key=row.kind+':'+row.id;this.records.set(key,row);this.pending.set(key,row);}
    state=next;
    this.serial=this.serial.then(()=>this.transaction(['records','pending'],tx=>{for(const row of changes){const key=row.kind+':'+row.id;tx.objectStore('records').put(row,key);tx.objectStore('pending').put(row,key);}})).then(()=>{this.channel?.postMessage('changed');this.status();}).catch(e=>{storageError('El dispositivo no pudo guardar la cola. Exportá un respaldo antes de cerrar.');throw e;});
    this.serial.catch(()=>{});this.status();clearTimeout(this.sendTimer);this.sendTimer=setTimeout(()=>this.sync(),350);return true;
  },
  status(text){const el=document.querySelector('#syncStatus');if(el){el.textContent=text||(this.busy?'Sincronizando…':this.pending.size||this.pendingPhotos.size?'Sin conexión, se guardará cuando vuelva':'Sincronizado');el.dataset.pending=String(this.pending.size+this.pendingPhotos.size);}},
  async request(path,options={}){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);try{const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...options,signal:controller.signal,headers:{'Content-Type':'application/json','X-Nosotros-App':'1',...(options.headers||{})}});if(!res.ok){const detail=await res.json().catch(()=>({}));const e=new Error(detail.error||detail.message||('No pudimos conectar ('+res.status+').'));e.status=res.status;throw e;}return res;}finally{clearTimeout(timer);}},
  async sync(){
    if(this.busy||this.locked||!this.db)return;this.busy=true;this.status();let changed=false;
    try{
      await this.serial;
      for(const id of [...this.pendingPhotos]){
        if(!state.photos.some(p=>p.id===id)){await this.transaction(['pendingPhotos'],tx=>tx.objectStore('pendingPhotos').delete(id));this.pendingPhotos.delete(id);continue;}
        const data=images[id];if(!data)throw new Error('Falta una foto pendiente: conservá un respaldo.');
        await this.request('/api/photos/'+encodeURIComponent(id),{method:'POST',body:JSON.stringify({image:data})});
        await this.transaction(['pendingPhotos'],tx=>tx.objectStore('pendingPhotos').delete(id));this.pendingPhotos.delete(id);changed=true;
      }
      const sent=[...this.pending.values()].slice(0,200);
      const response=await this.request('/api/sync',{method:'POST',body:JSON.stringify({since:this.cursor,changes:sent})});const reply=await response.json();
      if(Number.isFinite(reply.server_time))this.offset=reply.server_time-Date.now();
      const incoming=[];for(const row of reply.changes||[]){const key=row.kind+':'+row.id,local=this.records.get(key);if(!local||row.updated_at>local.updated_at||(row.updated_at===local.updated_at&&!!row.deleted_at>=!!local.deleted_at)){this.records.set(key,row);incoming.push(row);changed=true;}}
      const acknowledged=[];for(const row of sent){const key=row.kind+':'+row.id;if(this.pending.get(key)?.updated_at===row.updated_at){this.pending.delete(key);acknowledged.push(key);}}
      this.cursor=reply.cursor??this.cursor;
      await this.transaction(['records','pending','meta'],tx=>{incoming.forEach(row=>tx.objectStore('records').put(row,row.kind+':'+row.id));acknowledged.forEach(key=>tx.objectStore('pending').delete(key));tx.objectStore('meta').put(this.cursor,'cursor');tx.objectStore('meta').put(this.username,'username');tx.objectStore('meta').put(Date.now(),'lastAuth');});
      this.rebuild();
      for(const photo of state.photos){if(images[photo.id])continue;try{const res=await this.request('/uploads/'+encodeURIComponent(photo.id));const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;res.blob().then(b=>reader.readAsDataURL(b),reject);});images[photo.id]=data;await this.transaction(['photos'],tx=>tx.objectStore('photos').put(data,photo.id));changed=true;}catch(e){if(e.status===401)throw e;}}
      if(changed){this.channel?.postMessage('synced');this.safeRefresh();}this.status(this.pending.size?'Sincronizando…':'Sincronizado');
    }catch(e){if(e.status===409){this.cursor=0;await this.transaction(['meta'],tx=>tx.objectStore('meta').put(0,'cursor'));this.status('Reconectando con el respaldo del servidor…');}else if(e.status===401){this.locked=true;this.loginScreen('Volvé a entrar para sincronizar; tus pendientes siguen guardados.');}else this.status(e.status&&e.status<500?'No se pudo sincronizar: '+e.message:'Sin conexión, se guardará cuando vuelva');}
    finally{this.busy=false;if(this.pending.size&&!this.locked)setTimeout(()=>this.sync(),4000);}
  },
  safeRefresh(){if(loading||this.locked)return;const target=document.activeElement;if(target?.matches('input,textarea,select')||document.querySelector('#modal').open){this.deferredRefresh=true;return;}const top=document.querySelector('#main').scrollTop;refresh();document.querySelector('#main').scrollTop=top;},
  loginScreen(message='Solo ustedes dos. Sus recuerdos, en casa.'){
    let el=document.querySelector('#loginScreen');if(!el){el=document.createElement('div');el.id='loginScreen';el.className='login-screen';document.body.append(el);}document.querySelector('#app').hidden=true;
    el.hidden=false;el.innerHTML=`<div class="paper login-paper"><div style="width:88px;margin:0 auto 20px;color:var(--red)">${icon('art-love','full')}</div><h2>Nuestro rincón</h2><p class="muted" id="loginMessage">${esc(message)}</p><form id="loginForm"><label class="field" for="loginUsername">Usuario</label><input id="loginUsername" autocomplete="username" autocapitalize="none" spellcheck="false" required maxlength="80"><label class="field" for="loginPassword">Contraseña</label><input id="loginPassword" type="password" autocomplete="current-password" required><button class="btn primary full" style="margin-top:22px" type="submit">Entrar a nuestro rincón</button></form><p class="muted" style="margin-top:16px;font-size:12px">La primera vez necesitás conexión. Después, tus recuerdos y nuevos planes también pueden acompañarte sin internet.</p></div>`;
    document.querySelector('#loginForm').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;try{const username=document.querySelector('#loginUsername').value.trim().toLowerCase(),password=document.querySelector('#loginPassword').value;await this.prepareUser(username);await this.request('/api/login',{method:'POST',body:JSON.stringify({username,password})});const user=await(await this.request('/api/session')).json();this.username=user.username;this.lastAuth=Date.now();await this.transaction(['meta'],tx=>{tx.objectStore('meta').put(this.username,'username');tx.objectStore('meta').put(this.lastAuth,'lastAuth');tx.objectStore('meta').put(2,'authVersion');tx.objectStore('meta').put(0,'cursor');});this.authVersion=2;this.cursor=0;this.unlock();await this.sync();}catch(error){document.querySelector('#loginMessage').textContent=error.status===429?'Demasiados intentos. Esperá unos minutos antes de volver a probar.':error.status===401?'Revisá usuario y contraseña.':error.message?.includes('pendientes')?error.message:'No pudimos conectar con el servidor. Tus recuerdos están a salvo.';}finally{button.disabled=false;}};
  },
  unlock(){this.locked=false;document.querySelector('#loginScreen')?.setAttribute('hidden','');document.querySelector('#app').hidden=false;loading=false;setTheme();renderView();this.status();},
  async logout(){if((this.pending.size||this.pendingPhotos.size)&&!confirm('Hay cambios pendientes. Exportá un respaldo antes de salir. ¿Salir y borrar la copia local de este dispositivo?'))return;try{await this.request('/api/logout',{method:'POST',body:'{}'});}catch(e){toast('No se pudo cerrar la sesión en el servidor. Reconectá antes de salir.');return;}await this.serial;await this.transaction(['records','pending','photos','pendingPhotos','meta'],tx=>{for(const n of ['records','pending','photos','pendingPhotos','meta'])tx.objectStore(n).clear();});this.records.clear();this.pending.clear();this.pendingPhotos.clear();images={};decoded.clear();state=EMPTY();this.cursor=0;this.username=null;this.locked=true;this.channel?.postMessage('logout');closeModal();this.loginScreen('La sesión se cerró y se borró la copia local de este dispositivo.');},
  async putPhoto(id,data,pending=true){await this.transaction(pending?['photos','pendingPhotos']:['photos'],tx=>{tx.objectStore('photos').put(data,id);if(pending)tx.objectStore('pendingPhotos').put({created_at:Date.now()},id);});images[id]=data;if(pending)this.pendingPhotos.add(id);},
  async mergeBackup(candidate){for(const [id,data] of Object.entries(candidate.images)){if(!images[id])await this.putPhoto(id,data,true);}const next=clone(state);for(const kind of ['events','ideas','photos','agenda']){const seen=new Set(next[kind].map(x=>x.id));for(const item of (candidate.state[kind]||[]))if(!seen.has(item.id)&&(kind!=='agenda'||item.owner===this.username))next[kind].push(item);}
    for(const kind of ['days','notes','marca_privada'])for(const [id,payload] of Object.entries(candidate.state[kind]||{}))if(!(id in next[kind]))next[kind][id]=payload;
    if(!Object.keys(next.collage.slots).length&&Object.keys(candidate.state.collage.slots).length)next.collage=clone(candidate.state.collage);
    this.commit(next);await this.serial;this.safeRefresh();await this.sync();
  },
  async migrateLocal(){if(this.migrated)return toast('Los datos de este navegador ya fueron migrados.');let raw;try{raw=localStorage.getItem(KEY);}catch(e){}if(!raw)return toast('No hay datos antiguos en este dominio. Usá Importar copia con el JSON que guardaron desde GitHub Pages.');try{const s=JSON.parse(raw);const oldImages=await new Promise((resolve,reject)=>{const q=indexedDB.open(DBNAME,1);q.onsuccess=()=>{const old=q.result;if(!old.objectStoreNames.contains('photos')){old.close();return resolve({});}const out={},tx=old.transaction('photos','readonly'),c=tx.objectStore('photos').openCursor();c.onsuccess=()=>{const row=c.result;if(row){out[row.key]=row.value;row.continue();}};tx.oncomplete=()=>{old.close();resolve(out);};tx.onerror=()=>reject(tx.error);};q.onerror=()=>reject(q.error);});const candidate=validatePackage({app:'nosotros-web',version:1,state:s,images:oldImages});await this.mergeBackup(candidate);await this.transaction(['meta'],tx=>tx.objectStore('meta').put(true,'migrated'));this.migrated=true;toast('Datos locales incorporados sin duplicar. La copia original se conserva.');}catch(e){toast('No se pudo migrar: '+e.message);}},
  async prepareUser(username){
    if(['agus','amor'].includes(this.username)&&username!==this.username){
      if(this.pending.size||this.pendingPhotos.size)throw new Error('Sincronizá los pendientes con la cuenta anterior antes de cambiar de usuario.');
      await this.serial;await this.transaction(['records','pending','photos','pendingPhotos','meta'],tx=>{for(const n of ['records','pending','photos','pendingPhotos','meta'])tx.objectStore(n).clear();});
      this.records.clear();this.pending.clear();this.pendingPhotos.clear();images={};decoded.clear();state=EMPTY();this.cursor=0;this.username=null;
    }
  },
  async setHideMarks(value){this.hideMarks=!!value;await this.transaction(['meta'],tx=>tx.objectStore('meta').put(this.hideMarks,'hideMarks'));this.channel?.postMessage('preferences');refresh();},
  async boot(){try{await this.open();const cachedUser=this.username;
    try{const user=await(await this.request('/api/session')).json();if(!['agus','amor'].includes(user.username))throw Object.assign(new Error('Sesión requerida'),{status:401});await this.prepareUser(user.username);this.username=user.username;this.lastAuth=Date.now();if(this.authVersion!==2)this.cursor=0;this.authVersion=2;await this.transaction(['meta'],tx=>{tx.objectStore('meta').put(this.username,'username');tx.objectStore('meta').put(this.lastAuth,'lastAuth');tx.objectStore('meta').put(2,'authVersion');tx.objectStore('meta').put(this.cursor,'cursor');});this.unlock();await this.sync();}
    catch(e){if((!e.status||e.status>=500)&&this.authVersion===2&&['agus','amor'].includes(cachedUser)&&this.lastAuth>Date.now()-90*86400000){this.unlock();this.status('Sin conexión, se guardará cuando vuelva');}else this.loginScreen(e.message&&e.message.includes('pendientes')?e.message:undefined);}
    this.channel&&(this.channel.onmessage=async e=>{await this.serial;await this.reload();if(e.data==='logout'){this.locked=true;this.loginScreen();}else this.safeRefresh();});
    setInterval(()=>this.sync(),4000);window.addEventListener('online',()=>this.sync());document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.sync();});
    if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('/sw.js').catch(()=>this.status('No se pudo activar el inicio sin conexión.'));
  }catch(e){loading=false;storageError('No pudimos abrir IndexedDB. Habilitá el almacenamiento del navegador antes de continuar.');this.loginScreen('El navegador no pudo guardar datos locales. Liberá espacio antes de continuar.');}}

};
// Sustituye sólo la persistencia. La presentación y los flujos románticos siguen siendo los originales.
commit=(next)=>Shared.commit(next);
photoTransaction=fn=>Shared.transaction(['photos'],tx=>fn(tx.objectStore('photos')));
allPhotos=()=>Shared.readAll('photos');
const originalCloseModal=closeModal;
closeModal=function(){originalCloseModal();if(Shared.deferredRefresh){Shared.deferredRefresh=false;Shared.safeRefresh();}};
uploadPhotos=async function(files,slot=null){if(uploading)return toast('Esperá a que termine la carga.');if(!db||Shared.locked)return toast('Esperá a que abra el almacenamiento local.');uploading=true;const added=[];try{for(const file of [...files].slice(0,20)){const data=await shrink(file);if(data.length>4*1024*1024)throw new Error('La foto reducida supera el límite de 3 MB.');const id=uid();await Shared.putPhoto(id,data,true);update(s=>s.photos.unshift({id,caption:'',date:today(),rotation:Math.random()*6-3}));added.push(id);}if(slot!==null&&added.length){update(s=>{const a=s.collage.slots[s.collage.template]||(s.collage.slots[s.collage.template]=[]);a[slot]={photoId:added[0],x:50,y:50,zoom:1};});closeModal();}refresh();toast('Fotos guardadas. Se subirán automáticamente al tener conexión.');Shared.sync();}catch(e){toast(e.message);}finally{uploading=false;}};
const originalRenderPhotos=renderPhotos;
renderPhotos=function(){originalRenderPhotos();for(const button of document.querySelectorAll('.polaroid')){const id=state.photos[[...button.parentNode.children].indexOf(button)]?.id;if(Shared.pendingPhotos.has(id)){const note=document.createElement('small');note.className='pending-photo';note.textContent='Pendiente de subir';button.append(note);}}};
renderSettings=function(){document.querySelector('#v-settings').innerHTML=`<div class="sectionhead"><h2>Nuestros recuerdos, juntos</h2><p>Guardados en casa y disponibles también sin conexión.</p></div><div class="settings-grid"><div class="paper"><h3>Un mismo rincón para los dos</h3><div class="notice">Tus planes y fotos se sincronizan con el servidor privado. Si se corta la conexión, podés seguir: los cambios quedan en IndexedDB y se envían solos al volver. El servidor conserva el cambio más reciente de cada registro.</div><p class="muted" style="margin-top:14px">Sesión: ${esc(Shared.username||'sin conexión')}. ${state.events.length} actividades, ${state.ideas.length} ideas, ${state.photos.length} fotos. Pendientes: ${Shared.pending.size+Shared.pendingPhotos.size}.</p><div class="stack" style="margin-top:20px"><button class="btn primary" onclick="Shared.sync()">Sincronizar ahora</button><button class="btn soft" onclick="exportData()">Exportar datos completos (.json)</button><button class="btn soft" onclick="document.querySelector('#importFile').click()">Importar copia JSON · sin duplicar</button><button class="btn soft" onclick="Shared.migrateLocal()">Subir mis datos locales al servidor</button></div><p class="muted" style="margin-top:14px">GitHub Pages y el servidor tienen almacenamientos separados. Para traer datos de la web anterior, exportalos allí e importá el JSON acá. No se borra la copia original. Importar agrega los IDs que faltan; nunca reemplaza ni borra los recuerdos existentes.</p></div><div class="paper"><h3>Siempre nuestro</h3><label class="field" for="themeSelect">Tema</label><select id="themeSelect" onchange="changeTheme(this.value)">${[['auto','Según temporada'],['fiestas','Fiestas'],['romantico','Romántico']].map(([v,n])=>`<option value="${v}" ${state.settings.theme===v?'selected':''}>${n}</option>`).join('')}</select><h3 style="margin-top:24px">También sin conexión</h3><p class="muted">En Safari, abrí Compartir → Añadir a pantalla de inicio. Primero iniciá sesión con conexión. La copia local contiene sus recuerdos: protegé el celular con código. borrar datos del sitio elimina los pendientes no enviados.</p><h3 style="margin-top:24px">Privacidad y copias</h3><p class="muted">Solo las dos cuentas pueden acceder. Los compromisos personales se editan con la cuenta de su dueño; el detalle privado del otro no se descarga. El servidor realiza copias diarias y conserva siete. Un respaldo exportado contiene fotos privadas: no lo subas a GitHub.</p><label class="field"><input type="checkbox" ${Shared.hideMarks?'checked':''} onchange="Shared.setHideMarks(this.checked)"> Ocultar marcas</label><button class="btn danger full" style="margin-top:20px" onclick="Shared.logout()">Cerrar sesión y borrar copia local</button></div></div>`;};
document.querySelector('#importFile').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;try{if(file.size>100*1024*1024)throw new Error('La copia supera 100 MB. Usá el importador de terminal.');const candidate=validatePackage(JSON.parse(await file.text()));modal('Traer nuestros recuerdos',`<p>Esta copia contiene ${candidate.state.events.length} actividades, ${candidate.state.ideas.length} ideas y ${candidate.state.photos.length} fotos.</p><div class="notice" style="margin-top:16px">Se agregarán los registros que falten, conservando sus IDs y sin duplicar ni borrar los que ya comparten.</div><button class="btn primary full" id="mergeBackup" style="margin-top:20px">Incorporar recuerdos</button>`);document.querySelector('#mergeBackup').onclick=async()=>{document.querySelector('#mergeBackup').disabled=true;try{await Shared.mergeBackup(candidate);closeModal();refresh();toast('Recuerdos incorporados. Se sincronizarán al tener conexión.');}catch(err){toast(err.message);document.querySelector('#mergeBackup').disabled=false;}};}catch(e){toast('No se pudo importar: '+e.message);}};
Shared.boot();
