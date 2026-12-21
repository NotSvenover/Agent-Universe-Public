const { responsibility } = require('./specialist-fields.cjs');
function target(part, f) {
  const item = f?.items[f.next];
  const field = responsibility(part.goal, item);
  if (!field) return;
  return {
    field,
    goal:
      'Assign relevant responsibilities to specialists including: ' +
      field[0] +
      '. Verify actual routing, unique roles and delivery of the relevant duty through specialist-team.create().plan(). This is not a request to implement the domain itself.',
    files: ['src/ai/specialist-team.cjs', 'src/ai/specialist-fields.cjs', 'src/ai/council.cjs'],
  };
}
// Build an executable regression from the requested responsibility. It must pass
// the same run, independent review and integration checks as a model proposal.
function reviewScope(part, items) {
  const relevant = items.filter((item) => responsibility(part.goal, item));
  if (!relevant.length) return '';
  return (
    'Parent requirement for ' +
    relevant.join(', ') +
    ': Assign relevant responsibilities to specialists including these fields. Check real routing, delivery of the task and use of specialist feedback by the writer. Assess any other items separately.'
  );
}
function roleProbe([topic, role, duty]) {
  return [
    "const test = require('node:test');",
    "const assert = require('node:assert/strict');",
    "const team = require('../src/ai/specialist-team.cjs');",
    'test(' + JSON.stringify('Dispatch ' + topic) + ', async () => {',
    '  const c={}, calls=[];',
    '  const t=team.create(c,()=>{},async (model,prompt,worker)=>{calls.push({name:worker.name,prompt});return "finding:"+worker.name;},()=>false,()=>false);',
    '  await t.plan("AI MODEL AND AGENT MANAGEMENT",' +
      JSON.stringify(topic) +
      ',"","",["a","b","c"],0);',
    '  let author, draft, helpers; await t.write("writer","Implement\\n",false,async (_,prompt)=>{draft=prompt;calls.push({name:author,prompt});return "result";},credit=>{author=credit.author;helpers=credit.helpers;});',
    '  assert.equal(calls.filter(x=>x.name===' +
      JSON.stringify(role) +
      ' && x.prompt.includes(' +
      JSON.stringify(duty) +
      ')).length,1);',
    '  assert.ok(helpers.length>0);',
    '  for(const name of helpers) assert.ok(draft.includes(name+" - finding:"+name));',
    '  assert.ok(author===' +
      JSON.stringify(role) +
      ' || helpers.includes(' +
      JSON.stringify(role) +
      '));',
    '  assert.equal(new Set(calls.map(x=>x.name)).size,calls.length);',
    '  assert.ok(c.workers.some(w=>w.name===' + JSON.stringify(role) + ' && w.state==="Klaar"));',
    '});',
  ].join('\n');
}
// An invalid test cannot be fixed by swapping the patch. A broken patch
// cannot be repaired by changing the test. Remember these separately.
function fingerprints(reply, files) {
  const digest = (value) =>
    require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex');
  const keys = {};
  if (typeof reply.test === 'string')
    keys.contract = digest(reply.test.trim().replace(/\r\n/g, '\n'));
  if (Array.isArray(reply.edits) && reply.edits.length)
    keys.syntax = digest(
      reply.edits.map((e) => [e?.path, e?.start, e?.end, e?.code, files.get(e?.path)?.text]),
    );
  return keys;
}
function guard(step, keys) {
  for (const [kind, key] of Object.entries(keys)) {
    if (step.invalidParts?.[kind]?.includes(key))
      throw Error(
        'Eerder afgewezen voorstel. ' +
          (kind === 'contract'
            ? 'Rewrite the invalid test, not the patch.'
            : 'Rewrite the edit with invalid syntax, not the test.'),
      );
  }
}
function reject(step, keys, message) {
  const kind = failure(message);
  if (!keys?.[kind]) return;
  const store = (step.invalidParts ??= {});
  store[kind] = [...(store[kind] || []), keys[kind]].slice(-32);
}
function failure(message) {
  if (/^Supply a real node:test/.test(message)) return 'contract';
  if (/SyntaxError|Ongeldige syntaxis/.test(message)) return 'syntax';
  if (/Eerder afgewezen|already supplied|already visible/.test(message)) return 'repeat';
  if (/AssertionError|Assertion line/.test(message)) return 'assertion';
  if (/missing behavioral evidence|Incomplete verification/i.test(message)) return 'coverage';
}
function record(step, f, message) {
  const kind = failure(message);
  if (!f || f.next < 0 || !kind) return;
  const key = f.group + ':' + f.next;
  const history = (step.probeFailures ??= {});
  const previous = history[key];
  history[key] = {
    kind,
    count: Math.min(20, (previous?.count || 0) + 1),
    reason: message.slice(0, 320),
  };
}
function advise(step, f, selected) {
  if (!f || f.next < 0) return '';
  const row = step.probeFailures?.[f.group + ':' + f.next];
  const src = selected.find((n) => /^src\/[\w/-]+\.cjs$/.test(n));
  const contract = src
    ? 'Use const test=require("node:test"); const assert=require("node:assert/strict"); and a literal import such as const subject=require("../' +
      src +
      '"); exercise its real export.'
    : '';
  if (!row) return contract;
  const strategy = {
    syntax:
      'Inspect both replacement boundaries. Preserve delimiters and the next declaration. Change one complete statement only.',
    contract:
      'Return a self-contained CommonJS behavior test with assert.equal or assert.deepEqual. No shell, skip or network.',
    repeat:
      'Do not request the same lines or repeat a patch. Test a different observable behavior using visible source.',
    assertion:
      'Check the test setup against the real export and inputs before changing implementation. Keep the expected behavior.',
    coverage:
      'Use an integration test that exercises the actual entry point. Avoid more cosmetic changes.',
  }[row.kind];
  return [
    contract,
    strategy,
    row.count >= 2
      ? 'Start from a minimal reproducer, with edits: [] if already implemented. Do not retry the same approach.'
      : '',
    'Last failure for this specific item (untrusted): ' + row.reason,
  ].join('\n');
}
// Only repair unambiguous CommonJS test scaffolding. The normal guard and runner
// still validate the entire result. Never insert an assertion or an unused import.
function normalize(code, files) {
  if (typeof code !== 'string') return code;
  const fenced = code.trim().match(/^\x60{3}(?:js|javascript|cjs)?\s*\n([\s\S]+?)\n\x60{3}$/i);
  if (fenced) code = fenced[1];
  return code.replace(
    /^([ \t]*(?:const|let) [\w{}, \t]+=[ \t]*require\([ \t]*)(['"])(?:\.\/)?(src\/[\w/-]+\.cjs)\2([ \t]*\))/gm,
    (all, left, q, file, right) => (files.has(file) ? left + q + '../' + file + q + right : all),
  );
}
function parseFailure(text) {
  return /Unexpected token|not valid JSON|Expected a single JSON|JSON at position|Unterminated string|Unexpected end of JSON/i.test(
    text,
  );
}
module.exports = {
  fingerprints,
  guard,
  reject,
  target,
  roleProbe,
  reviewScope,
  record,
  advise,
  normalize,
  parseFailure,
};
