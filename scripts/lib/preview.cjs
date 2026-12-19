// Generated from preview.cts by TypeScript 6.0.2; source-lf-sha256=06d8fd0f880e9fee4731eae2e1e5ca7def5441626099d55b9e05c89e8cab8025
"use strict";
const path = require("node:path");
const promises_1 = require("node:timers/promises");
const node_crypto_1 = require("node:crypto");
const pages = require("./bound-page.cjs");
const local = require("./local-evidence.cjs");
const style_preview_cjs_1 = require("./browser/style-preview.cjs");
const { fail } = local;
function original(dir) {
    if (typeof dir !== 'string' || !dir.trim())
        throw fail('PATCH_INPUT');
    const v = local.json(path.join(dir, 'patch.json'), 4096, 'PATCH_INPUT');
    if (v?.format !== 'ge-style-preview' ||
        v.version !== 1 ||
        typeof v.id !== 'string' ||
        !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v.id) ||
        ![v.documentHash, v.styleHash].every((h) => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h)))
        throw fail('PATCH_INPUT');
    return v;
}
// Scan identifiers outside comments and strings. Decode names for comparison
// only: the browser still receives the author's original selectors and text.
function checkCss(source) {
    if (source.includes('\0'))
        throw fail('PATCH_INPUT');
    const text = source.replace(/\r\n?|\f/g, '\n');
    const token = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|@?(?:[\w-]|\\(?:[a-f\d]{1,6}[ \t\n]?|[^\n]))+|["']/gi;
    const resource = /\([ \t\n]*(?:"((?:\\[\s\S]|[^"\\\n])*)"|'((?:\\[\s\S]|[^'\\\n])*)'|([^"'()\\\s]+))[ \t\n]*\)/y;
    let nonempty = false;
    for (let match; (match = token.exec(text));) {
        const word = match[0];
        if (word.startsWith('/*'))
            continue;
        nonempty = true;
        if (word[0] === '"' || word[0] === "'") {
            if (word.length === 1)
                throw fail('PATCH_INPUT');
            continue;
        }
        const name = word
            .replace(/\\(?:([a-f\d]{1,6})[ \t\n]?|(.))/gi, (_, hex, char) => hex ? String.fromCharCode(parseInt(hex, 16)) : char)
            .toLowerCase();
        if (name === '@import')
            throw fail('PATCH_INPUT');
        if (text[token.lastIndex] !== '(')
            continue;
        // Some image functions also accept bare strings as network sources.
        if (['image-set', '-webkit-image-set', 'image', 'src', 'paint'].includes(name))
            throw fail('PATCH_INPUT');
        if (name !== 'url')
            continue;
        resource.lastIndex = token.lastIndex;
        const args = resource.exec(text);
        const url = args && (args[1] ?? args[2] ?? args[3]);
        if (!url || !/^(?:#|data:image\/(?:svg\+xml|png|webp|gif|jpeg|avif)(?:;[^,]*)?,)/i.test(url)) {
            throw fail('PATCH_INPUT');
        }
        token.lastIndex = resource.lastIndex;
    }
    if (!nonempty)
        throw fail('PATCH_INPUT');
}
function material(o) {
    let css = '', image, assetHash;
    if (o.css !== undefined) {
        css = local.text(o.css, 128 * 1024, 'PATCH_INPUT');
        checkCss(css);
    }
    if (o.asset !== undefined) {
        const token = o.token ?? 'ge-asset';
        if (typeof token !== 'string' || !/^[A-Za-z][\w-]{0,63}$/.test(token))
            throw fail('PATCH_INPUT');
        const bytes = local.read(o.asset, 2 * 1024 * 1024, 'PATCH_INPUT');
        let mime;
        if (bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') {
            try {
                local.png(bytes);
            }
            catch {
                throw fail('PATCH_INPUT');
            }
            mime = 'image/png';
        }
        else if (bytes.length > 20 &&
            bytes.toString('ascii', 0, 4) === 'RIFF' &&
            bytes.toString('ascii', 8, 12) === 'WEBP' &&
            bytes.readUInt32LE(4) === bytes.length - 8) {
            mime = 'image/webp';
        }
        else
            throw fail('PATCH_INPUT');
        assetHash = local.sha(bytes);
        image = 'data:' + mime + ';base64,' + bytes.toString('base64');
        css += '\n:root { --' + token + ':url("' + image + '") !important; }';
    }
    else if (o.token !== undefined || !css)
        throw fail('PATCH_INPUT');
    return { css, image, assetHash };
}
function comparison(dir, a, b, replay = false) {
    if (a.width !== b.width || a.height !== b.height)
        throw fail('PATCH_VIEWPORT_CHANGED');
    const [title, left, right] = replay ? ['同起点试玩', '路线 A', '路线 B'] : ['样式对比', '修改前', '修改后'];
    function data(shot) {
        const bytes = local.read(path.join(dir, shot.filename), 8 * 1024 * 1024, 'SCREENSHOT_INVALID');
        if (local.sha(bytes) !== shot.sha256)
            throw fail('SCREENSHOT_INVALID');
        return bytes.toString('base64');
    }
    const aspect = (a.width / a.height).toFixed(5);
    const markup = `<!doctype html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy"
      content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>预览对比 · Gold Experience</title>
<style>
  * { box-sizing: border-box }
  body { margin: 0; background: #121416; color: #eee; font: 15px/1.5 system-ui, sans-serif }
  main {
    width: min(1240px, 94vw, max(min(94vw, 320px), calc((100svh - 132px) * ${aspect})));
    margin: auto;
    padding: 3vh 0;
  }
  header, footer { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap }
  header { margin-bottom: 14px }
  h1 { font-size: 20px; letter-spacing: -.3px; margin: 0 }
  small, footer { color: #abb3bd; font-size: 13px }
  output { font-variant-numeric: tabular-nums; color: #ffdc75 }
  figure {
    --split: 50%;
    margin: 0;
    position: relative;
    isolation: isolate;
    overflow: hidden;
    border-radius: 12px;
    background: #222;
    box-shadow: 0 0 0 1px #ffffff29;
  }
  img { display: block; width: 100% }
  #after, input { position: absolute; inset: 0 }
  #after { clip-path: inset(0 0 0 var(--split)) }
  .divider {
    position: absolute;
    inset: 0 auto 0 var(--split);
    background: #ffd25a;
    width: 2px;
    box-shadow: 0 0 0 1px #17171770;
  }
  .divider:after {
    content: "‹  ›";
    position: absolute;
    left: 1px;
    top: 50%;
    transform: translate(-50%, -50%);
    white-space: pre;
    background: #ffd25a;
    color: #171717;
    width: 42px;
    text-align: center;
    font: bold 24px/42px system-ui;
    border-radius: 50%;
  }
  input { width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; touch-action: pan-y }
  figure:focus-within { outline: 2px solid #ffd25a; outline-offset: 4px }
  footer { margin-top: 14px }
  button { color: #e9e9e9; background: #25292e; border-radius: 6px; border: 1px solid #ffffff36; padding: 6px 10px; cursor: pointer }
  button:hover, button:focus-visible { border-color: #ffd25a }
</style>
<main>
  <header>
    <h1>${title}</h1>
    <small>Gold Experience &nbsp; · &nbsp; ${a.width} × ${a.height} px &nbsp; · &nbsp; <output>50%</output></small>
  </header>
  <figure>
    <img alt="${left}" src="data:image/png;base64,${data(a)}">
    <img id="after" alt="${right}" src="data:image/png;base64,${data(b)}">
    <div class="divider"></div>
    <input aria-label="分界位置" type="range" min="0" max="100" value="50">
  </figure>
  <footer>
    <button data-at="100">${left}</button>
    <span>拖动分界线或使用左右方向键</span>
    <button data-at="0">${right}</button>
  </footer>
</main>
<script>
  const slider = document.querySelector('input');
  document.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => {
      slider.value = button.dataset.at;
      slider.dispatchEvent(new Event('input'));
    });
  });
  slider.addEventListener('input', () => {
    const value = slider.value + '%';
    document.querySelector('figure').style.setProperty('--split', value);
    document.querySelector('output').textContent = value;
  });
</script>
</html>`;
    return local.write(path.join(dir, 'compare.html'), markup);
}
async function change(page, ticket, mode, input, previous) {
    if (ticket.documentHash !== page.documentHash)
        throw fail('PATCH_DOCUMENT');
    const args = JSON.stringify([
        ticket.id,
        ticket.styleHash,
        mode,
        input?.css,
        input?.image,
        previous && { id: previous.id, styleHash: previous.styleHash },
    ]);
    const result = await page.evaluate('(' + style_preview_cjs_1.patch.toString() + ')(...' + args + ')');
    if (result === 'invalid')
        throw fail('PATCH_UNAVAILABLE');
    if (result !== (mode === 'revert' ? 'removed' : 'present'))
        throw fail('PATCH_OWNERSHIP');
}
async function follow(o, page, out, progress) {
    const sources = [o.css, o.asset].filter((p) => typeof p === 'string').map((p) => path.resolve(p));
    local.directory(out);
    const record = {
        schemaVersion: 1,
        incidentId: (0, node_crypto_1.randomUUID)(),
        operation: 'watch',
        host: page.host,
        documentHash: page.documentHash,
        startedAt: new Date().toISOString(),
        automaticReplay: false,
        privacy: 'Local private screenshots, review before sharing',
    };
    let before, after, html;
    let applied = 0, rejected = 0, attempts = 0, active, uncertain = false;
    let lastInput = 'pending', cleanup = 'not-needed', lastTicket;
    let stopped = false, lastFailure = 'PATCH_INPUT';
    const stop = () => {
        stopped = true;
    };
    const sample = () => {
        try {
            const value = material(o);
            return { value, hash: local.sha(value.css) };
        }
        catch (e) {
            if (e.code !== 'PATCH_INPUT')
                throw e;
        }
    };
    const inputs = local.observeInputs(sources, 'PATCH_WATCH_IO');
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    let error;
    try {
        before = await local.screenshot(page, path.join(out, 'before.png'));
        local.save(path.join(out, 'intent.json'), { ...record, before, status: 'watching' });
        const end = performance.now() + Number(o.watch) * 1000;
        let revision = -1, checkAt = 0, dirty = true, declined;
        while (!stopped && performance.now() < end) {
            const next = inputs.revision(), due = performance.now() >= checkAt;
            if (next !== revision || due)
                dirty = true;
            if (due) {
                if (active)
                    await change(page, active, 'check');
                checkAt = performance.now() + 1200;
            }
            if (!dirty) {
                await (0, promises_1.setTimeout)(65);
                continue;
            }
            // A periodic rescan also covers lost/coalesced notifications. Require two
            // equal snapshots across a quiet interval, including the image bytes.
            revision = next;
            const first = sample();
            if (first && first.hash === active?.styleHash) {
                lastInput = 'applied';
                declined = undefined;
                dirty = false;
                continue;
            }
            if (first && first.hash === declined) {
                dirty = false;
                continue;
            }
            await (0, promises_1.setTimeout)(145);
            if (stopped || performance.now() >= end || inputs.revision() !== revision)
                continue;
            const current = sample();
            if (first?.hash !== current?.hash)
                continue;
            dirty = false;
            function reject(code) {
                if (!active)
                    throw fail(code);
                if (lastInput !== 'rejected') {
                    rejected++;
                    progress({ status: 'rejected', code, applied, retained: lastTicket });
                }
                declined = current?.hash;
                lastFailure = code;
                return 'rejected';
            }
            if (!current) {
                lastInput = reject('PATCH_INPUT');
                continue;
            }
            const ticket = {
                format: 'ge-style-preview',
                version: 1,
                id: (0, node_crypto_1.randomUUID)(),
                documentHash: page.documentHash,
                styleHash: current.hash,
            };
            const name = 'revision-' + String(++attempts).padStart(4, '0'), dir = path.join(out, name);
            local.directory(dir);
            local.save(path.join(dir, 'patch.json'), ticket);
            const receipt = {
                ...record,
                ticket: name,
                styleHash: ticket.styleHash,
                assetHash: current.value.assetHash,
                previous: lastTicket,
            };
            local.save(path.join(dir, 'intent.json'), { ...receipt, status: 'dispatch-unknown' });
            uncertain = true;
            try {
                await change(page, ticket, 'apply', current.value, active);
            }
            catch (e) {
                if (e.code !== 'PATCH_UNAVAILABLE')
                    throw e;
                uncertain = false;
                local.save(path.join(dir, 'manifest.json'), { ...receipt, status: 'rejected' });
                lastInput = reject('PATCH_UNAVAILABLE');
                continue;
            }
            active = ticket;
            declined = undefined;
            lastTicket = name;
            uncertain = false;
            lastInput = 'applied';
            applied++;
            local.save(path.join(dir, 'manifest.json'), {
                ...receipt,
                status: 'applied',
                appliedAt: new Date().toISOString(),
            });
            progress({
                status: applied === 1 ? 'watching' : 'updated',
                documentHash: page.documentHash,
                applied,
                ticket: name,
                styleHash: ticket.styleHash,
                assetHash: current.value.assetHash,
            });
        }
        if (!active)
            throw fail('PATCH_WATCH_STOPPED');
        await change(page, active, 'check');
        after = await local.screenshot(page, path.join(out, 'after.png'));
        await change(page, active, 'check');
        html = comparison(out, before, after);
        const finalInput = sample();
        inputs.revision(); // a late watcher failure still invalidates the session
        if (finalInput?.hash === active.styleHash)
            lastInput = 'applied';
        else if (lastInput === 'rejected' && finalInput?.hash === declined)
            throw fail(lastFailure);
        else {
            lastInput = 'pending';
            throw fail('PATCH_WATCH_PENDING');
        }
    }
    catch (e) {
        error = e;
    }
    finally {
        inputs.close();
        if (uncertain)
            cleanup = 'unknown';
        else if (active) {
            try {
                await change(page, active, 'revert');
                cleanup = 'reverted';
            }
            catch (e) {
                cleanup = 'unknown';
                error ??= e;
            }
        }
        process.off('SIGINT', stop);
        process.off('SIGTERM', stop);
    }
    const status = uncertain ? 'dispatch-unknown' : error ? 'incomplete' : 'reverted';
    const summary = { status, applied, rejected, cleanup, lastTicket, lastInput, comparison: html?.filename };
    local.save(path.join(out, 'manifest.json'), {
        ...record,
        ...summary,
        before,
        after,
        html,
        completedAt: new Date().toISOString(),
    });
    if (error)
        throw error;
    return summary;
}
async function run(o, progress = () => { }) {
    if (o['test-environment'] !== 'yes')
        throw fail('TEST_ONLY');
    const out = local.fresh(o.out);
    const undo = o.revert !== undefined;
    if (o.watch !== undefined) {
        if (undo || o.host !== 'chrome' || !/^[1-9]\d{0,3}$/.test(o.watch) || Number(o.watch) > 3600)
            throw fail('PATCH_WATCH');
        material(o); // initial input validation before connecting or creating files
        return pages.use(o, (page) => follow(o, page, out, progress));
    }
    if (undo && [o.css, o.asset, o.token].some((v) => v !== undefined))
        throw fail('PATCH_INPUT');
    const old = undo ? original(o.revert) : null;
    const input = undo ? undefined : material(o);
    return pages.use(o, async (page) => {
        if (old)
            await change(page, old, 'check');
        const ticket = old ?? {
            format: 'ge-style-preview',
            version: 1,
            id: (0, node_crypto_1.randomUUID)(),
            documentHash: page.documentHash,
            styleHash: local.sha(input.css),
        };
        local.directory(out);
        const record = {
            schemaVersion: 1,
            incidentId: (0, node_crypto_1.randomUUID)(),
            host: page.host,
            documentHash: page.documentHash,
            styleHash: ticket.styleHash,
            operation: undo ? 'revert' : 'apply',
            startedAt: new Date().toISOString(),
            automaticReplay: false,
            privacy: 'Local private screenshots, review before sharing',
        };
        let before, after, dispatched = false, confirmed = false;
        try {
            before = await local.screenshot(page, path.join(out, 'before.png'));
            if (!undo)
                local.save(path.join(out, 'patch.json'), ticket);
            local.save(path.join(out, 'intent.json'), { ...record, before, status: 'dispatch-unknown' });
            dispatched = true;
            await change(page, ticket, undo ? 'revert' : 'apply', input);
            confirmed = true;
            after = await local.screenshot(page, path.join(out, 'after.png'));
            if (!undo)
                await change(page, ticket, 'check');
            const html = comparison(out, before, after);
            const status = undo ? 'reverted' : 'applied';
            local.save(path.join(out, 'manifest.json'), {
                ...record,
                status,
                before,
                after,
                html,
                completedAt: new Date().toISOString(),
            });
            return { status, comparison: html.filename, framesDiffer: before.sha256 !== after.sha256 };
        }
        catch (error) {
            let cleanup = 'not-requested';
            if (!undo && confirmed) {
                try {
                    await change(page, ticket, 'revert');
                    cleanup = 'reverted';
                }
                catch {
                    cleanup = 'unknown';
                }
            }
            const status = !dispatched ? 'not-dispatched' : confirmed ? 'capture-incomplete' : 'dispatch-unknown';
            try {
                local.save(path.join(out, 'manifest.json'), { ...record, before, after, status, cleanup });
            }
            catch {
                /* preserve the original intent */
            }
            throw error;
        }
    });
}
const preview = { run, change, comparison };
module.exports = preview;
