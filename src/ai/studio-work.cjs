const { propose } = require('./studio-plan.cjs');
const { safeOutput } = require('../projects/studio-step.cjs');

// Providers can replace each other while proposing. Dispatch and read-back are
// outside their retry loop, even if a transport fails after the world changed.
function needsFollowUp(task, step) {
  if (
    task.length > 240 ||
    /\b(daarna|vervolgens|ook|verder|en (?:maak|zet|voeg|pas|bouw|plaats|controleer|test)|werkend|game|spel|systeem|then|also|next|and (?:make|build|add|test))\b/i.test(
      task,
    )
  )
    return true;
  return step.tool === 'start_stop_play' && step.args.is_start;
}

function receipt(actions, end) {
  const lines = actions.map((a) => a.label + ' · ' + a.check);
  const last = actions.at(-1);
  const text = end && safeOutput(end.summary, 1200);
  const open = end && safeOutput(end.open, 600);
  return [
    text,
    actions.length === 1 ? last.message : lines.map((row, i) => i + 1 + '. ' + row).join('\n'),
    actions.length === 1 ? last.check + '.' : last.result,
    open ? 'Nog open · ' + open : '',
    !actions.some((a) => a.startedPlay) && actions.some((a) => a.scripts)
      ? 'Er is geen Play-test uitgevoerd.'
      : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function work({
  task,
  session,
  policy,
  signal,
  models,
  eligible,
  options,
  failed,
  phase,
  limit = 12,
  maxCalls = 32,
}) {
  const actions = [];
  const history = [];
  let index = 0,
    calls = 0,
    current,
    problem = '';
  function stop(reason) {
    const progress = actions.length
      ? 'Na ' +
        actions.length +
        ' uitgevoerde ' +
        (actions.length === 1 ? 'stap' : 'stappen') +
        ' gestopt. '
      : '';
    throw Error(progress + reason);
  }
  async function next() {
    while (index < models.length && calls < maxCalls) {
      signal.throwIfAborted();
      const model = models[index];
      if (!eligible(model)) {
        index++;
        continue;
      }
      const opt = options(model, current);
      try {
        return await propose({
          ...opt,
          task,
          history,
          policy,
          session,
          signal,
          phase: (value) =>
            phase(policy.work ? 'Stap ' + (actions.length + 1) + ' · ' + value : value),
          ask(input) {
            if (calls >= maxCalls) throw Error('Maximumaantal modelstappen bereikt.');
            calls++;
            return opt.ask(input);
          },
        });
      } catch (e) {
        signal.throwIfAborted();
        failed(model, e);
        if (
          /Studio is niet meer verbonden|plaats is veranderd|wereld is veranderd|verbinding is verlopen/i.test(
            e.message,
          )
        )
          throw e;
        if (
          /al uitgevoerd|al opgehaald|alleen tekst|alleen.*voorstel|geen actie uitgevoerd|beperk de wijziging|geef bij een nieuw script|studio-actie is te groot|niet beschikbaar|volledige wijziging|geen uitvoerbare/i.test(
            e.message,
          )
        )
          problem = safeOutput(e.message.split('. ')[0], 130);
        index++;
      }
    }
    if (calls >= maxCalls)
      stop(
        'De limiet voor deze opdracht is bereikt. Bekijk de gecontroleerde stappen voordat je doorgaat.',
      );
    if (!policy.work)
      stop('Geen model kon de Studio-vraag beantwoorden. Controleer het AI-netwerk.');
    stop(
      (actions.length
        ? 'Geen volgende stap bevestigd. '
        : 'Geen wijziging naar Studio gestuurd. ') +
        (problem
          ? problem + '.'
          : 'De beschikbare modellen leverden geen uitvoerbare Studio-actie. Controleer de bijdragen en de modelstatus.'),
    );
  }

  if (policy.work && !session.tools.some((tool) => !tool.read))
    stop(
      'De gekoppelde Studio-sessie biedt geen bewerkfuncties. Controleer de MCP-koppeling in Studio.',
    );
  while (actions.length < limit) {
    const step = await next();
    signal.throwIfAborted();
    if (step.answer) return step.answer;
    if (step.done) return receipt(actions, step);
    const stepPhase = (value) => phase('Stap ' + (actions.length + 1) + ' · ' + value);
    stepPhase('Uitvoeren in Studio · ' + step.tool);
    const action = await session.perform(step.tool, step.args, stepPhase);
    signal.throwIfAborted();
    if (action.declined) {
      const completed = actions.length ? 'Eerder uitgevoerde stappen blijven staan. ' : '';
      throw Object.assign(Error(completed + action.message), { declined: true });
    }
    current = action.snapshot;
    actions.push({
      ...action,
      startedPlay: step.tool === 'start_stop_play' && step.args.is_start,
      scripts: step.tool === 'multi_edit' || step.tool === 'execute_luau',
    });
    history.push(
      actions.length +
        '. ' +
        action.label +
        ' · ' +
        action.check +
        '\n' +
        action.result.slice(0, 800),
    );
    if (policy.single || (actions.length === 1 && !needsFollowUp(task, step)))
      return receipt(actions);
  }
  stop(
    'De grens van ' + limit + ' Studio-stappen is bereikt. De laatste actie wordt niet herhaald.',
  );
}

module.exports = { work };
