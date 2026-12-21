// Same fixture and measurement for both renderers, always in a fresh smoke profile.
module.exports = async function benchmark(win) {
  const timings = await win.webContents.executeJavaScript(`(async()=>{
 await load();
 document.querySelector('#uvStart').close();
 const root=jobs[0]; choose(root.id);
 const sample=Array.from({length:400},(_,i)=>({...root,empty:false,task:'Voorbeeld '+i,id:'mock'+i,rootId:root.id,team:[{name:'Assistent',state:'Klaar',model:'test',result:'Dit is **een kort antwoord** voor deze prestatietest.'}]}));
 jobs=[...sample,...jobs];id=sample[0].id;
 const ms=[];
 for(let i=0;i<6;i++){
 messagesKey='';
 const start=performance.now();
 chatRender();const height=document.querySelector('#dialog').scrollHeight;
 if(!height)throw Error('Geen overzicht');
 if(i)ms.push(performance.now()-start)
 }
 return {median:ms.sort((a,b)=>a-b)[2],pairs:document.querySelectorAll('#dialog .mine').length};
 })()`);
  process.stdout.write(JSON.stringify(timings) + '\\n');
};
