'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
const {run,json}=require('./owned-chrome.cjs');
const {sha}=require('../scripts/lib/local-evidence.cjs');
const {redact}=require('../integrations/examples/patch-observation.cjs');
const load=()=>require('../scripts/lib/patch-audit.cjs');

function history(){
  const method={patchSha256:sha('p'),publicationSha256:sha('u')};
  const snap=v=>[{resource:'Station',status:'captured',sha256:sha(v)}];
  return {status:'available',record:{schemaVersion:1,status:'stopped',ownAfterPatchHookReached:true,
    actual:method,reviewed:{...method},document:{timeOrigin:123,nonce:'PRIVATE_DOC'},
    observation:{identity:{documentId:'PRIVATE_DOC',sourceSha256:method.patchSha256},schemaVersion:1,
      selection:{mods:null,publication:'all'},filtered:0,dropped:0,observerErrors:0,active:false,
      cleanup:{patch:'restored',publication:'restored'},stopReason:'explicit',events:[
        {sequence:1,kind:'do_patch',phase:'resolved',mod:'PRIVATE_A',before:snap('a'),after:snap('a')},
        {sequence:2,kind:'do_patch',phase:'resolved',mod:'PRIVATE_B',before:snap('a'),after:snap('b')},
        {sequence:3,kind:'publication',phase:'returned',before:snap('b'),after:snap('b')}
      ]}}};
}
test('reviewed literals and regexes are separate occurrence checks, not upstream callback counts',()=>{
  const {rules,scan}=load();
  const r=scan('a1 a2 a3',rules([{findRegex:'a\\d'}, {findString:'A1'}, {findRegex:'A1',flags:'i'}]));
  assert.deepEqual(r.map(v=>v.occurrences),[3,0,1]);
  assert.equal(r[1].index,1);
  assert.equal(scan('😀',rules([{findRegex:'(?:)',flags:'u'}]))[0].occurrences,2);
  assert.ok(r.every(v=>v.executionMatches===null));
  assert.doesNotMatch(JSON.stringify(r),/A1/);
  for(const value of [null,[],[{}],[{findString:''}],[{findRegex:'('}],[{findRegex:'a',flags:'ii'}],
    [{findString:'a',findRegex:'a'}],[{findRegex:'a',replace:'x'}],Array(33).fill({findString:'a'})]){
    assert.throws(()=>rules(value),{code:'PATCH_RULES'});
  }
  const expensive=scan('a'.repeat(30000)+'!',rules([{findRegex:'^(a+)+$'},{findString:'!'}]));
  assert.equal(expensive[0].occurrences,null);assert.equal(expensive[0].status,'timeout');
  assert.equal(expensive[1].occurrences,1);
  assert.equal(scan('a'.repeat(10000),rules([{findRegex:'a'}]))[0].status,'match-limit');
});
test('regexes share a bounded scan window, overdue checks stay unknown and literal counts remain usable',t=>{
  const {rules,scan}=load();
  let time=0;
  t.mock.method(performance,'now',()=>{time+=600;return time});
  const result=scan('xx',rules([{findRegex:'x'},{findRegex:'x'},{findString:'x'}]));
  assert.deepEqual(result.map(v=>v.status),['counted','budget-exhausted','counted']);
  assert.deepEqual(result.map(v=>v.occurrences),[2,null,2]);
});
test('the select window never infers zero matches, authorship or execution continuity from byte equality',()=>{
  const {chain}=load();
  const r=chain(history(),'Station',sha('b'));
  assert.deepEqual(r.events.map(v=>v.bytesChanged),[false,true,false]);
  assert.deepEqual(r.events.map(v=>v.executionMatches),[null,null,null]);
  assert.equal(r.lastPublicationMatches,true);assert.equal(r.events[0].modNameHash,sha('PRIVATE_A'));
  assert.equal(chain(history(),'Station',sha('c')).lastPublicationMatches,false);
  assert.equal(r.completeHistory,false);assert.deepEqual(r.gaps,[]);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE/);
  for(const [mutate,why] of [
    [o=>o.dropped=3,'dropped'],[o=>o.filtered=1,'filtered'],[o=>delete o.filtered,'filter-unknown'],
    [o=>o.events[0].after=null,'resource-unavailable'],[o=>o.events[0].phase='stopped-unsettled','phase-unconfirmed'],
    [o=>o.events[1].sequence=1,'sequence-invalid'],[o=>o.events[0].before[0].sha256='BAD','resource-unavailable'],
    [o=>o.cleanup.patch='ownership-conflict','cleanup-unconfirmed'],[o=>o.events[1].phase='rejected','method-failed']
  ]){
    const h=history();mutate(h.record.observation);
    assert.ok(chain(h,'Station',sha('b')).gaps.includes(why),why);
  }
  const stale=history();stale.record.observation.identity.documentId='elsewhere';
  assert.equal(chain(stale,'Station',null).events.length,0);
  const after=history();after.record.reviewed.patchSha256=sha('different');
  assert.equal(chain(after,'Station',null).events.length,0);
  assert.ok(chain(history(),'Unknown',null).gaps.includes('resource-unavailable'));
});
test('audit consumes an existing Evidence integration-N.json without associating it to a live page',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-patch-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const file=path.join(dir,'integration-0.json'),out=path.join(dir,'select');
  fs.writeFileSync(file,JSON.stringify({schemaVersion:1,source:'Optional Integration interpretation',data:redact(history())}));
  const args=['audit','--mode','patch','--input',file,'--passage','Station','--out',out];
  assert.equal(JSON.parse(run(args).stdout).status,'observed');
  const result=json(path.join(out,'patch.json'));
  assert.equal(result.chain.events[1].modNameHash,sha('PRIVATE_B'));
  assert.equal(result.chain.lastPublicationMatches,null);assert.equal(result.documentHash,null);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE/);
  assert.match(run(args,1).stderr,/OUTPUT_EXISTS/);
  const text=path.join(dir,'text.txt'),rules=path.join(dir,'rules.json');
  fs.writeFileSync(text,'PRIVATE_TEXT <<widget "meter">><</widget>>');
  fs.writeFileSync(rules,JSON.stringify([{findString:'never'},{findString:'PRIVATE_TEXT'}]));
  const check=path.join(dir,'offline');
  const counts=run(['audit','--mode','patch','--file',text,'--rules',rules,'--widget','meter','--passage','Station','--out',check]);
  assert.deepEqual(JSON.parse(counts.stdout).zeroOnSelectedText,[0]);
  const dry=json(path.join(check,'patch.json'));
  assert.equal(dry.widget.declarations,1);assert.equal(dry.widget.registered,null);
  assert.equal(dry.chain,null);assert.doesNotMatch(JSON.stringify(dry),/PRIVATE/);
  const mix=[...args.slice(0,-1),path.join(dir,'mixed'),'--target','chrome:PRIVATE'];
  assert.match(run(mix,1).stderr,/INVALID/);
  fs.writeFileSync(file,'{}');
  assert.match(run([...args.slice(0,-1),path.join(dir,'bad')],1).stderr,/PATCH_AUDIT_INPUT/);
});
