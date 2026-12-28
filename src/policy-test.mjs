import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {issue} from './test-delay.mjs'
import {generate,encode,seal,open,time} from './core.mjs'
import {pack,readSafe,lockFile,unlockFile} from './stream.mjs'
const fixture=JSON.parse(readFileSync('fixture.json'))
const deadline=time(fixture.round)-1
const pair=await generate(),id=encode(new Uint8Array(32))
const clock=Date.now
const data=Buffer.from('élevation 123')
globalThis.fetch=async()=>Response.json(fixture)
const noop=()=>{}
for(const password of ['','plaîn text 🐚'])for(const file of [false,true]){
 const options={password}
 Date.now=()=>deadline-15000
 let v
 if(file){
  const parts=[]
  v=await lockFile(new File([data],'a.txt'),15,pair.publicKey,id,{write:x=>parts.push(x)},noop,options)
  v.payload=new Blob(parts)
 }else v=await seal(data,null,15,pair.publicKey,id,options)
 const save=()=>readSafe(file?pack(v):new Blob([JSON.stringify(v)]))
 v=await save()
 Object.assign(v,await issue(v.box,pair.privateKey))
 v=await save()
 assert.equal(v.round,fixture.round)
 const read=async pw=>{
  if(!file)return (await open(v,pw)).data
  const parts=[]
  await unlockFile(v,{write:x=>parts.push(x)},noop,pw)
  return Buffer.concat(parts)
 }
 await assert.rejects(read(password))
 Date.now=clock
 if(password){
  await assert.rejects(read('wrong'))
  await assert.rejects(read(''))
  const salt=v.salt;delete v.salt
  await assert.rejects(read(''))
  v.salt=salt
 }
 assert.deepEqual(await read(password),data)
}
for(const seconds of [9,2592001,10.5])await assert.rejects(seal(data,null,seconds,pair.publicKey,id),/30 days/)
for(const seconds of [10,2592000]){
 const v=await seal(data,null,seconds,pair.publicKey,id)
 assert.equal(v.ticket,undefined)
 assert.equal((await issue(v.box,pair.privateKey)).seconds,seconds)
 const fixed={...v,id:'quicknet',box:'fixed:1',ticket:'legacy',round:1}
 await assert.rejects(readSafe(new Blob([JSON.stringify(fixed)])))
}
console.log('PASS delay limits, password on/off, text/file, wrong or missing passwords, early access, unsupported fixed-date input')
