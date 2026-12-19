// This function runs in the bound document. No page globals, persistent listeners
// or storage APIs of our own. Both native commands may trigger game/Mod hooks.
interface World {
  SugarCube?: {
    version?: unknown;
    Story?: { ifId?: unknown; domId?: unknown };
    Config?: { saves?: { id?: unknown; isAllowed?: () => boolean } };
    Engine?: { isIdle?: () => boolean };
    Dialog?: { isOpen?: () => boolean };
    State?: { passage?: unknown; variables?: Record<string, unknown> };
    Save?: { serialize?: (metadata: object) => unknown; deserialize?: (data: string) => unknown };
  };
  StartConfig?: { version?: unknown };
  idb?: { lock?: unknown };
}

interface Scene {
  game: string[];
  passage: string;
  money: number | null;
  time: number | null;
  location: string | null;
}

type Request =
  | { mode: 'inspect'; forSave?: boolean }
  | { mode: 'save'; token: string; expected: Scene }
  | { mode: 'load'; token: string; expected: Scene; data: string };

type Result =
  | { status: 'ready'; scene: Scene; loadTime: number | null }
  | { status: 'saved'; scene: Scene; data: string }
  | { status: 'loaded'; scene: Scene; frames: number; quietMs: number; ignoredTicks: number }
  | { status: 'unsupported' | 'busy' | 'incompatible' | 'refused' | 'unconfirmed' | 'unstable' | 'mismatch' };

async function fixture(request: Request): Promise<Result> {
  const w = window as unknown as World;
  const sc = w.SugarCube;
  const save = sc?.Save;
  const valid = (s: unknown): s is string =>
    typeof s === 'string' && s.length > 0 && s.length <= 160 && !/[\x00-\x1f]/.test(s);
  const identity = () => [
    sc?.Story?.ifId, sc?.Story?.domId, sc?.Config?.saves?.id,
    String(sc?.version ?? ''), w.StartConfig?.version,
  ];
  if (!sc || !identity().every(valid) || typeof save?.serialize !== 'function' ||
      typeof save.deserialize !== 'function' || typeof sc.Engine?.isIdle !== 'function') {
    return { status: 'unsupported' };
  }
  function read() {
    const roots = document.querySelectorAll('#passages > .passage');
    const node = roots[0];
    const state = sc?.State;
    const v = state?.variables;
    const game = identity();
    if (w.SugarCube !== sc || sc?.Save !== save || !game.every(valid) ||
        document.readyState !== 'complete' || sc?.Engine?.isIdle?.() !== true ||
        sc.Dialog?.isOpen?.() || w.idb?.lock || v?.ironmanmode ||
        roots.length !== 1 || !node.isConnected || node.matches('.passage-in,.passage-out') ||
        node.closest('[hidden],[aria-busy="true"]') ||
        !valid(state?.passage) || node.getAttribute('data-passage') !== state.passage ||
        !v || ('location' in v && !valid(v.location)) || ('money' in v && !Number.isFinite(v.money)) ||
        ('timeStamp' in v && !Number.isFinite(v.timeStamp))) return null;
    // A prologue may not have created every game variable yet. Missing is
    // distinct from zero, and a malformed existing value is still rejected.
    const scene: Scene = {
      game, passage: state.passage, money: (v.money ?? null) as number | null,
      time: (v.timeStamp ?? null) as number | null, location: (v.location ?? null) as string | null,
    };
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    if (!rect.width || !rect.height || style.visibility !== 'visible' || style.opacity === '0') return null;
    return { scene, node, layout: [rect.left, rect.top, rect.width, rect.height, style.opacity] };
  }
  const original = read();
  if (!original) return { status: 'busy' };
  if (request.mode === 'inspect') {
    if (request.forSave && sc.Config?.saves?.isAllowed?.() === false) return { status: 'refused' };
    const details = sc.State?.variables?.saveDetails as { loadTime?: unknown } | undefined;
    const date = details?.loadTime;
    const stamp = date instanceof Date ? Date.prototype.getTime.call(date) : null;
    return { status: 'ready', scene: original.scene, loadTime: Number.isFinite(stamp) ? stamp : null };
  }
  const expected = request.expected;
  if (JSON.stringify(original.scene.game) !== JSON.stringify(expected.game)) return { status: 'incompatible' };
  const matches = (scene: Scene) => JSON.stringify(scene) === JSON.stringify(expected);

  if (request.mode === 'save') {
    if (!matches(original.scene) || sc.Config?.saves?.isAllowed?.() === false) return { status: 'refused' };
    const data = await save.serialize({ geFixture: request.token });
    const after = read();
    if (!after || after.node !== original.node || !matches(after.scene) ||
        typeof data !== 'string' || !data.length || data.length > 3 * 1024 * 1024 ||
        !/^[A-Za-z0-9+/=]+$/.test(data)) return { status: 'unconfirmed' };
    return { status: 'saved', scene: after.scene, data };
  }

  // A native load returns the metadata from the archive. An already-matching
  // screen or a resolved Promise alone says nothing about this invocation.
  const previous = original.node;
  const metadata = await save.deserialize(request.data) as { geFixture?: unknown } | null;
  if (metadata?.geFixture !== request.token) return { status: 'unconfirmed' };
  return new Promise<Result>((resolve) => {
    let root: Element | undefined;
    let sample = '';
    let frames = 0;
    let since = 0;
    let frame = 0;
    let finished = false;
    let ignoredTicks = 0;
    const ticks = new WeakMap<Element, { shape: string; at: number; count: number }>();
    function recurringText(change: MutationRecord) {
      const leaf = change.type === 'characterData' ? change.target.parentElement : change.target;
      if (change.type === 'attributes' || !(leaf instanceof Element) || leaf === root ||
          !leaf.isConnected || leaf.childNodes.length !== 1 || leaf.firstChild?.nodeType !== Node.TEXT_NODE) return false;
      const control = leaf.closest(
        'a,button,input,select,textarea,label,progress,meter,[onclick],[contenteditable],[tabindex],' +
        '[role]:not([role="timer"]),[aria-busy="true"],.link-internal,.macro-link,.error,.error-view'
      );
      if (control && control !== root && root?.contains(control)) return false;
      if (change.type === 'childList' && (change.removedNodes.length !== 1 || change.addedNodes.length !== 1 ||
          change.removedNodes[0].nodeType !== Node.TEXT_NODE || change.addedNodes[0].nodeType !== Node.TEXT_NODE)) {
        return false;
      }
      // Only a repeating, short display value qualifies. New words, control
      // replacement and layout changes still restart the settle window.
      const text = leaf.textContent?.trim() ?? '';
      if (!text || text.length > 64) return false;
      const decorative = leaf.matches('[aria-hidden="true"]');
      if (!decorative && (!/\d/.test(text) || /[%％]/.test(text))) return false;
      const shape = decorative ? 'decoration' : text.replace(/\d+/g, '#');
      const at = performance.now();
      const last = ticks.get(leaf);
      const count = last && last.shape === shape && at - last.at < 400 ? last.count + 1 : 1;
      ticks.set(leaf, { shape, at, count });
      return count >= 3;
    }
    const observer = new MutationObserver(changes => {
      let ignored = 0;
      for (const change of changes) if (recurringText(change)) ignored++;
      if (!changes.length || ignored < changes.length) frames = 0;
      ignoredTicks += ignored;
    });
    // A placeholder scene can itself look stable. Give the engine the entire
    // render budget to converge and report a stable mismatch separately.
    const timeout = setTimeout(() => {
      const quiet = frames >= 3 && performance.now() - since >= 400;
      finish({ status: quiet ? 'mismatch' : 'unstable' });
    }, 6500);

    function finish(result: Result) {
      if (finished) return;
      finished = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
      resolve(result);
    }
    function tick() {
      try {
        const current = read();
        if (!current || previous.isConnected || current.node === previous || document.fonts?.status === 'loading') {
          frames = 0;
        } else {
          const { node, scene } = current;
          const signature = JSON.stringify([scene, current.layout]);
          if (root !== node) {
            observer.disconnect();
            observer.observe(node, {
              childList: true, subtree: true, characterData: true,
              attributeFilter: ['data-passage', 'hidden', 'inert', 'disabled', 'aria-busy'],
            });
            root = node;
            frames = 0;
          }
          if (!frames || signature !== sample) {
            frames = 0;
            sample = signature;
            since = performance.now();
          }
          const quietMs = Math.floor(performance.now() - since);
          if (++frames >= 3 && quietMs >= 400 && matches(scene)) {
            return finish({ status: 'loaded', scene, frames, quietMs, ignoredTicks });
          }
        }
        frame = requestAnimationFrame(tick);
      } catch {
        finish({ status: 'unconfirmed' });
      }
    }
    frame = requestAnimationFrame(tick);
  });
}

export = { fixture };
