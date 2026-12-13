'use strict';
// Only this Recipe knows the version-specific game and add-on contract.
const read = () => {
  const state = window.SugarCube.State;
  const panels = document.querySelectorAll('#passages > .passage[data-passage="Start"] > #ge-rain-cafe');
  const scene = state.temporary.geRainCafe;
  if (panels.length !== 1 || document.querySelectorAll('#ge-rain-cafe').length !== 1 ||
      state.passage !== 'Start' || !scene) throw Error('Cafe unavailable');
  const panel = panels[0];
  const output = panel.querySelector('output');
  const text = output.checkVisibility({opacityProperty:true,visibilityProperty:true}) ? output.innerText : '';
  const [,tonight='',morning=''] = text.split('\n');
  return {
    passage:state.passage, turn:state.turns, time:scene.time, cups:scene.cups, net:scene.net, memory:scene.memory,
    text, tonight, morning,
    routes:[...panel.querySelectorAll('button')].filter(b => !b.hidden && !b.matches(':disabled') &&
      !b.closest('[inert]') && b.checkVisibility({opacityProperty:true,visibilityProperty:true}))
      .map(b => b.dataset.route).join(',')
  };
};
const open = s => s.time === '20:50' && s.cups === 0 && s.net === 0 && s.memory === null &&
  s.text === '20:50，每杯卖 4 枚，成本 1 枚。' && s.tonight === '' && s.morning === '' &&
  s.routes === 'rush,stay' ? 0 : null;
const common = {location:'雨夜咖啡店', actor:'阿梨'};
module.exports = {schemaVersion:1, operations:[
  {id:'rush', label:'接下外带单', intent:'experiment', read, quote:open,
    playtest:{...common, role:'choice', forecast:{net:9,backstory:0}, expectedConsequence:'多赚两杯的钱，错过阿梨的故事'},
    execute:()=>document.querySelector('#ge-rain-cafe button[data-route="rush"]:not([hidden])').click(),
    outcome:(a,b)=>({occurred:a.turn===b.turn && b.routes==='restore' && b.time==='08:00' &&
      b.cups===3 && b.net===9 && b.memory==='timetable' &&
      b.tonight==='当晚，两位客人攥着热咖啡跑向车站。等你擦干净台面，阿梨已经带着纸袋走了。' &&
      b.morning==='第二天早上，乘客捎来一张新的末班车时刻表。' &&
      b.text===`卖出 3 杯，净赚 9 枚。\n${b.tonight}\n${b.morning}`, spent:0})},
  {id:'stay', label:'坐下听她说', intent:'experiment', read, quote:open,
    playtest:{...common, role:'choice', forecast:{net:3,backstory:1}, expectedConsequence:'少接两单，和阿梨找到老照片'},
    execute:()=>document.querySelector('#ge-rain-cafe button[data-route="stay"]:not([hidden])').click(),
    outcome:(a,b)=>({occurred:a.turn===b.turn && b.routes==='restore' && b.time==='08:00' &&
      b.cups===1 && b.net===3 && b.memory==='photo' &&
      b.tonight==='当晚，你谢绝了外带单。纸袋里是一张泛黄的老照片。阿梨指着照片里的小店，说那就是你现在的咖啡店。' &&
      b.morning==='第二天早上，阿梨把你们昨晚发现的老照片挂在吧台旁。' &&
      b.text===`卖出 1 杯，净赚 3 枚。\n${b.tonight}\n${b.morning}`, spent:0})},
  {id:'restore', label:'回到打烊前十分钟', intent:'experiment', read,
    playtest:{...common, role:'restore', expectedConsequence:'仅重置本次试玩的咖啡店场景'},
    quote:s=>s.routes==='restore' && ['photo','timetable'].includes(s.memory) ? 0 : null,
    execute:()=>document.querySelector('#ge-rain-cafe button[data-route="restore"]:not([hidden])').click(),
    outcome:(a,b)=>({occurred:a.turn===b.turn && b.routes==='rush,stay' && b.time==='20:50' &&
      b.cups===0 && b.net===0 && b.memory===null &&
      b.text==='20:50，每杯卖 4 枚，成本 1 枚。' && b.tonight==='' && b.morning==='', spent:0})}
]};
