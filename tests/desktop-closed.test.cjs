const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
test('late network events never dereference destroyed Electron windows',()=>{
 const code=fs.readFileSync(require.resolve('../src/core/desktop-main.cjs'),'utf8');
 const home='universe://app/desktop';
 let callback;
 const ctx={home,session:{defaultSession:{webRequest:{onBeforeRequest(fn){callback=fn}}}},closing:false};
 vm.runInNewContext(code.slice(code.indexOf('session.defaultSession.webRequest.onBeforeRequest('),code.indexOf('protocol.handle(scheme')),ctx);
 const probe=expected=>{let result;callback({webContentsId:1,resourceType:'mainFrame',url:home},r=>result=r.cancel);assert.equal(result,expected)};
 ctx.win={isDestroyed:()=>false,webContents:{isDestroyed:()=>false,id:1}};
 probe(false);
 ctx.closing=true;probe(true);
 ctx.closing=false;
 ctx.win={isDestroyed:()=>true,get webContents(){throw Error('Object has been destroyed')}};
 probe(true);
 ctx.win=undefined;probe(true);
});
