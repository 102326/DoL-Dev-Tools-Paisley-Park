'use strict';
// Optional upstream Twine 2 engine only. No game resources, external scripts
// or package downloads. Read the template as JSON data rather than evaluating it.
const fs=require('node:fs'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
function story(){
  const raw=fs.readFileSync(process.env.GE_TEST_STORY_FORMAT);
  assert.equal(createHash('sha256').update(raw).digest('hex'),'64ccdac806a162d250273aba3c39aee85765fedab4cf70e6176154a8c34b8820',
    'Expected format.js from upstream SugarCube 2.37.3 for Twine 2.1 local');
  const template=JSON.parse(raw.toString('utf8').slice('window.storyFormat('.length,-2));
  assert.equal(template.name,'SugarCube');
  assert.equal(template.version,'2.37.3');
  const data=`<tw-storydata name="Field Notes" startnode="1" creator="Neutral test" creator-version="1" ifid="360EF891-CCB4-46EF-AC90-3D213108555F" format="SugarCube" format-version="2.37.3" options="" hidden>
  <style role="stylesheet" id="twine-user-stylesheet" type="text/twine-css"></style>
  <script role="script" id="twine-user-script" type="text/twine-javascript">
  Config.saves.maxAutoSaves=0;
  Config.saves.maxSlotSaves=0;
  </script>
  <tw-passagedata pid="1" name="Station" tags="" position="10,10" size="100,100">Beacon Bay. [[Begin-&gt;Measure]]</tw-passagedata>
  <tw-passagedata pid="2" name="Measure" tags="" position="20,20" size="100,100">&lt;&lt;set $readings += 1&gt;&gt;Readings: $readings. [[Continue-&gt;North]]</tw-passagedata>
  <tw-passagedata pid="3" name="North" tags="" position="30,30" size="100,100">&lt;&lt;set $readings += 1&gt;&gt;North Point. Readings: $readings.</tw-passagedata>
  <tw-passagedata pid="4" name="StoryInit" tags="" position="40,40" size="100,100">&lt;&lt;set $readings to 0&gt;&gt;</tw-passagedata>
  </tw-storydata>`;
  return template.source.replaceAll('{{STORY_NAME}}','Field Notes').replace('{{STORY_DATA}}',()=>data);
}
module.exports={story};
