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
 const {points,core,territories}=vm.runInNewContext('const tau=Math.PI*2,{sin,cos,min,max,sqrt,abs,pow}=Math;'+geometry+';({points:brainSlots(),core,territories})',{raw})
 const rows=Array.from({length:242},(_,i)=>({key:String(i),agent:i%3?'B':'A'}))
 const map=territories(rows),reverse=territories(rows.slice().reverse())
 assert.equal(new Set(map.values()).size,242)
 for(const row of rows)assert.equal(map.get(row.key),reverse.get(row.key))
 const xs=name=>rows.filter(r=>r.agent===name).map(r=>core[map.get(r.key)*3])
 assert.ok(Math.max(...xs('A'))<=Math.min(...xs('B')))
 for(const size of [50,242,500]){
  const slots=points.slice(0,size)
  assert.equal(new Set(slots).size,size)
  for(const axis of [0,1,2]){
   const values=slots.map(i=>core[i*3+axis])
   assert.ok(Math.max(...values)-Math.min(...values)>1.45)
  }
  const left=slots.filter(i=>core[i*3+2]<0).length
  assert.ok(Math.abs(left-size/2)<=2)
 }
})
