// Compare short facts, preserving numeric values and negation.
function signature(text) {
  const words =
    text
      .normalize('NFKC')
      .toLowerCase()
      .match(/[\p{L}\d]+/gu) || [];
  const critical = words
    .filter((w) => /^(?:not|no|never|without|geen|niet|nooit|zonder|\d+)$/.test(w))
    .join(' ');
  return { plain: words.join(' '), critical, words: new Set(words) };
}
function duplicate(facts, key, text) {
  const a = signature(text);
  return facts.some((f) => {
    if (f.key === key) return false;
    const b = signature(f.text);
    if (a.plain === b.plain) return true;
    if (a.critical !== b.critical || Math.min(a.words.size, b.words.size) < 9) return false;
    let common = 0;
    for (const word of a.words) if (b.words.has(word)) common++;
    return common / (a.words.size + b.words.size - common) >= 0.87;
  });
}
module.exports = { duplicate };
