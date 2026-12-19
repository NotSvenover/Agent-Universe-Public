// Distinguish an explicit failure reported by Studio from a lost reply. Only
// a verified command diagnostic can be used to plan a different next action.
const { privateText } = require('./project-files.cjs');

function commandError(report, code) {
  const match = String(report).match(
    /\bAssistantCommand:(\d{1,6}):\s*attempt to index nil with ['"]([A-Za-z_]\w{0,47})['"]/i,
  );
  if (!match) return null;
  const line = Number(match[1]);
  const key = match[2];
  const msg =
    'Studio · bouwopdracht, regel ' +
    line +
    '. Het object voor “' +
    key +
    '” ontbreekt. Een deel van de opdracht kan al zijn uitgevoerd.';
  const error = new Error(msg);
  const rows = typeof code === 'string' ? code.split(/\r?\n/) : [];
  if (
    line < 1 ||
    line > rows.length ||
    privateText(code) ||
    /\b(?:password|wachtwoord|credential|secret|api[_ -]?key|token)\s*[:=]/i.test(code)
  )
    return error;
  // Do not guess which identifier is missing. A function can return nil too.
  const source = rows
    .slice(Math.max(0, line - 5), line + 1)
    .map((text, index) => Math.max(1, line - 4) + index + '|' + text.trim().slice(0, 165))
    .join('\n');
  if (!privateText(source))
    Object.defineProperty(error, 'commandFault', { value: { line, key, source } });
  return error;
}

module.exports = { commandError };
