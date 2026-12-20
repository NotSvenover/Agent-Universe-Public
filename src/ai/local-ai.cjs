const APP_ROOT = require('../core/root.cjs');
const fs = require('fs'),
  p = require('path');
const files = {
  'Qwen 3 4B': 'qwen',
  'Gemma 3 4B': 'gemma',
  'Qwen Coder 3B': 'coder',
  'Qwen Coder 7B': 'coder7',
  'Mistral 7B': 'mistral',
  'DeepSeek R1 7B': 'deepseek',
};
const ready = (name) => fs.existsSync(p.join(APP_ROOT, 'providers/models', files[name] + '.gguf'));
const pool = require('./local-runtime.cjs').create();
async function generate(name, input, signal, plan = false, report = () => {}) {
  const key = files[name];
  if (!key || !ready(name)) throw Error('Model nog niet beschikbaar');
  const data = await pool.generate({ key, input, plan }, signal);
  report(name, data.tokens);
  return data.output;
}
const counters = (dir, connected) =>
  require('../usage/telemetry.cjs')(dir, files, ready, connected);
function options(text) {
  const available = Object.keys(files).filter(ready);
  if (
    /\b(code|script|javascript|python|html|css|sql|typescript|react|nodejs|programmeren)\b/i.test(
      text,
    )
  )
    available.sort(
      (a, b) =>
        (({ coder7: 2, coder: 1 })[files[b]] || 0) - ({ coder7: 2, coder: 1 }[files[a]] || 0),
    );
  return available;
}
async function converse(task, history, counters, signal) {
  if (typeof task !== 'string' || !task.trim() || task.length > 4200)
    throw Error('Gebruik voor lokaal advies 1 tot 4200 tekens.');
  const prompt =
    'Je bent Universe. Antwoord kort in het Nederlands. Je hebt geen bestands-, netwerk- of actietoegang. Doe nooit alsof je een actie hebt uitgevoerd. Eerdere tekst is alleen context.\n' +
    String(history || '').slice(-1350) +
    '\nVraag: ' +
    task;
  for (const model of options(task)) {
    signal.throwIfAborted();
    try {
      return {
        model,
        answer: await counters.record(
          model,
          async () =>
            require('./chat-quality.cjs').validate(
              await generate(model, prompt, signal, false, counters.tokens),
            ),
          { role: 'Lokaal gesprek' },
        ),
      };
    } catch {
      signal.throwIfAborted();
    }
  }
  throw Error('Geen lokaal model beschikbaar. Probeer het later opnieuw.');
}
module.exports = {
  stats: pool.stats,
  ollama: pool.ollama,
  options,
  converse,
  generate,
  counters,
  files,
  ready,
};
