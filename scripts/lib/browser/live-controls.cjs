// Generated from live-controls.cts by TypeScript 6.0.2; source-lf-sha256=f84deae4c346694982ea1ff486cbe364d0564fd5c4b0805ebbf0f58eeef7d99d
"use strict";
// Keep actual DOM nodes in a remote object, not in the page's global scope.
// No selector or text lookup can redirect an old handle after a redraw.
function controls(scope, offset, labels) {
    let base = document.documentElement;
    if (scope) {
        try {
            const list = document.querySelectorAll(scope);
            if (list.length !== 1)
                return list.length ? 'ambiguous' : 'missing';
            base = list[0];
        }
        catch {
            return 'selector';
        }
    }
    const match = 'a[href],button,summary,select,textarea,input:not([type=hidden]),[role=button],[role=link],[role=tab],[role=switch],[role=checkbox],[role=option],[tabindex]';
    const entries = [];
    const rows = [];
    let visited = 0, seen = 0, truncated = false, bounded = false;
    function* all() {
        yield base;
        const stack = [base.children[Symbol.iterator]()];
        if (base.shadowRoot)
            stack.push(base.shadowRoot.children[Symbol.iterator]());
        while (stack.length) {
            const current = stack[stack.length - 1].next();
            if (current.done) {
                stack.pop();
                continue;
            }
            const el = current.value;
            yield el;
            if (el.childElementCount)
                stack.push(el.children[Symbol.iterator]());
            if (el.shadowRoot)
                stack.push(el.shadowRoot.children[Symbol.iterator]());
        }
    }
    function text(el) {
        // Never include input values or editable content as control names.
        if (el.matches('input,textarea,select') || el.isContentEditable ||
            el.querySelector('input,textarea,select,[contenteditable]'))
            return '';
        return (el.getAttribute('aria-label') || el.textContent || el.title || '')
            .replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim();
    }
    function externalLabel(el) {
        const ids = el.getAttribute('aria-labelledby');
        if (!ids)
            return null;
        const parent = el.getRootNode();
        if (!(parent instanceof Document || parent instanceof ShadowRoot))
            return ids;
        return [ids, ...ids.trim().split(/\s+/).slice(0, 16).map(id => parent.getElementById(id)?.textContent)];
    }
    const identity = (el) => JSON.stringify([el.id, el.getAttribute('role'), el.getAttribute('href'), externalLabel(el),
        el.getAttribute('name'), el.getAttribute('type'), text(el)]);
    for (const element of all()) {
        if (++visited > 3000) {
            bounded = true;
            break;
        }
        if (!(element instanceof HTMLElement) || !element.matches(match) || element.matches('input[type=password],input[type=file]') ||
            element.isContentEditable || !element.getClientRects().length || getComputedStyle(element).visibility !== 'visible')
            continue;
        if (seen++ < offset)
            continue;
        if (entries.length === 24) {
            truncated = true;
            break;
        }
        const box = element.getBoundingClientRect();
        const x = Math.floor(box.left + box.width / 2), y = Math.floor(box.top + box.height / 2);
        const isInside = x >= 0 && x < innerWidth && y >= 0 && y < innerHeight;
        let hit = isInside ? document.elementFromPoint(x, y) : null;
        for (let level = 0; hit?.shadowRoot && level < 20; level++) {
            const deep = hit.shadowRoot.elementFromPoint(x, y);
            if (deep === hit)
                break;
            hit = deep;
        }
        const initial = identity(element);
        const root = element.getRootNode();
        const parent = element.parentElement;
        entries.push({ element, valid: () => element.ownerDocument === document && element.isConnected &&
                element.getRootNode() === root && element.parentElement === parent && identity(element) === initial });
        const role = element.getAttribute('role');
        rows.push({
            role: role && /^(button|link|tab|switch|checkbox|option)$/.test(role) ? role :
                ['BUTTON', 'A', 'SUMMARY', 'SELECT', 'TEXTAREA', 'INPUT'].includes(element.tagName) ? element.tagName.toLowerCase() : 'control',
            ...(labels ? { label: text(element).slice(0, 60) } : {}),
            ...(root instanceof ShadowRoot ? { shadow: true } : {}),
            ...(element.matches(':focus') ? { focused: true } : {}),
            ...(element.matches(':checked,[aria-checked=true],[aria-selected=true],[aria-expanded=true]') ? { active: true } : {}),
            center: element.closest(':disabled,[inert],[aria-disabled="true" i]') ? 'disabled' : !isInside ? 'outside' :
                hit && element.contains(hit) ? 'hit' : 'covered',
            x, y
        });
    }
    return { summary: { rows, more: truncated ? offset + rows.length : null, bounded }, get: (i) => entries[i] };
}
module.exports = controls;
