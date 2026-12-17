// Generated from patch-audit.cts by TypeScript 6.0.2; source-lf-sha256=ecd717aa4c74b6a84be322534fa8f305c4767b42352436c768f64197f50b29ff
"use strict";
function passage(name, widget, observe) {
    const game = window.SugarCube;
    let status = 'unavailable', text = null, record, registered = null;
    try {
        record = observe();
    }
    catch {
        record = { status: 'unsupported' };
    }
    try {
        const story = game?.Story;
        let source;
        const found = story?.has?.(name);
        if (found === true)
            source = story?.get?.(name)?.text;
        else {
            if (found === false)
                status = 'absent';
            // SugarCube can keep tagged widgets outside the ordinary passage table.
            const widgets = story?.getWidgets?.() ?? story?.getAllWidget?.();
            if (Array.isArray(widgets)) {
                if (widgets.length > 4096)
                    status = 'content-limit';
                else {
                    const matches = widgets.filter(p => (p?.name ?? p?.title) === name);
                    if (matches.length === 1)
                        source = matches[0]?.text;
                    else if (matches.length > 1)
                        status = 'ambiguous';
                }
            }
        }
        if (typeof source === 'string') {
            if (source.length > 131072)
                status = 'content-limit';
            else {
                status = 'read';
                text = source;
            }
        }
    }
    catch {
        status = 'unavailable';
    }
    let handler = null;
    if (widget) {
        try {
            const found = game?.Macro?.has?.(widget);
            if (typeof found === 'boolean')
                registered = found;
            if (registered) {
                const macro = game?.Macro?.get?.(widget);
                if (macro && typeof macro === 'object') {
                    const property = Object.getOwnPropertyDescriptor(macro, 'handler');
                    if (property && 'value' in property && typeof property.value === 'function') {
                        const source = Function.prototype.toString.call(property.value);
                        if (source.length <= 32768 && !source.includes('[native code]'))
                            handler = source;
                    }
                }
            }
        }
        catch { /* A declaration in Story does not prove registration. */ }
    }
    return { status, text, registered, handler, record };
}
// This is a bounded look at visible author declarations. Unsupported cascade
// mechanisms leave the browser's computed value intact but disable attribution.
function cascade(scope, property) {
    let nodes;
    try {
        nodes = document.querySelectorAll(scope);
    }
    catch {
        return null;
    }
    if (nodes.length !== 1 || !(nodes[0] instanceof HTMLElement || nodes[0] instanceof SVGElement))
        return null;
    const el = nodes[0], gaps = new Set(), started = performance.now();
    const candidates = [];
    let count = 0;
    const clean = (s) => {
        if (!s || s.length > 180 || /[\\'"@;{}]|(?:url|image-set|image|attr|element|var|env)\s*\(|\b(?:https?|data|file):/i.test(s) ||
            !/^[\w .%()+,/#*-]+$/.test(s)) {
            gaps.add('value-omitted');
            return null;
        }
        return s;
    };
    if (!CSS.supports(property, 'initial') || property.startsWith('--'))
        return { unsupported: true };
    const computed = clean(getComputedStyle(el).getPropertyValue(property));
    if (el.getAnimations().length)
        gaps.add('animation');
    const inspect = (style, sheet, rule, owner, selector) => {
        if ((/^(?:margin|padding|border|inset|width|height|top|right|bottom|left)/.test(property) &&
            Array.from(style).some(p => /-(?:block|inline)(?:-|$)/.test(p))) || style.getPropertyValue('all'))
            gaps.add('complex-cascade');
        const v = style.getPropertyValue(property);
        if (!v)
            return;
        if (candidates.length >= 64) {
            gaps.add('limit');
            return;
        }
        let weight = [1, 0, 0, 0];
        if (selector !== null) {
            // Restrict specificity comparisons to small, ordinary compound selectors.
            if (!/^(?:\*|[a-zA-Z][\w-]*)?(?:[.#][a-zA-Z_-][\w-]*)*$/.test(selector)) {
                gaps.add('complex-selector');
                weight = null;
            }
            else
                weight = [0, (selector.match(/#/g) || []).length, (selector.match(/\./g) || []).length, /^[a-zA-Z]/.test(selector) ? 1 : 0];
        }
        if (/^(?:inherit|unset|revert(?:-layer)?|initial)$/i.test(v))
            gaps.add('complex-cascade');
        candidates.push({ sheet, rule, declaration: sheet < 0 ? 'inline' : 'stylesheet',
            owner: owner?.getAttribute('data-mod')?.slice(0, 160) || null, sheetId: owner?.id.slice(0, 160) || null,
            selector: selector && selector.length <= 128 && weight ? selector : null, value: clean(v),
            important: style.getPropertyPriority(property) === 'important', weight });
    };
    const walk = (list, sheet, owner, prefix) => {
        if (prefix.length > 8) {
            gaps.add('limit');
            return;
        }
        for (let j = 0; j < list.length; j++) {
            if (++count > 5000 || performance.now() - started > 150) {
                gaps.add('limit');
                break;
            }
            const r = list[j], index = prefix.concat(j);
            if (r instanceof CSSStyleRule) {
                if (r.cssRules?.length)
                    gaps.add('complex-cascade');
                if (r.selectorText.length > 1024) {
                    gaps.add('limit');
                    continue;
                }
                if (el.matches(r.selectorText))
                    inspect(r.style, sheet, index, owner, r.selectorText);
            }
            else if (r instanceof CSSMediaRule) {
                if (matchMedia(r.conditionText).matches)
                    walk(r.cssRules, sheet, owner, index);
            }
            else if (r instanceof CSSSupportsRule) {
                if (CSS.supports(r.conditionText))
                    walk(r.cssRules, sheet, owner, index);
            }
            else if (r instanceof CSSGroupingRule) {
                gaps.add('complex-cascade');
                walk(r.cssRules, sheet, owner, index);
            }
            else if (!(r instanceof CSSFontFaceRule || r instanceof CSSKeyframesRule)) {
                gaps.add('complex-cascade');
            }
        }
    };
    const sheets = Array.from(document.styleSheets).concat(document.adoptedStyleSheets || []);
    if (sheets.length > 256)
        gaps.add('limit');
    for (const [i, sheet] of sheets.slice(0, 256).entries()) {
        try {
            if (!sheet.disabled && (!sheet.media.mediaText || matchMedia(sheet.media.mediaText).matches)) {
                walk(sheet.cssRules, i, sheet.ownerNode instanceof Element ? sheet.ownerNode : null, []);
            }
        }
        catch {
            gaps.add('stylesheet-unavailable');
        }
        if (gaps.has('limit'))
            break;
    }
    inspect(el.style, -1, [], el, null);
    if (!candidates.length)
        gaps.add('no-direct-declaration');
    let likelyDeclaration = null;
    if (!gaps.size) {
        const weights = candidates.map(c => [Number(c.important), ...c.weight]);
        likelyDeclaration = weights.reduce((best, v, i) => {
            const d = v.findIndex((part, n) => part !== weights[best][n]);
            return d < 0 || v[d] > weights[best][d] ? i : best;
        }, 0);
    }
    // A computed value can belong to a hidden or covered element.
    const rect = el.getBoundingClientRect(), hasArea = rect.width > 0 && rect.height > 0;
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const inViewport = hasArea && rect.left < innerWidth && rect.top < innerHeight && rect.right > 0 && rect.bottom > 0;
    const hit = inViewport && x >= 0 && x < innerWidth && y >= 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
    const cssVisible = el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? null;
    const surface = { hasArea, cssVisible, inViewport, centerHit: hit ? el === hit || el.contains(hit) : null };
    return { unsupported: false, computed, candidates, likelyDeclaration, surface, gaps: [...gaps] };
}
const probe = { passage, cascade };
module.exports = probe;
