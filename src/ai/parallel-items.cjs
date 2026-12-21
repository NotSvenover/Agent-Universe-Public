// Plan a second proposal inside one group. Only the main loop can apply or credit it.
function pick(focus, primary, files, rank, turn) {
  if (!focus || focus.next < 0 || !primary) return;
  const options = [];
  for (let next = 0; next < focus.items.length; next++) {
    if (next === focus.next || focus.prior[next]) continue;
    const goal = focus.items[next];
    if (
      /\b(?:after completing|depends on|previous (?:step|item)|na afronding|voorgaande stap)\b/i.test(
        goal,
      )
    )
      continue;
    const file = rank(goal).find((n) => files.has(n));
    if (file && file !== primary) options.push({ group: focus.group, next, goal, file });
  }
  return options[turn % options.length];
}
function usable(lane, focus, reply, files, snapshot) {
  return !!(
    focus &&
    lane.group === focus.group &&
    lane.goal === focus.items[lane.next] &&
    !focus.prior[lane.next] &&
    files.has(lane.file) &&
    files.get(lane.file) === snapshot.get(lane.file) &&
    typeof reply?.test === 'string' &&
    reply.test.trim() &&
    typeof reply.remaining === 'string' &&
    Array.isArray(reply.edits) &&
    reply.edits.length &&
    reply.edits.every((e) => e?.path === lane.file)
  );
}
function partner(available, main, local, workers) {
  if (!main || local(main)) return;
  const pool = available.filter((m) => m !== main && !/^gpt-|^Codex/i.test(m));
  const ready = new Set((workers || []).filter((w) => w.state === 'Klaar').map((w) => w.model));
  return (
    pool.find((m) => ready.has(m) && !local(m)) ||
    pool.find((m) => ready.has(m)) ||
    pool.find((m) => !local(m)) ||
    pool.find((m) => /coder/i.test(m)) ||
    pool[0]
  );
}
module.exports = { pick, usable, partner };
