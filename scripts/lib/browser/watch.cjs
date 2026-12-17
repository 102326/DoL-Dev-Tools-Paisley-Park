// Generated from watch.cts by TypeScript 6.0.2; source-lf-sha256=e3960595619be6d850e0f352baa2d5370365c30a190499dc98f869883587320d
"use strict";
// A remote object held by this CDP connection, not a global hook. Never copy
// event text, keystrokes, input values, selectors or DOM nodes into the buffer.
function install(lifetime) {
    const steps = [];
    let trigger;
    const started = Date.now();
    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    // Page-local ordinals allow comparisons without sending node ids, labels,
    // passage titles or coordinates to the host.
    const ids = new WeakMap();
    let serial = 0, passageTurn = 0, lastPassage = '', lastNode = 0;
    function numberOf(node) {
        if (!node)
            return 0;
        if (!ids.has(node))
            ids.set(node, ++serial);
        return ids.get(node);
    }
    function tagOf(node) {
        const tag = node?.localName || '';
        return /^(?:body|button|input|select|textarea|option|a|span|div|svg|label|form|summary|canvas)$/.test(tag) ? tag : 'other';
    }
    function passage() {
        const roots = document.querySelectorAll('#passages > .passage:not(.passage-out)');
        const root = roots.length === 1 ? roots[0] : null;
        const title = root?.getAttribute('data-passage')?.slice(0, 256) || '';
        const id = numberOf(root);
        if (id !== lastNode || title !== lastPassage) {
            lastNode = id;
            lastPassage = title;
            passageTurn++;
        }
        return root ? passageTurn : 0;
    }
    function centerOf(node) {
        const box = node?.getBoundingClientRect();
        if (!node || !box || !box.width || !box.height)
            return 'unknown';
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)
            return 'outside';
        const hit = document.elementFromPoint(x, y);
        return !hit ? 'unknown' : node === hit || node.contains(hit) ? 'within' : 'other';
    }
    const windows = [];
    const origin = performance.now();
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(records => {
        if (trigger)
            return;
        const slot = Math.floor((performance.now() - origin) / 250);
        let w = windows.at(-1);
        if (!w || w.slot !== slot) {
            w = { slot, styles: 0, children: 0, targets: [], limited: false };
            windows.push(w);
            if (windows.length > 12)
                windows.shift();
        }
        for (let i = 0; i < records.length; i++) {
            if (w.styles + w.children >= 1024) {
                w.limited = true;
                break;
            }
            const r = records[i];
            if (r.type === 'attributes')
                w.styles++;
            else
                w.children++;
            if (w.targets.length < 4) {
                const id = numberOf(r.target);
                if (!w.targets.includes(id))
                    w.targets.push(id);
            }
        }
        if (windows.length >= 3 && w.styles + w.children >= 128 && document.visibilityState === 'visible' &&
            windows.slice(-3).every((item, i) => item.slot === slot - 2 + i && item.targets.length >= 2 && item.styles + item.children >= 128))
            trigger = { kind: 'mutation-burst', at: Date.now(), stack: [] };
    }) : null;
    observer?.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['style', 'class'] });
    controller.signal.addEventListener('abort', () => observer?.disconnect(), { once: true });
    const nav = performance.getEntriesByType('navigation')[0]?.type;
    const gesture = (event) => {
        if (trigger || event.type === 'keydown' && (!(event instanceof KeyboardEvent) ||
            !['Escape', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)))
            return;
        let node = event.target instanceof Element ? event.target : null;
        const target = node;
        const path = [];
        while (node && path.length < 6) {
            let position = 1, other = node.previousElementSibling;
            while (other && position < 255) {
                position++;
                other = other.previousElementSibling;
            }
            path.unshift(position);
            node = node.parentElement;
        }
        steps.push({ kind: event.type, at: Date.now(), trusted: event.isTrusted,
            tag: tagOf(target), path, focus: numberOf(document.activeElement), passage: passage(),
            center: event.type === 'click' ? centerOf(target) : undefined });
        if (steps.length > 15)
            steps.shift();
    };
    for (const type of ['click', 'input', 'change', 'keydown', 'submit'])
        window.addEventListener(type, gesture, options);
    window.addEventListener('error', event => {
        if (event.isTrusted && event instanceof ErrorEvent)
            trigger ??= { kind: 'error', at: Date.now(),
                stack: event.lineno ? [{ line: event.lineno, column: event.colno }] : [] };
    }, options);
    window.addEventListener('unhandledrejection', event => {
        if (event.isTrusted)
            trigger ??= { kind: 'unhandledrejection', at: Date.now(), stack: [] };
    }, options);
    const visible = (node) => {
        if (!node.getClientRects().length)
            return false;
        if (node.checkVisibility)
            return node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
        const css = getComputedStyle(node);
        return css.visibility === 'visible' && css.opacity !== '0';
    };
    function symptom() {
        if (document.visibilityState !== 'visible' || document.readyState !== 'complete' || !document.body)
            return '';
        const width = document.documentElement.clientWidth;
        if (!width || !innerHeight)
            return '';
        if (document.documentElement.scrollWidth > Math.max(width * 1.4, width + 128))
            return 'overflow';
        // Stop early on content. A long walk is inconclusive, not proof of a blank.
        const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let i = 0; i < 512; i++) {
            const node = nodes.nextNode();
            if (!node)
                return 'blank';
            if (node instanceof Element && /^(?:svg|img|canvas|video|object|iframe|button|input|textarea|select|audio)$/.test(node.localName)
                && visible(node) && node.getBoundingClientRect().width > 0)
                return '';
            if (node instanceof Text && node.parentElement && /\S/.test(node.data.slice(0, 2048))) {
                range.selectNodeContents(node);
                if (range.getClientRects().length && visible(node.parentElement))
                    return '';
            }
        }
        return '';
    }
    let previous = '', since = 0;
    const timeout = setTimeout(() => controller.abort(), lifetime + 5000);
    return function read(stop) {
        if (stop) {
            controller.abort();
            clearTimeout(timeout);
            return { stopped: true };
        }
        if (controller.signal.aborted)
            return { expired: true };
        if (!trigger) {
            const observed = symptom(), now = performance.now();
            if (previous !== observed) {
                previous = observed;
                since = now;
            }
            else if (observed && now - since >= 800)
                trigger = { kind: observed, at: Date.now(), stack: [] };
        }
        const active = document.activeElement;
        return { started, steps, trigger, scene: { at: Date.now(), navigation: nav ?? 'unknown', passage: passage(),
                focus: { id: numberOf(active), tag: tagOf(active) }, mutations: !!observer, windows } };
    };
}
const watch = { install };
module.exports = watch;
