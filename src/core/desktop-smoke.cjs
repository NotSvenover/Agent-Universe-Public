module.exports = (win, app, stop) => {
  const log = (msg) => process.stdout.write(JSON.stringify(msg) + '\n');
  function finish(code) {
    stop();
    if (!win.isDestroyed()) win.destroy();
    app.exit(code);
  }
  setTimeout(() => {
    log('timeout');
    finish(2);
  }, 30000);
  win.webContents.on('did-fail-load', (_, code, msg) => log([code, msg]));
  win.webContents.on('console-message', (details) => {
    if (details.level === 'error') log(details.message?.slice(0, 200));
  });
  win.webContents.once('did-finish-load', async () => {
    try {
      const result = await win.webContents.executeJavaScript(`(async()=>{
 const api=async(path,data)=>{
 const res=await fetch(location.pathname+'/'+path,data?{method:'POST',body:JSON.stringify(data)}:{});
 if(!res.ok)throw Error(path+' '+res.status+' '+(await res.text()).slice(0,140));return res.json()};
 if(${process.argv.includes('--check-profile')}){
 const state=await api('state'),atlas=await api('atlas');
 if(atlas.scores?.length){
   document.querySelector('[data-am="levels"]').click();
   for(let wait=0;wait<50&&!document.querySelector('[data-xp]');wait++)
     await new Promise(resolve=>setTimeout(resolve,100));
   const cards=[...document.querySelectorAll('[data-xp]')];
   if(!atlas.scores.every(s=>cards.some(b=>decodeURIComponent(b.dataset.xp)===s.id &&
      b.textContent.includes('Level '+s.level)))) throw Error('Levels missing');
   cards[0].click();
   if(!document.querySelector('#amCard [role="progressbar"]') ||
       !document.querySelector('#amCard').textContent.includes('Herstelde fouten'))throw Error('XP detail');
   await new Promise(resolve=>setTimeout(resolve,500));
 }
 return {scheme:location.protocol,chat:true,composer:!!document.querySelector('#composer'),node:typeof require,
 jobs:state.jobs.map(j=>j.id),rows:atlas.rows.map(r=>[r.key,r.text]),crew:state.crew};
 }
 const button=document.querySelector('#programButton');
 const wasCompact=document.body.classList.contains('uvCompact');
 for(const compact of [false,true]){
   document.body.classList.toggle('uvCompact',compact);
   if ((getComputedStyle(button.querySelector('span')).display==='none')!==compact ||
       button.scrollWidth>button.clientWidth+1) throw Error('Updates menu '+compact);
 }
 document.body.classList.toggle('uvCompact',wasCompact);
 const splash=document.querySelector('#uvLaunchTemplate').content.cloneNode(true);
 document.body.append(splash);
 const view=document.querySelector('#uvLaunch');
 if (!view.querySelector('[data-status]').innerText || view.scrollWidth>innerWidth) throw Error('Launch layout');
 view.remove();
 for(const eco of ['on','off','auto']){
 const prefs=await api('action',{op:'strategy',id:'default',items:{eco}});
 if(prefs.mode!=='auto'||prefs.eco!==eco)throw Error('Eco preference '+eco);
 }
 const id=await api('action',{op:'newChat'});
 const state=await api('state');
 const atlas=await api('atlas');
 return {eco:true,scheme:location.protocol, chat:state.jobs.some(j=>j.id===id),composer:!!document.querySelector('#composer'),rows:atlas.rows.length,models:(await api('models')).length,node:typeof require};
 })()`);
      if (process.argv.includes('--chat-benchmark') && !process.argv.includes('--check-profile'))
        await require('../../tests/chat-benchmark.cjs')(win);
      if (process.argv.includes('--chat-check') && !process.argv.includes('--check-profile'))
        await require('../../tests/chat2-desktop.cjs')(win);
      if (Array.isArray(result.rows)) {
        const digest = require('./desktop-transfer.cjs').digest;
        log(digest(result));
      } else log(result);
      finish(
        result.scheme === 'universe:' &&
          result.chat &&
          result.composer &&
          result.node === 'undefined'
          ? 0
          : 1,
      );
    } catch (e) {
      log(e.message);
      finish(1);
    }
  });
};
