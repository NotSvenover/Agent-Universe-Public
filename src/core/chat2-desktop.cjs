// Runs in the isolated smoke-test profile only.
module.exports = async function verify(win) {
  const wc = win.webContents;
  const check = (fn) => wc.executeJavaScript('(' + fn.toString() + ')()');
  await check(async () => {
    await load();
    document.querySelector('#uvStart').close();
    const a = jobs[0].id;
    choose(a);
    if (!window.chat2) throw Error('Chat module not initialized');
    const input = document.querySelector('#message');
    input.value = 'Voorbeeldconcept';
    input.dispatchEvent(new Event('input'));
    await action({ op: 'newChat' });
    if (input.value || id === a) throw Error('Draft isolation');
    choose(a);
    if (input.value !== 'Voorbeeldconcept') throw Error('Draft restore');
    const t = job();
    t.empty = false;
    t.task = 'Hoe maak ik een lijst in Python?';
    t.team[0].result =
      'Met **vierkante haken** maak je een lijst.\\n\\n```python\\nkleuren = ["rood", "groen", "blauw"]\\n```\\n\\nGebruik `append()` om een kleur toe te voegen.'.replaceAll(
        '\\n',
        '\n',
      );
    messagesKey = '';
    chatRender();
    if (!document.querySelector('#dialog .snippet')) throw Error('Code block');
    if (document.querySelector('#tabs #wide, #tabs #toAgent, #cxFind')) throw Error('Chat toolbar');
    document.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, key: 'f' }));
    const q = document.querySelector('#cxQuery input');
    q.value = 'vierkante';
    q.dispatchEvent(new Event('input'));
    if (!document.querySelector('.cxHit')) throw Error('Find');
    document.querySelector('#cxClose').click();
    t.state = 'Bezig';
    render();
    const visible = (s) => !!document.querySelector(s)?.getClientRects().length;
    if (!visible('#tabs #pause') || !visible('#tabs #chatStop') || visible('#resume')) throw Error('Active controls');
    openNetwork();
    document.querySelector('#toAgent').click();
    if (!visible('#netAgents #monitor') || document.querySelector('#monitor #resume, #monitor #stop')) throw Error('Agent panel');
    document.querySelector('#netAgentMemory').click();
    if (document.querySelector('#dash').open || document.querySelector('#amPanelTitle').textContent !== 'Agents') throw Error('Agent memory link');
    document.querySelector('[data-am="close"]').click();
    t.state = 'Gepauzeerd';
    render();
    if (!visible('#resume') || !visible('#chatStop') || visible('#pause')) throw Error('Paused controls');
    t.state = 'Bezig';
    t.updateProgress = { checked: 7, items: 24 };
    if (
      !window.chat2.showStatus('Hoever ben je?') ||
      !document.querySelector('#chatNotice').textContent.includes('17 open')
    )
      throw Error('Progress');
    t.state = 'Klaar';
    delete t.updateProgress;
    const sample = Array.from({ length: 400 }, (_, i) => ({
      ...t,
      id: 'mock' + i,
      rootId: a,
      task: 'Test ' + i,
    }));
    const initial = jobs;
    jobs = [...sample, ...jobs];
    id = sample[0].id;
    messagesKey = '';
    chatRender();
    if (document.querySelectorAll('#dialog .mine').length !== 36) throw Error('History cap');
    document.querySelector('#cxEarlier').click();
    if (document.querySelectorAll('#dialog .mine').length !== 72) throw Error('History paging');
    const view = document.querySelector('#dialog');
    view.scrollTop = 150;
    messagesKey = '';
    chatRender();
    if (Math.abs(view.scrollTop - 150) > 3) throw Error('Scroll position lost');
    jobs = initial;
    choose(a);
    document.querySelector('#cxFocus').click();
    if (!document.body.classList.contains('cxFocus')) throw Error('Focus mode');
    document.querySelector('#wide').click();
  });
  for (const width of [1440, 1024, 810]) {
    win.setContentSize(width, width === 810 ? 640 : 860);
    await new Promise((resolve) => setTimeout(resolve, 300));
    for (const layout of ['split', 'full']) {
      const sizes = await check(() => {
        document.querySelector('#uvStart').close();
        const el = (s) => document.querySelector(s);
        const sizes = ['#dialog', '#message', '#composer', '#sendChat', '#cxMore'].map((s) => {
          const r = el(s).getBoundingClientRect();
          return [
            s,
            Math.round(r.width),
            Math.round(r.height),
            Math.round(r.bottom),
            Math.round(r.right),
          ];
        });
        if (
          sizes.some(
            ([s, w, h, b, r]) => w < 1 || h < 1 || b > innerHeight + 1 || r > innerWidth + 1,
          )
        )
          throw Error(JSON.stringify(sizes));
        return sizes;
      });
      if (layout === 'full' && sizes[0][1] < width * 0.68)
        throw Error('Full chat too narrow ' + JSON.stringify(sizes));
      await new Promise((resolve) => setTimeout(resolve, 450));
      const snap = await wc.capturePage();
      require('fs').writeFileSync(
        require('path').join(
          require('os').tmpdir(),
          'universe-chat-test-' + width + '-' + layout + '.png',
        ),
        snap.toPNG(),
      );
      await check(() => document.querySelector('#wide').click());
      await new Promise((resolve) => setTimeout(resolve, 160));
    }
  }
};
