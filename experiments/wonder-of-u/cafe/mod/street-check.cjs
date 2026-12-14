'use strict';

// Serialized into the owned test document. Count anchors only, never collect street text.
async function visitStreet(minutes) {
  const events = [];
  const counts = root => ({
    exits: root.querySelectorAll('a[data-passage="Cliff Street"]').length,
    doors: root.querySelectorAll('#ge-rain-door').length,
    links: root.querySelectorAll('#ge-rain-door a').length,
    errors: root.querySelectorAll('.error').length,
  });
  function inspect(event) {
    if (event.passage?.title === 'High Street') events.push(counts(event.content));
  }
  const channel = ':passagerender.geRainCafeCheck';
  $(document).on(channel, inspect);
  try {
    Time.pass(minutes * 60);
    V.eventskip = 1;
    SugarCube.Engine.play('High Street');
    await new Promise(resolve => setTimeout(resolve, 500));
    const passage = document.querySelectorAll('#passages .passage:not(.passage-out)');
    const active = passage.length === 1 ? passage[0] : null;
    return {
      atStreet: SugarCube.State.passage === 'High Street',
      registered: SugarCube.Story.has('GE Rain Cafe'),
      events, active: active && counts(active),
      visible: active ? [...active.querySelectorAll('#ge-rain-door a')].filter(a => a.getClientRects().length).length : null,
    };
  } finally {
    $(document).off(channel, inspect);
  }
}

function classify(trace) {
  if (!trace.atStreet) return 'different-passage';
  if (!trace.registered) return 'shop-passage-unavailable';
  if (trace.events.length !== 1 || !trace.active) return 'ambiguous-street-render';
  const [render] = trace.events;
  const page = trace.active;
  if (render.errors || page.errors) return 'street-render-error';
  if (!render.exits) return page.exits ? 'travel-anchor-appeared-late' : 'travel-anchor-absent';
  if (render.doors !== 1 || render.links !== 1) return 'door-not-unique-at-render';
  if (page.doors !== 1 || page.links !== 1) return 'door-changed-after-render';
  return trace.visible === 1 ? 'visible' : 'door-not-visible';
}

module.exports = { visitStreet, classify };
