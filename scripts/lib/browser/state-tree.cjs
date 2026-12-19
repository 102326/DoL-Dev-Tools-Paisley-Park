// Generated from state-tree.cts by TypeScript 6.0.2; source-lf-sha256=feeb3ebb716b0fa8a7480c19247528916415d02708e6205f00e2632c53f56de9
"use strict";
function inspectState(selection) {
    const sc = window.SugarCube;
    const root = sc?.State?.variables;
    if (!root || typeof root !== 'object' || Array.isArray(root))
        return null;
    const rows = [], gaps = [];
    const active = new WeakSet(), found = new Set();
    const start = performance.now();
    let visits = 0, omissions = 0, ignored = 0, bytes = 0, stopped = false;
    const under = (p, r) => p === r || p.startsWith(r + '.') || p.startsWith(r + '[');
    const gap = (path, reason) => {
        omissions++;
        if (gaps.length < 128)
            gaps.push({ path, reason });
    };
    function limit() { if (!stopped) {
        stopped = true;
        gap(null, 'limit');
    } }
    function put(path, v) {
        bytes += path.length * 3 + 52 + (typeof v === 'string' ? v.length * 6 : 0);
        if (bytes > 2200000 || rows.length >= 30000)
            return limit();
        rows.push([path, v]);
    }
    function walk(value, path, depth, selected) {
        if (stopped)
            return;
        if (depth > 24 || path.length > 384) {
            gap(null, 'limit');
            return;
        }
        if (!selected && path)
            selected = selection.paths.includes(path);
        if (selected && path)
            found.add(path);
        if (value === null || typeof value !== 'object') {
            if (!selected)
                return;
            if (value === null || typeof value === 'boolean')
                put(path, value);
            else if (typeof value === 'number') {
                if (Number.isFinite(value))
                    put(path, Object.is(value, -0) ? { type: '-0' } : value);
                else
                    put(path, { type: String(value) });
            }
            else if (typeof value === 'string') {
                if (value.length > 32768)
                    gap(path, 'limit');
                else
                    put(path, value);
            }
            else if (value === undefined)
                put(path, { type: 'undefined' });
            else
                gap(path, 'unsupported');
            return;
        }
        if (active.has(value)) {
            gap(path, 'cycle');
            return;
        }
        active.add(value);
        try {
            const array = Array.isArray(value), proto = Object.getPrototypeOf(value);
            // An explicit leaf may be an own data field of a game class (e.g.
            // ClothesItem.name). Never enumerate an entire class as selected state,
            // visit an inherited property or evaluate a getter.
            const objectInstance = !array && proto !== null && proto !== Object.prototype;
            if ((array && proto !== Array.prototype) || (objectInstance && (selected || !path))) {
                gap(path || null, 'unsupported');
                return;
            }
            if (selected && path)
                put(path, array ? { type: 'array', length: value.length } : { type: 'object' });
            const keys = objectInstance
                ? [...new Set(selection.paths.filter(p => under(p, path))
                        .map(p => p.slice(path.length + 1).split(/[.\[\]]/, 1)[0]))]
                : Object.keys(value);
            for (const key of keys) {
                if (stopped)
                    break;
                if (++visits > 60000 || ((visits & 127) === 0 && performance.now() - start > 220)) {
                    limit();
                    break;
                }
                const index = path && /^(0|[1-9][0-9]{0,8})$/.test(key);
                const name = path ? index ? path + '[' + key + ']' : path + '.' + key : '$' + key;
                if (!selected && !selection.paths.some(p => under(p, name)))
                    continue;
                if (selection.ignore.some(r => under(name, r))) {
                    ignored++;
                    continue;
                }
                // The last representable path is the containing subtree. Do
                // not manufacture an invalid child path even for accessors.
                if (depth >= 24) {
                    gap(path || null, 'limit');
                    break;
                }
                if ((!index && !/^[\p{L}_][\p{L}\p{N}_]{0,79}$/u.test(key)) || ['__proto__', 'constructor', 'prototype'].includes(key)) {
                    gap(null, 'key');
                    continue;
                }
                if (/passw|passcode|^pwd$|^pin$|token|secret|credent|session|auth|cookie|email|phoneNumber|account|saveData|input|username|api_?key|private/i.test(key)) {
                    gap(null, 'sensitive');
                    continue;
                }
                if (name.length > 384) {
                    gap(null, 'limit');
                    continue;
                }
                const d = Object.getOwnPropertyDescriptor(value, key);
                if (objectInstance && !d) {
                    if (key in value)
                        gap(name, 'unsupported');
                    continue;
                }
                if (objectInstance && d && !d.enumerable) {
                    gap(name, 'unsupported');
                    continue;
                }
                if (!d || !('value' in d)) {
                    gap(name, 'accessor');
                    continue;
                }
                walk(d.value, name, depth + 1, selected);
            }
        }
        catch {
            gap(path || null, 'unreadable');
        }
        finally {
            active.delete(value);
        }
    }
    walk(root, '', 0, !selection.paths.length);
    if (!omissions)
        for (const p of selection.paths)
            if (!found.has(p) && !selection.ignore.some(r => under(p, r)))
                put(p, { type: 'absent' });
    const story = sc?.Story?.id;
    const identity = JSON.stringify([typeof story === 'string' ? story.slice(0, 256) : null, String(sc?.version ?? '').slice(0, 128)]);
    return { identity, rows, gaps, omissions, ignored };
}
const stateTree = { inspectState };
module.exports = stateTree;
