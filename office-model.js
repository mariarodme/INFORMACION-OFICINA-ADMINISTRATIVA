export const keys=['cats','scs','msgs','notes','tasks','evs','tbls','trash'];
export const clone=x=>JSON.parse(JSON.stringify(x));
const canon=x=>x===undefined?undefined:JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export const equal=(a,b)=>canon(a)===canon(b);
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(x);
const str=x=>typeof x==='string';
const kinds={texto:'msgs',nota:'notes',tarea:'tasks',evento:'evs',tabla:'tbls'};
function record(k,r){
 if(!r||typeof r!=='object'||Array.isArray(r)||!idOk(r.id))return false;
 switch(k){
 case 'cats':return str(r.name);
 case 'scs':return idOk(r.cat_id)&&str(r.name);
 case 'msgs':return idOk(r.cat_id)&&idOk(r.subcat_id)&&str(r.name)&&str(r.body);
 case 'notes':return str(r.title)&&str(r.body)&&(!r.color||['blue','green','amber'].includes(r.color))&&(!r.date||str(r.date));
 case 'tasks':return str(r.text)&&['alta','media','baja'].includes(r.priority)&&typeof r.done==='boolean';
 case 'evs':return str(r.title)&&str(r.date)&&(!r.time||str(r.time));
 case 'tbls':return str(r.name)&&Array.isArray(r.cols)&&r.cols.every(str)&&Array.isArray(r.rows)&&r.rows.every(row=>Array.isArray(row)&&row.every(v=>v===null||str(v)||typeof v==='number'||typeof v==='boolean'));
 case 'trash':try{return Object.hasOwn(kinds,r.type)&&str(r.name)&&str(r.deleted_at)&&str(r.data)&&record(kinds[r.type],JSON.parse(r.data))}catch{return false}
 default:return false;
 }
}
export function validate(data){
 if(!data||typeof data!=='object')throw Error('Formato de datos inválido.');
 for(const k of keys){
  if(!Array.isArray(data[k])||!data[k].every(r=>record(k,r))||new Set(data[k].map(r=>r.id)).size!==data[k].length)throw Error('Datos inválidos o identificadores repetidos: '+k);
 }
 return clone(Object.fromEntries(keys.map(k=>[k,data[k]])));
}
export function merge(base,local,remote){
 const data={}, conflicts=[];
 for(const k of keys){
  const b=new Map(base[k].map(x=>[x.id,x])), l=new Map(local[k].map(x=>[x.id,x])), r=new Map(remote[k].map(x=>[x.id,x]));
  const chosen=new Map();
  for(const id of new Set([...r.keys(),...l.keys(),...b.keys()])){
   const before=b.get(id), mine=l.get(id), theirs=r.get(id);
   if(equal(mine,before)) {if(theirs!==undefined)chosen.set(id,theirs);}
   else if(equal(theirs,before)||equal(mine,theirs)){if(mine!==undefined)chosen.set(id,mine);}
   else conflicts.push(k+'/'+id);
  }
  // preserve local order for newly added records; preserve remote order otherwise
  data[k]=[...new Set([...r.keys(),...l.keys()])].filter(id=>chosen.has(id)).map(id=>chosen.get(id));
 }
 // Prevent orphaning new records if a category or subcategory was deleted remotely.
 const cats=new Set(data.cats.map(x=>x.id)), scs=new Map(data.scs.map(x=>[x.id,x.cat_id]));
 const orphan=(d,k,x)=>k==='scs'?!d.cats.some(c=>c.id===x.cat_id):!d.cats.some(c=>c.id===x.cat_id)||!d.scs.some(s=>s.id===x.subcat_id&&s.cat_id===x.cat_id);
 for(const x of data.scs)if(!cats.has(x.cat_id)&&!(base.scs.some(y=>equal(x,y)&&orphan(base,'scs',y))))conflicts.push('scs/'+x.id);
 for(const x of data.msgs)if((!cats.has(x.cat_id)||scs.get(x.subcat_id)!==x.cat_id)&&!(base.msgs.some(y=>equal(x,y)&&orphan(base,'msgs',y))))conflicts.push('msgs/'+x.id);
 return {data,conflicts};
}
export function importLegacy(remote,legacy){
 const output=clone(remote), conflicts=[];
 // Only add missing IDs; never overwrite an existing cloud record. Parent conflicts
 // also prevent attaching imports to a different category/subcategory.
 const blockedCats=new Set(),blockedScs=new Set();
 let added=0;
 for(const k of keys){
  for(const x of legacy[k]){
   const prior=output[k].find(y=>y.id===x.id);
   const blocked=(k==='scs'||k==='msgs')&&(blockedCats.has(x.cat_id)||!output.cats.some(c=>c.id===x.cat_id)) || k==='msgs'&&(blockedScs.has(x.subcat_id)||!output.scs.some(s=>s.id===x.subcat_id&&s.cat_id===x.cat_id));
   if(blocked||(prior&&!equal(prior,x))){
    conflicts.push(k+'/'+x.id);if(k==='cats')blockedCats.add(x.id);if(k==='scs')blockedScs.add(x.id);continue;
   }
   if(!prior){output[k].push(clone(x));added++;}
  }
 }
 return {data:output,conflicts,added};
}
