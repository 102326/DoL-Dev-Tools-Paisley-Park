// A remote object held by this CDP connection, not a global hook. Never copy
// event text, keystrokes, input values, selectors or DOM nodes into the buffer.
function install(lifetime:number){
  type Step={kind:string;at:number;trusted:boolean;tag:string;path:number[]};
  type Signal={kind:string;at:number;stack:{line:number;column:number}[]};
  const steps:Step[]=[];
  let trigger:Signal|undefined;
  const started=Date.now();
  const controller=new AbortController();
  const options={capture:true,passive:true,signal:controller.signal};
  const gesture=(event:Event)=>{
    if(trigger||event.type==='keydown'&&(!(event instanceof KeyboardEvent)||
      !['Escape','Enter','Tab','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key)))return;
    let node=event.target instanceof Element?event.target:null;
    const tag=node?.localName||'';
    const path:number[]=[];
    while(node&&path.length<6){
      let position=1,other=node.previousElementSibling;
      while(other&&position<255){position++;other=other.previousElementSibling}
      path.unshift(position);
      node=node.parentElement;
    }
    steps.push({kind:event.type,at:Date.now(),trusted:event.isTrusted,
      tag:/^(?:button|input|select|textarea|option|a|span|div|svg|label|form|summary|canvas)$/.test(tag)?tag:'other',path});
    if(steps.length>15)steps.shift();
  };
  for(const type of ['click','input','change','keydown','submit'])window.addEventListener(type,gesture,options);
  window.addEventListener('error',event=>{
    if(event.isTrusted&&event instanceof ErrorEvent)trigger??={kind:'error',at:Date.now(),
      stack:event.lineno?[{line:event.lineno,column:event.colno}]:[]};
  },options);
  window.addEventListener('unhandledrejection',event=>{
    if(event.isTrusted)trigger??={kind:'unhandledrejection',at:Date.now(),stack:[]};
  },options);
  const visible=(node:Element)=>{
    if(!node.getClientRects().length)return false;
    if(node.checkVisibility)return node.checkVisibility({opacityProperty:true,visibilityProperty:true});
    const css=getComputedStyle(node);
    return css.visibility==='visible'&&css.opacity!=='0';
  };
  function symptom(){
    if(document.visibilityState!=='visible'||document.readyState!=='complete'||!document.body)return '';
    const width=document.documentElement.clientWidth;
    if(!width||!innerHeight)return '';
    if(document.documentElement.scrollWidth>Math.max(width*1.4,width+128))return 'overflow';
    // Stop early on content. A long walk is inconclusive, not proof of a blank.
    const nodes=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
    const range=document.createRange();
    for(let i=0;i<512;i++){
      const node=nodes.nextNode();
      if(!node)return 'blank';
      if(node instanceof Element&&/^(?:svg|img|canvas|video|object|iframe|button|input|textarea|select|audio)$/.test(node.localName)
          &&visible(node)&&node.getBoundingClientRect().width>0)return '';
      if(node instanceof Text&&node.parentElement&&/\S/.test(node.data.slice(0,2048))){
        range.selectNodeContents(node);
        if(range.getClientRects().length&&visible(node.parentElement))return '';
      }
    }
    return '';
  }
  let previous='',since=0;
  const timeout=setTimeout(()=>controller.abort(),lifetime+5000);
  return function read(stop:boolean){
    if(stop){controller.abort();clearTimeout(timeout);return {stopped:true}}
    if(controller.signal.aborted)return {expired:true};
    if(!trigger){
      const observed=symptom(),now=performance.now();
      if(previous!==observed){previous=observed;since=now}
      else if(observed&&now-since>=800)trigger={kind:observed,at:Date.now(),stack:[]};
    }
    return {started,steps,trigger};
  };
}
const watch={install};
export = watch;
