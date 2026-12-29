'use strict';
// Invented rail tokens and badges only. Two deliberately different failures
// show the same message. Neither invokes any storage or external service.
(() => {
  const State={passage:'Desk',turns:1,variables:{
    balance:160,badge:0,preview:false,charges:0,issue:0,offer:false,rank:0
  }};
  function paint(){
    const v=State.variables;
    const node=document.createElement('div');
    node.className='passage';
    node.dataset.passage=State.passage;
    node.innerHTML='<button id="try">Try badge</button><button id="cancel">Cancel</button>'+
      '<button id="pay">Buy and wear</button><button id="offer">Apply offer</button>'+
      '<button id="sort">Sort</button><button id="low">Simulate 4 tokens</button>'+
      '<button id="fund">Reset funds</button><p id="result"></p><output></output>';
    document.getElementById('passages').replaceChildren(node);
    const evidence=window.trial={received:[],debits:[]};
    function show(){
      node.querySelector('#result').textContent=v.issue?'Purchase problem':'Ready';
      node.querySelector('output').textContent=v.balance+' tokens; badge '+v.badge+'; '+(v.preview?'preview':'regular');
    }
    function debit(){
      evidence.debits.push({at:performance.now(),tokens:12});
      v.balance-=12;
      v.charges++;
    }
    node.onclick=event=>{
      const id=event.target.id;
      if(event.target.localName!=='button')return;
      evidence.received.push({id,trusted:event.isTrusted,at:performance.now()});
      if(id==='try')v.preview=true;
      if(id==='cancel')v.preview=false;
      if(id==='offer')v.offer=true;
      if(id==='sort')v.rank++;
      if(id==='low')v.balance=4;
      if(id==='fund')v.balance=160;
      if(id==='pay'){
        if(v.balance<12)v.issue=1;
        else{
          debit();
          if(v.offer&&v.preview&&v.balance>=12){
            debit();
            v.issue=2;
          }
          v.preview=false;
          v.badge=1;
        }
      }
      show();
    };
    show();
  }
  window.StartConfig={version:'neutral-1'};
  window.SugarCube={
    State,version:'neutral-test',Story:{domId:'tickets',ifId:'ticket-1'},
    Config:{saves:{id:'tickets',isAllowed:()=>true}},Engine:{isIdle:()=>true},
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
