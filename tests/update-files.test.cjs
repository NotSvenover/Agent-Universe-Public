const APP_ROOT=require('../src/core/root.cjs')
const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
function validator(un=true,link=''){
 const command=fs.readFileSync(path.join(APP_ROOT,'Bijwerken.cmd'),'utf8')
 const logic=command.split('function safe(f){')[1].split('async function update(){')[0]
 const fake={lstatSync:p=>({isSymbolicLink:()=>path.relative(APP_ROOT,p)===link})}
 return vm.runInNewContext('(function safe(f){'+logic+')',{path,root:APP_ROOT,fs:fake,cv:!un,un})
}
test('ZIP updates accept the Universe templates and only the nested Codex manifests',()=>{
 const safe=validator()
 for(const f of ['Start Universe.cmd','.gitignore','memory.html','providers/limits.mjs','providers/package.json',
  'providers/codex/package.json','providers/codex/package-lock.json','.github/PULL_REQUEST_TEMPLATE.md',
  '.github/ISSUE_TEMPLATE/toegankelijkheid.md'])assert.equal(safe(f),true,f)
 for(const f of ['.github/workflows/test.yml','.github/ISSUE_TEMPLATE/e.js','providers/codex/run.js',
  'providers/codex/node_modules/password.js','providers/.git/config','providers/../pw.cmd',
  'providers\\codex\\package.json','../f.cmd','/bad.cmd','NUL.cmd','Projecten/readme.md'])assert.equal(safe(f),false,f)
 assert.equal(validator(false)('providers/codex/package-lock.json'),false)
 assert.equal(validator(false)('public/viral-snapshot.json'),true)
})
test('ZIP updates refuse links at every path component',()=>{
 const target='providers/codex/package.json'
 for(const link of ['providers',path.join('providers','codex'),path.normalize(target)])
  assert.throws(()=>validator(true,link)(target),/Bestandskoppeling/)
})
