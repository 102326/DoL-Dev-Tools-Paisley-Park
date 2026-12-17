// Generated from canvas-audit.cts by TypeScript 6.0.2; source-lf-sha256=ac35a23ab36e78add274a1fbb828dd80d8ecead9f614950063bfde8514f820fa
"use strict";
// Serialized into a single bound main world. This never calls getContext,
// replays a draw or reads a pixel. An explicit sample installs a temporary tap.
function canvas(req) {
    const key = Symbol.for('gold-experience.canvas-audit.v1');
    const slot = window;
    if (req.duration && Object.getOwnPropertyDescriptor(slot, key))
        return { error: 'active' };
    const locate = () => {
        try {
            const nodes = document.querySelectorAll(req.scope);
            if (nodes.length === 1 && nodes[0] instanceof HTMLCanvasElement)
                return nodes[0];
        }
        catch { /* invalid selector */ }
        return null;
    };
    const selected = locate();
    if (!selected)
        return { error: 'scope' };
    const gaps = new Set();
    const data = (o, k) => {
        if (!o || typeof o !== 'object' && typeof o !== 'function')
            return;
        return Object.getOwnPropertyDescriptor(o, k)?.value;
    };
    const resolve = (route) => route.reduce((obj, k) => data(obj, k), window);
    const num = (v) => typeof v === 'number' && Number.isFinite(v) ? v : null;
    const bool = (v) => typeof v === 'boolean' ? v : null;
    const label = (v) => typeof v === 'string' && v.length <= 160 ? v : null;
    const bounded = (v, pattern) => typeof v === 'string' && v.length <= 120 && pattern.test(v) ? v : null;
    const width = selected.width, height = selected.height, rect = selected.getBoundingClientRect();
    const routes = req.model ? [req.model] : [['Renderer'], ['Renderer', 'current'], ['Renderer', 'lastModel'], ['CanvasModel'], ['CanvasModel', 'current']];
    const bind = (model) => {
        const values = ['canvas', 'ctx', 'context'].map(k => data(model, k));
        const ctx = values.find(v => v instanceof CanvasRenderingContext2D && v.canvas === selected);
        if (!ctx && !values.includes(selected))
            return false;
        if (values.some(v => v instanceof HTMLCanvasElement && v !== selected || v instanceof CanvasRenderingContext2D && v.canvas !== selected))
            return false;
        return !!data(model, 'layers') && typeof data(model, 'layers') === 'object';
    };
    const discover = () => {
        const options = routes.map(resolve);
        if (!req.model)
            options.push(data(selected, 'model'));
        return [...new Set(options)].filter(bind);
    };
    const models = discover();
    const model = models.length === 1 ? models[0] : null;
    if (!model)
        gaps.add(models.length ? 'model-ambiguous' : 'model-unbound');
    const context = ['canvas', 'ctx', 'context'].map(k => data(model, k)).find((v) => v instanceof CanvasRenderingContext2D && v.canvas === selected);
    const modelSource = !model ? null : req.model ? 'explicit' : routes.find(r => resolve(r) === model)?.join('.') ?? 'element.model';
    const list = data(model, 'layers');
    const names = list ? Object.keys(list) : [];
    if (model && !names.length)
        gaps.add('no-layers');
    if (req.layerOffset > 0 && req.layerOffset >= names.length)
        return { error: 'range' };
    if (names.length > 128 || req.layerOffset > 0)
        gaps.add('layer-limit');
    const images = new Map();
    let totalChars = 0;
    const asset = (src) => {
        if (typeof src !== 'string' || !src)
            return null;
        if (src.length > 32768 || totalChars + src.length > 262144) {
            gaps.add('asset-limit');
            return null;
        }
        try {
            const url = new URL(src, document.baseURI).href;
            if (url.length > 32768)
                return null;
            totalChars += url.length;
            return url;
        }
        catch {
            return null;
        }
    };
    // A renderer can use a canvas for both its decoded and processed surfaces.
    // Record object relationships only. A backing store is not a decoded image.
    const surface = (item) => item instanceof HTMLCanvasElement ? { width: item.width, height: item.height } : null;
    const cache = modelSource?.startsWith('Renderer') ? resolve(['Renderer', 'ImageCaches']) : undefined;
    const image = (item, declared) => {
        const img = item instanceof HTMLImageElement ? item : null;
        const actual = img?.currentSrc || img?.src;
        const src = asset(actual), desired = asset(declared);
        const ids = src ? performance.getEntriesByName(src, 'resource') : [];
        const httpStatus = ids.length === 1 && ids[0].responseStatus >= 100 ? ids[0].responseStatus : null;
        if (ids.length > 1)
            gaps.add('resource-ambiguous');
        return { surface: surface(item), src, declared: desired, sameSource: src && desired ? src === desired : null, httpStatus,
            width: img?.naturalWidth ?? null, height: img?.naturalHeight ?? null,
            status: !img ? 'unknown' : !img.complete ? 'pending' : img.naturalWidth > 0 ? 'available' : 'unavailable' };
    };
    const layerInputs = names.slice(req.layerOffset, req.layerOffset + 128).map(name => {
        const layer = data(list, name);
        return { name, layer, item: data(layer, 'image') ?? data(layer, 'img'), src: data(layer, 'src'),
            cached: data(layer, 'cachedImage'), imageSrc: data(layer, 'imageSrc') };
    });
    const layers = layerInputs.map(({ name, layer, item, src, cached, imageSrc }, row) => {
        const index = req.layerOffset + row;
        if (!layer || typeof layer !== 'object')
            gaps.add('layer-unavailable');
        for (const source of new Set([item, cached])) {
            if (source && typeof source === 'object')
                images.set(source, [...images.get(source) || [], index]);
        }
        const key = typeof src === 'string' && src.length > 0 && src.length <= 32768 ? src : null;
        const entry = key ? data(cache, key) : undefined;
        const imageSrcMatches = key && typeof imageSrc === 'string' && imageSrc ? key === imageSrc : null;
        if (imageSrcMatches === false)
            gaps.add('source-mismatch');
        const filters = data(layer, 'filters');
        const info = image(item, src);
        if (Array.isArray(filters) && filters.length > 16)
            gaps.add('filter-limit');
        if (info.status === 'unknown' || info.status === 'pending')
            gaps.add('image-unconfirmed');
        if (info.sameSource === false)
            gaps.add('source-mismatch');
        return { index, name: label(data(layer, 'name') ?? name), modName: label(data(layer, 'modName') ?? data(layer, 'mod')),
            z: num(data(layer, 'z') ?? data(layer, 'zIndex')), show: bool(data(layer, 'show')), alpha: num(data(layer, 'alpha')),
            brightness: num(data(layer, 'brightness')), contrast: num(data(layer, 'contrast')), desaturate: bool(data(layer, 'desaturate')),
            blend: bounded(data(layer, 'blend'), /^#[a-fA-F0-9]{3,8}$/), dx: num(data(layer, 'dx')), dy: num(data(layer, 'dy')),
            filters: Array.isArray(filters) ? Array.from({ length: Math.min(16, filters.length) }, (_, i) => label(data(filters, String(i)))) : null,
            image: info, cachedSurface: surface(cached), imageSrcMatches,
            cacheMatches: entry && item && typeof entry === 'object' ? entry === item : null };
    });
    const draws = [];
    let dropped = 0, active = true, stopped = false, timer;
    const started = performance.now();
    const holder = context ?? CanvasRenderingContext2D.prototype;
    const owned = [];
    function record(ctx, method, args, outcome) {
        if (!active || ctx.canvas !== selected)
            return;
        if (draws.length >= 128) {
            dropped++;
            gaps.add('draw-limit');
            return;
        }
        const first = method === 'drawImage' || method === 'putImageData' ? 1 : 0;
        const source = method === 'drawImage' ? args[0] : null;
        const layerCandidates = images.get(source) ?? [];
        if (method === 'drawImage' && layerCandidates.length !== 1)
            gaps.add('image-unmapped');
        if (outcome === 'threw')
            gaps.add('draw-exception');
        const matrix = ctx.getTransform();
        const filter = bounded(ctx.filter, /^(?:none|(?:(?:grayscale|brightness|blur|hue-rotate|contrast|opacity|invert|sepia|saturate)\([\d .%+-]+(?:px|deg)?\)\s*)+)$/);
        if (!filter)
            gaps.add('filter-omitted');
        draws.push({ index: draws.length, atMs: Math.round(performance.now() - started), method, outcome,
            args: args.slice(first, first + 8).map(num), transform: [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].map(num),
            alpha: num(ctx.globalAlpha), filter, composite: bounded(ctx.globalCompositeOperation, /^[a-z-]+$/),
            layerCandidates, image: source instanceof HTMLImageElement || source instanceof HTMLCanvasElement ? image(source, null) : null });
    }
    function stop() {
        if (stopped)
            return { error: 'expired' };
        stopped = true;
        active = false;
        clearTimeout(timer);
        let conflicts = 0;
        for (const { method, wrapped, before } of owned) {
            try {
                const now = Object.getOwnPropertyDescriptor(holder, method);
                if (now?.value !== wrapped || !now?.writable || !now.configurable || now.enumerable !== (before?.enumerable ?? false)) {
                    conflicts++;
                    continue;
                }
                if (before)
                    Object.defineProperty(holder, method, before);
                else if (!Reflect.deleteProperty(holder, method))
                    conflicts++;
            }
            catch {
                conflicts++;
            }
        }
        if (req.duration) {
            if (Object.getOwnPropertyDescriptor(slot, key)?.value !== capture || !Reflect.deleteProperty(slot, key))
                conflicts++;
            if (draws.length === 0)
                gaps.add('no-draw-observed');
            if (locate() !== selected)
                gaps.add('canvas-replaced');
            if (selected?.width !== width || selected?.height !== height)
                gaps.add('resized');
            if (model) {
                const after = discover();
                const currentNames = Object.keys(list);
                if (after.length !== 1 || after[0] !== model || data(model, 'layers') !== list || currentNames.length !== names.length ||
                    layerInputs.some(({ name }, i) => currentNames[req.layerOffset + i] !== name) ||
                    layerInputs.some(({ name, layer, item, src, cached, imageSrc }) => data(list, name) !== layer ||
                        data(layer, 'cachedImage') !== cached || data(layer, 'imageSrc') !== imageSrc || (data(layer, 'image') ?? data(layer, 'img')) !== item ||
                        data(layer, 'src') !== src))
                    gaps.add('model-changed');
            }
        }
        if (conflicts)
            gaps.add('cleanup-conflict');
        return { width, height, rect: [rect.x, rect.y, rect.width, rect.height], model: model ? 'bound' : models.length ? 'ambiguous' : 'unbound',
            modelSource, layerCount: names.length, layers, draws: req.duration ? draws : null, dropped, gaps: [...gaps], finalComposition: 'unknown',
            instrumented: req.duration ? (context ? 'context' : 'prototype') : 'none',
            elapsedMs: Math.round(performance.now() - started), cleanup: conflicts ? 'conflict' : req.duration ? 'restored' : 'not-needed' };
    }
    const capture = Object.freeze({}); // Only an exclusion marker. CDP holds the stop function.
    if (!req.duration)
        return stop();
    try {
        Object.defineProperty(slot, key, { configurable: true, value: capture });
        timer = window.setTimeout(stop, req.duration + 3000);
        for (const method of ['drawImage', 'fillRect', 'putImageData', 'clearRect']) {
            const before = Object.getOwnPropertyDescriptor(holder, method);
            const original = (before ?? Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, method))?.value;
            if (typeof original !== 'function' || before && (!before.writable || !before.configurable))
                throw Error();
            const wrapper = function (...args) {
                let returned = false;
                try {
                    const result = Reflect.apply(original, this, args);
                    returned = true;
                    return result;
                }
                finally {
                    try {
                        record(this, method, args, returned ? 'returned' : 'threw');
                    }
                    catch {
                        gaps.add('sample-failed');
                    }
                }
            };
            Object.defineProperty(holder, method, { enumerable: before?.enumerable ?? false, writable: true, configurable: true, value: wrapper });
            owned.push({ method, wrapped: wrapper, before });
        }
        return { ready: true, instrumented: context ? 'context' : 'prototype', stop };
    }
    catch {
        stop();
        return { error: 'install' };
    }
}
const api = { canvas };
module.exports = api;
