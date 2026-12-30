import * as pw from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {generate,encode,time} from './core.mjs'
import {issue} from './test-delay.mjs'
import os from 'node:os'
const pair=await generate()
process.env.PRIVATE_KEY=encode(await crypto.subtle.exportKey('pkcs8',pair.privateKey))
const pub=encode(await crypto.subtle.exportKey('spki',pair.publicKey))
const fixture=JSON.parse(fs.readFileSync('fixture.json'))
const endpoint='https://trial-test.vercel.app/api/delay'
const engine=process.argv[2]
const root=fs.mkdtempSync(os.tmpdir()+'/time-safe-')
const path=root+'/'+engine+'-'
const browser=await pw[engine].launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{})
try{
 const ctx=await browser.newContext({timezoneId:'UTC'})
 const page=async()=>{
 const p=await ctx.newPage()
 p.setDefaultTimeout(60000)
 p.on('pageerror',e=>console.log('page error',e.message))
 p.on('dialog',d=>{console.log(d.message());d.accept()})
 return p
 }
 let p=await page()
 const save=async(selector,dest)=>{
 const event=p.waitForEvent('download')
 await p.click(selector)
 const d=await event
 if(selector==='#upgrade'){
  for(const id of ['upgrade','make'])assert.equal(await p.textContent('#'+id),'Save '+d.suggestedFilename())
 }
 await d.saveAs(path+dest)
 console.log(dest,fs.statSync(path+dest).size)
 }
 fs.writeFileSync(path+'v1.html',JSON.stringify({pub,endpoint}))
 await p.goto('file://'+fs.realpathSync('../setup.html'))
 // The distributed app must upgrade without changing its worker configuration.
 await p.setInputFiles('#old',fs.realpathSync('../time-safe.html'))
 await save('#upgrade','shared.html')
 assert.ok(fs.readFileSync(path+'shared.html').equals(fs.readFileSync('../time-safe.html')))
 await p.reload()
 await p.click('summary')
 await p.click('#gen')
 await p.waitForSelector('#secret')
 await p.fill('#domain','example.invalid')
 await p.click('#make')
 assert.ok(await p.textContent('#error'))
 await p.fill('#domain',new URL(endpoint).host)
 await save('#make','new.html')
 const generated=fs.readFileSync(path+'new.html','utf8')
 const secret=await p.inputValue('#secret')
 assert(secret.length>1000 && !generated.includes(secret))
 assert(generated.includes(endpoint) && !generated.includes('KEY_PLACEHOLDER_532'))
 await p.setInputFiles('#old',path+'new.html')
 await save('#upgrade','upgraded.html')
 assert.ok(fs.readFileSync(path+'upgraded.html','utf8')===generated)
 await p.reload()
 await p.setInputFiles('#old',path+'v1.html')
 await save('#upgrade','v3.html')
 assert(!fs.readFileSync(path+'v3.html','utf8').includes(process.env.PRIVATE_KEY))
 let requests=0,invalidReply=true
 await ctx.route(endpoint,async route=>{
  const headers={'Access-Control-Allow-Origin':'*'}
  if(invalidReply){
   invalidReply=false
   return route.fulfill({headers,json:{round:fixture.round,ticket:'invalid'}})
  }
  requests++
  const clock=Date.now
  Date.now=()=>time(fixture.round)-15001
  let json
  try{json=await issue(route.request().postData(),pair.privateKey)}finally{Date.now=clock}
  await route.fulfill({status:200,json,headers})
 })
 await ctx.route('**/public/1000000',r=>r.fulfill({json:fixture,headers:{'Access-Control-Allow-Origin':'*'}}))
 const app='file://'+path+'v3.html'
 await p.goto(app)
 await p.click('#act')
 await p.waitForFunction(()=>document.querySelector('#error').textContent==='Enter some text first.')
 await p.evaluate(()=>{const note=document.querySelector('#note');note.hidden=true;note.value='x'.repeat(10485761)})
 await p.click('#act')
 await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('For longer text, use Lock files.'))
 await p.evaluate(()=>{const note=document.querySelector('#note');note.value='';note.hidden=false})
 await p.click('#load')
 await p.click('#act')
 await p.waitForFunction(()=>document.querySelector('#error').textContent==='Choose a .safe file first.')
 const data=randomBytes(17*1024*1024+51)
 fs.writeFileSync(path+'test.bin',data)
 await p.evaluate(()=>document.fonts.ready)
 assert(await p.evaluate(()=>Array.from(document.fonts).some(f=>f.status==='loaded'&&f.family.includes('Space Grotesk'))))
 assert.equal(await p.locator('header svg').count(),0)
 for(const width of [320,375,1050]){
  await p.setViewportSize({width,height:850})
  assert.deepEqual(await p.locator('nav button').allTextContents(),['Lock text','Lock files','Open safe','About'])
  await p.click('#about')
  assert(await p.isVisible('#info'))
  assert(!await p.isVisible('#act'))
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  if(process.env.SNAPSHOT)await p.screenshot({path:'/tmp/about'+width+'.png'})
  let top
  for(const tab of ['text','file','load']){
   await p.click('#'+tab)
   if(tab==='load')assert.equal(await p.innerText('#act'),'Open safe')
   const y=(await p.locator('#act').boundingBox()).y
   if(top===undefined)top=y
   assert.equal(top,y)
   if(tab==='file'){
    const [a,u,pw,c]=await Promise.all(['amount','units','pw','confirm'].map(k=>p.locator('#'+k).boundingBox()))
    for(const field of [u,pw,c]){
     assert(Math.abs(field.height-a.height)<0.1)
     assert(Math.abs(field.width-a.width)<=1)
    }
    assert.equal(a.x,pw.x);assert.equal(u.x,c.x)
    assert(!await p.isVisible('#timing'))
    assert.equal(await p.innerText('#foot'),'Unlocking requires an internet connection.')
    await p.hover('#timingBtn')
    assert(await p.isVisible('#timing'))
    assert((await p.innerText('#timing')).includes('countdown'))
    await p.keyboard.press('Escape')
    assert(!await p.isVisible('#timing'))
    assert.equal(await p.locator('#policy,#date').count(),0)
    await p.click('#timingBtn')
    assert((await p.innerText('#timing')).includes('30 days'))
    assert.equal((await p.locator('#pw').boundingBox()).y,pw.y)
    assert.equal((await p.locator('#act').boundingBox()).y,y)
    await p.click('#adviceBtn')
    assert(!await p.isVisible('#timing'))
    assert(await p.isVisible('#advice'))
    const advice=await p.locator('#advice').boundingBox()
    assert(advice.x>=0&&advice.x+advice.width<=width)
    if(process.env.SNAPSHOT)await p.screenshot({path:'/tmp/tip'+width+'.png'})
    await p.click('#adviceBtn')
    assert(!await p.isVisible('#advice'))
    const [unlock,pass]=await Promise.all(['#when label','#passrow label'].map(k=>p.locator(k).boundingBox()))
    assert(Math.abs((a.y-unlock.y-unlock.height)-(pw.y-pass.y-pass.height))<0.1)
   }
  }
 }
 await p.click('#file')
 assert.equal(await p.locator('#browse svg').getAttribute('stroke'),'#57616a')
 if(process.env.SNAPSHOT)await p.screenshot({path:process.env.SNAPSHOT})
 await p.fill('#pw','example-test')
 await p.fill('#confirm','example-test')
 const useDownloads=async()=>{
  if(await p.isVisible('#destination'))await p.selectOption('#destination','download')
 }
 await p.setInputFiles('#pick',path+'test.bin')
 await useDownloads()
 await p.click('#about')
 await p.click('#file')
 assert((await p.textContent('#queue span')).endsWith('test.bin'))
 await p.fill('#amount','15')
 await p.selectOption('#units','1')
 if(engine==='firefox'){
  // Enough space for the input alone, but not its authentication tags.
  await p.evaluate(size=>{
   const storage=navigator.storage
   const estimate=storage.estimate.bind(storage)
   storage.estimate=async()=>({quota:size+100,usage:100})
   window.attempts=0
   storage.persist=async()=>{
    if(++window.attempts===1)return false
    if(window.attempts===3)storage.estimate=estimate
    return true
   }
  },data.length)
  for(const attempt of [1,2]){
   await p.click('#act')
   await p.waitForSelector('#act:enabled')
   assert.match(await p.innerText('#error'),/persistent storage/)
   assert.equal(await p.evaluate(()=>window.attempts),attempt)
   assert.equal(await p.innerText('#status'),'')
  }
 }
 await p.click('#act')
 const reset=async()=>{
  await p.click('#reset')
  for(const attr of ['href','download'])assert.equal(await p.getAttribute('#save',attr),null)
  assert.equal(await p.textContent('#save'),'')
  assert.equal(await p.locator('#downloads a').count(),0)
 }
 const check=async expected=>{
 await p.waitForFunction(s=>document.querySelector('#act').textContent===s||document.querySelector('#error').textContent,expected)
 assert.equal(await p.innerText('#error'),'')
 }
 await check('Request unlock')
 assert((await p.getAttribute('#save','download')).endsWith('test.bin.safe'))
 await save('#save','locked.safe')
 for(const [name,action] of [['locked.safe','Request unlock'],['timed.safe','Unlock with drand']]){
  await p.close()
  p=await page()
  await p.goto(app)
  await p.click('#load')
  await p.setInputFiles('#pick',path+name)
  await useDownloads()
  await p.click('#act')
  await check(action)
  assert.equal(await p.getAttribute('#save','download'),engine+'-'+name)
  if(name==='timed.safe')await p.fill('#answer','example-test')
  await p.click('#act')
  if(name==='locked.safe'){
   await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('Keep your locked copy.'))
   assert.equal(await p.innerText('#act'),'Request unlock')
   assert.equal(await p.getAttribute('#save','download'),engine+'-locked.safe')
   assert.equal(await p.innerText('#save'),'Save locked safe')
   await p.click('#act')
   await check('Unlock with drand')
   assert.equal(await p.getAttribute('#save','download'),engine+'-locked.timed.safe')
   await save('#save','timed.safe')
  }
 }
 await p.waitForFunction(()=>document.querySelector('#title').textContent==='File verified'||document.querySelector('#error').textContent)
 assert.equal(await p.innerText('#error'),'')
 await save('#save','out.bin')
 assert.deepEqual(fs.readFileSync(path+'out.bin'),data)
 await reset()
 assert.equal(requests,1)
 await p.fill('#note','delayed message')
 for(const [unit,max] of [[1,2592000],[60,43200],[3600,720],[86400,30]]){
  await p.selectOption('#units',String(unit))
  assert.equal(await p.getAttribute('#amount','max'),String(max))
  await p.fill('#amount',String(max+1))
  await p.click('#act')
  await p.waitForFunction(()=>document.querySelector('#error').textContent.includes('30 days'))
 }
 await p.fill('#amount','30')
 await p.click('#act')
 await check('Request unlock')
 await reset()
 await p.fill('#note','delayed message')
 await p.selectOption('#units','1')
 await p.fill('#amount','15')
 await p.fill('#pw','secret 12345')
 await p.fill('#confirm','secret 12345')
 await p.click('#act')
 await check('Request unlock')
 assert.equal(await p.getAttribute('#save','download'),'text.safe')
 await p.click('#act')
 await check('Unlock with drand')
 assert.equal(await p.getAttribute('#save','download'),'text.timed.safe')
 await save('#save','text.safe')
 await p.close()
 p=await page()
 await p.goto(app)
 await p.click('#load')
 await p.setInputFiles('#pick',path+'text.safe')
 await p.click('#act')
 await check('Unlock with drand')
 assert.equal(await p.getAttribute('#save','download'),engine+'-text.safe')
 await p.fill('#answer','test incorrect')
 await p.click('#act')
 await p.waitForFunction(()=>document.querySelector('#error').textContent)
 assert.equal(await p.innerText('#result'),'')
 await p.fill('#answer','secret 12345')
 await p.click('#act')
 await p.waitForSelector('#result')
 assert.equal(await p.innerText('#result'),'delayed message')
 assert.equal(requests,2)
 await reset()
 await p.click('#file')
 const checkAction=async selector=>{
  const action=p.locator(selector).first()
  await action.focus()
  assert(await action.evaluate(el=>{
   const s=getComputedStyle(el)
   return s.borderTopWidth==="0px" && s.backgroundColor==="rgba(0, 0, 0, 0)" && s.color==="rgb(87, 97, 106)" && (!el.matches(":focus-visible")||s.outlineStyle==="solid")
  }))
  const [gap,padding]=await p.locator(selector).first().evaluate(el=>{
   const range=document.createRange()
   range.selectNodeContents(el)
   const rect=el.getBoundingClientRect()
   return [el.parentElement.getBoundingClientRect().right-rect.right,rect.width-range.getBoundingClientRect().width]
  })
  assert(Math.abs(gap)<1)
  assert(Math.abs(padding-20)<2)
 }
 const input=(name,buffer)=>({name,buffer,mimeType:'application/octet-stream'})
 const parts=[input('a.pdf',Buffer.from('first')),input('a.pdf',Buffer.from('second')),input('empty',Buffer.alloc(0))]
 for(const width of [320,375,1050]){
  await p.setViewportSize({width,height:850})
  const top=async()=>(await p.locator('#details').boundingBox()).y
  const start=await top()
  for(const count of [1,2,4,5,6,8]){
   const n=await p.locator('#queue button').count()
   await p.setInputFiles('#pick',Array.from({length:count-n},(_,i)=>input('File '+(n+i)+' long name '.repeat(6)+'.pdf',Buffer.from('x'))))
   const list=await p.locator('#queue').boundingBox()
   const browse=await p.locator('#browse').boundingBox()
   assert(browse.y>=list.y+list.height)
   await checkAction('#queue button')
   assert(Math.abs(list.height-42*Math.min(5,Math.max(2,count)))<.01)
   if(count<=2)assert(Math.abs(await top()-start)<.01)
   assert.equal(await p.locator('#queue').evaluate(e=>e.classList.contains('fade')),count>5)
   if(count===8){
    if(process.env.SNAPSHOT)await p.screenshot({path:'/tmp/list'+width+'.png'})
    await p.locator('#queue').evaluate(e=>e.scrollTop=e.scrollHeight)
    await p.waitForSelector('#queue:not(.fade)')
   }
  }
  await p.reload()
  await p.click('#file')
 }
 await p.setInputFiles('#pick',[parts[0],input('remove',Buffer.from('skip'))])
 await p.locator('#queue button').last().click()
 await p.setInputFiles('#pick',parts.slice(1))
 await p.click('#about')
 await p.click('#file')
 assert.equal(await p.locator('#queue button').count(),3)
 await useDownloads()
 await p.fill('#pw','batch')
 await p.fill('#confirm','batch')
 await p.fill('#amount','15')
 await p.selectOption('#units','1')
 await p.click('#act')
 await check('Save all')
 await checkAction('#downloads a')
 const names=['a.pdf.safe','a.pdf (2).safe','empty.safe']
 assert.deepEqual(await p.locator('#downloads a').evaluateAll(links=>links.map(a=>a.download)),names)
 const received=[]
 p.on('download',d=>received.push(d))
 await p.click('#act')
 await p.waitForSelector('#reset:enabled')
 console.log('Save all',received.map(d=>d.suggestedFilename()))
 for(let i=0;i<3;i++){
  const d=received.find(d=>d.suggestedFilename()===names[i])
  if(d)await d.saveAs(path+names[i])
  else await save('#downloads .row:nth-child('+(i+1)+') a',names[i])
 }
 const {readSafe,unlockFile}=await import('./stream.mjs')
 const boxes=new Set()
 globalThis.fetch=async()=>Response.json(fixture)
 for(const [i,n] of names.entries()){
  const v=await readSafe(new Blob([fs.readFileSync(path+n)]))
  boxes.add(v.box)
  const clock=Date.now;Date.now=()=>time(fixture.round)-15001
  const ticket=await issue(v.box,pair.privateKey).finally(()=>Date.now=clock)
  assert.equal(ticket.round,fixture.round)
  const bytes=[]
  const original=await unlockFile({...v,...ticket},{write:b=>bytes.push(b)},()=>{},'batch')
  assert.equal(original,parts[i].name)
  assert.deepEqual(Buffer.concat(bytes),parts[i].buffer)
 }
 assert.equal(boxes.size,3)
 await reset()
 assert.equal(requests,2)
 if(engine==='chromium'){
  // Supply picker results backed by real browser file handles on a secure test origin.
  const origin='https://local.test/'
  await ctx.route(origin,r=>r.fulfill({contentType:'text/html',body:fs.readFileSync(path+'v3.html')}))
  await p.goto(origin)
  await p.evaluate(async()=>{
   const dir=await navigator.storage.getDirectory()
   window.dir=dir
   window.destination=null
   window.alternate=await dir.getDirectoryHandle('alternate',{create:true})
   window.privateDir=await dir.getDirectoryHandle('private',{create:true})
   window.prompts=0
   window.showDirectoryPicker=async({mode})=>{
    if(mode!=='readwrite'||!navigator.userActivation.isActive)throw Error('Missing write access or activation')
    window.prompts++
    if(!window.destination)throw new DOMException('Cancelled','AbortError')
    return window.destination
   }
   for(const name of ['example.bin','example.bin.safe','empty']){
    const handle=await dir.getFileHandle(name,{create:true})
    const out=await handle.createWritable()
    if(name==='example.bin')await out.write(new Blob([new Uint8Array(4194304),'end']))
    if(name.endsWith('.safe'))await out.write('keep')
    await out.close()
   }
   window.inputs=['example.bin']
   window.read=async (name,source=dir)=>(await source.getFileHandle(name)).getFile()
  })
  const selectInputs=async tab=>{
   await p.click('#'+tab)
   await p.evaluate(async()=>{
    const dt=new DataTransfer()
    for(const name of window.inputs)dt.items.add(await window.read(name,window.source))
    const pick=document.querySelector('#pick')
    pick.files=dt.files
    pick.dispatchEvent(new Event('change'))
   })
   assert.equal(await p.inputValue('#destination'),'folder')
  }
  await selectInputs('file')
  await p.click('#act')
  await p.waitForFunction(()=>document.querySelector('#error').textContent==='Cancelled.')
  assert.equal(await p.locator('#queue button').count(),1)
  await p.evaluate(()=>{window.destination=dir})
  await p.fill('#amount','15')
  await p.selectOption('#units','1')
  await p.click('#act')
  await check('Request unlock')
  assert.equal(await p.isVisible('#save'),false)
  assert.equal(await p.evaluate(async()=>(await read('example.bin.safe')).text()),'keep')
  assert.equal(await p.evaluate(async()=>(await read('example.bin (2).safe')).size),4194307+8192+32)
  await p.evaluate(()=>{
   const proto=FileSystemWritableFileStream.prototype,write=proto.write
   proto.write=function(){proto.write=write;throw Error('simulated failure')}
  })
  await p.click('#act')
  await p.waitForSelector('#timedSave:enabled')
  assert.match(await p.innerText('#error'),/simulated failure/)
  await p.evaluate(()=>{window.destination=null})
  await p.click('#timedSave')
  await p.waitForSelector('#reset:enabled')
  assert(await p.isVisible('#timedSave'))
  assert.match(await p.innerText('#error'),/Cancelled/)
  await p.evaluate(()=>{window.destination=alternate})
  await p.click('#timedSave')
  await p.waitForSelector('#timedSave',{state:'hidden'})
  assert.equal(requests,3)
  assert.equal(await p.evaluate(async()=>(await read('example.bin (2).timed.safe',alternate)).size),4194307+8192+32)
  // Recover without resetting first. Cancelling must leave both encrypted folders untouched.
  await p.evaluate(()=>{window.destination=null})
  await p.click('#act')
  await p.waitForSelector('#reset:enabled')
  assert.equal(await p.innerText('#error'),'Cancelled.')
  await p.evaluate(()=>{window.destination=privateDir})
  await p.click('#act')
  await p.waitForSelector('#reset:enabled')
  assert.equal(await p.innerText('#error'),'')
  assert(await p.evaluate(async()=>{
   for(const folder of [dir,alternate]){
    for await(const name of folder.keys())if(name.startsWith('Recovered - '))return false
   }
   return (await read('Recovered - example.bin',privateDir)).size===4194307
  }))
  await reset()
  await p.evaluate(()=>{
   window.source=alternate
   window.inputs=['example.bin (2).timed.safe']
   window.destination=dir
  })
  await selectInputs('load')
  await p.click('#act')
  await check('Unlock with drand')
  await p.click('#act')
  await p.waitForFunction(()=>document.querySelector('#title').textContent==='File verified'||document.querySelector('#error').textContent)
  assert.equal(await p.innerText('#error'),'')
  assert(await p.evaluate(async()=>{
   const recovered=await read('Recovered - example.bin')
   return recovered.size===4194307&&await recovered.slice(-3).text()==='end'
  }))
  await reset()
  await p.evaluate(()=>{window.source=dir;window.inputs=['example.bin','empty']})
  await selectInputs('file')
  await p.click('#act')
  await p.waitForSelector('#downloads .row')
  assert.equal(await p.locator('#downloads .row').count(),2)
  assert.equal(await p.evaluate(async()=>(await read('empty.safe')).size),8192)
  assert.equal(await p.isVisible('#act'),false)
  assert.equal(await p.evaluate(()=>window.prompts),8)
  await reset()
  // A failed request must not commit the choice of timed-copy destination.
  await p.evaluate(()=>{window.inputs=['example.bin (2).safe']})
  await selectInputs('load')
  await p.click('#act')
  await check('Request unlock')
  invalidReply=true
  await p.click('#act')
  await p.waitForSelector('#reset:enabled')
  assert.match(await p.innerText('#error'),/Invalid service reply/)
  await p.evaluate(()=>{window.destination=null})
  await p.click('#act')
  await p.waitForSelector('#reset:enabled')
  assert.equal(await p.innerText('#error'),'Cancelled.')
  assert.equal(requests,3)
  await p.evaluate(()=>{window.destination=privateDir})
  await p.click('#act')
  await p.waitForSelector('#reset:enabled')
  assert.equal(await p.innerText('#error'),'')
  assert.equal(requests,4)
  assert.equal(await p.evaluate(async()=>(await read('example.bin (2).timed.safe',privateDir)).size),4194307+8192+32)
  console.log('PASS direct locking, collision, timed retry, recovery, batch and destination reselection')
 }
 console.log('PASS',engine)
} finally {await browser.close();fs.rmSync(root,{recursive:true,force:true})}
