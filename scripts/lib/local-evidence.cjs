// Generated from local-evidence.cts by TypeScript 6.0.2; source-lf-sha256=52d0a9b16ff9d060c0f412c38bb017d96486f584867e39e49f5f838a4a613757
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const node_crypto_1 = require("node:crypto");
const fail = (code) => Object.assign(Error(code), { code });
const sha = (bytes) => (0, node_crypto_1.createHash)('sha256').update(bytes).digest('hex');
function fresh(file) {
    if (typeof file !== 'string' || !file.trim())
        throw fail('INVALID_CLI_ARGUMENTS');
    const resolved = path.resolve(file);
    if (fs.lstatSync(resolved, { throwIfNoEntry: false }))
        throw fail('OUTPUT_EXISTS');
    if (!fs.statSync(path.dirname(resolved), { throwIfNoEntry: false })?.isDirectory())
        throw fail('OUTPUT_PARENT');
    return resolved;
}
function directory(dir) {
    try {
        fs.mkdirSync(dir, { mode: 0o700 });
    }
    catch (e) {
        if (e.code === 'EEXIST')
            throw fail('OUTPUT_EXISTS');
        throw fail('OUTPUT_PARENT');
    }
}
function write(file, data) {
    fs.writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
    return { filename: path.basename(file), sha256: sha(data), bytes: Buffer.byteLength(data) };
}
function save(file, value) { return write(file, JSON.stringify(value, null, 2) + '\n'); }
function read(file, max, code) {
    try {
        if (typeof file !== 'string' || !fs.lstatSync(file).isFile())
            throw fail(code);
        const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
        try {
            const stat = fs.fstatSync(fd);
            if (!stat.isFile() || !stat.size || stat.size > max)
                throw fail(code);
            const bytes = fs.readFileSync(fd);
            if (bytes.length !== stat.size)
                throw fail(code);
            return bytes;
        }
        finally {
            fs.closeSync(fd);
        }
    }
    catch {
        throw fail(code);
    }
}
function text(file, max, code) {
    try {
        return new TextDecoder('utf-8', { fatal: true }).decode(read(file, max, code));
    }
    catch {
        throw fail(code);
    }
}
function json(file, max, code) {
    try {
        return JSON.parse(text(file, max, code));
    }
    catch {
        throw fail(code);
    }
}
function png(bytes) {
    if (bytes.length < 33 || bytes.length > 8 * 1024 * 1024 ||
        !bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) || bytes.readUInt32BE(8) !== 13 ||
        bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.toString('ascii', bytes.length - 8, bytes.length - 4) !== 'IEND')
        throw fail('SCREENSHOT_INVALID');
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (!width || !height || width * height > 8_000_000)
        throw fail('SCREENSHOT_INVALID');
    return { width, height };
}
async function screenshot(page, file) {
    const r = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false, fromSurface: true }, { maxResponseBytes: 12 * 1024 * 1024 });
    if (typeof r?.data !== 'string' || r.data.length > 12 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(r.data))
        throw fail('SCREENSHOT_INVALID');
    const bytes = Buffer.from(r.data, 'base64');
    const size = png(bytes);
    return { ...size, ...write(file, bytes), requiresPrivacyReview: true };
}
// Editors often replace the file, so listen on each parent. Events are hints,
// never dispatch decisions. Only the declared files are read and compared.
function observeInputs(files, code) {
    const folders = new Map();
    const key = (name) => process.platform === 'win32' ? name.toLowerCase() : name;
    for (const file of files) {
        const folder = path.dirname(file);
        if (!folders.has(folder))
            folders.set(folder, new Set());
        folders.get(folder).add(key(path.basename(file)));
    }
    const handles = [];
    let revision = 0, failed = false;
    function close() { for (const h of handles)
        h.close(); }
    try {
        for (const [folder, names] of folders) {
            const h = fs.watch(folder, (_, name) => { if (!name || names.has(key(name)))
                revision++; });
            handles.push(h);
            h.on('error', () => { failed = true; });
        }
    }
    catch {
        close();
        throw fail(code);
    }
    return { close, revision() { if (failed)
            throw fail(code); return revision; } };
}
const local = { observeInputs, fail, sha, fresh, directory, write, save, read, text, json, png, screenshot };
module.exports = local;
