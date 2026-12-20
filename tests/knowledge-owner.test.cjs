const test = require('node:test'),
  assert = require('node:assert/strict'),
  { owner } = require('../src/memory/knowledge-owner.cjs');
test('Vakgebied gaat voor goedkeurder, algemene taal en vindplaats', () => {
  for (const [title, role] of [
    ['Node.js HTTP server', 'Backend'],
    ['Python authentication', 'Beveiliging'],
    ['Roblox DataStoreService', 'Gegevensbeheer'],
    ['Roblox physics', 'Spelfysica'],
    ['CSS grid', 'Frontend'],
    ['Luau', 'Luau Developer'],
    ['Roblox Studio', 'Roblox'],
    ['React accessibility', 'Toegankelijkheid'],
    ['LLM inference', 'AI-ontwikkeling'],
    ['Python iterators', 'Developer'],
    ['TypeScript unit tests', 'Tester'],
    ['AI agents', 'AI-ontwikkeling'],
  ])
    assert.equal(owner({ title, area: 'Roblox' }, 'code', 'Manager'), role, title);
  assert.equal(owner({}, 'Server-side validation', 'Reviewer'), 'Beveiliging');
  assert.equal(owner({}, 'onbekend', 'Redacteur'), 'Redacteur');
});
