const { randomUUID } = require('node:crypto');
const { privateText } = require('./project-files.cjs');
const { build } = require('./roblox.cjs');
const step = require('./studio-step.cjs');
const { request } = require('./studio-checks.cjs');

// The server owns the target, permissions and exact tool arguments. A job only
// persists the place name and outcome labels, never an action payload or lease.
function create({
  studio,
  changed = () => {},
  clock = Date.now,
  automatic = () => false,
  testEnabled = () => true,
  dir,
}) {
  const turns = new WeakMap();
  const scenarios = new WeakMap();
  let connection,
    opening = false,
    owner,
    pending;

  function state() {
    if (!connection) return null;
    const { root, label, lease } = connection;
    return {
      root,
      label,
      lease,
      connected: studio.alive(),
      automatic: automatic(root),
      busy: !!owner,
      approval: pending && {
        job: owner.id,
        ticket: pending.ticket,
        tool: pending.tool,
        until: pending.until,
      },
    };
  }
  function check(root, lease) {
    if (!connection || connection.root !== root || connection.lease !== lease)
      throw Error('De Studio-koppeling is veranderd. Controleer het gesprek en verbind opnieuw.');
    return connection;
  }
  async function connect(root, targetId) {
    if (opening || owner || studio.busy()) throw Error('Wacht op de lopende Studio-stap.');
    if (connection && (connection.root !== root || studio.alive()))
      throw Error('Ontkoppel eerst de huidige Studio-chat.');
    opening = true;
    try {
      const { studios, tools } = await studio.action({ key: 'connect' });
      if (!studios.length)
        throw Error('Open een wereld in Roblox Studio en zet de MCP-server aan.');
      if (studios.length > 1 && !targetId) return { choices: studios };
      const target = targetId ? studios.find((s) => s.id === targetId) : studios[0];
      if (!target) throw Error('Dat venster is gesloten. Verbind opnieuw.');
      connection = {
        root,
        label: target.name,
        id: target.id,
        lease: randomUUID(),
        tools: tools.filter((t) => t.schema?.properties?.studio_id),
      };
      studio.pin();
      changed();
      return state();
    } finally {
      opening = false;
    }
  }
  function disconnect(root, lease) {
    check(root, lease);
    if (owner || opening) throw Error('Stop eerst de lopende opdracht in de chat.');
    studio.disconnect();
    connection = undefined;
    changed();
    return true;
  }
  function attach(j, lease, test) {
    const link = check(j.rootId, lease);
    if (!studio.alive()) throw Error('Studio is gesloten. Verbind opnieuw.');
    if (owner || opening) throw Error('Wacht tot de Studio-opdracht klaar is.');
    if (j.edit || j.canva || j.files?.length || j.folder)
      throw Error('Ontkoppel Studio om aan bestanden op je pc te werken.');
    j.studio = { label: link.label };
    j.explicitAsk = true;
    j.approved = false;
    if (test != null) scenarios.set(j, request(test));
    turns.set(j, link);
  }
  function validate(j) {
    if (
      !connection ||
      turns.get(j) !== connection ||
      connection.root !== j.rootId ||
      !studio.alive()
    )
      throw Error(
        'De verbinding is verlopen. Stop dit bericht en geef na verbinden een nieuwe opdracht.',
      );
    if (j.studio.attempted)
      throw Error('Controleer eerst Studio. Geef voor een nieuwe actie een nieuw bericht.');
  }
  function preview(root, lease, ticket) {
    check(root, lease);
    if (!pending || ticket !== pending.ticket || clock() >= pending.until)
      throw Error('Dit verzoek is verlopen.');
    const { studio, tool, arguments: args } = pending;
    return { studio, tool, arguments: args };
  }
  function decide(root, lease, ticket, approve) {
    preview(root, lease, ticket);
    pending.finish(approve === true);
    return true;
  }
  function permission(proposal, signal) {
    return new Promise((resolve) => {
      const finish = (accept) => {
        if (pending?.finish !== finish) return;
        clearTimeout(timer);
        signal.removeEventListener('abort', cancel);
        pending = undefined;
        changed();
        resolve(accept && !signal.aborted && clock() < proposal.until);
      };
      const cancel = () => finish(false);
      const timer = setTimeout(cancel, Math.max(0, proposal.until - clock()));
      timer.unref();
      pending = { ...proposal, finish };
      signal.addEventListener('abort', cancel, { once: true });
      if (signal.aborted) cancel();
      else changed();
    });
  }
  function begin(j, signal, policy = {}) {
    validate(j);
    signal.throwIfAborted();
    if (owner || opening) throw Error('Studio is bezig.');
    const link = connection;
    const available = (name) => link.tools.find((t) => t.name === name);
    const guard = () => {
      signal.throwIfAborted();
      if (owner !== j || connection !== link || !studio.alive())
        throw Error('Studio is niet meer verbonden.');
    };
    async function call(name, args, mode) {
      guard();
      return studio.action({ key: 'tool', items: { studio: link.id, mode, name, args } }, signal);
    }
    async function read(name, args) {
      if (!available(name)?.read) throw Error('Dit is geen leesfunctie van Studio.');
      const out = await call(name, args, 'read');
      guard();
      const value = String(out.result || '');
      return privateText(value) ? '[Afgeschermde gegevens niet gedeeld]' : value.slice(0, 8000);
    }
    const direct = policy.work && !policy.review && automatic(j.rootId);
    const canTest = () => direct && automatic(j.rootId) && testEnabled(j.rootId);
    const qa = require('./studio-scope.cjs').create({
      task: j.task,
      policy,
      explicit: scenarios.get(j),
      enabled: canTest(),
      request,
      dir,
      guard,
      canTest,
      async raw(name, args) {
        if (!available(name)?.read) throw Error('Studio kan deze scripts niet teruglezen.');
        const out = await call(name, args, 'read');
        guard();
        return String(out.result || '');
      },
      async run(program, scope, phase) {
        return studio.playtest(link.id, { signal, phase, program, scope });
      },
      record(checks) {
        (j.studio.tests ??= []).push({ checks });
        changed();
      },
    });
    owner = j;
    changed();
    const used = new Set();
    let writing = false,
      closed = false,
      before;
    async function context() {
      const info = available('search_game_tree')?.read
        ? await read('search_game_tree', { max_depth: 3, head_limit: 90 })
        : await read('get_studio_state', {});
      before = info;
      return 'Roblox Studio · ' + link.label + '\n' + info;
    }
    function preflight(name, args) {
      guard();
      if (closed || writing) throw Error('De vorige actie is niet bevestigd. Controleer Studio.');
      if (!policy.work) throw Error('Deze vraag vraagt niet om een Studio-wijziging.');
      if (!available(name === 'build_parts' ? 'execute_luau' : name) || available(name)?.read)
        throw Error('Deze actie is niet beschikbaar.');
      step.validate(name, args, j.task, policy);
      if (used.has(step.identity(name, args)))
        throw Error(
          'Deze wijziging is al uitgevoerd. Controleer het resultaat en ga door met een andere stap of rond af.',
        );
      if (policy.single && used.size)
        throw Error('De gevraagde enkele wijziging is al uitgevoerd.');
    }
    async function apply(name, args, chain) {
      guard();
      if (!chain) {
        validate(j);
        if (name !== 'build_parts' && (!available(name) || available(name).read))
          throw Error('Deze actie is niet beschikbaar.');
      }
      const auto = chain && direct && automatic(j.rootId);
      if (name === 'build_parts' && (policy.review || (!auto && !buildRequest(j.task)))) {
        args = { code: build(args?.parts) };
        name = 'execute_luau';
      }
      // A dispatch attempt survives interruption. A new process or a retry
      // cannot take ownership of an old turn and repeat an uncertain write.
      j.studio.attempted = true;
      changed();
      let out = await call(name, args, 'build');
      if (out.proposal) {
        const { ticket } = out.proposal;
        const approved = auto || (await permission(out.proposal, signal));
        if (approved) guard();
        out = await studio.action({ key: 'decide', id: ticket, approved, direct: !!auto }, signal);
        if (!approved)
          return {
            declined: true,
            message: 'Geen akkoord ontvangen. Deze stap heeft Studio niet gewijzigd.',
          };
      }
      guard();
      const result = step.safeOutput(out.result, 3000);
      const label = step.label(name, args);
      return {
        result,
        label,
        message: 'Studio · ' + link.label + ' · ' + label + (result ? '\n\n' + result : ''),
      };
    }
    async function execute(name, args) {
      return (await apply(name, args, false)).message;
    }

    async function perform(name, args, phase, patch) {
      preflight(name, args);
      if (patch) {
        if (
          !qa?.allowChanges ||
          !canTest() ||
          name !== 'multi_edit' ||
          args !== patch.args ||
          patch.path !== args.file_path
        )
          throw Error('Geen geldige scriptreparatie.');
        await qa.verify(patch.path, patch.before);
      } else if (qa?.requested) throw Error('Eerst testen in de gekoppelde wereld.');
      else await qa?.track(name, args);
      used.add(step.identity(name, args));
      writing = true;
      const previous = before;
      try {
        const action = await apply(name, args, true);
        if (action.declined) {
          closed = true;
          return action;
        }
        if (patch?.restore) action.label = 'Eerdere stand teruggezet · ' + patch.path;
        const item = { tool: name, label: action.label, checked: false };
        (j.studio.steps ??= []).push(item);
        phase('Resultaat controleren');
        const snapshot = await context();
        if (patch) {
          await qa.verify(patch.path, patch.after);
          item.check = 'Hele script teruggelezen';
        } else if (name === 'multi_edit' && available('script_read')?.read) {
          const content = await read('script_read', { target_file: args.file_path });
          const addition = args.edits
            .at(-1)
            .new_string.trim()
            .split(/\r?\n/)
            .find((line) => line.trim());
          if (
            !content.trim() ||
            content.startsWith('[Afgeschermd') ||
            (addition && !content.includes(addition.trim()) && content.length < 8000)
          )
            throw Error(
              'De wijziging is verstuurd, maar kon niet in het script worden teruggelezen.',
            );
          item.check = 'Script teruggelezen';
        } else {
          if (!before?.trim() || before.startsWith('[Afgeschermd'))
            throw Error('De wereld kon na de actie niet worden gecontroleerd.');
          item.check =
            before !== previous ? 'Projectstructuur gewijzigd' : 'Projectstructuur opnieuw gelezen';
        }
        item.checked = true;
        changed();
        return { ...action, snapshot, check: item.check };
      } catch (e) {
        // Never allow another model to replay a write after an error, a lost
        // reply, a rejected permission or a failed follow-up observation.
        closed = true;
        throw e;
      } finally {
        writing = false;
      }
    }
    function close() {
      if (owner !== j) return;
      pending?.finish(false);
      owner = undefined;
      changed();
    }
    return {
      tools: link.tools.filter(
        (t) =>
          t.read ||
          (step.allowed(t.name) &&
            !(qa && t.name === 'start_stop_play' && !/^(?:start|stop)\b/i.test(j.task.trim()))),
      ),
      context,
      qa,
      read,
      execute,
      perform,
      preflight,
      close,
    };
  }
  return {
    state,
    connect,
    disconnect,
    attach,
    begin,
    preview,
    decide,
    validate,
    has: (root) => !!connection && connection.root === root,
    reserved: () => !!connection || opening,
  };
}

function buildRequest(task) {
  return (
    /^(?:(?:alsjeblieft|graag|please|wil je|kun je|kan je|kun jij|kan jij|could you|can you)[, ]+)*(?:maak|plaats|bouw|zet|voeg|build|create|place|add)\b/i.test(
      task.trim(),
    ) &&
    !/\b(niet|geen|nooit|zonder|verwijder|publiceer|alleen uitleg|voorbeeld|advies|script|code|never|not|don.t|without|publish|remove|delete)\b/i.test(
      task,
    )
  );
}

module.exports = { create, buildRequest };
