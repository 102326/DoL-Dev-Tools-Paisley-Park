// Generated from live-region.cts by TypeScript 6.0.2; source-lf-sha256=237b0c911c4625fc2e147ef7562e098cb1accfe90091a8d88c0f2d4c3e6d7391
"use strict";
// Serialized for the selected main world. This samples one result, never form values.
function region(scope, limit) {
    let list;
    try {
        list = document.querySelectorAll(scope);
    }
    catch {
        return 'selector';
    }
    if (list.length !== 1)
        return list.length ? 'ambiguous' : 'missing';
    const element = list[0];
    if (!(element instanceof HTMLElement))
        return 'unsupported';
    const active = document.activeElement;
    const fields = 'input,textarea,select,[contenteditable]:not([contenteditable="false"])';
    if (element.closest(fields) || element.querySelector(fields))
        return 'editable';
    const style = getComputedStyle(element);
    if (!element.getClientRects().length || style.visibility !== 'visible' || style.display === 'none')
        return 'hidden';
    const value = element.innerText;
    if (typeof value !== 'string')
        return 'unavailable';
    // Count UTF-16 units. Never leave a dangling high surrogate in a prefix.
    const end = limit < value.length && /[\uD800-\uDBFF]/.test(value[limit - 1]) ? limit - 1 : limit;
    return { text: value.slice(0, end), truncated: value.length > limit,
        focused: active === element, focusWithin: element.contains(active), width: innerWidth, height: innerHeight };
}
module.exports = region;
