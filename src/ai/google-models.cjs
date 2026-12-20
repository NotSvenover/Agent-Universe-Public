// Text models with positive limits on the connected AI Studio free-tier project.
// Keep stable internal names for existing project preferences, jobs and monthly totals.
const profiles = [
  ['Gemini', 'gemini-3.1-flash-lite', 15, 250000, 500],
  ['Gemini 3.5 Flash-Lite', 'gemini-3.5-flash-lite', 15, 250000, 500],
  ['Gemini 4 Hydrogen', 'gemini-4-hydrogen', 5, 250000, 20],
  ['Gemini 3.8 Flash', 'gemini-3.8-flash', 5, 250000, 20],
  ['Gemini 3.6 Flash', 'gemini-3.6-flash', 5, 250000, 20],
  ['Gemini 3 Flash Preview', 'gemini-3-flash-preview', 5, 250000, 20],
  ['Gemini Helium', 'gemini-helium', 5, 250000, 20],
  ['Gemini 2.5 Flash-Lite', 'gemini-2.5-flash-lite', 5, 250000, 20],
  ['Gemma 4 26B · Google', 'gemma-4-26b-a4b-it', 30, 16000, 14400],
  ['Gemma 4 31B · Google', 'gemma-4-31b-it', 30, 16000, 14400],
].map(([model, id, maxRpm, maxTpm, maxRpd]) => ({ model, id, maxRpm, maxTpm, maxRpd }));
const variants = new Map(profiles.map((x) => [x.model, x.id]));
const names = [...variants.keys()];
const available = (entries) =>
  names.filter((name) =>
    entries.some(
      (x) =>
        x.name === 'models/' + variants.get(name) &&
        x.supportedGenerationMethods?.includes('generateContent'),
    ),
  );
const vision = (m) => variants.has(m) && m.startsWith('Gemini');
function reason({ rpm, tpm, rpd, maxRpm, maxTpm, maxRpd }) {
  if (rpd >= maxRpd) return 'Daglimiet';
  if (rpm >= maxRpm || tpm >= maxTpm) return 'Minuutlimiet';
  return '';
}
async function generate({ model, input, images, key, counters, signal, request = fetch }) {
  const variant = variants.get(model);
  if (!variant || !key) throw Error('Koppel een beschikbaar model in AI-netwerk.');
  if (images.length && !vision(model))
    throw Error('Kies voor deze bijlage een model met beeldondersteuning.');
  const parts = [
    { text: input },
    ...images.map((f) => ({
      inlineData: {
        mimeType: f.endsWith('.png') ? 'image/png' : 'image/jpeg',
        data: require('node:fs').readFileSync(f).toString('base64'),
      },
    })),
  ];
  // Approximate text and image costs locally until Google reports promptTokenCount.
  const estimatedInput = 8 + Math.ceil(Buffer.byteLength(input, 'utf8') / 3) + images.length * 4096;
  const record = counters.beginGemini(model, estimatedInput);
  const res = await request(
    'https://generativelanguage.googleapis.com/v1beta/models/' + variant + ':generateContent',
    {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts }],
        ...(/^gemini-/.test(variant) &&
        /^(Implement this part of a larger Agent Universe request|Independent code review\. Original goal:)/.test(
          input,
        )
          ? { generationConfig: { responseMimeType: 'application/json' } }
          : {}),
      }),
      signal,
    },
  ).catch((e) => {
    if (e.name === 'TimeoutError' || signal?.reason?.name === 'TimeoutError')
      counters.cooldown(model, 408);
    throw e;
  });
  if (!res.ok) {
    counters.cooldown(model, res.status, res.headers?.get?.('retry-after'));
    throw Error('Gemini HTTP ' + res.status);
  }
  const data = await res.json();
  counters.success?.(model);
  record(data.usageMetadata?.promptTokenCount);
  counters.tokens(model, data.usageMetadata?.totalTokenCount);
  const answer = data.candidates?.[0]?.content?.parts
    ?.filter((x) => !x.thought)
    .map((x) => x.text || '')
    .join('')
    .trim();
  if (!answer) throw Error('Geen antwoord van Google');
  return answer;
}
module.exports = { profiles, variants, names, available, vision, generate, reason };
