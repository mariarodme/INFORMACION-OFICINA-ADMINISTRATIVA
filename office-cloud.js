import {keys,clone,equal,validate,merge,importLegacy} from './office-model.js';
import {initializeApp} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import {getAuth,setPersistence,browserSessionPersistence,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import {getDatabase,ref,get,set,remove,onValue,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js';

import {officeFirebaseConfig} from './office-config.js';

// This app must never connect to the holiday/electricity project.
// Until a new dedicated project is registered, no Firebase connection is made.
const config=officeFirebaseConfig;
const hasConfig=config&&['apiKey','authDomain','databaseURL','projectId','appId'].every(k=>typeof config[k]==='string'&&config[k].trim())&&config.projectId!=='control-de-feriados'&&!config.authDomain.includes('control-de-feriados')&&!config.databaseURL.includes('control-de-feriados');
if(!hasConfig){
 document.getElementById('officeGateMessage').textContent='La oficina está pendiente de conectar a su propio proyecto de Firebase. La información anterior permanece guardada en esta computadora.';
 window.OfficeCloud={changed(){}};
}else{
const firebase=initializeApp(config,'monte-carlo-office');
const auth=getAuth(firebase),db=getDatabase(firebase);
const workspace=ref(db,'officeAdminData/workspace'),members=ref(db,'officeAdminMembers');
const A=window.OfficeApp,$=id=>document.getElementById(id);
let user=null,admin=false,ready=false,generation=0,base=null,baseRev=0,latest=null;
let dirty=false,busy=false,conflict=false,connected=false,error='',timer=null,idleTimer=null,noticeTimer=null;
let unsub=[],importInfo=null,loading=false,hasAuthorized=false;
const LABELS={cats:'categorías',scs:'subcategorías',msgs:'textos',notes:'notas',tasks:'tareas',evs:'eventos',tbls:'tablas',trash:'papelera'};
const describeConflicts=c=>[...new Set(c.map(x=>LABELS[x.split('/')[0]]||'registros'))].join(', ');
const ownRef=uid=>ref(db,'officeAdminMembers/'+uid);
const hidden=(id,hide)=>$(id).hidden=hide;
const text=(id,v)=>$(id).textContent=v;
function status(message,state='',opt={}){
 clearTimeout(noticeTimer);
 text('officeSyncMessage',message);$('officeSync').dataset.state=state;
 hidden('officeSync',!message||!ready);
 hidden('officeRefresh',!opt.refresh);text('officeRefresh',conflict?'Cargar versión de la oficina':'Actualizar ahora');
 hidden('officeSyncRetry',!opt.retry);hidden('officePendingBackup',!opt.backup);
 if(opt.fade)noticeTimer=setTimeout(()=>{if(!busy&&!dirty&&!conflict&&!error&&(!latest||latest.rev===baseRev))hidden('officeSync',true);},3500);
}
function renderStatus(){
 if(!ready)return;
 if(conflict)status(error||'Hay cambios simultáneos en el mismo registro. Tu copia sigue pendiente.', 'error',{refresh:true,backup:true});
 else if(error)status(error,'error',{retry:true,backup:dirty});
 else if(busy||dirty)status(connected?'Guardando cambios…':'Sin conexión. Cambios pendientes: no cerrés la página.','',{backup:true});
 else if(latest&&(latest.rev>baseRev||!equal(latest.data,base)))status('Hay cambios de otro colaborador.','',{refresh:true});
 else if(!connected)status('Sin conexión. No se pueden confirmar cambios.','error');
 else status('Guardado en línea','',{fade:true});
}
function gate(message,opts={}){
 document.body.classList.add('office-locked');hidden('officeGate',false);hidden('officeSync',true);
 text('officeGateMessage',message);hidden('officeGoogle',!opts.google);hidden('officeRequest',!opts.code);
 hidden('officeRetry',!opts.retry);hidden('officeGateLogout',!user);
 if(opts.code)$('officeCode').value=user?.uid||'';
}
function detach(){
 for(const off of unsub.splice(0))off();
 clearTimeout(timer);clearTimeout(idleTimer);clearTimeout(noticeTimer);
 ready=false;busy=false;dirty=false;conflict=false;connected=false;error='';base=null;baseRev=0;latest=null;admin=false;importInfo=null;
}
function lock(message,opts={}){
 document.body.classList.add('office-locked');detach();
 if(hasAuthorized){A.reset();hasAuthorized=false;}
 $('officeCode').value='';$('officeMemberCode').value='';$('officeMemberList').replaceChildren();
 text('officeAccount','');text('officeRole','');text('officeImportResult','');text('officeMemberMessage','');gate(message,opts);
}
function decode(value){
 if(value===null)return {rev:0,data:validate(A.defaults())};
 if(!value||!Number.isInteger(value.revision)||value.revision<1||typeof value.payloadText!=='string')throw Error('La oficina contiene datos con un formato no reconocido.');
 return {rev:value.revision,data:validate(JSON.parse(value.payloadText))};
}
function safeToRender(){
 const e=document.activeElement;
 return !document.querySelector('.mo.open') && !(e?.matches('input,textarea,select,[contenteditable=true]'));
}
function applyLatest(force=false){
 if(!ready||busy||dirty||conflict||error||!latest)return;
 if(latest.rev<baseRev)return;
 if(!force&&!safeToRender()){renderStatus();return;}
 if(force&&!safeToRender()){status('Terminá la edición abierta antes de actualizar.','',{refresh:true});return;}
 const changed=!equal(A.snapshot(),latest.data);
 base=clone(latest.data);baseRev=latest.rev;
 if(changed){A.apply(base);A.render();}
 // Purge only after loading the shared data, using an ordinary transaction.
 const snap=A.snapshot(),cut=Date.now()-30*864e5;
 const kept=snap.trash.filter(x=>!(Date.parse(x.deleted_at)<cut));
 if(kept.length!==snap.trash.length){snap.trash=kept;A.apply(snap);A.render();changedLocally();}
 else renderStatus();
}
function scheduleLatest(){
 clearTimeout(idleTimer);
 idleTimer=setTimeout(()=>applyLatest(),250);
}
function download(name,data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=name+'-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function backupPending(){download('oficina-cambios-pendientes',A.snapshot());}
function changedLocally(){
 if(!ready)return;
 dirty=!equal(A.snapshot(),base);
 if(!dirty&&!busy){error='';renderStatus();scheduleLatest();return;}
 renderStatus();clearTimeout(timer);
 if(!conflict)timer=setTimeout(flush,180);
}
window.OfficeCloud={changed:changedLocally};
async function flush(){
 if(!ready||busy||!dirty||conflict)return;
 const g=generation,startedUser=user?.uid,oldBase=clone(base),oldRev=baseRev;
 let candidate;
 try{candidate=validate(A.snapshot());}catch(e){error='No se pudieron guardar estos datos: '+e.message;renderStatus();return;}
 if(equal(candidate,oldBase)){dirty=false;renderStatus();scheduleLatest();return;}
 busy=true;error='';renderStatus();
 let collision=[],issue='',committed;
 try{
  const tx=await runTransaction(workspace,current=>{
   collision=[];issue='';
   if(!ready||g!==generation||auth.currentUser?.uid!==startedUser)return;
   if(current===null&&oldRev>0){issue='No se pudo leer la versión actual. Volvé a intentar.';return;}
   try{
    const remote=decode(current), merged=merge(oldBase,candidate,remote.data);
    if(merged.conflicts.length){collision=merged.conflicts;return;}
    const encoded=JSON.stringify(validate(merged.data));
    if(new TextEncoder().encode(encoded).length>4_000_000){issue='La oficina alcanzó el límite de tamaño. Descargá una copia antes de continuar.';return;}
    return {revision:remote.rev+1,payloadText:encoded,updatedBy:startedUser,updatedAt:serverTimestamp()};
   }catch(e){issue=e.message;return;}
  },{applyLocally:false});
  if(g!==generation||!ready)return;
  if(!tx.committed){
   if(collision.length){conflict=true;error='Cambios simultáneos en '+describeConflicts(collision)+'. Guardá tu copia antes de actualizar.';}
   else error=issue||'No se pudo confirmar el guardado. Reintentá.';
  }else{
   committed=decode(tx.snapshot.val());
   // Base is what this browser submitted; any remote changes remain pending
   // until the UI can refresh safely without discarding an open edit.
   base=clone(candidate);baseRev=committed.rev;
   if(!latest||latest.rev<=committed.rev)latest=committed;
   dirty=!equal(A.snapshot(),candidate);
   if(importInfo){
    if(equal(candidate,importInfo.data)){
     const info=importInfo;importInfo=null;
     if(!info.conflicts.length){try{localStorage.setItem('mio_office_imported_v1','1')}catch{}}
     text('officeImportResult','Importación guardada en línea.'+(info.conflicts.length?' '+info.conflicts.length+' coincidencias distintas se conservaron en la copia anterior.':''));
     updateImportButtons();
    }
   }
  }
 }catch(e){if(g===generation&&ready){error='No se confirmó el guardado. Conservá una copia y reintentá.';console.warn('Office save:',e.code||e.name);}}
 finally{
  if(g===generation&&ready){
   busy=false;dirty=!equal(A.snapshot(),base);
   renderStatus();
   if(!conflict&&!error){if(dirty)timer=setTimeout(flush,100);else scheduleLatest();}
  }
 }
}
function waitForConnection(){
 return new Promise((resolve,reject)=>{
  let off=()=>{},settled=false;
  const timeout=setTimeout(()=>{if(!settled){settled=true;off();reject(Error('Sin conexión'));}},12000);
  off=onValue(ref(db,'.info/connected'),snap=>{if(snap.val()===true&&!settled){settled=true;clearTimeout(timeout);queueMicrotask(()=>off());resolve();}});
 });
}
async function authorize(current){
 const g=++generation;
 lock(current?'Comprobando acceso…':'Iniciá sesión con tu cuenta de Google para acceder a la información compartida.',{google:!current});
 user=current;hidden('officeGateLogout',!user);
 if(!current)return;
 loading=true;
 try{
  await waitForConnection();
  const token=await current.getIdTokenResult();
  if(g!==generation)return;
  if(token.signInProvider!=='google.com'){gate('Usá una cuenta de Google para acceder a la oficina.',{retry:true});return;}
  let isAdmin=false,membersSnap=null;
  try{membersSnap=await get(members);isAdmin=true;}catch(e){if(e.code!=='PERMISSION_DENIED'&&e.code!=='permission_denied')console.warn('Office access:',e.code||e.name);}
  if(g!==generation)return;
  if(!isAdmin){
   const member=await get(ownRef(current.uid));
   if(g!==generation)return;
   if(member.val()!=='staff'){gate('Esta cuenta aún no tiene permiso para ingresar.',{code:true,retry:true});return;}
  }
  const first=decode((await get(workspace)).val());
  if(g!==generation)return;
  admin=isAdmin;base=clone(first.data);baseRev=first.rev;latest=first;
  A.apply(base);A.render();gt('ov');ready=true;hasAuthorized=true;
  text('officeAccount',current.email||current.displayName||'Cuenta Google');
  text('officeRole',admin?'Administradora de la oficina':'Colaborador autorizado');
  hidden('officeAdmin',!admin);updateImportButtons();
  hidden('officeGate',true);document.body.classList.remove('office-locked');
  if(admin)renderMembers(membersSnap?.val());
  unsub.push(onValue(ref(db,'.info/connected'),s=>{if(g!==generation)return;connected=s.val()===true;renderStatus();if(connected&&dirty&&!busy&&!conflict&&!error)flush();}));
  unsub.push(onValue(workspace,s=>{
   if(g!==generation||!ready)return;
   try{const next=decode(s.val());if(!latest||next.rev>=latest.rev){latest=next;renderStatus();if(!busy&&!dirty&&!conflict)scheduleLatest();}}
   catch(e){error='No se pudo leer la información compartida. No se sobrescribirá.';renderStatus();}
  },()=>{if(g!==generation)return;++generation;lock('Ya no tenés autorización para acceder a esta oficina.',{code:true,retry:true});}));
  if(admin)unsub.push(onValue(members,s=>{if(g===generation&&ready)renderMembers(s.val());}));
  else unsub.push(onValue(ownRef(current.uid),s=>{if(g===generation&&ready&&s.val()!=='staff'){++generation;lock('Tu acceso fue retirado.',{code:true,retry:true});}}));
  scheduleLatest();
 }catch(e){
  if(g!==generation)return;
  gate('No se pudo conectar con la oficina. Confirmá que estén publicadas las reglas de acceso y que tengás conexión.',{code:true,retry:true});
  console.warn('Office load:',e.code||e.name);
 }finally{if(g===generation)loading=false;}
}
function updateImportButtons(){
 let done=false,exists=false;
 try{done=localStorage.getItem('mio_office_imported_v1')==='1';exists=A.hasLegacy()}catch{}
 $('officeImport').disabled=!exists||done;
 $('officeLegacyBackup').disabled=!exists;
 if(done)text('officeImportResult','Los registros anteriores de este navegador ya se importaron. Conservás la copia local anterior.');
 else if(!exists)text('officeImportResult','No hay registros anteriores guardados en este navegador.');
}
async function importOld(){
 if(!ready||busy||dirty||conflict){alert('Esperá a que terminen de guardarse los cambios actuales.');return;}
 try{
  const previous=validate(A.legacy());
  const firstImport=baseRev===0&&latest?.rev===0&&equal(A.snapshot(),A.defaults());
  const result=firstImport?{data:previous,conflicts:[],added:keys.reduce((n,k)=>n+previous[k].filter(x=>!A.defaults()[k].some(y=>equal(x,y))).length,0)}:importLegacy(A.snapshot(),previous);
  if(firstImport&&!equal(previous,A.defaults())&&!result.added)result.added=1;
  if(!result.added){text('officeImportResult',result.conflicts.length?'No se reemplazaron registros distintos. Descargá la copia anterior para revisar '+result.conflicts.length+' coincidencias.':'Todos los registros anteriores ya coinciden con la oficina.');return;}
  if(!confirm((firstImport?'La oficina compartida está vacía. Se cargarán los datos anteriores de esta computadora.':'Se agregarán '+result.added+' registros guardados en esta computadora, sin sustituir los que ya están en línea.')+(result.conflicts.length?' Hay '+result.conflicts.length+' coincidencias distintas que no se importarán.':'')+' ¿Continuar?'))return;
  importInfo=result;A.apply(result.data);A.render();changedLocally();
  text('officeImportResult','Importando… Esperá la confirmación de guardado.');
 }catch(e){text('officeImportResult','No se pudo importar: '+e.message+' Descargá tu copia anterior; no se ha eliminado.');}
}
function renderMembers(value){
 const list=$('officeMemberList');list.replaceChildren();
 const entries=Object.entries(value||{}).filter(([uid,role])=>role==='staff');
 if(!entries.length){const p=document.createElement('p');p.textContent='Todavía no hay colaboradores autorizados.';list.append(p);}
 for(const [uid] of entries){
  const row=document.createElement('div'),span=document.createElement('span'),btn=document.createElement('button');
  span.textContent=uid;btn.textContent='Quitar acceso';btn.className='btn dg sm';
  btn.onclick=async()=>{if(!ready||!admin||!confirm('¿Quitar el acceso a esta cuenta?'))return;try{await remove(ownRef(uid));text('officeMemberMessage','Acceso retirado.');}catch{text('officeMemberMessage','No se pudo retirar el acceso.');}};
  row.append(span,btn);list.append(row);
 }
}
$('officeGrant').onclick=async()=>{
 if(!ready||!admin)return;
 const uid=$('officeMemberCode').value.trim();
 if(!/^[A-Za-z0-9_-]{10,128}$/.test(uid)||uid===user.uid){text('officeMemberMessage','Ingresá un código válido de otro colaborador.');return;}
 if(!confirm('¿Confirmás que este código pertenece a un colaborador autorizado de Monte Carlo?'))return;
 try{await set(ownRef(uid),'staff');$('officeMemberCode').value='';text('officeMemberMessage','Acceso autorizado. La persona ya puede volver a intentar ingresar.');}
 catch{text('officeMemberMessage','No se pudo autorizar. Verificá los permisos.');}
};
$('officeGoogle').onclick=async()=>{
 $('officeGoogle').disabled=true;text('officeGateMessage','Seleccioná tu cuenta de Google.');
 try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,provider);}
 catch(e){gate('No se pudo iniciar sesión. Permití ventanas emergentes y volvé a intentar.',{google:true});console.warn('Office sign-in:',e.code||e.name);}
 finally{$('officeGoogle').disabled=false;}
};
$('officeRetry').onclick=()=>{if(!loading)authorize(auth.currentUser)};
$('officeGateLogout').onclick=()=>signOut(auth).catch(()=>gate('No se pudo cerrar sesión. Volvé a intentar.',{retry:true}));
$('officeLogout').onclick=async()=>{
 // Commit focused text/table edits before checking pending writes.
 document.activeElement?.blur();
 if(dirty||busy||conflict){alert('Hay cambios pendientes. Esperá a que se guarden o descargá la copia antes de salir.');return;}
 try{await signOut(auth);}catch{alert('No se pudo cerrar sesión.');}
};
$('officeCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('officeCode').value);text('officeGateMessage','Código copiado. Compartilo con Beatriz.');}catch{$('officeCode').select();}};
$('officeRefresh').onclick=()=>{
 if(!safeToRender()){alert('Cerrá o terminá la edición abierta antes de actualizar.');return;}
 if(conflict){if(!confirm('Los cambios pendientes no se guardaron. ¿Descargar una copia y cargar la versión compartida?'))return;backupPending();conflict=false;dirty=false;error='';importInfo=null;}
 applyLatest(true);
};
$('officeSyncRetry').onclick=async()=>{
 if(!ready||busy)return;error='';renderStatus();
 try{const fresh=decode((await get(workspace)).val());if(!latest||fresh.rev>=latest.rev)latest=fresh;if(dirty)flush();else applyLatest();}
 catch{error='No se pudo conectar. Conservá una copia y reintentá.';renderStatus();}
};
$('officePendingBackup').onclick=backupPending;
$('officeBackup').onclick=()=>download('oficina-respaldo',A.snapshot());
$('officeLegacyBackup').onclick=()=>download('oficina-datos-anteriores',A.legacy());
$('officeImport').onclick=importOld;
document.addEventListener('focusout',()=>{if(ready)scheduleLatest()});
document.addEventListener('click',()=>{if(ready&&!dirty&&!busy)scheduleLatest()});
window.addEventListener('beforeunload',e=>{if(ready&&(dirty||busy||conflict)){e.preventDefault();e.returnValue='';}});
async function start(){
 try{await setPersistence(auth,browserSessionPersistence);onAuthStateChanged(auth,authorize,()=>gate('No se pudo iniciar la sesión. Recargá la página.',{google:true}));}
 catch{gate('No se pudo preparar el acceso. Verificá la configuración de tu navegador y recargá la página.');}
}
if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});

}
