import {getLlama,LlamaChatSession} from 'node-llama-cpp'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
let raw=''
for await (const chunk of process.stdin)raw+=chunk
const {input,key,plan}=JSON.parse(raw)
let cpu=process.argv.includes('--cpu'),gpuLayers='auto'
if(!cpu)try{
 const [free,busy]=execFileSync('nvidia-smi.exe',['--query-gpu=memory.free,utilization.gpu','--format=csv,noheader,nounits'],{encoding:'utf8',timeout:3000,windowsHide:true}).split(',').map(Number)
 cpu=free<3900||busy>75
 if(!cpu&&free<6200&&['mistral','deepseek','coder7'].includes(key))gpuLayers=free<4700?15:19
}catch{cpu=true}
const llama=await getLlama({gpu:cpu?false:'vulkan',build:'never',logLevel:'error'})
const model=await llama.loadModel({gpuLayers:cpu?0:gpuLayers,modelPath:fileURLToPath(new URL('./models/'+key+'.gguf',import.meta.url))})
const context=await model.createContext({contextSize:8192,threads:5})
const seq=context.getSequence()
const session=new LlamaChatSession({contextSequence:seq})
const patch=plan==='patch'
const grammar=patch?await llama.createGrammarForJsonSchema({type:'object',properties:{find:{type:'string'},replace:{type:'string'}}}):plan?await llama.createGrammarForJsonSchema({type:'object',properties:{research:{type:'boolean'},design:{type:'boolean'},complex:{type:'boolean'},critical:{type:'boolean'},reason:{type:'string'},plan:{type:'string'}}}):undefined
const request=!patch&&input.length>6000?input.slice(0,2500)+'\n[...]\n'+input.slice(-3400):input
const hint=patch?'':plan?' Houd plan en reden elk onder 20 woorden.':' Geef een beknopt antwoord.'
const result=await session.prompt(request+hint+(key==='qwen'?' /no_think':''),{grammar,maxTokens:patch?1800:plan?220:key==='deepseek'?1100:350,temperature:0.1})
console.log(JSON.stringify({output:result.replace(/<think>[\s\S]*?<\/think>/g,'').trim(),gpu:llama.gpu,tokens:seq.tokenMeter.usedInputTokens+seq.tokenMeter.usedOutputTokens}))
await context.dispose()
await model.dispose()
await llama.dispose()
