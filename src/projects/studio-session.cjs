const { randomUUID } = require('node:crypto');
const { privateText } = require('./project-files.cjs');
const { build } = require('./roblox.cjs');

// The server owns the target, permissions and exact tool arguments. A job only
// persists its display name. Reopening an old conversation cannot replay a write.
function create({ studio, changed = () => {}, clock = Date.now }) {
  const turns = new WeakMap();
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
  function attach(j, lease) {
    const link = check(j.rootId, lease);
    if (!studio.alive()) throw Error('Studio is gesloten. Verbind opnieuw.');
    if (owner || opening) throw Error('Wacht tot de Studio-opdracht klaar is.');
    if (j.edit || j.canva || j.files?.length || j.folder)
      throw Error('Ontkoppel Studio om aan bestanden op je pc te werken.');
    j.studio = { label: link.label };
    j.explicitAsk = true;
    j.approved = false;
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
  function begin(j, signal) {
    validate(j);
    signal.throwIfAborted();
    if (owner || opening) throw Error('Studio is bezig.');
    owner = j;
    const link = connection;
    changed();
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
    async function context() {
      const info = available('search_game_tree')?.read
        ? await read('search_game_tree', { max_depth: 3, head_limit: 90 })
        : await read('get_studio_state', {});
      return 'Roblox Studio · ' + link.label + '\n' + info;
    }
    async function execute(name, args) {
      guard();
      validate(j);
      if (name !== 'build_parts' && (!available(name) || available(name).read))
        throw Error('Deze actie is niet beschikbaar.');
      // Only an explicit construction request may bypass the preview, and
      // even then only the hard-coded, validated new-parts recipe is allowed.
      if (name === 'build_parts' && !buildRequest(j.task)) {
        args = { code: build(args?.parts) };
        name = 'execute_luau';
      }
      j.studio.attempted = true;
      let out = await call(name, args, 'build');
      if (out.proposal) {
        const { ticket } = out.proposal;
        const approved = await permission(out.proposal, signal);
        out = await studio.action({ key: 'decide', id: ticket, approved }, signal);
        if (!approved) return 'Geen akkoord ontvangen. Studio is niet gewijzigd.';
      }
      guard();
      const result = String(out.result || '').trim();
      return (
        'Studio · ' +
        link.label +
        ' · ' +
        (name === 'build_parts'
          ? args.parts.length === 1
            ? '1 onderdeel geplaatst'
            : args.parts.length + ' onderdelen geplaatst'
          : name + ' uitgevoerd') +
        (result && !privateText(result) ? '\n\n' + result.slice(0, 3000) : '')
      );
    }
    function close() {
      if (owner !== j) return;
      pending?.finish(false);
      owner = undefined;
      changed();
    }
    return { tools: link.tools, context, read, execute, close };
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
