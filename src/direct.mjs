// Leave room under the common 255-byte limit for browser swap-file suffixes.
const maxNameBytes=240,utf=new TextEncoder()
export function outputName(name,index=1){
 const safe=name.endsWith('.timed.safe')?'.timed.safe':name.endsWith('.safe')?'.safe':''
 const base=name.slice(0,name.length-safe.length)
 const dot=base.lastIndexOf('.')
 const number=index===1?'':' ('+index+')'
 let stem=base,tail=number+safe
 if(dot>0){
  const ext=base.slice(dot)
  const suffix=safe?ext+tail:number+ext
  // Treat an exceptionally long extension as part of the name.
  if(utf.encode(suffix).length<=maxNameBytes-16){
   stem=base.slice(0,dot)
   tail=suffix
  }
 }
 const room=maxNameBytes-utf.encode(tail).length
 const {read}=utf.encodeInto(stem,new Uint8Array(room))
 return (read===stem.length?stem:stem.slice(0,read).replace(/[ .]+$/,''))+tail
}

// Serialize name allocation across tabs. Never open an existing file for writing.
async function reserve(folder,name){
 for(let i=1;;i++){
  const candidate=outputName(name,i)
  try{await folder.getFileHandle(candidate)}
  catch(e){
   if(e.name==='TypeMismatchError')continue // occupied by a directory
   if(e.name!=='NotFoundError')throw e
   const handle=await folder.getFileHandle(candidate,{create:true})
   if((await handle.getFile()).size)continue
   return handle
  }
 }
}

export async function writeNew(folder,name,operation){
 const handle=await navigator.locks.request('time-safe-create',()=>reserve(folder,name))
 let writer
 try{
  writer=await handle.createWritable()
  await operation(writer)
  await writer.close()
 }catch(e){
  if(writer)await writer.abort().catch(()=>{})
  // Remove only the empty placeholder left by an aborted write.
  try{
   const current=await folder.getFileHandle(handle.name)
   if(await handle.isSameEntry(current)&&!(await current.getFile()).size)await folder.removeEntry(handle.name)
  }catch{}
  throw e
 }
 return handle.getFile()
}
