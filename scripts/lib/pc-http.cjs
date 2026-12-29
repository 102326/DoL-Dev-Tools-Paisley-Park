// Generated from pc-http.cts by TypeScript 6.0.2; source-lf-sha256=858f3969f9e7a0b708672742927062cc100b862cdd2955b3a74b3e5a827e4527
"use strict";
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { createHash } = require('node:crypto');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
    '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
    '.ttf': 'font/ttf', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4' };
const error = () => Object.assign(Error('Review the selected HTML and explicit resource manifest'), { code: 'PC_RESOURCES_INVALID' });
// A packaged game may have tens of thousands of sprite files. Only explicitly
// mapped raster assets get the extra capacity, never scripts or SVG documents.
const raster = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/x-icon']);
const maxManifestBytes = 12 * 1024 * 1024;
const maxResources = 32768;
function resourcePath(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || /[\\?#\u0000-\u001f\u007f]/.test(value))
        throw error();
    const parts = value.slice(1).split('/').map(part => {
        let decoded;
        try {
            decoded = decodeURIComponent(part);
        }
        catch {
            throw error();
        }
        if (!decoded || decoded === '.' || decoded === '..' || /[\\/\u0000-\u001f\u007f]/.test(decoded))
            throw error();
        return decoded;
    });
    return '/' + parts.join('/');
}
function load(html, manifest, asset) {
    const entries = [{ urlPath: '/index.html', file: html }];
    if (asset !== undefined) {
        // Exactly one reviewed basename at the origin root. Continue through all
        // normal resource validation, snapshot limits and inventory hashing.
        if (manifest !== undefined || !path.isAbsolute(asset) || !fs.lstatSync(asset, { throwIfNoEntry: false })?.isFile())
            throw error();
        entries.push({ file: asset, urlPath: '/' + encodeURIComponent(path.basename(asset)) });
    }
    if (manifest !== undefined) {
        if (!path.isAbsolute(manifest) || fs.statSync(manifest).size > maxManifestBytes)
            throw error();
        const raw = JSON.parse(fs.readFileSync(manifest, 'utf8'));
        const data = raw;
        if (!data || Object.keys(data).sort().join() !== 'resources,schemaVersion' || data.schemaVersion !== 1 ||
            !Array.isArray(data.resources) || data.resources.length > maxResources)
            throw error();
        entries.push(...data.resources);
    }
    const files = new Map();
    let total = 0;
    let otherResources = 0;
    for (const raw of entries) {
        const entry = raw;
        if (!entry || Object.keys(entry).sort().join() !== 'file,urlPath' || typeof entry.file !== 'string' || !path.isAbsolute(entry.file))
            throw error();
        const key = resourcePath(entry.urlPath);
        if (files.has(key))
            throw error();
        const type = mime[path.extname(key).toLowerCase()];
        if (!type || fs.lstatSync(entry.file).isSymbolicLink())
            throw error();
        const image = raster.has(type) && mime[path.extname(entry.file).toLowerCase()] === type;
        if (raw !== entries[0] && !image && ++otherResources > 512)
            throw error();
        const fd = fs.openSync(entry.file, 'r');
        let bytes;
        try {
            const stat = fs.fstatSync(fd);
            // Compiled ModLoader games can exceed 64 MiB; auxiliary resources retain their original limit.
            const maxFileBytes = (raw === entries[0] ? 128 : 64) * 1024 * 1024;
            if (!stat.isFile() || stat.size > maxFileBytes || total + stat.size > 512 * 1024 * 1024)
                throw error();
            bytes = fs.readFileSync(fd);
            if (bytes.length !== stat.size)
                throw error();
        }
        finally {
            fs.closeSync(fd);
        }
        total += bytes.length;
        files.set(key, { bytes, type, sha256: createHash('sha256').update(bytes).digest('hex') });
    }
    // Explicit snapshots avoid serving later edits, symlink substitutions or directory contents.
    const inventory = [...files].map(([urlPath, f]) => ({ urlPath, sha256: f.sha256, bytes: f.bytes.length }));
    return { files, inventory, digest: createHash('sha256').update(JSON.stringify(inventory)).digest('hex') };
}
async function serve(bundle, port, prepareViewport = false) {
    if (port !== 'auto' && (!Number.isSafeInteger(port) || port < 1024 || port > 65535))
        throw error();
    let authority;
    const setup = prepareViewport ? '/ge-start-' + require('node:crypto').randomUUID() + '.html' : null;
    if (setup && bundle.files.has(setup))
        throw error();
    const progress = { connections: 0, requests: 0, mainGetRequests: 0, mainResponsesFinished: 0, mainResponsesClosedEarly: 0, scriptOrStyle404s: 0, truncated: false };
    const increment = (key) => { if (progress[key] < 65535)
        progress[key]++;
    else
        progress.truncated = true; };
    const server = http.createServer((req, res) => {
        if (req.headers.host !== authority || !['GET', 'HEAD'].includes(req.method)) {
            res.writeHead(403);
            return res.end();
        }
        let url;
        try {
            url = new URL(req.url, 'http://' + authority);
        }
        catch {
            res.writeHead(400);
            return res.end();
        }
        if (setup && req.url === setup) {
            // No project code runs on this empty, same-origin launch page.
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
                'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'" });
            return res.end('<!doctype html><title>GE</title>');
        }
        const missing = () => {
            const dest = req.headers['sec-fetch-dest'];
            if (req.method === 'GET' && (dest === 'script' || dest === 'style'))
                increment('scriptOrStyle404s');
            res.writeHead(404);
            return res.end();
        };
        let key;
        try {
            key = url.pathname === '/' ? '/index.html' : resourcePath(url.pathname);
        }
        catch {
            return missing();
        }
        const file = bundle.files.get(key);
        if (!file || url.origin !== 'http://' + authority)
            return missing();
        res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.bytes.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : file.bytes);
    });
    // Passive lifecycle observations only: no clientError listener, socket data
    // consumption, response mutation or change to Node's default error handling.
    server.on('connection', () => increment('connections'));
    server.on('request', (req, res) => {
        increment('requests');
        if (req.method !== 'GET' || req.headers.host !== authority)
            return;
        let url;
        try {
            url = new URL(req.url, 'http://' + authority);
        }
        catch {
            return;
        }
        if (url.origin !== 'http://' + authority || !['/', '/index.html'].includes(url.pathname))
            return;
        increment('mainGetRequests');
        res.once('finish', () => increment('mainResponsesFinished'));
        res.once('close', () => { if (!res.writableFinished)
            increment('mainResponsesClosedEarly'); });
    });
    server.requestTimeout = 10000;
    server.headersTimeout = 10000;
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port === 'auto' ? 0 : port, '127.0.0.1', resolve); });
    const address = server.address();
    if (!address || typeof address === 'string' || address.port < 1024) {
        server.close();
        throw error();
    }
    authority = '127.0.0.1:' + address.port;
    return { url: 'http://' + authority + '/index.html', ...(setup ? { setupUrl: 'http://' + authority + setup } : {}),
        startupProgress: () => Object.freeze({ ...progress }), async close() { server.closeAllConnections(); await new Promise((resolve, reject) => server.close(e => e ? reject(e) : resolve())); } };
}
const pcHTTP = { load, serve };
module.exports = pcHTTP;
