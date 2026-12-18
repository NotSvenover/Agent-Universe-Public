const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const google=require('./google-models.cjs'),fleet=require('./fleet.cjs')
function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'google-meter-'))
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
 return require('./telemetry.cjs')(dir,{},()=>false,()=>true)
}
test('Alleen geschikte, door de sleutel getoonde modellen met een positief profiel',()=>{
 const entries=google.profiles.map(p=>({name:'models/'+p.id,supportedGenerationMethods:['generateContent']}))
 entries.push({name:'models/gemini-4-neon',supportedGenerationMethods:['generateContent']})
 assert.deepEqual(google.available(entries),google.names)
 assert.equal(google.names.length,9)
 entries[0].supportedGenerationMethods=['embedContent']
 assert.ok(!google.available(entries).includes('Gemini'))
 assert.equal(google.vision('Gemini 4 Hydrogen'),true)
 assert.equal(google.vision('Gemma 4 31B · Google'),false)
})
test('Een echte modelnaam per aanvraag en geen verborgen redeneertekst in het eindantwoord',async t=>{
 const counters=fixture(t)
 for(const x of google.profiles){
  const answer=await google.generate({model:x.model,key:'test',input:'Kleur?',images:[],counters,request:async(url,params)=>{
   assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/'+x.id+':generateContent')
   assert.equal(params.redirect,'error')
   assert.equal(JSON.parse(params.body).contents[0].parts[0].text,'Kleur?')
   return {ok:true,json:async()=>({candidates:[{content:{parts:[{thought:true,text:'Intern'},{text:'Groen'}]}}],usageMetadata:{promptTokenCount:2,totalTokenCount:7}})}
  }})
  assert.equal(answer,'Groen')
 }
 assert.equal(counters.report().tokens,63)
 assert.ok(counters.geminiUsage().every(x=>x.rpm===1&&x.rpd===1&&x.tpm===2))
})
test('Een model met minuutlimiet of 429 stopt, andere Google-modellen blijven beschikbaar',async t=>{
 const counters=fixture(t),m='Gemini 3.8 Flash'
 for(let i=0;i<5;i++)counters.beginGemini(m)(321)
 assert.throws(()=>counters.beginGemini(m),/429/)
 const q='Gemma 4 26B · Google'
 await assert.rejects(google.generate({model:q,input:'Test',key:'test',images:[],counters,request:async()=>({ok:false,status:429})}),/429/)
 const r=fleet.describe({catalog:[],offline:[],quota:{windows:[],hold:true},extras:[],gemini:{models:google.names,status:'Gekoppeld'},googleUsage:counters.geminiUsage()})
 assert.equal(r.models.length,7)
 assert.ok(!r.models.includes(q)&&!r.models.includes(m)&&r.models.includes('Gemini'))
 assert.equal(google.reason({rpd:20,maxRpd:20}),'Daglimiet')
})
