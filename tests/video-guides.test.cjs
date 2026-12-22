const test=require('node:test');
const assert=require('node:assert/strict');
const focus=require('../src/learning/learning-topics.cjs');
const video=require('../src/learning/video-guides.cjs');
for(const [term,title] of [['TikTok audience retention','Measure video audience retention'],['dynamic subtitles','Captions and subtitles for video'],['speaker tracking','Speaker diarization and word timestamps']]){
 test(term,async()=>{
  const signal=new AbortController().signal;
  const get=async()=>({pages:[{title:'Firefox tracking protection',key:'Tracking'}]});
  const result=await focus.plan([term],[],signal,get);
  assert(result.queue.some(d=>d.title===title));
  assert(result.queue.every(d=>focus.valid(d,d.key)));
  const seen=new Set(result.queue.map(d=>d.key));
  assert.deepEqual(await focus.follow([term],[],signal,seen,0,get),[]);
  assert(!video.trusted(result.queue[0].area,result.queue[0].url+'/other'));
  assert.equal(video.extract(result.queue[0],'Firefox tracking protection is unrelated to our learning focus.'),'');
 });
}

test('Skip known video subjects and stop once exhausted',()=>{
 const terms=['viral video hooks'];
 assert.equal(video.next(terms,0,q=>q==='Short-form video'),'Digital storytelling');
 assert.equal(video.next(terms,1,()=>true),undefined);
 assert.equal(video.next(['speaker tracking'],0),'Speaker diarisation');
});
