import {createPublicKey} from 'node:crypto'
import {notices} from './notices.mjs'
import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write} from 'node:fs'

const {version}=JSON.parse(read('package.json','utf8'))
const license=read('../LICENSE','utf8')
async function bundle(entry,options){
 const result=await build({
  entryPoints:[entry],bundle:true,minify:true,platform:'browser',
  metafile:true,write:false,drop:['console'],legalComments:'inline',
  preserveSymlinks:true,...options
 })
 return result.outputFiles[0].text+'\n/*!\n'+license+'\n'+notices(result.metafile.inputs)+'\n*/\n'
}
const code=await bundle('app.mjs',{define:{
 ENDPOINT:'"https://placeholder.invalid/delay"',PUBLIC:'"KEY_PLACEHOLDER_532"'
}})
const fontCSS=read('font/wght.css','utf8').replaceAll('Space Grotesk Variable','Space Grotesk').replace(/url\(\.\/(files\/[\w-]+\.woff2)\)/g,(_,path)=>'url(data:font/woff2;base64,'+read('font/'+path).toString('base64')+')')
const template=path=>read(path,'utf8').replace('<style>',()=>'<style>/*'+read('font/LICENSE','utf8')+'*/\n'+fontCSS)
const html=template('index.html').replace('/*APP*/',()=>code.replace(/<\/script/gi,'<\\/script'))
const setup=template('setup-template.html').replace('APP_VERSION',version)
 .replace('PAYLOAD',Buffer.from(html).toString('base64'))
// Embed only the public SPKI key and the production delay endpoint.
const {endpoint,publicKey}=JSON.parse(read('public-worker.json','utf8'))
if(!/^https:\/\/[a-z0-9-]+\.vercel\.app\/api\/delay$/.test(endpoint))throw Error('Invalid worker endpoint')
const key=createPublicKey({key:Buffer.from(publicKey,'base64'),format:'der',type:'spki'})
if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength!==3072||
   key.export({format:'der',type:'spki'}).toString('base64')!==publicKey)throw Error('Expected a 3072-bit RSA public key')
write('../time-safe.html',html.replaceAll('KEY_PLACEHOLDER_532',publicKey).replaceAll('https://placeholder.invalid/delay',endpoint))
write('../setup.html','<!--\n'+license+'-->\n'+setup)
