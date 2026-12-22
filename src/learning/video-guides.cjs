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
["Google Research","AutoFlip video reframing","research.google/blog/autoflip-an-open-source-framework-for-intelligent-video-reframing/","reframing"],
["YouTube","Compare Shorts engagement and audience retention","support.google.com/youtube/answer/12942217","engagement"],
["YouTube","Understand content performance by format","support.google.com/youtube/answer/12220281","retention"],
["YouTube","Archive and highlight past broadcasts","support.google.com/youtube/answer/6247592","twitch"],
["Twitch","Finding broadcasts and highlights","dev.twitch.tv/docs/api/videos/","twitch"],
["Twitch","Clip timestamps and broadcaster metadata","dev.twitch.tv/docs/api/reference/clips","twitch"],
["Twitch","Monitor stream start and end events","dev.twitch.tv/docs/eventsub/reference/stream","twitch"],
["PySceneDetect","Scene detection examples and thresholds","www.scenedetect.com/docs/latest/api.html","highlight"],
["FFmpeg","Selecting video and subtitle streams","ffmpeg.org/ffprobe.html","ffmpeg"],
["W3C","Caption cue layout and vertical alignment","www.w3.org/TR/webvtt1/","subtitles"],
["W3C","Making videos accessible with captions","www.w3.org/WAI/media/av/","subtitles"],
["W3C","Recording clear speech and background sound","www.w3.org/WAI/media/av/av-content/","composition"],
["MDN","Audio compression and gain","developer.mozilla.org/en-US/docs/Web/API/DynamicsCompressorNode","composition"],
["MDN","Video subtitle positioning and timing","developer.mozilla.org/en-US/docs/Web/API/VTTCue","subtitles"],
["YouTube","Viewer retention and watch duration metrics","developers.google.com/youtube/analytics/metrics","retention"]].map(([area,title,path,topic])=>({area,title,url:'https://'+path,topic}));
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
 hooks:/hook|first .*seconds|creative|storytelling|shorts/i, retention:/retention|dips|spikes|intro|watch time|watching/i,
 engagement:/engagement|watch time|duration/i, subtitles:/caption|subtitle|cue|timing/i,
 composition:/audio|sound|contrast|speech/i,ffmpeg:/crop|subtitle|video filter|stream selection|video stream/i,
 highlight:/scene|threshold|frame/i,speech:/timestamp|diariz|speaker|transcrib/i,
 twitch:/clips|stream/i,reframing:/refram|crop|salien/i,
 }[topic];
 return text.split(/\n+|(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s.length>42&&s.length<1300&&focus.test(s)&&!/^([#!`]|\[!)/.test(s)).slice(0,16).join('\n\n');
}
const searches={
 hooks:['Short-form video','Digital storytelling','Narrative hook','Story arc','Plot twist','Cliffhanger','Storytelling','Cold open'],
 retention:['Audience retention','Audience engagement','Audience analysis','Audience measurement'],
 engagement:['Social media engagement'],
 subtitles:['Closed captioning','Kinetic typography','Subtitles'],
 composition:['Vertical video','Sound design','Video editing','Match cut','Jump cut','J cut','L cut','Audio normalization','Dynamic range compression','Noise reduction'],
 ffmpeg:['FFmpeg','Video processing'],
 highlight:['Shot transition detection','Video summarization'],
 speech:['Speaker diarisation','Speech recognition','Forced alignment','Voice activity detection','Speaker recognition'],
 twitch:['Twitch (service)','Live streaming','Video game live streaming','Esports'],
 reframing:['Pan and scan','Smart cropping','Object tracking','Optical flow','Motion estimation']
};
function next(terms,turn,seen=()=>false){
 const queries=Object.keys(interests).filter(k=>terms.some(t=>interests[k].test(t))).flatMap(k=>searches[k]);
 const start=turn%queries.length;
 return queries.slice(start).concat(queries.slice(0,start)).find(q=>!seen(q));
}
module.exports={select,trusted,extract,next};
