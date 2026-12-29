'use strict';
// Copy to a fresh private trial directory. Use once per milestone as it happens.
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname,'times.jsonl');
const stages = ['start','seen','reproduced','source','packed','loaded','minimum','extra','done'];
function mark(stage) {
  if (!stages.includes(stage)) throw Error('Unknown milestone');
  const now = Date.now();
  const lines = fs.existsSync(file) ? fs.readFileSync(file,'utf8').trim().split('\n').map(x=>JSON.parse(x)) : [];
  if ((lines.length===0) !== (stage==='start') || lines.some(r=>r.stage===stage||r.stage==='done'))
    throw Error('Start in a fresh directory. Do not backfill or duplicate observations.');
  const elapsed = (now - (lines[0]?.now ?? now))/1000;
  fs.writeFileSync(file,JSON.stringify({stage,now,elapsed})+'\n',{flag:lines.length?'a':'wx',mode:0o600});
  return elapsed;
}
if(require.main===module)console.log(mark(process.argv[2]));
module.exports=mark;
