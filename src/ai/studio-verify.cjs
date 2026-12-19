const { build, discover } = require('../projects/studio-checks.cjs');
const { prompt, plan } = require('./studio-repair.cjs');
const { safeOutput } = require('../projects/studio-step.cjs');
const scenarios = require('./studio-scenarios.cjs');

const names = (checks) =>
  checks
    .filter((c) => !c.pass)
    .map((c) => c.name)
    .join(', ');

async function verify({ task, session, signal, phase, propose, actions, limit, maxRepairs = 3 }) {
  const { qa } = session;
  phase('Betrokken scripts teruglezen');
  let scripts = await qa.load();
  const checks = qa.checks ?? discover(scripts);
  if (!qa.checks && scripts.length) {
    const input = scenarios.design(task, scripts, qa.requested);
    if (input) {
      phase('Spelcontroles kiezen');
      const extra = await propose(
        () => input,
        (raw) => scenarios.select(raw, scripts, qa.requested),
        true,
      );
      checks.push(
        ...extra.filter((c) => !checks.some((d) => d.kind === c.kind && c.path === d.path)),
      );
    }
  }
  const before = actions.length;
  let first;
  for (let run = 1; ; run++) {
    signal.throwIfAborted();
    const stage = (value) => phase('Play ' + run + ' · ' + value);
    const test = build(checks, scripts);
    const report = test.summarize(await qa.run(test.program, stage));
    qa.record(report);
    signal.throwIfAborted();
    await qa.same(scripts);
    const failed = names(report);
    if (!failed) {
      const changed = actions.slice(before);
      const count = report.length;
      return [
        changed.length ? 'Hersteld en opnieuw getest in Studio.' : 'Getest in Studio.',
        first && 'Bij de eerste test mislukt · ' + first,
        actions.map((a) => a.label + ' · ' + a.check).join('\n'),
        'Ronde ' +
          run +
          ' · ' +
          count +
          ' van ' +
          count +
          ' controles geslaagd. Studio staat weer in Edit.',
        checks.length
          ? 'Gecontroleerd · ' + checks.map((c) => c.name).join(', ') + '.'
          : 'Dit was een opstarttest met één speler.',
        'Buiten deze controles is het spelgedrag niet getest.',
      ]
        .filter(Boolean)
        .join('\n\n');
    }
    first ??= failed;
    const stop = (reason) => {
      throw Error('Play ' + run + ' · ' + failed + '. ' + reason);
    };
    if (!qa.allowChanges) stop('Binnen deze opdracht zijn geen extra bewerkingen toegestaan.');
    if (!scripts.length) stop('Geen betrokken scripts gevonden om te herstellen.');
    if (run > maxRepairs || actions.length >= limit)
      stop('De grens voor automatisch herstellen is bereikt.');
    if (scripts.reduce((n, s) => n + s.text.length, 0) > 50000)
      stop('De geselecteerde scripts zijn samen te groot voor een nauwkeurige reparatie.');
    phase('Reparatie ' + run + ' · ' + safeOutput(failed, 90));
    // Providers can fail over only during planning. Before touching the place
    // every patch in the batch must be valid against the same tested snapshot.
    const patches = await propose(
      (opt, reason) => prompt({ task, checks, report, scripts, reason, advice: opt.advice }),
      (raw) => {
        const plans = plan(raw, scripts);
        if (plans.length + actions.length > limit)
          throw Error('Te veel wijzigingen voor deze reparatie.');
        for (const p of plans) session.preflight('multi_edit', p.args);
        return plans;
      },
    );
    signal.throwIfAborted();
    await qa.prepare(scripts, patches);
    for (const patch of patches) {
      signal.throwIfAborted();
      phase('Herstellen · ' + patch.path.split('.').at(-1));
      const action = await session.perform('multi_edit', patch.args, stage, patch);
      if (action.declined) stop('Reparatie niet uitgevoerd.');
      actions.push(action);
      scripts = scripts.map((s) =>
        s.path === patch.path ? { path: s.path, text: patch.after } : s,
      );
    }
    await qa.same(scripts);
    phase('Reparatie teruggelezen · opnieuw testen');
  }
}
module.exports = { verify };
