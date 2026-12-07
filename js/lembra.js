/* Ao atualizar a página (F5), volta para a mesma posição de rolagem: a da janela e a das áreas com rolagem própria. */
(function(){
  const KK=()=>"lembra:"+location.pathname+location.search+location.hash,K=KK();
  const caminho=el=>{if(el.id)return"#"+el.id;const p=[];while(el&&el!==document.body&&p.length<8){let s=el.tagName.toLowerCase();if(el.id){p.unshift("#"+el.id);break}const par=el.parentElement;if(par){const i=[...par.children].indexOf(el)+1;s+=":nth-child("+i+")"}p.unshift(s);el=par}return p.join(">")};
  const salvar=()=>{try{const L=[];document.querySelectorAll("body *").forEach(e=>{if((e.scrollTop>4&&e.scrollHeight>e.clientHeight+4)||(e.scrollLeft>4&&e.scrollWidth>e.clientWidth+4))L.push([caminho(e),e.scrollTop,e.scrollLeft])});sessionStorage.setItem(KK(),JSON.stringify({y:window.scrollY,L:L.slice(0,25),t:Date.now()}))}catch(e){}};
  addEventListener("pagehide",salvar);addEventListener("beforeunload",salvar);
  let st=null;try{st=JSON.parse(sessionStorage.getItem(K)||"null")}catch(e){}
  if(!st||Date.now()-st.t>30*60*1000)return;
  try{history.scrollRestoration="manual"}catch(e){}
  const ini=Date.now(),feito=new Set();let mexeu=false;
  ["wheel","touchstart","keydown","mousedown"].forEach(ev=>addEventListener(ev,()=>{mexeu=true},{once:true,passive:true,capture:true}));
  const tenta=()=>{if(mexeu)return;
    if(st.y&&Math.abs(window.scrollY-st.y)>4&&document.documentElement.scrollHeight>=st.y+innerHeight*0.5)window.scrollTo(0,st.y);
    (st.L||[]).forEach(([c,y,x])=>{if(feito.has(c))return;try{const e=document.querySelector(c);if(!e)return;if(y&&e.scrollHeight>=y+e.clientHeight*0.5)e.scrollTop=y;if(x&&e.scrollWidth>=x+e.clientWidth*0.5)e.scrollLeft=x;if(Math.abs(e.scrollTop-(y||0))<5&&Math.abs(e.scrollLeft-(x||0))<5)feito.add(c)}catch(_){}});
    if(Date.now()-ini<6000)setTimeout(tenta,250)};
  if(document.readyState==="loading")addEventListener("DOMContentLoaded",()=>setTimeout(tenta,200));else setTimeout(tenta,200);
})();
