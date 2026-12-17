// Generated from style-preview.cts by TypeScript 6.0.2; source-lf-sha256=1d3cf8e7c315134b2329aa7cc889551875679fc03ec8c141197b5a21469cbf25
"use strict";
// The saved reference, text and CSSOM must all agree. A cloned DOM attribute
// is not ownership. This function must be self contained for CDP evaluation.
async function patch(id, hash, mode, css, image, previous) {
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
    function matches(held, key = id, digest = hash) {
        if (!held || held.hash !== digest || root[Symbol.for('gold-experience.preview.' + key)] !== held)
            return false;
        const { node, sheet } = held;
        return node.isConnected && node.ownerDocument === document && node.parentNode === document.head &&
            node.getAttribute('data-ge-preview') === key && node.attributes.length === 1 && node.textContent === held.css &&
            node.sheet === sheet && !sheet.disabled && sheet.media.length === 0 && rules(sheet) === held.rules;
    }
    if (mode === 'apply') {
        const oldKey = previous && Symbol.for('gold-experience.preview.' + previous.id);
        const old = oldKey && root[oldKey];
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
        // Decoding can yield to page code. Recheck the exact previous owner after it.
        if (previous && !matches(old, previous.id, previous.styleHash))
            return 'conflict';
        if (Object.hasOwn(root, owner) || document.querySelector('style[data-ge-preview="' + id + '"]'))
            return 'conflict';
        const node = document.createElement('style');
        node.setAttribute('data-ge-preview', id);
        node.textContent = css;
        // Keep the same cascade position and the last working rule until the new sheet parses.
        if (old)
            old.node.after(node);
        else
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
        if (old && oldKey && previous) {
            if (!matches(old, previous.id, previous.styleHash) || !matches(root[owner]))
                return 'conflict';
            old.node.remove();
            delete root[oldKey];
        }
        await settle();
        if (old && oldKey && (old.node.isConnected || Object.hasOwn(root, oldKey)))
            return 'conflict';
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
