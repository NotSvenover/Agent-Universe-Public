const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const path=require('node:path')
test('Hersenen verdelen echte herinneringen over beide kanten',()=>{
 const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
 const s=read('constellation.html')
 const raw=atob(read('index.html').match(/id="cortex"[^>]*>([^<]+)/)[1])
 const geometry=s.slice(s.indexOf(' let seed='),s.indexOf(' const reduced='))+
  s.slice(s.indexOf(' const count=raw'),s.indexOf(' function forms'))+
  s.slice(s.indexOf(' const slots='),s.indexOf(' function populate'))
 const {points,core}=vm.runInNewContext('const tau=Math.PI*2,{sin,cos,min,max,sqrt,abs,pow}=Math;'+geometry+';({points:brainSlots(),core})',{raw})
 for(const size of [50,242,500]){
  const slots=points.slice(0,size)
  assert.equal(new Set(slots).size,size)
  const left=slots.filter(i=>core[i*3+2]<0).length
  assert.ok(Math.abs(left-size/2)<=2)
 }
})
