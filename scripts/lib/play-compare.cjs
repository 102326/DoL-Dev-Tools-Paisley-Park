// Generated from play-compare.cts by TypeScript 6.0.2; source-lf-sha256=9614b786d0bf1a90eb8fbdb71f2513c0b61c6475193d4773d42fcd2ed74a3fd2
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const cli_common_cjs_1 = require("./cli-common.cjs");
const local = require("./local-evidence.cjs");
const pages = require("./bound-page.cjs");
const state = require("./state-diff.cjs");
const { fail } = local;
const same = (a, b) => pages.digest(a) === pages.digest(b);
const valid = (v) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
function directory(name) {
    if (typeof name !== 'string' || !name || !fs.lstatSync(name, { throwIfNoEntry: false })?.isDirectory())
        throw fail('PLAY_RUN_INVALID');
    return path.resolve(name);
}
function record(dir, point) {
    const body = { schemaVersion: 1, ...point };
    local.save(path.join(dir, point.kind + '.json'), { ...body, sha256: pages.digest(body) });
}
function point(dir, kind) {
    try {
        const raw = local.json(path.join(dir, kind + '.json'), 8 * 1024 * 1024, 'PLAY_RUN_INVALID');
        const { sha256, ...body } = raw;
        if (raw.schemaVersion !== 1 || raw.kind !== kind || !valid(raw.fixture) || pages.digest(body) !== sha256 ||
            !Array.isArray(raw.scene.game) || raw.scene.game.length !== 5 ||
            typeof raw.scene.passage !== 'string' || !raw.scene.passage ||
            !(raw.loadTime === null || Number.isFinite(raw.loadTime)) ||
            !['chrome', 'android'].includes(raw.host) || !state.checked(raw.state).selection.paths.length ||
            raw.state.selection.strings || (kind === 'start' && (!raw.state.complete || raw.status !== 'loaded' ||
            !Number.isSafeInteger(raw.frames) || raw.frames < 3 ||
            !Number.isSafeInteger(raw.quietMs) || raw.quietMs < 400)))
            throw fail('PLAY_RUN_INVALID');
        return raw;
    }
    catch {
        throw fail('PLAY_RUN_INVALID');
    }
}
function start(dir) {
    return point(dir, 'start');
}
// Never treat a missing observation as zero errors. Only the explicit step-*
// folders are inputs, never directory names or paths inside a manifest.
function signals(dir, from, to) {
    const code = 'PLAY_STEP_INVALID';
    const entries = fs.readdirSync(dir, { withFileTypes: true })
        .filter(e => e.name.startsWith('step-') && !e.isFile());
    if (entries.length > 256)
        throw fail(code);
    let observed = 0, incomplete = 0, focusLoss = 0, macroErrors = 0, consoleErrors = 0, exceptions = 0;
    let newErrorSites = 0, unlocatedErrors = 0;
    const seen = new Set();
    for (const entry of entries) {
        if (!entry.isDirectory())
            throw fail(code);
        const root = path.join(dir, entry.name);
        const manifest = local.json(path.join(root, 'manifest.json'), 1024 * 1024, code);
        if (manifest?.failure || manifest?.stateDiff?.complete === false ||
            (manifest?.status !== 'complete' && manifest?.status !== 'dispatch-acknowledged'))
            incomplete++;
        const events = manifest?.steps ?? [manifest];
        if (!Array.isArray(events) || !events.length || events.length > 256)
            throw fail(code);
        for (const event of events) {
            if (!event || typeof event !== 'object')
                throw fail(code);
            if ('type' in event && ['wait', 'checkpoint'].includes(event.type))
                continue;
            const files = event?.artifacts ?? [];
            if (!Array.isArray(files))
                throw fail(code);
            const matches = files.filter(a => /^(?:step-\d+-)?diff\.json$/.test(a?.file ?? a?.filename ?? ''));
            if (!matches.length) {
                incomplete++;
                continue;
            }
            if (matches.length !== 1)
                throw fail(code);
            const { file, filename, sha256 } = matches[0];
            const name = file ?? filename;
            if (typeof name !== 'string' || seen.has(sha256))
                throw fail(code);
            const bytes = local.read(path.join(root, name), 512 * 1024, code);
            if (local.sha(bytes) !== sha256)
                throw fail(code);
            seen.add(sha256);
            let step;
            try {
                step = JSON.parse(bytes.toString('utf8'));
            }
            catch {
                throw fail(code);
            }
            if (step?.schemaVersion !== 1 || step.file !== name || step.documentHash !== from.documentHash ||
                !(Date.parse(from.capturedAt) <= Date.parse(step.startedAt) &&
                    Date.parse(step.startedAt) <= Date.parse(step.finishedAt) &&
                    Date.parse(step.finishedAt) <= Date.parse(to.capturedAt)))
                throw fail(code);
            if (step.status !== 'observed') {
                incomplete++;
                continue;
            }
            if (typeof step.focus?.fellBackToBody !== 'boolean' ||
                ![step.consoleErrors, step.exceptions, step.newErrorSites, step.unlocatedErrors, step.macroErrorsAdded ?? 0]
                    .every(v => Number.isSafeInteger(v) && v >= 0))
                throw fail(code);
            observed++;
            if (step.focus.fellBackToBody)
                focusLoss++;
            if (step.macroErrorsAdded == null)
                incomplete++;
            macroErrors += step.macroErrorsAdded ?? 0;
            consoleErrors += step.consoleErrors;
            exceptions += step.exceptions;
            newErrorSites += step.newErrorSites;
            unlocatedErrors += step.unlocatedErrors;
        }
    }
    const counts = observed ? { focusLoss, macroErrors, consoleErrors, exceptions, newErrorSites, unlocatedErrors } : null;
    return { observed, incomplete, counts };
}
function result(name) {
    const dir = directory(name);
    const a = start(dir), b = point(dir, 'end');
    if (a.sha256 !== b.start || a.fixture !== b.fixture || a.host !== b.host || a.loadTime !== b.loadTime ||
        !same(a.scene.game, b.scene.game) || a.state.capturedAt > b.state.capturedAt)
        throw fail('PLAY_RUN_INVALID');
    const delta = state.compare(a.state, b.state);
    const steps = signals(dir, a.state, b.state);
    let image;
    if (b.screenshot) {
        const bytes = local.read(path.join(dir, 'end.png'), 8 * 1024 * 1024, 'SCREENSHOT_INVALID');
        const size = local.png(bytes);
        if (b.screenshot.filename !== 'end.png' || b.screenshot.sha256 !== local.sha(bytes) ||
            b.screenshot.width !== size.width || b.screenshot.height !== size.height)
            throw fail('SCREENSHOT_INVALID');
        image = { bytes, size };
    }
    return {
        a, b, image,
        report: {
            start: a.sha256, end: b.sha256, from: a.scene.passage, to: b.scene.passage,
            host: a.host, loadTimeAvailable: a.loadTime !== null, delta, steps,
        },
    };
}
function render(label, report) {
    const { from, to, delta, steps } = report;
    const clean = (s) => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ');
    const lines = [label + '  ' + clean(from) + ' → ' + clean(to) +
            '  ·  ' + delta.changed + ' 项净变化' + (delta.complete ? '' : '（仅部分状态可比）')];
    for (const { path: key, before, after } of delta.changes.slice(0, 12)) {
        if (typeof before === 'number' && typeof after === 'number') {
            const n = after - before;
            lines.push('  ' + key + '  ' + before + ' → ' + after + (Number.isFinite(n) ? ' (' + (n > 0 ? '+' : '') + n + ')' : ''));
        }
        else if (before && after && typeof before === 'object' && typeof after === 'object' &&
            before.type === 'text' && after.type === 'text') {
            lines.push('  ' + key + '  文本变化');
        }
        else {
            const show = (v) => v && typeof v === 'object' ? v.type : String(v);
            lines.push('  ' + key + '  ' + show(before) + ' → ' + show(after));
        }
    }
    if (delta.changed > 12)
        lines.push('  其余变化见 JSON。');
    lines.push('  新增 NaN/无穷值 ' + delta.nonFinite + '，变为 undefined ' + delta.becameUndefined);
    const c = steps.counts;
    lines.push(c
        ? '  ' + steps.observed + ' 个动作窗口，焦点退回 body ' + c.focusLoss + '，新增宏错误 ' +
            c.macroErrors + '。收到控制台错误 ' + c.consoleErrors + '、异常 ' + c.exceptions +
            '，窗口内新增报错位置 ' + c.newErrorSites + (c.unlocatedErrors ? '，位置未知 ' + c.unlocatedErrors : '') +
            (steps.incomplete ? '（采集不全，仅列已观测项）' : '')
        : '  未取得动作窗口，焦点和新增报错未知。');
    if (!report.loadTimeAvailable)
        lines.push('  游戏未提供读档时间，无法排除同页再次读档。');
    return lines.join('\n');
}
function compare(options) {
    if (options.format !== undefined && !['text', 'json'].includes(String(options.format)))
        throw (0, cli_common_cjs_1.invalid)();
    const out = options.out === undefined ? undefined : local.fresh(options.out);
    const x = result(options.before), y = result(options.after);
    const rows = (s) => [...s.rows].sort(([a], [b]) => a < b ? -1 : a === b ? 0 : 1);
    if (x.a.sha256 === y.a.sha256 || x.a.fixture !== y.a.fixture || !same(x.a.scene, y.a.scene) ||
        x.a.state.engineHash !== y.a.state.engineHash || !same(x.a.state.selection, y.a.state.selection) ||
        !same(rows(x.a.state), rows(y.a.state)))
        throw fail('PLAY_RUN_MISMATCH');
    let visual = 'no-screenshot-pair';
    if (x.image && y.image) {
        if (!same(x.image.size, y.image.size))
            visual = 'different-sizes';
        else
            visual = out ? 'compare.html' : 'available';
    }
    // Each delta has already been checked within its own bound document. Only
    // compare the outcomes of those two runs after establishing a common start.
    const comparable = x.report.delta.complete && y.report.delta.complete;
    const endA = new Map(x.b.state.rows), endB = new Map(y.b.state.rows);
    const paths = new Set([...endA.keys(), ...endB.keys()]);
    const different = comparable ? [...paths].filter(key => !endA.has(key) || !endB.has(key) || !same(endA.get(key), endB.get(key))) : null;
    const endpoints = { samePassage: x.b.scene.passage === y.b.scene.passage, different };
    const report = { schemaVersion: 1, fixture: x.a.fixture, a: x.report, b: y.report, endpoints, visual };
    if (out) {
        local.directory(out);
        if (visual === 'compare.html' && x.image && y.image) {
            const shot = (name, image) => ({
                ...image.size, ...local.write(path.join(out, name), image.bytes), requiresPrivacyReview: true,
            });
            const preview = require('./preview.cjs');
            preview.comparison(out, shot('before.png', x.image), shot('after.png', y.image), true);
        }
        local.save(path.join(out, 'comparison.json'), report);
    }
    if (options.format === 'json')
        console.log(JSON.stringify(report));
    else {
        console.log([render('A', x.report), render('B', y.report),
            different === null ? '有字段未读全，无法判定终点状态是否相同。' :
                different.length ? '两轮终点不同的字段共 ' + different.length + ' 项，含 ' + different.slice(0, 8).join('、') :
                    '两轮终点的已选字段一致。',
            '错误事件按动作窗口统计，可能包含重复报告，不能直接归因于本次操作。',
            visual === 'compare.html' ? '离线拉帘见 compare.html。' :
                visual === 'different-sizes' ? '截图尺寸不同，仅对照状态。' :
                    visual === 'available' ? '加 --out 新目录可生成离线拉帘。' : '未提供两张终点截图，仅对照状态。',
        ].join('\n'));
    }
    if ([x, y].some(r => !r.report.delta.complete || r.report.steps.incomplete))
        process.exitCode = 2;
}
const replay = { directory, record, start, compare };
module.exports = replay;
