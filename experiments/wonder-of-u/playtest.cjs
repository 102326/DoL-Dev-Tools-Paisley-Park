'use strict';

// Host-side advice over two public GER views. No transport, Recipe execution,
// mutable cursor or second ledger. The Session still owns every write.
function suggest(brief, opening, current) {
  const {location,actor,recipeSha256,priorities,maxActions,allowRestore,changed=[]} = brief;
  if (![location,actor].every(x=>typeof x==='string' && x.trim()) ||
      !/^[a-f0-9]{64}$/.test(recipeSha256) || typeof allowRestore!=='boolean' ||
      !Number.isSafeInteger(maxActions) || maxActions<1 || maxActions>64 ||
      !Array.isArray(priorities) || !priorities.length || priorities.length>8 ||
      !Array.isArray(changed) || changed.length>8 || !changed.every(k=>priorities.includes(k)) ||
      new Set(priorities).size!==priorities.length ||
      !priorities.every(k=>typeof k==='string' && /^[a-z][a-z0-9-]{0,31}$/.test(k)))
    throw Error('Invalid playtest brief');
  const stop = reason => ({stop:reason});
  if (current.pending!==false || current.pendingEffects?.count!==0) return stop('pending');
  const d=current.decision, initial=opening.decision;
  if (current.status!=='active' || current.phase!=='waitingDecision' || !d)
    return stop('decision-unavailable');
  if (!initial || opening.actions!==0 || opening.pending!==false || opening.goalId!==current.goalId ||
      initial.sessionId!==current.goalId || d.sessionId!==current.goalId || d.revision!==current.revision ||
      current.revision<opening.revision || current.resourceGeneration!==opening.resourceGeneration ||
      d.goal.kind!=='project-experiment' || !d.goal.scope?.intents?.includes('experiment') ||
      !d.requiredCheckpoints?.length)
    return stop('different-start');

  // Only the requested dimensions compete. A missing prediction is not a zero.
  const relevant = c => c.kind==='experiment' && c.cost===0 && c.risk==='normal' &&
    c.capability?.provider==='project-experiment' && c.playtest?.recipeSha256===recipeSha256 &&
    c.playtest.location===location && c.playtest.actor===actor;
  const choices = initial.scene.choices.filter(c=>relevant(c) && c.playtest.role==='choice');
  if (!choices.length) return stop('no-reviewed-choice');
  const targets = new Map();
  function include(op,metric){
    if (!targets.has(op)) targets.set(op,[]);
    if (!targets.get(op).includes(metric)) targets.get(op).push(metric);
  }
  for (const metric of priorities) {
    const ranked = choices.filter(c=>Number.isSafeInteger(c.playtest.forecast?.[metric]))
      .sort((a,b)=>b.playtest.forecast[metric]-a.playtest.forecast[metric]);
    if (!ranked.length) return stop('missing-forecast');
    if (!changed.includes(metric) && ranked[1]?.playtest.forecast[metric]===ranked[0].playtest.forecast[metric])
      return stop('ambiguous-priority');
    include(ranked[0].playtest.operation,metric);
  }
  // After the primary goals, cover lower-ranked alternatives affected by this change.
  for (const metric of changed) for (const {playtest:p} of choices)
    if (Number.isSafeInteger(p.forecast?.[metric])) include(p.operation,metric);
  const seen = new Map(), restores=[];
  if (d.outcomes.length!==current.actions ||
      new Set(d.outcomes.map(w=>w.attemptId)).size!==current.actions) return stop('incomplete-history');
  for (const w of d.outcomes) {
    const c=w.descriptor, e=w.evidence;
    if (!c || !relevant(c) || w.outcome!=='occurred' || w.remoteClosed!==true ||
        e?.kind!=='project-experiment' || e.executionCompleted!==true || e.recipeSha256!==recipeSha256 ||
        e.operation!==c.playtest.operation || !w.attemptId) return stop('unverified-outcome');
    if (c.playtest.role==='restore') restores.push(w.attemptId);
    else if (c.playtest.role==='choice' && targets.has(e.operation) && !seen.has(e.operation))
      seen.set(e.operation,w.attemptId);
    else return stop('unexpected-branch');
  }
  const remaining=[...targets.keys()].filter(op=>!seen.has(op));
  const coverage={tried:[...seen].map(([operation,attemptId])=>({operation,attemptId})),
    remaining,untried:choices.map(c=>c.playtest.operation).filter(op=>!seen.has(op))};
  const finish = reason=>({...coverage,stop:reason});
  if (!remaining.length) return finish('planned-branches-observed');
  const operation=remaining[0], live=d.scene.choices.filter(relevant);
  const choice=live.find(c=>c.playtest.role==='choice' && c.playtest.operation===operation);
  const restore=live.filter(c=>c.playtest.role==='restore');
  let candidate=choice;
  if (!choice) {
    if (!seen.size || restores.length!==seen.size-1 || restore.length!==1 ||
        live.some(c=>c.playtest.role==='choice')) return finish('branch-unavailable');
    if (!allowRestore) return finish('restore-out-of-scope');
    candidate=restore[0];
  }
  // Reserve enough for the next choice as well as any intervening restore.
  // Each operation needs a post-read and a checkpoint; restore also needs request.
  const b=d.budget, needed=choice?1:2;
  if (![b.deadline,b.maxActions,b.actions,b.maxReplans,b.replans,b.maxObservations,b.observations]
      .every(n=>Number.isSafeInteger(n) && n>=0) || Date.now()>=b.deadline || b.actions!==current.actions ||
      b.actions+needed>Math.min(maxActions,b.maxActions) || b.replans+needed>b.maxReplans ||
      b.observations+3*needed-1>b.maxObservations) return finish('budget');
  const baseline=seen.get(targets.keys().next().value);
  if (seen.size && !baseline) return finish('different-start');
  const fields=['protocol','requestId','sessionId','bindingGeneration','epoch','revision','planRevision','memoryRevision'];
  const proposal={...Object.fromEntries(fields.map(k=>[k,d[k]])),actionRef:candidate.ref,
    reason:(choice?'Explore ':'Restore for ')+targets.get(operation).join(', '),plan:d.plan,beliefs:d.beliefs,
    ...(choice && baseline?{sameStartAs:baseline}:{})};
  return {...coverage,proposal,operation:candidate.playtest.operation,priorities:targets.get(operation)};
}

module.exports={suggest};
