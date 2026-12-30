// Each tab owns a random temporary file under an exclusive browser lock.
// On restart, remove abandoned files only when no tab holds their lock.
const active=new Map()
async function directory(){
 if(!navigator.storage?.getDirectory||!navigator.locks)throw Error('Temporary storage unavailable. Use a normal window in a current browser.')
 return (await navigator.storage.getDirectory()).getDirectoryHandle('time-safe-stream-v2',{create:true})
}
// Firefox can lift its best-effort storage limit when persistence is granted.
// Only preflight OPFS. Download blobs can work beyond the reported quota.
export async function ensureSpace(bytes){
 const storage=navigator.storage
 if(!storage?.estimate||!globalThis.FileSystemFileHandle?.prototype?.createWritable)return
 try{await directory()}catch{return}
 async function available(){
  const estimate=await storage.estimate().catch(()=>null)
  return estimate?.quota-estimate?.usage
 }
 if(!(bytes>await available()))return
 if(storage.persist&&await storage.persist().catch(()=>false)){
  if(!(bytes>await available()))return
 }
 throw new DOMException('Insufficient browser storage.','QuotaExceededError')
}
async function sweep(){
 const dir=await directory()
 for await(const name of dir.keys()){
  if(/^ts-[a-f0-9-]{36}$/.test(name))await navigator.locks.request(name,{ifAvailable:true},async lock=>{
   if(lock)await dir.removeEntry(name).catch(()=>{})
  })
 }
}
sweep().catch(()=>{})
export async function clear(){
 await Promise.all([...active.values()].map(remove=>remove()))
}
addEventListener('pagehide',e=>{if(!e.persisted)clear()})
async function diskStage(operation){
 const dir=await directory(),name='ts-'+crypto.randomUUID()
 return new Promise((resolve,reject)=>{
  navigator.locks.request(name,async()=>{
   let writer,release
   const held=new Promise(done=>release=done)
   async function remove(){
    active.delete(name)
    try{await dir.removeEntry(name)}catch{}finally{release()}
   }
   try{
    const handle=await dir.getFileHandle(name,{create:true})
    writer=await handle.createWritable()
    const value=await operation(writer)
    await writer.close()
    const file=await handle.getFile()
    active.set(name,remove)
    resolve({value,file})
    await held
   }catch(e){
    if(writer)await writer.abort().catch(()=>{})
    await remove()
    reject(e)
   }
  }).catch(reject)
 })
}

// Some local-file origins block OPFS. Round-trip each Blob through IndexedDB
// to let the browser back it with storage. Never retain an array of byte arrays.
async function blobStage(operation,session){
 const parts=[]
 let db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('time-safe-stream-v2',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('scratch')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
 }).catch(()=>null)

 function fallback(part){
  if(!session.consent && !confirm('Temporary disk storage is unavailable. This browser may keep all selected outputs in memory. Continue only if everything fits in RAM.'))throw Error('Cancelled.')
  session.consent=true
  parts.push(part)
 }
 try{
  const value=await operation({async write(data){
   const part=new Blob([data])
   if(!db){fallback(part);return}
   // One transaction, no permanent records, including after interruption.
   const saved=await new Promise((resolve,reject)=>{
    const tx=db.transaction('scratch','readwrite')
    tx.onabort=()=>reject(tx.error||Error('Storage unavailable'))
    const store=tx.objectStore('scratch')
    store.put(part,0)
    const read=store.get(0)
    store.delete(0)
    tx.oncomplete=()=>resolve(read.result)
   }).catch(e=>{
    if(e.name==='QuotaExceededError')throw e
    db.close()
    db=null
    return null
   })
   if(saved instanceof Blob && saved.size===part.size)parts.push(saved)
   else fallback(part)
  }})
  return {value,file:new Blob(parts)}
 }finally{db?.close()}
}
export async function stageFile(operation,session={}){
 try{
  if(!globalThis.FileSystemFileHandle?.prototype?.createWritable)return blobStage(operation,session)
  await directory()
 }catch{return blobStage(operation,session)}
 return diskStage(operation)
}
