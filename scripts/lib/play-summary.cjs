// Generated from play-summary.cts by TypeScript 6.0.2; source-lf-sha256=ec5833ca1fae40624c945b3d5b1f75fb69aa3b1ef2c8c90388f5b6c5eb008945
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.observe = observe;
exports.control = control;
exports.initialControl = initialControl;
exports.action = action;
exports.sequence = sequence;
const count = (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? String(n) : '未知';
const flag = (v) => v === true ? '是' : v === false ? '否' : '未知';
// A quick observation must not print the page's labels, identifiers or raw values.
function observe(view) {
    const controls = view.controls;
    const hits = controls?.hits;
    return [
        '场景与页面一致 ' + flag(view.domAgrees) + '，有遮挡层 ' + flag(view.blockingSurface) +
            '，原版状态可读 ' + flag(view.originalStateReadable),
        (controls?.scope === 'document' ? '普通页面可见控件 ' : '可见控件 ') + count(controls?.visible) + (controls?.truncated === true ? '（仅部分）' : '') +
            '，中心命中自身 ' + count(hits?.self) + '、子节点 ' + count(hits?.descendant) +
            '，被挡 ' + count(hits?.blocked) + '，视口外 ' + count(hits?.['outside-viewport']) +
            '，未命中 ' + count(hits?.['no-hit']),
        '仅检查中心点，未执行操作。',
    ].join('\n');
}
function control(value) {
    if (!value)
        return '';
    const status = { same: '仍匹配原控件', different: '匹配另一控件', missing: '控件不再匹配',
        multiple: '匹配多个控件', unavailable: '控件变化未知' }[value.match];
    const detached = value.previousDetached ? '，原控件已移除' : '';
    const focus = value.focusWithin === true ? '，焦点在当前控件内' :
        value.focusWithin === false ? '，焦点在当前控件外' : '';
    return status + detached + focus;
}
function initialControl(first, last) {
    if (!first || !last || (first.match === last.match && first.previousDetached === last.previousDetached &&
        first.focusWithin === last.focusWithin))
        return '';
    return '首次采样时' + control(first) + '。';
}
function signals({ diff, stateDiff }) {
    const parts = [];
    if (diff) {
        const f = diff.focus;
        const tag = (s) => s && /^[a-z][a-z0-9-]{0,31}$/.test(s) ? s : '?';
        parts.push(f ? '焦点 ' + tag(f.before) + ' → ' + tag(f.after) +
            (f.previousDetached ? '（原节点已移除）' : '') + (f.fellBackToBody ? '，退回 body' : '')
            : '焦点未知');
        if (diff.control)
            parts.push(control(diff.control));
        parts.push('新增宏错误 ' + count(diff.macroErrorsAdded) + '，控制台错误 ' + count(diff.consoleErrors) +
            '，异常 ' + count(diff.exceptions));
        if (diff.warnings.includes('non-finite-value'))
            parts.push('出现 NaN 或无穷值');
    }
    if (stateDiff) {
        parts.push('所选状态变化 ' + count(stateDiff.changed) + (stateDiff.complete ? '' : '（仅部分可比）'));
    }
    else if (diff)
        parts.push(diff.changedVariables == null ? '顶层变量变化未知' :
            '顶层变量变化 ' + count(diff.changedVariables) +
                (diff.warnings.includes('variable-sample-truncated') ? '（采样截断）' : ''));
    return parts.join('，');
}
function action(report) {
    const lines = [report.status === 'dispatch-acknowledged' ? '已收到输入回执，业务结果待核对。'
            : report.status === 'not-dispatched' ? '未进入输入派发。' : '输入结果未知，不要重放。'];
    if (report.input === 'dom-activation')
        lines.push('输入方式为 DOM 激活，跳过遮挡检查。');
    if (report.input === 'cdp-mouse')
        lines.push('输入方式为 CDP 鼠标。');
    const follow = report.observation;
    if (follow?.initial && report.diff) {
        const first = initialControl(follow.initial.control, report.diff.control);
        if (first)
            lines.push(first);
    }
    const detail = signals(report);
    if (detail)
        lines.push(detail);
    else if (follow?.initial)
        lines.push('首次采样 ' + signals({ diff: follow.initial }));
    if (follow) {
        if (follow.status === 'observed')
            lines.push('首次采样后收到控制台错误 ' + count(follow.laterConsoleErrors) +
                '、异常 ' + count(follow.laterExceptions) + '，已计入总数。');
        else
            lines.push('复查不完整。' + (follow.initial ? '已保留 initial.json。' : ''));
    }
    if (report.failure)
        lines.push('检查原页面和 manifest.json，勿重复操作。');
    return lines.join('\n');
}
function sequence(report) {
    if (report.status === 'planned')
        return '仅检查计划，共 ' + report.steps.length + ' 步，未执行。';
    const completed = report.steps.filter(s => s.status === 'completed').length;
    const lines = ['执行状态 ' + report.status + '，已完成 ' + completed + ' 步，业务结果待核对。'];
    // Report a final failure even if the step list was truncated for display.
    for (const [i, step] of report.steps.entries()) {
        if (i >= 12 && step.status === 'completed')
            continue;
        const detail = signals(step);
        const diagnostic = step.diagnostic;
        const failure = step.status === 'failed' ? '失败 ' + (diagnostic?.code ?? '原因未确认') +
            (diagnostic?.reason ? ' (' + diagnostic.reason + ')' : '') : '';
        const pending = step.outcome?.startsWith('dispatch acknowledged') ? '已收到回执，观察不完整'
            : step.outcome?.startsWith('unknown') ? '可能已产生效果，请先核对'
                : step.outcome?.startsWith('not dispatched') ? '未派发输入' : '';
        const input = step.type === 'web-activate' ? 'DOM 激活，跳过遮挡检查' : '';
        lines.push(['step-' + i, step.type, input, detail, failure, pending].filter(Boolean).join('  '));
    }
    if (completed > 12)
        lines.push('其余步骤见 manifest.json。');
    if (report.status !== 'complete')
        lines.push('请核对 manifest.json 和原页面，不要重放结果未知的操作。');
    return lines.join('\n');
}
