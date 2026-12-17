// Generated from style-preview.cts by TypeScript 6.0.2; source-lf-sha256=5913ff580d53089a21694257fe2e1b769a71a1a048c8559f795addf0ae38a48d
"use strict";
// The saved reference, text and CSSOM must all agree. A cloned DOM attribute
// is not ownership. This function must be self contained for CDP evaluation.
async function patch(id, hash, mode, css, image) {
    const owner = Symbol.for('gold-experience.preview.' + id);
    const root = document;
    const settle = async () => {
        await new Promise(resolve => {
            const timer = setTimeout(done, 700);
            function done() { clearTimeout(timer); resolve(); }
            requestAnimationFrame(() => requestAnimationFrame(done));
        });
    };
    const rules = (sheet) => JSON.stringify(Array.from(sheet.cssRules, rule => rule.cssText));
    function matches(held) {
        if (!held || held.hash !== hash || root[owner] !== held)
            return false;
        const { node, sheet } = held;
        return node.isConnected && node.ownerDocument === document && node.parentNode === document.head &&
            node.getAttribute('data-ge-preview') === id && node.attributes.length === 1 && node.textContent === held.css &&
            node.sheet === sheet && !sheet.disabled && sheet.media.length === 0 && rules(sheet) === held.rules;
    }
    if (mode === 'apply') {
        if (!css || !document.head || Object.hasOwn(root, owner) || document.querySelector('style[data-ge-preview="' + id + '"]'))
            return 'conflict';
        if (image) {
            const asset = new Image();
            asset.src = image;
            try {
                await Promise.race([asset.decode(), new Promise((_, reject) => setTimeout(reject, 2000))]);
            }
            catch {
                return 'invalid';
            }
            if (!asset.naturalWidth || !asset.naturalHeight || asset.naturalWidth * asset.naturalHeight > 16_000_000)
                return 'invalid';
        }
        const node = document.createElement('style');
        node.setAttribute('data-ge-preview', id);
        node.textContent = css;
        document.head.appendChild(node);
        try {
            const sheet = node.sheet;
            if (!sheet || !sheet.cssRules.length)
                throw Error();
            const held = Object.freeze({ node, sheet, hash, css, rules: rules(sheet) });
            Object.defineProperty(root, owner, { configurable: true, value: held });
        }
        catch {
            if (node.parentNode === document.head && node.textContent === css)
                node.remove();
            return 'invalid';
        }
        await settle();
    }
    const held = root[owner];
    if (!matches(held))
        return 'conflict';
    if (mode !== 'revert')
        return 'present';
    held.node.remove();
    delete root[owner];
    await settle();
    if (held.node.isConnected || Object.hasOwn(root, owner) || document.querySelector('style[data-ge-preview="' + id + '"]'))
        return 'conflict';
    return 'removed';
}
const preview = { patch };
module.exports = preview;
