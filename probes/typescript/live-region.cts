// Serialized for the selected main world. This samples one result, never form values.
function region(scope:string, limit:number) {
  let list:NodeListOf<Element>;
  try {list=document.querySelectorAll(scope)}
  catch {return 'selector'}
  if(list.length!==1)return list.length?'ambiguous':'missing';
  const element=list[0];
  if(!(element instanceof HTMLElement))return 'unsupported';
  const active=document.activeElement;
  const fields='input,textarea,select,[contenteditable]:not([contenteditable="false"])';
  if(element.closest(fields)||element.querySelector(fields))return 'editable';
  const style=getComputedStyle(element);
  if(!element.getClientRects().length || style.visibility!=='visible' || style.display==='none')return 'hidden';
  const value=element.innerText;
  if(typeof value!=='string')return 'unavailable';
  // Count UTF-16 units. Never leave a dangling high surrogate in a prefix.
  const end=limit<value.length && /[\uD800-\uDBFF]/.test(value[limit-1]) ? limit-1 : limit;
  return {text:value.slice(0,end),truncated:value.length>limit,
    focused:active===element,focusWithin:element.contains(active),width:innerWidth,height:innerHeight};
}
export = region;
