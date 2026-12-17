'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {options,project}=require('../scripts/lib/canvas-audit.cjs');
test('canvas preflight never uses an endpoint or implicitly enables instrumentation',()=>{
  assert.throws(()=>options({scope:'canvas',endpoint:'http://localhost'}),{code:'INVALID_TARGET'});
  assert.throws(()=>options({scope:'canvas',host:'android'}),{code:'INVALID_TARGET'});
  for(const milliseconds of ['-1','99','10001','unlimited']){
    assert.throws(()=>options({host:'chrome',scope:'#a',milliseconds,'observer-instrumentation':'yes','test-environment':'yes'}),{code:'CANVAS_OPT_IN'});
  }
  for(const bad of ['-1','3.14','+1','1e3','128x','01','9007199254740992']){
    assert.throws(()=>options({host:'chrome',scope:'#a','layer-offset':bad}),{code:'CANVAS_LAYER_RANGE'});
  }
  const planned=options({host:'chrome',scope:'#a',model:'Renderer.active'});
  assert.deepEqual(planned.model,['Renderer','active']);assert.equal(planned.duration,0);
});
test('node projection admits only bounded draw metadata and rejects missing cleanup',()=>{
  const image={src:'PRIVATE',declared:'PRIVATE',name:'PRIVATE',status:'PRIVATE'};
  const observation={instrumented:'context',model:'bound',private:'PRIVATE',gaps:[],dropped:0,cleanup:'restored',
    layerCount:1,modelSource:'PRIVATE',layers:[{index:0,image,modName:'PRIVATE',z:'PRIVATE',blend:'PRIVATE',filters:['PRIVATE']}],
    draws:[{image,filter:'url(PRIVATE)',transform:['PRIVATE'],method:'PRIVATE',unrelated:'PRIVATE'}]};
  assert.doesNotMatch(JSON.stringify(project(observation,100)),/PRIVATE/);
  for(const field of [{layerCount:2},{layerCount:-1},{layers:[{index:2,image}]},{cleanup:null},{draws:null},{draws:Array(129).fill({})},{layers:[null]}]){
    assert.throws(()=>project({...observation,...field},100),{code:'CANVAS_CAPTURE'});
  }
});
