import {Buffer as B,defaultChainInfo as net,defaultChainUrl,roundTime,timelockDecrypt} from 'tlock-js'
import {readLimitedJson} from './network.mjs'
export function downloadName(name){
 if(typeof name!=='string')throw Error('Invalid filename.')
 const clean=name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[ .]+$/,'')
 if(!clean||/^(con|prn|aux|nul|com[1-9]|lpt[1-9]) *(\.|$)/i.test(clean))return 'recovered-file'
 return clean
}
export const rsa={name:'RSA-OAEP',hash:'SHA-256'}
export const generate=()=>crypto.subtle.generateKey({...rsa,modulusLength:3072,publicExponent:new Uint8Array([1,0,1])},true,['encrypt','decrypt'])
export const encode=x=>B.from(x).toString('base64')
const decode=x=>B.from(x,'base64')
// Preserve the original v1 wire label for existing sealed envelopes.
export const label={name:rsa.name,label:B.from('After / delay / v1')}
const chain=()=>({info:async()=>net})
export const time=r=>roundTime(net,r)
export const maxDelay=30*86400
export function check(seconds){
 if(!Number.isInteger(seconds)||seconds<10||seconds>maxDelay)throw Error('Choose a delay between 10 seconds and 30 days.')
}
const aes=(raw,use)=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,[use])
// Combine the secret released by drand with a password-derived salt.
// With no password the original v1/v2 key format stays unchanged.
async function contentKey(raw,salt,password,use){
 if(salt===undefined)return aes(raw,use)
 if(!password)throw Error('Enter the password for this safe.')
 const utf=new TextEncoder()
 const pw=await crypto.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveBits'])
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:decode(salt),iterations:600000},pw,256)
 try{
  const secret=await crypto.subtle.importKey('raw',raw,'HKDF',false,['deriveKey'])
  return await crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:bits,info:utf.encode('time-safe/password/v1')},secret,{name:'AES-GCM',length:256},false,[use])
 }finally{new Uint8Array(bits).fill(0)}
}
export async function prepare(seconds,publicKey,id,{password}={}){
 const bytes=B.alloc(36)
 const raw=bytes.subarray(4)
 crypto.getRandomValues(raw)
 try{
  check(seconds)
  bytes.writeUInt32BE(seconds)
  const envelope={id,box:encode(await crypto.subtle.encrypt(label,publicKey,bytes))}
  if(password)envelope.salt=encode(crypto.getRandomValues(new Uint8Array(16)))
  const key=await contentKey(raw,envelope.salt,password,'encrypt')
  return {key,envelope}
 }finally{bytes.fill(0)}
}
export async function seal(data,name,seconds,publicKey,id,options){
  const {key,envelope}=await prepare(seconds,publicKey,id,options)
  const {box}=envelope
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const plain=B.concat([B.from(JSON.stringify(name)+'\n'),data])
  const body=encode(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:B.from(box)},key,plain))
  plain.fill(0)
  return {version:1,...envelope,iv:encode(iv),body}
}
export async function recover(v,password){
 const client={chain,options:{disableBeaconVerification:false},async get(r){
  if(r!==v.round)throw Error('Round mismatch')
  const res=await fetch(defaultChainUrl+'/public/'+r,{signal:AbortSignal.timeout(15000),credentials:'omit'})
  if(!res.ok)throw Error('Beacon unavailable')
  return readLimitedJson(res)
 }}
 const raw=await timelockDecrypt(v.ticket,client)
 try{
  return await contentKey(raw,v.salt,password,'decrypt')
 }finally{raw.fill(0)}
}
export async function open(v,password){
  const key=await recover(v,password)
  const plain=B.from(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(v.iv),additionalData:B.from(v.box)},key,decode(v.body)))
  const i=plain.indexOf(10)
  const name=JSON.parse(plain.subarray(0,i).toString())
  return {name:name===null?null:downloadName(name),data:plain.subarray(i+1)}
}
