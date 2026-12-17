// Generated from contact-sheet.cts by TypeScript 6.0.2; source-lf-sha256=5eba672872f100dd203de385239be090829f4cadb9b2a005ad36dace9010cdb8
"use strict";
const path = require("node:path");
const node_child_process_1 = require("node:child_process");
const node_crypto_1 = require("node:crypto");
const pages = require("./bound-page.cjs");
const local = require("./local-evidence.cjs");
const preview = require("./preview.cjs");
const inspectors_cjs_1 = require("./browser/inspectors.cjs");
const viewport = require("./viewport.cjs");
const plan = {
    schemaVersion: 1, baseline: 'none', scope: 'body',
    profiles: [
        { name: 'phone', width: 390, height: 844, deviceScaleFactor: 1, mobile: false },
        { name: 'tablet', width: 1180, height: 820, deviceScaleFactor: 1, mobile: false },
        { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }
    ]
};
const scales = [100, 120, 150];
const { fail } = local;
const probe = `(async(controls)=>{
  await new Promise(resolve=>{const timer=setTimeout(resolve,500);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{clearTimeout(timer);resolve()}))});
  const html=document.documentElement;
  return {review:controls?.('hitboxes','body',true),width:innerWidth,height:innerHeight,rootPx:parseFloat(getComputedStyle(html).fontSize),
    bodyPx:parseFloat(getComputedStyle(document.body).fontSize),overflowPx:Math.max(0,html.scrollWidth-html.clientWidth)};
})`;
const readCells = probe + '(' + inspectors_cjs_1.inspect.toString() + ')';
function controls(raw) {
    const result = raw;
    if (!Array.isArray(result?.nodes) || result.nodes.length > 200 || typeof result.truncated !== 'boolean')
        throw fail('SHEET_CONTROLS');
    const summary = { checked: result.nodes.length, clipped: 0, centerMiss: 0, scroll: 0, outside: 0, unknown: 0,
        truncated: result.truncated, changed: false, details: [] };
    for (const item of result.nodes) {
        const { review, address, rect } = item;
        if (!['centerMiss', 'clipped', 'scroll', 'outside', 'hit', 'unknown'].includes(review))
            throw fail('SHEET_CONTROLS');
        if (review === 'hit')
            continue;
        summary[review]++;
        if (review === 'unknown')
            continue;
        const xywh = [rect?.x, rect?.y, rect?.width, rect?.height];
        if (typeof address !== 'string' || !/^0(?:\/\d{1,8}){0,8}$/.test(address) || !xywh.every(Number.isFinite))
            throw fail('SHEET_CONTROLS');
        summary.details.push({ address, reason: review, rect: xywh.map(v => Math.round(v * 10) / 10) });
    }
    const priority = { clipped: 0, centerMiss: 1, outside: 2, scroll: 3 };
    summary.details.sort((a, b) => priority[a.reason] - priority[b.reason]);
    summary.details = summary.details.slice(0, 8);
    return summary;
}
async function measure(page, entry, includeControls = false) {
    const value = await page.evaluate(includeControls ? readCells : probe + '()');
    if (value?.width !== entry.width || value.height !== entry.height || !Number.isFinite(value.overflowPx) || value.overflowPx < 0)
        throw fail('SHEET_VIEWPORT');
    if (!Number.isFinite(value.rootPx) || value.rootPx <= 0 || !Number.isFinite(value.bodyPx))
        throw fail('SHEET_SCALE');
    return { ...(includeControls ? { controls: controls(value.review) } : {}), width: value.width, height: value.height, rootPx: value.rootPx, bodyPx: value.bodyPx, overflowPx: value.overflowPx };
}
function render(dir, entries) {
    // Compose locally, never hand private screenshots back to page code.
    const python = process.env.DOL_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
    const tool = path.join(__dirname, 'contact-sheet.py');
    const result = (0, node_child_process_1.spawnSync)(python, [tool, ...(entries ? [] : ['--check'])], {
        cwd: dir, windowsHide: true, timeout: 30000, maxBuffer: 10 * 1024 * 1024,
        input: entries ? Buffer.from(JSON.stringify(entries.map(e => e.samples))) : undefined
    });
    if (result.status !== 0 || result.error)
        throw fail(entries ? 'SHEET_COMPOSE' : 'SHEET_PILLOW');
    return result.stdout;
}
function sheet(out, page, check) {
    return {
        scales, documentHash: page?.documentHash,
        async sample(entry, save) {
            if (!page)
                throw fail('INVALID_TARGET');
            const base = await measure(page, entry);
            entry.samples = [];
            for (const percent of scales) {
                await check?.();
                const requestedRootPx = base.rootPx * percent / 100;
                const sample = { percent, requestedRootPx, status: 'pending', cleanup: 'none' };
                entry.samples.push(sample);
                const css = ':root { font-size:' + requestedRootPx + 'px !important; }';
                const ticket = { format: 'ge-style-preview', version: 1, id: (0, node_crypto_1.randomUUID)(), documentHash: page.documentHash, styleHash: local.sha(css) };
                const name = entry.name + '-' + percent;
                let applied = false;
                try {
                    if (percent !== 100) {
                        sample.cleanup = 'unknown';
                        // In case of process death, the normal revert command can identify the exact style.
                        const recovery = path.join(out, name + '-style');
                        local.directory(recovery);
                        local.save(path.join(recovery, 'patch.json'), ticket);
                        save();
                        await preview.change(page, ticket, 'apply', { css, image: undefined });
                        applied = true;
                    }
                    const observed = await measure(page, entry, true);
                    Object.assign(sample, observed);
                    if (Math.abs(observed.rootPx - requestedRootPx) > 0.05)
                        throw fail('SHEET_SCALE');
                    const shot = await local.screenshot(page, path.join(out, name + '.png'));
                    entry.artifacts.push({ ...shot, dimensions: [shot.width, shot.height] });
                    sample.filename = shot.filename;
                    sample.sha256 = shot.sha256;
                    if (shot.width !== entry.width || shot.height !== entry.height)
                        throw fail('SHEET_VIEWPORT');
                    const after = await measure(page, entry, true);
                    sample.controls.changed = JSON.stringify(observed.controls) !== JSON.stringify(after.controls) || after.overflowPx !== observed.overflowPx;
                    if (Math.abs(after.rootPx - requestedRootPx) > 0.05)
                        throw fail('SHEET_SCALE');
                    sample.status = 'complete';
                }
                catch (e) {
                    sample.status = 'failed';
                    throw e;
                }
                finally {
                    if (applied) {
                        try {
                            await preview.change(page, ticket, 'revert');
                            const restored = await measure(page, entry);
                            if (Math.abs(restored.rootPx - base.rootPx) > 0.05)
                                throw fail('SHEET_CLEANUP');
                            sample.cleanup = 'restored';
                        }
                        catch {
                            sample.status = 'failed';
                            throw fail('SHEET_CLEANUP');
                        }
                    }
                    save();
                }
            }
        },
        compose(entries) {
            const bytes = render(out, entries);
            const size = local.png(bytes);
            return { ...local.write(path.join(out, 'contact-sheet.png'), bytes), ...size, requiresPrivacyReview: true };
        }
    };
}
function preflight(out) { render(path.dirname(out)); }
async function onPage(page, out, check) {
    const report = await viewport.run({ out, testEnvironment: true, exclusiveMetrics: true }, { plan, sha256: pages.digest(plan) }, { bound: page, sheet: sheet(out, page, check) });
    if (report.status !== 'complete')
        throw fail(report.reason?.startsWith('SHEET_') ? report.reason : 'SHEET_INCOMPLETE');
    return report;
}
async function run(o) {
    const out = local.fresh(o.out), loaded = { plan, sha256: pages.digest(plan) };
    if (o.plan)
        return viewport.run({ out, plan: true }, loaded, { sheet: sheet(out) });
    if (o['test-environment'] !== 'yes' || o['exclusive-metrics'] !== 'yes')
        throw fail('TEST_ONLY');
    if (o.endpoint !== undefined || o.host !== 'chrome' && !o['target-id'])
        throw fail('INVALID_TARGET');
    preflight(out);
    return pages.use(o, page => onPage(page, out), { allowMetrics: true });
}
function summary(report) {
    const review = [];
    let scrolledOrOutside = 0, limited = 0;
    for (const p of report.profiles)
        for (const s of p.samples ?? []) {
            const hints = s.controls;
            if (!hints || hints.changed || hints.truncated || hints.unknown)
                limited++;
            if (hints?.outside || hints?.scroll)
                scrolledOrOutside++;
            if (hints?.clipped || hints?.centerMiss || s.overflowPx)
                review.push(p.name + '-' + s.percent);
        }
    return { status: report.status, sheet: report.sheet?.filename, profiles: report.profiles.length, scales: report.fontScales,
        ...(report.status === 'planned' ? {} : { review, scrolledOrOutside, limited, evidence: 'manifest.json' }) };
}
const contact = { run, onPage, preflight, summary };
module.exports = contact;
