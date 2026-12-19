(() => {
  const find = (selector) => document.querySelector(selector);
  const icon = (path) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
  const rail = find('#atlasRail');
  if (!rail || find('#uvMenu')) return;

  // Dezelfde schakelaar werkt ook voor een nieuw paneel dat je later toevoegt.
  function toggle(id, name, target, before, owner, style, svg, start = true) {
    if (!target || !before || !owner) return;
    target.id ||= id + 'Paneel';
    const button = document.createElement('button');
    button.id = id;
    button.type = 'button';
    button.className = 'uvToggle';
    button.setAttribute('aria-controls', target.id);
    button.innerHTML = icon(svg) + '<span>' + name + '</span>';
    before.before(button);
    const key = 'universe.panel.' + id;
    let open = start;
    try {
      const saved = localStorage.getItem(key);
      if (saved !== null) open = saved === '1';
    } catch {}
    function paint() {
      owner.classList.toggle(style, !open);
      button.title = name + (open ? ' inklappen' : ' uitklappen');
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-expanded', String(open));
      window.dispatchEvent(new Event('resize'));
    }
    button.onclick = (event) => {
      event.stopPropagation();
      open = !open;
      try {
        localStorage.setItem(key, open ? '1' : '0');
      } catch {}
      paint();
    };
    paint();
    return button;
  }
  toggle(
    'uvMenu',
    'Menu',
    rail,
    rail.firstElementChild,
    document.body,
    'uvCompact',
    'M3 5h18M3 12h18M3 19h18',
    window.innerWidth > 1260,
  );
  toggle(
    'uvLegend',
    'Agentlijst',
    find('.amLegend'),
    find('#amLearn'),
    find('#atlasShell'),
    'uvHideLegend',
    'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  );
  toggle(
    'uvShapes',
    'Vormen',
    find('.amForms'),
    find('.amForms'),
    find('.amFloor'),
    'uvHideShapes',
    'M12 2 3 7l9 5 9-5-9-5ZM3 12l9 5 9-5M3 17l9 5 9-5',
  );
  toggle(
    'uvFiles',
    'Bestandenlijst',
    find('#sourceDesk .sdSide'),
    find('#sdLink'),
    find('#sourceDesk'),
    'uvFilesClosed',
    'M3 4h18v16H3ZM9 4v16',
  );
  toggle(
    'uvMap',
    'Netwerkkaart',
    find('#netMapBox'),
    find('#netRefresh'),
    find('#dash'),
    'uvMapClosed',
    'M12 3 3 12l9 9 9-9-9-9ZM3 12h18M12 3v18',
  );
})();
