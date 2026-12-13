// Only offer the door alongside normal travel. Street events own their own exits.
$(document).on(':passagerender.geRainCafe', function (event) {
  if (event.passage.title !== 'High Street') return;
  const street = event.content;
  const exit = street.querySelector('a[data-passage="Cliff Street"]');
  if (!exit || street.querySelector('#ge-rain-door') || !SugarCube.Story.has('GE Rain Cafe')) return;
  const door = document.createElement('span');
  door.id = 'ge-rain-door';
  new SugarCube.Wikifier(door, '<<link "☕ 雨夜咖啡店" "GE Rain Cafe">><</link>>');
  const hours = document.createElement('small');
  hours.textContent = '接单 18:00–20:50';
  door.append(hours);
  street.append(door);
});
