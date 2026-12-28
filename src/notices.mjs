import fs from 'node:fs'
export function notices(inputs){
 const dirs=new Set(Object.keys(inputs).map(f=>f.match(/^node_modules\/(?:@[^/]+\/)?[^/]+/)?.[0]).filter(Boolean))
 return [...dirs].map(d=>{
 const f=fs.readdirSync(d).find(n=>/^licen[sc]e(-MIT)?(\.md|\.txt)?$/i.test(n))
 if(!f)throw Error('License missing '+d)
 return d+'\n'+fs.readFileSync(d+'/'+f,'utf8')
 }).join('\n\n').replaceAll('*/','* /').replace(/<\/script/gi,'<\\/script')
}
