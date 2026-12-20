import { getLlama, LlamaChatSession } from 'node-llama-cpp';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { once } from 'node:events';
const persistent = !!process.send && process.argv.includes('--reuse');
async function first() {
  if (persistent) return (await once(process, 'message'))[0];
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  return JSON.parse(raw);
}
if (persistent) process.once('disconnect', () => process.exit(0));
const initial = await first();
const key = initial.key;
let cpu = process.argv.includes('--cpu'),
  gpuLayers = 'auto';
if (!cpu)
  try {
    const [free, busy] = execFileSync(
      'nvidia-smi.exe',
      ['--query-gpu=memory.free,utilization.gpu', '--format=csv,noheader,nounits'],
      { encoding: 'utf8', timeout: 3000, windowsHide: true },
    )
      .split(',')
      .map(Number);
    cpu = free < 3900 || busy > 75;
    if (!cpu && free < 6200 && ['mistral', 'deepseek', 'coder7'].includes(key))
      gpuLayers = free < 4700 ? 15 : 19;
  } catch {
    cpu = true;
  }
const llama = await getLlama({ gpu: cpu ? false : 'vulkan', build: 'never', logLevel: 'error' });
const model = await llama.loadModel({
  gpuLayers: cpu ? 0 : gpuLayers,
  modelPath: fileURLToPath(new URL('./models/' + key + '.gguf', import.meta.url)),
});
async function answer({ input, plan }) {
  const threads = Math.max(
    1,
    Math.min(cpu ? 6 : 8, Math.floor(os.availableParallelism() * (cpu ? 0.5 : 0.65))),
  );
  const context = await model.createContext({ contextSize: 8192, threads });
  try {
    const seq = context.getSequence();
    const session = new LlamaChatSession({
      contextSequence: seq,
      ...(!plan || plan === 'brief'
        ? {
            systemPrompt:
              'Volg de opdracht precies. Respecteer taal, lengte en formaat. Bij één gevraagd woord of getal geef je alleen dat woord of getal.',
          }
        : {}),
    });
    const repair = plan === 'studio-repair',
      patch = plan === 'patch',
      brief = plan === 'brief',
      write = plan === 'write',
      interview = plan === 'interview';
    const studio = plan?.type === 'studio-proposal';
    const self = plan === 'self-work' || plan === 'self-review';
    const structured = self || write || interview || repair || studio;
    const str = { type: 'string' },
      num = { type: 'integer' },
      bool = { type: 'boolean' };
    const array = (properties) => ({ type: 'array', items: { type: 'object', properties } });
    const selfSchema = {
      type: 'object',
      properties:
        plan === 'self-work'
          ? {
              read: array({ path: str, line: num }),
              edits: array({ path: str, start: num, end: num, code: str }),
              test: str,
              remaining: str,
            }
          : {
              verified: bool,
              safe: bool,
              missing: str,
              evidence: array({ group: num, assertion: str }),
            },
    };
    const schema = self
      ? selfSchema
      : studio
        ? plan.schema
        : repair
          ? {
              type: 'object',
              properties: {
                patches: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      file: { type: 'integer' },
                      edits: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            from: { type: 'integer' },
                            to: { type: 'integer' },
                            text: { type: 'string' },
                          },
                        },
                      },
                    },
                  },
                },
              },
            }
          : write
            ? {
                type: 'object',
                properties: {
                  files: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        path: { type: 'string' },
                        find: { type: 'string' },
                        replace: { type: 'string' },
                      },
                    },
                  },
                  summary: { type: 'string' },
                },
              }
            : {
                type: 'object',
                properties: { questions: { type: 'array', items: { type: 'string' } } },
              };
    const grammar = structured
      ? await llama.createGrammarForJsonSchema(schema)
      : brief
        ? undefined
        : patch
          ? await llama.createGrammarForJsonSchema({
              type: 'object',
              properties: { find: { type: 'string' }, replace: { type: 'string' } },
            })
          : plan
            ? await llama.createGrammarForJsonSchema({
                type: 'object',
                properties: {
                  research: { type: 'boolean' },
                  design: { type: 'boolean' },
                  complex: { type: 'boolean' },
                  critical: { type: 'boolean' },
                  reason: { type: 'string' },
                  plan: { type: 'string' },
                },
              })
            : undefined;
    const request =
      !self && !patch && input.length > 11500
        ? input.slice(0, 1750) + '\n[...]\n' + input.slice(-9600)
        : input;
    const hint =
      patch || structured || brief ? '' : plan ? ' Houd plan en reden elk onder 20 woorden.' : '';
    const result = await session.prompt(request + hint + (key === 'qwen' ? ' /no_think' : ''), {
      grammar,
      budgets: self || brief || studio ? { thoughtTokens: 40 } : undefined,
      maxTokens: self
        ? plan === 'self-review'
          ? 500
          : 1200
        : studio
          ? 1300
          : repair
            ? 1100
            : write
              ? 2900
              : brief
                ? key === 'deepseek'
                  ? 230
                  : 150
                : patch
                  ? 1800
                  : plan
                    ? 220
                    : key === 'deepseek'
                      ? 1800
                      : 900,
      temperature: 0.1,
    });
    return {
      output: result.replace(/<think>[\s\S]*?(?:<\/think>|$)/g, '').trim(),
      gpu: llama.gpu,
      tokens: seq.tokenMeter.usedInputTokens + seq.tokenMeter.usedOutputTokens,
    };
  } finally {
    await context.dispose();
  }
}
if (persistent) {
  let job = initial;
  while (job) {
    if (job.key !== key) throw Error('Model mismatch');
    const value = await answer(job);
    const next = once(process, 'message');
    process.send(value);
    job = (await next)[0];
  }
} else console.log(JSON.stringify(await answer(initial)));
await model.dispose();
await llama.dispose();
