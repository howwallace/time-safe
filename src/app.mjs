import {pack,payloadSize,headerBytes,writeSafe,readSafe,lockFile,prepareUnlock,validateEnvelope} from './stream.mjs'
import {checkTicket,readLimitedJson} from './network.mjs'
import {writeNew} from './direct.mjs'
import {clear,ensureSpace,stageFile} from './storage.mjs'
import {Buffer as B} from 'tlock-js'
import {rsa,seal,open,time,check,maxDelay,encode} from './core.mjs'
const $=id=>document.getElementById(id)
const say=(id,t)=>$(id).textContent=t
const show=(id,on)=>$(id).hidden=!on
let mode='text',stage='start',v,url,timer

const keys=(async()=>{
 const pair={publicKey:await crypto.subtle.importKey('spki',B.from(PUBLIC,'base64'),rsa,true,['encrypt'])}
 const id=encode(await crypto.subtle.digest('SHA-256',await crypto.subtle.exportKey('spki',pair.publicKey)))
 return {...pair,id}
})()
const files=[]
const canWrite=!!(window.showDirectoryPicker&&navigator.locks&&globalThis.FileSystemFileHandle?.prototype.createWritable)
let folder
function direct(){return canWrite&&$('destination').value==='folder'}
async function chooseDestination(){
 try{return await showDirectoryPicker({mode:'readwrite'})}
 catch(e){
  if(e.name==='AbortError')throw Error('Cancelled.')
  throw e
 }
}
const quotaMessage='Browser storage limit reached. '+(canWrite?'Choose a destination folder instead of regular downloads and retry.':'Allow persistent storage and retry, or use a browser with folder write access.')
let safeName=''
function fade(list){
 list.classList.toggle('fade',list.scrollHeight-list.clientHeight-list.scrollTop>1)
}
for(const list of [$('queue'),$('downloads')]){
 list.addEventListener('scroll',()=>fade(list),{passive:true})
 new ResizeObserver(()=>fade(list)).observe(list)
}
function selection(){
 const previous=$('queue').scrollTop
 const picking=mode==='file'
 const count=picking?files.length:0
 const f=$('pick').files[0]
 show('destination',canWrite&&!!(count||f))
 show('fallback',!canWrite&&!!(count||f))
 $('browse').classList.toggle('compact',!!count)
 say('filename',picking?(count?'Add more files ('+count+' selected)':'Choose files'):(f?.name||'Choose a safe'))
 say('sub',picking?'One .safe per file. Filenames stay visible.':f?'Choose another file':'Locked or timed .safe file')
 show('queue',!!count)
 $('queue').replaceChildren()
 if(count){
  for(const [i,file] of files.entries()){
   const row=fileRow('queue',file.name)
   const remove=document.createElement('button')
   remove.textContent='Remove'
   remove.setAttribute('aria-label','Remove '+file.name)
   remove.onclick=()=>{files.splice(i,1);selection()}
   row.append(remove)
  }
 }
 $('queue').scrollTop=previous
 fade($('queue'))
 if(picking)say('act',count>1?'Lock '+count+' files':'Lock locally')
}
function fileRow(list,name){
 const row=document.createElement('div'),label=document.createElement('span')
 row.className='row'
 label.title=name
 const chars=Array.from(name)
 const head=document.createElement('bdi'),tail=document.createElement('bdi')
 head.className='fileHead'
 tail.className='fileTail'
 const keep=Math.min(8,Math.floor(chars.length/2))
 head.textContent=chars.slice(0,chars.length-keep).join('')
 tail.textContent=chars.slice(chars.length-keep).join('')
 label.append(head,tail)
 row.append(label)
 $(list).append(row)
 return row
}
function choose(m){
 for(const k of ['text','file','load','about']){
  $(k).classList.toggle('on',m===k)
  $(k).setAttribute('aria-pressed',String(m===k))
 }
 show('queue',false)
 show('info',m==='about');show('act',m!=='about')
 show('browse',m==='file'||m==='load');show('note',m==='text')
 show('details',m!=='about')
 $('options').classList.toggle('inactive',m==='load')
 $('guide').classList.toggle('inactive',m!=='load')
 say('error','')
 show('destination',false)
 show('fallback',false)
 if(m==='about')return
 if(mode!==m){folder=null;$('pick').value=''}
 mode=m
 $('pick').multiple=m==='file'
 $('pick').accept=m==='load'?'.safe':''
 say('act',m==='load'?$('load').textContent:'Lock locally')
 selection()
}
$('pick').onchange=()=>{
 say('error','')
 if(mode==='file'){
  for(const file of $('pick').files)files.push(file)
  $('pick').value=''
 }
 selection()
 $('queue').scrollTop=0
 fade($('queue'))
}
$('browse').onclick=()=>$('pick').click()
let activeHelp=null, pinned=false
function closeHelp(){
 if(activeHelp){
  show(activeHelp,false)
  $(activeHelp+'Btn').setAttribute('aria-expanded','false')
  activeHelp=null
 }
 pinned=false
}
function openHelp(id){
 if(activeHelp===id)return
 closeHelp()
 activeHelp=id
 const tip=$(id),button=$(id+'Btn')
 button.setAttribute('aria-expanded','true')
 show(id,true)
 tip.classList.toggle('below',button.getBoundingClientRect().top<tip.offsetHeight+8)
}
for(const id of ['timing','advice']){
 const button=$(id+'Btn'),wrap=button.parentElement
 button.onpointerenter=e=>{if(e.pointerType==='mouse')openHelp(id)}
 button.onfocus=()=>{if(button.matches(':focus-visible'))openHelp(id)}
 button.onblur=()=>{if(activeHelp===id)closeHelp()}
 wrap.onpointerleave=e=>{if(e.pointerType==='mouse'&&activeHelp===id&&!pinned&&!button.matches(':focus-visible'))closeHelp()}
 button.onclick=()=>{
  if(activeHelp===id&&pinned)closeHelp()
  else{openHelp(id);pinned=true}
 }
}
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.helper'))closeHelp()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab')closeHelp()})
function updateLimits(){
 const unit=Number($('units').value)
 $('amount').min=Math.ceil(10/unit)
 $('amount').max=maxDelay/unit
}
$('units').onchange=updateLimits
function wipe(){
 files.length=0
 for(const id of ['pw','confirm','answer','note','pick'])$(id).value=''
 selection()
}
for(const k of ['text','file','load','about'])$(k).onclick=()=>choose(k)
choose('text');updateLimits()
function clearDownload(){
 if(url)URL.revokeObjectURL(url)
 url=undefined
 const link=$('save')
 link.removeAttribute('href')
 link.removeAttribute('download')
 link.textContent=''
 show('save',false)
}
function download(blob,name,label){
 clearDownload()
 url=URL.createObjectURL(blob)
 Object.assign($('save'),{href:url,download:name,textContent:label})
 show('save',true)
}
function render(saved=false){
 show('start',false);show('reset',true)
 wipe();show('title',true);show('hint',true)
 show('challenge',!!(v.ticket&&v.salt))
 if(v.ticket){
  stage='timed'
  const deadline=time(v.round)
  say('hint','The time lock expires at '+new Date(deadline).toLocaleString()+'. Save the timed copy before closing.')
  show('clock',true)
  const tick=()=>{
   const left=Math.max(0,Math.ceil((deadline-Date.now())/1000))
   say('title',left?'Waiting for release':'Time lock expired')
   say('clock',[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':'))
   $('act').disabled=!!left||working
  }
  timer=setInterval(tick,500);tick()
  say('act','Unlock with drand')
 }else{
  stage='sealed'
  say('title','Locked')
  say('hint','Select Request unlock to start the countdown. You can’t cancel it.')
  if(v.salt)$('hint').textContent+=' You’ll need your password to open the safe.'
  say('act','Request unlock')
 }
 if(direct()&&v.version===2){
  clearDownload()
  if(!folder)say('hint',v.ticket?'The time lock expires at '+new Date(time(v.round)).toLocaleString()+'. Choose a private folder for the decrypted file when unlocking.':'Select Request unlock and choose where to save the timed copy. The countdown starts after you choose a folder.')
  if(saved)say('hint','Saved '+safeName+' in '+folder.name+'. '+$('hint').textContent)
  return
 }
 download(v.version===2?pack(v):new Blob([JSON.stringify(v)]),safeName,v.ticket?'Save timed safe':'Save locked safe')
}
async function retryTimed(){
 await saveTimed(await chooseDestination())
}
async function saveTimed(destination){
 show('timedSave',true)
 const file=await writeNew(destination,safeName,out=>writeSafe(v,out,progress))
 show('timedSave',false)
 say('hint','Saved '+file.name+' in '+destination.name+'. The time lock expires at '+new Date(time(v.round)).toLocaleString()+'. Choose a private folder for the decrypted file when unlocking.')
}
$('reset').onclick=()=>{
 folder=null
 $('destination').value='folder'
 show('timedSave',false)
 safeName=''
 for(const a of $('downloads').querySelectorAll('a'))URL.revokeObjectURL(a.href)
 $('downloads').replaceChildren()
 show('downloads',false)
 clear();clearInterval(timer);clearDownload();v=null;stage='start'
 wipe();closeHelp()
 for(const id of ['clock','save','reset','result','title','hint','challenge'])show(id,false)
 say('result','');show('act',true);show('start',true);$('act').disabled=false;choose('text')
}
function progress(done,total){
 $('meter').value=done/total
 say('status',Math.floor(100*done/total)+'% ('+Math.ceil(done/1048576)+' of '+Math.ceil(total/1048576)+' MiB)')
 show('busy',true)
}
function lockToFolder(f,seconds,publicKey,id,update,options){
 return writeNew(folder,f.name+'.safe',out=>lockFile(f,seconds,publicKey,id,out,update,{...options,includeHeader:true}))
}
async function lockBatch(seconds,publicKey,id,options){
 const names=new Set(),suffix=new Map()
 const count=files.length
 let made=0
 const storage={}
 for(const [i,f] of files.entries()){
  const prefix='File '+(i+1)+' of '+count+' — '
  const update=(done,total)=>{
   $('meter').value=(i+done/total)/count
   say('status',prefix+Math.floor(100*done/total)+'%')
   show('busy',true)
  }
  update(0,1)
  try{
   if(folder){
    const saved=await lockToFolder(f,seconds,publicKey,id,update,options)
    fileRow('downloads',saved.name).append('Saved')
    made++
    continue
   }
   const {value,file}=await stageFile(out=>lockFile(f,seconds,publicKey,id,out,update,options),storage)
   const blob=pack({...value,payload:file})
   const base=f.name.normalize().toLowerCase()
   let n=suffix.get(base)||1,name=f.name
   while(names.has(name.normalize().toLowerCase()))name=f.name+' ('+(++n)+')'
   suffix.set(base,n)
   names.add(name.normalize().toLowerCase())
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob)
   a.download=name+'.safe'
   a.textContent='Save'
   a.setAttribute('aria-label','Save '+a.download)
   fileRow('downloads',a.download).append(a)
   made++
  }catch(e){
   if(e.message==='Cancelled.')break
   const failure=document.createElement('p')
   failure.textContent=f.name+' — '+(!direct()&&e.name==='QuotaExceededError'?quotaMessage:e.message)
   $('downloads').append(failure)
   if(e.name==='QuotaExceededError')break
  }
 }
 if(!made){
  const reason=$('downloads').textContent
  $('downloads').replaceChildren()
  throw Error(reason||'Cancelled.')
 }
 stage='batch'
 wipe()
 show('start',false)
 for(const id of ['title','hint','downloads','reset'])show(id,true)
 fade($('downloads'))
 say('title',made===count?count+' files locked':made+' of '+count+' files locked')
 if(folder){
  say('hint','Saved in '+folder.name+'. Open each safe to request unlock.')
  show('act',false)
  return
 }
 say('hint','Open each safe and select Request unlock to start its countdown. Allow multiple downloads or save individually. Check your downloads before clearing.')
 say('act','Save all')
}
async function saveAll(){
 for(const a of $('downloads').querySelectorAll('a')){
  a.click()
  await new Promise(done=>setTimeout(done,250))
 }
}
async function run(){
 if(stage==='batch')return saveAll()
 if(stage==='start'){
  const f=mode==='file'?files[0]:$('pick').files[0]
  if(mode!=='text'&&!f)throw Error(mode==='load'?'Choose a .safe file first.':'Choose a file first.')
  if(mode==='load'){
   v=await readSafe(f)
   safeName=f.name.replace(/\.safe$/i,'')+'.safe'
  }else{
   const seconds=Number($('amount').value)*Number($('units').value)
   const options={password:$('pw').value}
   if(options.password!==$('confirm').value)throw Error('Passwords do not match.')
   check(seconds)
   if(mode==='file')folder=direct()?await chooseDestination():null
   const {id,publicKey}=await keys
   if(mode==='file'){
    if(!folder)await ensureSpace(files.reduce((total,file)=>total+payloadSize(file.size),0))
    if(files.length>1)return lockBatch(seconds,publicKey,id,options)
    if(folder){
     const saved=await lockToFolder(f,seconds,publicKey,id,progress,options)
     safeName=saved.name
     v=await readSafe(saved)
     return render(true)
    }
    safeName=f.name+'.safe'
    const {value,file}=await stageFile(out=>lockFile(f,seconds,publicKey,id,out,progress,options))
    v={...value,payload:file}
   }else{
    safeName='text.safe'
    const data=B.from($('note').value)
    if(!data.length)throw Error('Enter some text first.')
    if(data.length>10485760)throw Error('Text is limited to 10 MiB. For longer text, use '+$('file').textContent+'.')
    v=await seal(data,null,seconds,publicKey,id,options)
    data.fill(0)
   }
  }
  render()
 }else if(stage==='sealed'){
  // A folder chosen for a reopened safe belongs to this request only.
  const timedFolder=v.version===2&&direct()?(folder??await chooseDestination()):null
  const {id}=await keys
  if(v.id!==id)throw Error('Use the time-safe app that created this safe.')
  const res=await fetch(ENDPOINT,{method:'POST',body:v.box,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(20000)})
  if(!res.ok)throw Error('Service rejected the request. Keep your locked copy.')
  let timed
  try{
   const out=await readLimitedJson(res)
   timed={...v,round:out?.round,ticket:out?.ticket}
   if(!timed.ticket)throw Error()
   validateEnvelope(timed)
   checkTicket(timed.ticket,timed.round)
   if(timed.version===2)headerBytes(timed)
  }catch{throw Error('Invalid service reply. Keep your locked copy.')}
  safeName=safeName.slice(0,-5)+'.timed.safe'
  v=timed
  render()
  if(timedFolder)await saveTimed(timedFolder)
 }else{
  const password=$('answer').value
  if(v.salt&&!password){say('error','Enter the password to unlock.');return}
  if(v.version===2){
   // Never implicitly write plaintext to the encrypted safe's destination.
   const recoveryFolder=direct()?await chooseDestination():null
   if(!recoveryFolder)await ensureSpace(v.size)
   const unlocked=await prepareUnlock(v,password)
   const write=out=>unlocked.write(out,progress)
   const file=recoveryFolder?await writeNew(recoveryFolder,'Recovered - '+unlocked.name,write):(await stageFile(write)).file
   clearInterval(timer);$('answer').value='';show('challenge',false)
   say('title','File verified')
   say('hint','Select Save decrypted file. When the download finishes, select Clear and start over to remove temporary data.')
   for(const id of ['act','clock'])show(id,false)
   if(recoveryFolder){
    show('timedSave',false)
    say('hint','Saved '+file.name+' in '+recoveryFolder.name+'.')
   }else download(file,unlocked.name,'Save decrypted file')
   return
  }
  const {name,data}=await open(v,password)
  clearInterval(timer);$('answer').value='';show('challenge',false)
  say('title','Unlocked');say('hint',name===null?'Your message is visible in this tab.':'Select Save decrypted file only on a trusted device.')
  for(const id of ['act','clock','save'])show(id,false)
  if(name===null){say('result',data.toString());show('result',true)}
  else download(new Blob([data]),name,'Save decrypted file')
  data.fill(0)
 }
}
let working=false
$('act').onclick=()=>perform(run)
$('timedSave').onclick=()=>perform(retryTimed)
async function perform(action){
 if(working)return
 working=true
 say('error','')
 for(const e of document.querySelectorAll('button,textarea,input,select'))e.disabled=true
 const requesting=stage==='sealed'
 try{await action()}catch(e){
  let message=e.message
  if(action===retryTimed||requesting&&stage==='timed'){
   message='Timed copy not saved. '+message+' Retry to choose a folder without restarting the countdown.'
  }
  else if(!direct()&&e.name==='QuotaExceededError')message=quotaMessage
  else if(stage==='timed'&&e.message!=='Cancelled.'){
   message='Could not unlock. Check the password if used, the file and your connection.'+(direct()&&v.version===2?' Check folder access and disk space.':'')
  }
  say('error',message)
 }
 finally{
  working=false;show('busy',false)
  for(const e of document.querySelectorAll('button,textarea,input,select'))e.disabled=false
  if(stage==='timed'&&time(v.round)>Date.now())$('act').disabled=true
 }
}
