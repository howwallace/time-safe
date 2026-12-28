// Tests only. Use a local dlay build for interoperability runs, or simulate
// a ticket using the test clock and an ephemeral key for standalone tests.
import {Buffer,defaultChainInfo as net,timelockEncrypt} from 'tlock-js'
import {encode,label} from './core.mjs'
import {pathToFileURL} from 'node:url'

const worker=process.env.DLAY_WORKER
 ? (await import(pathToFileURL(process.env.DLAY_WORKER))).default
 : null

export async function issue(box,key){
 if(worker){
  const request=new Request('https://test.invalid/delay',{
   method:'POST',headers:{'content-length':String(box.length)},body:box
  })
  const response=await worker.fetch(request,{PRIVATE_KEY:encode(await crypto.subtle.exportKey('pkcs8',key))})
  if(!response.ok)throw Error('Rejected by dlay')
  return response.json()
 }
 const bytes=Buffer.from(await crypto.subtle.decrypt(label,key,Buffer.from(box,'base64')))
 const seconds=bytes.readUInt32BE()
 const round=1+Math.ceil((Date.now()+seconds*1000-net.genesis_time*1000)/(net.period*1000))
 const chain=()=>({info:async()=>net})
 return {seconds,round,ticket:await timelockEncrypt(round,bytes.subarray(4),{chain})}
}
