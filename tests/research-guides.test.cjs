const assert = require('node:assert/strict'),
  test = require('node:test');
const focus = require('../src/learning/learning-topics.cjs'),
  guides = require('../src/learning/guides.cjs');
const all = focus.guidesFor([]);
function covers(names) {
  for (const area of names) {
    const entry = all.find((d) => d.area === area);
    assert.ok(entry && focus.valid(entry, entry.key), area);
    assert.ok(
      focus.guidesFor([area]).some((d) => d.url === entry.url),
      area,
    );
    assert.equal(focus.source(area, entry.url + '.invalid', area), null);
  }
}
test('Officiële Roblox naslag en programmeerlessen zijn doorzoekbaar', () => {
  covers(['Roblox Creator Hub', 'Roblox Developer Forum', 'Luau']);
  assert.ok(focus.guidesFor(['roblox']).length >= 3);
});
test('Ontwikkelaars kunnen documentatie van vier platformen vinden', () => {
  covers(['Google Developers', 'Microsoft Learn', 'Python', 'Node.js']);
  assert.ok(all.some((d) => d.area === 'Python'));
});
test('Frontend en modellen hebben eigen technische handleidingen', () => {
  covers(['React', 'Three.js', 'Blender', 'Godot']);
  assert.ok(all.some((d) => d.area === 'Blender'));
});
test('Engines en openbare educatieve artikelen zijn vindbaar', () => {
  covers(['Unity', 'Unreal Engine', 'MDN Learn', 'Cloudflare Engineering']);
  assert.ok(all.some((d) => d.area === 'Unity'));
});
test('Alternatieve termen en ontwerptutorials leveren leesbare inhoud op', () => {
  covers(['W3C Design']);
  assert.equal(
    guides.content('<main><script>bad()</script><p>Useful details</p></main>'),
    'Useful details',
  );
  assert.ok(focus.guidesFor(['toegankelijkheid']).length > 0);
});
test('Onbekende verdiepende bronnen volgen na bekende basisstof', async () => {
  const seen = new Set(all.filter((d) => !d.title.includes('advanced')).map((d) => d.key));
  const more = await focus.follow(
    ['parallel'],
    [],
    new AbortController().signal,
    seen,
    1,
    async () => ({}),
  );
  assert.ok(more.some((d) => d.url.includes('asyncio')));
  assert.ok(more.some((d) => d.url.includes('Web_Workers')));
  assert.ok(more.every((d) => !seen.has(d.key)));
});

test('Lespagina en open appcode zijn tijdens de eerste selectie beschikbaar', async () => {
  covers(['W3Schools', 'MDN Learn']);
  const plan = await focus.plan(['W3Schools'], [], new AbortController().signal, async () => ({}));
  assert.ok(plan.queue.some((s) => s.area === 'W3Schools'));
  const docs = require('../src/learning/design-discovery.cjs').discover(
    '### Bookmarks\n- [Example](https://example.org/) useful [Source Code](https://github.com/example/bookmarks)',
    '',
  );
  assert.ok(JSON.stringify(docs).includes('example/bookmarks'));
  for (const item of all) {
    const lesson =
      'The ' + item.area + ' example processes validated requests in a separate worker thread.';
    assert.ok(
      require('../src/learning/learning.cjs')
        .passage(guides.content('<main><p>' + lesson + '</p></main>'))
        .includes(item.area),
    );
  }
});

test('Elke lesgever is bereikbaar via de echte planning en verwerking van een HTML-antwoord', async (t) => {
  const learning = require('../src/learning/learning.cjs');
  const signal = new AbortController().signal;
  const response = t.mock.method(
    globalThis,
    'fetch',
    async (url) =>
      new Response(
        '<main><p>Technical documentation explains how to process the incoming requests without blocking the main thread.</p><script>unexpected()</script></main>',
      ),
  );
  for (const item of all) {
    const plan = await focus.plan([item.area], [], signal, async () => ({}));
    assert.ok(
      plan.queue.some((s) => s.url === item.url),
      item.area,
    );
    const lesson = learning.passage(await learning.download(item, signal));
    assert.match(lesson, /incoming requests/);
    assert.doesNotMatch(lesson, /unexpected/);
  }
  assert.equal(response.mock.callCount(), all.length);
});
