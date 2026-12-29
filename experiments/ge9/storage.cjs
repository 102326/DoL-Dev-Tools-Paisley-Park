'use strict';
// Compare crash recovery of the same ordered facts. No GE or user database is opened.
// Empty process per writer, local generated data and an intentional SIGKILL.
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {DatabaseSync}=require('node:sqlite');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const root=process.argv[3], mode=process.argv[2];
function database(dir) {
  const db=new DatabaseSync(path.join(dir,'steps.db'));
  db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=200; CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY, body TEXT NOT NULL)');
  return db;
}
if(mode){
  const db=mode==='sqlite'?database(root):null;
  const insert=db?.prepare('INSERT INTO events VALUES (?,?)');
  const fd=db?null:fs.openSync(path.join(root,'events.jsonl'),'ax',0o600);
  for(let i=1;i<=201;i++){
    for(const status of ['attempted','acknowledged','observed']){
      const line=JSON.stringify({step:i,status,kind:'web-click',document:'a'.repeat(64),round:1});
      if(db)insert.run((i-1)*3+['attempted','acknowledged','observed'].indexOf(status)+1,line);
      else {fs.writeFileSync(fd,line+'\n');fs.fsyncSync(fd)}
      if(i===201 && status===process.argv[4])process.kill(process.pid,'SIGKILL');
    }
  }
  process.exitCode=1;
}else{
  const results=[];
  for(const point of ['attempted','acknowledged'])for(const type of (point==='attempted'?['append','sqlite']:['sqlite','append'])){
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ge-journal-'));
    try{
      const start=performance.now();
      const child=spawnSync(process.execPath,[__filename,type,dir,point],{timeout:60000});
      const stopped=performance.now();
      assert.ok(child.signal==='SIGKILL'||(process.platform==='win32'&&child.status!==0),child.stderr.toString());
      const db=type==='sqlite'?database(dir):null;
      const events=db?db.prepare('SELECT body FROM events ORDER BY seq').all().map(e=>JSON.parse(e.body)):
        fs.readFileSync(path.join(dir,'events.jsonl'),'utf8').trimEnd().split('\n').map(s=>JSON.parse(s));
      db?.close();
      assert.equal(events.length,point==='attempted'?601:602);
      assert.equal(events[599].status,'observed');
      assert.equal(events.at(-1).step,201);
      assert.equal(events.at(-1).status,point);
      results.push({type,point,events:events.length,writeIncludingStartupMs:Math.round(stopped-start),
        recoveryMs:+(performance.now()-stopped).toFixed(2),
        retainedBytes:fs.readdirSync(dir).reduce((n,f)=>n+fs.statSync(path.join(dir,f)).size,0)});
    }finally{fs.rmSync(dir,{recursive:true,force:true})}
  }
  console.log(JSON.stringify(results));
}
