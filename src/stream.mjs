import {prepare,encode,recover,time} from './core.mjs'
const chunk=4*1024*1024, header=8192, magic='TIME-SAFE/2\n'
const utf=new TextEncoder(), text=new TextDecoder('utf-8',{fatal:true})
function valid(ok){if(!ok)throw Error('Incomplete or invalid safe. Keep the original.')}
export function pack(v){
 const {version,box,id,size,meta,salt,ticket,round,payload}=v
 const line=magic+JSON.stringify({version,box,id,size,meta,salt,ticket,round})
 valid(line.length<=header && /^[\x20-\x7e\n]+$/.test(line))
 return new Blob([line.padEnd(header),payload])
}
export async function readSafe(file){
 const start=await file.slice(0,header).text()
 if(!start.startsWith(magic)){
  valid(file.size<=15*1048576)
  const v=JSON.parse(await file.text())
  valid(v.version===1 && typeof v.iv==='string' && typeof v.body==='string')
  validateEnvelope(v)
  return v
 }
 const v=JSON.parse(start.slice(magic.length))
 validateEnvelope(v)
 valid(v.version===2 && typeof v.meta==='string' && v.meta.length<=4096)
 valid(Number.isSafeInteger(v.size)&&v.size>=0&&file.size===header+v.size+16*Math.ceil(v.size/chunk))
 v.payload=file.slice(header)
 return v
}
export function validateEnvelope(v){
 if(v.salt!==undefined)valid(typeof v.salt==='string'&&/^[A-Za-z0-9+/]{22}==$/.test(v.salt))
 if(v.ticket!==undefined||v.round!==undefined)valid(Number.isSafeInteger(v.round)&&v.round>0&&Number.isFinite(new Date(time(v.round)).getTime())&&typeof v.ticket==='string'&&v.ticket.length>0&&v.ticket.length<=4096)
 if(v.id==='quicknet')valid(v.ticket&&v.box==='fixed:'+v.round)
 else{
  valid(typeof v.box==='string'&&/^[A-Za-z0-9+/]{512}$/.test(v.box))
  valid(typeof v.id==='string' && /^[a-zA-Z0-9+/]{43}=$/.test(v.id))
 }
}
// A fresh key per file. Counter zero authenticates the filename, 1..N the data.
// Length and envelope are authenticated even for an empty file.
function params(v,i){
 const iv=new Uint8Array(12)
 new DataView(iv.buffer).setBigUint64(4,BigInt(i))
 return {name:'AES-GCM',iv,additionalData:utf.encode(magic+v.box+':'+v.id+':'+v.size+':'+i)}
}
async function transform(v,input,key,output,progress,decrypt){
 for(let offset=0,i=1;offset<v.size;offset+=chunk,i++){
  const len=Math.min(chunk,v.size-offset), start=offset+(decrypt?16*(i-1):0)
  const n=len+(decrypt?16:0)
  const data=await input.slice(start,start+n).arrayBuffer()
  valid(data.byteLength===n)
  const result=await crypto.subtle[decrypt?'decrypt':'encrypt'](params(v,i),key,data)
  await output.write(new Uint8Array(result))
  progress(offset+len,v.size)
 }
}
export async function lockFile(f,seconds,publicKey,id,output,progress,options){
  valid(Number.isSafeInteger(f.size)&&utf.encode(f.name).length<=2048)
  const {key,envelope}=await prepare(seconds,publicKey,id,options)
  const v={version:2,...envelope,size:f.size}
  v.meta=encode(await crypto.subtle.encrypt(params(v,0),key,utf.encode(f.name)))
  await transform(v,f,key,output,progress,false)
  return v
}
export async function unlockFile(v,output,progress,password){
 const key=await recover(v,password)
 const name=text.decode(await crypto.subtle.decrypt(params(v,0),key,Uint8Array.from(atob(v.meta),c=>c.charCodeAt(0))))
 valid(name&&!/[\/\\\x00]/.test(name)&&name!=='.'&&name!=='..')
 await transform(v,v.payload,key,output,progress,true)
 return name
}
