// Generated from fixture.cts by TypeScript 6.0.2; source-lf-sha256=7460c23c898ee8085b1f084357b86392e3de84d5644738b50b3b7d3367f3c7aa
"use strict";
async function fixture(request) {
    const w = window;
    const sc = w.SugarCube;
    const save = sc?.Save;
    const valid = (s) => typeof s === 'string' && s.length > 0 && s.length <= 160 && !/[\x00-\x1f]/.test(s);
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
            !valid(v?.location) || !Number.isFinite(v.money) || !Number.isFinite(v.timeStamp))
            return null;
        const scene = {
            game, passage: state.passage, money: v.money,
            time: v.timeStamp, location: v.location,
        };
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        if (!rect.width || !rect.height || style.visibility !== 'visible' || style.opacity === '0')
            return null;
        return { scene, node, layout: [rect.left, rect.top, rect.width, rect.height, style.opacity] };
    }
    const original = read();
    if (!original)
        return { status: 'busy' };
    if (request.mode === 'inspect') {
        const details = sc.State?.variables?.saveDetails;
        const date = details?.loadTime;
        const stamp = date instanceof Date ? Date.prototype.getTime.call(date) : null;
        return { status: 'ready', scene: original.scene, loadTime: Number.isFinite(stamp) ? stamp : null };
    }
    const expected = request.expected;
    if (JSON.stringify(original.scene.game) !== JSON.stringify(expected.game))
        return { status: 'incompatible' };
    const matches = (scene) => JSON.stringify(scene) === JSON.stringify(expected);
    if (request.mode === 'save') {
        if (!matches(original.scene) || sc.Config?.saves?.isAllowed?.() === false)
            return { status: 'refused' };
        const data = await save.serialize({ geFixture: request.token });
        const after = read();
        if (!after || after.node !== original.node || !matches(after.scene) ||
            typeof data !== 'string' || !data.length || data.length > 3 * 1024 * 1024 ||
            !/^[A-Za-z0-9+/=]+$/.test(data))
            return { status: 'unconfirmed' };
        return { status: 'saved', scene: after.scene, data };
    }
    // A native load returns the metadata from the archive. An already-matching
    // screen or a resolved Promise alone says nothing about this invocation.
    const previous = original.node;
    const metadata = await save.deserialize(request.data);
    if (metadata?.geFixture !== request.token)
        return { status: 'unconfirmed' };
    return new Promise((resolve) => {
        let root;
        let sample = '';
        let frames = 0;
        let since = 0;
        let frame = 0;
        let finished = false;
        const observer = new MutationObserver(() => { frames = 0; });
        // A placeholder scene can itself look stable. Give the engine the entire
        // render budget to converge and report a stable mismatch separately.
        const timeout = setTimeout(() => {
            const quiet = frames >= 3 && performance.now() - since >= 400;
            finish({ status: quiet ? 'mismatch' : 'unstable' });
        }, 6500);
        function finish(result) {
            if (finished)
                return;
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
                }
                else {
                    const { node, scene } = current;
                    const signature = JSON.stringify([scene, current.layout]);
                    if (root !== node) {
                        observer.disconnect();
                        observer.observe(node, {
                            childList: true, subtree: true, characterData: true,
                            attributeFilter: ['data-passage', 'hidden', 'inert', 'disabled'],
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
                        return finish({ status: 'loaded', scene, frames, quietMs });
                    }
                }
                frame = requestAnimationFrame(tick);
            }
            catch {
                finish({ status: 'unconfirmed' });
            }
        }
        frame = requestAnimationFrame(tick);
    });
}
module.exports = { fixture };
