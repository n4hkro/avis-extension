(()=>{"use strict";
  const KEY="__AVIS_TASKTYPE_BADGES_V1__";
  if(window[KEY]){window[KEY].scan();return;}
  const STYLE_ID="avis-tasktype-badge-style";
  const BADGE_CLASS="avis-tasktype-badge";
  let queued=false;
  let observer=null;

  function reactKeys(element){
    const found=[];
    for(const key of Object.keys(element||{})){
      if(key.startsWith("__reactProps$")){
        const props=element[key];
        if(typeof props?.["data-row-key"]==="string")found.push(props["data-row-key"]);
        if(typeof props?.rowKey==="string")found.push(props.rowKey);
        if(typeof props?.recordKey==="string")found.push(props.recordKey);
      }else if(key.startsWith("__reactFiber$")){
        let fiber=element[key];
        for(let depth=0;fiber&&depth<6;depth++,fiber=fiber.return){
          const props=fiber.memoizedProps||fiber.pendingProps;
          if(!props)continue;
          for(const name of ["data-row-key","rowKey","recordKey"])
            if(typeof props[name]==="string")found.push(props[name]);
        }
      }
    }
    return [...new Set(found)];
  }

  function extractKey(element){
    let current=element;
    for(let depth=0;current&&depth<5;depth++,current=current.parentElement){
      const direct=current.getAttribute?.("data-row-key");
      if(typeof direct==="string"&&direct.split("#").length>=4)return direct;
      for(const candidate of reactKeys(current))
        if(candidate.split("#").length>=4)return candidate;
    }
    return null;
  }

  function rowHost(element){
    const row=element.closest?.("tr,[role='row']")||
      element.closest?.("[data-row-key]")||element;
    if(row.matches?.("tr")){
      return [...row.children].find(child=>child.tagName==="TD")||row;
    }
    if(row.matches?.("[role='row']")){
      return [...row.children].find(child=>child.getAttribute("role")==="gridcell")||row;
    }
    return row;
  }

  function ensureStyle(){
    if(document.getElementById(STYLE_ID))return;
    const style=document.createElement("style");
    style.id=STYLE_ID;
    style.textContent="."+BADGE_CLASS+"{display:inline-block!important;margin:0 7px 0 0!important;padding:0!important;border:0!important;background:transparent!important;color:#168247!important;font:600 9px/1.2 Arial,sans-serif!important;letter-spacing:.18px!important;text-transform:lowercase!important;white-space:nowrap!important;vertical-align:middle!important;pointer-events:none!important;}";
    (document.head||document.documentElement).appendChild(style);
  }

  function decorate(element,key){
    const taskType=key.split("#")[0];
    if(!/^[A-Za-z][A-Za-z0-9_-]*$/.test(taskType))return;
    const host=rowHost(element);
    if(!host)return;
    let badge=[...host.children].find(child=>child.classList?.contains(BADGE_CLASS));
    if(!badge){
      badge=document.createElement("span");
      badge.className=BADGE_CLASS;
      badge.setAttribute("aria-hidden","true");
      badge.setAttribute("data-avis-tasktype-badge","true");
      host.insertBefore(badge,host.firstChild);
    }
    const value=taskType.toLowerCase();
    if(badge.textContent!==value)badge.textContent=value;
    badge.dataset.tasktype=taskType;
  }

  function scan(){
    ensureStyle();
    const selector="[data-row-key],tr,[role='row'],[data-testid^='row-']";
    const elements=[...document.querySelectorAll(selector)];
    for(const element of elements){
      const key=extractKey(element);
      if(key)decorate(element,key);
    }
  }

  function scheduleScan(){
    if(queued)return;
    queued=true;
    requestAnimationFrame(()=>{queued=false;scan();});
  }

  function start(){
    if(!document.documentElement)return;
    scan();
    observer=new MutationObserver(scheduleScan);
    observer.observe(document.documentElement,{
      childList:true,subtree:true,attributes:true,attributeFilter:["data-row-key"]
    });
  }

  const api={scan,disconnect(){observer?.disconnect();observer=null;}};
  Object.defineProperty(window,KEY,{value:api,configurable:false});
  if(document.readyState==="loading")
    document.addEventListener("DOMContentLoaded",start,{once:true});
  else start();
})();