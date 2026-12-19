// Generated from game-dol-provider.cts by TypeScript 6.0.2; source-lf-sha256=197620ce60004f2a4116ede631ea200982514bb9cb0b3c0ec35e1c6b703bd5f6
"use strict";
function reader() {
    const state = window.SugarCube?.State;
    const roots = document.querySelectorAll('#passages > .passage');
    // Public observations expose presence only. Actual names belong to the
    // explicit gameplay view, including rooms added by community mods.
    const passage = typeof state?.passage === 'string' && state.passage ? 'present' : 'unknown';
    const matches = roots.length === 1 && roots[0].getAttribute('data-passage') === state?.passage;
    const blocked = document.documentElement.classList.contains('ui-open') ||
        [...document.querySelectorAll('.dgu-surface, [aria-modal="true"]')].some(n => {
            const s = getComputedStyle(n), r = n.getBoundingClientRect();
            return n.isConnected && r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility === 'visible';
        });
    const turns = Number.isSafeInteger(state?.turns) ? state.turns : null;
    const time = Number.isFinite(state?.variables?.timeStamp) ? state.variables.timeStamp : null;
    return { passage, matches, blocked, turns, time,
        location: typeof state?.variables?.location === 'string' && state.variables.location ? 'present' : 'unknown' };
}
function gameplayReader(controlProbe, inspectControls = false, summaryOnly = false) {
    const state = window.SugarCube?.State, roots = document.querySelectorAll('#passages > .passage');
    const bounded = (value) => typeof value === 'string' && value.length <= 128 && !/[\u0000-\u001f]/.test(value) ? value : null;
    const passage = bounded(state?.passage), location = bounded(state?.variables?.location);
    const domAgrees = roots.length === 1 && roots[0].getAttribute('data-passage') === passage && passage !== null;
    const dialog = document.documentElement.classList.contains('ui-open') ? document.querySelector('#ui-dialog-body') : null;
    const surfaces = [...document.querySelectorAll('.dgu-surface, [aria-modal="true"]')].filter(n => {
        const r = n.getBoundingClientRect(), s = getComputedStyle(n);
        return n.isConnected && r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility === 'visible';
    });
    const scope = dialog || (surfaces.length === 1 ? surfaces[0] : roots[0]);
    // Only the standalone Debug view widens discovery. Never change a GER Decision's inputs.
    const standard = 'a.link-internal, button, [role="button"], label:has(> input.macro-radiobutton[type="radio"])';
    const discover = standard + (inspectControls ? ', .link-internal, .macro-link, a:not([href])' : '');
    const nodes = scope ? scope.querySelectorAll(discover) : [];
    const rail = inspectControls && !dialog && !surfaces.length && roots.length === 1 ? document.querySelector('#ui-bar') : null;
    const side = rail && !scope?.contains(rail) ? rail.querySelectorAll(discover) : [];
    const total = nodes.length + side.length;
    const choices = [];
    const hits = { self: 0, descendant: 0, blocked: 0, 'outside-viewport': 0, 'no-hit': 0 };
    // Explicit private Gameplay context, excluding forms/save lists and never input values.
    let narrative = '', narrativeTruncated = false;
    if (!summaryOnly && scope && document.createTreeWalker) {
        const walker = document.createTreeWalker(scope, 4);
        let n, scannedText = 0, visibleText = 0;
        while ((n = walker.nextNode())) {
            // SugarCube emits hundreds of whitespace nodes while evaluating widgets.
            // Keep traversal bounded without charging those against readable context.
            if (++scannedText > 4096) {
                narrativeTruncated = true;
                break;
            }
            const parent = n.parentElement;
            if (!parent || parent.closest('script,style,form,input,textarea,select,#saves,.saveList,.dgs-host,[data-save-slot]'))
                continue;
            const style = getComputedStyle(parent);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')
                continue;
            const part = (n.textContent || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
            if (!part)
                continue;
            if (++visibleText > 256) {
                narrativeTruncated = true;
                break;
            }
            const joined = (narrative ? narrative + ' ' : '') + part;
            if (joined.length > 2048) {
                narrative = joined.slice(0, 2048);
                narrativeTruncated = true;
                break;
            }
            narrative = joined;
        }
    }
    function selectorFor(node) {
        const parts = [];
        let n = node;
        while (n && n !== document.documentElement && parts.length < 16) {
            const tag = n.tagName?.toLowerCase(), parent = n.parentElement;
            if (!/^[a-z][a-z0-9-]*$/.test(tag || '') || !parent)
                return null;
            const index = Array.prototype.indexOf.call(parent.children, n);
            if (index < 0)
                return null;
            parts.unshift(tag + ':nth-child(' + (index + 1) + ')');
            n = parent;
        }
        if (n !== document.documentElement)
            return null;
        const selector = 'html > ' + parts.join(' > ');
        return selector.length <= 256 && document.querySelectorAll(selector).length === 1 ? selector : null;
    }
    function region(node, sidebar) {
        if (sidebar)
            return '#ui-bar';
        for (let p = node.parentElement; p && p !== scope; p = p.parentElement) {
            if (/^[a-zA-Z_][\w-]{0,63}$/.test(p.id))
                return '#' + p.id;
        }
        return dialog ? '#ui-dialog-body' : surfaces.length ? 'overlay' : '#passages';
    }
    // Describe only the element at the centre. Never include its text or input value.
    function center(node, hit, inside) {
        if (!inside)
            return { status: 'outside-viewport' };
        if (!hit)
            return { status: 'no-hit' };
        if (hit === node || node.contains(hit))
            return { status: hit === node ? 'self' : 'descendant' };
        const cls = hit.classList?.[0];
        return { status: 'blocked', by: hit.tagName.toLowerCase() + (cls && /^[\w-]{1,48}$/.test(cls) ? '.' + cls : '') };
    }
    let scanned = 0;
    for (let i = 0; i < Math.min(total, 512) && choices.length < 64; i++) {
        scanned++;
        const sidebar = i >= nodes.length, node = sidebar ? side[i - nodes.length] : nodes[i];
        // A visible passage may become inert behind a drawer. Its blocker is a useful fact.
        const inert = inspectControls && !!node.closest('[inert]');
        const observationOnly = inspectControls && (sidebar || inert || !node.matches(standard));
        if (inspectControls && (node.closest('form,#saves,.saveList,.dgs-host,.dgs-shell,[data-save-slot],[contenteditable],[hidden],[aria-hidden="true"]') ||
            node.querySelector('input:not(.macro-radiobutton),textarea,select,[contenteditable]')))
            continue;
        if (observationOnly && node.tagName === 'A' && !node.matches('a.link-internal,a.macro-link,[role=link],[role=button],[data-passage],[tabindex],[onclick]') &&
            typeof node.onclick !== 'function')
            continue;
        const r = node.getBoundingClientRect(), style = getComputedStyle(node);
        if (node.tagName === 'LABEL' && (state?.variables?.combat !== 1 || node.querySelectorAll('input').length !== 1 || node.querySelector('select,textarea') || node.closest('form')))
            continue;
        if (!node.isConnected || r.width <= 0 || r.height <= 0 || style.display === 'none' || style.visibility !== 'visible' || style.opacity === '0')
            continue;
        if (observationOnly) {
            let transparent = false;
            for (let p = node.parentElement; p; p = p.parentElement)
                if (getComputedStyle(p).opacity === '0') {
                    transparent = true;
                    break;
                }
            if (transparent)
                continue;
        }
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const inside = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight;
        const hit = inside ? document.elementFromPoint(x, y) : null;
        const centerHit = inspectControls ? center(node, hit, inside) : null;
        if (centerHit)
            hits[centerHit.status]++;
        if (summaryOnly) {
            choices.push({});
            continue;
        }
        const rawLabel = node.getAttribute('aria-label') || node.textContent || '';
        const control = observationOnly ? { safe: false, reason: 'observation-only', actionable: false } : controlProbe?.(node);
        choices.push({ index: i, selector: selectorFor(node), safe: control?.safe === true, requiresQuote: control?.requiresQuote === true, riskReason: control?.reason ?? null, tag: node.tagName.toLowerCase(), label: rawLabel.trim().slice(0, 160), labelTruncated: rawLabel.trim().length > 160,
            ...(inspectControls ? { region: region(node, sidebar), centerHit, observationOnly, inert } : {}),
            destination: bounded(node.getAttribute('data-passage')),
            linkDestinationKind: node.getAttribute('href') ? node.getAttribute('href').startsWith('#') ? 'fragment' : 'requires-review' : 'not-present',
            credentialForm: !!node.closest('form')?.querySelector('input[type="password"]'),
            scrollEligible: control?.scrollEligible === true,
            centerActionable: control ? control.actionable === true : node.isConnected && !node.matches(':disabled, [aria-disabled="true"]') && !node.closest('[inert]') &&
                r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility === 'visible' && style.opacity !== '0' &&
                style.pointerEvents !== 'none' && !!hit && (hit === node || node.contains(hit)) });
    }
    const controls = { visible: choices.length, hits, truncated: scanned < total };
    if (summaryOnly)
        return controls;
    return { source: 'original game state and current visible control metadata; choices require Agent interpretation', passage, location, domAgrees, turns: state?.turns ?? null, time: state?.variables?.timeStamp ?? null,
        ...(inspectControls ? { controls } : {}),
        surface: dialog ? 'sugarcube-dialog' : surfaces.length === 1 ? 'overlay' : surfaces.length > 1 ? 'ambiguous-overlays' : 'passage',
        narrative, narrativeTruncated, choices, choicesTruncated: scanned < total, candidateControls: total, scannedControls: scanned,
        stateReadable: Number.isSafeInteger(state?.turns) && Number.isFinite(state?.variables?.timeStamp),
        privacy: 'private bounded visible gameplay context and labels; no save body, input value or inventory' };
}
function controlReader(rawNode) {
    const node = rawNode;
    const state = window.SugarCube?.State, roots = document.querySelectorAll('#passages > .passage');
    const label = (node.getAttribute('aria-label') || node.textContent || '').trim().slice(0, 256);
    const href = node.getAttribute('href');
    const saveContext = !!node.closest('#saves, .dgs-host, .dgs-shell, .dgs-layout, .saveList, [data-save-slot]');
    const saveRead = node.matches('.dgs-load, .loadButton, .load, .dgs-item:not(.dgs-empty-slot), .ui-close') || /^(读取|加载|Load|取消|Cancel|关闭|Close)$/i.test(label);
    const destructive = node.matches('.deleteButton, .saveButton, .dgs-delete, [data-action="delete-save"], [data-action="overwrite-save"]') ||
        /(?:删除|覆盖|清空|Delete|Overwrite).{0,20}(?:存档|Save)|(?:存档|Save).{0,20}(?:删除|覆盖|清空|Delete|Overwrite)/i.test(label) || saveContext && !saveRead;
    const external = !!href && !href.startsWith('#') && !/^javascript:void\(0\);?$/.test(href);
    const credentials = !!node.closest('form')?.querySelector('input[type="password"]');
    const requiresQuote = !!node.closest('#buy-send-home,#buy-and-wear,.buy-button,[data-action="buy"],[data-action="sell"]');
    const gameControl = !!node.closest('#passages, #ui-dialog, #ui-bar, .dgu-surface');
    const r = node.getBoundingClientRect(), style = getComputedStyle(node), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const hit = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null;
    const dialogOpen = document.documentElement.classList.contains('ui-open');
    const dialog = dialogOpen ? document.querySelector('#ui-dialog-body') : null;
    const surfaces = [...document.querySelectorAll('.dgu-surface, [aria-modal="true"]')].filter(n => {
        const rect = n.getBoundingClientRect(), s = getComputedStyle(n);
        return n.isConnected && rect.width > 0 && rect.height > 0 && s.display !== 'none' && s.visibility === 'visible';
    });
    const scope = dialogOpen ? dialog : surfaces.length === 1 ? surfaces[0] : surfaces.length === 0 ? roots[0] : null;
    let ancestorsVisible = true;
    for (let ancestor = node; ancestor; ancestor = ancestor.parentElement) {
        const s = getComputedStyle(ancestor);
        if (s.display === 'none' || s.visibility !== 'visible' || s.opacity === '0' || s.pointerEvents === 'none') {
            ancestorsVisible = false;
            break;
        }
    }
    const scrollEligible = node.isConnected && roots.length === 1 && scope?.contains(node) === true &&
        !node.matches(':disabled, [aria-disabled="true"]') && !node.closest('[inert]') && ancestorsVisible &&
        Number.isFinite(x) && Number.isFinite(y) && r.width > 0 && r.height > 0 &&
        (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight);
    return { passage: typeof state?.passage === 'string' && state.passage.length <= 128 ? state.passage : null,
        domAgrees: roots.length === 1 && roots[0].getAttribute('data-passage') === state?.passage,
        turns: Number.isSafeInteger(state?.turns) ? state.turns : null, time: Number.isFinite(state?.variables?.timeStamp) ? state.variables.timeStamp : null,
        safe: gameControl && !destructive && !external && !credentials, requiresQuote, scrollEligible,
        reason: destructive ? 'save-write-or-destruction' : external ? 'external-system' : credentials ? 'credentials' : !gameControl ? 'unverified-game-control' : null,
        actionable: node.isConnected && roots.length === 1 && scope?.contains(node) === true && ancestorsVisible && !node.matches(':disabled, [aria-disabled="true"]') && !node.closest('[inert]') && r.width > 0 && r.height > 0 &&
            style.display !== 'none' && style.visibility === 'visible' && style.opacity !== '0' && style.pointerEvents !== 'none' && !!hit && (hit === node || node.contains(hit)) };
}
module.exports = { reader, gameplayReader, controlReader };
