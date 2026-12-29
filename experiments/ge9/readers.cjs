'use strict';
const fs=require('node:fs'),path=require('node:path');
const assert=require('node:assert/strict');
const {browser}=require('../../tests/owned-chrome.cjs');
const {connect}=require('../../scripts/lib/cdp.cjs');
const controls=require('../../scripts/lib/browser/live-controls.cjs');
const html=fs.readFileSync(path.join(__dirname,'neutral','controls.html'),'utf8');
const after=[];
const bytes=data=>Buffer.byteLength(JSON.stringify(data));
const results=[];
(async()=>{
  try{
    const f=await browser({after:fn=>after.unshift(fn)},html);
    const {endpoint,targetId}=f.record.target;
    const page=await connect(endpoint,10000,()=>{},targetId);
    after.unshift(()=>page.close());
    await page.evaluate("document.body.insertAdjacentHTML('beforeend','<span id=caption>Station ID</span><button aria-labelledby=caption id=dot style=padding:9px></button><section></section><button id=end>End</button>')");
    for(const extra of [0,260,3100]){
      await page.evaluate("document.querySelector('section').innerHTML='<span>Row</span>'.repeat("+extra+")");
      const ax=await page.send('Accessibility.getFullAXTree');
      const dom=await page.send('DOMSnapshot.captureSnapshot',{computedStyles:[]});
      const get=scope=>page.evaluate('('+controls.toString()+')('+JSON.stringify(scope)+',0,true).summary');
      const view=await get(null);
      const focused=await get('#end');
      const buttons=ax.nodes.filter(n=>!n.ignored&&n.role.value==='button');
      assert(buttons.some(n=>n.name.value==='Inside'));
      assert(buttons.some(n=>n.name.value==='Station ID'));
      assert(focused.rows.some(r=>r.label==='End'));
      const flags=obj=>({bytes:bytes(obj),label:JSON.stringify(obj).includes('PRIVATE_LABEL'),value:JSON.stringify(obj).includes('PRIVATE_VALUE')});
      results.push({extra,ax:{...flags(ax),buttons:buttons.length,externalLabel:true},
        snapshot:{...flags(dom),nodes:dom.documents[0].nodes.nodeType.length},
        local:{...flags(view),buttons:view.rows.length,externalLabel:view.rows.some(r=>r.label==='Station ID'),
          bounded:view.bounded,end:view.rows.some(r=>r.label==='End'),focusedEnd:true}});
    }
    console.log(JSON.stringify(results));
  }finally{for(const clean of after)await clean()}
})().catch(e=>{console.error(e);process.exitCode=1});
