'use strict';
// Finanças 27 – app. Aqui não há dado nem chave: a chave chega pelo código de conexão e fica
// criptografada com o PIN neste celular. Quem calcula e grava é sempre o script da planilha.
{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const dois = n => String(n).padStart(2, '0');
const R = v => (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const R0 = v => (Math.round(v) < 0 ? '−' : '') + 'R$ ' + Math.abs(Math.round(v)).toLocaleString('pt-BR');
const MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomeMes = m => m === 0 ? 'Dezembro 2026' : MES[m - 1] + ' 2027';
const isoDe = d => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate()), hoje = () => isoDe(new Date());
const num = s => { s = String(s).replace(/R\$|\s/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); const v = Number(s); return isFinite(v) ? Math.round(v * 100) / 100 : 0; };
const br = v => Number(v).toFixed(2).replace('.', ',');

// ---------- cofre: chave e últimos números, criptografados com o PIN ----------
const LS = localStorage, b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let K = null, con = null, D = null, fila = [];
async function chaveDoPin(pin, sal) {
  const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 600000 }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function guardar(nome, obj) {
  if (!K) return;
  const iv = crypto.getRandomValues(new Uint8Array(12)), t = new TextEncoder().encode(JSON.stringify(obj));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, K, t));
  let s = ''; for (let i = 0; i < c.length; i += 8192) s += String.fromCharCode(...c.subarray(i, i + 8192));
  LS.setItem(nome, b64(iv) + '.' + btoa(s));
}
async function ler(nome, k = K) {
  const v = LS.getItem(nome); if (!v) return null;
  const [iv, c] = v.split('.');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, k, un64(c))));
}
function esquecer() { ['fin_sal', 'fin_con', 'fin_dados', 'fin_fila', 'fin_erros'].forEach(k => LS.removeItem(k)); K = con = D = null; fila = []; }

function tranca(h) { $('tranca').firstChild.innerHTML = '<img src="icone-192.png" alt="">' + h; $('tranca').classList.add('on'); const i = $('tranca').querySelector('input'); if (i) i.focus(); }
const erroT = t => { const e = $('er'); if (e) e.textContent = t; };
function telaConectar() {
  tranca(`<h1>Conectar à planilha</h1><p>Cole o código que está na aba oculta "_app" da Finanças 27, célula B1.</p><input id="cod" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Código de conexão" aria-label="Código de conexão"><button id="ok1">Continuar</button><div class="er" id="er" role="alert"></div>`);
  $('ok1').onclick = () => {
    let u, k; try { [u, k] = atob($('cod').value.trim().replace(/-/g, '+').replace(/_/g, '/')).split('|'); } catch { }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u || '') || !/^[0-9a-f]{64}$/.test(k || '')) return erroT('Esse código não está completo. Copie a célula B1 inteira.');
    telaCriarPin({ u, k });
  };
}
function telaCriarPin(c, trocar) {
  tranca(`<h1>Crie um PIN de 6 números</h1><p>Ele será pedido sempre que o app abrir.</p><input id="p1" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="PIN"><p style="margin:14px 0 8px">Repita o PIN</p><input id="p2" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Repita o PIN"><button id="ok2">${trocar ? 'Trocar o PIN' : 'Conectar'}</button><div class="er" id="er" role="alert"></div>`);
  $('ok2').onclick = async () => {
    const p = $('p1').value; if (!/^\d{6}$/.test(p)) return erroT('Use 6 números.');
    if (/^(\d)\1{5}$/.test(p) || '01234567890 9876543210'.includes(p)) return erroT('Escolha um PIN menos óbvio.');
    if (p !== $('p2').value) return erroT('Os dois PINs não são iguais.');
    $('ok2').disabled = true; erroT(trocar ? '' : 'Conectando… a primeira vez demora um pouco.');
    try {
      con = c; let ini = null; if (!trocar) ini = await api('appInicio', []);
      const sal = crypto.getRandomValues(new Uint8Array(16)); K = await chaveDoPin(p, sal);
      LS.setItem('fin_sal', b64(sal)); LS.setItem('fin_erros', '0');
      await guardar('fin_con', c);
      if (ini) { api('appPareado', []).catch(() => { }); receber(ini); }
      await guardar('fin_fila', fila); if (D) await guardar('fin_dados', D);
      entrar();
    } catch (e) { $('ok2').disabled = false; erroT(e.message); }
  };
}
function telaPin() {
  tranca(`<h1>Finanças 27</h1><p>Digite o PIN</p><input id="p1" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="PIN"><div class="er" id="er" role="alert"></div><button class="lv" id="esq">Esqueci o PIN</button>`);
  $('p1').oninput = async () => {
    const p = $('p1').value; if (p.length < 6) return;
    $('p1').disabled = true;
    try {
      const k = await chaveDoPin(p, un64(LS.getItem('fin_sal'))); con = await ler('fin_con', k); K = k;
      LS.setItem('fin_erros', '0');
      fila = (await ler('fin_fila').catch(() => null)) || []; D = await ler('fin_dados').catch(() => null);
      entrar();
    } catch {
      const n = Number(LS.getItem('fin_erros') || 0) + 1; LS.setItem('fin_erros', n);
      if (n >= 10) { esquecer(); telaConectar(); return erroT('Dez erros: a conexão foi apagada deste celular. Seus dados continuam na planilha.'); }
      $('p1').disabled = false; $('p1').value = ''; $('p1').focus(); erroT('PIN errado.' + (n >= 5 ? ` Restam ${10 - n} tentativas.` : ''));
    }
  };
  $('esq').onclick = () => { if ($('esq').dataset.c) { esquecer(); telaConectar(); } else { $('esq').dataset.c = 1; $('esq').textContent = 'Toque de novo para apagar a conexão e usar um código novo. Lançamentos ainda não enviados se perdem.'; } };
}
function entrar() { $('tranca').classList.remove('on'); $('tranca').firstChild.innerHTML = ''; if (D && mes === null) mes = D.atual; tela(); enviarFila(); if (!D || Date.now() - D.t > 5000) atualizar(); }
let saiu = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saiu = Date.now(); return; }
  if (!K) return;
  if (Date.now() - saiu > 5 * 60000) { K = con = D = null; fila = []; $('folha').classList.remove('on'); $('msg').classList.remove('on'); document.querySelectorAll('main section').forEach(s => s.innerHTML = ''); telaPin(); }
  else { enviarFila(); if (D && Date.now() - D.t > 120000) atualizar(); }
});
addEventListener('online', () => { if (K) enviarFila(); });

// ---------- conversa com a planilha ----------
async function api(fn, args, id) {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 60000); let o;
  try { const r = await fetch(con.u, { method: 'POST', body: JSON.stringify({ k: con.k, fn, args, id }), signal: ab.signal, credentials: 'omit' }); o = await r.json(); }
  catch { const e = new Error('Sem conexão com a planilha.'); e.rede = true; throw e; }
  finally { clearTimeout(t); }
  if (!o.ok) { const e = new Error(o.erro || 'Erro na planilha.'); e.cod = o.cod; e.rede = o.cod === 'andando' || o.cod === 'fora'; throw e; }
  return o.r;
}
let mes = null, aba = 'inicio', aberto = '', busca = '', buscando = false, falha = '', F = null, desfaz = null, tm, verTodas = false;
function receber(i) {
  D = { t: Date.now(), atual: i.grupos.atual, g: { ...(D ? D.g : {}), [i.grupos.mes]: i.grupos }, cats: i.cats, tipos: i.tipos, cart: i.cart, fech: i.fech, ultimos: i.ultimos, pag: i.pag, pend: i.pend };
  if (mes === null) mes = D.atual;
}
let vez = 0;
async function atualizar() {
  const v = ++vez, m = mes; buscando = true; falha = ''; estado();
  try {
    const i = await api('appInicio', []); if (!K || v !== vez) return;
    receber(i);
    if (m !== null && m !== D.atual) { const g = await api('pgGrupos', [m]); if (!K || v !== vez) return; D.g[m] = g; }
    await guardar('fin_dados', D);
  } catch (e) { if (v === vez) falha = e.message; }
  if (v !== vez || !K) return;
  buscando = false; tela();
}
async function irMes(m) {
  mes = m; tela();
  const v = ++vez; buscando = true; falha = ''; estado();
  try { const g = await api('pgGrupos', [m]); if (K && D) D.g[m] = g; } catch (e) { if (v === vez) falha = e.message; }
  if (v !== vez || !K) return; buscando = false; tela();
}
// Fila: o lançamento fica guardado no celular até a planilha confirmar. O número (id) impede lançar duas vezes.
let enviando = false;
async function enfileirar(fn, args, rot, vis) { fila.push({ id: crypto.randomUUID(), fn, args, rot, vis }); await guardar('fin_fila', fila); tela(); enviarFila(); }
async function enviarFila() {
  if (enviando || !K) return; enviando = true; let fez = false;
  try {
    for (let x; K && (x = fila.find(y => !y.erro));) {
      try {
        const r = await api(x.fn, x.args, x.id); if (!K) return;
        fila = fila.filter(y => y !== x); fez = true; await guardar('fin_fila', fila);
        const m = typeof r === 'string' ? r : r.msg;
        if (r && r.linha) aviso(m, 'Desfazer', () => agir('pgDesfazerEntrada', [r.linha, r.tipo, r.valor])); else aviso(m.replace(/^(.*?): lançado → /, '$1 lançado: '));
      } catch (e) {
        if (!K) return;
        if (e.rede) { falha = e.message; break; }
        x.erro = e.message; await guardar('fin_fila', fila); aviso('Não lançou: ' + e.message, 'Ver', () => { aba = 'gastos'; });
      }
    }
  } finally { enviando = false; if (K) tela(); }
  if (fez) atualizar();
}
async function agir(fn, args, depois) {
  aviso('Gravando…');
  try { const r = await api(fn, args, crypto.randomUUID()); const m = typeof r === 'string' ? r : (r && r.msg) || 'Gravado.'; aviso(m); if (depois) depois(r); atualizar(); return true; }
  catch (e) { aviso(e.rede ? 'Sem resposta. Atualize para conferir se gravou.' : e.message); return false; }
}
function aviso(t, b, f) { $('msg').firstChild.textContent = t; const bt = $('msg').lastChild; bt.textContent = b || ''; bt.style.display = b ? '' : 'none'; desfaz = f; $('msg').classList.add('on'); clearTimeout(tm); tm = setTimeout(() => $('msg').classList.remove('on'), b ? 9000 : 6000); }
$('msg').lastChild.onclick = () => { $('msg').classList.remove('on'); if (desfaz) desfaz(); tela(); };

// ---------- telas ----------
function estado() {
  const n = fila.filter(x => !x.erro).length, h = D && D.g[mes] ? D.g[mes].hora : '';
  $('est').innerHTML = (n ? `<b>${n} lançamento${n > 1 ? 's' : ''} aguardando envio.</b> ` : '') + (buscando ? 'Atualizando…' : falha ? esc(falha) + (h ? ' Números de ' + esc(h) + '.' : '') : h ? 'Atualizado em ' + esc(h) : '') + (buscando ? '' : '<button data-at="1">Atualizar</button>');
}
const barra = (g, p) => `<div class="b ${g > p + .005 ? 'x' : ''}"><i style="width:${Math.max(0, Math.min(100, p > 0 ? 100 * g / p : g > 0 ? 100 : 0))}%"></i></div>`;
const resto = (p, g) => g > p + .5 ? `<span class="neg">passou ${R0(g - p)}</span>` : `<span>restam ${R0(p - g)}</span>`;
const FORA = ['Entrada', 'Saída', 'Saldo investido', 'Saldo', 'Reposição', 'Aporte do mês'];
const cart = k => (D.cart || {})[k] || 'Cartão ' + k.toUpperCase();
function item(g, n) { const x = g && g.lista.find(y => y.n === n); return x || null; }
function tela() {
  estado(); if (!D) { $('mes').textContent = 'Finanças 27'; return; }
  $('mes').textContent = nomeMes(mes); $('ant').disabled = mes <= 0; $('prox').disabled = mes >= 12;
  const g = D.g[mes];
  if (!g) { $('inicio').innerHTML = $('saldo').innerHTML = `<div class="c s">${buscando ? 'Buscando os números…' : 'Sem números deste mês no celular.'}</div>`; }
  else {
    const sd = item(g, 'Saída'), mg = sd && (sd.det || []).find(x => x.n === 'Meta gasto'), falta = mg ? mg.p - mg.r : 0, h = new Date();
    const dias = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate() - h.getDate() + 1, ab = D.pag.abertos;
    $('inicio').innerHTML = (mg ? `<div class="c"><div class="s">${falta < 0 ? 'Passou da meta de gasto' : 'Ainda posso gastar'}</div><div class="gr ${falta < 0 ? 'neg' : ''}">${R0(Math.abs(falta))}</div>${barra(mg.r, mg.p)}<div class="s" style="margin-top:6px">Gastei ${R0(mg.r)} da meta de ${R0(mg.p)}${mes === D.atual && falta > 0 ? ` · dá ${R0(falta / dias)} por dia` : ''}</div></div>` : '') +
      (ab.length ? `<button class="c it" data-ir="contas" style="border:0;background:#fff;padding:14px"><div><b>${ab.length} conta${ab.length > 1 ? 's' : ''} a pagar</b><div class="s">${ab.slice(0, 3).map(c => esc(c.desc)).join(', ')}</div></div><span>${R0(ab.reduce((s, c) => s + c.valor, 0))} ›</span></button>` : '') +
      (D.pend.length ? `<button class="c it" data-ir="gastos" style="border:0;background:#fff;padding:14px"><div><b>${D.pend.length} compra${D.pend.length > 1 ? 's' : ''} do banco para confirmar</b></div><span>›</span></button>` : '') +
      `<div class="c"><h2>Onde estou gastando</h2>${g.lista.filter(x => !FORA.includes(x.n)).map(x => `<button class="cat" data-gr="${esc(x.n)}" aria-expanded="${aberto === x.n}"><div class="l"><b>${esc(x.n)}</b>${resto(x.p, x.r)}</div>${barra(x.r, x.p)}</button>` + (aberto === x.n ? subs(x) : '')).join('')}</div>`;
    const lin = (n, rot, k = 'r') => { const x = item(g, n); return x ? `<div class="l" style="padding:9px 0"><span>${rot}<div class="s">previsto ${R0(x.p)}</div></span><span class="${x[k] < 0 ? 'neg' : ''}"><b>${R0(x[k])}</b></span></div>` : ''; };
    const s = item(g, 'Saldo'), iv = item(g, 'Saldo investido');
    $('saldo').innerHTML = `<div class="c"><div class="s">Saldo de ${nomeMes(mes).toLowerCase()}</div><div class="gr ${s && s.r < 0 ? 'neg' : ''}">${R0(s ? s.r : 0)}</div><div class="s">previsto ${R0(s ? s.p : 0)}</div></div>` +
      `<div class="c">${lin('Entrada', 'Entrou')}${lin('Saída', 'Saiu')}${lin('Reposição', 'Reposição recebida')}${lin('Aporte do mês', 'Aporte do mês')}</div>` +
      `<div class="c"><div class="s">Total investido</div><div style="font-size:26px;font-weight:700">${R0(iv ? iv.r : 0)}</div></div>`;
  }
  $('saldo').innerHTML += '<div class="c"><h2>Este celular</h2><div class="ac"><button data-x="pin">Trocar o PIN</button><button class="pr" data-x="sair">Desconectar</button></div></div>';
  const cpg = c => `<button class="it ${c.pago ? 'pg' : ''}" data-ct="${c.linha}" aria-pressed="${c.pago}"><span class="ck">${c.pago ? '✓' : ''}</span><div>${esc(c.desc)}<div class="s">${esc(c.data)}${c.pago && c.marcado ? ' · paga em ' + esc(c.marcado) : ''}</div></div><span>${R(c.valor)}</span></button>`;
  $('contas').innerHTML = `<div class="c"><h2>A pagar</h2>${D.pag.abertos.map(cpg).join('') || '<div class="s">Nada a pagar.</div>'}<div class="ac"><button data-x="conta">Anotar uma conta</button></div></div><div class="c"><h2>Pagas</h2>${D.pag.pagos.map(cpg).join('') || '<div class="s">Nenhuma ainda.</div>'}</div><div class="s" style="padding:0 4px">Toque para marcar ou desmarcar como paga. Isto é uma lista de contas; para contar como gasto, use Lançar.</div>`;
  if (!$('q')) { $('gastos').innerHTML = '<div id="pen"></div><input class="cx" id="q" type="search" placeholder="Buscar gasto" aria-label="Buscar gasto" style="margin-bottom:10px"><div id="ex"></div>'; $('q').value = busca; $('q').oninput = e => { busca = e.target.value.toLowerCase(); extrato(); }; }
  extrato();
  document.querySelectorAll('main section').forEach(x => x.classList.toggle('on', x.id === aba));
  document.querySelectorAll('nav [data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === aba));
}
function subs(x) {
  return `<div class="subs">${(x.det || []).filter(d => d.p || d.r || d.ed).map(d => `<${d.ed ? `button data-ed="${esc(x.n)}|${esc(d.n)}"` : 'div'} class="l"><span>${esc(d.n)} <span class="s">${R0(d.r)} de <span class="${d.ed ? 'edt' : ''}">${R0(d.p)}</span></span></span>${resto(d.p, d.r)}</${d.ed ? 'button' : 'div'}>`).join('')}<div class="s">Toque num item para mudar o previsto.</div></div>`;
}
// "superm 139,72 x Feijoada" -> partes para mostrar
function partes(t) {
  const est = /^Estornado: /.test(t), m = /^(.*?)\s+(-?[\d.]+(?:,\d+)?)(?:\s+([pxPX])(?=\s|$))?\s*(.*)$/.exec(t.replace(/^Estornado: /, ''));
  if (!m) return { n: t, v: null, c: '', d: '' };
  const c = D.cats.find(y => y.chave.toLowerCase() === m[1].toLowerCase());
  return { chave: c ? c.chave : '', n: (est ? 'Estorno: ' : '') + (c ? rotulo(c) : m[1].charAt(0).toUpperCase() + m[1].slice(1)), v: num(m[2]) * (est ? -1 : 1), c: (m[3] || '').toLowerCase(), d: m[4] };
}
const rotulo = c => c.nome || c.chave.charAt(0).toUpperCase() + c.chave.slice(1);
function extrato() {
  const er = fila.map(x => `<div class="c ${x.erro ? 'er2' : 'av'}"><b>${esc(x.rot)}</b><div>${x.erro ? esc(x.erro) : 'Aguardando envio'}</div>${x.erro ? `<div class="ac"><button data-fr="${x.id}">Tentar de novo</button><button class="pr" data-fd="${x.id}">Descartar</button></div>` : ''}</div>`).join('');
  $('pen').innerHTML = er + D.pend.map(p => `<div class="c"><div class="l"><b>${esc(p.loja || p.titulo || p.app)}</b><b>${p.valor != null ? R(p.valor) : '?'}</b></div><div class="s">${esc(p.quando)} · ${esc(p.texto)}</div><div class="ac"><button class="ch" data-pc="${p.linha}">Conferir e lançar</button><button class="pr" data-pd="${p.linha}">Descartar</button></div></div>`).join('');
  const l = D.ultimos.map(x => ({ ...x, q: partes(x.texto) })).filter(x => (x.q.n + ' ' + x.texto).toLowerCase().includes(busca)), hj = hoje(), hd = hj.slice(8) + '/' + hj.slice(5, 7);
  $('ex').innerHTML = [...new Set(l.map(x => x.data))].map(d => `<div class="c"><h2>${d === hd ? 'Hoje' : esc(d)}</h2>${l.filter(x => x.data === d).map(x => { const f = /\[desfeito/i.test(x.desc); return `<button class="it" data-lc="${x.linha}"><div class="${f ? 'fx' : ''}">${esc(x.q.n)}<div class="s">${esc([x.q.d, x.q.c ? cart(x.q.c) : 'À vista', x.sit !== 'Lançado' ? x.sit : '', f ? 'desfeito' : ''].filter(Boolean).join(' · '))}</div></div><span class="${f ? 'fx' : ''}">${x.q.v === null ? '' : R(x.q.v)}</span></button>`; }).join('')}</div>`).join('') || '<div class="c s">Nenhum gasto encontrado.</div>';
}

// ---------- lançar ----------
function abrirF(x) { F = { t: 'g', txt: '', cat: '', pag: '', data: hoje(), desc: '', ...x }; verTodas = false; $('folha').classList.add('on'); folha(); if (!F.txt) $('v').focus(); }
const ehInv = c => /^investimento$/i.test(c), ehRes = c => /^resgate/i.test(c);
function opcoes() {
  if (F.t === 'g') return D.cats.filter(c => !ehInv(c.chave)).map(c => ({ k: c.chave, n: rotulo(c), u: c.uso || 0 })).sort((a, b) => b.u - a.u);
  if (F.t === 'e') return D.tipos.filter(t => !ehRes(t)).map(t => ({ k: t, n: t }));
  return [{ k: 'Investimento', n: 'Aporte' }, { k: D.tipos.find(ehRes) || 'Resgate de investimento', n: 'Resgate' }];
}
function folha() {
  let ops = opcoes(), corta = F.t === 'g' && !verTodas && ops.length > 10;
  if (corta) { const s = ops.find(o => o.k === F.cat); ops = ops.slice(0, 9); if (s && !ops.includes(s)) ops.push(s); }
  $('folha').firstChild.innerHTML = `<button class="x" data-x="fechar" aria-label="Fechar">×</button><h2 style="margin:4px 0 14px;font-size:20px">${F.pend ? 'Confirmar compra' : 'Lançar'}</h2>
  ${F.pend ? '' : `<div class="seg">${[['g', 'Gasto'], ['e', 'Entrada'], ['i', 'Investir']].map(x => `<button data-t="${x[0]}" class="${F.t === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div>`}
  <div class="val"><label for="v">R$</label><input id="v" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(F.txt)}"></div>
  <div class="rot">${F.t === 'g' ? 'Com o quê?' : 'Tipo'}</div><div class="chips">${ops.map(o => `<button data-c="${esc(o.k)}" class="${F.cat === o.k ? 'on' : ''}">${esc(o.n)}</button>`).join('')}${corta ? '<button data-x="todas">Mais…</button>' : ''}</div>
  ${F.t === 'g' && !/^fatura /i.test(F.cat) ? `<div class="rot">Paguei com</div><div class="chips">${[['', 'Dinheiro, Pix ou débito'], ['x', cart('x')], ['p', cart('p')]].map(p => `<button data-pg="${p[0]}" class="${F.pag === p[0] ? 'on' : ''}">${p[1]}</button>`).join('')}</div>` : ''}
  <div class="duas"><div><div class="rot"><label for="d">Dia</label></div><input class="cx" type="date" id="d" value="${esc(F.data)}" min="2026-12-01" max="2027-12-31"></div><div><div class="rot"><label for="o">Observação</label></div><input class="cx" id="o" autocomplete="off" placeholder="opcional" value="${esc(F.desc)}"></div></div>
  <div class="ok"><div class="inf" id="inf"></div><button id="sv">Lançar</button></div>`;
  $('v').oninput = e => { F.txt = e.target.value; info(); }; $('d').onchange = e => { F.data = e.target.value || hoje(); info(); }; $('o').oninput = e => F.desc = e.target.value; info();
}
// Mesma regra da planilha: compra no cartão depois do fechamento entra no mês seguinte.
function mesDe(data, pag) { const [a, m, d] = data.split('-').map(Number), f = pag ? D.fech[pag] : null; let x = (a - 2027) * 12 + m; if (f && d > f) x++; return x; }
function info() {
  const v = num(F.txt), fat = /^fatura /i.test(F.cat), rep = /^repos/i.test(F.cat), m = mesDe(F.data, F.t === 'g' && !fat ? F.pag : '');
  let h = !(v > 0) ? 'Digite o valor.' : !F.cat ? 'Escolha ' + (F.t === 'g' ? 'com o que gastou.' : 'o tipo.') : '', ok = !h;
  if (ok && (m < 0 || m > 12)) { h = 'Esse dia cai fora da planilha (dez/2026 a dez/2027).'; ok = false; }
  if (ok && rep && F.t === 'g' && !F.pag) { h = 'Reposição é compra no cartão: escolha o cartão.'; ok = false; }
  if (ok) {
    h = fat ? 'Só registra que a fatura foi paga. Não conta como gasto.' : `Entra em <b>${nomeMes(m)}</b>${F.t === 'g' && F.pag && m !== mesDe(F.data, '') ? ` (a fatura fechou no dia ${D.fech[F.pag]})` : ''}.`;
    const c = F.t === 'g' && D.cats.find(x => x.chave === F.cat), g = c && c.g && D.g[m], d = g && (item(g, c.g)?.det || []).find(x => x.n === c.i);
    if (d) { const s = d.p - d.r - v; h += s < -.005 ? ` ${esc(d.n)} <b class="neg">passa ${R(-s)}</b> do previsto.` : ` Depois deste, restam <b>${R(s)}</b> em ${esc(d.n)}.`; }
  }
  $('inf').innerHTML = h; $('sv').disabled = !ok;
}
function lancar() {
  const v = num(F.txt), o = opcoes().find(x => x.k === F.cat), rot = `${o ? o.n : F.cat} ${R(v)}`, desc = F.desc.trim(), x = F; fecharF();
  aviso(rot + ': enviando…');
  if (x.pend) return enfileirar('pgConfirmarPendente', [{ linha: x.pend.linha, texto: x.pend.texto, valor: br(v), cat: x.cat, cartao: x.pag, data: x.data, loja: desc }], rot);
  if (x.t === 'e' || ehRes(x.cat)) return enfileirar('pgLancarEntrada', [{ valor: br(v), tipo: x.cat, data: x.data, desc }], rot);
  enfileirar('pgLancar', [{ valor: br(v), cat: x.cat, cartao: x.t === 'g' ? x.pag : '', data: x.data, desc }], rot);
}
function fecharF() { $('folha').classList.remove('on'); F = null; }
function caixa(t, h) { $('folha').firstChild.innerHTML = `<button class="x" data-x="fechar" aria-label="Fechar">×</button><h2 style="margin:4px 0 14px;font-size:20px">${t}</h2>${h}`; $('folha').classList.add('on'); }

// ---------- outras ações ----------
function verLanc(l) {
  const x = D.ultimos.find(y => y.linha == l), q = partes(x.texto);
  caixa(esc(q.n), `<div class="gr">${q.v === null ? '' : R(q.v)}</div><p>${esc([x.data, q.d, x.sit].filter(Boolean).join(' · '))}</p><p class="s">${esc(x.texto)}<br>${esc(x.onde)}</p>` +
    (x.podeDesfazer ? `<div class="ac"><button class="pr" data-df="${x.linha}">Desfazer este gasto</button></div><p class="s">Lança o mesmo valor ao contrário, na data original. Para corrigir, desfaça e lance de novo.</p>` : '<p class="s">Este lançamento não pode ser desfeito pelo app.</p>'));
}
async function desfazerL(l) {
  const x = D.ultimos.find(y => y.linha == l), q = partes(x.texto); fecharF();
  if (await agir('pgDesfazer', [x.linha, x.texto])) aviso(q.n + ' desfeito.', 'Lançar de novo', () => abrirF({ txt: q.v ? br(q.v) : '', cat: q.chave, pag: q.c, desc: q.d }));
}
async function previsto(g, i) {
  const m = mes; caixa('Previsto de ' + esc(i), '<p class="s">Lendo a planilha…</p>');
  try {
    const r = await api('pgPrevistoInfo', [m, g, i]); if (!$('folha').classList.contains('on')) return;
    if (!r.ok) return caixa('Previsto de ' + esc(i), `<p>${esc(r.motivo)}</p>`);
    caixa('Previsto de ' + esc(i), `<div class="s">${nomeMes(m)}</div><div class="val"><label for="pv">R$</label><input id="pv" inputmode="decimal" autocomplete="off" value="${br(r.valor)}"></div>${r.aviso ? `<div class="inf av" style="margin-top:14px">${esc(r.aviso)}</div>` : ''}<div class="ok"><button id="pvs">Salvar previsto</button></div>`);
    $('pv').select(); $('pvs').onclick = () => { const v = $('pv').value; fecharF(); agir('pgSalvarPrevisto', [m, g, i, v], x => { if (x && x.agora != null) aviso(`${i}: previsto era ${R(x.antes)}, agora ${R(x.agora)}.`); }); };
  } catch (e) { caixa('Previsto de ' + esc(i), `<p>${esc(e.message)}</p>`); }
}
function novaConta() {
  caixa('Anotar uma conta', `<div class="rot"><label for="cn">Conta</label></div><input class="cx" id="cn" autocomplete="off"><div class="duas"><div><div class="rot"><label for="cv">Valor (R$)</label></div><input class="cx" id="cv" inputmode="decimal" autocomplete="off" placeholder="0,00"></div><div><div class="rot"><label for="cd">Vence em</label></div><input class="cx" type="date" id="cd" value="${hoje()}"></div></div><div class="ok"><button id="cs">Anotar</button></div>`);
  $('cn').focus(); $('cs').onclick = () => { const n = $('cn').value.trim(), v = num($('cv').value), d = $('cd').value; if (!n || !(v > 0) || !d) return aviso('Preencha a conta, o valor e o dia.'); fecharF(); agir('pgPagNovo', [{ desc: n, data: d, valor: br(v), pago: false }]); };
}
function marcar(l) {
  const c = D.pag.abertos.concat(D.pag.pagos).find(x => x.linha == l); if (!c || c.ocup) return; c.ocup = true;
  agir('pgPagMarcar', [c.linha, c.desc, !c.pago]).then(() => { c.ocup = false; });
}
$('ant').onclick = () => irMes(mes - 1); $('prox').onclick = () => irMes(mes + 1);
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !D || $('tranca').classList.contains('on')) return; const d = b.dataset;
  if (b.id === 'lancar') abrirF();
  else if (b.id === 'sv') lancar();
  else if (d.p || d.ir) { aba = d.p || d.ir; tela(); scrollTo(0, 0); }
  else if (d.at) { enviarFila(); atualizar(); }
  else if (d.gr) { aberto = aberto === d.gr ? '' : d.gr; tela(); }
  else if (d.ed) previsto(...d.ed.split('|'));
  else if (d.ct) marcar(d.ct);
  else if (d.lc) verLanc(d.lc);
  else if (d.df) desfazerL(d.df);
  else if (d.t) { F.t = d.t; F.cat = d.t === 'i' ? 'Investimento' : ''; folha(); }
  else if (d.c) { F.cat = d.c; folha(); }
  else if (d.pg !== undefined) { F.pag = d.pg; folha(); }
  else if (d.fr) { const x = fila.find(y => y.id === d.fr); delete x.erro; tela(); enviarFila(); }
  else if (d.fd) { fila = fila.filter(y => y.id !== d.fd); guardar('fin_fila', fila); tela(); }
  else if (d.pc) { const p = D.pend.find(y => y.linha == d.pc); abrirF({ pend: p, txt: p.valor != null ? br(p.valor) : '', cat: p.cat || '', pag: p.cartao || '', data: p.dataISO || hoje(), desc: p.loja || '' }); }
  else if (d.pd) { const p = D.pend.find(y => y.linha == d.pd); if (d.cf) agir('pgDescartarPendente', [p.linha, p.texto]); else { d.cf = 1; b.textContent = 'Confirmar'; } }
  else if (d.x === 'fechar') fecharF();
  else if (d.x === 'todas') { verTodas = true; folha(); }
  else if (d.x === 'conta') novaConta();
  else if (d.x === 'pin') telaCriarPin(con, true);
  else if (d.x === 'sair') { if (d.cf) { esquecer(); mes = null; telaConectar(); } else { d.cf = 1; b.textContent = fila.length ? 'Há envio pendente. Confirmar?' : 'Confirmar'; } }
});
if ('serviceWorker' in navigator && !document.documentElement.dataset.teste) navigator.serviceWorker.register('sw.js').catch(() => { });
if (LS.getItem('fin_sal') && LS.getItem('fin_con')) telaPin(); else telaConectar();
}
