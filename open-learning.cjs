// User-initiated entry point for a round that may still belong to an older window.
const fs=require('node:fs'),path=require('node:path')
const read=(dir,file)=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))
async function address(dir,request=fetch){
 let profile=dir,id
 if(fs.existsSync(path.join(dir,'learning-transfer.json'))){
  const marker=read(dir,'learning-transfer.json')
  if(typeof marker.name!=='string'||!/^learning-[a-z0-9-]{1,70}$/.test(marker.name))throw Error()
  const other=path.join(dir,marker.name)
  if(!fs.lstatSync(other).isDirectory())throw Error()
  const round=require('./learning-session.cjs').create(other,Date.now).read()
  if(!round||round.id!==marker.id)throw Error()
  if(round.reason==='active'){profile=other;id=round.id}
 }
 const {url,pid}=read(profile,'universe-instance.json')
 if(!Number.isSafeInteger(pid)||pid<=0||typeof url!=='string'||!/^http:\/\/127\.0\.0\.1:[1-9]\d{3,4}\/[0-9a-f-]{36}$/.test(url))throw Error()
 process.kill(pid,0) // Read-only existence test.
 const response=await request(url+'/action',{method:'POST',redirect:'error',signal:AbortSignal.timeout(3500),
  headers:{Origin:new URL(url).origin,'Content-Type':'application/json'},body:JSON.stringify({op:'learning',key:'status'})})
 if(!response.ok)throw Error()
 const info=await response.json()
 if(!info?.phase||id&&info.id!==id)throw Error()
 return url+(id?'#live-verbeteren':'#verbeteren')
}
if(require.main===module){
 address(path.join(process.env.LOCALAPPDATA,'AgentUniverse')).then(url=>{
  require('node:child_process').spawn('explorer.exe',[url],{detached:true,stdio:'ignore'}).unref()
 }).catch(()=>{console.error('Geen bereikbaar leervenster. Open Start Universe.cmd en klik op Verbeteren.');process.exitCode=1})
}
module.exports={address}
