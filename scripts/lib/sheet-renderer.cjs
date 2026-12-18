// Generated from sheet-renderer.cts by TypeScript 6.0.2; source-lf-sha256=b5440cc2fee503accd139c9033e38bf7f49bfa71444b098b9f7034e03e8cc745
"use strict";
const path = require("node:path");
const cdp = require("./cdp.cjs");
const local = require("./local-evidence.cjs");
const width = 2120, height = 2190;
const invalid = () => local.fail('SHEET_COMPOSE');
// Only fixed labels, bounded numbers and verified PNG bytes enter this document.
// No external font, network URL, page script, project name or evidence path.
const layout = '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>' +
    '*{box-sizing:border-box}body{margin:0;padding:32px 46px 14px;background:#12181e;color:#eef4fa;font:20px/24px Arial,sans-serif}' +
    'header,h2,nav{display:flex;align-items:baseline;justify-content:space-between}' +
    'header{font-size:42px;line-height:52px;height:52px;font-weight:700}header small{letter-spacing:3px;font-size:20px;color:#80d8c1}' +
    'nav{margin:20px 0 16px;height:44px;border-bottom:2px solid #42525f;color:#c1d0dc}' +
    'main{display:grid;grid-template-columns:300px 745px 893px;justify-content:space-between}' +
    'h2{height:32px;margin:0 0 13px;font:700 26px/32px Arial}h2 span{font:19px Arial;color:#b2c2d4}' +
    'article{height:646px;padding-top:12px;border-top:1px solid #394958}' +
    'strong{color:#80d8c1}em{margin-left:12px;color:#ffc68a;font: bold 17px Arial}' +
    'aside{display:flex;gap:10px;white-space:nowrap;margin:7px 0 10px;color:#91a6b4;font:14px/18px Arial}' +
    '.clip{color:#ffb04c}.miss{color:#ff738b}.off,.scroll{color:#aed7fc}' +
    'figure{position:relative;overflow:hidden;margin:0}img{display:block;width:100%;height:100%}' +
    'i{position:absolute;box-shadow:inset 0 0 0 2px currentColor,inset 0 0 0 4px #241d28}' +
    '</style><header>Viewport review<small>GOLD EXPERIENCE</small></header>' +
    '<nav><span class="clip">CLIP &nbsp; Ancestor clips a control</span><span class="miss">MISS &nbsp; Center hits another element</span>' +
    '<span>OFF &nbsp; Outside viewport</span><span>SCROLL &nbsp; Inside scroll area</span>' +
    '<span>+px &nbsp; Horizontal excess</span><span>LIMITED &nbsp; Check manifest.json</span></nav>';
function cell(dir, profile, sample, scale) {
    const { name, width: w, height: h } = profile;
    const filename = name + '-' + scale + '.png';
    const hints = sample.controls;
    if (sample.filename !== filename || sample.percent !== scale || sample.status !== 'complete' ||
        sample.cleanup !== (scale === 100 ? 'none' : 'restored') || !hints ||
        sample.width !== w || sample.height !== h || !Number.isFinite(sample.rootPx) || !Number.isFinite(sample.overflowPx))
        throw invalid();
    const bytes = local.read(path.join(dir, filename), 8 * 1024 * 1024, 'SHEET_COMPOSE');
    const size = local.png(bytes);
    if (local.sha(bytes) !== sample.sha256 || size.width !== w || size.height !== h)
        throw invalid();
    let html = '<article><strong>' + scale + '% &nbsp; ' + Number(sample.rootPx.toFixed(2)) + 'px</strong>';
    if (sample.overflowPx)
        html += '<em>+' + Number(sample.overflowPx) + 'px</em>';
    if (hints.changed || hints.truncated || hints.unknown)
        html += '<em>LIMITED</em>';
    html += '<aside>';
    for (const [label, count] of [['CLIP', hints.clipped], ['MISS', hints.centerMiss], ['OFF', hints.outside], ['SCROLL', hints.scroll]]) {
        if (!Number.isSafeInteger(count) || count < 0 || count > 200)
            throw invalid();
        html += '<span class="' + (count ? label.toLowerCase() : '') + '">' + label + ' ' + count + '</span>';
    }
    html += '</aside><figure style="width:' + Math.round(w * .62) + 'px;height:' + Math.round(h * .62) + 'px">' +
        '<img src="data:image/png;base64,' + bytes.toString('base64') + '">';
    if (!hints.changed) {
        const marks = hints.details.filter(d => d.reason === 'clipped' || d.reason === 'centerMiss').slice(0, 8);
        for (const { reason, rect } of marks) {
            const [x, y, rw, rh] = rect;
            if (![x, y, rw, rh].every(Number.isFinite))
                throw invalid();
            const l = Math.max(0, x), t = Math.max(0, y), right = Math.min(w, x + rw), bottom = Math.min(h, y + rh);
            if (l >= right || t >= bottom)
                continue;
            html += '<i class="' + (reason === 'clipped' ? 'clip' : 'miss') + '" style="left:' + 100 * l / w + '%;top:' + 100 * t / h +
                '%;width:' + 100 * (right - l) / w + '%;height:' + 100 * (bottom - t) / h + '%"></i>';
        }
    }
    return html + '</figure></article>';
}
function grid(dir, entries, plan, scales) {
    if (entries.length !== 3 || scales.length !== 3)
        throw invalid();
    return layout + '<main>' + plan.profiles.map((p, i) => {
        const entry = entries[i];
        if (entry.status !== 'complete' || entry.name !== p.name || entry.width !== p.width || entry.height !== p.height ||
            entry.samples?.length !== 3)
            throw invalid();
        const title = ['Phone', 'Tablet', 'Desktop'][i];
        return '<section><h2>' + title + '<span>' + p.width + ' × ' + p.height + '</span></h2>' +
            entry.samples.map((s, j) => cell(dir, p, s, scales[j])).join('') + '</section>';
    }).join('') + '</main>';
}
// Use a separate, short-lived browser context. A lost browser connection also
// disposes this context. Never open a supplied HTML file or reuse a game tab.
async function render(target, html) {
    const browser = await cdp.browser(target.endpoint, target.browserId);
    let context, page;
    try {
        const created = await browser.send('Target.createBrowserContext', { disposeOnDetach: true });
        if (!created.browserContextId)
            throw invalid();
        context = created.browserContextId;
        const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: context, background: true });
        if (!targetId || targetId === target.targetId)
            throw invalid();
        let activeContext;
        page = await cdp.connect(target.endpoint, 15000, (method, params) => {
            if (method === 'Runtime.executionContextsCleared')
                activeContext = undefined;
            if (method !== 'Runtime.executionContextCreated')
                return;
            const c = params.context;
            if (c.auxData?.isDefault)
                activeContext = c.uniqueId;
        }, targetId);
        await page.send('Runtime.enable');
        const uniqueContextId = activeContext;
        const { targetInfo: info } = await page.send('Target.getTargetInfo');
        if (!uniqueContextId || info.browserContextId !== context || info.targetId !== targetId || info.url !== 'about:blank')
            throw invalid();
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        const reply = await page.send('Runtime.evaluate', { uniqueContextId, awaitPromise: true, returnByValue: true,
            expression: '(async()=>{if(location.href!=="about:blank"||window.opener)return false;' +
                'document.documentElement.innerHTML=' + JSON.stringify(html) + ';' +
                'await Promise.all([...document.images].map(img=>img.decode()));await document.fonts.ready;' +
                'return document.images.length===9 && document.body.scrollWidth<=innerWidth && document.body.scrollHeight<=innerHeight && ' +
                '[...document.querySelectorAll("article")].every(a=>a.scrollWidth<=a.clientWidth && a.scrollHeight<=a.clientHeight)})()'
        });
        if (reply.result?.value !== true || activeContext !== uniqueContextId)
            throw invalid();
        const shot = await page.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, { maxResponseBytes: 12 * 1024 * 1024 });
        const stillBound = await page.send('Runtime.evaluate', { uniqueContextId, returnByValue: true,
            expression: 'location.href==="about:blank" && document.images.length===9' });
        if (activeContext !== uniqueContextId || stillBound.result?.value !== true)
            throw invalid();
        const bytes = Buffer.from(shot.data, 'base64'), size = local.png(bytes);
        if (size.width !== width || size.height !== height)
            throw invalid();
        return { bytes, width, height };
    }
    finally {
        page?.close();
        try {
            if (context)
                await browser.send('Target.disposeBrowserContext', { browserContextId: context });
        }
        catch {
            throw local.fail('SHEET_RENDERER_CLEANUP');
        }
        finally {
            browser.close();
        }
    }
}
const renderer = { render, grid };
module.exports = renderer;
