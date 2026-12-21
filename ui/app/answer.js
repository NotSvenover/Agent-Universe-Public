// Format only explicitly supported markup. Never inject model HTML.
function chatMarkup(value) {
  const encode = (s) =>
    String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  const inline = (s) =>
    s
      .split(/(\x60[^\x60\n]+\x60|\[[^\]\n]{1,250}\]\(https:\/\/[^\s)]+\)|\*\*[^*\n]+\*\*)/g)
      .map((part, i) => {
        if (!(i % 2)) return encode(part);
        if (part.startsWith('\x60')) return '<code>' + encode(part.slice(1, -1)) + '</code>';
        if (part.startsWith('**')) return '<strong>' + encode(part.slice(2, -2)) + '</strong>';
        const n = part.indexOf('](');
        try {
          const link = new URL(part.slice(n + 2, -1));
          if (link.protocol === 'https:' && !link.username && !link.password)
            return (
              '<a rel="noopener noreferrer" target="_blank" href="' +
              encode(link.href) +
              '">' +
              encode(part.slice(1, n)) +
              '</a>'
            );
        } catch {}
        return encode(part);
      })
      .join('');
  const rows = String(value).replace(/\r\n?/g, '\n').split('\n'),
    out = [];
  const cells = (line) =>
    line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((v) => inline(v.trim()));
  for (let i = 0; i < rows.length; i++) {
    let line = rows[i];
    if (!line.trim()) continue;
    if (/^\s*\x60{3}/.test(line)) {
      const lang = line.trim().slice(3, 35),
        block = [];
      while (++i < rows.length && !/^\s*\x60{3}/.test(rows[i])) block.push(rows[i]);
      const code = encode(block.join('\n')).replace(
        /\b(const|let|var|class|function|def|async|await|return|if|then|else|end|local|import|from|true|false|null|for|while|new)\b/g,
        '<b>$1</b>',
      );
      let html =
        '<div class="snippet"><header>' +
        encode(lang || 'Code') +
        '<button data-code>Kopieer code</button></header><pre><code>' +
        code +
        '</code></pre></div>';
      out.push(
        block.length > 20
          ? '<details><summary>Code · ' + block.length + ' regels</summary>' + html + '</details>'
          : html,
      );
      continue;
    }
    if (line.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*\|[\s:|-]+$/.test(rows[i + 1] || '')) {
      let table =
        '<div class="tableScroll"><table><thead><tr><th>' +
        cells(line).join('</th><th>') +
        '</th></tr></thead><tbody>';
      i++;
      while (rows[i + 1]?.includes('|'))
        table += '<tr><td>' + cells(rows[++i]).join('</td><td>') + '</td></tr>';
      out.push(table + '</tbody></table></div>');
      continue;
    }
    const head = line.match(/^(#{1,5})\s+(.+)/);
    if (head) {
      const h = 'h' + Math.min(5, head[1].length + 1);
      out.push('<' + h + '>' + inline(head[2]) + '</' + h + '>');
      continue;
    }
    const list = line.match(/^\s*([-*+]|\d+\.)\s+/);
    if (list) {
      const tag = list[1].endsWith('.') ? 'ol' : 'ul',
        re = tag === 'ol' ? /^\s*\d+\.\s+/ : /^\s*[-*+]\s+/;
      let html = '<' + tag + '>';
      do {
        html += '<li>' + inline(rows[i].replace(re, '')) + '</li>';
        i++;
      } while (re.test(rows[i] || ''));
      i--;
      out.push(html + '</' + tag + '>');
      continue;
    }
    out.push(
      line.startsWith('> ')
        ? '<blockquote>' + inline(line.slice(2)) + '</blockquote>'
        : '<p>' + inline(line) + '</p>',
    );
  }
  return out.join('');
}
if (typeof module !== 'undefined') module.exports = chatMarkup;
