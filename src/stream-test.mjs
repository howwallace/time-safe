import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {randomBytes,createHash} from 'node:crypto'
import {outputName} from './direct.mjs'
import {issue} from './test-delay.mjs'
import {generate,time,seal,open,downloadName} from './core.mjs'
import {readSafe,pack,lockFile,unlockFile} from './stream.mjs'
const fixture=JSON.parse(readFileSync('fixture.json'))
const pair=await generate()
const id=createHash('sha256').update(new Uint8Array(await crypto.subtle.exportKey('spki',pair.publicKey))).digest('base64')
const clock=Date.now
globalThis.fetch=async()=>Response.json(fixture)
async function request(v){
 Date.now=()=>time(fixture.round)-15001
 try{return {...v,...await issue(v.box,pair.privateKey)}}finally{Date.now=clock}
}
const noop=()=>{}
const C=4194304
const simple=await seal(Buffer.from('legacy'),null,15,pair.publicKey,id)
assert.equal((await open(await request(await readSafe(new Blob([JSON.stringify(simple)]))))).data.toString(),'legacy')
for(const size of [0,1,C-1,C,C+1,2*C+17]){
 const original=randomBytes(size)
 const src=new File([original],'tést-例.bin')
 const parts=[]
 const v=await lockFile(src,15,pair.publicKey,id,{write(part){assert(part.length<=C+16);parts.push(part)}},noop)
 v.payload=new Blob(parts)
 const saved=pack(v)
 const timed=await readSafe(pack(await request(await readSafe(saved))))
 const out=[]
 const name=await unlockFile(timed,{write(part){assert(part.length<=C);out.push(part)}},noop)
 assert.equal(name,src.name)
 assert.deepEqual(Buffer.concat(out),original)
 await assert.rejects(readSafe(saved.slice(0,-1)))
 const reject=x=>assert.rejects(unlockFile(x,{write:noop},noop))
 await reject({...timed,meta:'!'+timed.meta.slice(1)})
 await reject({...timed,size:size+1})
 if(parts.length===3){
  await reject({...timed,payload:new Blob([parts[1],parts[0],parts[2]])})
  await reject({...timed,payload:new Blob([parts[0],parts[0],parts[2]])})
  parts[2][0]^=1
  await reject({...timed,payload:new Blob(parts)})
 }
}
console.log('PASS v1 compatibility, empty and boundary files, binary recovery, size, filename, truncation, duplicate, reordered and corrupted chunks')

for(const name of ['', '.', '..', '  ', 'NUL.txt', 'com1', 'AUX.'])
 assert.equal(downloadName(name),'recovered-file')
assert.equal(downloadName('x/y\\z\0.txt'),'x_y_z_.txt')
const legacy=await seal(Buffer.from('legacy'),'a\\b.txt',15,pair.publicKey,id)
assert.equal((await open(await request(legacy))).name,'a_b.txt')
for(const [name,expected] of [['a\\b.txt','a_b.txt'],['\ufeff例.txt','\ufeff例.txt'],['','recovered-file']]){
 const parts=[],out=[]
 const v=await lockFile(new File(['ok'],name),15,pair.publicKey,id,{write:b=>parts.push(b)},noop)
 const timed=await readSafe(pack({...await request(v),payload:new Blob(parts)}))
 assert.equal(await unlockFile(timed,{write:b=>out.push(b)},noop),expected)
 assert.equal(Buffer.concat(out).toString(),'ok')
}
console.log('PASS safe download names, legacy file recovery and leading Unicode BOM')

assert.equal(outputName('report.pdf.safe',2),'report.pdf (2).safe')
assert.equal(outputName('Recovered - report.pdf',2),'Recovered - report (2).pdf')
for(const stem of ['x'.repeat(241),'文😀'.repeat(35)]){
 for(const [name,tail] of [
  [stem+'.bin.safe','.bin (12).safe'],
  [stem+'.bin.timed.safe','.bin (12).timed.safe'],
  ['Recovered - '+stem+'.bin',' (12).bin']
 ]){
  const first=outputName(name),next=outputName(name,12)
  assert(Buffer.byteLength(first)<=240&&Buffer.byteLength(next)<=240)
  assert(next.endsWith(tail))
  assert(!next.includes('�')&&Buffer.from(next).toString()===next)
  assert.notEqual(first,next)
 }
}
console.log('PASS long output names, UTF-8 boundaries, extensions and collisions')
