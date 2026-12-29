'use strict';
// Independent probe only. No build changes, service, install or user checkout edits.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const top=path.resolve(__dirname,'../..');
const requests=[['passage','Transit'],['widget','trainMenu'],['text','河湾线 [a+b]'],
  ['selector','#drawer'],['event','arrived'],['symbol','stopHere'],['path','station.css'],['text','absent']];

async function read(root,variant){
  const engine=variant==='native'?await import('../../scripts/lib/source-find.mts'):require('../../scripts/lib/source-find.cjs');
  const results=[];
  for(const [kind,value] of requests) {
    const item=await engine.findSource({schemaVersion:1,root,clues:[{kind,value}]});
    assert(item.complete);
    assert.equal(item.outcome,value==='absent'?'none':'candidates');
    results.push(item);
  }
  console.log(JSON.stringify(results));
}
function run(){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ge-types-'));
  try{
    const clues=path.join(root,'clues');
    fs.mkdirSync(clues);
    fs.writeFileSync(path.join(clues,'station.twee'),':: Transit\n<<widget "trainMenu">>\n河湾线 [a+b]\n<</widget>>\n');
    fs.writeFileSync(path.join(clues,'station.css'),'#drawer { color: blue }\n');
    fs.writeFileSync(path.join(clues,'station.js'),'function stopHere(){}\ndocument.addEventListener("arrived",stopHere);\n');
    const params={cwd:root,encoding:'utf8',windowsHide:true,timeout:10000,env:{...process.env,NODE_DISABLE_COMPILE_CACHE:'1'}};
    const samples={native:[],compiled:[]};
    let reference;
    for(let i=0;i<12;i++){
      for(const variant of i%2?['native','compiled']:['compiled','native']){
        const start=performance.now();
        const result=spawnSync(process.execPath,[__filename,'--worker',clues,variant],params);
        const elapsed=performance.now()-start;
        assert.equal(result.status,0,result.stderr);
        const data=JSON.parse(result.stdout);
        reference??=data;
        assert.deepStrictEqual(data,reference);
        samples[variant].push(elapsed);
      }
    }
    const median=values=>{
      const ordered=values.toSorted((a,b)=>a-b);
      return Number(((ordered[5]+ordered[6])/2).toFixed(1));
    };
    // Isolate the authoritative TypeScript files. Never fall through to checked-in emitted dependencies.
    const src=path.join(root,'scripts');
    fs.cpSync(path.join(top,'scripts'),src,{recursive:true,filter:name=>fs.lstatSync(name).isDirectory()||
      name.endsWith('.cts')&&!name.endsWith('.d.cts')});
    fs.copyFileSync(path.join(top,'package.json'),path.join(root,'package.json'));
    const entry=spawnSync(process.execPath,[path.join(src,'dol-dev.cts'),'--version'],params);
    const standard=spawnSync(process.execPath,[path.join(top,'scripts/dol-dev.cjs'),'--version'],params);
    assert.equal(standard.status,0);
    assert.equal(standard.stdout.trim(),require('../../package.json').version);
    const reason=/\b(ERR_[A-Z_]+|SyntaxError|MODULE_NOT_FOUND)\b/.exec(entry.stderr)?.[1]||null;
    console.log(JSON.stringify({node:process.version,matchedRequests:requests.length,rounds:12,
      medianMs:{native:median(samples.native),compiled:median(samples.compiled)},
      isolatedEntry:{exit:entry.status,reason,sameVersion:entry.status===0&&entry.stdout===standard.stdout},
      standardEntry:standard.status}));
  }finally{fs.rmSync(root,{recursive:true,force:true})}
}
if(process.argv[2]==='--worker')read(process.argv[3],process.argv[4]).catch(e=>{console.error(e);process.exitCode=1});
else run();
