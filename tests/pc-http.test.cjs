'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {load,serve}=require('../scripts/lib/pc-http.cjs');
function fixture(t){const root=fs.mkdtempSync(path.join(os.tmpdir(),'paisley-pc-http-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,'page.html'),'<script src="assets/app.js"></script>');fs.writeFileSync(path.join(root,'app.js'),'window.ready=true');fs.writeFileSync(path.join(root,'private.txt'),'not served');return root}
test('selected HTTP resources are snapshotted; private siblings and invalid manifests are excluded',t=>{
 const root=fixture(t),html=path.join(root,'page.html'),manifest=path.join(root,'resources.json');
 fs.writeFileSync(manifest,JSON.stringify({schemaVersion:1,resources:[{urlPath:'/assets/app.js',file:path.join(root,'app.js')}]}));
 const bundle=load(html,manifest);assert.equal(bundle.files.size,2);assert.match(bundle.digest,/^[a-f0-9]{64}$/);
 fs.writeFileSync(path.join(root,'app.js'),'changed');assert.equal(bundle.files.get('/assets/app.js').bytes.toString(),'window.ready=true');
 for(const urlPath of ['/../secret.js','/assets/../secret.js','/index.html','/secret.txt','//bad.js','/bad%2f.js','/%2e%2e/secret.js','/bad%ff.js']){
  fs.writeFileSync(manifest,JSON.stringify({schemaVersion:1,resources:[{urlPath,file:path.join(root,'app.js')}]}));
  assert.throws(()=>load(html,manifest),{code:'PC_RESOURCES_INVALID'});
 }
});
test('one explicit file uses the same snapshot as a manifest and never scans siblings',t=>{
 const root=fixture(t), html=path.join(root,'page.html');
 const file=path.join(root,'one 站%20.js');
 fs.writeFileSync(file,'globalThis.sent=true');
 const manifest=path.join(root,'mapping.json');
 fs.writeFileSync(manifest,JSON.stringify({schemaVersion:1,resources:[{file,urlPath:'/one%20站%2520.js'}]}));
 const single=load(html,undefined,file);
 assert.deepEqual(single.inventory,load(html,manifest).inventory);
 assert.equal(single.digest,load(html,manifest).digest);
 assert.deepEqual([...single.files.keys()],['/index.html','/one 站%20.js']);
 fs.writeFileSync(file,'changed');
 assert.equal(single.files.get('/one 站%20.js').bytes.toString(),'globalThis.sent=true');
 for(const args of [[manifest,file],[undefined,'relative.js'],[undefined,root],[undefined,path.join(root,'missing.js')]]){
   assert.throws(()=>load(html,...args),{code:'PC_RESOURCES_INVALID'});
 }
 const collision=path.join(root,'index.html');
 fs.writeFileSync(collision,'shadow');
 assert.throws(()=>load(html,undefined,collision),{code:'PC_RESOURCES_INVALID'});
 if(process.platform!=='win32'){
   const alias=path.join(root,'alias.js');fs.symlinkSync(file,alias);
   assert.throws(()=>load(html,undefined,alias),{code:'PC_RESOURCES_INVALID'});
 }
});
test('large explicit sprite lists retain the non-raster limit and never expose sibling files', t => {
  const root = fixture(t);
  const html = path.join(root, 'page.html');
  const manifest = path.join(root, 'sprites.json');
  const file = path.join(root, 'sprite.png');
  fs.writeFileSync(file, Buffer.from('89504e470d0a1a0a', 'hex'));
  const read = resources => {
    fs.writeFileSync(manifest, JSON.stringify({ schemaVersion: 1, resources }));
    return load(html, manifest);
  };
  const entries = Array.from({ length: 1024 }, (_, i) => ({
    urlPath: '/img/' + 'x'.repeat(200) + i + '.png', file,
  }));
  const bundle = read(entries);
  assert.ok(fs.statSync(manifest).size > 262144);
  assert.equal(bundle.inventory.length, 1025);
  assert.equal(bundle.files.has('/private.txt'), false);
  for (const ext of ['.js', '.svg', '.png']) {
    const scripts = entries.slice(0, 513).map((_, i) => ({
      urlPath: '/other/' + i + ext, file: path.join(root, 'app.js'),
    }));
    assert.throws(() => read(scripts), { code: 'PC_RESOURCES_INVALID' });
  }
  const tooMany = Array.from({ length: 32769 }, (_, i) => ({ urlPath: '/' + i + '.png', file }));
  assert.throws(() => read(tooMany), { code: 'PC_RESOURCES_INVALID' });
  assert.ok(fs.statSync(manifest).size < 12 * 1024 * 1024);
  const valid = JSON.stringify({ schemaVersion: 1, resources: [] });
  fs.writeFileSync(manifest, valid + ' '.repeat(12 * 1024 * 1024));
  assert.throws(() => load(html, manifest), { code: 'PC_RESOURCES_INVALID' });
});
test('HTTP accepts only the selected authority and files, closes its own port',async t=>{
 const root=fixture(t),manifest=path.join(root,'manifest.json');fs.writeFileSync(manifest,JSON.stringify({schemaVersion:1,resources:[{urlPath:'/assets/虚构 file.js',file:path.join(root,'app.js')}]}));const bundle=load(path.join(root,'page.html'),manifest);
 const allocator=net.createServer();await new Promise(r=>allocator.listen(0,'127.0.0.1',r));const port=allocator.address().port;await new Promise(r=>allocator.close(r));
 const instance=await serve(bundle,port);try{
  const first=instance.startupProgress();assert.equal(Object.isFrozen(first),true);assert.equal(first.requests,0);
  assert.equal((await fetch(instance.url,{headers:{Cookie:'synthetic-private-cookie'}})).status,200);
  assert.equal((await fetch(instance.url,{method:'HEAD'})).status,200);
  assert.equal(instance.startupProgress().mainGetRequests,1);assert.equal(instance.startupProgress().mainResponsesFinished,1);assert.equal(first.requests,0);
  assert.equal(await (await fetch(new URL('/assets/虚构%20file.js',instance.url))).text(),'window.ready=true');
  assert.equal((await fetch(new URL('/private.txt',instance.url))).status,404);
  assert.equal((await fetch(instance.url,{method:'POST'})).status,403);
  const http=require('node:http');const status=await new Promise((resolve,reject)=>{http.get(instance.url,{headers:{Host:'example.invalid'}},r=>{r.resume();resolve(r.statusCode)}).on('error',reject)});assert.equal(status,403);
  const progress=instance.startupProgress();assert.equal(progress.requests,6);assert.equal(progress.mainGetRequests,1);assert.equal(progress.mainResponsesFinished,1);assert.equal(progress.mainResponsesClosedEarly,0);assert.equal(progress.truncated,false);assert.equal(JSON.stringify(progress).includes('cookie'),false);
  // The parser's normal clientError handling must still close malformed HTTP with 400.
  const malformed=await new Promise((resolve,reject)=>{const socket=net.createConnection({host:'127.0.0.1',port});let text='';socket.setTimeout(2000,()=>{socket.destroy();reject(Error('Malformed request did not close'))});socket.on('data',bytes=>{text+=bytes.toString()});socket.once('end',()=>resolve(text));socket.once('error',reject);socket.once('connect',()=>socket.write('GET / HTTP/1.1\r\nBroken header\r\n\r\n'))});assert.match(malformed,/^HTTP\/1\.1 400/);assert.equal(instance.startupProgress().requests,6);
  await assert.rejects(serve(bundle,port),{code:'EADDRINUSE'});
  const cli=process.env.GE_ARCHIVE_CLI||require.resolve('../scripts/dol-dev.cjs');
  const run=(p)=>require('node:child_process').spawnSync(process.execPath,[cli,'host','start','--file',path.join(root,'page.html'),
    '--chrome',path.join(root,'unused'),'--port',String(p),'--mode','headless','--out',path.join(root,'start-'+p)],{encoding:'utf8',timeout:10000});
  const busy=run(port);
  assert.equal(busy.status,1);
  assert.match(busy.stderr,/PC_LOOPBACK_BUSY stage=pc.listen/);
  assert.equal((await fetch(instance.url)).status,200);
  for(const p of [1023,65536]){
    assert.match(run(p).stderr,/PC_INPUT_INVALID/);
    assert(!fs.existsSync(path.join(root,'start-'+p)));
  }
 }finally{await instance.close()}
 await assert.rejects(fetch(instance.url));
});
test('existing Android target keys remain identical and Chrome binding has a separate profile key',()=>{
 const {key}=require('../scripts/lib/runtime-target.cjs'),{createHash}=require('node:crypto');
 const android={serial:'synthetic-device',package:'org.example.fixture',userId:'0'};
 assert.equal(key(android),createHash('sha256').update(JSON.stringify([android.serial,android.package,android.userId])).digest('hex'));
});

test('compiled game HTML can exceed 64 MiB; HTML and auxiliary resources keep distinct hard bounds',t=>{
 const root=fixture(t),html=path.join(root,'page.html'),manifest=path.join(root,'large.json');
 const resize=(file,bytes)=>{const fd=fs.openSync(file,'w');try{fs.ftruncateSync(fd,bytes)}finally{fs.closeSync(fd)}};
 resize(html,64*1024*1024+1);
 assert.equal(load(html).inventory[0].bytes,64*1024*1024+1);
 resize(html,128*1024*1024+1);
 assert.throws(()=>load(html),{code:'PC_RESOURCES_INVALID'});
 resize(html,1);const resource=path.join(root,'large.js');resize(resource,64*1024*1024+1);
 fs.writeFileSync(manifest,JSON.stringify({schemaVersion:1,resources:[{urlPath:'/large.js',file:resource}]}));
 assert.throws(()=>load(html,manifest),{code:'PC_RESOURCES_INVALID'});
});
