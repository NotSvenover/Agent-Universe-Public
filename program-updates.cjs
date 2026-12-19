const fs=require('node:fs'),path=require('node:path')
const {fork}=require('node:child_process')
function onDisk(root){
 return fs.readFileSync(path.join(root,'VERSIES.md'),'utf8').match(/^## (v[\d.]+)/m)?.[1]||''
}
async function check({root,appVersion,generation,blocked}){
 const version=onDisk(root)
 const pending=!!version&&version!==appVersion
 return {appVersion,generation,pending,version,target:pending?'local-'+version:'',blocked:blocked()}
}
async function install(context,id){
 const state=await check(context)
 if(!state.pending||state.target!==id||state.blocked)throw Error(state.blocked||'Controleer de versie opnieuw.')
}
// Only the application that received an explicit update request can relinquish its port.
// If the replacement fails to boot, the same server resumes listening on the same origin.
function handover(server,url,restore){
 const port=Number(url.port)
 server.close(()=>{
  let child,done=false
  const recover=()=>{
   if(done)return
   done=true
   server.listen(port,'127.0.0.1',restore)
  }
  try{
   child=fork(path.join(__dirname,'universe.cjs'),['--handover'],{cwd:__dirname,windowsHide:true,detached:true,stdio:['ignore','ignore','ignore','ipc']})
   child.once('error',recover)
   child.once('exit',recover)
   child.once('message',m=>{
    if(done||m?.ready!==true)return
    done=true
    child.disconnect();child.unref()
    process.exit(0)
   })
  }catch{recover()}
 })
 server.closeIdleConnections()
}
module.exports={check,install,handover}
