import type { BoundClient } from './execution-context.cjs';
import type { Capture } from './collectors.cjs';
import { begin } from './browser/action-diff.cjs';

type Signals = ReturnType<ReturnType<typeof begin>>;
type Source = Pick<BoundClient, 'send'>;
type Sample = Awaited<ReturnType<typeof before>>;

// Project bounded, enumerated fields from the page or an older offline artifact.
function control(value: unknown): Signals['control'] {
  if (!value || typeof value !== 'object') return null;
  const { match, previousDetached, focusWithin } = value as Record<string, unknown>;
  if (match === 'unavailable' && previousDetached === null) {
    return { match, previousDetached, focusWithin: null };
  }
  if (typeof previousDetached !== 'boolean') return null;
  if (match === 'same' || match === 'different') {
    return { match, previousDetached, focusWithin: typeof focusWithin === 'boolean' ? focusWithin : null };
  }
  if (match === 'unavailable' || match === 'missing' || match === 'multiple') {
    return { match, previousDetached, focusWithin: null };
  }
  return null;
}

async function before(client: Source, capture: Capture, documentHash: string, selector?: string) {
  const response = await client.send('Runtime.evaluate', {
    expression: `(${begin.toString()})(${selector ? JSON.stringify(selector) : ''})`, returnByValue: false,
  }) as {exceptionDetails?: unknown; result?: {objectId?: string; type?: string}};
  return {
    id: !response.exceptionDetails && response.result?.type === 'function' ? response.result.objectId : undefined,
    counts: capture.errorCounts(), documentHash, startedAt: new Date().toISOString(),
  };
}

async function after(client: Source, capture: Capture, sample: Sample, file = 'diff.json') {
  let data: Signals | undefined;
  if (sample.id) {
    const result = await client.send('Runtime.callFunctionOn', {
      objectId: sample.id, functionDeclaration: 'function(){return this()}', returnByValue: true,
    }) as {exceptionDetails?: unknown; result?: {value?: Signals}};
    if (!result.exceptionDetails) data = result.result?.value;
  }
  const counts = capture.errorCounts();
  const consoleErrors = counts.consoleErrors - sample.counts.consoleErrors;
  const exceptions = counts.exceptions - sample.counts.exceptions;
  const newErrorSites = counts.sites - sample.counts.sites;
  const unlocatedErrors = counts.unlocated - sample.counts.unlocated;
  const warnings: string[] = [];
  if (data?.focus.fellBackToBody) warnings.push('focus-returned-to-body');
  if (newErrorSites || unlocatedErrors || data?.macroErrors.added) warnings.push('errors-observed');
  if (data?.variables.nonFinite) warnings.push('non-finite-value');
  if (data?.variables.truncated) warnings.push('variable-sample-truncated');
  const status = data ? 'observed' as const : 'unavailable' as const;
  // Keep site-specific IDs in the local diff. A redrawn button can have the
  // same tag as its predecessor, so retain the actual node identity flags.
  const tag = (name: string | null) => name?.split('#', 1)[0] || null;
  const focus = data ? {
    before: tag(data.focus.before), after: tag(data.focus.after),
    changed: data.focus.changed, previousDetached: data.focus.previousDetached,
    fellBackToBody: data.focus.fellBackToBody,
  } : null;
  const summary = {
    file, status, warnings, changedVariables: data?.variables.changed ?? null,
    control: control(data?.control), focus, macroErrorsAdded: data?.macroErrors.added ?? null, consoleErrors, exceptions,
  };
  return {
    summary,
    detail: {
      schemaVersion: 1, ...summary, ...data, control: summary.control, newErrorSites, unlocatedErrors,
      documentHash: sample.documentHash, startedAt: sample.startedAt, finishedAt: new Date().toISOString(),
      window: 'Received during this action window; not proof of causation or business completion',
    },
  };
}

async function release(client: Source, sample: Sample) {
  if (sample.id) await client.send('Runtime.releaseObject', { objectId: sample.id });
}

const stepDiff = { before, after, release, control };
export = stepDiff;
