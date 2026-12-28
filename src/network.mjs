import {defaultChainInfo} from 'tlock-js'
import {decodeArmor} from 'tlock-js/age/armor.js'
import {readAge} from 'tlock-js/age/age-reader-writer.js'

// Count decoded bytes even for compressed or chunked responses.
export async function readLimitedJson(response){
 const bytes=new Uint8Array(16*1024)
 const reader=response.body?.getReader()
 if(!reader)throw Error('Missing response body.')
 let size=0
 try{
  while(true){
   const {done,value}=await reader.read()
   if(done)break
   if(value.length>bytes.length-size){
    reader.cancel().catch(()=>{})
    throw Error('Response too large.')
   }
   bytes.set(value,size)
   size+=value.length
  }
 }finally{reader.releaseLock()}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)))
}

// Check new worker replies only. Authenticating the secret requires the beacon.
export function checkTicket(ticket,round){
 const {header,body}=readAge(decodeArmor(ticket))
 const [recipient]=header.recipients
 // Quicknet stanza, AGE header MAC, and a 32-byte secret with nonce and tag.
 if(header.version!=='age-encryption.org/v1'||header.recipients.length!==1||
    recipient.type!=='tlock'||recipient.args.length!==2||
    recipient.args[0]!==String(round)||recipient.args[1]!==defaultChainInfo.hash||
    recipient.body.length!==128||header.mac.length!==32||body.length!==64){
  throw Error('Invalid Quicknet ticket.')
 }
}
