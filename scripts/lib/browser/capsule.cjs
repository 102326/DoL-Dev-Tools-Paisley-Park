// Generated from capsule.cts by TypeScript 6.0.2; source-lf-sha256=8210a6e2e344d946a0ece9b8225ba97f956cca2e1ccfa641f0b7a6899a26f1c5
"use strict";
// This function runs in the bound main world. The page is an authorized
// rehearsal, not a sandbox. Do not call Save, clear a Store or render on read.
function handle() {
    const host = window;
    const key = Symbol.for('gold-experience.star.8.1.document');
    const original = document, url = location.href;
    let inspected, verified;
    function marker(fns) {
        // Only the current live document can authenticate a capsule. Keep a small
        // per-document key, never a retained graph of past game states.
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        const value = { secret: Array.from(bytes, n => n.toString(16).padStart(2, '0')).join(''), functions: fns, retired: false };
        Object.defineProperty(document, key, { value, enumerable: false, configurable: false });
        const retire = () => { value.retired = true; };
        for (const name of ['pagehide', 'hashchange', 'popstate'])
            window.addEventListener(name, retire, { once: true, passive: true });
        window.navigation?.addEventListener('currententrychange', retire, { once: true });
        return value;
    }
    function plain(value) {
        // Avoid sugar extensions of JSON.parse and refuse silent conversions,
        // aliases, getters, native collections and values that lose precision.
        const seen = new WeakSet();
        let left = 60000, chars = 0;
        function walk(v, depth) {
            if (--left < 0 || depth > 40)
                return false;
            if (v === null || typeof v === 'boolean')
                return true;
            if (typeof v === 'string')
                return (chars += v.length) <= 1048576;
            if (typeof v === 'number')
                return Number.isFinite(v) && !Object.is(v, -0) && (!Number.isInteger(v) || Number.isSafeInteger(v));
            if (typeof v !== 'object' || seen.has(v))
                return false;
            seen.add(v);
            const array = Array.isArray(v);
            if (Object.getPrototypeOf(v) !== (array ? Array.prototype : Object.prototype))
                return false;
            const names = Reflect.ownKeys(v);
            if (names.length > 60001 || array && v.length !== names.length - 1)
                return false;
            for (const k of names) {
                if (array && k === 'length')
                    continue;
                if (typeof k !== 'string' || ['__proto__', 'constructor', 'prototype', 'toJSON'].includes(k) ||
                    array && (!/^(?:0|[1-9]\d*)$/.test(k) || Number(k) >= v.length) || (chars += k.length) > 1048576)
                    return false;
                const d = Object.getOwnPropertyDescriptor(v, k);
                if (!d?.enumerable || !('value' in d) || !walk(d.value, depth + 1))
                    return false;
            }
            return true;
        }
        return walk(value, 0);
    }
    function meta() {
        return { url: location.origin + location.pathname.slice(0, 1024),
            viewport: { width: innerWidth, height: innerHeight, ratio: devicePixelRatio },
            language: navigator.language.slice(0, 32), dark: matchMedia('(prefers-color-scheme: dark)').matches };
    }
    const fail = (reason) => ({ status: 'diagnostic', reason, environment: meta() });
    const sameDocument = () => document === original && url === location.href && window === top;
    function capture(sc, keys) {
        const { State, Story, Engine, Save, Config } = sc;
        if (!State || typeof State.marshalForSave !== 'function' || typeof State.unmarshalForSave !== 'function' ||
            typeof Engine?.show !== 'function' || typeof Engine.isIdle !== 'function' ||
            !Story?.id || typeof Story.id !== 'string' || Story.id.length > 256)
            return fail('engine-unavailable');
        if (Engine.isIdle() !== true || document.readyState !== 'complete')
            return fail('engine-busy');
        // Require explicit disabled settings as well as the live API. A temporary
        // inability to save (or a single disabled passage) does not suffice.
        if (Config?.saves?.maxAutoSaves !== 0 || Config.saves.maxSlotSaves !== 0 ||
            Save?.browser?.auto?.isEnabled?.() !== false || Save?.browser?.slot?.isEnabled?.() !== false)
            return fail('saves-enabled');
        if (host.idb?.active || localStorage.length > keys.length || sessionStorage.length > 1)
            return fail('persistence');
        for (let i = 0; i < localStorage.length; i++)
            if (!keys.includes(localStorage.key(i)))
                return fail('persistence');
        if (sessionStorage.length && sessionStorage.key(0) !== Story.id + '.state')
            return fail('persistence');
        const preferences = {};
        for (const k of keys) {
            const value = localStorage.getItem(k);
            if (value !== null && !/^[a-zA-Z0-9_ #.%-]{0,80}$/.test(value))
                return fail('preference-value');
            preferences[k] = value;
        }
        const passage = State.passage;
        const root = document.querySelectorAll('#passages .passage');
        if (typeof passage !== 'string' || !passage || passage.length > 512 || root.length !== 1 ||
            !(root[0] instanceof HTMLElement) || root[0].dataset.passage !== passage ||
            !root[0].getClientRects().length || !root[0].checkVisibility({ opacityProperty: true, visibilityProperty: true }))
            return fail('render-unavailable');
        // SugarCube can be idle while the replacement passage still has opacity
        // zero. Do not accept the turn until the display transition settles.
        if (root[0].classList.contains('passage-in') || root[0].getAnimations().some(a => a instanceof CSSTransition && a.transitionProperty === 'opacity' && a.playState === 'running'))
            return fail('render-unavailable');
        const visible = root[0].innerText;
        if (!visible.trim() || visible.length > 131072)
            return fail('render-unavailable');
        const active = State.variables;
        if (!plain(active) || State.prng?.isEnabled?.())
            return fail('unsupported-state');
        const state = State.marshalForSave();
        if (!plain(state) || !Number.isSafeInteger(state.index) || !Array.isArray(state.history) ||
            state.history[state.index]?.title !== passage || !state.history.every(h => typeof h?.title === 'string' &&
            !!h.variables && typeof h.variables === 'object' && !Array.isArray(h.variables)))
            return fail('unsupported-state');
        const snapshot = { passage, story: Story.id, engine: String(sc.version).slice(0, 80), environment: meta(), state, active, preferences };
        const signature = JSON.stringify([snapshot, visible]);
        if (new TextEncoder().encode(signature).length > 1024 * 1024)
            return fail('state-too-large');
        return { status: 'ready', snapshot, visible, signature };
    }
    async function request(input) {
        const started = performance.now();
        try {
            let pin = Object.getOwnPropertyDescriptor(document, key)?.value;
            if (!sameDocument() || pin?.retired)
                return fail('document-changed');
            if (pin?.goalOnly && !input.linked)
                return fail('goal-required');
            if (pin?.pending && (input.attempt !== pin.pending || !['finish', 'verify'].includes(input.mode)))
                return fail('jump-pending');
            if (input.mode === 'finish') {
                if (!pin || !input.attempt || verified !== input.attempt || pin.pending !== input.attempt)
                    return fail('jump-pending');
                delete pin.pending;
                verified = undefined;
                return { status: 'confirmed' };
            }
            if (!host.SugarCube)
                return fail('engine-unavailable');
            // Inspect database names only on the disposable origin. Never open a
            // database or read a saved record. Missing inspection is inconclusive.
            try {
                if ((await indexedDB.databases()).length !== 0)
                    return fail('persistence');
            }
            catch {
                return fail('persistence');
            }
            if (!sameDocument() || pin?.retired)
                return fail('document-changed');
            // Never initialize, retire or translate a GER receipt. Keep unlinked
            // restores out of a document which already carries a receipt namespace.
            const descriptor = Object.getOwnPropertyDescriptor(window, input.receiptKey);
            if (descriptor) {
                if (!input.linked)
                    return fail('goal-required');
                const ledger = descriptor.value;
                if (ledger?.version !== 1 || !ledger.records || Object.getPrototypeOf(ledger.records) !== null ||
                    Object.values(ledger.records).some(r => r?.status !== 'terminal' || r.remoteClosed !== true))
                    return fail('goal-required');
            }
            const sc = host.SugarCube;
            const observed = capture(sc, input.keys);
            if (observed.status !== 'ready')
                return observed;
            const { State, Engine } = sc;
            const functions = [sc, sc.Story, State, Engine, State.marshalForSave, State.unmarshalForSave, Engine.show, Engine.isIdle, Engine.play, sc.Story.has];
            if (!pin && (input.mode === 'freeze' || input.mode === 'arm') && !Object.hasOwn(document, key))
                pin = marker(functions);
            if (!pin || pin.retired || pin.functions.length !== functions.length || pin.functions.some((f, i) => f !== functions[i]))
                return fail('document-changed');
            if (pin.goalOnly && !input.linked)
                return fail('goal-required');
            if (input.mode === 'freeze' && input.linked)
                pin.goalOnly = true;
            if (input.mode === 'arm' || input.mode === 'stage') {
                const scene = input.scene;
                if (input.linked || pin.pending || !scene || typeof Engine.play !== 'function' || typeof sc.Story.has !== 'function' ||
                    sc.Story.has(scene.passage) !== true)
                    return fail('stage-passage');
                // Resolve every destination before the first write. No path creation,
                // implicit type conversion, inherited properties or accessor dispatch.
                const writes = [];
                for (const [index, { tokens, value }] of scene.assignments.entries()) {
                    let parent = State.variables;
                    for (const token of tokens.slice(0, -1)) {
                        if (!parent || typeof parent !== 'object')
                            break;
                        parent = Object.getOwnPropertyDescriptor(parent, token)?.value;
                    }
                    const key = tokens.at(-1);
                    const d = parent && typeof parent === 'object' ? Object.getOwnPropertyDescriptor(parent, key) : undefined;
                    if (!d?.enumerable || !d.writable || !('value' in d) || typeof d.value !== typeof value)
                        return { ...fail('stage-field'), index };
                    writes.push({ parent: parent, key, value });
                }
                if (input.mode === 'stage') {
                    if (!inspected || !input.attempt || observed.signature !== inspected || performance.now() - started > 2000 ||
                        !sameDocument() || pin.retired || pin.pending)
                        return fail('scene-changed');
                    inspected = undefined;
                    pin.pending = input.attempt;
                    try {
                        for (const { parent, key, value } of writes)
                            Object.defineProperty(parent, key, { value });
                        Engine.play(scene.passage);
                        return { status: 'dispatched' };
                    }
                    catch {
                        return { status: 'unknown' };
                    }
                }
                inspected = observed.signature;
            }
            if (input.mode === 'restore') {
                const expected = input.expected;
                if (pin.pending)
                    return fail('jump-pending');
                if (!expected || !input.attempt || !inspected || performance.now() - started > 2000 || observed.signature !== inspected || !sameDocument() ||
                    sc.Story.has && sc.Story.has(expected.passage) !== true)
                    return fail('scene-changed');
                inspected = undefined;
                pin.pending = input.attempt;
                try {
                    for (const k of input.keys) {
                        const value = expected.preferences[k];
                        if (value === null)
                            localStorage.removeItem(k);
                        else
                            localStorage.setItem(k, value);
                    }
                    // Use the original turn-start frame. Substituting the live variables
                    // here would apply passage code twice. Never call a save/load API.
                    State.unmarshalForSave(expected.state);
                    Engine.show();
                    return { status: 'dispatched' };
                }
                catch {
                    return { status: 'unknown' };
                }
            }
            if (input.mode === 'inspect')
                inspected = observed.signature;
            if (input.mode === 'verify') {
                if (!input.attempt || pin.pending !== input.attempt)
                    return fail('jump-pending');
                verified = input.attempt;
            }
            return { status: 'ready', snapshot: observed.snapshot, visible: observed.visible, secret: pin.secret };
        }
        catch {
            return fail('unsupported-state');
        }
    }
    // The ordinary Action guard runs synchronously in this same CDP handle.
    // It can only reserve the current inspected turn. A lost acknowledgement
    // leaves the same pending marker as an interrupted stage or jump.
    function beginAction(attempt, keys, receiptKey, node, kind) {
        try {
            const pin = Object.getOwnPropertyDescriptor(document, key)?.value;
            const sc = host.SugarCube;
            if (!attempt || !inspected || !pin || pin.retired || pin.goalOnly || pin.pending || !sameDocument() ||
                !sc || Object.hasOwn(window, receiptKey))
                return false;
            // web-input may still reject the receiver after the semantic check.
            if (kind === 'web-input' && (!(node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) ||
                node.readOnly || node instanceof HTMLInputElement && ['password', 'file', 'hidden', 'button', 'submit', 'radio', 'checkbox'].includes(node.type)))
                return false;
            const { State, Engine } = sc;
            const fns = [sc, sc.Story, State, Engine, State.marshalForSave, State.unmarshalForSave, Engine.show, Engine.isIdle, Engine.play, sc.Story.has];
            if (pin.functions.some((f, i) => f !== fns[i]))
                return false;
            const observed = capture(sc, keys);
            if (observed.status !== 'ready' || observed.signature !== inspected || pin.pending || pin.retired ||
                !sameDocument() || Object.hasOwn(window, receiptKey))
                return false;
            inspected = undefined;
            pin.pending = attempt;
            return true;
        }
        catch {
            return false;
        }
    }
    return Object.assign(request, { beginAction });
}
const capsule = { handle };
module.exports = capsule;
