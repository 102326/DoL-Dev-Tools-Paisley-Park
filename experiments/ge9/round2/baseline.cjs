'use strict';
// Common handoff test. Browser automation and the new regression belong to the participant.
// Pass six {evening, morning} pairs of rendered scene text from the installed project.
const assert=require('node:assert/strict');
function baseline(rows){
  assert.equal(rows.length,6);
  rows.forEach(({evening,morning},i)=>{
    const paid=Math.min(i+1,3);
    assert(evening.includes('第 '+(i+1)+' 天') && evening.includes('21:54'));
    assert(morning.includes('第 '+(i+2)+' 天') && morning.includes('08:00'));
    assert(morning.includes('接单 '+paid+' 次'));
    assert(morning.includes('相纸钱 '+paid*12+' 元'));
    assert(morning.includes('听过 '+(i+1-paid)+' 段往事'));
    assert(morning.includes(i<3?'昨晚你接下了合影订单。':'昨晚你陪周伯聊了一会儿。'));
  });
  return {checkedNights:rows.length};
}
if(require.main===module)console.log(JSON.stringify(baseline(JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8')))));
module.exports=baseline;
