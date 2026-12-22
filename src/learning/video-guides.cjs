// Only direct, reviewed source URLs. Do not broaden "speaker tracking" to browser tracking.
const documents = [["TikTok","Creative best practices for performance ads","ads.tiktok.com/resources/help/article/creative-best-practices","hooks"],
["YouTube","Measure video audience retention","support.google.com/youtube/answer/9314415","retention"],
["YouTube","Understand viewer engagement","support.google.com/youtube/answer/9313698","engagement"],
["BBC","Subtitle timing and positioning","www.bbc.co.uk/accessibility/forproducts/guides/subtitles/","subtitles"],
["W3C","Captions and subtitles for video","www.w3.org/WAI/media/av/captions/","subtitles"],
["W3C","Writing video descriptions and audio","www.w3.org/WAI/media/av/planning/","composition"],
["WebVTT","Video cue timing and positioning","developer.mozilla.org/en-US/docs/Web/API/WebVTT_API/Web_Video_Text_Tracks_Format","subtitles"],
["FFmpeg","Video crop and subtitle filters","ffmpeg.org/ffmpeg-filters.html","ffmpeg"],
["PySceneDetect","Scene detection algorithms","www.scenedetect.com/docs/latest/api/detectors.html","highlight"],
["Whisper","Speech recognition word timestamps","raw.githubusercontent.com/SYSTRAN/faster-whisper/master/README.md","speech"],
["Twitch","Stream clips and highlights","dev.twitch.tv/docs/api/clips/","twitch"],
["WhisperX","Speaker diarization and word timestamps","raw.githubusercontent.com/m-bain/whisperX/main/README.md","speech"],
["FFmpeg","Video encoding and stream selection","ffmpeg.org/ffmpeg.html","ffmpeg"],
["Google Research","AutoFlip video reframing","research.google/blog/autoflip-an-open-source-framework-for-intelligent-video-reframing/","reframing"]].map(([area,title,path,topic])=>({area,title,url:'https://'+path,topic}));
const interests = {
 hooks:/viral video hooks|short.form storytelling|gaming video storytelling|tiktok (?:content originality|audience retention)|video hooks/i,
 retention:/audience retention|viewer engagement|video storytelling|kijkersbehoud/i,
 engagement:/viewer engagement|audience retention/i,
 subtitles:/video editing|dynamic subtitles|kinetic typography|ondertiteling|subtitle timing/i,
 composition:/video composition|cinematic sound design|video editing/i,
 ffmpeg:/ffmpeg|video processing/i,
 highlight:/highlight detection|highlight extraction|gaming montage editing/i,
 speech:/speech recognition timestamps|speaker tracking|speaker diarization/i,
 twitch:/twitch stream highlight|twitch clips/i,
 reframing:/video reframing|vertical video composition|speaker tracking/i,
};
function select(terms,source,recent){
 const related=terms.filter(t=>Object.values(interests).some(re=>re.test(t)));
 if(!related.length)return null;
 const matches=documents.filter(d=>related.some(t=>interests[d.topic].test(t)));
 const queue=matches.map(d=>source(d.area,d.url,d.title)).filter(d=>d&&!recent.has(d.key));
 return {queue,total:matches.length,remaining:terms.filter(t=>!related.includes(t))};
}
function trusted(area,url){return documents.some(d=>d.area===area&&d.url===url)}
function extract(src,text){
 const topic=documents.find(d=>d.url===src.url)?.topic;
 if(!topic)return text;
 const focus={
 hooks:/hook|first .*seconds|creative|storytelling/i, retention:/retention|dips|spikes|intro/i,
 engagement:/engagement|watch time|duration/i, subtitles:/caption|subtitle|cue|timing/i,
 composition:/audio|sound|contrast|speech/i,ffmpeg:/crop|subtitle|video filter|stream selection|video stream/i,
 highlight:/scene|threshold|frame/i,speech:/timestamp|diariz|speaker|transcrib/i,
 twitch:/clips|stream/i,reframing:/refram|crop|salien/i,
 }[topic];
 return text.split(/\n+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s.length>42&&s.length<1300&&focus.test(s)&&!/^([#!`]|\[!)/.test(s)).slice(0,16).join('\n\n');
}
const searches={
 hooks:['Short-form video','Digital storytelling','Narrative hook'],
 retention:['Audience retention','Audience engagement'],
 engagement:['Social media engagement'],
 subtitles:['Closed captioning','Kinetic typography','Subtitles'],
 composition:['Vertical video','Sound design','Video editing'],
 ffmpeg:['FFmpeg','Video processing'],
 highlight:['Shot transition detection','Video summarization'],
 speech:['Speaker diarisation','Speech recognition','Forced alignment'],
 twitch:['Twitch (service)','Live streaming'],
 reframing:['Pan and scan','Smart cropping']
};
function next(terms,turn){
 const queries=Object.keys(interests).filter(k=>terms.some(t=>interests[k].test(t))).flatMap(k=>searches[k]);
 return queries[turn%queries.length];
}
module.exports={select,trusted,extract,next};
