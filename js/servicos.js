// Módulo Serviços (orçamentos, comercial, agenda, OS em campo). Dados: tabelas srv_* (ver sql/servicos.sql).
(function(){
"use strict";
const PDFA=window.ON_SRV_PDF;
/* ───────── util ───────── */
const $=(s,r=document)=>r.querySelector(s);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const brl=v=>(+v||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const curto=v=>v>=1e6?(v/1e6).toFixed(1).replace(".",",")+" mi":v>=1e3?(v/1e3).toFixed(v<1e4?1:0).replace(".",",")+" mil":String(Math.round(v));
const pad=n=>String(n).padStart(2,"0");
const iso=d=>d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());
const dt=s=>{const[y,m,d]=s.slice(0,10).split("-").map(Number);return new Date(y,m-1,d)};
const add=(s,n)=>{const d=dt(s);d.setDate(d.getDate()+n);return iso(d)};
const HOJE=iso(new Date()), MES=HOJE.slice(0,7);
const fdata=s=>s?dt(s).toLocaleDateString("pt-BR"):"—";
const MN=["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const fmes=m=>MN[+m.slice(5,7)-1]+"/"+m.slice(2,4);
const mesAdd=(m,n)=>{const d=new Date(+m.slice(0,4),+m.slice(5,7)-1+n,1);return d.getFullYear()+"-"+pad(d.getMonth()+1)};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=(a,f)=>a.reduce((t,x)=>t+(+f(x)||0),0);
const clone=o=>JSON.parse(JSON.stringify(o));
function toast(t){const e=$("#toast");e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,3200)}

const UN={servicos:["Serviço","var(--ele)"],solar:["Instalação solar","var(--sol)"]};
const ST={rascunho:["Rascunho",""],aprovacao:["Aguardando aprovação","warn"],aprovado:["Aprovado",""],execucao:["Em execução","warn"],concluido:["Concluído","ok"],recusado:["Recusado","bad"]};
const ETAPAS=[["contato","Aguardando contato"],["agendar","Contato feito"],["agendado","Agendado"],["execucao","Em execução"],["concluido","Concluído"]];
const FUNIL=[["novo","Novo contato"],["visita","Visita técnica"],["orcando","Orçando"],["negociacao","Negociação"],["ganho","Ganho"],["perdido","Perdido"]];
const CHECK={solar:["APR e EPIs conferidos","Estrutura e fixação revisadas","Conectores MC4 e cabos CC","Proteções CA (disjuntor e DPS)","Inversor ligado e monitoramento online"],servicos:["APR e EPIs conferidos","Escopo confirmado com o cliente","Circuito testado e conexões reapertadas","Teste de funcionamento","Local limpo"]};

/* ───────── armazenamento: tudo grava primeiro no aparelho; a fila envia quando há sinal ───────── */
const sb=window.DB&&window.DB.sb;
const COLS=["cli","orc","lead","preco","eq","cfg"];
const SAVED=Object.fromEntries(COLS.map(c=>[c,{}]));
let OUT={}, FOTOCACHE={}, enviando=false, carregando=false;
let EU={id:"",nome:"",papel:""}, PERFIS=[], ACESSOS={}, BASE=[];
const IDB={db:null,
 abrir(nome){return new Promise(ok=>{try{const r=indexedDB.open(nome,1);r.onupgradeneeded=()=>{r.result.createObjectStore("kv");r.result.createObjectStore("out")};r.onsuccess=()=>{this.db=r.result;ok()};r.onerror=()=>ok();setTimeout(ok,3000)}catch(e){ok()}})},
 op(st,modo,fn){return new Promise((ok,no)=>{if(!this.db)return no(new Error("sem armazenamento"));const t=this.db.transaction(st,modo),r=fn(t.objectStore(st));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})},
 put(st,k,v){return this.op(st,"readwrite",s=>s.put(v,k)).catch(()=>toast("Não consegui guardar no aparelho: não feche a página antes de enviar."))},
 del(st,k){return this.op(st,"readwrite",s=>s.delete(k)).catch(()=>{})},
 all(st){return this.op(st,"readonly",s=>s.getAll()).catch(()=>[])},
 get(st,k){return this.op(st,"readonly",s=>s.get(k)).catch(()=>undefined)}
};
const cfg=id=>SAVED.cfg[id]||{id};
const papelDe=p=>p.papel==="admin"?"adm":p.papel==="executor"?ACESSOS[p.id]||"":"";
function all(c){
 if(c==="pes")return PERFIS.filter(papelDe).map(p=>({id:p.id,nome:p.nome||p.email,papel:papelDe(p)})).sort((a,b)=>a.nome.localeCompare(b.nome,"pt"));
 const r=Object.values(SAVED[c]).filter(x=>!x._del);
 if(c==="preco")r.sort((a,b)=>(a.ord??1e9)-(b.ord??1e9)||String(a.id).localeCompare(String(b.id)));
 return c==="orc"||c==="lead"?r.map(x=>UN[x.un]?x:{...x,un:"servicos"}):r;
}
const get=(c,id)=>all(c).find(x=>x.id===id);
let tCache;
function guardaCache(){clearTimeout(tCache);tCache=setTimeout(()=>IDB.put("kv","saved",SAVED),150)}
const pick=(o,ks)=>Object.fromEntries(ks.map(k=>[k,o[k]]));
const comPendente=(base,e)=>e.campos&&base?{...base,...pick(e.data,e.campos)}:e.data;
function enfileira(e){
 e.k=e.col+"/"+e.id;e.ts=Date.now()+Math.random();
 const a=OUT[e.k];if(a&&e.op==="set"&&a.op==="set")e.campos=a.campos&&e.campos?[...new Set([...a.campos,...e.campos])]:null;
 OUT[e.k]=e;const p=IDB.put("out",e.k,e);estado();p.then(enviar);
}
/* só os campos que mudaram são enviados, para não apagar o que outra pessoa editou */
function save(c,o){
 const noForm=D&&D.obj===o, ref=(noForm&&D.base)||get(c,o.id);
 const novo=clone(o), atual=get(c,o.id);
 const campos=atual&&ref?Object.keys(novo).filter(k=>JSON.stringify(novo[k])!==JSON.stringify(ref[k])):null;
 if(noForm)D.base=clone(o);
 if(campos&&!campos.length&&SAVED[c][o.id])return;
 const final=campos?{...atual,...pick(novo,campos)}:novo;
 SAVED[c][o.id]=final;guardaCache();
 enfileira({col:c,id:o.id,op:"set",data:final,campos});
}
const remove=(c,id)=>save(c,{id,_del:true});

/* fotos e anexos: o arquivo vai para o armazenamento privado; a linha guarda a descrição */
const blobDeDataURL=u=>{const i=u.indexOf(","),tipo=u.slice(5,u.indexOf(";")),b=atob(u.slice(i+1)),a=new Uint8Array(b.length);for(let n=0;n<b.length;n++)a[n]=b.charCodeAt(n);return new Blob([a],{type:tipo})};
const dataURLDeBlob=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
async function fotos(os){
 let base=FOTOCACHE[os]||await IDB.get("kv","foto:"+os)||[];
 if(online()){try{
  const r=await comPrazo(sb.from("srv_fotos").select("id,meta,caminho").eq("os",os),8000);if(r.error)throw r.error;
  const ja=new Map(base.map(f=>[f.id,f]));
  const novas=await Promise.all(r.data.map(async l=>{
   if(ja.has(l.id))return ja.get(l.id);
   const d=await comPrazo(sb.storage.from("servicos").download(l.caminho),30000);if(d.error)return null;
   return{...l.meta,id:l.id,caminho:l.caminho,data:await dataURLDeBlob(d.data)};
  }));
  base=novas.filter(Boolean);FOTOCACHE[os]=base;IDB.put("kv","foto:"+os,base);
 }catch(e){}}
 const m=new Map(base.map(f=>[f.id,f]));
 for(const e of Object.values(OUT))if(e.col==="foto"&&e.data.os===os){if(e.op==="del")m.delete(e.id);else m.set(e.id,e.data)}
 return [...m.values()].sort((a,b)=>a.ts.localeCompare(b.ts));
}
function saveFoto(f){enfileira({col:"foto",id:f.id,op:"set",data:f})}
function delFoto(f){
 FOTOCACHE[f.os]=(FOTOCACHE[f.os]||[]).filter(x=>x.id!==f.id);IDB.put("kv","foto:"+f.os,FOTOCACHE[f.os]);
 enfileira({col:"foto",id:f.id,op:"del",data:{os:f.os,caminho:f.caminho}});
}

const online=()=>!!sb&&navigator.onLine!==false;
const comPrazo=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no({message:"sem resposta"}),ms))]);
const ok=r=>{if(r.error)throw Object.assign(r.error,{status:r.status});return r};
/* recusa de verdade (regra do banco) é diferente de falta de sinal */
const recusado=e=>{const c=String(e&&(e.code||e.statusCode||"")),s=+(e&&e.status)||+(e&&e.statusCode)||0;return /^(42501|P0001|23\d{3}|22\d{3})$/.test(c)||[400,403,413].includes(s)};
async function envia(e){
 if(e.col==="foto"){
  const caminho=e.data.caminho||`${e.data.os}/${e.id}`;
  if(e.op==="del"){
   ok(await comPrazo(sb.from("srv_fotos").delete().eq("id",e.id),15000));
   await comPrazo(sb.storage.from("servicos").remove([caminho]),15000);
   return;
  }
  const{data,caminho:_,id,...meta}=e.data,blob=blobDeDataURL(data);
  const u=await comPrazo(sb.storage.from("servicos").upload(caminho,blob,{contentType:blob.type||"application/octet-stream",upsert:true}),120000);if(u.error)throw u.error;
  ok(await comPrazo(sb.from("srv_fotos").upsert({id:e.id,os:e.data.os,meta,caminho}),15000));
  const l=(FOTOCACHE[e.data.os]||await IDB.get("kv","foto:"+e.data.os)||[]).filter(x=>x.id!==e.id);l.push({...e.data,caminho});FOTOCACHE[e.data.os]=l;IDB.put("kv","foto:"+e.data.os,l);
  return;
 }
 const r=ok(await comPrazo(sb.from("srv_docs").select("data").eq("col",e.col).eq("id",e.id).maybeSingle(),15000));
 if(r.data){
  const data=e.campos?comPendente(r.data.data,e):e.data;
  const u=ok(await comPrazo(sb.from("srv_docs").update({data}).eq("col",e.col).eq("id",e.id).select("data"),15000));
  if(!u.data.length)throw{code:"42501"};
  if(!OUT[e.k]||OUT[e.k].ts===e.ts)SAVED[e.col][e.id]=u.data[0].data;
 }else{
  const u=ok(await comPrazo(sb.from("srv_docs").insert({col:e.col,id:e.id,data:e.data}).select("data"),15000));
  if(u.data[0]&&(!OUT[e.k]||OUT[e.k].ts===e.ts))SAVED[e.col][e.id]=u.data[0].data;
 }
 guardaCache();
}
async function enviar(){
 if(enviando||!online()||!EU.papel)return estado();
 enviando=true;S.falha=false;estado();
 try{
  for(const e of Object.values(OUT).filter(e=>!e.erro).sort((a,b)=>a.ts-b.ts)){
   if(!online())break;
   try{
    await envia(e);
    if(OUT[e.k]&&OUT[e.k].ts===e.ts){delete OUT[e.k];await IDB.del("out",e.k)}
   }catch(err){
    if(recusado(err)){e.erro="recusado: sem permissão ou arquivo grande demais";IDB.put("out",e.k,e)}
    else{S.falha=true;break}
   }
  }
 }finally{enviando=false;estado();if(rota()==="fila")soft()}
 if(!S.falha&&online()&&Object.values(OUT).some(e=>!e.erro))enviar();
}
function estado(){
 const n=Object.keys(OUT).length,el=$("#sync"),erros=Object.values(OUT).filter(e=>e.erro).length;
 const sem=navigator.onLine===false||S.falha;
 el.textContent=sem?`⚠ sem sinal · ${n} na fila`:erros?`⚠ ${erros} não enviado(s)`:n?`↑ enviando ${n}…`:"● tudo enviado";
 el.style.color=sem||erros?"var(--warn)":"";
 const b=$('#nav a[href="#fila"] em');if(b){b.textContent=n;b.hidden=!n}
}

/* ───────── leitura do servidor ───────── */
async function tudo(consulta){
 const r=[];for(let de=0;;de+=1000){const x=ok(await comPrazo(consulta().range(de,de+999),20000));r.push(...x.data);if(x.data.length<1000)return r}
}
async function carregar(){
 if(carregando||!online())return;carregando=true;
 try{
  const[docs,perfis,acessos]=await Promise.all([
   tudo(()=>sb.from("srv_docs").select("col,id,data").order("col").order("id")),
   tudo(()=>sb.from("perfis").select("id,nome,email,papel").order("id")),
   tudo(()=>sb.from("srv_acesso").select("user_id,papel").order("user_id"))]);
  const n=Object.fromEntries(COLS.map(c=>[c,{}]));
  docs.forEach(d=>n[d.col]&&(n[d.col][d.id]={...d.data,id:d.id}));
  for(const e of Object.values(OUT).sort((a,b)=>a.ts-b.ts))if(n[e.col])n[e.col][e.id]=comPendente(n[e.col][e.id],e);
  COLS.forEach(c=>SAVED[c]=n[c]);guardaCache();
  PERFIS=perfis;ACESSOS=Object.fromEntries(acessos.map(a=>[a.user_id,a.papel]));
  const eu=PERFIS.find(p=>p.id===EU.id);
  EU={id:EU.id,nome:eu?eu.nome||eu.email:EU.nome,papel:eu?papelDe(eu):""};
  IDB.put("kv","pessoas",{PERFIS,ACESSOS,EU});
  S.falha=false;S.pronto=true;soft();
  carregaBase();
 }catch(e){S.falha=true;S.pronto=true;soft()}
 finally{carregando=false;estado()}
}
/* clientes que já existem em Negócios (cada um vê os negócios que já pode ver) */
async function carregaBase(){
 try{
  const l=await tudo(()=>sb.from("negocios").select("id,cliente,fone,cidade,lat,lng,tipo").order("id"));
  const m=new Map();
  for(const x of l){const nome=String(x.cliente||"").trim();if(!nome)continue;const k=semAc(nome),a=m.get(k)||{id:"neg:"+x.id,nome,tel:"",cidade:"",lat:null,lng:null};a.tel=a.tel||x.fone||"";a.cidade=a.cidade||x.cidade||"";if(a.lat==null&&x.lat!=null){a.lat=x.lat;a.lng=x.lng}m.set(k,a)}
  BASE=[...m.values()];IDB.put("kv","base",BASE);
 }catch(e){}
}
async function boot(){
 let sessao=null;try{sessao=sb?await comPrazo(window.DB.sessao(),6000):null}catch(e){}
 let uidAtual=sessao&&sessao.user.id;
 if(!uidAtual){
  const ultimo=localStorage.getItem("on.srv.uid");
  if(navigator.onLine!==false||!ultimo){location.href="index.html?volta="+encodeURIComponent(location.pathname+location.hash);return}
  uidAtual=ultimo;   // sem sinal e login vencido: abre com o que está no aparelho
 }
 try{localStorage.setItem("on.srv.uid",uidAtual)}catch(e){}
 EU.id=uidAtual;
 await IDB.abrir("onsrv-"+uidAtual);
 const p=await IDB.get("kv","pessoas");if(p){PERFIS=p.PERFIS;ACESSOS=p.ACESSOS;EU=p.EU}
 const c=await IDB.get("kv","saved");if(c)COLS.forEach(k=>Object.assign(SAVED[k],c[k]||{}));
 BASE=await IDB.get("kv","base")||[];
 for(const e of (await IDB.all("out")).sort((a,b)=>a.ts-b.ts)){OUT[e.k]=e;if(e.col!=="foto")SAVED[e.col][e.id]=comPendente(SAVED[e.col][e.id],e)}
 navigator.storage?.persist?.().catch(()=>{});
 if(p){S.pronto=true;render()}   // abre na hora com o que está no aparelho
 else if(!online()){S.pronto=true;S.falha=true;render()}
 await carregar();
 enviar();
 if(sb){let t;sb.channel("srv").on("postgres_changes",{event:"*",schema:"public",table:"srv_docs"},()=>{clearTimeout(t);t=setTimeout(carregar,700)}).subscribe()}
}
addEventListener("online",()=>{S.falha=false;enviar();carregar()});
addEventListener("offline",()=>estado());
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&EU.id){enviar();carregar()}});
setInterval(()=>{if(Object.keys(OUT).length){S.falha=false;enviar()}else if(S.falha&&EU.id)carregar()},20000);

/* ───────── regras ───────── */
const total=o=>Math.max(0,sum([...o.itens,...(o.matExec||[])],i=>i.q*i.p)-(+o.desc||0));
const cli=id=>get("cli",id)||{nome:"(cliente removido)",cidade:"",tel:""};
const pessoa=id=>{const p=PERFIS.find(x=>x.id===id);return p?p.nome||p.email:"—"};
const equipe=id=>(get("eq",id)||{}).nome||"Sem equipe";
const horas=o=>sum(o.sessoes||[],s=>s.fim?(new Date(s.fim)-new Date(s.ini))/36e5:0);
const aberta=o=>(o.sessoes||[]).find(s=>!s.fim);
const ativo=o=>["aprovado","execucao","concluido"].includes(o.status);
const diasDe=o=>{const r=[];let d=o.data;if(!d)return r;for(let i=0;r.length<(o.dias||1)&&i<90;i++,d=add(d,1))if(dt(d).getDay()!==0)r.push(d);return r};
const atrasada=o=>o.data&&o.status!=="concluido"&&ativo(o)&&diasDe(o).at(-1)<HOJE;

/* ───────── estado e navegação ───────── */
const S={semSinal:false,falha:false,pronto:false,un:"",mes:MES,busca:"",st:"",agenda:"semana",ref:HOJE,precoCat:"serv",ano:new Date().getFullYear()+(new Date().getMonth()>8?1:0),mapaTipo:"",mapaEq:"",mapaPer:"mes",mapaOff:{},cfgTab:"precos",buscaPreco:"",arma:""};
const eu=()=>EU;
const adm=()=>EU.papel==="adm";
const fUn=a=>S.un?a.filter(x=>x.un===S.un):a;
const orcs=()=>fUn(all("orc"));
const TELAS=[["painel","▦","Painel","adm"],["comercial","↗","Comercial","adm vendedor"],["orcamentos","▤","Orçamentos","adm vendedor"],["agenda","▥","Agenda","adm vendedor executor"],["execucao","⛑","Execução","adm executor"],["clientes","☺","Clientes","adm vendedor"],["mapa","◎","Mapa","adm vendedor executor"],["producao","▮","Produção","adm"],["fila","⇅","Fila","adm vendedor executor"],["config","⚙","Configurações","adm"]];
const permitidas=()=>!EU.papel?[]:TELAS.filter(t=>adm()||t[0]==="fila"||(t[0]!=="config"&&acessoDe(eu().papel).telas.includes(t[0])));
function rota(){let h=location.hash.slice(1);if(h==="precos"||h==="equipe"){S.cfgTab=h;h="config"}const p=permitidas();return p.some(t=>t[0]===h)?h:eu().papel==="executor"&&p.some(t=>t[0]==="execucao")?"execucao":p[0]?p[0][0]:""}
const tagUn=u=>`<span class="tag"><i class="dot" style="--c:${UN[u][1]}"></i>${UN[u][0]}</span>`;
const tagSt=s=>`<span class="tag ${ST[s][1]}">${ST[s][0]}</span>`;
const kpi=(t,v,s)=>`<div class="box kpi"><span>${t}</span><b>${v}</b><small class="mu">${s||""}</small></div>`;
const selMes=()=>`<select data-f="mes" aria-label="Mês">${Array.from({length:14},(_,i)=>mesAdd(MES,1-i)).map(m=>`<option value="${m}" ${m===S.mes?"selected":""}>${fmes(m)}</option>`).join("")}</select>`;
const opts=(a,v)=>a.map(([k,n])=>`<option value="${esc(k)}" ${k===v?"selected":""}>${esc(n)}</option>`).join("");

function render(){
 if(!S.pronto){$("#main").innerHTML='<p class="mu">Carregando…</p>';return}
 $("#quem").textContent=EU.papel?`${EU.nome} · ${EU.papel==="adm"?"ADM":EU.papel}`:EU.nome;
 const r=rota(), ap=all("orc").filter(o=>o.status==="aprovacao").length;
 if(!r){$("#nav").innerHTML="";$("#main").innerHTML=`<div class="box"><h1>Serviços</h1><p>${S.falha?"Sem sinal e ainda não há dados guardados neste aparelho. Abra uma vez com internet.":"Seu usuário ainda não tem acesso a este módulo. Peça ao administrador: Serviços → Configurações → Equipe."}</p></div>`;estado();return}
 $("#nav").innerHTML=permitidas().map(([k,i,n])=>`<a href="#${k}" class="${k===r?"on":""}"><span aria-hidden="true">${i}</span>${k==="execucao"&&eu().papel==="executor"?"Meu dia":n}${k==="orcamentos"&&ap&&adm()?`<em>${ap}</em>`:""}${k==="fila"?"<em hidden></em>":""}</a>`).join("");
 if(MAPA){MAPA.remove();MAPA=null}
 $("#main").innerHTML=VIEW[r]();
 if(r==="mapa")desenhaMapa();
 estado();
}
/* atualização vinda de outro aparelho: não atropela quem está digitando */
function soft(){const a=document.activeElement;if(a&&$("#main").contains(a)&&/INPUT|TEXTAREA|SELECT/.test(a.tagName))return;render()}

/* ───────── telas ───────── */
const VIEW={};
const CELULAR=matchMedia("(max-width:700px)");
CELULAR.addEventListener("change",()=>soft());
function barras(meses,lista){
 const W=CELULAR.matches?360:720,H=220,L=46,B=24,T=18,bw=(W-L)/meses.length;
 const us=S.un?[S.un]:Object.keys(UN);
 const val=(m,u)=>sum(lista.filter(o=>o.un===u&&o.concluidoEm.slice(0,7)===m),total);
 const mx=(Math.max(0,...meses.map(m=>sum(us,u=>val(m,u))))||1000)*1.12, y=v=>(H-B-T)*v/mx;
 let g=[0,.5,1].map(f=>`<line x1="${L}" x2="${W}" y1="${H-B-y(mx*f)}" y2="${H-B-y(mx*f)}" stroke="var(--line)"/><text x="${L-6}" y="${H-B-y(mx*f)+4}" text-anchor="end">${curto(mx*f)}</text>`).join("");
 meses.forEach((m,i)=>{let base=H-B;const x=L+i*bw+bw*.2,w=bw*.6,seg=us.map(u=>[u,val(m,u)]).filter(s=>s[1]>0),tt=sum(seg,s=>s[1]);
  seg.forEach(([u,v],j)=>{const h=Math.max(1,y(v)),top=base-h,rr=j===seg.length-1?Math.min(4,h):0;
   g+=`<path d="M${x} ${base}V${top+rr}q0 ${-rr} ${rr} ${-rr}H${x+w-rr}q${rr} 0 ${rr} ${rr}V${base}Z" fill="${UN[u][1]}"/>`;if(j)g+=`<rect x="${x}" y="${base-1}" width="${w}" height="2" fill="var(--panel)"/>`;base=top});
  g+=`<text x="${x+w/2}" y="${H-7}" text-anchor="middle">${MN[+m.slice(5)-1]}</text>`+(i===meses.length-1&&tt?`<text x="${x+w/2}" y="${base-5}" text-anchor="middle" style="fill:var(--ink)">${curto(tt)}</text>`:"")+
   `<rect x="${L+i*bw}" y="0" width="${bw}" height="${H}" fill="transparent" data-tip="${esc(fmes(m)+"\n"+us.map(u=>UN[u][0]+": "+brl(val(m,u))).join("\n")+(us.length>1?"\nTotal: "+brl(tt):""))}"/>`});
 return `<div class="legend">${us.map(u=>`<span><i class="dot" style="--c:${UN[u][1]}"></i>${UN[u][0]}</span>`).join("")}</div><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Valor executado por mês">${g}</svg>
 <details><summary class="mu">Ver como tabela</summary><div class="scroll"><table><tr><th>Mês</th>${us.map(u=>`<th class="n">${UN[u][0]}</th>`).join("")}</tr>${meses.map(m=>`<tr><td>${fmes(m)}</td>${us.map(u=>`<td class="n">${brl(val(m,u))}</td>`).join("")}</tr>`).join("")}</table></div></details>`;
}
const metaDe=(m,u)=>((cfg("metas").metas||{})[m.slice(0,4)]?.[u]||[])[+m.slice(5)-1]||0;
const linhaOrc=(o,extra="")=>`<tr data-a="orc" data-id="${esc(o.id)}"><td><span class="mono">${esc(o.num)}</span><br><b>${esc(cli(o.cli).nome)}</b></td><td>${tagUn(o.un)}</td><td class="n">${brl(total(o))}</td>${extra}</tr>`;

VIEW.painel=()=>{
 const O=orcs(), m=S.mes;
 const vend=O.filter(o=>!o.negocio&&ativo(o)&&o.aprovadoEm.slice(0,7)===m), exe=O.filter(o=>o.status==="concluido"&&o.concluidoEm.slice(0,7)===m);
 const rec=O.filter(o=>o.pagoEm.slice(0,7)===m), arec=O.filter(o=>o.status==="concluido"&&!o.pagoEm), cart=O.filter(o=>["aprovado","execucao"].includes(o.status));
 const apr=O.filter(o=>o.status==="aprovacao"), atr=O.filter(atrasada);
 return `<div class="head"><h1>Painel executivo</h1><span class="sp"></span>${selMes()}</div>
 <div class="kpis">${kpi("Vendido no mês",brl(sum(vend,total)),vend.length+" aprovados")}${kpi("Executado no mês",brl(sum(exe,total)),exe.length+" OS concluídas · "+sum(exe,horas).toFixed(0)+" h em campo")}${kpi("Recebido no mês",brl(sum(rec,total)),rec.length+" pagamentos")}${kpi("A receber",brl(sum(arec,total)),arec.length+" concluídos sem pagamento")}${kpi("Carteira a executar",brl(sum(cart,total)),cart.length+" serviços")}</div>
 <div class="two"><section class="box"><h2>Valor executado por mês</h2>${barras(Array.from({length:12},(_,i)=>mesAdd(m,i-11)),O)}</section>
 <section class="box"><h2>Meta de Serviços · ${fmes(m)}</h2><div class="kpi" style="margin-bottom:12px"><b>${brl(sum(vend,total))}</b><small class="mu">de ${brl(sum(Object.keys(UN),u=>metaDe(m,u)))} no mês</small></div>${(S.un?[S.un]:Object.keys(UN)).map(u=>{const r=sum(vend.filter(o=>o.un===u),total),g=metaDe(m,u),p=g?Math.round(r/g*100):0;return `<div style="margin-bottom:12px"><div class="row" style="justify-content:space-between">${tagUn(u)}<span>${brl(r)} <span class="mu">de ${brl(g)} · ${p}%</span></span></div><div class="meter" style="--c:${UN[u][1]};margin-top:5px"><i style="width:${Math.min(100,p)}%"></i></div></div>`}).join("")}<a class="btn s" href="#comercial">Editar metas</a></section></div>
 <div class="two"><section class="box"><h2>Aguardando sua aprovação (${apr.length})</h2><div class="scroll"><table>${apr.map(o=>linhaOrc(o,pode("aprovar")?`<td class="n"><button class="btn s g" data-a="aprovar" data-id="${esc(o.id)}">Aprovar</button></td>`:"")).join("")||'<tr><td class="mu">Nada pendente.</td></tr>'}</table></div></section>
 <section class="box"><h2>OS atrasadas (${atr.length})</h2><div class="scroll"><table>${atr.map(o=>linhaOrc(o,`<td class="n"><span class="tag bad">${fdata(o.data)}</span></td>`)).join("")||'<tr><td class="mu">Tudo em dia.</td></tr>'}</table></div></section></div>`;
};

VIEW.comercial=()=>{
 const L=fUn(all("lead")), O=orcs().filter(o=>!o.negocio), m=S.mes;
 const abertos=L.filter(l=>!["ganho","perdido"].includes(l.etapa));
 const decid=O.filter(o=>ativo(o)||o.status==="recusado"), conv=decid.length?decid.filter(ativo).length/decid.length:0;
 const vend=O.filter(o=>ativo(o)), ticket=vend.length?sum(vend,total)/vend.length:0;
 const rank=all("pes").map(p=>{const g=O.filter(o=>o.vendedor===p.id&&o.criado.slice(0,7)===m),a=g.filter(ativo);return{p,g:g.length,a:a.length,v:sum(a,total)}}).filter(x=>x.g).sort((a,b)=>b.v-a.v);
 const base=all("cli").filter(c=>c.kwp>0&&c.instalado&&c.instalado<add(HOJE,-180)&&!all("orc").some(o=>o.cli===c.id&&o.criado>add(HOJE,-180))&&!all("lead").some(l=>l.cli===c.id&&!["ganho","perdido"].includes(l.etapa)));
 const a=String(S.ano), M=(cfg("metas").metas||{})[a]||{}, anoSrv=sum(M.servicos||[],x=>x);
 const tk=(()=>{const s=all("orc").filter(o=>o.un==="servicos"&&ativo(o));return s.length?sum(s,total)/s.length:0})();
 const porMes=tk?anoSrv/12/tk:0;
 return `<div class="head"><h1>Comercial</h1><span class="sp"></span>${selMes()}<button class="btn p" data-a="lead">+ Oportunidade</button></div>
 <div class="kpis">${kpi("Funil em aberto",brl(sum(abertos,l=>l.valor)),abertos.length+" oportunidades")}${kpi("Conversão",Math.round(conv*100)+"%","orçamentos aprovados ÷ decididos")}${kpi("Ticket médio",brl(ticket),"serviços vendidos")}${kpi("Retornos vencidos",abertos.filter(l=>l.prox&&l.prox<HOJE).length,"contatos para fazer")}</div>
 <div class="kan">${FUNIL.map(([k,n])=>{const c=L.filter(l=>l.etapa===k);return `<div class="col" data-drop="lead" data-v="${k}"><header><span>${n}</span><span class="mu">${c.length} · ${curto(sum(c,l=>l.valor))}</span></header>${c.map(l=>`<div class="card" draggable="true" data-drag="${esc(l.id)}" data-a="lead" data-id="${esc(l.id)}" style="--c:${UN[l.un][1]}" tabindex="0"><b>${esc(cli(l.cli).nome)}</b><span>${brl(l.valor)} · ${UN[l.un][0]}</span><small class="${l.prox<HOJE&&!["ganho","perdido"].includes(k)?"tag bad":"mu"}">retorno ${fdata(l.prox)}</small></div>`).join("")}</div>`}).join("")}</div>
 <div class="two"><section class="box"><h2>Ranking de vendedores · ${fmes(m)}</h2><table><tr><th>Vendedor</th><th class="n">Gerados</th><th class="n">Aprovados</th><th class="n">Vendido</th></tr>${rank.map((x,i)=>`<tr><td>${i+1}º ${esc(x.p.nome)}</td><td class="n">${x.g}</td><td class="n">${x.a}</td><td class="n">${brl(x.v)}</td></tr>`).join("")}</table></section>
 <section class="box"><h2>Oportunidades na base solar</h2><small class="mu">Usinas instaladas há mais de 6 meses, sem serviço no período: oferecer limpeza e revisão.</small><table>${base.slice(0,8).map(c=>`<tr><td><b>${esc(c.nome)}</b><br><small class="mu">${esc(c.cidade)} · ${c.kwp} kWp · desde ${fdata(c.instalado)}</small></td><td class="n"><button class="btn s" data-a="oport" data-id="${esc(c.id)}">Colocar no funil</button></td></tr>`).join("")||'<tr><td class="mu">Nenhuma agora.</td></tr>'}</table></section></div>
 <section class="box"><div class="head"><h2 style="margin:0">Plano de metas ${a}</h2><span class="sp"></span><select data-f="ano" aria-label="Ano">${opts([["2026","2026"],["2027","2027"]],a)}</select></div>
 <div class="scroll"><table><tr><th>Tipo</th>${MN.map(x=>`<th class="n">${x}</th>`).join("")}<th class="n">Ano</th></tr>${Object.keys(UN).map(u=>`<tr><td>${tagUn(u)}</td>${MN.map((_,i)=>`<td><input data-meta="${u}" data-i="${i}" type="number" min="0" step="500" value="${(M[u]||[])[i]||0}" style="width:82px" aria-label="Meta ${UN[u][0]} ${MN[i]}" ${adm()?"":"disabled"}></td>`).join("")}<td class="n"><b>${curto(sum(M[u]||[],x=>x))}</b></td></tr>`).join("")}<tr><td><b>Total Serviços</b></td>${MN.map((_,i)=>`<td class="n"><b>${curto(sum(Object.keys(UN),u=>(M[u]||[])[i]))}</b></td>`).join("")}<td class="n"><b>${curto(sum(Object.keys(UN),u=>sum(M[u]||[],x=>x)))}</b></td></tr></table></div>
 <p><b>O que a meta de ${a} pede, sem contar instalação solar:</b> ${tk&&conv?`com ticket médio de ${brl(tk)} e conversão de ${Math.round(conv*100)}%, são cerca de <b>${Math.ceil(porMes)} serviços vendidos</b> e <b>${Math.ceil(porMes/conv)} orçamentos por mês</b>.`:"lance alguns orçamentos para calcular ticket médio e conversão."}</p></section>`;
};

VIEW.orcamentos=()=>{
 const q=S.busca.toLowerCase();
 const O=orcs().filter(o=>(!S.st||(S.st==="areceber"?o.status==="concluido"&&!o.pagoEm:o.status===S.st))&&(!q||(o.num+" "+cli(o.cli).nome+" "+cli(o.cli).cidade+" "+o.titulo).toLowerCase().includes(q))).sort((a,b)=>b.num.localeCompare(a.num));
 return `<div class="head"><h1>Orçamentos</h1><span class="mu">${O.length} · ${brl(sum(O.filter(o=>o.status!=="recusado"),total))}</span><span class="sp"></span><button class="btn p" data-a="novoorc">+ Novo orçamento</button></div>
 <div class="row"><input data-f="busca" placeholder="Cliente, cidade ou número" value="${esc(S.busca)}" style="flex:1;min-width:200px"><div class="seg">${[["","Todos"],...Object.entries(ST).map(([k,v])=>[k,v[0]]),["areceber","A receber"]].map(([k,n])=>`<button data-a="st" data-v="${k}" class="${S.st===k?"on":""}">${n}</button>`).join("")}</div></div>
 <div class="box scroll" id="lista"><table class="lc lc-orc"><tr><th>Orçamento</th><th>Tipo</th><th class="n">Valor</th><th>Situação</th><th>Vendedor</th><th>Criado</th></tr>${O.map(o=>linhaOrc(o,`<td>${tagSt(o.status)}${o.status==="concluido"&&!o.pagoEm?' <span class="tag warn">não pago</span>':""}</td><td>${esc(pessoa(o.vendedor))}</td><td>${fdata(o.criado)}</td>`)).join("")}</table></div>`;
};

const mini=(o,d)=>{const ds=diasDe(o);return `<button class="card" draggable="true" data-drag="${esc(o.id)}" data-a="${adm()||eu().papel==="vendedor"?"agendar":"os"}" data-id="${esc(o.id)}" style="--c:${UN[o.un][1]}"><b>${o.status==="concluido"?"✓ ":""}${esc(cli(o.cli).nome)}</b><span class="mu">${esc(cli(o.cli).cidade)}${ds.length>1&&d?` · dia ${ds.indexOf(d)+1}/${ds.length}`:""}</span></button>`};
VIEW.agenda=()=>{
 const O=orcs().filter(ativo), fila=O.filter(o=>!o.data&&o.status!=="concluido"), ref=dt(S.ref);
 const head=`<div class="head"><h1>Agenda de equipes</h1><span class="sp"></span><div class="seg"><button data-a="agv" data-v="semana" class="${S.agenda==="semana"?"on":""}">Semana</button><button data-a="agv" data-v="mes" class="${S.agenda==="mes"?"on":""}">Mês</button></div><button class="btn s" data-a="nav" data-v="-1" aria-label="Anterior">‹</button><button class="btn s" data-a="nav" data-v="0">Hoje</button><button class="btn s" data-a="nav" data-v="1" aria-label="Próximo">›</button></div>
 <section class="box"><h2>A agendar (${fila.length}) <small class="mu">toque para marcar data, ou arraste para o dia</small></h2><div class="row">${fila.map(o=>`<div style="width:190px">${mini(o)}</div>`).join("")||'<span class="mu">Nenhum serviço esperando data.</span>'}</div></section>`;
 if(S.agenda==="semana"){
  const seg=add(S.ref,-((ref.getDay()+6)%7)), ds=Array.from({length:6},(_,i)=>add(seg,i));
  if(CELULAR.matches)return head+ds.map(d=>{const l=O.filter(o=>diasDe(o).includes(d));return `<section class="box dia ${d===HOJE?"hoje":""}"><h2>${dt(d).toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"2-digit"})}</h2>${l.map(o=>`<div>${mini(o,d)}<small class="mu">${esc(equipe(o.equipe))}</small></div>`).join("")||'<small class="mu">livre</small>'}</section>`}).join("");
  return head+`<div class="cal"><div class="h">Equipe</div>${ds.map(d=>`<div class="h">${dt(d).toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"2-digit"})}</div>`).join("")}${all("eq").map(e=>`<div><b>${esc(e.nome)}</b><small class="mu">${e.membros.map(pessoa).map(esc).join(", ")}</small></div>`+ds.map(d=>{const c=O.filter(o=>o.equipe===e.id&&diasDe(o).includes(d));return `<div class="${d===HOJE?"today":""}" data-drop="agenda" data-eq="${esc(e.id)}" data-v="${d}">${c.map(o=>mini(o,d)).join("")}${c.length>3?'<span class="tag bad">dia lotado</span>':""}</div>`}).join("")).join("")}</div>`;
 }
 const m=S.ref.slice(0,7), ini=add(m+"-01",-((dt(m+"-01").getDay()+6)%7));
 return head+`<h2>${fmes(m)}</h2><div class="mes">${["seg","ter","qua","qui","sex","sáb","dom"].map(x=>`<div class="h">${x}</div>`).join("")}${Array.from({length:42},(_,i)=>add(ini,i)).map(d=>`<div class="${d.slice(0,7)!==m?"off":""} ${d===HOJE?"today":""}" data-drop="agenda" data-eq="" data-v="${d}"><small>${+d.slice(8)}</small>${O.filter(o=>diasDe(o).includes(d)).map(o=>mini(o,d)).join("")}</div>`).join("")}</div>`;
};

const cardOS=o=>{const c=cli(o.cli);return `<div class="card" draggable="${adm()}" data-drag="${esc(o.id)}" data-a="os" data-id="${esc(o.id)}" style="--c:${UN[o.un][1]}" tabindex="0"><span class="mono">${esc(o.num)}</span><b>${esc(c.nome)}</b><span>${esc(o.titulo)}</span><small class="mu">${esc(c.cidade)}${o.data?" · "+fdata(o.data)+" · "+esc(equipe(o.equipe)):""}</small><span class="row">${o.prio==="alta"?'<span class="tag bad">prioridade alta</span>':""}${aberta(o)?'<span class="tag warn">⏱ horário aberto</span>':""}${atrasada(o)?'<span class="tag bad">atrasada</span>':""}</span></div>`};
VIEW.execucao=()=>{
 if(eu().papel==="executor"){
  const minhas=all("eq").filter(e=>e.membros.includes(eu().id)).map(e=>e.id);
  const O=all("orc").filter(o=>ativo(o)&&minhas.includes(o.equipe));
  const bloco=(t,a)=>a.length?`<h2>${t} (${a.length})</h2>${a.map(cardOS).join("")}`:"";
  const pend=O.filter(o=>o.status!=="concluido");
  return `<div style="display:grid;gap:10px;max-width:520px"><div class="head"><h1>Meu dia</h1><span class="mu">${new Date().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"})}</span></div>
  ${bloco("Hoje",pend.filter(o=>diasDe(o).includes(HOJE)||aberta(o)))}${bloco("Atrasadas",pend.filter(o=>atrasada(o)&&!aberta(o)))}${bloco("Próximas",pend.filter(o=>o.data>HOJE))}${bloco("Concluídas hoje",O.filter(o=>o.concluidoEm===HOJE))}${pend.length?"":'<p class="mu">Nenhuma OS para a sua equipe.</p>'}</div>`;
 }
 const O=orcs().filter(o=>ativo(o)&&(o.status!=="concluido"||o.concluidoEm.slice(0,7)===MES));
 return `<div class="head"><h1>Ordens de serviço</h1><span class="mu">concluídas: só as deste mês</span></div><div class="kan">${ETAPAS.map(([k,n])=>{const c=O.filter(o=>(o.status==="concluido"?"concluido":o.etapa)===k);return `<div class="col" data-drop="os" data-v="${k}"><header><span>${n}</span><span class="mu">${c.length}</span></header>${c.map(cardOS).join("")}</div>`}).join("")}</div>`;
};

VIEW.clientes=()=>{
 const q=S.busca.toLowerCase(), C=all("cli").filter(c=>!q||(c.nome+" "+c.cidade+" "+c.tel).toLowerCase().includes(q)).sort((a,b)=>a.nome.localeCompare(b.nome));
 return `<div class="head"><h1>Clientes</h1><span class="mu">${C.length}</span><span class="sp"></span><label class="btn" style="display:inline-block;color:var(--ink);cursor:pointer">Importar CSV<input type="file" accept=".csv,text/csv" data-imp hidden></label><button class="btn p" data-a="cli">+ Novo cliente</button></div>
 <input data-f="busca" placeholder="Nome, cidade ou telefone" value="${esc(S.busca)}">
 <div class="box scroll" id="lista"><table class="lc lc-cli"><tr><th>Cliente</th><th>Cidade</th><th>Telefone</th><th>Usina</th><th class="n">Serviços</th><th class="n">Total vendido</th><th>GPS</th></tr>${C.slice(0,500).map(c=>{const o=all("orc").filter(o=>o.cli===c.id&&ativo(o));return `<tr data-a="cli" data-id="${esc(c.id)}"><td><b>${esc(c.nome)}</b><br><small class="mu">${esc(c.tipo)}</small></td><td>${esc(c.cidade)}</td><td>${esc(c.tel)}</td><td>${c.kwp?esc(c.kwp)+" kWp":"—"}</td><td class="n">${o.length}</td><td class="n">${brl(sum(o,total))}</td><td>${c.lat?'<span class="tag ok">✓</span>':'<span class="tag warn">falta</span>'}</td></tr>`}).join("")}</table></div>
 <small class="mu">Os clientes de Negócios entram aqui automaticamente. CSV com cabeçalho: nome;telefone;cidade;endereco;latitude;longitude</small>`;
};

let MAPA=null, VISTA=null;
function desenhaMapa(){
 const el=$("#lmapa");if(!el||!window.L)return;
 const P=pontosMapa().filter(o=>!S.mapaOff[stMapa(o)]).map(o=>({o,c:localDe(o)})).filter(x=>comLocal(x.c));
 MAPA=L.map(el);
 const ruas=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"}).addTo(MAPA);
 const sat=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Esri"});
 L.control.layers({"Ruas":ruas,"Satélite":sat}).addTo(MAPA);
 const vez={};
 P.forEach(({o,c})=>{const n=vez[c.id]=(vez[c.id]||0)+1,st=MST.find(m=>m[0]===stMapa(o));
  const icon=L.divIcon({className:"pino",iconSize:[28,28],iconAnchor:[14-((n-1)%4)*16,14],html:`<svg viewBox="0 0 28 28" width="28" height="28">${marca(14,14,o.un,st[2],st[0]==="concluido",atrasada(o))}</svg>`});
  L.marker([+c.lat,+c.lng],{icon,title:c.nome}).addTo(MAPA)
   .bindTooltip(`<b>${esc(c.nome)}</b><br>${UN[o.un][0]} · ${st[1]}${atrasada(o)?" (atrasada)":""}<br>${esc(o.titulo)}${o.data?"<br>"+fdata(o.data)+" · "+esc(equipe(o.equipe)):""}`)
   .on("click",()=>abrir("os",clone(get("orc",o.id))));
 });
 if(VISTA)MAPA.setView(VISTA.c,VISTA.z);
 else if(P.length)MAPA.fitBounds(P.map(x=>[+x.c.lat,+x.c.lng]),{padding:[30,30],maxZoom:14});
 else MAPA.setView([-28.627,-53.09],10);
 MAPA.on("moveend zoomend",()=>VISTA={c:MAPA.getCenter(),z:MAPA.getZoom()});
}
VIEW.mapa=()=>{
 const todos=pontosMapa(), O=todos.filter(o=>!S.mapaOff[stMapa(o)]);
 const R=roteiro(), porCidade={};O.forEach(o=>{const k=cli(o.cli).cidade||"Sem cidade";(porCidade[k]=porCidade[k]||[]).push(o)});
 return `<div class="head"><h1>Mapa de execução</h1><span class="sp"></span><div class="seg">${[["","Todos"],["servicos","● Serviço"],["solar","◆ Instalação solar"]].map(([k,n])=>`<button data-a="mtipo" data-v="${k}" class="${S.mapaTipo===k?"on":""}">${n}</button>`).join("")}</div>
 <select data-f="mapaEq" aria-label="Equipe">${opts([["","Todas as equipes"],...all("eq").map(e=>[e.id,e.nome])],S.mapaEq)}</select><select data-f="mapaPer" aria-label="Período dos realizados">${opts([["mes","Realizados no mês"],["3m","Realizados em 3 meses"],["tudo","Todos os realizados"]],S.mapaPer)}</select></div>
 <div class="row">${MST.map(([k,n,c])=>`<button class="chipm ${S.mapaOff[k]?"off":""}" data-a="mst" data-v="${k}" aria-pressed="${!S.mapaOff[k]}">${icone("servicos",c,k==="concluido")}${n} · ${todos.filter(o=>stMapa(o)===k).length}</button>`).join("")}<span class="mu">borda vermelha = atrasada</span></div>
 <div class="box"><div id="lmapa"></div><small class="mu">● serviço · ◆ instalação solar. Só aparece quem tem localização marcada. Sem sinal, o fundo do mapa não carrega.</small></div>
 <div class="box"><div class="head"><h2 style="margin:0">Logística por cidade</h2><span class="sp"></span>${R?`<a class="btn p s" target="_blank" rel="noopener" href="${R.url}">Abrir roteiro no Google Maps (${R.n} paradas)</a>`:""}</div>${R&&R.sobra?`<small class="mu">O roteiro leva até 10 paradas; ficaram ${R.sobra} de fora. Filtre por equipe.</small>`:""}
 <div class="scroll"><table>${Object.entries(porCidade).sort((a,b)=>b[1].length-a[1].length).map(([cidade,a])=>`<tr><th colspan="3">${esc(cidade)} · ${a.length}</th></tr>`+a.map(o=>{const c=localDe(o),st=MST.find(m=>m[0]===stMapa(o));return `<tr data-a="os" data-id="${esc(o.id)}"><td><b>${esc(c.nome)}</b><br><small class="mu">${esc(o.titulo)}${o.data?" · "+fdata(o.data):""}</small></td><td><span class="row">${icone(o.un,st[2],st[0]==="concluido")}${st[1]}${atrasada(o)?' <span class="tag bad">atrasada</span>':""}</span></td><td class="n">${comLocal(c)?`<a class="btn s" target="_blank" rel="noopener" href="${rotaURL(c)}">Rota</a>`:`<button class="btn s" data-a="cli" data-id="${esc(c.id)}">Marcar local</button>`}</td></tr>`}).join("")).join("")||'<tr><td class="mu">Nada com esses filtros.</td></tr>'}</table></div></div>`;
};
const rotaURL=c=>`https://www.google.com/maps/dir/?api=1&destination=${(+c.lat).toFixed(6)},${(+c.lng).toFixed(6)}`;

function producao(){
 const O=orcs().filter(o=>o.status==="concluido"&&o.concluidoEm.slice(0,7)===S.mes);
 const s={};O.forEach(o=>o.itens.filter(i=>i.t!=="mat").forEach(i=>{const x=s[i.n]=s[i.n]||{n:i.n,q:0,v:0};x.q+=+i.q;x.v+=i.q*i.p}));
 return{O,serv:Object.values(s).sort((a,b)=>b.v-a.v)};
}
VIEW.producao=()=>{
 const{O,serv}=producao(),h=sum(O,horas),v=sum(O,total),mx=Math.max(1,...serv.map(x=>x.v));
 return `<div class="head"><h1>Produção</h1><span class="mu">entregue pela data de conclusão</span><span class="sp"></span>${selMes()}<button class="btn" data-a="csv">Copiar planilha (CSV)</button></div>
 <div class="kpis">${kpi("Valor produzido",brl(v))}${kpi("OS finalizadas",O.length,O.filter(o=>o.pagoEm).length+" já pagas")}${kpi("Horas em campo",h.toFixed(1).replace(".",",")+" h")}${kpi("Valor por hora",brl(h?v/h:0),"produzido ÷ horas")}${kpi("Materiais aplicados",brl(sum(O.flatMap(o=>[...o.itens.filter(i=>i.t==="mat"),...(o.matExec||[])]),i=>i.q*i.p)),"cobrados à parte")}</div>
 <div class="two"><section class="box scroll"><h2>Serviços realizados</h2><table><tr><th>Serviço</th><th class="n">Qtd</th><th class="n">Valor</th></tr>${serv.map(x=>`<tr><td>${esc(x.n)}<div class="meter" style="--c:var(--accent);height:4px"><i style="width:${x.v/mx*100}%"></i></div></td><td class="n">${x.q}</td><td class="n">${brl(x.v)}</td></tr>`).join("")}</table></section>
 <section class="box scroll"><h2>Por equipe</h2><table><tr><th>Equipe</th><th class="n">OS</th><th class="n">Horas</th><th class="n">Valor</th></tr>${all("eq").map(e=>{const a=O.filter(o=>o.equipe===e.id);return `<tr><td>${esc(e.nome)}</td><td class="n">${a.length}</td><td class="n">${sum(a,horas).toFixed(1).replace(".",",")}</td><td class="n">${brl(sum(a,total))}</td></tr>`}).join("")}</table></section></div>
 <section class="box scroll"><h2>OS finalizadas em ${fmes(S.mes)}</h2><table>${O.map(o=>`<tr data-a="os" data-id="${esc(o.id)}"><td><span class="mono">${esc(o.num)}</span><br><b>${esc(cli(o.cli).nome)}</b></td><td>${fdata(o.concluidoEm)}</td><td>${o.pagoEm?'<span class="tag ok">paga</span>':'<span class="tag warn">a receber</span>'}</td><td class="n">${brl(total(o))}</td></tr>`).join("")}</table></section>`;
};

const telaPrecos=()=>{
 const P=all("preco").filter(p=>p.cat===S.precoCat&&(!S.buscaPreco||casa(p.n+" "+p.grupo,S.buscaPreco))),g=[...new Set(P.map(p=>p.grupo))];
 return `<div class="row"><div class="seg">${[["serv","Serviços cobrados"],["gar","Garantia"],["mat","Materiais"]].map(([k,n])=>`<button data-a="pcat" data-v="${k}" class="${S.precoCat===k?"on":""}">${n}</button>`).join("")}</div><input data-f="buscaPreco" placeholder="Buscar item…" value="${esc(S.buscaPreco)}" style="flex:1;min-width:160px"></div>
 <div id="lista" style="display:grid;gap:14px">${g.map(gr=>`<section class="box scroll"><h2>${esc(gr)}</h2><table>${P.filter(p=>p.grupo===gr).map(p=>`<tr><td><input data-p="${esc(p.id)}" data-k="n" value="${esc(p.n)}" style="width:100%;min-width:200px" aria-label="Nome"></td><td><input data-p="${esc(p.id)}" data-k="u" value="${esc(p.u)}" style="width:56px" aria-label="Unidade"></td><td class="n">${p.cat==="gar"?'<span class="mu">sem cobrança</span>':`<input data-p="${esc(p.id)}" data-k="p" type="number" step="0.1" min="0" value="${p.p}" style="width:96px" aria-label="Preço">`}</td><td class="n"><button class="btn s d" data-a="pdel" data-id="${esc(p.id)}" aria-label="Excluir">✕</button></td></tr>`).join("")}</table><button class="btn s" data-a="padd" data-v="${esc(gr)}" style="margin-top:8px">+ Adicionar</button></section>`).join("")}</div>
 <div class="row"><input id="novogrupo" placeholder="Nome de um grupo novo" aria-label="Grupo novo"><button class="btn" data-a="grupoadd">+ Criar grupo</button></div>`;
};

const telaEquipe=()=>{
 const gente=PERFIS.filter(p=>["admin","executor"].includes(p.papel)).sort((a,b)=>String(a.nome||a.email).localeCompare(String(b.nome||b.email),"pt"));
 return `<div class="two"><section class="box scroll"><h2>Quem usa o módulo Serviços</h2><table>${gente.map(p=>`<tr><td><b>${esc(p.nome||p.email)}</b><br><small class="mu">${esc(p.email)}</small></td><td class="n">${p.papel==="admin"?'<span class="tag">Administrador</span>':`<select data-srv="${esc(p.id)}" aria-label="Acesso de ${esc(p.nome||p.email)}">${opts([["","Sem acesso"],["vendedor","Vendedor"],["executor","Executor"]],ACESSOS[p.id]||"")}</select>`}</td></tr>`).join("")}</table><small class="mu">Usuários são criados e aprovados no ON Obras (botão Usuários). Aqui você escolhe quem entra em Serviços.</small></section>
 <section class="box"><h2>Equipes de campo</h2>${all("eq").map(e=>`<div class="sec" style="margin-bottom:8px"><div class="row"><input data-eqn="${esc(e.id)}" value="${esc(e.nome)}" aria-label="Nome da equipe" style="flex:1"><button class="btn s d" data-a="eqdel" data-id="${esc(e.id)}">Excluir equipe</button></div><div class="row">${all("pes").map(p=>`<label class="chk"><input type="checkbox" data-eqm="${esc(e.id)}" value="${esc(p.id)}" ${e.membros.includes(p.id)?"checked":""}>${esc(p.nome)}</label>`).join("")}</div></div>`).join("")||'<p class="mu">Crie a primeira equipe para montar a agenda.</p>'}<button class="btn s" data-a="eqadd">+ Equipe</button></section></div>`;
};
const telaAcessos=()=>{
 const linhas=[...TELAS.filter(t=>!["fila","config"].includes(t[0])).map(t=>["tela",t[0],"Ver "+t[2]]),["acao","aprovar","Aprovar e recusar orçamentos"],["acao","excluir","Excluir orçamentos, clientes e oportunidades"],["acao","financeiro","Marcar como pago"],["acao","pdfos","Baixar PDF da OS"]];
 const perfis=["vendedor","executor"];
 return `<section class="box scroll"><h2>O que cada perfil pode</h2><table><tr><th>Permissão</th><th class="n">ADM</th><th class="n">Vendedor</th><th class="n">Executor</th></tr>${linhas.map(([tp,k,n])=>`<tr><td>${n}</td><td class="n">✓</td>${perfis.map(p=>{const a=acessoDe(p),on=tp==="tela"?a.telas.includes(k):a[k];return `<td class="n"><input type="checkbox" data-ac="${p}" data-tp="${tp}" data-k="${k}" ${on?"checked":""} aria-label="${n}: ${p}" style="width:18px;height:18px"></td>`}).join("")}</tr>`).join("")}</table></section>
 <small class="mu">O perfil de cada pessoa é definido na aba Equipe. Aprovar, excluir, pagamento e a execução também são conferidos no banco.</small>`;
};
VIEW.config=()=>`<div class="head"><h1>Configurações</h1><span class="sp"></span><div class="seg">${[["precos","Preços"],["equipe","Equipe"],["acessos","Acessos"]].map(([k,n])=>`<button data-a="ctab" data-v="${k}" class="${S.cfgTab===k?"on":""}">${n}</button>`).join("")}</div></div>${{precos:telaPrecos,equipe:telaEquipe,acessos:telaAcessos}[S.cfgTab]()}`;
const NOMECOL={orc:"Orçamento / OS",cli:"Cliente",lead:"Oportunidade",preco:"Preço",eq:"Equipe",pes:"Pessoa",cfg:"Configuração",foto:"Foto"};
function descreve(e){
 if(e.col==="foto"){const o=get("orc",e.data.os);return(e.op==="del"?"Apagar foto":"Foto "+(e.data.fase||""))+(o?" · "+o.num+" "+cli(o.cli).nome:"")}
 if(e.col==="orc")return`${e.data.num||""} · ${cli(e.data.cli).nome}`;
 return NOMECOL[e.col]+(e.data.nome?" · "+e.data.nome:e.data.n?" · "+e.data.n:"");
}
VIEW.fila=()=>{
 const F=Object.values(OUT).sort((a,b)=>a.ts-b.ts);
 return `<div class="head"><h1>Fila de envio</h1><span class="sp"></span><button class="btn p" data-a="enviar">Enviar agora</button></div>
 <p class="mu" style="margin:0">Horário, fotos, assinatura e cadastros são guardados primeiro neste aparelho e enviados quando houver sinal. O app abre mesmo sem sinal neste aparelho, depois de ter sido aberto uma vez com internet.</p>
 <div class="box scroll"><h2>Esperando envio (${F.length})</h2><table>${F.map(e=>`<tr><td><b>${esc(descreve(e))}</b><br><small class="mu">${new Date(e.ts).toLocaleString("pt-BR")}</small></td><td>${e.erro?`<span class="tag bad">${esc(e.erro)}</span> <button class="btn s d" data-a="descartar" data-id="${esc(e.k)}">Descartar</button>`:'<span class="tag warn">na fila</span>'}</td></tr>`).join("")||'<tr><td class="mu">Nada pendente.</td></tr>'}</table></div>`;
};

/* ───────── gavetas (formulários) ───────── */
let D=null; // {tipo, obj}
function abrir(tipo,obj,extra={}){D={tipo,obj,base:clone(obj),...extra};desenha();if(tipo==="orc"&&D.novo){D.fotos=[];desenha()}else if(tipo==="os"||tipo==="orc"){const alvo=D;fotos(obj.id).then(f=>{if(D===alvo){D.fotos=f;desenha()}})}}
function fechar(){if(D&&D.pend?.length&&S.arma!=="sair"){S.arma="sair";toast("Os anexos só são guardados ao Salvar. Toque de novo para descartar.");setTimeout(()=>S.arma="",4000);return}if(GRAV)GRAV.stop();if(PICK){PICK.remove();PICK=null}D=null;$("#drawer").hidden=true;$("#drawer").innerHTML="";render()}
function desenha(){
 const el=$("#drawer"),y=el.querySelector(".db")?.scrollTop||0;
 const[t,b,f]=FORM[D.tipo](D.obj);
 el.innerHTML=`<div class="back" data-a="fechar"></div><div class="draw" role="dialog" aria-modal="true"><div class="dh"><h1>${t}</h1><button class="btn s" data-a="fechar">Fechar</button></div><div class="db">${b}</div>${f?`<div class="df">${f}</div>`:""}</div>`;
 el.hidden=false;el.querySelector(".db").scrollTop=y;
 const cv=el.querySelector("canvas.sig");if(cv)assinatura(cv);
 mapaPicker();
}
const FORM={};
const fld=(lab,k,v,attr="")=>`<label>${lab}<input data-d="${k}" value="${esc(v)}" ${attr}></label>`;
const selUn=v=>`<label>Tipo de serviço<select data-d="un">${opts(Object.entries(UN).map(([k,v])=>[k,v[0]]),v)}</select></label>`;

FORM.orc=o=>{
 const trava=!["rascunho","aprovacao"].includes(o.status)&&!pode("aprovar");
 const b=`<div class="row">${tagSt(o.status)}<span class="mono">${esc(o.num||"novo")}</span>${o.pagoEm?`<span class="tag ok">pago em ${fdata(o.pagoEm)}</span>`:""}</div>
 <div class="cols"><div>${comboCli(o.cli)}
 <div class="g2">${selUn(o.un)}<label>Vendedor<select data-d="vendedor">${opts(all("pes").map(p=>[p.id,p.nome]),o.vendedor)}</select></label></div>
 ${fld("Título do serviço","titulo",o.titulo,'placeholder="Ex.: Limpeza e revisão de 24 módulos"')}
 <div class="sec"><h2>Itens</h2>${o.itens.length?'<div class="item mu"><small>Descrição</small><small>Qtd</small><small>Un.</small><small>Unitário</small><small class="n">Total</small><span></span></div>':""}${o.itens.map((i,n)=>`<div class="item"><input data-it="${n}" data-k="n" value="${esc(i.n)}" aria-label="Descrição"><input data-it="${n}" data-k="q" type="number" min="0" step="any" value="${i.q}" aria-label="Quantidade"><input data-it="${n}" data-k="u" value="${esc(i.u||"UN")}" aria-label="Unidade"><input data-it="${n}" data-k="p" type="number" min="0" step="any" value="${i.p}" aria-label="Valor unitário"><span class="n" data-tot="${n}">${brl(i.q*i.p)}</span><button class="btn s d" data-a="itdel" data-v="${n}" aria-label="Remover">✕</button></div>`).join("")}
 ${combo("item","","Digite para buscar: limpeza, disjuntor, cabo…","Adicionar item")}
 <div class="g2">${fld("Desconto (R$)","desc",o.desc,'type="number" min="0" step="any"')}<div class="kpi"><span>Total</span><b id="tot">${brl(total(o))}</b></div></div></div>
 <div class="g2">${fld("Pagamento","pag",o.pag)}${fld("Validade (dias)","validade",o.validade,'type="number"')}<label>Prioridade<select data-d="prio">${opts([["","Sem prioridade"],["media","Média"],["alta","Alta"]],o.prio)}</select></label></div>
 ${(o.matExec||[]).length?`<div class="sec"><h2>Materiais usados na execução</h2>${o.matExec.map(m=>`<div class="row" style="justify-content:space-between"><span>${esc(m.n)} × ${m.q}</span><span>${brl(m.q*m.p)}</span></div>`).join("")}<small class="mu">já somados no total</small></div>`:""}
 </div><div>${blocoLocal(o,!trava)}
 <label>Observações / pedido do cliente<textarea data-d="obs">${esc(o.obs)}</textarea></label>
 ${secaoAnexos(o,!trava)}</div></div>`;
 let f="";
 if(!trava)f+=`<button class="btn p" data-a="osalvar">Salvar</button>`;
 if(o.status==="rascunho")f+=`<button class="btn" data-a="ostatus" data-v="aprovacao">Enviar para aprovação</button>`;
 if(pode("aprovar")&&["rascunho","aprovacao"].includes(o.status))f+=`<button class="btn g" data-a="ostatus" data-v="aprovado">Aprovar</button><button class="btn d" data-a="ostatus" data-v="recusado">Recusar</button>`;
 if(ativo(o)&&o.status!=="concluido")f+=`<button class="btn" data-a="agendar" data-id="${esc(o.id)}">Agendar</button>`;
 if(ativo(o))f+=`<button class="btn" data-a="os" data-id="${esc(o.id)}">Ver OS</button>`;
 if(pode("financeiro")&&o.status==="concluido"&&!o.pagoEm)f+=`<button class="btn g" data-a="pago">Marcar pago</button>`;
 f+=`<button class="btn p" data-a="pdforc">Baixar PDF</button><button class="btn" data-a="copiar">Copiar texto</button>`;
 if(!D.novo&&pode("excluir"))f+=`<button class="btn d" data-a="odel">Excluir</button>`;
 return[D.novo?"Novo orçamento":"Orçamento",b,f];
};

FORM.agendar=o=>[`Agendar · ${esc(cli(o.cli).nome)}`,`<p>${esc(o.titulo)} ${tagUn(o.un)}</p><div class="g2"><label>Equipe<select data-d="equipe">${opts([["","— escolha —"],...all("eq").map(e=>[e.id,e.nome])],o.equipe)}</select></label>${fld("Data de início","data",o.data,'type="date"')}${fld("Duração (dias úteis)","dias",o.dias,'type="number" min="1" max="60"')}</div>`,`<button class="btn p" data-a="agsalvar">Salvar na agenda</button>${o.data?'<button class="btn d" data-a="agtirar">Tirar da agenda</button>':""}<button class="btn" data-a="os" data-id="${esc(o.id)}">Ver OS</button>`];

FORM.os=o=>{
 const c=localDe(o), ro=o.status==="concluido"||eu().papel==="vendedor", ab=aberta(o), F=D.fotos;
 const lista=CHECK[o.un].map((t,i)=>`<label class="chk"><input type="checkbox" data-chk="${i}" ${o.check[i]?"checked":""} ${ro?"disabled":""}>${t}</label>`).join("");
 const grupo=(k,n)=>`<div><div class="row" style="justify-content:space-between"><b>${n}</b>${ro?"":`<label class="btn s" style="display:inline-block;color:var(--ink);cursor:pointer">📷 Adicionar<input type="file" accept="image/*" data-foto="${k}" multiple hidden></label>`}</div><div class="ths">${F?F.filter(f=>f.fase===k&&/^data:image\//.test(f.data)).map(f=>`<div class="th"><img src="${esc(f.data)}" alt="Foto ${n}">${ro?"":`<button data-a="fdel" data-id="${esc(f.id)}" aria-label="Apagar foto">✕</button>`}</div>`).join("")||'<small class="mu">sem fotos</small>':'<small class="mu">carregando…</small>'}</div></div>`;
 const falta=[!(o.sessoes||[]).length&&"registrar o horário",ab&&"encerrar o horário aberto",!o.assin&&"assinatura do cliente"].filter(Boolean);
 const b=`<div class="row">${tagSt(o.status)}${tagUn(o.un)}<span class="mono">${esc(o.num)}</span></div>
 <div class="sec"><b>${esc(c.nome)}</b><span class="mu">${esc([c.end,c.cidade].filter(Boolean).join(" · "))} · ${esc(c.tel)}</span><div class="row">${comLocal(c)?`<a class="btn s" target="_blank" rel="noopener" href="${rotaURL(c)}">Abrir rota</a>`:`<button class="btn s" data-a="cli" data-id="${esc(c.id)}">Marcar localização</button>`}<span>${o.data?"Agendada "+fdata(o.data)+" · "+esc(equipe(o.equipe)):"Sem data"}</span></div><div>${o.itens.map(i=>`<div>• ${esc(i.n)} <span class="mu">× ${i.q}</span></div>`).join("")}</div>${o.obs?`<small>${esc(o.obs)}</small>`:""}</div>
 <div class="sec"><h2>Horário em campo</h2><div class="clock" id="clock"></div>${ro?"":ab?'<button class="btn big d" data-a="fim">■ Encerrar horário</button>':'<button class="btn big p" data-a="ini">▶ Abrir horário no local</button>'}<table>${(o.sessoes||[]).map(s=>`<tr><td>${new Date(s.ini).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"})} → ${s.fim?new Date(s.fim).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"}):"em aberto"}</td><td>${esc(pessoa(s.quem))}</td><td>${s.lat?`<a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${(+s.lat).toFixed(6)},${(+s.lng).toFixed(6)}">📍 GPS</a>`:'<span class="mu">sem GPS</span>'}</td></tr>`).join("")}</table></div>
 ${D.fotos&&junta(D.fotos).length?secaoAnexos(o,false):""}
 <div class="sec"><h2>Checklist</h2>${lista}</div>
 <div class="sec"><h2>Fotos</h2>${grupo("antes","Antes")}${grupo("durante","Durante")}${grupo("depois","Depois")}</div>
 <div class="sec"><h2>Materiais utilizados <small class="mu">cobrados à parte</small></h2>${(o.matExec||[]).map((m,n)=>`<div class="row"><input data-mx="${n}" data-k="n" value="${esc(m.n)}" style="flex:1;min-width:150px" aria-label="Material" ${ro?"disabled":""}><input data-mx="${n}" data-k="q" type="number" min="0" step="any" value="${m.q}" style="width:70px" aria-label="Quantidade" ${ro?"disabled":""}><span class="mu">${esc(m.u)}</span>${ro?"":`<button class="btn s d" data-a="mxdel" data-v="${n}" aria-label="Remover">✕</button>`}</div>`).join("")}${ro?((o.matExec||[]).length?"":'<span class="mu">nenhum</span>'):``+combo("mat","","Digite para buscar o material…","Adicionar material")+``}</div>
 <div class="sec"><label>Relato da execução<textarea data-d="relato" ${ro?"disabled":""}>${esc(o.relato)}</textarea></label></div>
 <div class="sec"><h2>Assinatura do cliente</h2>${o.assin&&/^data:image\/png/.test(o.assin)?`<img src="${esc(o.assin)}" alt="Assinatura" style="background:#fff;border-radius:9px;max-width:100%"><span>${esc(o.assinNome)}</span>${ro?"":'<button class="btn s" data-a="assrefaz">Refazer</button>'}`:ro?'<span class="mu">sem assinatura</span>':`${fld("Nome de quem assina","assinNome",o.assinNome)}<canvas class="sig" width="600" height="220" aria-label="Área de assinatura"></canvas><div class="row"><button class="btn s" data-a="asslimpa">Limpar</button><button class="btn s p" data-a="assok">Confirmar assinatura</button></div>`}</div>
 ${!ro&&falta.length?`<div class="demo">Para concluir falta: ${falta.join(", ")}.</div>`:""}
 ${!ro&&F&&!F.some(f=>f.fase==="depois")?'<small class="mu">Sem foto do depois. A foto é opcional.</small>':""}`;
 return["Ordem de serviço",b,ro?`${pode("pdfos")?'<button class="btn p" data-a="pdfos">Baixar PDF da OS</button>':""}${eu().papel==="executor"?"":`<button class="btn" data-a="orc" data-id="${esc(o.id)}">Ver orçamento</button>`}`:`<button class="btn big g" data-a="concluir" ${falta.length?"disabled":""}>Concluir OS</button>`];
};

FORM.cli=c=>{
 const h=all("orc").filter(o=>o.cli===c.id);
 return[D.novo?"Novo cliente":"Cliente",`<div class="g2">${fld("Nome *","nome",c.nome)}${fld("Telefone / WhatsApp","tel",c.tel,'inputmode="tel"')}${fld("Cidade","cidade",c.cidade)}<label>Tipo<select data-d="tipo">${opts(["Residencial","Comercial","Rural","Industrial"].map(x=>[x,x]),c.tipo)}</select></label>${fld("Usina solar (kWp)","kwp",c.kwp||"",'type="number" step="any"')}${fld("Usina instalada em","instalado",c.instalado,'type="date"')}</div>
 ${blocoLocal(c,true)}
 ${h.length?`<div class="sec"><h2>Histórico</h2><table>${h.map(o=>`<tr data-a="orc" data-id="${esc(o.id)}"><td class="mono">${esc(o.num)}</td><td>${esc(o.titulo)}</td><td>${tagSt(o.status)}</td><td class="n">${brl(total(o))}</td></tr>`).join("")}</table></div>`:""}`,
 `<button class="btn p" data-a="csalvar">Salvar cliente</button>${D.novo?"":`<button class="btn" data-a="novoorc" data-v="${esc(c.id)}">Novo orçamento</button>${pode("excluir")?'<button class="btn d" data-a="cdel">Excluir cliente</button>':""}`}`];
};

FORM.lead=l=>[D.novo?"Nova oportunidade":"Oportunidade",`${comboCli(l.cli)}<div class="g2">${selUn(l.un)}${fld("Valor estimado","valor",l.valor,'type="number" step="any"')}<label>Etapa<select data-d="etapa">${opts(FUNIL,l.etapa)}</select></label><label>Vendedor<select data-d="vendedor">${opts(all("pes").map(p=>[p.id,p.nome]),l.vendedor)}</select></label>${fld("Próximo retorno","prox",l.prox,'type="date"')}</div><label>Anotações<textarea data-d="nota">${esc(l.nota)}</textarea></label>`,`<button class="btn p" data-a="lsalvar">Salvar</button><button class="btn" data-a="lorc">Gerar orçamento</button>${D.novo||!pode("excluir")?"":'<button class="btn d" data-a="ldel">Excluir</button>'}`];

/* ───────── criação ───────── */
function novoOrc(x={}){
 const a=HOJE.slice(0,4),n=Math.max(0,...all("orc").map(o=>+o.num.split("-")[2]||0))+1;
 abrir("orc",{id:uid(),num:`SRV-${a}-${String(n).padStart(4,"0")}`,cli:"",un:S.un||"servicos",titulo:"",itens:[],desc:0,pag:"À vista",validade:30,status:"rascunho",end:"",lat:null,lng:null,vendedor:eu().id,criado:HOJE,prio:"",obs:"",etapa:"contato",equipe:"",data:"",dias:1,sessoes:[],check:[],relato:"",assin:"",assinNome:"",aprovadoEm:"",concluidoEm:"",pagoEm:"",...x},{novo:true});
}
const novoCli=(volta)=>abrir("cli",{id:uid(),nome:"",tel:"",cidade:"",end:"",tipo:"Residencial",kwp:0,instalado:"",lat:null,lng:null},{novo:true,volta});
const novoLead=(x={})=>({id:uid(),cli:"",un:S.un||"servicos",valor:0,etapa:"novo",vendedor:eu().id,prox:add(HOJE,2),nota:"",...x});
function salvaOrc(){
 const o=D.obj;if(!o.cli){toast("Escolha o cliente");return false}if(!o.itens.length){toast("Adicione ao menos um item");return false}
 if(!o.titulo)o.titulo=o.itens[0].n;save("orc",o);
 const c=get("cli",o.cli);if(c&&comLocal(o)&&!comLocal(c))save("cli",{...clone(c),lat:o.lat,lng:o.lng,end:c.end||o.end||""});D.novo=false;(D.pend||[]).forEach(saveFoto);D.pend=[];return true;
}
const salvaOS=()=>save("orc",D.obj);

/* ───────── ações ───────── */
const A={
 st:v=>{S.st=v;render()}, pcat:v=>{S.precoCat=v;render()}, agv:v=>{S.agenda=v;render()},
 nav:v=>{S.ref=v==="0"?HOJE:S.agenda==="semana"?add(S.ref,7*v):mesAdd(S.ref.slice(0,7),+v)+"-01";render()},
 tema:()=>{const r=document.documentElement,d=r.dataset.theme?r.dataset.theme==="dark":matchMedia("(prefers-color-scheme:dark)").matches;r.dataset.theme=d?"light":"dark"},
 fechar:()=>fechar(), novoorc:v=>novoOrc(v?{cli:v}:{}),
 orc:(v,id)=>abrir("orc",clone(get("orc",id||D.obj.id))),
 os:(v,id)=>abrir("os",clone(get("orc",id))),
 agendar:(v,id)=>abrir("agendar",clone(get("orc",id))),
 aprovar:(v,id)=>{if(!pode("aprovar"))return;const o=clone(get("orc",id));o.status="aprovado";o.aprovadoEm=HOJE;o.etapa="contato";save("orc",o);toast("Aprovado. Já está em Execução para agendar.");render()},
 osalvar:()=>{if(salvaOrc()){toast("Orçamento salvo");desenha();render()}},
 ostatus:v=>{const o=D.obj,antes=o.status;o.status=v;if(v==="aprovado"){o.aprovadoEm=HOJE;o.etapa="contato"}if(!salvaOrc()){o.status=antes;return}toast("Situação: "+ST[v][0]);desenha();render()},
 pago:()=>{D.obj.pagoEm=HOJE;save("orc",D.obj);desenha();render()},
 itdel:v=>{D.obj.itens.splice(+v,1);desenha()},
 copiar:()=>{const o=D.obj,c=cli(o.cli);copiar(`*ON Engenharia* · Proposta ${o.num}\nCliente: ${c.nome}\n${o.titulo}\n\n${o.itens.map(i=>`• ${i.n}: ${i.q} ${i.u||""} = ${i.p?brl(i.q*i.p):"sem cobrança"}`).join("\n")}${+o.desc?"\nDesconto: "+brl(o.desc):""}\n\n*Total: ${brl(total(o))}*\nPagamento: ${o.pag}\nValidade: ${o.validade} dias`,"Proposta copiada. Cole no WhatsApp.")},
 csv:()=>{const{O}=producao();copiar("numero;cliente;tipo;equipe;concluido;horas;valor;pago\n"+O.map(o=>[o.num,cli(o.cli).nome,UN[o.un][0],equipe(o.equipe),fdata(o.concluidoEm),horas(o).toFixed(2).replace(".",","),total(o).toFixed(2).replace(".",","),o.pagoEm?"sim":"não"].map(x=>String(x).replace(/;/g,",").replace(/^[=+\-@]/,"'$&")).join(";")).join("\n"),"Copiado. Cole numa planilha.")},
 cli:(v,id)=>id?abrir("cli",clone(get("cli",id))):novoCli(),
 csalvar:()=>{const c=D.obj;if(!c.nome.trim()){toast("Informe o nome");return}c.kwp=+c.kwp||0;save("cli",c);const volta=D.volta;toast("Cliente salvo");if(volta){volta.obj.cli=c.id;D=volta;desenha()}else fechar()},
 gps:()=>{const falha=()=>toast("Não consegui pegar a localização. Libere o GPS do aparelho ou marque no mapa.");if(!navigator.geolocation)return falha();const alvo=D;toast("Lendo o GPS…");navigator.geolocation.getCurrentPosition(p=>{if(D!==alvo)return;fixaLocal(p.coords.latitude,p.coords.longitude);toast(`Local marcado (precisão de ${Math.round(p.coords.accuracy)} m). Confira e salve.`)},falha,{enableHighAccuracy:true,timeout:15000})},
 lbusca:()=>buscaEndereco(),
 lmapa:()=>{D.pick=!D.pick;D.achados=null;desenha()},
 lachado:v=>{const a=D.achados[+v];fixaLocal(a.lat,a.lon)},
 lcolar:async()=>{const i=$("[data-coord]");let t=i.value.trim();if(!t)try{t=await navigator.clipboard.readText()}catch(e){}if(!t){toast("Cole o texto no campo ao lado");i.focus();return}lerCoord(t)},
 llimpa:()=>{D.obj.lat=null;D.obj.lng=null;D.vista=null;desenha()},
 agsalvar:()=>{const o=D.obj;if(!o.equipe||!o.data){toast("Escolha equipe e data");return}o.dias=Math.max(1,+o.dias||1);if(o.status==="aprovado")o.etapa="agendado";save("orc",o);toast("Agendado");fechar()},
 agtirar:()=>{const o=D.obj;o.data="";o.equipe="";if(o.status==="aprovado")o.etapa="agendar";save("orc",o);fechar()},
 ini:()=>{const o=D.obj;o.sessoes=o.sessoes||[];const s={ini:new Date().toISOString(),fim:"",quem:eu().id};o.sessoes.push(s);o.status="execucao";o.etapa="execucao";salvaOS();desenha();render();
   navigator.geolocation?.getCurrentPosition(p=>{s.lat=p.coords.latitude;s.lng=p.coords.longitude;save("orc",o);if(D&&D.obj===o)desenha()},()=>{},{timeout:8000})},
 fim:()=>{const s=aberta(D.obj);if(s){s.fim=new Date().toISOString();salvaOS();desenha();render()}},
 asslimpa:()=>{const c=$("canvas.sig");c.getContext("2d").clearRect(0,0,c.width,c.height);c.dataset.ink=""},
 assok:()=>{const c=$("canvas.sig");if(!c.dataset.ink){toast("Peça para o cliente assinar no quadro");return}if(!D.obj.assinNome.trim()){toast("Informe o nome de quem assina");return}D.obj.assin=c.toDataURL("image/png");salvaOS();desenha()},
 assrefaz:()=>{D.obj.assin="";salvaOS();desenha()},
 fdel:(v,id)=>{const f=D.fotos.find(f=>f.id===id);if(!f)return;delFoto(f);D.fotos=D.fotos.filter(f=>f.id!==id);desenha()},
 mxdel:v=>{D.obj.matExec=D.obj.matExec.filter((_,n)=>n!==+v);salvaOS();desenha()},
 pdforc:()=>{if(!D.obj.cli||!D.obj.itens.length){toast("Escolha o cliente e os itens");return}baixarPDF(clone(D.obj),"orc")},
 pdfos:()=>baixarPDF(clone(D.obj),"os"),
 ctab:v=>{S.cfgTab=v;render()},
 mtipo:v=>{S.mapaTipo=v;render()}, mst:v=>{S.mapaOff[v]=!S.mapaOff[v];render()},
 gravar:()=>gravar(),
 adel:(v,id)=>{if(!confirma("a"+id))return;const a=junta(D.fotos).find(a=>a.id===id);if(!a)return;const ids=a.partes.map(p=>p.id);D.fotos=D.fotos.filter(f=>!ids.includes(f.id));if(D.pend)D.pend=D.pend.filter(f=>!ids.includes(f.id));if(!D.novo)a.partes.forEach(delFoto);desenha()},
 abaixar:(v,id)=>{const a=junta(D.fotos).find(a=>a.id===id);if(a)baixarAnexo(a)},
 odel:()=>{const o=D.obj;if(!pode("excluir")||!confirma("o"+o.id))return;(D.fotos||[]).forEach(delFoto);remove("orc",o.id);toast("Orçamento excluído");D=null;fechar()},
 cdel:()=>{const c=D.obj;if(!pode("excluir"))return;if(all("orc").some(o=>o.cli===c.id)||all("lead").some(l=>l.cli===c.id)){toast("Este cliente tem orçamentos ou oportunidades. Exclua-os antes.");return}if(!confirma("c"+c.id))return;remove("cli",c.id);toast("Cliente excluído");D=null;fechar()},
 eqdel:(v,id)=>{if(all("orc").some(o=>o.equipe===id&&ativo(o)&&o.status!=="concluido")){toast("Há serviços abertos com essa equipe. Reagende antes.");return}if(!confirma("e"+id))return;remove("eq",id);render()},
 grupoadd:()=>{const g=$("#novogrupo").value.trim();if(!g){toast("Dê um nome ao grupo");return}save("preco",{id:uid(),cat:S.precoCat,grupo:g,n:"Novo item",u:"UN",p:0});S.buscaPreco="";render()},
 enviar:()=>{S.falha=false;Object.values(OUT).forEach(e=>delete e.erro);enviar()},
 descartar:(v,id)=>{delete OUT[id];IDB.del("out",id);estado();render();carregar()},
 concluir:()=>{const o=D.obj;o.status="concluido";o.etapa="concluido";o.concluidoEm=iso(new Date());o.concluidoHora=new Date().toISOString();salvaOS();toast("OS concluída");desenha();render()},
 lead:(v,id)=>id?abrir("lead",clone(get("lead",id))):abrir("lead",novoLead(),{novo:true}),
 oport:(v,id)=>{save("lead",novoLead({cli:id,un:"servicos",valor:600,nota:"Pós-venda solar: limpeza e revisão"}));toast("Adicionado ao funil");render()},
 lsalvar:()=>{if(!D.obj.cli){toast("Escolha o cliente");return}D.obj.valor=+D.obj.valor||0;save("lead",D.obj);fechar()},
 ldel:()=>{if(!pode("excluir")||!confirma("l"+D.obj.id))return;remove("lead",D.obj.id);fechar()},
 lorc:()=>{const l=D.obj;if(!l.cli){toast("Escolha o cliente");return}l.etapa="orcando";save("lead",l);novoOrc({cli:l.cli,un:l.un,obs:l.nota,vendedor:l.vendedor})},
 pdel:(v,id)=>{if(!confirma("i"+id))return;remove("preco",id);render()},
 padd:v=>{save("preco",{id:uid(),cat:S.precoCat,grupo:v,n:"Novo item",u:"UN",p:0});render()},
 eqadd:()=>{save("eq",{id:uid(),nome:"Nova equipe",membros:[]});render()}
};
function copiar(t,msg){const falha=()=>toast("Não consegui copiar neste aparelho");try{navigator.clipboard.writeText(t).then(()=>toast(msg),falha)}catch(e){falha()}}

/* ───────── PDF no padrão ON (orçamento e OS finalizada) ───────── */
function montarPDF(o,tipo,F){
 const {jsPDF}=window.jspdf, d=new jsPDF({unit:"mm",format:"a4",compress:true}), A=PDFA;
 [["Mont",A.mont,"normal"],["Inter",A.reg,"normal"],["Inter",A.bold,"bold"]].forEach(([fam,b64,st])=>{const f=fam+st+".ttf";d.addFileToVFS(f,b64);d.addFont(f,fam,st)});
 const W=210,M=12.7,L=W-2*M,TOPO=40,FIM=274,DARK=[38,38,35],AZUL=[95,141,209],CZ=[120,120,116],TX=[40,40,38];
 const c=cli(o.cli), os=tipo==="os";
 let y=0;
 const fonte=(fam,st,pt,cor=TX)=>{d.setFont(fam,st);d.setFontSize(pt);d.setTextColor(...cor)};
 const caixa=(x,yy,w,h,fill,borda,r=1.6)=>{d.setFillColor(...fill);d.setDrawColor(...borda);d.setLineWidth(.25);d.roundedRect(x,yy,w,h,r,r,"FD")};
 const moldura=()=>{
  d.setFillColor(...DARK);d.rect(0,0,W,38.6,"F");d.rect(0,278.2,W,18.8,"F");d.setFillColor(...AZUL);d.rect(0,38.6,W,1.1,"F");
  d.addImage(A.logo,"PNG",M,5,38,28.7,"logo","FAST");
  fonte("Inter","normal",7.8,[143,184,232]);d.text(["Soluções Elétricas","personalizadas."],W-M,17.5,{align:"right"});
  fonte("Inter","bold",7.2,[255,255,255]);d.text("ON ENGENHARIA ELÉTRICA",M,287);
  fonte("Inter","normal",6.6,[143,184,232]);d.text("RS 223 | KM 46,4 | Arroio Grande | Ibirubá/RS",M,290.6);
  d.text(["(55) 9 9133-7296","contato@onengenhariaeletrica.com.br","onengenhariaeletrica.com.br"],W-M,284,{align:"right",lineHeightFactor:1.5});
 };
 const nova=()=>{d.addPage();moldura();y=TOPO+8};
 const cabe=h=>{if(y+h>FIM)nova()};
 const secao=(t,junto=14)=>{cabe(9+junto);y+=7;fonte("Mont","normal",8);d.setDrawColor(...TX);d.setLineWidth(.12);d.text(t,M,y,{charSpace:.35});y+=3};
 const titulo=(t,sub)=>{cabe(22);y+=6;fonte("Mont","normal",14.5);d.setDrawColor(...TX);d.setLineWidth(.22);const cs=.6,w=d.getTextWidth(t)+cs*(t.length-1);d.text(t,(W-w)/2,y,{charSpace:cs});y+=6;fonte("Inter","normal",8.6,CZ);d.text(sub,W/2,y,{align:"center"});y+=5};
 const campos=(esq,dir)=>{
  const wc=L/2-8, col=a=>a.map(([k,v])=>{fonte("Inter","normal",9);return[k,d.splitTextToSize(String(v||"—"),wc)]});
  const E=col(esq),D2=col(dir),alt=a=>a.reduce((t,[,v])=>t+3.4+v.length*4.1,0),h=Math.max(alt(E),alt(D2))+5;
  cabe(h);caixa(M,y,L,h,[250,250,248],[228,228,222]);
  [[E,M+3.5],[D2,M+L/2]].forEach(([a,x])=>{let yy=y+5;a.forEach(([k,v])=>{fonte("Inter","bold",6.3,CZ);d.text(k,x,yy,{charSpace:.15});fonte("Inter","normal",9);d.text(v,x,yy+3.5);yy+=3.4+v.length*4.1})});
  y+=h;
 };
 const tabela=(cab,itens,rotulo)=>{
  const X={q:M+L-70,u:M+L-65,vu:M+L-28,t:M+L-2.5};
  const head=()=>{d.setFillColor(...DARK);d.rect(M,y,L,6.6,"F");fonte("Inter","bold",7.2,[255,255,255]);d.text(cab,M+2.5,y+4.4);d.text("QTD",X.q,y+4.4,{align:"right"});d.text("UNID.",X.u,y+4.4);d.text("VALOR UNIT.",X.vu,y+4.4,{align:"right"});d.text("TOTAL",X.t,y+4.4,{align:"right"});y+=6.6};
  cabe(21);head();
  itens.forEach((i,n)=>{fonte("Inter","normal",9);const t=d.splitTextToSize(i.n||"—",X.q-M-14),h=3.4+t.length*4.1;
   if(y+h>FIM){nova();head();fonte("Inter","normal",9)}
   if(n%2){d.setFillColor(245,245,242);d.rect(M,y,L,h,"F")}
   const b=y+5;d.text(t,M+2.5,b);d.text(String(i.q).replace(".",","),X.q,b,{align:"right"});d.text(i.u||"UN",X.u,b);d.text(i.p?brl(i.p):"sem cobrança",X.vu,b,{align:"right"});d.text(brl(i.q*i.p),X.t,b,{align:"right"});
   y+=h;d.setDrawColor(232,232,228);d.setLineWidth(.2);d.line(M,y,M+L,y)});
  cabe(7);fonte("Inter","normal",8,CZ);d.text(rotulo,X.vu,y+4.8,{align:"right"});fonte("Inter","normal",9);d.text(brl(sum(itens,i=>i.q*i.p)),X.t,y+4.8,{align:"right"});y+=7;
 };
 const texto=t=>{fonte("Inter","normal",9);let linhas=d.splitTextToSize(t,L-8);
  while(linhas.length){cabe(14);const n=Math.max(1,Math.floor((FIM-y-7)/4.2)),p=linhas.splice(0,n),h=p.length*4.2+7;caixa(M,y,L,h,[250,250,248],[228,228,222]);fonte("Inter","normal",9);d.text(p,M+3.5,y+6.3);y+=h;if(linhas.length)nova()}};
 const quando=s=>s?new Date(s).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";

 moldura();y=TOPO+8;
 titulo(os?"ORDEM DE SERVIÇO":"ORÇAMENTO DE SERVIÇOS",o.num);
 campos([["CLIENTE",c.nome],["TELEFONE",c.tel],["ENDEREÇO",[o.end||c.end,c.cidade].filter(Boolean).join(" · ")]],
        [["DATA",fdata(o.criado)],["VALIDADE",`${o.validade} dias — até ${fdata(add(o.criado,+o.validade||0))}`]]);
 const serv=o.itens.filter(i=>i.t!=="mat"), mat=[...o.itens.filter(i=>i.t==="mat"),...(os?o.matExec||[]:[])];
 if(serv.length){secao("SERVIÇOS",21);tabela("DESCRIÇÃO",serv,"TOTAL SERVIÇOS")}
 if(mat.length){secao(os?"MATERIAIS UTILIZADOS (COBRADO À PARTE)":"MATERIAIS",21);tabela("MATERIAL",mat,"TOTAL MATERIAIS")}
 const bruto=sum([...serv,...mat],i=>i.q*i.p),desc=Math.min(+o.desc||0,bruto),final=bruto-desc;
 if(desc){cabe(7);fonte("Inter","normal",8,CZ);d.text("DESCONTO",M+L-28,y+4.5,{align:"right"});fonte("Inter","normal",9);d.text("- "+brl(desc),M+L-2.5,y+4.5,{align:"right"});y+=7}
 cabe(13);y+=2;caixa(M,y,L,9,DARK,DARK,1.2);fonte("Inter","bold",9.8,[255,255,255]);d.text(os?"TOTAL GERAL":"TOTAL",M+L-30,y+5.9,{align:"right"});d.text(brl(final),M+L-2.5,y+5.9,{align:"right"});y+=9;
 if(os){
  const S_=o.sessoes||[],h=horas(o),min=Math.round(h*60);
  secao("REGISTRO DE EXECUÇÃO",24);
  campos([["CHEGADA",quando(S_[0]?.ini)],["DURAÇÃO",min<60?min+"min":Math.floor(min/60)+"h "+pad(min%60)+"min"+(S_.length>1?` (${S_.length} períodos)`:"")]],
         [["FIM",quando(S_.at(-1)?.fim)],["CONCLUSÃO",o.concluidoHora?quando(o.concluidoHora):fdata(o.concluidoEm)]]);
 }
 if(final>0){secao("PAGAMENTO",12);texto(o.pag||"—")}
 if(os&&final>0){
  cabe(40);y+=5;caixa(M,y,L,35,[241,246,253],AZUL);d.addImage(A.pix,"PNG",M+4,y+3.5,27,27,"pix","FAST");
  fonte("Mont","normal",9.5);d.setDrawColor(...TX);d.setLineWidth(.12);d.text("PAGAMENTO VIA PIX",M+36,y+10,{charSpace:.3});
  fonte("Inter","normal",7.4,CZ);d.text("Aponte a câmera do celular para o código ao lado.",M+36,y+14.8);
  fonte("Inter","bold",8.4);d.text("Chave PIX (CNPJ):",M+36,y+20);const k=d.getTextWidth("Chave PIX (CNPJ): ");fonte("Inter","normal",8.4);d.text("61.702.854/0001-04",M+36+k,y+20);
  fonte("Inter","bold",11.5);d.text(brl(final),M+36,y+27);y+=35;
 }
 if(o.obs){secao("OBSERVAÇÕES DO ORÇAMENTO");texto(o.obs)}
 if(os&&o.relato){secao("OBSERVAÇÕES DA EXECUÇÃO");texto(o.relato)}
 const fotosOk=os?["antes","durante","depois"].flatMap(k=>F.filter(f=>f.fase===k&&/^data:image\//.test(f.data))):[];
 if(fotosOk.length){
  const cw=(L-10)/2,ch=100;
  cabe(24+ch);y+=3;titulo("RELATÓRIO FOTOGRÁFICO DA EXECUÇÃO",`${o.num} — ${c.nome}`);
  for(let i=0;i<fotosOk.length;i+=2){cabe(ch+7);
   fotosOk.slice(i,i+2).forEach((f,j)=>{try{const p=d.getImageProperties(f.data),k=Math.min(cw/p.width,ch/p.height),w=p.width*k,hh=p.height*k,x=M+j*(cw+10)+(cw-w)/2;d.addImage(f.data,p.fileType,x,y+(ch-hh)/2,w,hh,f.id,"FAST");fonte("Inter","normal",7,CZ);d.text(f.fase.toUpperCase(),M+j*(cw+10)+cw/2,y+ch+3.5,{align:"center"})}catch(e){}});
   y+=ch+7}
 }
 secao("ASSINATURAS",32);y+=22;
 const w2=(L-7)/2;
 if(os&&o.assin&&/^data:image\/png/.test(o.assin))d.addImage(o.assin,"PNG",M+w2+7+(w2-49)/2,y-18.5,49,18,"assin","FAST");
 d.setDrawColor(...TX);d.setLineWidth(.3);d.line(M,y,M+w2,y);d.line(M+w2+7,y,M+L,y);
 fonte("Inter","normal",7.2,CZ);d.text("Técnico / ON Engenharia",M+w2/2,y+4,{align:"center"});d.text("Cliente / Responsável"+(os&&o.assin&&o.assinNome?" — "+o.assinNome:""),M+w2+7+w2/2,y+4,{align:"center"});
 const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);fonte("Inter","normal",6.6,CZ);d.text(`${i} de ${n}`,W/2,293.5,{align:"center"})}
 return d;
}
const nomePDF=(o,tipo)=>`${tipo==="os"?"OS":"Orcamento"}_${o.num}_${cli(o.cli).nome.normalize("NFD").replace(/[^A-Za-z0-9 ]/g,"").trim().replace(/ +/g,"_")}.pdf`;
async function baixarPDF(o,tipo){
 try{
  toast("Gerando o PDF…");
  const blob=montarPDF(o,tipo,tipo==="os"?await fotos(o.id):[]).output("blob"),nome=nomePDF(o,tipo);
  {const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=nome;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
  $("#toast").hidden=true;
 }catch(e){if(e&&e.code==="declined")return;console.error(e);toast("Não consegui gerar o PDF")}
}

/* ───────── acessos ───────── */
const ACESSO_PADRAO={vendedor:{telas:["comercial","orcamentos","agenda","clientes","mapa"],aprovar:false,excluir:false,financeiro:false,pdfos:true},executor:{telas:["execucao","agenda","mapa"],aprovar:false,excluir:false,financeiro:false,pdfos:true}};
const acessoDe=p=>({...ACESSO_PADRAO[p],...((cfg("acessos").perfis||{})[p]||{})});
const pode=a=>adm()||!!acessoDe(eu().papel)?.[a];
/* exclusão em dois toques */
function confirma(chave){if(S.arma===chave){S.arma="";return true}S.arma=chave;toast("Toque de novo para confirmar a exclusão");clearTimeout(confirma.t);confirma.t=setTimeout(()=>S.arma="",4000);return false}

/* ───────── campos com busca ───────── */
const semAc=t=>String(t||"").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
const casa=(texto,q)=>semAc(q).split(/\s+/).every(p=>semAc(texto).includes(p));
const combo=(tipo,valor,ph,rotulo,off)=>`<div class="combo"><label>${rotulo}<input data-combo="${tipo}" value="${esc(valor)}" placeholder="${ph}" autocomplete="off" role="combobox" aria-expanded="false" ${off?"disabled":""}></label><div class="ops" role="listbox" hidden></div></div>`;
const comboCli=v=>combo("cli",v?cli(v).nome:"","Digite o nome, cidade ou telefone","Cliente");
function opcoes(inp){
 const tipo=inp.dataset.combo,q=inp.value.trim(),box=inp.closest(".combo").querySelector(".ops");
 const bt=(v,t,sub,cls="")=>`<button type="button" role="option" class="${cls}" data-op="${esc(v)}"><span>${t}</span>${sub?`<small class="mu">${sub}</small>`:""}</button>`;
 let h="";
 if(tipo==="cli"){
  const sel=D.obj.cli&&cli(D.obj.cli).nome===inp.value, L=all("cli").filter(c=>sel||!q||casa(c.nome+" "+c.cidade+" "+c.tel,q)).sort((a,b)=>a.nome.localeCompare(b.nome));
  h=L.slice(0,30).map(c=>bt(c.id,esc(c.nome),esc([c.cidade,c.tel].filter(Boolean).join(" · ")))).join("")+(q&&!sel?(()=>{const ja=new Set(all("cli").map(c=>semAc(c.nome)));return BASE.filter(c=>!ja.has(semAc(c.nome))&&casa(c.nome+" "+c.cidade+" "+c.tel,q)).slice(0,15).map(c=>bt(c.id,esc(c.nome),esc(["base Negócios",c.cidade].filter(Boolean).join(" · ")))).join("")})():"")+bt("__novo",q&&!sel?`+ Cadastrar “${esc(q)}” como cliente novo`:"+ Cadastrar cliente novo","","novo");
 }else{
  const cats=tipo==="mat"?["mat"]:["serv","gar","mat"],nome={serv:"serviço",gar:"garantia",mat:"material"};
  const L=all("preco").filter(p=>cats.includes(p.cat)&&(!q||casa(p.n+" "+p.grupo+" "+nome[p.cat],q)));
  h=L.slice(0,40).map(p=>bt(p.id,esc(p.n),`${nome[p.cat]} · ${p.p?brl(p.p)+"/"+esc(p.u):"sem cobrança"}`)).join("")
   +bt("__avulso",q?`+ Incluir “${esc(q)}” só neste ${tipo==="mat"?"serviço":"orçamento"}`:"+ Incluir outro item","","novo")
   +(q&&pode("aprovar")?bt("__catalogo",`+ Incluir “${esc(q)}” e salvar no catálogo`,"","novo"):"");
 }
 box.innerHTML=h;box.hidden=false;inp.setAttribute("aria-expanded","true");
}
function fechaOps(menos){document.querySelectorAll(".combo").forEach(c=>{if(c!==menos){c.querySelector(".ops").hidden=true;c.querySelector("input").setAttribute("aria-expanded","false")}})}
function escolhe(inp,v){
 const tipo=inp.dataset.combo,q=inp.value.trim();
 if(tipo==="cli"){
  if(v==="__novo"){const volta=D;novoCli(volta);D.obj.nome=volta.obj.cli?"":q;desenha();return}
  if(v.startsWith("neg:")){const b=BASE.find(x=>x.id===v);if(!b)return;const id=uid();save("cli",{id,nome:b.nome,tel:b.tel,cidade:b.cidade,end:"",tipo:"Residencial",kwp:0,instalado:"",lat:b.lat,lng:b.lng,negocio:v.slice(4)});v=id}
  D.obj.cli=v;desenha();return;
 }
 let p;
 if(v==="__avulso")p={n:q,u:"UN",p:0,cat:tipo==="mat"?"mat":"serv"};
 else if(v==="__catalogo"){p={id:uid(),cat:tipo==="mat"?"mat":"serv",grupo:tipo==="mat"?"Outros materiais":"Serviços",n:q,u:"UN",p:0};save("preco",p);toast("Salvo no catálogo. Defina o preço em Configurações.")}
 else p=get("preco",v);
 const item={n:p.n,u:p.u,q:1,p:p.p,t:p.cat};
 if(tipo==="mat"){D.obj.matExec=[...(D.obj.matExec||[]),item];salvaOS()}else D.obj.itens.push(item);
 desenha();
}
document.addEventListener("focusin",e=>{if(D&&e.target.dataset?.combo){fechaOps(e.target.closest(".combo"));e.target.select();opcoes(e.target)}});
document.addEventListener("input",e=>{const t=e.target;if(D&&t.dataset.combo){if(t.dataset.combo==="cli")D.obj.cli="";opcoes(t)}});
document.addEventListener("click",e=>{
 const op=e.target.closest?.("[data-op]");
 if(op){e.preventDefault();escolhe(op.closest(".combo").querySelector("input"),op.dataset.op);return}
 const c=e.target.closest?.(".combo");fechaOps(c);
 if(D&&c&&e.target.dataset.combo&&c.querySelector(".ops").hidden)opcoes(e.target);
});
document.addEventListener("keydown",e=>{
 const c=e.target.closest?.(".combo");if(!c||!D)return;
 const box=c.querySelector(".ops"),L=[...box.querySelectorAll("button")];let i=L.findIndex(b=>b.classList.contains("sel"));
 if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();i=(i+(e.key==="ArrowDown"?1:-1)+L.length)%L.length;L.forEach((b,n)=>b.classList.toggle("sel",n===i));L[i]?.scrollIntoView({block:"nearest"})}
 else if(e.key==="Enter"){e.preventDefault();const b=L[i]||L[0];if(b&&!box.hidden)b.click()}
 else if(e.key==="Escape"&&!box.hidden){e.stopImmediatePropagation();fechaOps()}
 else if(e.key==="Tab")fechaOps();
},true);

/* ───────── anexos: fotos, áudios e arquivos ───────── */
const IMG_OK=/^data:image\/(jpeg|png|webp|gif);base64,/, SOM_OK=/^data:(audio|video)\/[\w.+-]+(;codecs=[\w.,"-]+)?;base64,/;
const PEDACO=1e9, LIMITE=10*1024*1024;
function junta(lista){
 const g={};lista.filter(f=>f.fase==="anexo").forEach(f=>(g[f.grupo||f.id]=g[f.grupo||f.id]||[]).push(f));
 return Object.entries(g).filter(([,p])=>p.length===(p[0].de||1)).map(([id,p])=>({...p[0],id,data:p.sort((a,b)=>(a.parte||0)-(b.parte||0)).map(x=>x.data).join(""),partes:p})).sort((a,b)=>a.ts.localeCompare(b.ts));
}
const emPedacos=a=>{const n=Math.ceil(a.data.length/PEDACO);if(n<=1)return[a];return Array.from({length:n},(_,i)=>({...a,id:a.id+"-"+i,grupo:a.id,parte:i,de:n,data:a.data.slice(i*PEDACO,(i+1)*PEDACO)}))};
const lerArquivo=f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
async function anexar(files){
 const alvo=D;
 for(const f of files){
  try{
   let data,tipo;
   if(/^image\/(jpe?g|png|webp|heic|heif|gif|bmp)/.test(f.type)){data=await reduz(f);tipo="image"}
   else{if(f.size>LIMITE){toast(`“${f.name}” passa de 10 MB e não foi anexado`);continue}data=await lerArquivo(f);tipo=/^audio\//.test(f.type)||/\.(m4a|mp3|ogg|opus|wav|amr|aac)$/i.test(f.name)?"audio":"arquivo"}
   const partes=emPedacos({id:uid(),os:alvo.obj.id,fase:"anexo",tipo,nome:f.name||tipo,data,ts:new Date().toISOString()});
   alvo.fotos=[...(alvo.fotos||[]),...partes];
   if(alvo.novo)alvo.pend=[...(alvo.pend||[]),...partes];else partes.forEach(saveFoto);
  }catch(e){toast("Não consegui ler esse arquivo")}
 }
 if(D===alvo)desenha();
}
let GRAV=null;
async function gravar(){
 if(GRAV){GRAV.stop();return}
 const alvo=D;
 try{
  const st=await navigator.mediaDevices.getUserMedia({audio:true}),m=new MediaRecorder(st,{audioBitsPerSecond:24000}),pedacos=[];
  m.ondataavailable=e=>pedacos.push(e.data);
  m.onstop=()=>{st.getTracks().forEach(t=>t.stop());GRAV=null;if(D!==alvo)return;const tipo=m.mimeType||"audio/webm";anexar([new File(pedacos,"audio "+new Date().toLocaleTimeString("pt-BR").replace(/:/g,"h",1).slice(0,5)+(tipo.includes("mp4")?".m4a":".webm"),{type:tipo.split(";")[0]})])};
  m.start();GRAV=m;desenha();setTimeout(()=>{if(GRAV===m)m.stop()},5*60*1000);
 }catch(e){toast("Microfone indisponível. Grave no gravador do celular e use “Galeria / arquivos”.")}
}
function secaoAnexos(o,editar){
 const A_=D.fotos?junta(D.fotos):null;
 const entrada=(rotulo,attr)=>`<label class="btn s" style="display:inline-block;color:var(--ink);cursor:pointer">${rotulo}<input type="file" data-anexo ${attr} hidden></label>`;
 return `<div class="sec"><h2>Fotos, áudios e anexos</h2>${editar?`<div class="row">${entrada("📷 Tirar foto",'accept="image/*" capture="environment"')}<button type="button" class="btn s ${GRAV?"d":""}" data-a="gravar">${GRAV?"■ Parar gravação":"🎙 Gravar áudio"}</button>${entrada("📎 Galeria / arquivos",'multiple accept="image/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv"')}</div>`:""}
 ${!A_?'<small class="mu">carregando…</small>':A_.length?`<div class="ths">${A_.filter(a=>a.tipo==="image"&&IMG_OK.test(a.data)).map(a=>`<div class="th"><img src="${esc(a.data)}" alt="${esc(a.nome)}">${editar?`<button type="button" data-a="adel" data-id="${esc(a.id)}" aria-label="Excluir anexo">✕</button>`:""}</div>`).join("")}</div>${A_.filter(a=>a.tipo!=="image").map(a=>`<div class="row">${a.tipo==="audio"&&SOM_OK.test(a.data)?`<audio controls src="${esc(a.data)}" style="flex:1;min-width:180px;height:36px"></audio>`:`<span style="flex:1;min-width:140px;overflow-wrap:anywhere">📄 ${esc(a.nome)}</span>`}<button type="button" class="btn s" data-a="abaixar" data-id="${esc(a.id)}">Baixar</button>${editar?`<button type="button" class="btn s d" data-a="adel" data-id="${esc(a.id)}">Excluir</button>`:""}</div>`).join("")}`:'<small class="mu">nenhum anexo</small>'}</div>`;
}
async function baixarAnexo(a){
 try{
  const b=atob(a.data.split(",").pop()),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
  const blob=new Blob([u]);let nome=a.nome;if(!/\.\w{2,5}$/.test(nome))nome+=a.tipo==="image"?".jpg":a.tipo==="audio"?".m4a":".txt";
  {const l=document.createElement("a");l.href=URL.createObjectURL(blob);l.download=nome;l.click();setTimeout(()=>URL.revokeObjectURL(l.href),5000)}
 }catch(e){if(e?.code!=="declined")toast("Não consegui baixar esse tipo de arquivo aqui")}
}

/* ───────── local do serviço: endereço, GPS, toque no mapa ou Google Maps ───────── */
/* o local do orçamento vale; sem ele, vale o do cadastro do cliente */
const localDe=o=>{const c=cli(o.cli);return comLocal(o)?{...c,lat:+o.lat,lng:+o.lng,end:o.end||c.end}:{...c,end:o.end||c.end}};
const cidadeDe=obj=>String((D.tipo==="cli"?obj.cidade:cli(obj.cli).cidade)||"").replace(/\s*\(.*?\)\s*/g,"").trim();
const consulta=obj=>[obj.end,cidadeDe(obj)].filter(Boolean).join(", ");
const textoLocal=obj=>{
 if(comLocal(obj))return `📍 <b>${(+obj.lat).toFixed(6)}, ${(+obj.lng).toFixed(6)}</b> · <a target="_blank" rel="noopener" href="${rotaURL(obj)}">traçar rota</a>`;
 const c=D.tipo!=="cli"&&obj.cli?cli(obj.cli):null;
 return c&&comLocal(c)?`📍 usando o local do cadastro do cliente · <a target="_blank" rel="noopener" href="${rotaURL(c)}">traçar rota</a>`:'<span class="mu">Local ainda não marcado.</span>';
};
function urlGoogle(obj){
 const c=D.tipo!=="cli"&&obj.cli?cli(obj.cli):null;
 const q=comLocal(obj)?`${obj.lat},${obj.lng}`:consulta(obj)||(c&&comLocal(c)?`${c.lat},${c.lng}`:"Ibirubá RS");
 return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q);
}
function blocoLocal(obj,editar){
 return `<div class="sec"><h2>Local do serviço</h2>
 <label>Endereço ou referência<input data-d="end" value="${esc(obj.end||"")}" placeholder="Rua e número, ou linha / localidade" ${editar?"":"disabled"}></label>
 <div id="localtxt">${textoLocal(obj)}</div>
 ${editar?`<div class="acoes2"><button type="button" class="btn" data-a="lbusca">🔎 Buscar endereço</button><button type="button" class="btn" data-a="gps">📡 Estou no local</button><button type="button" class="btn" data-a="lmapa">🗺️ ${D.pick?"Fechar mapa":"Escolher no mapa"}</button><a class="btn" id="lgoogle" target="_blank" rel="noopener" href="${esc(urlGoogle(obj))}">↗ Abrir Google Maps</a></div>
 ${D.achados?`<div class="ops">${D.achados.map((a,i)=>`<button type="button" data-a="lachado" data-v="${i}"><span>${esc(a.display_name)}</span></button>`).join("")}</div>`:""}
 ${D.pick?'<div id="lpick"></div><small class="mu">Toque no ponto exato do serviço. Dá para arrastar o marcador.</small>':""}
 <div class="row" style="flex-wrap:nowrap"><input data-coord style="flex:1" placeholder="Cole a coordenada copiada do Google Maps" aria-label="Coordenada ou link do Google Maps"><button type="button" class="btn" data-a="lcolar">📋 Colar</button></div>
 <small class="mu">No Google Maps: segure o dedo no local (no computador, clique com o botão direito) e copie os números.</small>
 ${comLocal(obj)?'<button type="button" class="btn s d" data-a="llimpa" style="justify-self:start">Remover local marcado</button>':""}`:""}</div>`;
}
let PICK=null;
const pino=()=>L.divIcon({className:"pino",iconSize:[30,40],iconAnchor:[15,38],html:'<svg viewBox="0 0 30 40" width="30" height="40"><path d="M15 39C15 39 2 23 2 14a13 13 0 0 1 26 0c0 9-13 25-13 25Z" fill="#e5484d" stroke="#fff" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#fff"/></svg>'});
function mapaPicker(){
 if(PICK){PICK.remove();PICK=null}
 const el=$("#lpick");if(!el||!window.L)return;
 const alvo=D,o=D.obj,c=D.tipo!=="cli"&&o.cli?cli(o.cli):null;
 PICK=L.map(el);
 const sat=L.layerGroup([L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Esri"}),L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",{maxZoom:19})]);
 const ruas=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"© OpenStreetMap"});
 (alvo.camada==="sat"?sat:ruas).addTo(PICK);
 L.control.layers({"Ruas":ruas,"Satélite":sat}).addTo(PICK);
 PICK.on("baselayerchange",e=>alvo.camada=e.name==="Satélite"?"sat":"ruas");
 let m=null;
 const marcar=(ll,centra)=>{o.lat=+ll.lat.toFixed(7);o.lng=+ll.lng.toFixed(7);if(m)m.setLatLng(ll);else{m=L.marker(ll,{icon:pino(),draggable:true}).addTo(PICK);m.on("dragend",()=>marcar(m.getLatLng()))}
  $("#localtxt").innerHTML=textoLocal(o);$("#lgoogle").href=urlGoogle(o)};
 if(comLocal(o)){m=L.marker([+o.lat,+o.lng],{icon:pino(),draggable:true}).addTo(PICK);m.on("dragend",()=>marcar(m.getLatLng()))}
 const vista=alvo.vista||(comLocal(o)?[[+o.lat,+o.lng],17]:c&&comLocal(c)?[[+c.lat,+c.lng],15]:[[-28.627,-53.09],12]);
 PICK.setView(vista[0],vista[1]);
 PICK.on("click",e=>marcar(e.latlng));
 PICK.on("moveend",()=>alvo.vista=[PICK.getCenter(),PICK.getZoom()]);
 setTimeout(()=>PICK&&PICK.invalidateSize(),60);
}
function fixaLocal(lat,lng){D.obj.lat=+(+lat).toFixed(7);D.obj.lng=+(+lng).toFixed(7);D.vista=null;D.achados=null;D.pick=true;desenha()}
function lerCoord(txt){
 const m=String(txt).match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||String(txt).match(/(-?\d{1,2}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
 if(m&&Math.abs(m[1])<=90&&Math.abs(m[2])<=180){fixaLocal(m[1],m[2]);toast("Local marcado. Confira no mapa e salve.");return}
 toast(/goo\.gl|maps\.app/.test(txt)?"Link curto não traz a posição. No Google Maps, segure no local e copie os números.":"Não achei a coordenada no texto colado.");
}
async function geocode(q){
 const r=await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=br&q="+encodeURIComponent(q),{signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw new Error(r.status);return r.json();
}
async function buscaEndereco(){
 const alvo=D,q=consulta(D.obj);if(!q){toast("Digite o endereço, ou escolha o cliente");return}
 toast("Procurando o endereço…");
 try{
  const a=await geocode(q);if(D!==alvo)return;
  if(a.length){D.achados=a;desenha();$("#toast").hidden=true;return}
  const cid=cidadeDe(D.obj),b=cid?await geocode(cid):[];if(D!==alvo)return;
  if(b.length)D.vista=[[+b[0].lat,+b[0].lon],13];
  D.pick=true;desenha();toast("Endereço não encontrado. Aproxime no mapa e toque no local.");
 }catch(e){toast("A busca de endereço precisa de internet")}
}

/* ───────── mapa ───────── */
const MST=[["aguardando","Aguardando agenda","var(--m1)"],["agendado","Agendado","var(--m2)"],["execucao","Em execução","var(--m3)"],["concluido","Realizado","var(--m4)"]];
const stMapa=o=>o.status==="concluido"?"concluido":o.status==="execucao"?"execucao":o.data?"agendado":"aguardando";
const marca=(x,y,tipo,cor,feito,atr,extra="")=>`<g ${extra}>${tipo==="solar"?`<path d="M${x} ${y-11}L${x+11} ${y}L${x} ${y+11}L${x-11} ${y}Z"`:`<circle cx="${x}" cy="${y}" r="9"`} fill="${cor}" stroke="${atr?"var(--bad)":"var(--panel)"}" stroke-width="${atr?3.5:2}"/>${feito?`<path d="M${x-4} ${y}l3 3l5-6" fill="none" stroke="#fff" stroke-width="2"/>`:""}</g>`;
const icone=(tipo,cor,feito)=>`<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">${marca(12,12,tipo,cor,feito,false)}</svg>`;
function pontosMapa(){
 const ini=S.mapaPer==="mes"?MES+"-01":S.mapaPer==="3m"?mesAdd(MES,-2)+"-01":"";
 return all("orc").filter(o=>ativo(o)&&(!S.mapaTipo||o.un===S.mapaTipo)&&(!S.mapaEq||o.equipe===S.mapaEq)&&(o.status!=="concluido"||o.concluidoEm>=ini));
}
const comLocal=c=>c.lat!=null&&c.lng!=null&&isFinite(+c.lat)&&isFinite(+c.lng);
/* roteiro: começa no ponto mais a oeste e segue sempre para o vizinho mais próximo */
function roteiro(){
 const v=new Map();pontosMapa().filter(o=>!S.mapaOff[stMapa(o)]&&o.status!=="concluido").forEach(o=>{const c=localDe(o);if(comLocal(c))v.set(c.lat+","+c.lng,c)});
 const resto=[...v.values()].sort((a,b)=>a.lng-b.lng);if(!resto.length)return null;
 const rota=[resto.shift()];
 while(resto.length&&rota.length<10){const u=rota.at(-1);resto.sort((a,b)=>Math.hypot(a.lat-u.lat,a.lng-u.lng)-Math.hypot(b.lat-u.lat,b.lng-u.lng));rota.push(resto.shift())}
 const p=c=>(+c.lat).toFixed(6)+","+(+c.lng).toFixed(6);
 return{n:rota.length,sobra:resto.length,url:`https://www.google.com/maps/dir/?api=1&destination=${p(rota.at(-1))}`+(rota.length>1?`&waypoints=${rota.slice(0,-1).map(p).join("%7C")}`:"")};
}

/* ───────── eventos ───────── */
document.addEventListener("click",e=>{
 if(e.target.closest("a[href]"))return;
 const el=e.target.closest("[data-a]");if(!el||el.disabled)return;
 $("#tip").hidden=true;e.preventDefault();A[el.dataset.a]?.(el.dataset.v,el.dataset.id);
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&D)fechar();if((e.key==="Enter")&&e.target.matches("div.card[data-a]"))e.target.click()});
document.addEventListener("input",e=>{
 const t=e.target;
 if(t.dataset.f==="busca"||t.dataset.f==="buscaPreco"){S[t.dataset.f]=t.value;const tmp=document.createElement("div");tmp.innerHTML=VIEW[rota()]();const n=tmp.querySelector("#lista"),o=$("#lista");if(n&&o)o.innerHTML=n.innerHTML;return}
 if(!D)return;
 if(t.dataset.d)D.obj[t.dataset.d]=t.value;
 if(t.dataset.d==="end"&&$("#lgoogle"))$("#lgoogle").href=urlGoogle(D.obj);
 if(t.dataset.it!==undefined){const i=D.obj.itens[+t.dataset.it];i[t.dataset.k]=["n","u"].includes(t.dataset.k)?t.value:+t.value||0;$(`[data-tot="${t.dataset.it}"]`).textContent=brl(i.q*i.p)}
 if((t.dataset.it!==undefined||t.dataset.d==="desc")&&$("#tot"))$("#tot").textContent=brl(total(D.obj));
});
document.addEventListener("change",async e=>{
 const t=e.target,d=t.dataset;
 if(d.f&&d.f!=="busca"&&d.f!=="buscaPreco"){S[d.f]=d.f==="ano"?+t.value:t.value;render();return}
 if(d.meta){const c=clone(cfg("metas")),a=String(S.ano);c.metas[a]=c.metas[a]||{};const l=c.metas[a][d.meta]||Array(12).fill(0);l[+d.i]=+t.value||0;c.metas[a][d.meta]=l;save("cfg",c);t.blur();render();return}
 if(d.p){const p=clone(get("preco",d.p));p[d.k]=d.k==="p"?+t.value||0:t.value;save("preco",p);return}
 if(d.srv){const id=d.srv,v=t.value;
  if(!online()){toast("Mudar acesso precisa de internet");render();return}
  const r=v?await sb.from("srv_acesso").upsert({user_id:id,papel:v}):await sb.from("srv_acesso").delete().eq("user_id",id);
  if(r.error)toast("Não consegui mudar o acesso");else{if(v)ACESSOS[id]=v;else delete ACESSOS[id];toast("Acesso atualizado")}render();return}
 if(d.eqn){const q=clone(get("eq",d.eqn));q.nome=t.value;save("eq",q);return}
 if(d.eqm){const q=clone(get("eq",d.eqm));q.membros=t.checked?[...q.membros,t.value]:q.membros.filter(x=>x!==t.value);save("eq",q);return}
 if(d.ac){const c=clone(cfg("acessos")),p=d.ac,a=clone(acessoDe(p));if(d.tp==="tela")a.telas=t.checked?[...new Set([...a.telas,d.k])]:a.telas.filter(x=>x!==d.k);else a[d.k]=t.checked;c.perfis={...(c.perfis||{}),[p]:a};save("cfg",c);render();return}
 if(d.imp!==undefined){importar(t.files[0]);t.value="";return}
 if(d.anexo!==undefined&&D){const f=[...t.files];t.value="";anexar(f);return}
 if(!D)return;
 if(d.add!==undefined&&t.value){const p=t.value==="livre"?{n:"",u:"UN",p:0,cat:"serv"}:get("preco",t.value);D.obj.itens.push({n:p.n,u:p.u,q:1,p:p.p,t:p.cat});desenha();return}
 if(D.tipo==="os"){
  if(d.mxadd!==undefined&&t.value){const p=t.value==="livre"?{n:"",u:"UN",p:0}:get("preco",t.value);D.obj.matExec=[...(D.obj.matExec||[]),{n:p.n,u:p.u,q:1,p:p.p,t:"mat"}];salvaOS();desenha();return}
  if(d.mx!==undefined){D.obj.matExec=D.obj.matExec.map((m,n)=>n===+d.mx?{...m,[d.k]:d.k==="q"?+t.value||0:t.value}:m);salvaOS();return}
  if(d.chk!==undefined){const c=Array.from({length:CHECK[D.obj.un].length},(_,i)=>!!D.obj.check[i]);c[+d.chk]=t.checked;D.obj.check=c;salvaOS()}
  if(d.d==="relato"||d.d==="assinNome")salvaOS();
  if(d.foto){const alvo=D,fase=d.foto;for(const file of t.files){try{const f={id:uid(),os:alvo.obj.id,fase,data:await reduz(file),ts:new Date().toISOString()};saveFoto(f);(alvo.fotos=alvo.fotos||[]).push(f)}catch(err){toast("Não consegui ler essa imagem")}}if(D===alvo)desenha()}
 }
 if(d.coord!==undefined&&t.value.trim())lerCoord(t.value);
});
function reduz(file){return new Promise((ok,no)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{let max=1100,q=.65,out;do{const k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement("canvas");c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);c.getContext("2d").drawImage(i,0,0,c.width,c.height);out=c.toDataURL("image/jpeg",q);max*=.8;q-=.05}while(out.length>190000&&max>300);URL.revokeObjectURL(u);ok(out)};i.onerror=no;i.src=u})}
async function importar(file){
 if(!file)return;const buf=await file.arrayBuffer();let tx=new TextDecoder("utf-8").decode(buf);if(tx.includes(String.fromCharCode(65533)))tx=new TextDecoder("windows-1252").decode(buf);
 const L=tx.replace(/^\uFEFF/,"").split(/\r?\n/).filter(x=>x.trim());if(L.length<2){toast("Arquivo vazio");return}
 const sep=L[0].includes(";")?";":",";const col=l=>{const r=[];let c="",q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===sep&&!q){r.push(c);c=""}else c+=ch}r.push(c);return r.map(x=>x.trim())};
 const h=col(L[0]).map(x=>x.toLowerCase().normalize("NFD").replace(/[^a-z]/g,""));const i=n=>h.findIndex(x=>x.startsWith(n));
 if(i("nome")<0){toast("O cabeçalho precisa ter a coluna nome");return}
 const ja=new Set(all("cli").map(c=>(c.nome+"|"+c.cidade).toLowerCase()));let n=0;
 for(const l of L.slice(1,501)){const c=col(l),v=k=>i(k)>=0?c[i(k)]||"":"";const nome=v("nome"),cidade=v("cidade");if(!nome||ja.has((nome+"|"+cidade).toLowerCase()))continue;
  const la=parseFloat(v("lat").replace(",",".")),lo=parseFloat((v("long")||v("lng")).replace(",","."));
  save("cli",{id:uid(),nome,tel:v("tel"),cidade,end:v("end"),tipo:"Residencial",kwp:0,instalado:"",lat:isFinite(la)?la:null,lng:isFinite(lo)?lo:null});n++}
 toast(n+" clientes importados"+(L.length>501?" (limite de 500 por vez)":""));render();
}
function assinatura(c){
 const g=c.getContext("2d");g.lineWidth=2.5;g.lineCap="round";g.strokeStyle="#0b141d";let on=false;
 const pt=e=>{const r=c.getBoundingClientRect();return[(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]};
 c.onpointerdown=e=>{on=true;c.setPointerCapture(e.pointerId);g.beginPath();g.moveTo(...pt(e))};
 c.onpointermove=e=>{if(on){g.lineTo(...pt(e));g.stroke();c.dataset.ink="1"}};
 c.onpointerup=c.onpointercancel=()=>on=false;
}
/* arrastar (computador) */
let arrasta=null;
document.addEventListener("dragstart",e=>{const c=e.target.closest?.("[data-drag]");if(c){arrasta=c.dataset.drag;e.dataTransfer.setData("text/plain",arrasta)}});
document.addEventListener("dragover",e=>{const z=e.target.closest?.("[data-drop]");if(z&&arrasta){e.preventDefault();z.classList.add("over")}});
document.addEventListener("dragleave",e=>e.target.closest?.("[data-drop]")?.classList.remove("over"));
document.addEventListener("dragend",()=>arrasta=null);
document.addEventListener("drop",e=>{
 const z=e.target.closest?.("[data-drop]");if(!z||!arrasta)return;e.preventDefault();const id=arrasta,v=z.dataset.v;arrasta=null;
 if(z.dataset.drop==="lead"){const l=get("lead",id);if(l){save("lead",{...clone(l),etapa:v});render()}return}
 const o=get("orc",id);if(!o)return;const n=clone(o);
 if(z.dataset.drop==="os"){if(v==="concluido"||o.status==="concluido"){toast("Concluir é pela OS: horário e assinatura");return}n.etapa=v;n.status=v==="execucao"?"execucao":"aprovado";save("orc",n);render();return}
 if(o.status==="concluido")return;n.data=v;if(z.dataset.eq)n.equipe=z.dataset.eq;
 if(!n.equipe){abrir("agendar",n);return}if(n.status==="aprovado")n.etapa="agendado";save("orc",n);render();
});
document.addEventListener("pointermove",e=>{const t=e.target.closest?.("[data-tip]"),tip=$("#tip");if(!t){tip.hidden=true;return}tip.textContent=t.dataset.tip;tip.hidden=false;tip.style.left=Math.min(e.clientX+12,innerWidth-tip.offsetWidth-8)+"px";tip.style.top=Math.max(8,e.clientY-tip.offsetHeight-10)+"px"});
setInterval(()=>{const c=$("#clock");if(!c||!D)return;const o=D.obj,ab=aberta(o);const ms=horas(o)*36e5+(ab?Date.now()-new Date(ab.ini):0);c.textContent=[ms/36e5,ms/6e4%60,ms/1e3%60].map(x=>pad(Math.floor(x))).join(":")},500);
addEventListener("hashchange",()=>{S.busca="";if(D){D=null;$("#drawer").hidden=true}render();scrollTo(0,0)});
render();boot();
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw-servicos.js",{scope:"./servicos.html"}).catch(()=>{});
})();
