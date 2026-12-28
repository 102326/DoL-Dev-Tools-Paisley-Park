// Generated from action-diff.cts by TypeScript 6.0.2; source-lf-sha256=cc771c433ff16c7dfadf412364b0ee59f168559ee9652babc75d8cfb83f430a0
"use strict";
// Held only as a remote function in the bound document until play action finishes.
// No page globals, hooks, storage writes or raw before-state export.
function begin(selector) {
    // A selector is a sampling hint, not a new dispatch guard. Keep the original
    // node in this closure and never export the selector, text or DOM handles.
    const match = () => {
        try {
            const nodes = document.querySelectorAll(selector);
            return nodes.length === 1 ? nodes[0] : nodes.length ? 'multiple' : 'missing';
        }
        catch {
            return 'unavailable';
        }
    };
    const first = selector ? match() : null;
    function control(focus) {
        if (!first)
            return null;
        const unknown = { match: 'unavailable', previousDetached: null, focusWithin: null };
        if (typeof first === 'string')
            return unknown;
        try {
            const current = match();
            const previousDetached = !first.isConnected;
            if (typeof current === 'string')
                return { match: current, previousDetached, focusWithin: null };
            return { match: current === first ? 'same' : 'different',
                previousDetached, focusWithin: focus ? current.contains(focus) : null };
        }
        catch {
            return unknown;
        }
    }
    const capture = () => {
        const node = document.activeElement;
        const id = node?.id && /^[A-Za-z_][\w-]{0,63}$/.test(node.id) ? '#' + node.id : '';
        const focus = node ? node.localName + id : null;
        const roots = document.querySelectorAll('#passages > .passage:not(.passage-out)');
        const name = (s) => typeof s === 'string' && s.length <= 128 && !/[\u0000-\u001f]/.test(s) ? s : null;
        const errors = document.querySelectorAll('#passages .error, #ui-dialog-body .error');
        const markers = new Set();
        for (let i = 0; i < Math.min(errors.length, 128); i++) {
            const e = errors[i];
            if (!e.closest('[hidden],.passage-out') && e.getClientRects().length && getComputedStyle(e).visibility === 'visible')
                markers.add(e);
        }
        const accessors = new Set();
        let passage = null, vars = null, skipped = 0, limited = false;
        try {
            const state = window.SugarCube?.State;
            passage = name(state?.passage);
            const v = state?.variables ?? (roots.length ? Object.getOwnPropertyDescriptor(window, 'V')?.value : null);
            if (v && typeof v === 'object') {
                const keys = Object.keys(v);
                limited = keys.length > 4096;
                vars = new Map();
                for (let i = 0; i < Math.min(keys.length, 4096); i++) {
                    const key = keys[i];
                    if (!/^[A-Za-z_]\w{0,63}$/.test(key) ||
                        /passw|passcode|pwd|^pin$|token|secret|credent|session|auth|cookie|email|phone|account|save|input|username|api_?key|private/i.test(key)) {
                        skipped++;
                        continue;
                    }
                    const d = Object.getOwnPropertyDescriptor(v, key);
                    if (!d || !('value' in d) || typeof d.value === 'function') {
                        skipped++;
                        accessors.add(key);
                        continue;
                    }
                    vars.set(key, d.value);
                }
            }
        }
        catch {
            vars = null;
        }
        return { node, focus, scene: { passage, dom: roots.length === 1 ? name(roots[0].getAttribute('data-passage')) : null, roots: roots.length },
            markers, errorLimit: errors.length > 128, vars, skipped, limited, accessors };
    };
    const before = capture();
    return () => {
        const after = capture(), a = before.vars, b = after.vars;
        const show = (v) => {
            if (v === null || typeof v === 'boolean')
                return v;
            if (typeof v === 'number')
                return Number.isFinite(v) ? v : '[' + String(v) + ']';
            return '[' + typeof v + ']';
        };
        const changes = [];
        let changed = 0, referenceChanges = 0, nonFinite = false;
        if (a && b) {
            const keys = new Set([...a.keys(), ...b.keys()]);
            // SugarCube may clone a whole tree on passage change. A new reference does
            // not establish a value change and must not crowd out scalar evidence.
            for (const key of keys) {
                const x = a.get(key), y = b.get(key);
                if (before.accessors.has(key) || after.accessors.has(key) ||
                    (!a.has(key) && before.limited) || (!b.has(key) && after.limited))
                    continue;
                if (a.has(key) === b.has(key) && Object.is(x, y))
                    continue;
                if (typeof y === 'number' && !Number.isFinite(y))
                    nonFinite = true;
                if (x !== null && y !== null && typeof x === 'object' && typeof y === 'object') {
                    referenceChanges++;
                    continue;
                }
                changed++;
                if (changes.length < 48)
                    changes.push({ key, before: a.has(key) ? show(x) : '[absent]', after: b.has(key) ? show(y) : '[absent]' });
            }
        }
        const lost = !!before.node && !before.node.matches('body,html') && after.node === document.body;
        const partial = before.errorLimit || after.errorLimit;
        return {
            scene: { before: before.scene, after: after.scene, changed: before.scene.passage !== after.scene.passage ||
                    before.scene.dom !== after.scene.dom || before.scene.roots !== after.scene.roots },
            control: control(after.node),
            focus: { before: before.focus, after: after.focus, changed: before.node !== after.node,
                previousDetached: !!before.node && !before.node.isConnected, fellBackToBody: lost },
            macroErrors: { before: before.markers.size, after: after.markers.size, truncated: partial,
                added: partial ? null : [...after.markers].filter(e => !before.markers.has(e)).length },
            variables: { available: !!a && !!b, changes, changed: a && b ? changed : null, nonFinite: a && b ? nonFinite : null,
                referenceChanges: a && b ? referenceChanges : null,
                truncated: before.limited || after.limited || changed > changes.length, skipped: { before: before.skipped, after: after.skipped } }
        };
    };
}
module.exports = { begin };
