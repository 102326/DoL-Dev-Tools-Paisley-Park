// Local SugarCube playtest add-on. Only the isolated Start passage owns this scene.
(() => {
  'use strict';
  const deadline = Date.now() + 30000;
  function mount() {
    const state = window.SugarCube?.State;
    const roots = document.querySelectorAll('#passages > .passage');
    if (!state?.temporary || state.passage !== 'Start' || roots.length !== 1 ||
        roots[0].dataset.passage !== state.passage) {
      if (Date.now() < deadline) setTimeout(mount, 100);
      return;
    }
    const owner = state.temporary;
    if (Object.hasOwn(owner, 'geRainCafe') || document.getElementById('ge-rain-cafe')) return;
    const panel = document.createElement('section');
    panel.id = 'ge-rain-cafe';
    panel.innerHTML = `<h3>雨夜咖啡店 · 独立试玩</h3>
      <p>打烊前十分钟，两位赶末班车的客人想买咖啡。常客阿梨刚点了一杯，正要打开手里的纸袋。</p>
      <button type="button" data-route="rush">接下外带单</button>
      <button type="button" data-route="stay">坐下听她说</button>
      <output aria-live="polite" style="white-space:pre-line"></output>
      <button type="button" data-route="restore">回到打烊前十分钟</button>`;
    const opening = Object.freeze({time:'20:50', cups:0, net:0, memory:null});
    const buttons = [...panel.querySelectorAll('button')];
    function render(scene) {
      owner.geRainCafe = Object.freeze(scene);
      for (const button of buttons) button.hidden = (button.dataset.route === 'restore') !== !!scene.memory;
      const output = panel.querySelector('output');
      if (!scene.memory) {
        output.textContent = '20:50，每杯卖 4 枚，成本 1 枚。';
        return;
      }
      const photo = scene.memory === 'photo';
      output.textContent = [
        `卖出 ${scene.cups} 杯，净赚 ${scene.net} 枚。`,
        photo ? '当晚，你谢绝了外带单。纸袋里是一张泛黄的老照片。阿梨指着照片里的小店，说那就是你现在的咖啡店。'
          : '当晚，两位客人攥着热咖啡跑向车站。等你擦干净台面，阿梨已经带着纸袋走了。',
        photo ? '第二天早上，阿梨把你们昨晚发现的老照片挂在吧台旁。' : '第二天早上，乘客捎来一张新的末班车时刻表。'
      ].join('\n');
    }
    for (const button of buttons) button.addEventListener('click', () => {
      if (button.hidden || !panel.isConnected || state.temporary !== owner || state.passage !== 'Start') return;
      const route = button.dataset.route;
      if (route === 'restore') return render(opening);
      const cups = route === 'rush' ? 3 : 1;
      render({time:'08:00', cups, net:cups * (4 - 1), memory:route === 'rush' ? 'timetable' : 'photo'});
    });
    render(opening);
    roots[0].append(panel);
  }
  mount();
})();
