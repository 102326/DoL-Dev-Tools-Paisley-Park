// Generated from play-task.cts by TypeScript 6.0.2; source-lf-sha256=1dc1407401019e7ed09868cd589c617a399f355321b1c2dfd270f3139b9add58
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.exclusive = exclusive;
exports.begin = begin;
exports.inspect = inspect;
exports.fromTask = fromTask;
exports.print = print;
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const node_sqlite_1 = require("node:sqlite");
const pages = require("./bound-page.cjs");
const host = require("./host-options.cjs");
const local = require("./local-evidence.cjs");
const replay = require("./play-compare.cjs");
const state = require("./state-diff.cjs");
const { fail, sha } = local;
const format = 0x47453039;
const stat = (file) => fs.lstatSync(file, { throwIfNoEntry: false });
const token = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : null;
const pathFor = (n) => 'step-' + String(n).padStart(6, '0');
const notes = ['author.md', 'notes.md'];
// OS-managed SQLite locking, no persistent lease, timeout or lock removal.
// Do not unlink lock inodes: another process may already hold the same file.
function reserve(key) {
    const dir = path.join(os.tmpdir(), 'ge-input-' + (process.getuid?.() ?? 'local'));
    try {
        fs.mkdirSync(dir, { mode: 0o700 });
    }
    catch (e) {
        if (e.code !== 'EEXIST')
            throw fail('PLAY_LOCK');
    }
    const owner = stat(dir);
    if (!owner?.isDirectory() || (process.getuid && (owner.uid !== process.getuid() || (owner.mode & 0o077) !== 0)))
        throw fail('PLAY_LOCK');
    const file = path.join(dir, sha(key) + '.lock');
    try {
        fs.closeSync(fs.openSync(file, 'wx', 0o600));
    }
    catch (e) {
        if (e.code !== 'EEXIST')
            throw fail('PLAY_LOCK');
    }
    const s = stat(file);
    if (!s?.isFile() || s.nlink !== 1 || s.size !== 0)
        throw fail('PLAY_LOCK');
    const db = new node_sqlite_1.DatabaseSync(file);
    try {
        db.exec('BEGIN EXCLUSIVE');
    }
    catch (e) {
        db.close();
        throw fail(e.errcode === 5 ? 'PLAY_BUSY' : 'PLAY_LOCK');
    }
    return () => db.close();
}
async function exclusive(o, run) {
    if (o.plan)
        return run();
    let key;
    if (o.host === 'chrome') {
        const record = host.chrome(o);
        o.chromeRecord = record;
        key = 'profile:' + record.target.profileId;
    }
    else {
        if (!o.serial || !o.package)
            throw fail('INVALID_TARGET');
        key = 'android:' + o.serial;
    }
    const release = reserve(key);
    try {
        return await run();
    }
    finally {
        release();
    }
}
function open(dir, create) {
    const file = path.join(dir, 'history.sqlite');
    const prior = stat(file);
    if (!prior && !create || prior && (!prior.isFile() || prior.nlink !== 1))
        throw fail('PLAY_TASK_INVALID');
    if (!prior)
        fs.closeSync(fs.openSync(file, 'wx', 0o600));
    const db = new node_sqlite_1.DatabaseSync(file, { readOnly: !create, allowExtension: false });
    try {
        db.exec('PRAGMA trusted_schema=OFF; PRAGMA busy_timeout=200;');
        if (!prior) {
            db.exec(`BEGIN;
        PRAGMA application_id=${format};
        CREATE TABLE facts(id INTEGER PRIMARY KEY, segment INTEGER NOT NULL, step INTEGER,
          phase TEXT NOT NULL, data TEXT NOT NULL) STRICT;
        CREATE INDEX positions ON facts(step,id);
        CREATE INDEX fragments ON facts(segment,id);
        COMMIT`);
        }
        if (db.prepare('PRAGMA application_id').get()?.application_id !== format)
            throw fail('PLAY_TASK_INVALID');
        if (create)
            db.exec('PRAGMA synchronous=FULL');
        return db;
    }
    catch {
        db.close();
        throw fail('PLAY_TASK_INVALID');
    }
}
async function verifiedDelivery(dir, record, hostFile, verify) {
    const { targetIdentity } = require('./dev-receipt-store.cjs');
    const expected = targetIdentity(record.target).documentSha256;
    try {
        const check = verify ?? require('./dev-delivery.cjs').verify;
        const result = await check({ from: dir, host: hostFile });
        const hash = token(result.sha256);
        if (hash && result.source === 'matched' && result.artifact === 'matched' && result.load === 'matched' &&
            result.document === pages.digest(record.target) && result.documentSha256 === expected && result.coverage === 'representative-script-only')
            return { sha256: hash, coverage: result.coverage, documentSha256: expected };
    }
    catch { /* No paths, project text or interpreter output in a task diagnostic. */ }
    throw fail('PLAY_DELIVERY_MISMATCH');
}
// Only optional multi-fragment work uses this journal. It records observations,
// cannot authorize an input, and contains no executable plan or financial state.
async function begin(o, requestedSteps, verify) {
    if (typeof o.task !== 'string' || !o.task.trim() || o.out !== undefined || o.plan ||
        o.round !== undefined && (typeof o.round !== 'string' || !/^[\w.-]{1,48}$/.test(o.round)) ||
        o.delivery !== undefined && (o.host !== 'chrome' || typeof o.delivery !== 'string' || !o.delivery.trim()))
        throw fail('PLAY_TASK_OPTIONS');
    let dir = path.resolve(o.task);
    if (!stat(dir))
        local.directory(local.fresh(dir));
    if (!stat(dir)?.isDirectory())
        throw fail('PLAY_TASK_INVALID');
    dir = fs.realpathSync(dir);
    const release = reserve('task:' + dir);
    let db;
    const close = () => { try {
        db?.close();
    }
    finally {
        release();
    } };
    try {
        const entries = fs.readdirSync(dir);
        const fixture = entries.includes('start.json') ? replay.start(dir) : undefined;
        if (entries.includes('end.json') || entries.includes('intent.json') && !fixture)
            throw fail('PLAY_RUN_CHANGED');
        if (!entries.includes('history.sqlite') && entries.some(e => !notes.includes(e) &&
            !(fixture && ['intent.json', 'start.json'].includes(e))))
            throw fail('PLAY_TASK_INVALID');
        const record = o.host === 'chrome' ? host.chrome(o) : null;
        const document = record ? pages.digest(record.target) : null;
        if (fixture && (fixture.host !== (record ? 'chrome' : 'android') || document && fixture.state.documentHash !== document))
            throw fail('PLAY_RUN_CHANGED');
        const loaded = o.delivery && record ? await verifiedDelivery(o.delivery, record, o['host-file'], verify) : null;
        const journal = db = open(dir, true);
        const next = journal.prepare('SELECT coalesce(max(segment),0)+1 AS segment, coalesce(max(step),0)+1 AS first FROM facts').get();
        let segment = Number(next.segment);
        const first = Number(next.first);
        // A conventional --out step-* can coexist with this history. Never
        // overwrite or silently register someone else's unjournaled input.
        while (stat(path.join(dir, pathFor(segment))))
            segment++;
        if (!Number.isSafeInteger(segment) || segment < 1 || !Number.isSafeInteger(first) || first < 1)
            throw fail('PLAY_TASK_INVALID');
        const out = local.fresh(path.join(dir, pathFor(segment)));
        // One open fixture identifies a single run, even across CLI clients.
        // Without that anchor, keep separate fragments distinct by default.
        const previousRun = fixture ? data(journal.prepare("SELECT data FROM facts WHERE phase='open' ORDER BY id DESC LIMIT 1").get()) : null;
        const round = fixture && previousRun?.start === fixture.sha256 ? field(previousRun.round) : null;
        const info = { round: String(o.round ?? round ?? segment), host: record ? 'chrome' : 'android',
            ...(record ? { profile: token(record.target.profileId), launchViewport: launchSize(record.viewport) } : {}),
            target: pages.digest(record ? [record.target.profileId, record.target.browserId, record.target.targetId, record.target.origin] :
                [o.serial, o.package, o.targetId]), document, resources: record?.resourceDigest ?? null, apk: null,
            fixture: fixture?.fixture ?? null, start: fixture?.sha256 ?? null, loaded, requestedSteps };
        const append = journal.prepare('INSERT INTO facts(segment,step,phase,data) VALUES(?,?,?,?)');
        const add = (step, phase, data) => {
            try {
                append.run(segment, step, phase, JSON.stringify({ at: new Date().toISOString(), ...data }));
            }
            catch {
                throw fail('PLAY_TASK_WRITE');
            }
        };
        add(null, 'open', info);
        let previous = '', previousDocument = document;
        return { out, segment, first, fixture, close,
            checkpoint(report, bytes) {
                if (report.documentHash !== undefined && report.documentHash !== previousDocument || info.apk !== report.testApkSha256 && report.testApkSha256) {
                    previousDocument = token(report.documentHash);
                    info.apk = token(report.testApkSha256);
                    add(null, 'binding', { document: previousDocument, apk: info.apk, testBuild: token(report.testBuildIdentity) });
                }
                const entry = report.steps.at(-1);
                if (entry) {
                    const item = { type: entry.type, document: token(entry.document), dispatch: entry.dispatch ?? 'not-applicable', page: entry.page ?? 'unknown',
                        pointer: entry.pointer ?? null, receipt: entry.receipt ?? null, observed: !!entry.diff,
                        diagnostic: entry.diagnostic?.code ?? null };
                    const seq = first + report.steps.length - 1;
                    const id = JSON.stringify([seq, entry.status, item]);
                    if (id !== previous) {
                        add(seq, entry.status, item);
                        previous = id;
                    }
                }
                if (report.captureEnd)
                    add(null, 'closed', { status: report.status, manifest: sha(bytes) });
            }
        };
    }
    catch (e) {
        close();
        throw e;
    }
}
function data(row) {
    if (!row)
        return {};
    if (typeof row.data !== 'string' || row.data.length > 4096)
        throw fail('PLAY_TASK_INVALID');
    const raw = JSON.parse(row.data);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw))
        throw fail('PLAY_TASK_INVALID');
    return raw;
}
const field = (x) => typeof x === 'string' && /^[a-zA-Z0-9_.-]{1,64}$/.test(x) ? x : null;
function summary(row) {
    if (!row)
        return null;
    const m = data(row);
    return { step: Number(row.step), segment: Number(row.segment), type: field(m.type),
        state: field(row.phase), document: token(m.document), dispatch: field(m.dispatch), page: field(m.page), pointer: field(m.pointer),
        receipt: field(m.receipt), observed: m.observed === true, diagnostic: field(m.diagnostic),
        evidence: pathFor(Number(row.segment)) + '/manifest.json' };
}
function launchSize(raw) {
    if (!raw || typeof raw !== 'object')
        return undefined;
    const { width, height, deviceScaleFactor, mobile } = raw;
    if (![width, height].every(x => typeof x === 'number' && Number.isInteger(x) && x >= 240 && x <= 2560) ||
        deviceScaleFactor !== 1 || mobile !== false)
        return undefined;
    return String(width) + 'x' + String(height);
}
function evidence(dir, expected, verified) {
    if (!stat(dir)?.isDirectory())
        return { status: 'missing', bytes: 0 };
    const files = fs.readdirSync(dir, { withFileTypes: true });
    let bytes = 0;
    for (const f of files)
        if (f.isFile())
            bytes += fs.statSync(path.join(dir, f.name)).size;
    try {
        const raw = local.read(path.join(dir, 'manifest.json'), 1024 * 1024, 'PLAY_TASK_INVALID');
        if (expected && sha(raw) !== expected)
            return { status: 'changed', bytes };
        const manifest = JSON.parse(raw.toString('utf8'));
        for (const step of manifest.steps) {
            for (const a of step.artifacts ?? []) {
                if (!field(a.filename) || path.basename(a.filename) !== a.filename || a.filename === '.' || a.filename === '..' ||
                    sha(local.read(path.join(dir, a.filename), 64 * 1024 * 1024, 'PLAY_TASK_INVALID')) !== a.sha256)
                    return { status: 'changed', bytes };
            }
        }
        if (expected)
            verified?.(manifest);
        return { status: expected ? 'verified' : 'unfinished', bytes };
    }
    catch {
        return { status: 'incomplete', bytes };
    }
}
// Count final manifest rows once, never intermediate SQLite checkpoints.
// The detailed history still explains partial dispatch after an interruption.
function totals(db, dir, outside, endpoint) {
    const segments = db.prepare("SELECT segment,data FROM facts WHERE phase='open' ORDER BY segment").all();
    const close = db.prepare("SELECT data FROM facts WHERE segment=? AND phase='closed'");
    const issues = [];
    const profiles = new Set(), documents = new Set(), viewports = new Set(), loads = new Set();
    const single = (values) => values.size === 1 ? [...values][0] : null;
    let checked = 0, verified = 0, steps = 0, completed = 0, clicks = 0, received = 0, dispatches = 0, diffs = 0;
    let timedSteps = 0, stepMs = 0, bytes = 0, gaps = 0, unknownDocument = false;
    const gap = (segment, reason) => { gaps++; if (issues.length < 8)
        issues.push({ segment, reason }); };
    for (const row of segments) {
        const segment = Number(row.segment), head = data(row);
        if (!Number.isSafeInteger(segment) || segment < 1)
            throw fail('PLAY_TASK_INVALID');
        const last = data(close.get(segment));
        profiles.add(token(head.profile));
        viewports.add(typeof head.launchViewport === 'string' && /^\d{3,4}x\d{3,4}$/.test(head.launchViewport) ? head.launchViewport : null);
        const load = token(head.loaded?.sha256);
        const document = token(head.document);
        let report;
        const proof = evidence(path.join(dir, pathFor(segment)), token(last.manifest), r => { report = r; });
        bytes += proof.bytes;
        if (!report) {
            gap(segment, proof.status);
            loads.add(null);
            continue;
        }
        if (report.segment !== segment || report.status !== last.status || !['complete', 'failed', 'partial'].includes(report.status) || !Array.isArray(report.steps) ||
            report.steps.length > 50 || report.steps.some((s, i) => !s || s.index !== i || typeof s.type !== 'string')) {
            gap(segment, 'inconsistent');
            loads.add(null);
            continue;
        }
        verified++;
        if (document)
            documents.add(document);
        loads.add(load);
        if (load)
            checked++;
        let complete = report.status === 'complete' && report.steps.length === head.requestedSteps && report.steps.length > 0;
        for (const s of report.steps) {
            steps++;
            if (s.status === 'completed')
                completed++;
            else
                complete = false;
            if (s.dispatch === 'acknowledged')
                dispatches++;
            if (s.diff)
                diffs++;
            if (s.type === 'web-click') {
                clicks++;
                if (s.page === 'click' && s.receipt === 'release')
                    received++;
                else
                    complete = false;
            }
            const id = token(s.document);
            if (id)
                documents.add(id);
            else if (!document || head.host === 'android')
                unknownDocument = true;
            if (typeof s.durationMs === 'number' && Number.isSafeInteger(s.durationMs) && s.durationMs >= 0) {
                timedSteps++;
                stepMs += s.durationMs;
            }
        }
        if (!complete)
            gap(segment, report.status === 'complete' ? 'incomplete' : report.status);
    }
    const incomplete = gaps > 0 || outside > 0 || endpoint === 'unverified';
    return { status: incomplete ? 'incomplete' : 'complete',
        segments: segments.length, verifiedSegments: verified, steps, completed, dispatches, clicks, received, diffs,
        timedSteps, stepMs: timedSteps ? stepMs : null, bytes, gaps, issues, outsideHistory: outside, endpoint,
        launchViewport: single(viewports), knownDocuments: documents.size, document: incomplete || unknownDocument ? null : single(documents),
        profile: incomplete ? null : single(profiles), loadCheckedSegments: checked, delivery: incomplete ? null : single(loads) };
}
// Read only. No connection, no automatic continuation and no inferred game outcome.
function inspect(input, selected, aggregate = false) {
    if (typeof input !== 'string' || !input.trim() || !stat(input)?.isDirectory() ||
        selected !== undefined && (typeof selected !== 'string' || !(/^[1-9][0-9]{0,8}$/).test(selected)))
        throw fail('PLAY_TASK_INVALID');
    const dir = path.resolve(input);
    const db = open(dir, false);
    try {
        db.exec('BEGIN');
        const registered = new Set(db.prepare("SELECT segment FROM facts WHERE phase='open'").all().map(r => pathFor(Number(r.segment))));
        const outside = fs.readdirSync(dir).filter(name => name.startsWith('step-') && !registered.has(name)).length;
        const total = registered.size;
        const highest = Number(db.prepare('SELECT max(segment) AS n FROM facts').get()?.n);
        const segment = selected === undefined ? highest : Number(selected);
        if (!Number.isSafeInteger(segment) || segment < 1 || segment > highest)
            throw fail('PLAY_TASK_INVALID');
        const header = data(db.prepare("SELECT data FROM facts WHERE segment=? AND phase='open'").get(segment));
        if (!header.host)
            throw fail('PLAY_TASK_INVALID');
        const prior = db.prepare("SELECT segment,data FROM facts WHERE phase='open' AND segment<=? AND json_type(data,'$.loaded')='object' ORDER BY id DESC LIMIT 1").get(segment);
        const latest = data(prior).loaded;
        const binding = data(db.prepare("SELECT data FROM facts WHERE segment=? AND phase='binding' ORDER BY id DESC LIMIT 1").get(segment));
        const close = data(db.prepare("SELECT data FROM facts WHERE segment=? AND phase='closed'").get(segment));
        const last = summary(db.prepare("SELECT * FROM facts WHERE segment<=? AND step IS NOT NULL ORDER BY id DESC LIMIT 1").get(segment));
        const confirmed = summary(db.prepare("SELECT * FROM facts WHERE segment<=? AND phase='completed' ORDER BY id DESC LIMIT 1").get(segment));
        const lastInput = summary(db.prepare("SELECT * FROM facts WHERE segment<=? AND step IS NOT NULL AND json_extract(data,'$.dispatch') NOT IN ('not-applicable','not-started') ORDER BY id DESC LIMIT 1").get(segment));
        const gaps = db.prepare("SELECT segment FROM facts WHERE segment<=? GROUP BY segment HAVING sum(phase='closed' AND json_extract(data,'$.status')='complete')=0 ORDER BY segment DESC").all(segment);
        const folder = pathFor(segment);
        const loaded = header.loaded;
        const proof = evidence(path.join(dir, folder), token(close.manifest));
        const hostFile = path.join(dir, folder, 'host.json');
        const document = token(binding.document ?? header.document);
        let endpoint = 'none', loadTimeAvailable = null;
        if (header.fixture) {
            try {
                const start = replay.start(dir);
                if (start.sha256 !== header.start || start.fixture !== header.fixture || start.state.documentHash !== document)
                    throw fail('PLAY_RUN_CHANGED');
                loadTimeAvailable = start.loadTime !== null;
                endpoint = 'open';
                if (stat(path.join(dir, 'end.json'))) {
                    const end = replay.point(dir, 'end');
                    if (end.start !== start.sha256 || end.fixture !== start.fixture || end.host !== start.host ||
                        end.loadTime !== start.loadTime || end.state.documentHash !== document ||
                        start.state.capturedAt > end.state.capturedAt || pages.digest(start.scene.game) !== pages.digest(end.scene.game))
                        throw fail('PLAY_RUN_CHANGED');
                    state.compare(start.state, end.state);
                    endpoint = 'recorded';
                }
            }
            catch {
                endpoint = 'unverified';
            }
        }
        let chromeBinding = null;
        if (header.host === 'chrome' && stat(hostFile)?.isFile()) {
            try {
                const raw = local.json(hostFile, 16384, 'PLAY_TASK_INVALID');
                if (pages.digest(raw.target) === document)
                    chromeBinding = folder + '/host.json';
            }
            catch { /* A missing or edited binding must not replace the journal target. */ }
        }
        return { schemaVersion: 1, segment, totalSegments: total, round: field(header.round), host: field(header.host),
            ...(aggregate ? { totals: totals(db, dir, outside, endpoint) } : {}),
            target: token(header.target), document, resources: token(header.resources), apk: token(binding.apk), testBuild: token(binding.testBuild),
            fixture: token(header.fixture), fixtureStart: token(header.start), loaded: loaded ? { sha256: token(loaded.sha256),
                documentSha256: token(loaded.documentSha256), coverage: field(loaded.coverage) } : null,
            status: field(close.status) ?? 'unfinished', requestedSteps: Number(header.requestedSteps),
            previousLoad: prior && latest ? { segment: Number(prior.segment), sha256: token(latest.sha256),
                sameDocument: !!document && document === data(prior).document } : null,
            outsideHistory: outside, endpoint, loadTimeAvailable,
            last, confirmed, lastInput, unclosedOrIncomplete: gaps.length, recentGaps: gaps.slice(0, 8).map(g => Number(g.segment)),
            evidence: { ...proof, manifest: folder + '/manifest.json' }, chromeBinding,
            notes: notes.filter(f => stat(path.join(dir, f))?.isFile()), documentNow: 'unknown',
            businessResult: 'not-inferred', automaticReplay: false };
    }
    catch {
        throw fail('PLAY_TASK_INVALID');
    }
    finally {
        db.close();
    }
}
function fromTask(o, info = inspect(o.task)) {
    if (o.serial || o.package || o.host || o['target-id'] || o['webview-socket'] ||
        !info.chromeBinding || typeof o.task !== 'string')
        throw fail('PLAY_TASK_BINDING');
    o.host = 'chrome';
    o['host-file'] = path.resolve(o.task, info.chromeBinding);
    const record = host.chrome(o);
    if (pages.digest(record.target) !== info.document || record.resourceDigest !== info.resources)
        throw fail('PLAY_TASK_BINDING');
    o.chromeRecord = record;
}
async function observeNow(o, info) {
    if (!o.serial && !o.host)
        fromTask(o, info);
    // Historical Android tasks must not validate an updated APK or another
    // Android user as the old test copy even when CDP still looks identical.
    if (info.host === 'android' && (!info.testBuild || !info.document || !o['target-id'] ||
        info.target !== pages.digest([o.serial, o.package, o['target-id']])))
        throw fail('PLAY_TASK_BINDING');
    if (info.host !== (o.host === 'chrome' ? 'chrome' : 'android'))
        throw fail('PLAY_TASK_BINDING');
    const selection = state.selection({ paths: o.paths });
    if (selection.paths.length > 12)
        throw fail('STATE_PATH');
    return pages.use(o, async (page) => {
        if (page.documentHash !== info.document)
            throw fail('PLAY_TASK_BINDING');
        const probe = require('./play-observe.cjs');
        const snapshot = probe.project(await page.evaluate(probe.expression(true)));
        const selected = selection.paths.length ? await state.capture(page, page.documentHash, selection) : null;
        const values = selected?.rows.filter(([key]) => selection.paths.includes(key))
            .map(([key, value]) => [key, value === null || typeof value === 'number' || typeof value === 'boolean' ? value : 'omitted']);
        return { at: new Date().toISOString(), domAgrees: snapshot.domAgrees, controls: snapshot.controls,
            blockingSurface: snapshot.blockingSurface, values, complete: selected?.complete ?? null };
    }, info.host === 'android' ? { expectedBuild: info.testBuild } : {});
}
async function print(o) {
    if (o.format !== undefined && o.format !== 'text' && o.format !== 'json')
        throw fail('INVALID_CLI_ARGUMENTS');
    if (o.summary !== undefined || o.also !== undefined) {
        if (o.summary !== 'yes' || o.segment !== undefined || o.current !== undefined || o.paths !== undefined ||
            o.serial || o.host || o['target-id'] || o['webview-socket'] || o['test-app'])
            throw fail('PLAY_HISTORY_SUMMARY');
        const first = inspect(o.task, undefined, true).totals;
        const second = o.also === undefined ? undefined : inspect(o.also, undefined, true).totals;
        const tasks = second ? [first, second] : [first];
        const same = (a, b) => a && b ? a === b : null;
        const comparison = second ? { sameProfile: same(first.profile, second.profile), sameDocument: same(first.document, second.document),
            sameDelivery: same(first.delivery, second.delivery) } : undefined;
        if (o.format === 'text') {
            for (const [index, h] of tasks.entries())
                console.log([
                    '任务 ' + (index + 1) + ' · ' + h.status + ' · 启动视口 ' + (h.launchViewport ?? '未单独确认') + ' · 已知文档 ' + h.knownDocuments,
                    '证据已核对 ' + h.verifiedSegments + '/' + h.segments + ' 段 · 完成步骤 ' + h.completed + '/' + h.steps + ' · 调度确认 ' + h.dispatches +
                        ' · 目标收到点击 ' + h.received + '/' + h.clicks + ' · 步骤计时 ' + (h.stepMs === null ? '未知' : h.stepMs + ' ms / ' + h.timedSteps + ' 步'),
                    '实载核对 ' + h.loadCheckedSegments + ' 段 · 缺口 ' + h.gaps + ' [' + h.issues.map(g => g.segment).join(',') + '] · 未入历史 ' + h.outsideHistory
                ].join('\n'));
            if (comparison)
                console.log(JSON.stringify(comparison));
            console.log('仅汇总可核对的历史记录。业务结果另验。');
        }
        else
            console.log(JSON.stringify({ schemaVersion: 1, scope: 'verified-history', tasks, comparison,
                documentNow: 'unknown', businessResult: 'not-inferred', automaticReplay: false }));
        if (tasks.some(h => h.status !== 'complete'))
            process.exitCode = 2;
        return;
    }
    if (o.current !== undefined && o.current !== 'yes' || !o.current && (o.paths || o.serial || o.host || o['target-id'] || o['webview-socket'] || o['test-app']))
        throw fail('PLAY_TASK_OPTIONS');
    const info = inspect(o.task, o.segment);
    const current = o.current === 'yes' ? await observeNow(o, info) : null;
    if (o.format === 'text') {
        console.log([
            `片段 ${info.segment}（共 ${info.totalSegments} 段） · 轮次 ${info.round} · ${info.status} · ${info.host}`,
            `最近步骤 ${info.last?.step ?? '无'} · 最近完成 ${info.confirmed?.step ?? '无'} · 最近输入 ${info.lastInput?.step ?? '无'} ${info.lastInput?.dispatch ?? ''} · 页面 ${info.lastInput?.page ?? '未知'}`,
            `未完整片段 ${info.unclosedOrIncomplete} [${info.recentGaps.join(',')}] · ${info.evidence.status} ${info.evidence.manifest}`,
            `原绑定 ${info.chromeBinding ?? '另核对'} · 本段实载 ${info.loaded?.sha256?.slice(0, 12) ?? '未核对'} · 起点 ${info.fixture?.slice(0, 12) ?? '未记录'}`,
            ...(!info.loaded && info.previousLoad ? ['历史实载见片段 ' + info.previousLoad.segment + '，当前是否实载需另核对。'] : []),
            '终点 ' + info.endpoint + ' · 目录内另有 ' + info.outsideHistory + ' 个 step-* 未记入历史。',
            ...(current ? ['本次观察（不补写历史） ' + JSON.stringify(current)] : ['离线记录。可用 --current yes 核对原页面。']),
            ...(info.endpoint === 'recorded' ? ['本轮已记录终点。'] : ['续做用 play action 或 journey --task 原目录 --file 新动作 --test-environment yes。保留缺口，不重放。'])
        ].join('\n'));
    }
    else
        console.log(JSON.stringify({ ...info, ...(current ? { current, documentNow: 'matched-at-observation' } : {}) }));
    if (info.status !== 'complete' || info.evidence.status !== 'verified' || info.endpoint === 'unverified' || info.outsideHistory || current?.complete === false)
        process.exitCode = 2;
}
