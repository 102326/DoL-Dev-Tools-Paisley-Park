'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const {begin}=require('../scripts/lib/browser/action-diff.cjs');
const {events}=require('../scripts/lib/collectors.cjs');

function fixture(){
  const body={localName:'body',id:'',isConnected:true,matches:()=>true};
  const marker=()=>({closest:()=>null,getClientRects(){return this.hidden?[]:[{}]}});
  const state={passage:'One',variables:{money:50,score:3,checked:true}};
  const page={dom:'One',errors:[],body,activeElement:body,
    querySelectorAll(css){return css.includes('.error')?this.errors:[{getAttribute:()=>this.dom}]}};
  const globals={window:{SugarCube:{State:state}},document:page,getComputedStyle:()=>({visibility:'visible'})};
  // Use the same standalone source carrier that is serialized into Chrome.
  const start=()=>{const read=vm.runInNewContext('('+begin.toString()+')()',globals);return ()=>JSON.parse(JSON.stringify(read()))};
  return {start,state,page,globals,marker};
}

test('diff sees focus replacement and new visible errors even at unchanged counts',()=>{
  const {start,page,marker}=fixture();
  const first={localName:'a',id:'dynamic-3',isConnected:true,matches:()=>false};
  const hidden=marker();hidden.hidden=true;page.errors=[marker(),hidden];
  page.activeElement=first;
  const read=start();
  first.isConnected=false;page.activeElement={...first,isConnected:true};
  page.errors.shift();hidden.hidden=false;page.dom='Two';
  const d=read();
  assert.equal(d.focus.before,d.focus.after);
  assert(d.focus.changed&&d.focus.previousDetached&&!d.focus.fellBackToBody);
  assert.deepEqual(d.macroErrors,{before:1,after:1,added:1,truncated:false});
  assert.equal(d.scene.after.passage,'One');assert.equal(d.scene.after.dom,'Two');assert(d.scene.changed);
  assert.deepEqual(d.variables.changes,[]);
});

test('top-level comparison distinguishes absence, non-finite values and references without exporting private content',()=>{
  const {start,state}=fixture(),v=state.variables;
  let getters=0;
  Object.assign(v,{token:98765,memo:'PRIVATE_TEXT',bag:{nested:'PRIVATE_BODY'},ref:{},special:undefined});
  Object.defineProperty(v,'guarded',{get(){getters++;throw Error('must not read')},enumerable:true});
  const read=start();
  v.money-=10;delete v.special;v.nonNumber=NaN;v.checked=false;v.memo='PRIVATE_CHANGED';v.token=12345;
  v.bag.nested='PRIVATE_MUTATION';v.ref={};v.present=null;
  Object.defineProperty(v,'score',{get(){getters++;return 5},enumerable:true});
  const d=read(),byKey=k=>d.variables.changes.find(c=>c.key===k);
  assert.equal(getters,0);assert(!byKey('guarded')&&!byKey('score')&&!byKey('bag')&&!byKey('token'));
  assert.deepEqual(byKey('money'),{key:'money',before:50,after:40});
  assert.equal(byKey('checked').after,false);assert.equal(byKey('special').after,'[absent]');
  assert.equal(byKey('present').after,null);assert.equal(byKey('nonNumber').after,'[NaN]');
  assert(d.variables.nonFinite&&!byKey('ref')&&byKey('memo'));
  assert.equal(d.variables.referenceChanges,1);
  assert.doesNotMatch(JSON.stringify(d),/PRIVATE_|12345|98765/);
});

test('reads a plain V alias, bounds noisy diffs, and distinguishes unavailable from unchanged',()=>{
  const {start,globals,page,marker}=fixture();
  delete globals.window.SugarCube;
  assert.equal(start()().variables.changed,null);
  const v=globals.window.V={};
  const read=start();for(let i=0;i<80;i++)v['count'+i]=i;
  page.errors=Array.from({length:129},marker);
  const d=read();
  assert.equal(d.variables.changed,80);assert.equal(d.variables.changes.length,48);
  assert(d.variables.truncated&&d.macroErrors.truncated);assert.equal(d.macroErrors.added,null);
  assert.equal(start()().variables.changed,0);
});

test('step counters survive a full console buffer without leaking raw payloads',()=>{
  const c=events();
  for(let i=0;i<205;i++)c.onEvent('Runtime.consoleAPICalled',{type:'error'});
  const prior=c.errorCounts();
  c.onEvent('Runtime.consoleAPICalled',{type:'log'});
  c.onEvent('Runtime.consoleAPICalled',{type:'error',args:[{value:'PRIVATE_MESSAGE'}]});
  c.onEvent('Runtime.exceptionThrown',{exceptionDetails:{text:'PRIVATE_MESSAGE'}});
  c.stop();c.onEvent('Runtime.consoleAPICalled',{type:'error'});
  assert.equal(c.snapshot().console.length,200);
  assert.equal(c.errorCounts().consoleErrors-prior.consoleErrors,1);
  assert.equal(c.errorCounts().exceptions-prior.exceptions,1);
  assert.equal(c.errorCounts().unlocated-prior.unlocated,2);
  assert.doesNotMatch(JSON.stringify(c.snapshot()),/PRIVATE_MESSAGE/);
});

test('repeated paint errors retain their counts without creating a new source on every action',()=>{
  const c=events();
  const emit=lineNumber=>c.onEvent('Runtime.consoleAPICalled',{type:'error',
    stackTrace:{callFrames:[{scriptId:'15',lineNumber,columnNumber:0,url:'PRIVATE_URL'}]}});
  for(let n=0;n<250;n++)emit(9);
  const before=c.errorCounts();
  emit(9);emit(9);emit(10);
  assert.equal(c.errorCounts().sites-before.sites,1);
  assert.equal(c.errorCounts().consoleErrors-before.consoleErrors,3);
  assert.equal(c.errorCounts().unlocated,0);
  assert(!JSON.stringify(c.snapshot()).includes('PRIVATE_URL'));
});

test('selector samples separate changed matches from the original focus and omit selectors',()=>{
  const {page,globals}=fixture();
  const query=page.querySelectorAll.bind(page);
  const selector='[data-item="PRIVATE_CATEGORY"]';
  const node=()=>({isConnected:true,localName:'a',id:'',contains(other){return other===this},matches:()=>false});
  const original=node(), replacement=node();
  let current=[original];
  page.querySelectorAll=css=>{
    if(css!==selector)return query(css);
    if(!current)throw Error('PRIVATE_QUERY');
    return current;
  };
  const start=()=>vm.runInNewContext('('+begin.toString()+')('+JSON.stringify(selector)+')',globals);
  const capture=start(),read=()=>JSON.parse(JSON.stringify(capture()));
  assert.deepEqual(read().control,{match:'same',previousDetached:false,focusWithin:false});
  current=[replacement];page.activeElement=replacement;
  assert.deepEqual(read().control,{match:'different',previousDetached:false,focusWithin:true});
  original.isConnected=false;
  assert.equal(read().focus.previousDetached,false);
  assert.deepEqual(read().control,{match:'different',previousDetached:true,focusWithin:true});
  current=[replacement,node()];
  assert.deepEqual(read().control,{match:'multiple',previousDetached:true,focusWithin:null});
  const ambiguous=start();
  current=[];
  assert.deepEqual(read().control,{match:'missing',previousDetached:true,focusWithin:null});
  current=null;
  assert.deepEqual(read().control,{match:'unavailable',previousDetached:true,focusWithin:null});
  assert.doesNotMatch(JSON.stringify(read()),/PRIVATE_/);
  current=[replacement];
  assert.equal(ambiguous().control.match,'unavailable');
  assert.equal(ambiguous().control.focusWithin,null);
  assert.equal(fixture().start()().control,null);
});

test('control summary accepts only known observations and old diffs stay unknown',()=>{
  const {control}=require('../scripts/lib/step-diff.cjs');
  for(const x of [undefined,null,'PRIVATE_INPUT',{}, {match:'PRIVATE_LABEL',previousDetached:true},
    {match:'same',previousDetached:1}])assert.equal(control(x),null);
  assert.deepEqual(control({match:'multiple',previousDetached:false,focusWithin:true,selector:'PRIVATE'}),
    {match:'multiple',previousDetached:false,focusWithin:null});
});
