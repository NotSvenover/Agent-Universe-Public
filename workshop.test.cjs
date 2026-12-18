const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),p=require('path')
test('Universe stelt zonder project of Codex een lokale wijziging voor en bewaakt toepassing',async t=>{
 const dir=fs.mkdtempSync(p.join(require('os').tmpdir(),'universe-test-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 fs.copyFileSync(p.join(__dirname,'workshop.cjs'),p.join(dir,'workshop.cjs'))
 const file=p.join(dir,'index.html'),original='<style>.a{color:red}\n.b{color:red}</style><script>void 0</script>'
 fs.writeFileSync(file,original)
 const w=require(p.join(dir,'workshop.cjs'))({allJobs:()=>[],dir,running:new Set(),localAI:{
  ready:m=>m==='Qwen Coder 7B',generate:async()=>JSON.stringify({find:'color:red',replace:'color:blue'})
 },counters:{record:(m,f)=>f(),applied:()=>{}}})
 const id='@universe',arg={id,op:'propose',key:'index.html',task:'Change b',model:'Qwen Coder 7B',items:2}
 await assert.rejects(w({...arg,key:'../index.html'}))
 const {key}=await w(arg)
 assert.equal(fs.readFileSync(file,'utf8'),original)
 fs.appendFileSync(file,' ')
 await assert.rejects(w({id,op:'apply',key}))
 fs.writeFileSync(file,original)
 await w({id,op:'apply',key})
 assert.equal(fs.readFileSync(file,'utf8'),original.replace('.b{color:red}', '.b{color:blue}'))
 assert.equal(fs.readFileSync(p.join(dir,'local-backups',id,key,'index.html'),'utf8'),original)
})
