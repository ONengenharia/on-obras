// Recursos presentes em todas as telas internas: chat geral da equipe e alerta de lembretes.
(async function () {
  if (!window.DB) return;
  if (new URLSearchParams(location.search).get("t")) return; // link do cliente: nada disso aparece
  const sb = DB.sb;
  const sess = await DB.sessao();
  if (!sess) return;
  const eu = sess.user.id;
  const perfil = await DB.meuPerfil();
  if (!perfil || perfil.papel === "pendente") return;

  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const PAL = ["#2f6f9f", "#6a4fb3", "#00897b", "#c2185b", "#d18b16", "#5d6b78", "#1f8a4c", "#8c6d1f", "#1565c0", "#ad1457"];
  const corDe = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PAL[h % PAL.length]; };
  const sigla = n => String(n || "?").trim().split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0].toUpperCase()).join("") || "?";
  const fdt = d => new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

  const css = document.createElement("style");
  css.textContent = `
  .gc-fab{position:fixed;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:1200;width:56px;height:56px;border-radius:50%;border:0;background:#1e2f40;color:#fff;font-size:24px;box-shadow:0 6px 20px rgba(0,0,0,.35);cursor:pointer;display:grid;place-items:center}
  .gc-fab:hover{background:#2b4157}
  .gc-dot{position:absolute;top:-2px;right:-2px;min-width:22px;height:22px;border-radius:11px;background:#d32f2f;color:#fff;font:700 12px/22px Montserrat,system-ui,sans-serif;padding:0 6px;box-shadow:0 0 0 3px #fff;animation:gcPisca 1s infinite}
  @keyframes gcPisca{50%{transform:scale(1.18);background:#ff5252}}
  @media (prefers-reduced-motion:reduce){.gc-dot{animation:none}}
  .gc-win{position:fixed;right:calc(18px + env(safe-area-inset-right,0px));bottom:calc(86px + env(safe-area-inset-bottom,0px));z-index:1200;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 120px));background:var(--panel,#fff);color:var(--ink,#1e2f40);border:1px solid var(--line,#d6e1ea);border-radius:14px;box-shadow:0 14px 40px rgba(0,0,0,.3);display:flex;flex-direction:column;overflow:hidden;font-family:Montserrat,system-ui,sans-serif}
  .gc-top{background:#1e2f40;color:#e8f1f9;padding:10px 12px;display:flex;gap:8px;align-items:center}
  .gc-top b{flex:1;font-size:14px}.gc-top button{background:none;border:0;color:#cfe0ee;font-size:18px;cursor:pointer}
  .gc-top select{background:#2b4157;color:#e8f1f9;border:1px solid #3b5670;border-radius:7px;padding:5px 6px;font:inherit;font-size:12.5px;max-width:190px}
  .gc-list{flex:1;overflow-y:auto;overflow-x:hidden;padding:10px;display:grid;gap:8px;align-content:start;background:var(--bg,#eef2f6)}
  .gc-m{display:grid;grid-template-columns:28px minmax(0,1fr);gap:7px}.gc-m .av{width:28px;height:28px;border-radius:50%;color:#fff;display:grid;place-items:center;font-size:10px;font-weight:700}
  .gc-m .b{background:var(--panel,#fff);border:1px solid var(--line,#d6e1ea);border-radius:10px;padding:6px 9px;font-size:13px;line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
  .gc-m .b small{display:block;font-size:10.5px;color:var(--muted,#5a6f83)}.gc-m .b small b{color:var(--ink,#1e2f40)}
  .gc-m.eu .b{background:var(--accent-soft,#e8f1f9);border-color:transparent}
  .gc-m{position:relative}.gc-m .b{min-width:0;max-width:100%}.gc-list{overflow-x:hidden}.gc-m .rp{position:absolute;top:2px;right:4px;opacity:0;background:var(--panel,#fff);border:1px solid var(--line,#d6e1ea);border-radius:6px;font-size:11px;padding:1px 6px;cursor:pointer;color:inherit}.gc-m:hover .rp{opacity:1}
  .gc-q{display:block;max-width:100%;box-sizing:border-box;border-left:3px solid var(--accent,#2f6f9f);background:rgba(98,168,220,.12);border-radius:5px;padding:3px 7px;margin:2px 0 4px;font-size:11.5px;opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
  .gc-comp .gc-resp button{background:none;color:inherit;padding:0 4px}.gc-resp{flex-basis:100%;display:flex;gap:6px;align-items:center;font-size:12px;border-left:3px solid var(--accent,#2f6f9f);padding:3px 8px;margin-bottom:4px;background:rgba(98,168,220,.12);border-radius:5px;grid-column:1/-1}.gc-resp span{flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gc-resp button{background:none;border:0;color:inherit;cursor:pointer}
  .gc-busca{display:flex;gap:6px;padding:6px 8px;border-bottom:1px solid var(--line,#d6e1ea)}.gc-busca input{flex:1;border:1px solid var(--line,#d6e1ea);border-radius:7px;padding:5px 8px;font:inherit;font-size:13px;background:transparent;color:inherit}.gc-busca button{background:none;border:0;color:inherit;cursor:pointer}
  .gc-m mark{background:#ffe600;color:#222;border-radius:2px}.gc-m.flash .b{outline:2px solid #e0a800}
  @keyframes gcTreme{0%,100%{transform:translate(0,0)}10%{transform:translate(-9px,4px)}20%{transform:translate(8px,-5px)}30%{transform:translate(-7px,-3px)}40%{transform:translate(9px,5px)}50%{transform:translate(-6px,3px)}60%{transform:translate(7px,-4px)}70%{transform:translate(-5px,2px)}80%{transform:translate(4px,-2px)}90%{transform:translate(-2px,1px)}}
  html.gc-treme body{animation:gcTreme .6s ease-in-out}
  .gc-m .men{color:var(--accent,#2f6f9f);font-weight:700}
  .gc-comp{display:flex;flex-wrap:wrap;gap:6px;padding:8px;border-top:1px solid var(--line,#d6e1ea);position:relative}
  .gc-fila{flex-basis:100%;display:flex;flex-wrap:wrap;gap:4px;font-size:12px}.gc-fila:empty{display:none}.gc-fila span{background:#e3eef8;color:#1e2f40;border-radius:6px;padding:2px 4px 2px 8px}.gc-comp .gc-fila button{background:transparent;color:inherit;padding:0 4px}
  .gc-anx{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}.gc-anx img{max-width:200px;max-height:150px;border-radius:8px;display:block}.gc-f{color:inherit}
  .gc-comp textarea{flex:1;resize:none;height:42px;border:1px solid var(--line,#d6e1ea);border-radius:8px;padding:8px;font:inherit;font-size:13px;background:var(--bg,#eef2f6);color:inherit}
  .gc-comp button{border:0;border-radius:8px;background:#2f6f9f;color:#fff;font-weight:600;padding:0 14px;cursor:pointer}
  .gc-ment{position:absolute;left:8px;bottom:calc(100% + 4px);width:calc(100% - 16px);background:var(--panel,#fff);border:1px solid var(--line,#d6e1ea);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.2);padding:4px;display:grid;gap:2px;max-height:220px;overflow:auto}
  .gc-win{width:min(820px,calc(100vw - 24px))!important;height:min(820px,calc(100vh - 110px))!important}.gc-main{min-width:0}
  .gc-body{flex:1;display:flex;min-height:0}
  .gc-main{flex:1;display:flex;flex-direction:column;min-width:0}
  .gc-chans{width:170px;flex:none;overflow-y:auto;background:#26394c;display:flex;flex-direction:column;gap:2px;padding:6px}
  .gc-ch{display:flex;align-items:center;gap:8px;border:0;background:none;color:#e8f1f9;border-radius:8px;padding:7px 8px;font:600 12.5px Montserrat,system-ui,sans-serif;cursor:pointer;text-align:left;width:100%}
  .gc-ch:hover{background:#2b4157}
  .gc-ch.on{background:#e8f1f9;color:#1e2f40}
  .gc-ch .av{width:26px;height:26px;flex:none;border-radius:50%;color:#fff;display:grid;place-items:center;font-size:10px;font-weight:700}
  .gc-ch span.nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .gc-ch.nl span.nm{font-weight:800}
  .gc-ch i{font-style:normal;margin-left:auto;background:#d32f2f;color:#fff;border-radius:9px;padding:0 6px;font-size:10.5px;animation:gcPisca 1s infinite}
  .gc-ch i.men{background:#b71c1c;box-shadow:0 0 0 2px #ffcdd2}
  @keyframes gcPisca{50%{background:#ff5252;transform:scale(1.15)}}
  @media (prefers-reduced-motion:reduce){.gc-ch i{animation:none}}
  @media (max-width:520px){.gc-win{inset:0!important;width:100vw!important;height:100dvh!important;border-radius:0!important;bottom:0!important;right:0!important}.gc-chans{width:62px;padding:6px 4px}.gc-ch{flex-direction:column;gap:2px;padding:6px 2px;position:relative}.gc-ch span.nm{font-size:9.5px;max-width:54px;text-align:center}.gc-ch i{position:absolute;top:0;right:2px;margin:0}.gc-fab.aberto,body:has(.gv) .gc-fab,body:has(.modal) .gc-fab{display:none}}
  .gc-m.eu{grid-template-columns:1fr}
  .gc-m.eu .av{display:none}
  .gc-m.eu .b{justify-self:end;max-width:85%;background:#2f6f9f;color:#fff;border-color:#2f6f9f;border-radius:12px 12px 2px 12px}
  .gc-m.eu .b small{color:#d7e8f5;text-align:right}.gc-m.eu .b small b{color:#fff}
  .gc-m.eu .men{color:#fff;text-decoration:underline}
  .gc-m:not(.eu) .b{justify-self:start;max-width:85%;border-radius:12px 12px 12px 2px}
  .gc-ment[hidden],.gc-win[hidden],.gc-emo[hidden]{display:none!important}
  .gc-top button{padding:2px 6px;border-radius:6px}.gc-top button:hover{background:#2b4157;color:#fff}
  .gc-eb{background:none!important;color:inherit!important;font-size:20px;padding:0 4px!important}
  .gc-emo{position:absolute;left:8px;bottom:calc(100% + 4px);width:calc(100% - 16px);background:var(--panel,#fff);border:1px solid var(--line,#d6e1ea);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.2);padding:6px;display:grid;grid-template-columns:repeat(8,1fr);gap:2px;max-height:200px;overflow:auto}
  .gc-emo button{border:0;background:none;font-size:20px;padding:4px;border-radius:6px;cursor:pointer}.gc-emo button:hover{background:var(--accent-soft,#e8f1f9)}
  .gc-ment button{display:flex;gap:8px;align-items:center;text-align:left;border:0;background:none;border-radius:7px;padding:6px 8px;font:inherit;font-size:13px;color:inherit;cursor:pointer}
  .gc-ment button.on,.gc-ment button:hover{background:var(--accent-soft,#e8f1f9)}
  .gc-ment .av{width:22px;height:22px;border-radius:50%;color:#fff;display:grid;place-items:center;font-size:9px;font-weight:700}
  .gc-vazio{color:var(--muted,#5a6f83);font-size:12.5px;text-align:center;padding:20px}
  .lb-ov{position:fixed;inset:0;z-index:1300;background:rgba(10,16,22,.65);display:grid;place-items:center;padding:16px;font-family:Montserrat,system-ui,sans-serif}
  .lb-box{background:#fff;color:#1e2f40;border-radius:18px;padding:24px;width:min(560px,100%);display:grid;gap:12px;box-shadow:0 20px 60px rgba(0,0,0,.45);border-top:10px solid #d18b16;animation:lbEntra .35s ease-out}
  @keyframes lbEntra{from{transform:scale(.85);opacity:0}}
  .lb-box .ic{font-size:44px;line-height:1;animation:lbSino 1.2s infinite}
  @keyframes lbSino{0%,100%{transform:rotate(0)}10%{transform:rotate(14deg)}20%{transform:rotate(-12deg)}30%{transform:rotate(8deg)}40%{transform:rotate(0)}}
  @media (prefers-reduced-motion:reduce){.lb-box,.lb-box .ic{animation:none}}
  .lb-box h2{margin:0;font-size:24px;line-height:1.2}.lb-box .card{font-size:14px;color:#5a6f83}.lb-box .tx{font-size:18px;font-weight:600;white-space:pre-wrap}
  .lb-box .qt{font-size:12.5px;color:#b3261e;font-weight:700}
  .lb-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
  .lb-acts button,.lb-acts a{border:1px solid #d6e1ea;background:#fff;border-radius:9px;padding:10px 14px;font:600 14px Montserrat,system-ui,sans-serif;color:#1e2f40;cursor:pointer;text-decoration:none}
  .lb-acts .pri{background:#2f6f9f;border-color:#2f6f9f;color:#fff}.lb-acts .ok{background:#1f8a4c;border-color:#1f8a4c;color:#fff}
  .lb-mais{font-size:12.5px;color:#5a6f83}`;
  document.head.appendChild(css);

  /* ---------------- chat geral ---------------- */
  const { data: pes } = await sb.from("perfis").select("id,nome,email,papel,setor").order("nome");
  const U = (pes || []).filter(u => u.papel !== "pendente").map(u => ({ ...u, nome: u.nome || u.email }));
  const nomeDe = id => (U.find(u => u.id === id) || {}).nome || "";
  const dm = outro => "dm:" + [eu, outro].sort().join(":");
  let canal = (() => { try { return localStorage.getItem("gc.canal") || "geral"; } catch (e) { return "geral"; } })();
  const EMO = "😀 😂 😊 😍 😉 😎 🤔 😅 😢 😡 👍 👎 👏 🙏 💪 🤝 ✅ ❌ ⚠️ ❗ ❓ 🔥 ⭐ 🎉 ⚡ 🔌 💡 ☀️ 🏗️ 🚧 🔧 🛠️ 📍 📅 ⏰ 📞 📎 📄 💰 🚚".split(" ");
  let aberto = false, msgs = [], naoLidas = {}, timer = null;

  const fab = document.createElement("button");
  fab.className = "gc-fab"; fab.title = "Chat da equipe"; fab.setAttribute("aria-label", "Chat da equipe");
  fab.innerHTML = "💬"; document.body.appendChild(fab);
  const win = document.createElement("div"); win.className = "gc-win"; win.hidden = true; document.body.appendChild(win);

  function totalNaoLidas() { return Object.values(naoLidas).reduce((a, x) => a + x.qtd, 0); }
  function pintarFab() {
    const t = totalNaoLidas();
    fab.innerHTML = "💬" + (t ? `<span class="gc-dot">${t > 99 ? "99+" : t}</span>` : "");
    try { if (navigator.setAppBadge) { t ? navigator.setAppBadge(t) : navigator.clearAppBadge(); } } catch (e) {}
    try { const b0 = document.title.replace(/^\(\d+\+?\)\s*/, ""); document.title = (t ? "(" + (t > 99 ? "99+" : t) + ") " : "") + b0; } catch (e) {}
  }
  async function contar() {
    const { data } = await sb.rpc("chat_nao_lidas");
    naoLidas = {}; (data || []).forEach(r => naoLidas[r.canal] = { qtd: +r.qtd, men: +r.mencoes });
    pintarFab();
  }
  async function marcarLido() {
    await sb.from("chat_lidos").upsert({ user_id: eu, canal, lido_em: new Date().toISOString() });
    delete naoLidas[canal]; pintarFab();
  }
  async function carregar() {
    const { data } = await sb.from("chat_msgs").select("*").eq("canal", canal).order("criado_em", { ascending: false }).limit(150);
    msgs = (data || []).reverse();
  }
  const chips = () => { const L = [{ c: "geral", n: "# Geral" }, ...U.filter(u => u.id !== eu).map(u => ({ c: dm(u.id), n: u.nome.split(" ")[0] + (u.nome.includes(" ") ? " " + u.nome.split(" ").slice(-1)[0][0] + "." : ""), t: u.nome }))];
    L.sort((a, b) => (a.c === "geral" ? -2 : 0) - (b.c === "geral" ? -2 : 0) || ((naoLidas[b.c] || {}).qtd || 0) - ((naoLidas[a.c] || {}).qtd || 0));
    return L.map(x => { const n = naoLidas[x.c]; const uid = x.c === "geral" ? null : x.c.split(":").find(k => k !== "dm" && k !== eu); return `<button class="gc-ch ${canal === x.c ? "on" : ""} ${n ? "nl" : ""}" data-c="${x.c}" title="${esc(x.t || "Conversa de toda a equipe")}${n ? " · " + n.qtd + " não lida(s)" + (n.men ? ", com menção" : "") : ""}">${uid ? `<span class="av" style="background:${corDe(uid)}">${sigla(x.t)}</span>` : `<span class="av" style="background:#2f6f9f">#</span>`}<span class="nm">${esc(x.c === "geral" ? "Geral" : x.t)}</span>${n ? `<i class="${n.men ? "men" : ""}">${n.men ? "@" : ""}${n.qtd}</i>` : ""}</button>`; }).join(""); };
  function bindChips() { win.querySelectorAll(".gc-ch").forEach(b => b.onclick = async () => { canal = b.dataset.c; RESP = null; BUSCA = null; { const bx = win.querySelector(".gc-busca"); if (bx) bx.remove(); } pintarResp(); try { localStorage.setItem("gc.canal", canal); } catch (er) {} await carregar(); desenharLista(); await marcarLido(); win.querySelector(".gc-chans").innerHTML = chips(); bindChips(); }); }
  const opcoesCanal = () => `<option value="geral" ${canal === "geral" ? "selected" : ""}># Geral (todos)${naoLidas.geral ? " · " + naoLidas.geral.qtd : ""}</option>` +
    U.filter(u => u.id !== eu).map(u => { const c = dm(u.id), n = naoLidas[c]; return `<option value="${c}" ${canal === c ? "selected" : ""}>✉ ${esc(u.nome)}${n ? " · " + n.qtd : ""}</option>`; }).join("");
  const ANX = /\[\[anexo:([^|\]]+)\|([^|\]]*)\|([^\]]*)\]\]/g;
  function fmt(t0, qb) { const anx = []; let rid = null; t0 = String(t0 || "").replace(/^\[\[resp:([^\]]+)\]\]\n?/, (m, i) => { rid = i; return ""; }); const t = String(t0 || "").replace(ANX, (m, u, n, ty) => { anx.push({ u, n, ty }); return ""; }).trim(); let h = esc(t); U.map(u => u.nome).sort((a, b) => b.length - a.length).forEach(n => { h = h.split("@" + esc(n)).join(`<span class="men">@${esc(n)}</span>`); });
    if (anx.length) h += `<div class="gc-anx">${anx.map(a => /^image\//.test(a.ty) ? `<a href="${esc(a.u)}" target="_blank" rel="noopener"><img src="${esc(a.u)}" alt="${esc(a.n)}"></a>` : `<a class="gc-f" href="${esc(a.u)}" target="_blank" rel="noopener">📄 ${esc(a.n)}</a>`).join("")}</div>`;
    if (qb) { const re = new RegExp("(" + qb.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"); h = h.replace(/(^|>)([^<]+)/g, (m, a, b) => a + b.replace(re, "<mark>$1</mark>")); }
    if (rid) { const o = (ACH[rid] || msgs.find(x => x.id === rid)); h = `<span class="gc-q" data-qi="${esc(rid)}">↩ ${o ? `<b>${esc(o.autor === eu ? "Você" : o.autor_nome)}</b>: ${esc(String(o.texto || "").replace(/^\[\[resp:[^\]]+\]\]\n?/, "").replace(ANX, "📎").slice(0, 90))}` : "mensagem anterior"}</span>` + h; }
    return h; }
  function desenharLista() {
    const L = win.querySelector(".gc-list");
    const lista = BUSCA ? BUSCA.res : msgs;
    L.innerHTML = BUSCA && !lista.length ? `<div class="gc-vazio">Nada encontrado para “${esc(BUSCA.q)}” nesta conversa.</div>` : lista.length ? lista.map(m => `<div class="gc-m ${m.autor === eu ? "eu" : ""}" data-mid="${m.id}"><span class="av" style="background:${corDe(m.autor)}">${sigla(m.autor_nome)}</span><div class="b"><small>${m.autor === eu ? "Você" : `<b>${esc(m.autor_nome)}</b>`} · ${fdt(m.criado_em)}</small>${fmt(m.texto, BUSCA && BUSCA.q)}</div>${BUSCA ? `<button class="rp" data-ir="${m.id}" title="Ir para a mensagem">ver ↗</button>` : `<button class="rp" data-rp="${m.id}" title="Responder">↩ Responder</button>`}</div>`).join("")
      : `<div class="gc-vazio">${canal === "geral" ? "Ninguém escreveu ainda. Esta conversa é de toda a equipe." : "Comece uma conversa direta com " + esc(nomeDe(canal.split(":").find(x => x !== "dm" && x !== eu))) + "."}</div>`;
    L.querySelectorAll("[data-rp]").forEach(b => b.onclick = () => { RESP = msgs.find(x => x.id === b.dataset.rp); pintarResp(); win.querySelector("textarea").focus(); });
    L.querySelectorAll("[data-qi]").forEach(b => b.onclick = () => irPara(b.dataset.qi));
    L.querySelectorAll("[data-ir]").forEach(b => b.onclick = () => { BUSCA = null; const bx = win.querySelector(".gc-busca"); if (bx) bx.remove(); irPara(b.dataset.ir); });
    if (!BUSCA) L.scrollTop = L.scrollHeight;
  }
  let RESP = null, BUSCA = null; const ACH = {};
  function tremerOn() { try { return localStorage.getItem("gc.tremer") !== "0"; } catch (e) { return true; } }
  function tremer() { const h = document.documentElement; h.classList.remove("gc-treme"); void h.offsetWidth; h.classList.add("gc-treme"); setTimeout(() => h.classList.remove("gc-treme"), 700); try { navigator.vibrate && navigator.vibrate([120, 60, 120]); } catch (e) {} }
  async function irPara(id) { if (!msgs.some(m => m.id === id)) { const { data } = await sb.from("chat_msgs").select("*").eq("canal", canal).order("criado_em", { ascending: false }).limit(1000); msgs = (data || []).reverse(); }
    desenharLista(); const el = win.querySelector(`[data-mid="${CSS.escape(id)}"]`); if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("flash"); setTimeout(() => el.classList.remove("flash"), 1800); } else alertaCurto("Mensagem não encontrada."); }
  function pintarResp() { const c = win.querySelector(".gc-comp"); let r = c.querySelector(".gc-resp"); if (!RESP) { if (r) r.remove(); return; }
    if (!r) { r = document.createElement("div"); r.className = "gc-resp"; c.prepend(r); }
    r.innerHTML = `<span>↩ Respondendo a <b>${esc(RESP.autor === eu ? "você" : RESP.autor_nome)}</b>: ${esc(String(RESP.texto || "").replace(/^\[\[resp:[^\]]+\]\]\n?/, "").replace(ANX, "📎").slice(0, 80))}</span><button type="button" title="Cancelar">✕</button>`;
    r.querySelector("button").onclick = () => { RESP = null; pintarResp(); }; }
  function abrirBusca() { const main = win.querySelector(".gc-main"); let bx = main.querySelector(".gc-busca"); if (bx) { bx.remove(); BUSCA = null; desenharLista(); return; }
    bx = document.createElement("div"); bx.className = "gc-busca"; bx.innerHTML = `<input placeholder="Pesquisar nesta conversa…"><button type="button" title="Fechar pesquisa">✕</button>`; main.prepend(bx);
    const inp = bx.querySelector("input"); inp.focus(); let tm;
    inp.oninput = () => { clearTimeout(tm); tm = setTimeout(async () => { const q = inp.value.trim(); if (q.length < 2) { BUSCA = null; desenharLista(); return; }
      const { data } = await sb.from("chat_msgs").select("*").eq("canal", canal).ilike("texto", "%" + q + "%").order("criado_em", { ascending: false }).limit(100);
      BUSCA = { q, res: (data || []).reverse() }; desenharLista(); }, 300); };
    bx.querySelector("button").onclick = () => { bx.remove(); BUSCA = null; desenharLista(); }; }
  function montar() {
    win.innerHTML = `<div class="gc-top"><b>Chat da equipe</b><button data-trem title="Tremer a tela quando chegar mensagem (estilo MSN)" aria-label="Tremer">${tremerOn() ? "📳" : "🔕"}</button><button data-busca title="Pesquisar na conversa" aria-label="Pesquisar">🔍</button><button data-x="min" title="Minimizar" aria-label="Minimizar">—</button><button data-x="fec" title="Fechar" aria-label="Fechar">✕</button></div>
      <div class="gc-body"><div class="gc-chans">${chips()}</div><div class="gc-main"><div class="gc-list"></div>
      <div class="gc-comp"><div class="gc-ment" hidden></div><div class="gc-emo" hidden>${EMO.map(e=>`<button type="button">${e}</button>`).join("")}</div><button type="button" class="gc-eb" title="Emojis" aria-label="Emojis">😊</button><label class="gc-eb" title="Anexar arquivo ou foto" style="position:relative;overflow:hidden;cursor:pointer">📎<input type="file" class="gc-fi" multiple style="position:absolute;inset:0;opacity:0"></label><textarea placeholder="Mensagem… @ chama alguém · cole um print (Ctrl+V) · Enter envia"></textarea><button class="gc-env">Enviar</button><div class="gc-fila"></div></div></div></div>`;
    win.querySelectorAll(".gc-top [data-x]").forEach(b => b.onclick = fechar);
    win.querySelector("[data-busca]").onclick = abrirBusca;
    win.querySelector("[data-trem]").onclick = e => { const on = !tremerOn(); try { localStorage.setItem("gc.tremer", on ? "1" : "0"); } catch (x) {} e.currentTarget.textContent = on ? "📳" : "🔕"; if (on) tremer(); };
    const emo = win.querySelector(".gc-emo");
    win.querySelector(".gc-eb").onclick = () => { emo.hidden = !emo.hidden; };
    emo.querySelectorAll("button").forEach(b => b.onclick = () => { const t = win.querySelector("textarea"), p = t.selectionStart ?? t.value.length; t.value = t.value.slice(0, p) + b.textContent + t.value.slice(t.selectionEnd ?? p); const q = p + b.textContent.length; t.focus(); t.setSelectionRange(q, q); emo.hidden = true; });
    bindChips();
    const tx = win.querySelector("textarea"), box = win.querySelector(".gc-ment");
    autocompletar(tx, box);
    const FILA = [], fila = win.querySelector(".gc-fila");
    const drawF = () => { fila.innerHTML = FILA.map((f, i) => `<span>${/^image\//.test(f.type) ? "🖼" : "📄"} ${esc(f.name)} <button type="button" data-fx="${i}">✕</button></span>`).join(""); fila.querySelectorAll("[data-fx]").forEach(b => b.onclick = () => { FILA.splice(+b.dataset.fx, 1); drawF(); }); };
    const addF = fs => { [...fs].forEach(f => { if (f.size > 25e6) { alertaCurto(f.name + " passa de 25 MB."); return; } FILA.push(f.name && f.name.includes(".") ? f : new File([f], "print-" + Date.now() + ".png", { type: f.type })); }); drawF(); tx.focus(); };
    win.querySelector(".gc-fi").onchange = e => { addF(e.target.files); e.target.value = ""; };
    tx.addEventListener("paste", e => { const fs = [...((e.clipboardData || {}).items || [])].filter(i => i.kind === "file").map(i => i.getAsFile()).filter(Boolean); if (fs.length) { e.preventDefault(); addF(fs); } });
    const cp = win.querySelector(".gc-comp"); cp.addEventListener("dragover", e => e.preventDefault()); cp.addEventListener("drop", e => { e.preventDefault(); if (e.dataTransfer.files.length) addF(e.dataTransfer.files); });
    const enviar = async () => {
      let t = tx.value.trim(); if (!t && !FILA.length) return;
      const men = U.filter(u => t.includes("@" + u.nome)).map(u => u.id);
      try { for (const f of FILA) { const ext = (f.name.split(".").pop() || "bin").toLowerCase(); const path = "chat/" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + "." + ext;
          const up = await sb.storage.from("negocios").upload(path, f, { contentType: f.type || "application/octet-stream" }); if (up.error) throw up.error;
          const url = sb.storage.from("negocios").getPublicUrl(path).data.publicUrl; t += `\n[[anexo:${url}|${f.name.replace(/[|\]]/g, "_")}|${f.type || ""}]]`; } }
      catch (er) { alertaCurto("Não foi possível enviar o anexo: " + (er.message || er)); return; }
      FILA.length = 0; drawF(); t = t.trim(); if (RESP) { ACH[RESP.id] = RESP; t = `[[resp:${RESP.id}]]\n` + t; }
      tx.value = "";
      const { error } = await sb.from("chat_msgs").insert({ canal, texto: t, mencoes: men });
      if (error) { tx.value = t; alertaCurto("Não foi possível enviar: " + error.message); return; }
      RESP = null; pintarResp(); await carregar(); desenharLista(); marcarLido();
    };
    win.querySelector(".gc-env").onclick = enviar;
    tx.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && box.hidden) { e.preventDefault(); enviar(); } });
    desenharLista();
  }
  function autocompletar(tx, box) {
    let sel = 0, lista = [];
    const alvo = () => { const v = tx.value.slice(0, tx.selectionStart); const m = v.match(/@([^\s@]*)$/); return m ? { q: m[1].toLowerCase(), ini: v.length - m[0].length } : null; };
    const draw = () => { const a = alvo(); if (!a) { box.hidden = true; return; }
      lista = U.filter(u => u.nome.toLowerCase().split(" ").some(p => p.startsWith(a.q))); if (!lista.length) { box.hidden = true; return; }
      sel = Math.min(sel, lista.length - 1);
      box.innerHTML = lista.map((u, k) => `<button type="button" class="${k === sel ? "on" : ""}" data-k="${k}"><span class="av" style="background:${corDe(u.id)}">${sigla(u.nome)}</span>${esc(u.nome)}</button>`).join(""); box.hidden = false;
      box.querySelectorAll("[data-k]").forEach(b => b.onmousedown = e => { e.preventDefault(); pick(+b.dataset.k); }); };
    const pick = k => { const a = alvo(); if (!a) return; const u = lista[k]; const fim = tx.selectionStart; tx.value = tx.value.slice(0, a.ini) + "@" + u.nome + " " + tx.value.slice(fim); const p = a.ini + u.nome.length + 2; tx.setSelectionRange(p, p); box.hidden = true; tx.focus(); };
    tx.addEventListener("input", () => { sel = 0; draw(); });
    tx.addEventListener("keydown", e => { if (box.hidden) return;
      if (e.key === "ArrowDown") { sel = (sel + 1) % lista.length; draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { sel = (sel - 1 + lista.length) % lista.length; draw(); e.preventDefault(); }
      else if (e.key === "Enter" || e.key === "Tab") { pick(sel); e.preventDefault(); e.stopImmediatePropagation(); }
      else if (e.key === "Escape") box.hidden = true; });
    tx.addEventListener("blur", () => setTimeout(() => box.hidden = true, 150));
  }
  async function abrir() {
    aberto = true; win.hidden = false; fab.classList.add("aberto");
    if (!naoLidas[canal]) { const c = Object.keys(naoLidas).find(k => naoLidas[k].men) || Object.keys(naoLidas)[0]; if (c) canal = c; }
    await carregar(); montar(); await marcarLido(); win.querySelector(".gc-chans").innerHTML = chips(); bindChips(); win.querySelector("textarea").focus();
    clearInterval(timer);
    timer = setInterval(async () => { if (!aberto || document.hidden) return; const n = msgs.length && msgs[msgs.length - 1].id; await carregar(); if ((msgs.length && msgs[msgs.length - 1].id) !== n) { desenharLista(); marcarLido(); } await contar(); const sc = win.querySelector(".gc-chans"), x = sc.scrollLeft; sc.innerHTML = chips(); sc.scrollLeft = x; bindChips(); }, 2000);
  }
  function fechar() { aberto = false; win.hidden = true; fab.classList.remove("aberto"); clearInterval(timer); }
  /* mover o botão do chat (arrastar); posição lembrada neste navegador */
  let gpos = null; try { gpos = JSON.parse(localStorage.getItem("gc.pos") || "null") } catch (e) {}
  function posFab() {
    if (!gpos) return;
    const x = Math.max(4, Math.min(innerWidth - 60, gpos.x)), y = Math.max(4, Math.min(innerHeight - 60, gpos.y));
    Object.assign(fab.style, { left: x + "px", top: y + "px", right: "auto", bottom: "auto" });
    const w = win.offsetWidth || 380, h = win.offsetHeight || 560;
    const wx = Math.max(8, Math.min(innerWidth - w - 8, x + 56 - w)), wy = y > h + 16 ? y - h - 10 : Math.min(innerHeight - h - 8, y + 66);
    Object.assign(win.style, { left: wx + "px", top: Math.max(8, wy) + "px", right: "auto", bottom: "auto" });
  }
  let arr = null, moveu = false;
  fab.style.touchAction = "none";
  fab.addEventListener("pointerdown", e => { const r = fab.getBoundingClientRect(); arr = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY }; moveu = false; fab.setPointerCapture(e.pointerId) });
  fab.addEventListener("pointermove", e => { if (!arr) return; if (!moveu && Math.hypot(e.clientX - arr.x0, e.clientY - arr.y0) < 6) return; moveu = true; gpos = { x: e.clientX - arr.dx, y: e.clientY - arr.dy }; posFab() });
  fab.addEventListener("pointerup", () => { if (arr && moveu) { try { localStorage.setItem("gc.pos", JSON.stringify(gpos)) } catch (e) {} } arr = null });
  fab.addEventListener("dblclick", () => { if (!gpos) return; gpos = null; try { localStorage.removeItem("gc.pos") } catch (e) {} fab.removeAttribute("style"); fab.style.touchAction = "none"; win.removeAttribute("style") });
  addEventListener("resize", posFab);
  fab.onclick = () => { if (moveu) { moveu = false; return } aberto ? fechar() : abrir(); posFab() };
  posFab();
  document.addEventListener("keydown", e => { if (e.key === "Escape" && aberto && !document.querySelector(".lb-ov")) fechar(); });
  document.addEventListener("mousedown", e => { if (aberto && !win.contains(e.target) && !fab.contains(e.target)) fechar(); });
  function alertaCurto(t) { const d = document.createElement("div"); d.className = "toast"; d.style.zIndex = 1400; d.textContent = t; document.body.appendChild(d); setTimeout(() => d.remove(), 3500); }
  await contar();
  setInterval(() => { if (!document.hidden && !aberto) contar(); }, 2000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) contar(); });
  window.addEventListener("focus", () => contar());
  try {
    sb.channel("on-global-" + eu)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_msgs" }, async p => {
        const m = p.new || {};
        if (m.autor && m.autor !== eu && (m.canal === "geral" || String(m.canal).includes(eu)) && tremerOn() && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) tremer();
        if (aberto && m.canal === canal) { await carregar(); desenharLista(); await marcarLido(); }
        await contar();
        if (aberto) { const sc = win.querySelector(".gc-chans"); if (sc) { const x = sc.scrollLeft; sc.innerHTML = chips(); sc.scrollLeft = x; bindChips(); } }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notificacoes", filter: "user_id=eq." + eu }, p => {
        window.dispatchEvent(new CustomEvent("on:notif", { detail: p.new }));
      })
      .subscribe();
  } catch (e) {}

  /* ---------------- lembretes ---------------- */
  const adiados = new Map(); // id -> até quando não mostrar nesta sessão
  let mostrando = false;
  async function checarLembretes() {
    if (mostrando || document.hidden) return;
    const { data } = await sb.from("neg_lembretes").select("*,negocios(titulo,cliente,quadro)").eq("para", eu).eq("feito", false).lte("quando", new Date().toISOString()).order("quando");
    const L = (data || []).filter(l => !(adiados.get(l.id) > Date.now()));
    if (!L.length) return;
    mostrar(L);
  }
  function mostrar(L) {
    mostrando = true;
    const l = L[0], atraso = Date.now() - new Date(l.quando).getTime();
    const ov = document.createElement("div"); ov.className = "lb-ov"; ov.setAttribute("role", "alertdialog");
    ov.innerHTML = `<div class="lb-box"><div class="ic">⏰</div><h2>Lembrete</h2>
      <div class="tx">${esc(l.texto || "Retomar este negócio")}</div>
      <div class="card">💼 ${esc((l.negocios || {}).titulo || "Negócio")}${(l.negocios || {}).cliente ? " · " + esc(l.negocios.cliente) : ""}<br>Marcado para ${fdt(l.quando)}${l.criado_por && l.criado_por !== eu ? " por " + esc(l.criado_nome) : ""}</div>
      ${atraso > 3600e3 ? `<div class="qt">Atrasado há ${Math.round(atraso / 3600e3) >= 24 ? Math.round(atraso / 86400e3) + " dia(s)" : Math.round(atraso / 3600e3) + " hora(s)"}</div>` : ""}
      <div class="lb-acts"><a class="pri" href="negocios.html?n=${l.negocio_id}">Abrir card</a><button data-a="1h">Adiar 1 hora</button><button data-a="am">Amanhã 8h</button><button class="ok" data-a="ok">Concluído ✓</button></div>
      <div class="lb-acts" style="margin-top:8px;align-items:center"><span style="font-size:13px;opacity:.8">ou adiar para</span><input type="datetime-local" id="lbDt" style="padding:6px 8px;border-radius:8px;border:1px solid #9aa9b8;font:inherit;background:#fff;color:#1e2f40;color-scheme:light"><button data-a="dt">Adiar</button></div>
      ${L.length > 1 ? `<div class="lb-mais">+ ${L.length - 1} outro(s) lembrete(s) na fila</div>` : ""}</div>`;
    document.body.appendChild(ov);
    const fim = () => { ov.remove(); mostrando = false; setTimeout(checarLembretes, 400); };
    ov.querySelector('[data-a="ok"]').onclick = async () => { await sb.from("neg_lembretes").update({ feito: true }).eq("id", l.id); fim(); };
    ov.querySelector('[data-a="1h"]').onclick = async () => { const q = new Date(Date.now() + 3600e3); await sb.from("neg_lembretes").update({ quando: q.toISOString() }).eq("id", l.id); fim(); };
    ov.querySelector('[data-a="am"]').onclick = async () => { const q = new Date(); q.setDate(q.getDate() + 1); q.setHours(8, 0, 0, 0); await sb.from("neg_lembretes").update({ quando: q.toISOString() }).eq("id", l.id); fim(); };
    { const d = new Date(Date.now() + 864e5); d.setHours(8, 0, 0, 0); const p = n => String(n).padStart(2, "0"); ov.querySelector("#lbDt").value = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T08:00`; }
    ov.querySelector('[data-a="dt"]').onclick = async () => { const v = ov.querySelector("#lbDt").value; if (!v) return; const q = new Date(v); if (!(q > new Date())) { alert0(); return; } await sb.from("neg_lembretes").update({ quando: q.toISOString() }).eq("id", l.id); fim(); };
    function alert0() { const i = ov.querySelector("#lbDt"); i.style.borderColor = "#c53030"; i.title = "Escolha uma data/hora no futuro"; }
    ov.querySelector(".pri").addEventListener("click", () => { adiados.set(l.id, Date.now() + 10 * 60e3); });
  }
  window.ON_LEMBRETES = { checar: checarLembretes };
  setTimeout(checarLembretes, 1500);
  setInterval(checarLembretes, 30000);
})();
