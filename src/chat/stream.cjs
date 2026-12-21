// Ollama sends one JSON object per line. Only response fields are public.
async function readReply(response, publish) {
  if (!response.ok) throw Error('Het lokale model is niet beschikbaar (' + response.status + ').');
  const decoder = new TextDecoder();
  let pending = '',
    output = '',
    done = false,
    last = 0,
    usage;
  function accept(line) {
    if (!line.trim()) return;
    const event = JSON.parse(line);
    if (event.error || done) throw Error('Het lokale antwoord is onderbroken.');
    if (typeof event.response === 'string') output += event.response;
    if (output.length > 1000000) throw Error('Het lokale antwoord is te lang.');
    if (event.done === true) {
      done = true;
      usage = event;
    }
    const now = Date.now();
    if (output && (done || now - last >= 400)) {
      last = now;
      publish(output);
    }
  }
  for await (const bytes of response.body) {
    pending += decoder.decode(bytes, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop();
    for (const line of lines) accept(line);
    if (pending.length > 2000000) throw Error('Ongeldig antwoord van lokaal model.');
  }
  accept(pending + decoder.decode());
  if (!done) throw Error('De verbinding viel weg voordat het antwoord klaar was.');
  return {
    response: output,
    prompt_eval_count: usage.prompt_eval_count,
    eval_count: usage.eval_count,
  };
}
module.exports = readReply;
