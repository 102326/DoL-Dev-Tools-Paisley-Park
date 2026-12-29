'use strict';
(() => {
  const State={passage:'Station',turns:1,variables:{readings:0,opens:0,closed:false}};
  function paint(){
    const root=document.createElement('div');
    root.className='passage';
    root.dataset.passage=State.passage;
    root.innerHTML='<p><output id="count">0</output> readings</p><button id="add">Add reading</button>'+
      '<button id="drawer">Open drawer</button><section id="panel" hidden><p id="counter"></p>'+
      '<button id="finish">Finish log</button></section><p id="result" role="status"></p>';
    document.querySelector('#passages').replaceChildren(root);
    const v=State.variables;
    const update=()=>{
      root.querySelector('#count').textContent=v.readings;
      root.querySelector('#counter').textContent='Drawer opened '+v.opens+' time(s)';
      root.querySelector('#panel').hidden=!v.opens||v.closed;
      root.querySelector('#result').textContent=v.closed?'Logged '+v.readings+' readings. Total openings: '+v.opens:'';
    };
    root.querySelector('#add').onclick=()=>{v.readings++;update()};
    root.querySelector('#drawer').onclick=()=>{v.opens++;v.closed=false;update()};
    root.querySelector('#finish').onclick=()=>{v.closed=true;update()};
    update();
  }
  window.StartConfig={version:'neutral-v1'};
  window.SugarCube={
    State,version:'neutral-test',Story:{domId:'station',ifId:'station-test'},
    Config:{saves:{id:'station',isAllowed:()=>true}},Engine:{isIdle:()=>true},
    Save:{
      serialize(metadata){return btoa(JSON.stringify({metadata,values:State.variables}))},
      deserialize(data){
        const {values,metadata}=JSON.parse(atob(data));
        State.variables={...values,saveDetails:{loadTime:new Date()}};
        paint();
        return metadata;
      }
    }
  };
  paint();
})();
