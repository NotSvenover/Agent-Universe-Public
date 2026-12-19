// An incomplete request becomes a pending chat turn, before any provider sees it.
const { privateText } = require('../projects/project-files.cjs');
const waiting = 'Wacht op jou';
function questions(j, settings = {}) {
  const input = String(j.task || '').trim(),
    t = input.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
  const explicit =
    j.interviewRequested || settings.interview === 'always' || /^\/interview(?:\s|$)/i.test(t);
  if (j.interview?.answered || j.canva || /^\/onthoud\b/i.test(t)) return [];
  const hasInput = !!(j.media?.length || j.files?.length);
  const hasFile = hasInput || /\.[a-z0-9]{1,6}\b/i.test(t);
  const short = t.split(' ').length <= 10;
  const ambiguous =
    /^(?:(?:kun|kan|wil|zou) (?:je|jij) |(?:hey|hoi|hallo|ok[eé]?|ja|even|effe|graag|please|nou|yo)[, ]+)*(?:maak|maak het|maak dit|maak hem|maak dat|maak alles|doe|doe het|doe dat|fix|fixen|fix het|fix hem|fix dit|fix dat|verbeter|verbeter dit|verbeter het|pas aan|pas dit aan|help|dit|dat|zoiets|beter|nog beter|ga verder|regel het|doe maar|change it|fix it|make it better|verander het)(?:\s+(?:even|effe|nou|beter|mooier|anders|goed|snel|dan|gewoon|ook|maar|eens|alsjeblieft|nu|weer|voor mij))*[.!? ]*$/i.test(
      t,
    );
  const vague =
    (ambiguous ||
      /^(?:(?:het|hij|die|dit|dat) (?:werkt|doet het|gaat|lukt|kan) (?:nog steeds |weer |echt )?(?:niet|fout|mis)|ik wil (?:dit|dat|zoiets|het anders)|help me)[?.! ]*$/i.test(
        t,
      )) &&
    !hasFile;
  const bug =
    /\b(werkt.{0,18}niet|doet het niet|error|crash\w*|kapot|bug|foutmelding|loopt vast|haper\w*|broken|doesn.t work)\b/i.test(
      t,
    );
  const visual =
    /\b(mooier|betere stijl|mooie? layout|beetje anders|prachtig|strakker|lelijk|modernere?|mooier maken|anders uit(?:zien)?)\b/i.test(
      t,
    );
  const newBuild =
    /\b(?:bouw|bouwen|maak|maken|ontwikkel|ontwerp|wil|create|build|design)\b/.test(t) &&
    !/\b(hoe|welke|waarom|uitleg|voorbeeld|vertel|adviseer|tips|wat|kan ik)\b/.test(t.slice(0, 20));
  const game = newBuild && /\b(game|spel|spelletje|videogame)\b/.test(t);
  const app = newBuild && /\b(app|applicatie|website|site|programma|tool|systeem)\b/.test(t);
  const unclearSpeech =
    /\b(onverstaanbaar|verkeerd verstaan|weet niet hoe (?:het|dat) heet|ik bedoel eigenlijk|wat was het ook weer|of zoiets|ofzoiets)\b/i.test(
      t,
    ) ||
    /(?:[\u3400-\u9fff\u0600-\u06ff\u0980-\u09ff]{1,18}).{0,80}\b(ik|wil|dat|maak|mijn|moet|het)\b/u.test(
      t,
    );
  // A long brief can contain independent keep/remove instructions for different
  // objects. Avoid turning two unrelated sentences into a blocking interview.
  const conflicting =
    /\b(?:verwijder|overschrijf|wis|delete)\b(?!\s+(?:geen|niks|niets|nooit)\b)[^.!?\n]{0,160}\b(?:bewaar|behoud|niet verwijderen|keep|laten staan)\b/i.test(
      input,
    );
  const choices = [];
  const add = (id, label, prompt, options = []) => {
    if (choices.length < 3 && !choices.some((q) => q.id === id))
      choices.push({ id, label, prompt, options });
  };
  if (unclearSpeech)
    add(
      'meaning',
      'Bedoeling',
      'Welk stukje heeft de spraakinvoer verkeerd begrepen en wat bedoelde je daarmee?',
    );
  if (conflicting) add('keep', 'Behouden', 'Wat moet precies blijven staan en wat mag veranderen?');
  if (vague || (explicit && !t.replace(/^\/interview\b/i, '').trim()))
    add('subject', 'Onderdeel', 'Over welk onderdeel, bestand of scherm gaat het precies?');
  if (
    game &&
    !/\b(platformer|shooter|puzzel|race|rpg|racing|sport|sandbox|strategy|strategie|actie|simulatie|survival|tycoon|clicker|idle|horror)\b/.test(
      t,
    ) &&
    t.length < 145
  )
    add('play', 'Spelidee', 'Wat doet de speler en hoe kan die winnen?', [
      'Een platformer met levels',
      'Een racespel tegen de klok',
      'Een tycoon met upgrades',
    ]);
  if (app && short && !hasInput && !/\b(voor|waarmee|waarin|die|met)\b/.test(t))
    add('purpose', 'Doel', 'Voor wie is dit en wat moet die persoon ermee kunnen doen?');
  if (
    (game || app) &&
    !j.studio &&
    (choices.length || explicit) &&
    !/\b(web|browser|telefoon|mobiel|laptop|mac|pc|ios|windows|android|html|godot|unity|roblox)\b/.test(
      t,
    )
  )
    add('platform', 'Platform', 'Waar wil je het kunnen gebruiken?', [
      'Browser',
      'Windows',
      'Mobiel',
      'Computer en mobiel',
    ]);
  if (
    bug &&
    (short || vague || explicit) &&
    !hasFile &&
    !/\b(bij|tijdens|wanneer|zodra|door|na het|http \d+)\b/.test(t)
  )
    add('reproduce', 'Probleem', 'Wat doe je vlak voordat het misgaat en wat zie je dan?');
  if (
    visual &&
    (short || explicit) &&
    !hasInput &&
    !/\b(zwart|donker|blauw|kleuren|font|stijl van|zoals|afstand|kleiner|groter|lettertype|minimalistisch)\b/.test(
      t,
    )
  )
    add('style', 'Stijl', 'Welke uitstraling of verandering heb je voor ogen?', [
      'Rustig en minimalistisch',
      'Donker en technisch',
      'Kleurrijk en speels',
    ]);
  if (
    choices.length &&
    j.project &&
    !j.edit &&
    !j.explicitAsk &&
    (vague || bug || visual || newBuild)
  )
    add('intent', 'Actie', 'Wat wil je dat ik doe?', [
      'Alleen advies geven',
      'Meteen bestanden aanpassen',
    ]);
  if (vague && !bug && !visual && !unclearSpeech)
    add('result', 'Resultaat', 'Wat moet er na de aanpassing anders zijn?');
  if (explicit) {
    if (!choices.length)
      add(
        'result',
        'Resultaat',
        j.edit
          ? 'Wat moet er na deze wijziging precies werken?'
          : 'Welk resultaat zou voor jou het nuttigst zijn?',
      );
    if (!choices.some((q) => q.id === 'keep'))
      add(
        'limits',
        'Randvoorwaarden',
        j.edit
          ? 'Wat moet ik behouden of waar moet ik rekening mee houden?'
          : 'Waar moet ik rekening mee houden in het antwoord?',
        ['Geen extra eisen', 'Zo kort mogelijk', 'Met een concreet voorbeeld'],
      );
    if (j.edit)
      add('check', 'Controle', 'Hoe wil je dat ik controleer of het gelukt is?', [
        'Bestaande tests',
        'Controleer de belangrijkste gebruikersstappen',
        'Test ook de randgevallen',
      ]);
  }
  return choices;
}
function prepare(j, prefs) {
  const list = questions(j, prefs);
  if (!list.length) return false;
  j.state = waiting;
  j.interview = { questions: list, original: j.task.replace(/^\/interview\b\s*/i, '').trim() };
  j.team = [
    { name: 'Intake', role: 'Verduidelijking', state: 'Wacht', stage: 0, model: 'Universe' },
  ];
  return true;
}
function answer(j, values, approved, prefs) {
  if (
    !j ||
    j.state !== waiting ||
    !j.interview ||
    j.interview.answered ||
    !values ||
    typeof values !== 'object'
  )
    throw Error('Dit interview staat niet meer open.');
  const answers = [];
  let edit = j.edit;
  for (const q of j.interview.questions) {
    const v = values[q.id];
    if (typeof v !== 'string' || !v.trim() || v.length > 1500 || privateText(v))
      throw Error('Beantwoord alle vragen zonder inloggegevens.');
    if (q.id === 'intent') {
      if (!q.options.includes(v)) throw Error('Kies advies of bewerken.');
      edit = v === q.options[1];
    }
    answers.push({ label: q.label, value: v.trim() });
  }
  if (
    edit &&
    (!j.project || prefs.access === 'read' || (prefs.access === 'ask' && !approved && !j.approved))
  )
    throw Error('Controleer de toestemming voor projectbestanden.');
  const task = [
    j.interview.original,
    'Aanvulling van de gebruiker',
    ...answers.map((r) => r.label + ' — ' + r.value),
  ]
    .filter(Boolean)
    .join('\n');
  if (task.length > 60000) throw Error('De opdracht met aanvullingen is te lang.');
  return {
    ...j,
    task,
    edit,
    approved: approved === true || j.approved,
    interview: { ...j.interview, answers, answered: true },
    state: 'Wacht',
  };
}
module.exports = { waiting, questions, prepare, answer };
