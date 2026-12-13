// Only offer the door alongside normal travel. Street events own their own exits.
$(document).on(':passagerender.geRainCafe', function (event) {
  if (event.passage.title !== 'High Street') return;
  const street = event.content;
  const exit = street.querySelector('a[data-passage="Cliff Street"]');
  if (!exit || street.querySelector('#ge-rain-door') || !SugarCube.Story.has('GE Rain Cafe')) return;
  const door = document.createElement('span');
  door.id = 'ge-rain-door';
  new SugarCube.Wikifier(door, '<<link "☕ 雨夜咖啡店" "GE Rain Cafe">><</link>>');

  // Match the shift and letter checks in cafe.twee without changing the ledger.
  const day = Math.floor(Time.date.timeStamp / 86400);
  const minutes = Time.hour * 60 + Time.minute;
  const lastDay = SugarCube.State.variables.geRainCafe?.day;
  let status;
  if (lastDay === day) {
    status = '今晚已打烊，明早 06:00 可看回信，明晚 18:00 再接单';
  } else if (minutes < 1080) {
    status = '今晚 18:00 开始接单';
  } else if (minutes <= 1250) {
    status = '现在可接单';
  } else {
    status = '已错过末单，明晚 18:00 再来';
  }
  if (lastDay < day) {
    status += lastDay === day - 1 && Time.hour < 6 ? ' · 早上 06:00 可看回信' : ' · 可进店看回信';
  }

  const hours = document.createElement('small');
  hours.textContent = '接单 18:00–20:50';
  const notice = document.createElement('small');
  notice.textContent = status;
  door.append(hours, document.createElement('br'), notice);
  street.append(door);
});
