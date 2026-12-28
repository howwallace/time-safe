import {validateEnvelope} from './stream.mjs'
import {generate,seal,open,time} from './core.mjs'
import {issue} from './test-delay.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const fixture=JSON.parse(readFileSync('fixture.json'))
const pair=await generate()
const send=box=>issue(box,pair.privateKey)
const data=Buffer.from([0,1,255,2])
const v=await seal(data,'x.bin',43200,pair.publicKey,Buffer.alloc(32).toString('base64'))
const clock=Date.now
let now=time(fixture.round)-43200001
Date.now=()=>now
const out=await send(v.box)
assert.equal(out.round,fixture.round)
assert.equal(out.seconds,43200)
now+=3000
assert.equal((await send(v.box)).round,out.round+1)
await assert.rejects(send('!'+v.box.slice(1)))
Object.assign(v,out)
validateEnvelope(v)
for(const round of [0,-1,1.5,Number.MAX_SAFE_INTEGER]){
 assert.throws(()=>validateEnvelope({...v,round}))
}
assert.throws(()=>validateEnvelope({...v,ticket:'x'.repeat(4097)}))
globalThis.fetch=async()=>Response.json(fixture)
await assert.rejects(open(v),/early/)
Date.now=clock
assert.deepEqual((await open(v)).data,data)
await assert.rejects(open({...v,body:'!'+v.body.slice(1)}))
globalThis.fetch=async()=>Response.json({...fixture,signature:'00'.repeat(48)})
await assert.rejects(open(v))
console.log('PASS: deadline, retry, corrupt envelope, early open, binary recovery, altered payload, invalid beacon')
