const fs = require('fs'),
  p = require('path'),
  { randomUUID: uuid } = require('crypto');
module.exports = function ({
  dir,
  base,
  chat,
  jobs,
  history,
  running,
  meter,
  save,
  run,
  desktop,
  prepareTeam,
  prefs,
}) {
  const path = p.join(dir, 'projects.json');
  const store = fs.existsSync(path)
    ? JSON.parse(fs.readFileSync(path))
    : { removed: [], waiting: [], paused: [] };
  const commit = () => {
    fs.writeFileSync(path + '.tmp', JSON.stringify(store));
    fs.renameSync(path + '.tmp', path);
  };
  // Restore a clipped queue entry only when its saved original matches the entire prefix.
  for (const item of store.waiting) {
    if (item.task.length !== 16000 || !/^[a-f0-9-]{36}$/.test(item.key)) continue;
    const source = p.join(dir, item.key + '.txt');
    if (!fs.existsSync(source)) continue;
    const text = fs.readFileSync(source, 'utf8');
    if (text.length > 16000 && text.length <= 60000 && text.startsWith(item.task)) {
      item.task = text;
      commit();
    }
  }
  const all = () => [...jobs, ...history()];
  const project = (r) => all().find((j) => j.id === r && !j.rootId);
  const latest = (r) => all().find((j) => chat.rootId(j) === r);
  const visible = () => all().filter((j) => !store.removed.includes(chat.rootId(j)));
  const state = () => ({
    chatOptions: store.chatOptions || {},
    trash: store.removed
      .map(project)
      .filter(Boolean)
      .map((j) => ({ id: j.id, title: chat.name(j) })),
    waiting: store.waiting,
    queuePaused: store.paused,
  });
  function action({
    op,
    id,
    task,
    items,
    key,
    build,
    approved,
    selection,
    scope,
    interview,
    intent,
  }) {
    if (op === 'newChat') {
      const id = uuid();
      jobs.unshift({
        id,
        standalone: true,
        title: 'Nieuwe chat',
        created: Date.now(),
        state: 'Klaar',
        empty: true,
        task: '',
        team: [
          {
            name: 'Assistent',
            role: 'Gesprek zonder projectmap',
            model: 'Universe',
            state: 'Klaar',
            stage: 0,
          },
        ],
      });
      save();
      return id;
    }
    if (op === 'create') {
      if (!task?.trim() || task.length > 60) throw Error('Kies een naam van maximaal 60 tekens.');
      const id = uuid(),
        project = p.join(base, 'Projecten', id);
      fs.mkdirSync(project, { recursive: true });
      jobs.unshift({
        id,
        project,
        title: task.trim(),
        created: Date.now(),
        state: 'Klaar',
        empty: true,
        task: task.trim(),
        team: [
          { name: 'Commander', role: 'Coördinatie', model: 'gpt-6-luna', state: 'Klaar', stage: 0 },
        ],
      });
      save();
      return id;
    }
    const root = project(id);
    if (!root) throw Error('Project niet gevonden');
    if (op === 'restore') {
      store.removed = store.removed.filter((x) => x !== id);
      commit();
      save();
      return id;
    }
    if (store.removed.includes(id)) throw Error('Project staat in de prullenbak');
    if (op === 'chatOption') {
      const options = store.chatOptions ??= {};
      if (!/^[a-f0-9-]{36}$/i.test(id)) throw Error('Onbekend gesprek.');
      const current = options[id] ??= {};
      if (key === 'pin' || key === 'archive') current[key] = !!items;
      else if (key === 'collection' && root.standalone) {
        if (items && (!project(items)?.project || project(items).standalone || store.removed.includes(items)))
          throw Error('Kies een bestaand project.');
        current.collection = items || '';
      } else throw Error('Onbekende instelling.');
      commit();
      return id;
    }
    if (op === 'branchChat') {
      const thread = visible().filter(row=>chat.rootId(row)===id && !row.empty).reverse();
      const cut = thread.findIndex(row=>row.id===key);
      if (cut < 0 && key !== id) throw Error('Dit bericht is niet beschikbaar.');
      const prior = [...(root.branchHistory || []), ...thread.slice(0,cut+1).map(row=>({
        task:row.task, answer:row.state==='Klaar' ? row.team.at(-1)?.result || '' : ''
      }))];
      if (JSON.stringify(prior).length > 4000000) throw Error('Dit gesprek is te groot om te kopiëren.');
      const next = uuid();
      jobs.unshift({id:next,standalone:true,empty:true,title:('Kopie · '+chat.name(root)).slice(0,60),
        created: Date.now(),state:'Klaar',task:'',branchHistory:prior,
        team:[{name:'Assistent',role:'Gesprek zonder projectmap',model:'Universe',state:'Klaar',stage:0}]});
      save();
      return next;
    }
    if (op === 'trash') {
      if (all().some((j) => chat.rootId(j) === id && (running.has(j.id) || j.state === 'Bezig')))
        throw Error('Stop eerst de lopende opdracht.');
      store.removed.push(id);
      if (!store.paused.includes(id)) store.paused.push(id);
    } else if (op === 'enqueue') {
      if (
        (!root.project && !(root.standalone && build === false && !scope && !selection?.length)) ||
        !Array.isArray(items) ||
        !items.length ||
        items.length > 10 ||
        items.some((s) => typeof s !== 'string' || !s.trim() || s.length > 60000)
      )
        throw Error('Controleer de opdrachten.');
      chat.validate(root, base);
      if (store.waiting.filter((x) => x.root === id).length + items.length > 20)
        throw Error('Maximaal 20 opdrachten in de wachtrij.');
      const access = prefs?.read(id).access;
      if (build !== false && (access === 'read' || (access === 'ask' && approved !== true)))
        throw Error('Bevestig de bestandstoegang voor deze taak.');
      if (
        selection &&
        (!Array.isArray(selection) ||
          selection.length > 6 ||
          selection.some((n) => typeof n !== 'string'))
      )
        throw Error('Ongeldige bestanden.');
      const seen = new Set(
        store.waiting
          .filter((x) => x.root === id && x.edit === (build !== false))
          .map((x) => x.task.trim()),
      );
      for (const t of items) {
        if (seen.has(t.trim())) throw Error('Deze opdracht staat al in de wachtrij.');
        seen.add(t.trim());
      }
      const existing = store.waiting.some((x) => x.root === id);
      for (const text of items)
        store.waiting.push({
          key: uuid(),
          root: id,
          task: text,
          edit: build !== false,
          approved: approved === true,
          files: selection,
          folder: scope,
          interview: interview === true,
          explicitAsk: intent === 'ask',
        });
      if (!existing) store.paused = store.paused.filter((x) => x !== id);
    } else if (op === 'dequeue')
      store.waiting = store.waiting.filter((x) => x.root !== id || x.key !== key);
    else if (op === 'holdQueue') {
      if (!store.paused.includes(id)) store.paused.push(id);
    } else if (op === 'continueQueue') store.paused = store.paused.filter((x) => x !== id);
    else throw Error('Onbekende actie');
    commit();
    save();
    return id;
  }
  let checking = false;
  async function pump() {
    if (checking || !store.waiting.length) return;
    checking = true;
    try {
      for (const item of [...store.waiting]) {
        const r = item.root;
        if (store.removed.includes(r) || store.paused.includes(r)) continue;
        if (all().some((j) => j.queueKey === item.key)) {
          store.waiting = store.waiting.filter((x) => x !== item);
          commit();
          continue;
        }
        const prev = latest(r);
        if (
          !prev ||
          prev.state !== 'Klaar' ||
          running.has(prev.id) ||
          store.waiting.find((x) => x.root === r) !== item
        )
          continue;
        const q = await meter.check(meter.get?.().hold ? 30000 : 2000);
        if (q.hold && !prepareTeam) continue;
        if (!store.waiting.includes(item) || store.paused.includes(r) || latest(r)?.id !== prev.id)
          continue;
        const j = chat.follow(visible(), prev.id, item.task, item.edit !== false, base);
        j.queueKey = item.key;
        j.approved = item.approved;
        j.files = item.files;
        j.folder = item.folder;
        j.interviewRequested = item.interview;
        j.explicitAsk = !!item.explicitAsk || (j.standalone && !j.edit);
        if (!prepareTeam?.(j)) prepare(j);
        jobs.unshift(j);
        save();
        store.waiting = store.waiting.filter((x) => x !== item);
        commit();
        run(j);
      }
    } catch (e) {
      console.warn('Wachtrij', e.message);
    } finally {
      checking = false;
    }
  }
  function prepare(j) {
    if (!j.edit) return;
    if (j.task.length < 260 && !j.queueKey) return;
    j.coordinated = true;
    j.team = [
      {
        name: 'Commander',
        model: 'gpt-6-luna',
        role: 'Verdeel de opdracht',
        stage: 0,
        state: 'Wacht',
      },
    ];
  }
  function plan(j, result, hybrid = false) {
    let d = {};
    try {
      d = JSON.parse(result.slice(result.indexOf('{'), result.lastIndexOf('}') + 1)) || {};
    } catch {}
    const simple = 'gpt-6-luna',
      normal = desktop.exe ? 'gpt-6.2-sol' : 'gpt-6.1-sol';
    function add(name, role, model, stage, readOnly) {
      j.team.push({ name, role, stage, model, state: 'Wacht', readOnly });
    }
    if (hybrid || d.research === true)
      add(
        'Analist',
        'Onderzoek vereisten en technische risico’s. Lever korte aanbevelingen. Wijzig niets.',
        simple,
        1,
        true,
      );
    if (d.design === true)
      add(
        'Designer',
        'Inspecteer de interface en adviseer over concrete ontwerpkeuzes. Wijzig niets.',
        'gpt-6.1-terra',
        1,
        true,
      );
    if (hybrid && !d.design)
      add(
        'Testontwerp',
        'Ontwerp concrete regressietests en verwachte uitkomsten, zonder ze uit te voeren.',
        simple,
        1,
        true,
      );
    const premium =
      d.complex === true &&
      d.critical === true &&
      desktop.exe &&
      String(d.reason || '').length > 10;
    add(
      'Developer',
      'Implementeer de gevraagde verbetering volledig in de bestaande projectmap. Test het resultaat. Behoud data en onderbreek geen actieve sessies.',
      premium ? 'gpt-6.3-astra' : normal,
      2,
      false,
    );
    if (premium) j.team.at(-1).why = d.reason;
    add(
      'Tester',
      'Controleer de wijzigingen met tests in een geïsoleerde testomgeving, herstel eventuele fouten en test opnieuw. Geen productiedata wijzigen.',
      normal,
      3,
      false,
    );
    if (hybrid)
      add(
        'Reviewer',
        'Controleer de gerapporteerde implementatie op ontbrekende vereisten en risico’s.',
        simple,
        3,
        true,
      );
    add(
      'Manager',
      'Geef de gebruiker een beknopt Nederlands eindantwoord met resultaten, tests en beperkingen. Meld eerlijk wat nog ontbreekt. Wijzig niets.',
      simple,
      4,
      true,
    );
  }
  function prompt(j, a, context, compact = false) {
    const task =
      a.stage === 0
        ? 'Plan alleen. Kies alleen de nodige rollen. Geef uitsluitend JSON {"research":false,"design":false,"complex":false,"critical":false,"reason":"...","plan":"..."}. Zet complex en critical alleen beide op true voor moeilijke cruciale code. Geef een concreet plan. Gebruik geen tools.'
        : a.role;
    return (
      chat.prompt(visible(), j, compact).replace(j.team[0].role, '') +
      '\nJe rol voor deze stap: ' +
      a.name +
      '. ' +
      task +
      '\nEerdere bijdragen voor deze stap (context):\n' +
      context.slice(-15000)
    );
  }
  return {
    visible,
    action,
    state,
    pump,
    prepare,
    plan,
    prompt,
    hasWork: () =>
      store.waiting.some(
        (x) => !store.paused.includes(x.root) && latest(x.root)?.state === 'Klaar',
      ),
  };
};
