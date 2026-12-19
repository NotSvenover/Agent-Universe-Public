// A round can run in a separate local profile while an older server is still open.
// Only the next primary startup can adopt its finished files. There is no polling.
const fs=require('node:fs'),path=require('node:path')
const learning=require('./learning.cjs'),session=require('./learning-session.cjs')
const manifest='learning-transfer.json'
const db='learning.json',usage='agent-usage.json',progress='learning-session.json'
const read=(dir,file)=>fs.readFileSync(path.join(dir,file))
function folder(dir,name){
 if(typeof name!=='string'||!/^learning-[a-z0-9-]{1,70}$/.test(name))throw Error('Ongeldige rondemap')
 const child=path.join(dir,name)
 if(!fs.lstatSync(child).isDirectory())throw Error('Ongeldige rondemap')
 return child
}
function write(dir,name,bytes){
 const dst=path.join(dir,name),tmp=dst+'.incoming-'+require('node:crypto').randomUUID()
 fs.writeFileSync(tmp,bytes,{mode:0o600,flag:'wx'})
 try{fs.renameSync(tmp,dst)}finally{fs.rmSync(tmp,{force:true})}
}
function prepare(dir,name,id){
 const child=folder(dir,name)
 if(session.create(child,Date.now).read()?.id!==id||!id)throw Error('Andere ronde')
 for(const file of [db,usage]){
  if(!read(dir,file).equals(read(child,file+'.initial')))throw Error('Lokale bestanden gewijzigd')
 }
 if(fs.existsSync(path.join(dir,progress)))throw Error('Er is al een lokaal herstelpunt')
 fs.writeFileSync(path.join(dir,manifest),JSON.stringify({name,id}),{mode:0o600,flag:'wx'})
}
function restore(dir){
 const marker=path.join(dir,manifest)
 if(!fs.existsSync(marker))return
 const {name,id}=JSON.parse(read(dir,manifest))
 const child=folder(dir,name)
 const round=session.create(child,Date.now).read()
 if(!round||round.id!==id||!round.withoutCodex||round.attempts?.codex)throw Error('Controleer de bronronde')
 if(round.reason==='active')return 'active'
 if(!['timeout','finished'].includes(round.reason))throw Error('Ronde niet afgerond')
 const original=read(child,db+'.initial'),result=read(child,db)
 const existing=read(dir,db)
 const old=JSON.parse(original),bank=learning.create(child),rows=bank.rows(),keys=new Set(rows.map(x=>x.key))
 const before=[...old.facts,...(old.design||[])]
 if(bank.state().invalid||keys.size!==rows.length||keys.size!==before.length+round.added||
    before.some(x=>!keys.has(x.key)))throw Error('Onvolledige kennisbank')
 // Never overwrite another learning session. A partially completed transfer is retryable.
 if(!existing.equals(original)&&!existing.equals(result)||
    fs.existsSync(path.join(dir,progress))&&!read(dir,progress).equals(read(child,progress)))throw Error('Andere lokale leerronde')
 const metrics=read(child,usage),current=read(dir,usage)
 const incoming=JSON.parse(metrics)
 if(!incoming?.rows||typeof incoming.rows!=='object'||Array.isArray(incoming.rows))throw Error('Ongeldige tellers')
 const transferUsage=current.equals(read(child,usage+'.initial'))
 write(dir,db+'.previous',original)
 write(dir,db,result)
 write(dir,progress,read(child,progress))
 if(transferUsage)write(dir,usage,metrics)
 fs.unlinkSync(marker)
 return transferUsage||current.equals(metrics)?'imported':'kept-local-usage'
}
module.exports={prepare,restore}
