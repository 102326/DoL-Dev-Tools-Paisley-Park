// Generated from canvas-audit.cts by TypeScript 6.0.2; source-lf-sha256=9817e89bd1ac5b49b97eb9eabf150c28437179c3921fec71a6480f453d60b0eb
"use strict";
const path = require("node:path");
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:timers/promises");
const pages = require("./bound-page.cjs");
const local = require("./local-evidence.cjs");
const probe = require("./browser/canvas-audit.cjs");
const { fail, sha } = local;
const digest = (s) => typeof s === 'string' && s.length <= 32768 ? sha(s) : null;
function options(o) {
    if (o.endpoint !== undefined || o.host !== 'chrome' && !o['target-id'])
        throw fail('INVALID_TARGET');
    if (!o.scope || o.scope.length > 256)
        throw fail('AUDIT_SCOPE');
    const model = o.model === undefined ? null : o.model.split('.');
    if (model && (model.length > 6 || model.some(k => !/^[a-zA-Z_$][\w$]{0,63}$/.test(k) ||
        ['prototype', '__proto__', 'constructor'].includes(k))))
        throw fail('CANVAS_MODEL');
    const enabled = o['observer-instrumentation'] === 'yes', duration = enabled ? Number(o.milliseconds ?? 1000) : 0;
    if (enabled ? (o['test-environment'] !== 'yes' || !Number.isInteger(duration) || duration < 100 || duration > 10000)
        : o['observer-instrumentation'] !== undefined || o.milliseconds !== undefined || o['test-environment'] !== undefined)
        throw fail('CANVAS_OPT_IN');
    const raw = o['layer-offset'] ?? '0';
    if (!/^(?:0|[1-9]\d{0,9})$/.test(raw) || !Number.isSafeInteger(Number(raw)))
        throw fail('CANVAS_LAYER_RANGE');
    return { scope: o.scope, model, duration, layerOffset: Number(raw) };
}
const data = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const number = (v) => typeof v === 'number' && Number.isFinite(v) ? v : null;
const quantity = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null;
const one = (v, choices) => typeof v === 'string' && choices.includes(v) ? v : 'unknown';
const text = (v, pattern) => typeof v === 'string' && v.length <= 120 && pattern.test(v) ? v : null;
const vector = (v, n) => Array.isArray(v) && v.length <= n ? v.map(number) : null;
function surface(r) {
    return data(r) && quantity(r.width) !== null && quantity(r.height) !== null ? { width: r.width, height: r.height } : null;
}
function image(r) {
    if (!data(r))
        return null;
    return { surface: surface(r.surface), srcHash: digest(r.src), declaredHash: digest(r.declared), sameSource: typeof r.sameSource === 'boolean' ? r.sameSource : null,
        status: one(r.status, ['pending', 'available', 'unavailable']), httpStatus: quantity(r.httpStatus),
        width: quantity(r.width), height: quantity(r.height) };
}
const reasons = ['model-ambiguous', 'model-unbound', 'no-layers', 'layer-limit', 'asset-limit', 'resource-ambiguous',
    'layer-unavailable', 'image-unconfirmed', 'source-mismatch', 'draw-limit', 'image-unmapped', 'draw-exception',
    'filter-omitted', 'no-draw-observed', 'canvas-replaced', 'resized', 'model-changed', 'cleanup-conflict', 'sample-failed', 'filter-limit'];
function project(r, duration, offset = 0) {
    const { layers, draws } = r;
    if (!Array.isArray(layers) || layers.length > 128 || !layers.every(data) ||
        (duration ? (!Array.isArray(draws) || draws.length > 128 || !draws.every(data)) : draws !== null) ||
        !Array.isArray(r.gaps) || r.gaps.length > 32 || quantity(r.dropped) === null ||
        (duration ? (r.cleanup !== 'restored' && r.cleanup !== 'conflict') : r.cleanup !== 'not-needed'))
        throw fail('CANVAS_CAPTURE');
    const total = quantity(r.layerCount), count = layers.length;
    if (total === null || offset > total || count !== Math.min(128, total - offset) ||
        layers.some((l, i) => l.index !== offset + i) || count < total && !r.gaps.includes('layer-limit'))
        throw fail('CANVAS_CAPTURE');
    const layerWindow = r.model === 'bound' ? { total, offset, count, nextOffset: offset + count < total ? offset + count : null } : null;
    const modelSource = one(r.modelSource, ['Renderer', 'Renderer.current', 'Renderer.lastModel', 'CanvasModel', 'CanvasModel.current', 'element.model', 'explicit']);
    return { modelSource, layerWindow, width: quantity(r.width), height: quantity(r.height), rect: vector(r.rect, 4), elapsedMs: quantity(r.elapsedMs),
        gaps: r.gaps.map(reason => one(reason, reasons)), model: one(r.model, ['bound', 'unbound', 'ambiguous']), cleanup: r.cleanup,
        dropped: r.dropped, finalComposition: 'unknown', instrumented: one(r.instrumented, ['context', 'prototype', 'none']),
        layers: layers.map((l) => ({ index: quantity(l.index), z: number(l.z), show: typeof l.show === 'boolean' ? l.show : null,
            alpha: number(l.alpha), brightness: number(l.brightness), contrast: number(l.contrast), desaturate: typeof l.desaturate === 'boolean' ? l.desaturate : null,
            dx: number(l.dx), dy: number(l.dy), blend: text(l.blend, /^#[a-fA-F0-9]{3,8}$/),
            nameHash: digest(l.name), modNameHash: digest(l.modName),
            cachedSurface: surface(l.cachedSurface), imageSrcMatches: typeof l.imageSrcMatches === 'boolean' ? l.imageSrcMatches : null,
            cacheMatches: typeof l.cacheMatches === 'boolean' ? l.cacheMatches : null,
            filterHashes: Array.isArray(l.filters) ? l.filters.slice(0, 16).map(digest) : null, image: image(l.image) })),
        draws: Array.isArray(draws) ? draws.map((d) => ({ index: quantity(d.index), atMs: quantity(d.atMs),
            method: one(d.method, ['drawImage', 'fillRect', 'putImageData', 'clearRect']), outcome: one(d.outcome, ['returned', 'threw']),
            args: vector(d.args, 8), transform: vector(d.transform, 6), alpha: number(d.alpha),
            filter: text(d.filter, /^(?:none|(?:(?:grayscale|brightness|blur|hue-rotate|contrast|opacity|invert|sepia|saturate)\([\d .%+-]+(?:px|deg)?\)\s*)+)$/),
            composite: text(d.composite, /^[a-z-]{1,32}$/), layerCandidates: vector(d.layerCandidates, 128), image: image(d.image) })) : null };
}
async function run(o, ready) {
    const req = options(o);
    if (req.duration && o.out === undefined)
        throw fail('OUTPUT_REQUIRED');
    const out = o.out === undefined ? null : local.fresh(o.out);
    const result = await pages.use(o, async (page) => {
        const expression = '(' + probe.canvas.toString() + ')(' + JSON.stringify(req) + ')';
        const check = (r) => {
            if (!data(r))
                throw fail('CANVAS_CAPTURE');
            if (r.error === 'range')
                throw fail('CANVAS_LAYER_RANGE');
            if (r.error === 'scope')
                throw fail('AUDIT_SCOPE');
            if (r.error === 'active')
                throw fail('CANVAS_ACTIVE');
            if (r.error)
                throw fail('CANVAS_CAPTURE');
            return r;
        };
        const result = (r) => ({ documentHash: page.documentHash, ...project(check(r), req.duration, req.layerOffset) });
        if (!req.duration)
            return result(await page.evaluate(expression));
        const objectGroup = 'canvas-' + (0, node_crypto_1.randomUUID)();
        try {
            const raw = await page.send('Runtime.evaluate', { expression, returnByValue: false, objectGroup });
            const objectId = raw.result?.objectId;
            if (raw.exceptionDetails || typeof objectId !== 'string')
                throw fail('CANVAS_CAPTURE');
            async function call(stop) {
                const response = await page.send('Runtime.callFunctionOn', { objectId, returnByValue: true,
                    functionDeclaration: stop ? 'function(){return this.stop()}' :
                        'function(){return {ready:this.ready,instrumented:this.instrumented,error:this.error}}' });
                if (response.exceptionDetails)
                    throw fail('CANVAS_CAPTURE');
                return check(response.result?.value);
            }
            const initial = await call(false);
            if (initial.ready !== true)
                throw fail('CANVAS_CAPTURE');
            let observed;
            try {
                ready({ status: 'watching', instrumented: one(initial.instrumented, ['context', 'prototype']), durationMs: req.duration });
                await (0, promises_1.setTimeout)(req.duration);
            }
            finally {
                observed = await call(true);
            }
            return result(observed);
        }
        finally {
            await page.send('Runtime.releaseObjectGroup', { objectGroup });
        }
    });
    const status = result.cleanup === 'conflict' ? 'cleanup-conflict' : result.gaps.length ? 'partial' : 'observed';
    if (out) {
        local.directory(out);
        local.save(path.join(out, 'canvas.json'), { schemaVersion: 1, status, scopeHash: sha(req.scope), modelHash: digest(o.model),
            requestedMs: req.duration, requiresPrivacyReview: true, ...result });
    }
    return { status, layers: result.layers.length, draws: result.draws?.length ?? null, gaps: result.gaps,
        model: result.model, modelSource: result.modelSource, layerWindow: result.layerWindow,
        declaredShown: result.layers.filter(layer => layer.show === true).length,
        sourceCanvases: result.layers.filter(layer => layer.image?.surface).length,
        cachedCanvases: result.layers.filter(layer => layer.cachedSurface).length,
        imagesAvailable: result.layers.filter(layer => layer.image?.status === 'available').length,
        hasArea: typeof result.rect?.[2] === 'number' && typeof result.rect[3] === 'number'
            ? result.rect[2] > 0 && result.rect[3] > 0 : null, ...(out ? { evidence: 'canvas.json' } : {}) };
}
const api = { options, project, run };
module.exports = api;
