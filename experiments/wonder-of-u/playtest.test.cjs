'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const {suggest}=require('./playtest.cjs');
const brief={location:'Orchard',actor:'Gardener',recipeSha256:'a'.repeat(64),
  priorities:['harvest'],allowRestore:true,maxActions:4};
function choice(operation,forecast){
  return {kind:'experiment',risk:'normal',cost:0,ref:operation+'-fresh',capability:{provider:'project-experiment'},
    playtest:{location:brief.location,actor:brief.actor,recipeSha256:brief.recipeSha256,
      role:forecast?'choice':'restore',operation,forecast}};
}
const low=choice('share',{harvest:0,friendship:1}), high=choice('pick',{harvest:4,friendship:0}),
  other=choice('wait',{weather:1}), restore=choice('rewind');
function observed(descriptor){
  return {descriptor,attemptId:descriptor.ref,outcome:'occurred',remoteClosed:true,
    evidence:{kind:'project-experiment',executionCompleted:true,operation:descriptor.playtest.operation,
      recipeSha256:brief.recipeSha256}};
}
function view(choices=[low,other,high],executed=[]){
  const actions=executed.length,revision=actions+1;
  return structuredClone({actions,goalId:'one',status:'active',phase:'waitingDecision',pending:false,pendingEffects:{count:0},
    revision,resourceGeneration:1,decision:{revision,sessionId:'one',goal:{kind:'project-experiment',scope:{intents:['experiment']}},
      requestId:'request-'+revision,scene:{choices},outcomes:executed.map(observed),requiredCheckpoints:['trial'],
      budget:{actions,observations:actions*3+1,replans:actions,deadline:Date.now()+10000,maxObservations:20,maxActions:6,maxReplans:6}}});
}
test('priorities choose live refs irrespective of order and collapse overlapping goals',()=>{
  const open=view(), reversed=view([high,low,other]);
  assert.equal(suggest(brief,open,open).operation,'pick');
  const story={...brief,priorities:['friendship','harvest']};
  assert.equal(suggest(story,open,reversed).operation,'share');
  const done=suggest(brief,open,view([restore],[high]));
  assert.equal(done.stop,'planned-branches-observed');
  assert.deepEqual(done.untried,['share','wait']);
  assert.equal(done.proposal,undefined);
  const overlap=view([choice('both',{harvest:5,friendship:2}),low]);
  assert.deepEqual(suggest(story,overlap,overlap).priorities,story.priorities);
});
test('changed metric includes a zero-return alternative but excludes unrelated branches',()=>{
  const b={...brief,changed:['harvest']}, open=view();
  assert.equal(suggest(b,open,view([restore],[high])).operation,'rewind');
  const now=view([low,high,other],[restore,high]);
  now.decision.scene.choices[0].ref='new-ref';
  const next=suggest(b,open,now);
  assert.equal(next.proposal.actionRef,'new-ref');
  assert.equal(next.proposal.requestId,now.decision.requestId);
  assert.equal(next.proposal.sameStartAs,high.ref);
  const done=suggest(b,open,view([restore],[high,restore,low]));
  assert.equal(done.stop,'planned-branches-observed');
  assert.deepEqual(done.untried,['wait']);
});
test('do not start a restore without authority, a usable next route and enough remaining budget',()=>{
  const b={...brief,changed:['harvest']}, open=view(), after=view([restore],[high]);
  assert.equal(suggest({...b,allowRestore:false},open,after).stop,'restore-out-of-scope');
  assert.equal(suggest({...b,maxActions:2},open,after).stop,'budget');
  for(const patch of [{maxActions:2},{maxReplans:2},{maxObservations:8},{deadline:0},{maxActions:undefined}]){
    const v=structuredClone(after);Object.assign(v.decision.budget,patch);
    assert.equal(suggest(b,open,v).stop,'budget');
  }
  for(const v of [view([], [high]),view([restore],[high,restore]),view([restore,restore],[high]),
      view([{...restore,cost:1}],[high]),view([{...restore,kind:'load-save'}],[high])]){
    assert.equal(suggest(b,open,v).stop,'branch-unavailable');
  }
});
test('missing signals, mismatched scope, uncertain or unbound results cannot suggest another action',()=>{
  const b={...brief,changed:['harvest']}, open=view();
  for(const mutate of [
    v=>{v.pending=true},v=>{v.pendingEffects.count=1},v=>{v.phase='ready'},
    v=>{v.resourceGeneration++},v=>{v.decision.sessionId='another'},v=>{v.decision.goal.scope.intents=[]},
    v=>{v.decision.outcomes=[]},v=>{v.decision.outcomes[0].remoteClosed=false},
    v=>{v.decision.outcomes[0].outcome='not-occurred'},v=>{delete v.decision.outcomes[0].evidence},
    v=>{v.decision.outcomes[0].evidence.recipeSha256='b'.repeat(64)},
    v=>{v.decision.scene.choices[0].playtest.actor='Stranger'}
  ]){
    const v=view([restore],[high]);mutate(v);
    const advice=suggest(b,open,v);
    assert.ok(advice.stop);assert.equal(advice.proposal,undefined);
  }
  assert.equal(suggest({...brief,priorities:['absent']},open,open).stop,'missing-forecast');
  const tie=view([low,choice('tie',{harvest:0})]);
  assert.equal(suggest(brief,tie,tie).stop,'ambiguous-priority');
});
