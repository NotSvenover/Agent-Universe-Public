import {CopilotClient} from '@microsoft/copilot-sdk'
const client=new CopilotClient({mode:'coding-agent'})
try{
 await client.start()
 const {quotaSnapshots:q}=await client.rpc.account.getQuota({})
 const models=(await client.listModels()).map(m=>m.id)
 console.log(JSON.stringify({chat:q.chat,completions:q.completions,models}))
}finally{await client.stop()}