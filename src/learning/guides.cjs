// Explicit public documents only. Never fetch a URL supplied by a model.
const entries =
  `Roblox Creator Hub|create.roblox.com/docs/scripting|roblox scripting programmeren studio luau
Roblox Developer Forum|devforum.roblox.com/t/lua-scripting-starter-guide/394618|roblox luau scripting tutorials
Luau|luau.org/syntax/|luau types scripting syntax
Google Developers|web.dev/learn/performance/|websites performance snelheid optimalisatie webdesign
Microsoft Learn|learn.microsoft.com/en-us/dotnet/csharp/fundamentals/program-structure/|csharp dotnet programmeren architecture
Python|docs.python.org/3/tutorial/controlflow.html|scripting functies functions python
Node.js|nodejs.org/api/worker_threads.html|backend parallel concurrency threading nodejs workers
React|react.dev/learn/thinking-in-react|frontend components react websites apps
Three.js|threejs.org/docs/Scene.html|webgl rendering threejs 3d graphics
Blender|docs.blender.org/manual/en/latest/modeling/introduction.html|modeling modelling modellen assets 3d mesh
Godot|docs.godotengine.org/en/stable/getting_started/step_by_step/signals.html|games godot events signals
Unity|docs.unity.com/en-us/engine/6000.0/manual/scripting/get-started/creating-scripts|games unity scripting csharp
Unreal Engine|dev.epicgames.com/documentation/en-us/unreal-engine/blueprints-visual-scripting-in-unreal-engine|games unreal blueprints visual scripting
W3Schools|www.w3schools.com/js/js_functions.asp|javascript tutorials websites frontend functions
MDN Learn|developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting|javascript websites tutorials frontend
Cloudflare Engineering|blog.cloudflare.com/the-problem-with-event-loops/|backend performance event loop architecture
W3C Design|www.w3.org/WAI/tips/designing/|accessibility toegankelijkheid design colors contrast webdesign websites
Web performance|developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers|performance javascript workers threading event loop advanced
React state|react.dev/learn/extracting-state-logic-into-a-reducer|react state reducer architecture components advanced
Luau performance|luau.org/performance/|luau scripting optimization advanced
Python concurrency|docs.python.org/3/library/asyncio.html|asyncio python concurrency threading advanced`
    .split('\n')
    .map((line) => {
      const [area, host, words] = line.split('|');
      return { area, url: 'https://' + host, title: area + ' ' + words, words };
    });
function trusted(area, url) {
  return require("./video-guides.cjs").trusted(area,url) || entries.some((e) => area === e.area && url === e.url);
}
function discover(terms, known, source) {
  const words = new Set(
    terms
      .join(' ')
      .toLowerCase()
      .replace(/node\.js/g, 'nodejs')
      .replace(/three\.js/g, 'threejs')
      .replace(/c#/g, 'csharp')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2),
  );
  for (const set of [
    'concurrency parallel threading gelijktijdig workers',
    'webgl threejs',
    'snelheid performance optimization optimalisatie',
    'programmeren programming coding',
    'frontend websites',
    'game games gameplay',
    'unreal blueprints',
    'toegankelijkheid accessibility',
  ]) {
    const group = set.split(' ');
    if (group.some((w) => words.has(w))) group.forEach((w) => words.add(w));
  }
  if (words.has('luau') && !terms.some(t=>require('../ai/languages.cjs').robloxContext(t))) words.delete('roblox');
  if (words.has('roblox')) words.add('luau');
  return entries
    .filter(e => !words.has('luau') || words.has('roblox') || !e.area.startsWith('Roblox'))
    .map((e) => ({
      e,
      score: e.title
        .toLowerCase()
        .split(' ')
        .filter((w) => words.has(w)).length,
    }))
    .filter((x) => !terms.length || x.score)
    .sort((a, b) => b.score - a.score)
    .map(({ e }) => source(e.area, e.url, e.title))
    .filter((d) => d && !known.has(d.key));
}
function content(html) {
  return (html.match(/<(?:article|main)\b[^>]*>([\s\S]*?)<\/(?:article|main)>/i)?.[1] || html)
    .replace(/<(script|style|nav|header|footer|svg|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|li|div|h[1-6]|pre)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
module.exports = { trusted, discover, content };
