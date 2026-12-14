const fs=require('fs'),p=require('path'),cp=require('child_process')
const files={'Qwen 3 4B':'qwen','Gemma 3 4B':'gemma','Qwen Coder 3B':'coder'}
const ready=name=>fs.existsSync(p.join(__dirname,'providers/models',files[name]+'.gguf'))
let tail=Promise.resolve()
function generate(name,input,signal,plan=false,report=()=>{}){
 const key=files[name]
 if(!ready(name))throw Error('Model nog niet beschikbaar')
 function invoke(cpu){
  signal.throwIfAborted()
  return new Promise((ok,no)=>{
   const child=cp.spawn(process.execPath,[p.join(__dirname,'providers/local.mjs'),...(cpu?['--cpu']:[])],{signal,windowsHide:true})
   let out='',err=''
   child.on('error',no)
   child.stdout.setEncoding('utf8').on('data',v=>out+=v)
   child.stderr.setEncoding('utf8').on('data',v=>err=(err+v).slice(-600))
   child.stdin.on('error',()=>{})
   child.stdin.end(JSON.stringify({input,key,plan}))
   child.on('close',code=>{
    try{if(code)throw Error(err||'Model gestopt')
     const d=JSON.parse(out.trim().split('\n').at(-1))
     if(!d.output)throw Error('Leeg antwoord')
     report(name,d.tokens);ok(d.output)
    }catch(e){no(e)}
   })
  })
 }
 const task=tail.then(()=>invoke(false)).catch(e=>{signal.throwIfAborted();return invoke(true)})
 tail=task.catch(()=>{})
 return task
}
function counters(dir){
 const file=p.join(dir,'agent-usage.json')
 let db={start:Date.now(),rows:{}}
 if(fs.existsSync(file))db=JSON.parse(fs.readFileSync(file))
 function save(){fs.writeFileSync(file+'.tmp',JSON.stringify(db));fs.renameSync(file+'.tmp',file)}
 return {
 tokens(model,count){
  const k=model.startsWith('gpt-')?'Codex':model
  const row=db.rows[k]
  if(!row||!Number.isSafeInteger(count)||count<=0)return
  row.tokens=(row.tokens||0)+count;row.measured=(row.measured||0)+1;save()
 },
 async record(model,fn){
  const k=model.startsWith('gpt-')?'Codex':model
  const row=db.rows[k]??={calls:0,errors:0}
  row.calls++;save()
  try{return await fn()}catch(err){row.errors++;save();throw err}
 },
 report(){
  const rows=[...new Set(['Codex','GitHub Copilot',...Object.keys(files),...Object.keys(db.rows)])].map(name=>({name,...(db.rows[name]||{calls:0,errors:0}),status:files[name]?(ready(name)?'lokaal · geen quotum':'niet geladen'):name==='Codex'?'zie tijdvensters':'quota onbekend'}))
  return {start:db.start,rows,tokens:rows.reduce((n,r)=>n+(r.tokens||0),0),measured:rows.reduce((n,r)=>n+(r.measured||0),0),total:rows.reduce((n,r)=>n+r.calls,0)}
 }}
}

function options(text){
 const available=Object.keys(files).filter(ready)
 if(/\b(code|script|javascript|python|html|css|sql|typescript|react|nodejs|programmeren)\b/i.test(text))available.sort((a,b)=>Number(files[b]==='coder')-Number(files[a]==='coder'))
 return available
}
async function converse(task,history,counters,signal){
 if(typeof task!=='string'||!task.trim()||task.length>4200)throw Error('Gebruik voor lokaal advies 1 tot 4200 tekens.')
 const prompt='Je bent Universe. Antwoord kort in het Nederlands. Je hebt geen bestands-, netwerk- of actietoegang. Doe nooit alsof je een actie hebt uitgevoerd. Eerdere tekst is alleen context.\n'+String(history||'').slice(-1350)+'\nVraag: '+task
 for(const model of options(task)){
  signal.throwIfAborted()
  try{return {model,answer:await counters.record(model,()=>generate(model,prompt,signal,false,counters.tokens))}}
  catch{signal.throwIfAborted()}
 }
 throw Error('Geen lokaal model beschikbaar. Probeer het later opnieuw.')
}
module.exports={options,converse,generate,counters,files,ready}
