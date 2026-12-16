const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const {install}=require('../scripts/lib/install-skill.cjs'),{resolve,validateRoot}=require('../.agents/skills/dol-dev-tools-paisley-park/scripts/resolve.cjs');
test('installed creator route needs only the guide in its own Tools tree', t => {
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'creator route '));
 t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const dest=path.join(base,'skills/dol-dev-tools-paisley-park');
 const {toolsRoot}=install(dest);
 const installed=fs.readFileSync(path.join(dest,'SKILL.md'),'utf8');
 const link=installed.match(/\]\(<([^>]+\/docs\/CREATOR\.md)>\)/);
 assert.ok(link,'installed Skill needs an absolute creator guide link');
 const guide=path.resolve(link[1]);
 assert.equal(guide,path.join(toolsRoot,'docs','CREATOR.md'));
 const source=fs.readFileSync(guide,'utf8');
 assert.match(source,/作品接续/);
 assert.doesNotMatch(source,/examples\/creator\/|\.html\)/);
});
test('installed Skill resolves verified Tools outside its directory, preserves existing files and rejects stale location',t=>{
 const base=fs.mkdtempSync(path.join(os.tmpdir(),'dol-skill with spaces-'));t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
 const dest=path.join(base,'global skills/dol-dev-tools-paisley-park'),result=install(dest),env={...process.env};delete env.DOL_DEV_TOOLS_HOME;
 const actual=JSON.parse(execFileSync(process.execPath,[path.join(dest,'scripts/resolve.cjs')],{env,encoding:'utf8'}));assert.equal(actual.root,result.toolsRoot);assert.equal(actual.version,require('../package.json').version);assert.equal(actual.name,require('../package.json').displayName);assert.ok(fs.readFileSync(path.join(dest,'agents/openai.yaml')).equals(fs.readFileSync(path.join(result.toolsRoot,'.agents/skills/dol-dev-tools-paisley-park/agents/openai.yaml'))));
 assert.equal(fs.existsSync(path.join(dest,'scripts/dol-dev.cjs')),false);const saved=fs.readFileSync(path.join(dest,'SKILL.md'),'utf8');assert.equal(saved.includes('../../../docs/'),false);assert.ok(saved.includes('docs/DIAGNOSTICS.md'));assert.ok(saved.includes('docs/GAMEPLAY.md#版本与语义边界>'));assert.throws(()=>install(dest));assert.equal(fs.readFileSync(path.join(dest,'SKILL.md'),'utf8'),saved);
 fs.writeFileSync(path.join(dest,'tool-location.json'),JSON.stringify({schemaVersion:1,toolRoot:path.join(base,'missing')}));assert.throws(()=>resolve(dest,{}));assert.equal(resolve(dest,{DOL_DEV_TOOLS_HOME:result.toolsRoot}).root,result.toolsRoot);
 const invalid=path.join(base,'bad/dol-dev-tools-paisley-park');assert.throws(()=>install(invalid,path.join(base,'missing')));assert.equal(fs.existsSync(invalid),false);
 const help=execFileSync(process.execPath,[actual.cli,'--help'],{env,encoding:'utf8'});assert.ok(help.startsWith(actual.name+' '+actual.version));
 const wrongRoot=path.join(base,'wrong-package');fs.mkdirSync(path.join(wrongRoot,'scripts'),{recursive:true});fs.mkdirSync(path.join(wrongRoot,'docs'));fs.writeFileSync(path.join(wrongRoot,'scripts/dol-dev.cjs'),'');fs.writeFileSync(path.join(wrongRoot,'docs/DIAGNOSTICS.md'),'');fs.writeFileSync(path.join(wrongRoot,'package.json'),JSON.stringify({...require('../package.json'),name:'dol-dev-tools'}));assert.throws(()=>install(path.join(base,'wrong-global/dol-dev-tools-paisley-park'),wrongRoot),/Invalid Tools root/);
 fs.writeFileSync(path.join(wrongRoot,'package.json'),JSON.stringify({...require('../package.json'),displayName:'DoL Dev Tools: Paisley Park',version:'3.0.3'}));assert.equal(validateRoot(wrongRoot).version,'3.0.3');
 fs.writeFileSync(path.join(wrongRoot,'package.json'),JSON.stringify({...require('../package.json'),displayName:'Unrelated Tools'}));assert.throws(()=>validateRoot(wrongRoot),/Invalid Tools root/);
});
