const fs=require('fs'),p=require('path'),cp=require('child_process')
function find(refresh=false){
 let exe=!refresh&&process.env.CODEX_APP_RUNTIME_CLI_PATH
 if(!exe||!fs.existsSync(exe)){
 const loc=cp.spawnSync(p.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-NonInteractive','-Command','(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'],{windowsHide:true,encoding:'utf8',timeout:8000}).stdout?.trim()
 if(!loc)return null
 exe=p.join(loc,'app/resources/codex.exe')
 }
 if(!fs.existsSync(exe))return null
 return exe
}
let exe=find()
function locate(refresh=false){
 if(refresh||!exe||!fs.existsSync(exe))exe=find(refresh)
 return exe
}
const extra=exe?['gpt-6.2-sol','gpt-6.2-astra','gpt-6.3-astra']:[]
module.exports={get exe(){return locate()},locate,extra}
