'use strict';
(() => {
  const root=document.querySelector('#outlet');
  let previous;
  function render(){
    previous?.abort();
    previous=new AbortController();
    const options={signal:previous.signal};
    const values=window.SugarCube.State.variables;
    root.innerHTML='<button id="toggle" aria-expanded="false" aria-controls="drawer">找线路</button>'+
      '<section id="drawer" hidden><label>筛选 <input id="query" type="search" placeholder="车站"></label>'+
      '<button id="select">河湾线</button></section><output id="route"></output>';
    const toggle=root.querySelector('#toggle');
    const panel=root.querySelector('#drawer');
    const query=root.querySelector('#query');
    const narrow=()=>matchMedia('(max-width: 520px)').matches;
    function closeDrawer(restore){
      panel.hidden=true;
      toggle.setAttribute('aria-expanded','false');
      if(restore)toggle.focus();
    }
    function openDrawer(){
      values.visits++;
      toggle.focus();
      panel.hidden=false;
      toggle.setAttribute('aria-expanded','true');
      if(narrow())query.focus();
      if(panel.hidden)setTimeout(()=>console.error('Station drawer lost on open'),160);
    }
    toggle.onclick=()=>panel.hidden?openDrawer():closeDrawer(true);
    toggle.addEventListener('focusout',function leaveButton(event){
      if(!narrow() || panel.hidden)return;
      if(!toggle.contains(event.relatedTarget))closeDrawer(false);
    });
    document.addEventListener('pointerdown',event=>{
      if(!root.contains(event.target))closeDrawer(false);
    },options);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!panel.hidden)closeDrawer(true);
    },options);
    root.querySelector('#select').onclick=()=>{
      values.route=1;
      root.querySelector('#route').textContent='已选河湾线';
      closeDrawer(true);
    };
  }
  addEventListener('rebuild',render);
  render();
})();
