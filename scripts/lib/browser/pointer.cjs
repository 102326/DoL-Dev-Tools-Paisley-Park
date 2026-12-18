// Generated from pointer.cts by TypeScript 6.0.2; source-lf-sha256=5dd1885adf7f0ca7e3ebe47fbc14da09092e767b103d9120d2ffe65aea9984dd
"use strict";
// Held by a CDP object handle in one bound document. No page-global state.
function pointer(selector) {
    const matches = () => document.querySelectorAll(selector);
    let initial;
    try {
        initial = matches();
    }
    catch {
        return 'selector';
    }
    if (initial.length !== 1)
        return initial.length ? 'ambiguous' : 'missing';
    const element = initial[0];
    if (!(element instanceof HTMLElement))
        return 'unavailable';
    const target = element;
    let seen = false;
    let timer;
    function point() {
        const nodes = matches();
        if (!target.isConnected || nodes.length !== 1 || nodes[0] !== target)
            return 'changed';
        const css = getComputedStyle(target);
        if (document.hidden || target.closest(':disabled,[inert],[aria-disabled="true" i]') || !target.getClientRects().length ||
            css.visibility !== 'visible' || css.pointerEvents === 'none')
            return 'unavailable';
        for (let el = target; el; el = el.parentElement) {
            if (getComputedStyle(el).opacity === '0')
                return 'unavailable';
        }
        const box = target.getBoundingClientRect();
        const x = Math.floor(box.left + box.width / 2), y = Math.floor(box.top + box.height / 2);
        if (!box.width || !box.height || x < 0 || y < 0 || x >= innerWidth || y >= innerHeight)
            return 'outside';
        const hit = document.elementFromPoint(x, y);
        if (!hit || !target.contains(hit))
            return 'covered';
        // Do not activate another independent control nested under the selected one.
        const control = hit.closest('button,a[href],input,select,textarea,[role=button],[role=link]');
        if (control && control !== target && target.contains(control))
            return 'covered';
        return { x, y };
    }
    const start = point();
    if (typeof start === 'string')
        return start;
    const { x, y } = start;
    function onClick(event) {
        if (event.isTrusted && event.button === 0 && event.clientX === x && event.clientY === y &&
            event.composedPath().includes(target))
            seen = true;
    }
    function finish() {
        clearTimeout(timer);
        window.removeEventListener('click', onClick, true);
        return seen;
    }
    async function arm() {
        // Hover may have moved or replaced the control. Check across two painted frames.
        for (let i = 0; i < 2; i++) {
            const painted = await new Promise(resolve => {
                const frame = requestAnimationFrame(() => { clearTimeout(timeout); resolve(true); });
                const timeout = setTimeout(() => { cancelAnimationFrame(frame); resolve(false); }, 750);
            });
            if (!painted)
                return 'unavailable';
            const next = point();
            if (typeof next === 'string')
                return next;
            if (x !== next.x || y !== next.y)
                return 'changed';
        }
        window.addEventListener('click', onClick, true);
        timer = window.setTimeout(finish, 10000);
        return true;
    }
    return { point: start, arm, finish };
}
module.exports = pointer;
