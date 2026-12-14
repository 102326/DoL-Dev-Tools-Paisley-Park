// One case. The preview keeps it in memory, the Mod uses its own story variable.
(() => {
  'use strict';
  const clues = {
    left: ['查看 17 号伞', '17 号的伞柄缠着黄线。撑开伞，内侧用蓝墨水画着一只燕子。'],
    right: ['查看 18 号伞', '18 号的伞柄也缠着黄线。内侧画着一只燕子，左翼有一块歪歪扭扭的补丁。'],
    ask: ['再问一句', '“我小时候画的燕子，后来被树枝刮破了。妈妈给它缝了一片翅膀。她针线活儿可差了。”']
  };
  const endings = {
    left: ['拿错的伞', '她撑开伞，停在门口。“这只燕子的翅膀是好的。” 她把伞放回原处。等你再抬头，末班车已经开走了。'],
    right: ['补过的翅膀', '她伸手碰了碰那块补丁，笑了。“我妈说过，缝得这么丑，谁也拿不错。” 车门关上前，她回头冲你挥了挥伞。'],
    hold: ['明早再来', '你给她写了一张留存条。她把纸折成小小的燕子，塞进衣袋。“好，明早我带那张旧照片来。”']
  };
  function draw(root, store) {
    const original = store.geLostDesk;
    const state = original ?? { seen: [], result: null };
    const element = (tag, text) => {
      const node = document.createElement(tag);
      node.textContent = text;
      return node;
    };
    const headline = element('h2', '两把一模一样的黑伞');
    const intro = element('p', '末班车还有三分钟。女孩跑到窗口，说她把伞落在了候车室。“黑色的，手柄上缠了一圈黄线。”');
    root.replaceChildren(headline, intro);
    if (!Array.isArray(state.seen) || state.seen.length > 3 || new Set(state.seen).size !== state.seen.length ||
        !state.seen.every(key => typeof key === 'string' && Object.hasOwn(clues, key)) ||
        !(state.result === null || typeof state.result === 'string' && Object.hasOwn(endings, state.result))) {
      root.append(element('p', '这份记录暂时读不出来。原记录已保留。'));
      return;
    }
    const shelf = element('div', '');
    shelf.className = 'ge-lost-shelf';
    for (const tag of ['17', '18']) {
      const item = element('div', '');
      item.append(element('span', tag), element('i', ''), element('b', '黑色长柄伞'));
      shelf.append(item);
    }
    root.append(shelf);
    const log = element('div', '');
    log.setAttribute('aria-live', 'polite');
    for (const key of state.seen) log.append(element('p', clues[key][1]));
    root.append(log);
    if (state.result) {
      const [title, ending] = endings[state.result];
      const outcome = element('section', '');
      outcome.dataset.outcome = state.result;
      outcome.append(element('h3', title), element('p', ending));
      root.append(outcome);
      return;
    }
    function choice(label, action, next) {
      const button = element('button', label);
      button.type = 'button';
      button.dataset.action = action;
      button.addEventListener('click', () => {
        if (!root.isConnected || !root.contains(button) || !store.active() || store.geLostDesk !== original) return;
        store.geLostDesk = next;
        draw(root, store);
        const focus = root.querySelector('section, button');
        if (focus) {
          if (focus.tagName === 'SECTION') focus.tabIndex = -1;
          focus.focus({ preventScroll: true });
        }
      });
      return button;
    }
    const inspect = element('div', '');
    for (const [key, [label]] of Object.entries(clues)) {
      if (!state.seen.includes(key)) inspect.append(choice(label, key, { seen: [...state.seen, key], result: null }));
    }
    if (inspect.childElementCount) root.append(inspect);
    root.append(element('h3', '你打算怎么处理？'));
    for (const [key, label] of [['left','交还 17 号'], ['right','交还 18 号'], ['hold','先替她保管']]) {
      root.append(choice(label, 'give-' + key, { seen: state.seen, result: key }));
    }
  }

  const preview = document.querySelector('#ge-lost-desk[data-preview]');
  if (preview) {
    const restart = () => draw(preview, { active: () => true });
    document.getElementById('ge-replay').addEventListener('click', restart);
    restart();
    return;
  }
  // Only the normal travel scene offers this optional visit.
  $(document).on(':passagerender.geLostDesk', event => {
    const content = event.content;
    if (event.passage.title === 'High Street' && content.querySelector('a[data-passage="Cliff Street"]') &&
        !content.querySelector('#ge-lost-door') && SugarCube.Story.has('GE Lost Desk')) {
      const door = document.createElement('div');
      door.id = 'ge-lost-door';
      new SugarCube.Wikifier(door, '<<link "旧车站 · 失物招领处" "GE Lost Desk">><</link>>');
      content.append(door);
    }
    if (event.passage.title !== 'GE Lost Desk') return;
    const root = content.querySelector('#ge-lost-desk');
    if (!root) return;
    const variables = SugarCube.State.variables;
    draw(root, {
      active: () => SugarCube.State.passage === 'GE Lost Desk' && SugarCube.State.variables === variables &&
        !root.closest('.passage-out'),
      get geLostDesk() { return variables.geLostDesk; },
      set geLostDesk(value) { variables.geLostDesk = value; }
    });
  });
})();
