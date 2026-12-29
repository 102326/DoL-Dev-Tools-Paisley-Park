'use strict';
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const {createInterface}=require('node:readline');
const assert=require('node:assert/strict');
const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs');

async function open(f,after,args=f.isolated,{nodeArgs=[],env=process.env}={}){
  const child=spawn(process.execPath,[...nodeArgs,cli,'play','session',...args],{windowsHide:true,stdio:'pipe',env});
  let stderr='';
  child.stderr.on('data',chunk=>{stderr+=chunk});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const done=once(child,'close');
  after(async()=>{
    if(child.exitCode===null && !child.signalCode)child.stdin.end();
    const timer=setTimeout(()=>child.kill(),5000);
    try {await done}finally{clearTimeout(timer)}
    assert.equal(stderr,'');
  });
  const next=async()=>{
    const timer=setTimeout(()=>child.kill(),12000);
    try{
      const {done,value}=await lines.next();
      assert.equal(done,false,stderr||'unexpected EOF');
      return JSON.parse(value);
    }finally{clearTimeout(timer)}
  };
  const hello=await next();
  assert(hello.ready);
  async function request(q){
    child.stdin.write((typeof q==='string'?q:JSON.stringify(q))+'\n');
    return next();
  }
  return {child,hello,done,request};
}
module.exports={open};
