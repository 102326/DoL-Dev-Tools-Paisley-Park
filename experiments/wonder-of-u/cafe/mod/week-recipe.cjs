'use strict';
// Only the reviewed Rain Cafe Mod. All four page functions travel without Node closures.
const read = () => {
  const panel = document.querySelector('#passages > .passage[data-passage="GE Rain Cafe"] .ge-rain');
  if (SugarCube.State.passage !== 'GE Rain Cafe' || !panel || panel.querySelector('.error') ||
      document.querySelectorAll('#passages .ge-rain').length !== 1 ||
      modUtils.getModAndFromInfo('GERainCafe')?.mod?.version !== '0.1.1') throw Error('Wrong cafe');
  const book = V.geRainCafe;
  const routes = Array.from(panel.querySelectorAll('.ge-rain-choice a')).filter(a =>
    a.getClientRects().length && !a.closest('[inert]')).map(a => a.parentNode.dataset.route);
  return {
    time:Time.date.timeStamp, minute:Time.hour*60+Time.minute, money:V.money, routes:routes.join(','),
    last:book?.day ?? null, route:book?.route ?? null,
    shifts:book?.shifts ?? 0, cups:book?.cups ?? 0, net:book?.net ?? 0,
    closed:panel.querySelector('.ge-rain-closed strong')?.innerText ?? ''
  };
};
const quote = (s, inputs) =>
  s.time === inputs.time && s.money === inputs.money && s.shifts === inputs.shifts &&
  s.minute === 1110 && s.routes === 'rush,stay' && !s.closed &&
  (s.last === null || s.last < Math.floor(s.time/86400)) ? 0 : null;
const common = {role:'choice', location:'雨夜咖啡店', actor:'阿梨'};
const shared = {read, quote, sceneTransition:'passage', intent:'experiment'};
module.exports = { schemaVersion:1, operations:[
  {...shared,id:'rush',label:'接下外带单',
    playtest:{...common,forecast:{net:9,backstory:0},expectedConsequence:'赶上末班车，次晨收到时刻表'},
    execute:async () => {
      document.querySelector('#passages .ge-rain-choice[data-route="rush"] a').click();
      await new Promise(done=>setTimeout(done,500));
    },
    outcome:(a,b)=>({spent:0, occurred:a.routes==='rush,stay' && b.routes==='' &&
      b.route==='rush' && b.last===Math.floor(a.time/86400) && b.time===a.time+600 &&
      b.shifts===a.shifts+1 && b.cups===a.cups+3 && b.net===a.net+9 && b.money===a.money+900 &&
      b.closed==='今晚售出 3 杯，净赚 £9。'})
  },
  {...shared,id:'stay',label:'坐下听阿梨说',
    playtest:{...common,forecast:{net:3,backstory:1},expectedConsequence:'听老照片的故事，次晨看到相框'},
    execute:async () => {
      document.querySelector('#passages .ge-rain-choice[data-route="stay"] a').click();
      await new Promise(done=>setTimeout(done,500));
    },
    outcome:(a,b)=>({spent:0, occurred:a.routes==='rush,stay' && b.routes==='' &&
      b.route==='stay' && b.last===Math.floor(a.time/86400) && b.time===a.time+600 &&
      b.shifts===a.shifts+1 && b.cups===a.cups+1 && b.net===a.net+3 && b.money===a.money+300 &&
      b.closed==='今晚售出 1 杯，净赚 £3。'})
  }
]};
