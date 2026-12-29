'use strict';
// Finanças 27 – app. Aqui não há dado nem chave: a chave chega pelo código de conexão e fica
// criptografada neste celular com a digital (ou com um PIN, onde não há digital). Quem calcula e grava é sempre o script da planilha.
{
const $ = i => document.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const dois = n => String(n).padStart(2, '0');
let oculto = localStorage.getItem('fin_oculto') === '1';
const R = v => oculto ? 'R$ •••' : (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const R0 = v => oculto ? 'R$ •••' : (Math.round(v) < 0 ? '−' : '') + 'R$ ' + Math.abs(Math.round(v)).toLocaleString('pt-BR');
const MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const nomeMes = m => m === 0 ? 'Dezembro 2026' : MES[m - 1] + ' 2027';
const isoDe = d => d.getFullYear() + '-' + dois(d.getMonth() + 1) + '-' + dois(d.getDate()), hoje = () => isoDe(new Date());
const num = s => { s = String(s).replace(/R\$|\s/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); const v = Number(s); return isFinite(v) ? Math.round(v * 100) / 100 : 0; };
const semV = s => oculto ? String(s ?? '').replace(/\d[\d.]*,\d{2}/g, '•••') : s;
// Recursos que podem ser desligados em Saldo > Recursos.
const OPS = { livre: 'Livre para gastar', relat: 'Relatório mês a mês', metas: 'Metas de economia', parc: 'Compra parcelada', olho: 'Botão de ocultar valores' };
const opsFora = () => { try { return JSON.parse(localStorage.getItem('fin_ops')) || []; } catch { return []; } }, op = k => !opsFora().includes(k);
const br = v => Number(v).toFixed(2).replace('.', ',');

// ---------- cofre: chave e últimos números, criptografados ----------
const APP = 'Finanças 27', sorte = n => crypto.getRandomValues(new Uint8Array(n));
const LS = localStorage, b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
let K = null, con = null, D = null, fila = [];
async function chaveDoPin(pin, sal) {
  const m = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 600000 }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function cifrar(obj, k) {
  const iv = sorte(12), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))));
  let s = ''; for (let i = 0; i < c.length; i += 8192) s += String.fromCharCode(...c.subarray(i, i + 8192));
  return b64(iv) + '.' + btoa(s);
}
// Se a chave do cofre mudou no meio, criptografa de novo com a chave atual.
async function guardar(nome, obj) { for (let k; (k = K);) { const v = await cifrar(obj, k); if (K === k) return LS.setItem(nome, v); } }
async function ler(nome, k = K) {
  const v = LS.getItem(nome); if (!v) return null;
  const [iv, c] = v.split('.');
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, k, un64(c))));
}
function esquecer() { pop.classList.remove('on'); soltarDigital(digGuardada()); ['fin_sal', 'fin_dig', 'fin_con', 'fin_dados', 'fin_fila', 'fin_erros', 'fin_depois', 'fin_not'].forEach(k => LS.removeItem(k)); K = con = D = null; fila = []; }
// ---------- digital: a chave do cofre sai do próprio celular, só depois da digital (ou do bloqueio de tela) ----------
async function temDigital() { try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch { return false; } }
const semDigital = () => Object.assign(new Error('Este aparelho não libera a digital para o app.'), { sem: true });
const erroDigital = e => e.name === 'NotAllowedError' ? 'A digital não foi confirmada. Toque para tentar de novo.' : e.sem || e.rede || e.cod ? e.message : 'Não consegui usar a digital. Tente de novo.';
async function criarDigital() {
  const sal = sorte(32), c = await navigator.credentials.create({ publicKey: { challenge: sorte(32), rp: { id: location.hostname, name: APP }, user: { id: sorte(16), name: APP, displayName: APP }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }, extensions: { prf: { eval: { first: sal } } } } });
  const d = { id: b64(c.rawId), sal: b64(sal) }, p = c.getClientExtensionResults().prf;
  if (!p || !(p.enabled || p.results)) { soltarDigital(d); throw semDigital(); }
  return d;
}
let abDig = null;
async function lerDigital(d) {
  if (abDig) abDig.abort(); const ab = abDig = new AbortController();
  const c = await navigator.credentials.get({ signal: ab.signal, publicKey: { challenge: sorte(32), rpId: location.hostname, timeout: 60000, userVerification: 'required', allowCredentials: [{ type: 'public-key', id: un64(d.id), transports: ['internal'] }], extensions: { prf: { eval: { first: un64(d.sal) } } } } });
  const p = c.getClientExtensionResults().prf; if (!p || !p.results || !p.results.first) throw semDigital();
  const m = await crypto.subtle.importKey('raw', p.results.first, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: un64(d.sal), info: new TextEncoder().encode('fin-cofre') }, m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const digGuardada = () => { try { return JSON.parse(LS.getItem('fin_dig')); } catch { return null; } };
// Avisa o gerenciador de senhas do celular que esta chave não serve mais.
function soltarDigital(d) { try { if (d && PublicKeyCredential.signalUnknownCredential) PublicKeyCredential.signalUnknownCredential({ rpId: location.hostname, credentialId: b64(un64(d.id)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') }).catch(() => { }); } catch { } }
// Troca a chave do cofre: prepara tudo antes e grava de uma vez. Lançamentos à espera de envio vão junto.
async function trocarCofre(k, c, marca) {
  const velha = digGuardada(), foto = () => JSON.stringify([fila, D]); let f, v;
  do { f = foto(); v = { fin_con: await cifrar(c, k), fin_fila: await cifrar(fila, k), ...(D ? { fin_dados: await cifrar(D, k) } : {}), ...marca }; } while (f !== foto());
  ['fin_sal', 'fin_dig', 'fin_erros', 'fin_dados'].forEach(n => LS.removeItem(n)); Object.keys(v).forEach(n => LS.setItem(n, v[n]));
  K = k; con = c; if (velha) soltarDigital(velha);
}
// Primeira conexão: só guarda o acesso depois que a planilha respondeu.
async function ligar(k, c, marca, trocar) {
  let ini = null; if (!trocar) { con = c; ini = await api('appInicio', []); receber(ini); }
  await trocarCofre(k, c, marca); if (ini) api('appPareado', []).catch(() => { });
  entrar();
}

function tranca(h) { $('tranca').firstChild.innerHTML = '<img src="icone-192.png" alt="">' + h; $('tranca').classList.add('on'); const i = $('tranca').querySelector('input'); if (i) i.focus(); }
const erroT = t => { const e = $('er'); if (e) e.textContent = t; };
function telaConectar() {
  tranca(`<h1>Conectar à planilha</h1><p>Cole o código que está na aba oculta "_app" da Finanças 27, célula B1.</p><input id="cod" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Código de conexão" aria-label="Código de conexão"><button id="ok1">Continuar</button><div class="er" id="er" role="alert"></div>`);
  $('ok1').onclick = () => {
    let u, k; try { [u, k] = atob($('cod').value.trim().replace(/-/g, '+').replace(/_/g, '/')).split('|'); } catch { }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u || '') || !/^[0-9a-f]{64}$/.test(k || '')) return erroT('Esse código não está completo. Copie a célula B1 inteira.');
    temDigital().then(t => t ? telaNovaDigital({ u, k }) : telaCriarPin({ u, k }));
  };
}
const telaAbrir = () => digGuardada() ? telaDigital() : telaPin();
function telaNovaDigital(c, nao) {
  let d = null, k = null;
  tranca(`<h1>Abrir com a digital</h1><p>O celular vai pedir a digital duas vezes: uma para criar o acesso e outra para conferir.</p><button id="dg">Usar a digital</button><div class="er" id="er" role="alert"></div><button class="lv" id="nao">${nao ? 'Agora não' : 'Usar um PIN'}</button>`);
  const b = $('dg'); $('nao').onclick = nao || (() => telaCriarPin(c));
  b.onclick = async () => {
    b.disabled = true; erroT('');
    try { d = d || await criarDigital(); k = k || await lerDigital(d); if ($('dg') !== b) return; if (!nao) erroT('Conectando… a primeira vez demora um pouco.'); await ligar(k, c, { fin_dig: JSON.stringify(d) }, !!nao); if (nao) aviso('Pronto: agora o app abre com a digital.'); }
    catch (e) { if ($('dg') !== b || e.name === 'AbortError') return; b.disabled = false; if (e.sem) { soltarDigital(d); d = null; } erroT(erroDigital(e) + (e.sem ? (nao ? ' Continue com o PIN.' : ' Use um PIN.') : '')); }
  };
}
async function abrirCofre(k) { con = await ler('fin_con', k); K = k; fila = (await ler('fin_fila').catch(() => null)) || []; D = await ler('fin_dados').catch(() => null); }
function telaDigital() {
  tranca(`<h1>Finanças 27</h1><p>Use a digital para abrir.</p><button id="dg">Abrir com a digital</button><div class="er" id="er" role="alert"></div><button class="lv" id="esq">Não consigo abrir</button>`);
  const b = $('dg'), vai = async so => {
    b.disabled = true; erroT('');
    try { const k = await lerDigital(digGuardada()); if ($('dg') !== b) return; await abrirCofre(k); entrar(); }
    catch (e) { if ($('dg') !== b) return; b.disabled = false; if (!so) erroT(erroDigital(e)); }
  };
  b.onclick = () => vai(); esqueceu(); vai(true);
}
function esqueceu() { $('esq').onclick = () => { if ($('esq').dataset.c) { esquecer(); telaConectar(); } else { $('esq').dataset.c = 1; $('esq').textContent = 'Toque de novo para apagar a conexão e usar um código novo. Lançamentos ainda não enviados se perdem.'; } }; }
function telaCriarPin(c, trocar) {
  tranca(`<h1>Crie um PIN de 6 números</h1><p>Ele será pedido sempre que o app abrir.</p><input id="p1" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="PIN"><p style="margin:14px 0 8px">Repita o PIN</p><input id="p2" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="Repita o PIN"><button id="ok2">${trocar ? 'Trocar o PIN' : 'Conectar'}</button><div class="er" id="er" role="alert"></div>`);
  $('ok2').onclick = async () => {
    const p = $('p1').value; if (!/^\d{6}$/.test(p)) return erroT('Use 6 números.');
    if (/^(\d)\1{5}$/.test(p) || '01234567890 9876543210'.includes(p)) return erroT('Escolha um PIN menos óbvio.');
    if (p !== $('p2').value) return erroT('Os dois PINs não são iguais.');
    $('ok2').disabled = true; erroT(trocar ? '' : 'Conectando… a primeira vez demora um pouco.');
    try {
      const sal = sorte(16); await ligar(await chaveDoPin(p, sal), c, { fin_sal: b64(sal), fin_erros: '0', ...(trocar ? { fin_depois: '1' } : {}) }, trocar);
    } catch (e) { $('ok2').disabled = false; erroT(e.message); }
  };
}
function telaPin() {
  tranca(`<h1>Finanças 27</h1><p>Digite o PIN</p><input id="p1" class="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="PIN"><div class="er" id="er" role="alert"></div><button class="lv" id="esq">Esqueci o PIN</button>`);
  $('p1').oninput = async () => {
    const p = $('p1').value; if (p.length < 6) return;
    $('p1').disabled = true;
    try {
      await abrirCofre(await chaveDoPin(p, un64(LS.getItem('fin_sal')))); LS.setItem('fin_erros', '0');
      if (!LS.getItem('fin_depois') && await temDigital()) return telaNovaDigital(con, () => { LS.setItem('fin_depois', '1'); entrar(); });
      entrar();
    } catch {
      const n = Number(LS.getItem('fin_erros') || 0) + 1; LS.setItem('fin_erros', n);
      if (n >= 10) { esquecer(); telaConectar(); return erroT('Dez erros: a conexão foi apagada deste celular. Seus dados continuam na planilha.'); }
      $('p1').disabled = false; $('p1').value = ''; $('p1').focus(); erroT('PIN errado.' + (n >= 5 ? ` Restam ${10 - n} tentativas.` : ''));
    }
  };
  esqueceu();
}
function entrar() { $('tranca').classList.remove('on'); $('tranca').firstChild.innerHTML = ''; if (D && mes === null) mes = D.atual; tela(); enviarFila(); if (!D || Date.now() - D.t > 5000) atualizar(); }
let saiu = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saiu = Date.now(); return; }
  if (!K) return;
  if (Date.now() - saiu > 5 * 60000) { K = con = D = null; fila = []; popup(); $('folha').classList.remove('on'); $('msg').classList.remove('on'); document.querySelectorAll('main section').forEach(s => s.innerHTML = ''); telaAbrir(); }
  else { enviarFila(); if (D && Date.now() - D.t > 120000) atualizar(); }
});
addEventListener('online', () => { if (K) enviarFila(); });

// ---------- conversa com a planilha ----------
async function pedir(fn, args, id, ini) {
  const ab = new AbortController(), t = setTimeout(() => ab.abort(), 60000); let o;
  try { const r = await fetch(con.u, { method: 'POST', body: JSON.stringify({ k: con.k, fn, args, id, ini }), signal: ab.signal, credentials: 'omit' }); o = await r.json(); }
  catch { const e = new Error('Sem conexão com a planilha.'); e.rede = true; throw e; }
  finally { clearTimeout(t); }
  if (!o.ok) { const e = new Error(o.erro || 'Erro na planilha.'); e.cod = o.cod; e.rede = o.cod === 'andando' || o.cod === 'fora'; throw e; }
  return o;
}
const api = async (fn, args) => (await pedir(fn, args)).r;
// Grava e já recebe os números novos na mesma resposta. novo = false: é preciso atualizar em outro pedido.
async function gravar(fn, args, id, pede = true) {
  const m = mes, o = await pedir(fn, args, id, pede ? m : undefined);
  if (!K || !o.ini || m !== mes) return { r: o.r, novo: false };
  ++vez; buscando = false; falha = ''; receber(o.ini); await guardar('fin_dados', D);
  return { r: o.r, novo: true };
}
let mes = null, aba = 'inicio', aberto = '', busca = '', buscando = false, falha = '', F = null, desfaz = null, tm, verTodas = false;
function receber(i) {
  D = { t: Date.now(), atual: i.grupos.atual, g: { ...(D ? D.g : {}), [i.grupos.mes]: i.grupos, ...(i.outro ? { [i.outro.mes]: i.outro } : {}) }, cats: i.cats, tipos: i.tipos, cart: i.cart, fech: i.fech, ultimos: i.ultimos, pag: i.pag, pend: i.pend, fat: i.fat || [], rep: i.rep || [], metas: i.metas || [] };
  if (mes === null) mes = D.atual;
}
let vez = 0;
async function atualizar() {
  const v = ++vez, m = mes; buscando = true; falha = ''; estado();
  try {
    const i = await api('appInicio', m === null ? [] : [m]); if (!K || v !== vez) return;
    receber(i);
    if (m !== null && m !== D.atual && !i.outro) { const g = await api('pgGrupos', [m]); if (!K || v !== vez) return; D.g[m] = g; }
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
  if (enviando || !K) return; enviando = true; let velho = false;
  try {
    for (let x; K && (x = fila.find(y => !y.erro));) {
      try {
        const { r, novo } = await gravar(x.fn, x.args, x.id, fila.filter(y => !y.erro).length === 1); if (!K) return;
        fila = fila.filter(y => y !== x); velho = !novo; await guardar('fin_fila', fila);
        const m = typeof r === 'string' ? r : r.msg; notificar('Lançado: ' + x.rot);
        if (x.fn === 'pgConfirmarPendente') D.pend = D.pend.filter(p => !(p.linha == x.args[0].linha && p.texto === x.args[0].texto));
        if (r && r.linha) aviso(m, 'Desfazer', () => agir('pgDesfazerEntrada', [r.linha, r.tipo, r.valor])); else aviso(m.replace(/^(.*?): lançado → /, '$1 lançado: '));
      } catch (e) {
        if (!K) return;
        if (e.rede) { falha = e.message; break; }
        x.erro = e.message; await guardar('fin_fila', fila); notificar('Não lançou: ' + x.rot + '. Abra o app para ver.'); aviso('Não lançou: ' + e.message, 'Ver', () => { aba = 'gastos'; });
      }
    }
  } finally { enviando = false; if (K) tela(); }
  if (velho) atualizar();
}
async function agir(fn, args, depois) {
  aviso('Gravando…');
  try { const { r, novo } = await gravar(fn, args, crypto.randomUUID()); if (!K) return true; const m = typeof r === 'string' ? r : (r && r.msg) || 'Gravado.'; aviso(m); if (fn === 'pgPagMarcar' && /lançada como gasto/.test(m)) notificar(m); if (depois) depois(r); if (novo) tela(); else atualizar(); return true; }
  catch (e) { aviso(e.rede ? 'Sem resposta. Atualize para conferir se gravou.' : e.message); return false; }
}
// Notificação do celular quando um lançamento é gravado (ou recusado). Liga em Saldo > Este celular.
const temNot = () => 'Notification' in window && 'serviceWorker' in navigator;
const notLigada = () => temNot() && Notification.permission === 'granted' && LS.getItem('fin_not') === '1';
function notificar(t) { if (notLigada()) navigator.serviceWorker.ready.then(r => r.showNotification('Finanças 27', { body: t, icon: 'icone-192.png', tag: 'lanc-' + Date.now() })).catch(() => { }); }
async function trocarNot() {
  if (notLigada()) { LS.removeItem('fin_not'); aviso('Notificações desligadas.'); return tela(); }
  const p = await Notification.requestPermission();
  if (p !== 'granted') return aviso('O celular não permitiu. Libere as notificações deste app nas configurações do Android.');
  LS.setItem('fin_not', '1'); aviso('Notificações ligadas.'); notificar('Pronto. Aviso aqui a cada lançamento gravado.'); tela();
}
function aviso(t, b, f) { $('msg').firstChild.textContent = t; const bt = $('msg').lastChild; bt.textContent = b || ''; bt.style.display = b ? '' : 'none'; desfaz = f; $('msg').classList.add('on'); clearTimeout(tm); tm = setTimeout(() => $('msg').classList.remove('on'), b ? 9000 : 6000); }
$('msg').lastChild.onclick = () => { $('msg').classList.remove('on'); if (desfaz) desfaz(); tela(); };

// ---------- telas ----------
function estado() {
  const n = fila.filter(x => !x.erro).length, h = D && D.g[mes] ? D.g[mes].hora : '';
  $('est').innerHTML = (n ? `<b>${n} lançamento${n > 1 ? 's' : ''} aguardando envio.</b> ` : '') + (buscando ? 'Atualizando…' : falha ? esc(falha) + (h ? ' Números de ' + esc(h) + '.' : '') : h ? 'Atualizado em ' + esc(h) : '') + (buscando ? '' : '<button data-at="1">Atualizar</button>') + (D && op('olho') ? `<button data-x="olho">${oculto ? 'Mostrar valores' : 'Ocultar valores'}</button>` : '');
}
const barra = (g, p) => `<div class="b ${g > p + .005 ? 'x' : ''}"><i style="width:${Math.max(0, Math.min(100, p > 0 ? 100 * g / p : g > 0 ? 100 : 0))}%"></i></div>`;
const resto = (p, g) => g > p + .5 ? `<span class="neg">passou ${R0(g - p)}</span>` : `<span>restam ${R0(p - g)}</span>`;
const FORA = ['Entrada', 'Saída', 'Saldo investido', 'Saldo', 'Reposição', 'Aporte do mês'];
const cart = k => (D.cart || {})[k] || 'Cartão ' + k.toUpperCase();
function item(g, n) { const x = g && g.lista.find(y => y.n === n); return x || null; }
function tela() { telas(); popup(); }
function telas() {
  estado(); if (!D) { $('mes').textContent = 'Finanças 27'; return; }
  $('mes').textContent = nomeMes(mes); $('ant').disabled = mes <= 0; $('prox').disabled = mes >= 12;
  const g = D.g[mes];
  if (!g) { $('inicio').innerHTML = $('saldo').innerHTML = `<div class="c s">${buscando ? 'Buscando os números…' : 'Sem números deste mês no celular.'}</div>`; }
  else {
    const ab = D.pag.abertos;
    const topo = (n, rot, cor) => { const x = item(g, n); return x ? `<div class="es"><div class="s">${rot}</div><div class="gr ${cor}">${R0(x.r)}</div><div class="s">previsto ${R0(x.p)}</div></div>` : ''; };
    // Gasto x meta: não é o total de Saídas, que inclui o investimento.
    const mg = ((item(g, 'Saída') || {}).det || []).find(x => x.n === 'Meta gasto');
    $('inicio').innerHTML = `<div class="c">${topo('Entrada', 'Entradas', 'pos')}${topo('Saída', 'Saídas', 'neg')}${mg ? `<div style="margin-top:12px"><div class="l"><b>Gasto do mês</b>${resto(mg.p, mg.r)}</div>${barra(mg.r, mg.p)}<div class="s" style="margin-top:6px">${R0(mg.r)} da meta de ${R0(mg.p)}, sem contar investimento</div></div>` : ''}</div>` +
      telaLivre(g, mg) +
      (ab.length ? `<button class="c it" data-ir="contas" style="border:0;background:#fff;padding:14px"><div><b>${ab.length} conta${ab.length > 1 ? 's' : ''} a pagar</b><div class="s">${ab.slice(0, 3).map(c => esc(c.desc)).join(', ')}</div></div><span>${R0(ab.reduce((s, c) => s + c.valor, 0))} ›</span></button>` : '') +
      (pends().length ? `<button class="c it" data-ir="gastos" style="border:0;background:#fff;padding:14px"><div><b>${pends().length} ${pends().length > 1 ? 'movimentos' : 'movimento'} do banco para confirmar</b></div><span>›</span></button>` : '') +
      telaRep() +
      telaFat() +
      cartaoInv(g) +
      `<div class="c"><h2>Onde estou gastando</h2>${g.lista.filter(x => !FORA.includes(x.n)).map(x => `<button class="cat" data-gr="${esc(x.n)}" aria-expanded="${aberto === x.n}"><div class="l"><b>${esc(x.n)}</b>${resto(x.p, x.r)}</div>${barra(x.r, x.p)}</button>` + (aberto === x.n ? subs(x) : '')).join('')}</div>`;
    const lin = (n, rot, k = 'r') => { const x = item(g, n); return x ? `<div class="l" style="padding:9px 0"><span>${rot}<div class="s">previsto ${R0(x.p)}</div></span><span class="${x[k] < 0 ? 'neg' : ''}"><b>${R0(x[k])}</b></span></div>` : ''; };
    const s = item(g, 'Saldo'), iv = item(g, 'Saldo investido');
    $('saldo').innerHTML = `<div class="c"><div class="s">Saldo de ${nomeMes(mes).toLowerCase()}</div><div class="gr ${s && s.r < 0 ? 'neg' : ''}">${R0(s ? s.r : 0)}</div><div class="s">previsto ${R0(s ? s.p : 0)}</div></div>` +
      `<div class="c">${lin('Entrada', 'Entrou')}${lin('Saída', 'Saiu')}${lin('Reposição', 'Reposição recebida')}${lin('Aporte do mês', 'Aporte do mês')}</div>` +
      `<div class="c"><div class="s">Total investido</div><div style="font-size:26px;font-weight:700">${R0(iv ? iv.r : 0)}</div></div>`;
  }
  $('saldo').innerHTML += telaMetas() + (op('relat') ? '<div class="c"><h2>Mês a mês</h2><div class="s">Compare entradas, gastos e categorias dos meses.</div><div class="ac"><button data-x="relat">Abrir relatório</button></div></div>' : '') +
    `<div class="c"><h2>Recursos</h2><div class="s">Toque para ligar ou desligar.</div>${Object.keys(OPS).map(k => `<button class="it" data-op="${k}" aria-pressed="${op(k)}"><span class="ck ${op(k) ? 'lig' : ''}">${op(k) ? '✓' : ''}</span><div>${OPS[k]}</div></button>`).join('')}</div>`;
  $('saldo').innerHTML += '<div class="c"><h2>Este celular</h2><div class="ac" style="flex-wrap:wrap">' + (podeDig && !digGuardada() ? '<button data-x="dig">Usar a digital</button>' : '') + '<button data-x="pin">' + (digGuardada() ? 'Usar PIN no lugar da digital' : 'Trocar o PIN') + '</button>' + (temNot() ? '<button data-x="not">' + (notLigada() ? 'Desligar notificações' : 'Ligar notificações') + '</button>' : '') + '<button class="pr" data-x="sair">Desconectar</button></div></div>';
  $('contas').innerHTML = telaContas();
  if (!$('q')) { $('gastos').innerHTML = '<div id="pen"></div><input class="cx" id="q" type="search" placeholder="Buscar gasto" aria-label="Buscar gasto" style="margin-bottom:10px"><div id="ex"></div>'; $('q').value = busca; $('q').oninput = e => { busca = e.target.value.toLowerCase(); extrato(); }; }
  extrato();
  document.querySelectorAll('main section').forEach(x => x.classList.toggle('on', x.id === aba));
  document.querySelectorAll('nav [data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === aba));
}
// Contas: tocar na caixa marca como paga (e a planilha lança o gasto); os três pontos mudam ou tiram a conta.
function telaContas() {
  const ab = D.pag.abertos, fx = D.pag.fixas || [], h = new Date().setHours(0, 0, 0, 0), falta = ab.reduce((s, c) => s + c.valor, 0);
  const cpg = c => `<div class="ctl"><button class="it ${c.pago ? 'pg' : ''}" data-ct="${c.linha}" aria-pressed="${c.pago}"><span class="ck">${c.pago ? '✓' : ''}</span><div>${esc(c.desc)}<div class="s">${c.pago ? esc(c.data) + (c.marcado ? ' · paga em ' + esc(c.marcado) : '') : c.ord < h ? `<span class="neg">venceu em ${esc(c.data.slice(0, 5))}</span>` : 'vence em ' + esc(c.data.slice(0, 5))}</div></div><span>${c.valor ? R(c.valor) : fatDaConta(c) ? '<span class="s">± ' + R(fatDaConta(c).est) + '</span>' : '<span class="s">pôr valor</span>'}</span></button>${c.pago ? '' : `<button class="pts" data-ce="${c.linha}" aria-label="Mudar ${esc(c.desc)}">⋯</button>`}</div>`;
  return `<div class="c"><h2>A pagar</h2>${falta ? `<div class="s">Faltam ${R(falta)}${ab.some(c => !c.valor) ? ' + as faturas' : ''}</div>` : ''}${ab.map(cpg).join('') || '<div class="s">Nada a pagar.</div>'}<div class="s" style="margin-top:8px">Marque ao pagar: o gasto entra sozinho. Não use Lançar para a mesma conta.</div><div class="ac"><button data-x="conta">Conta só deste mês</button></div></div>` +
    `<div class="c"><h2>Contas mensais</h2>${fx.map(f => `<button class="it" data-fx="${f.id}"><div>${esc(f.nome)}<div class="s">todo dia ${f.dia}</div></div><span>${f.agora ? R(f.agora) : '<span class="s">varia</span>'} ›</span></button>`).join('') || '<div class="s">Nenhuma ainda.</div>'}<div class="ac"><button class="ch" data-x="fixa">Nova conta mensal</button></div></div>` +
    `<div class="c"><h2>Pagas</h2>${D.pag.pagos.map(cpg).join('') || '<div class="s">Nenhuma ainda.</div>'}</div>`;
}
// ---------- reposições a receber ----------
// O que já está na fila de envio sai da lista.
const reps = () => (D.rep || []).filter(r => !fila.some(x => x.fn === 'appReposReceber' && !x.erro && x.args[0].itens.some(i => i.e === r.e && i.linha === r.linha)));
const nomeRep = r => r.nome.replace(/^Reposição \((débito|crédito|à vista) (\d\d\/\d\d)\)/, (_, a, d) => 'Compra ' + (a === 'à vista' ? a : 'no ' + a) + ' ' + d);
const somaRep = l => Math.round(l.reduce((s, r) => s + r.falta, 0) * 100) / 100;
function telaRep() {
  const l = reps(); if (!l.length) return '';
  return `<div class="c"><h2>Reposições a receber</h2><div style="font-size:26px;font-weight:700">${R(somaRep(l))}</div>` + ['PIBI', 'Outros'].map(b => { const x = l.filter(r => r.bloco === b); return x.length ? `<div class="rot">${b === 'PIBI' ? 'Da PIBI' : 'De outros'} · ${R(somaRep(x))}</div>` + x.map(r => `<button class="it" data-rp="${r.e}|${r.linha}"><div>${esc(nomeRep(r))}<div class="s">${nomeMes(r.e).toLowerCase()}${r.falta < r.prev ? ' · falta parte de ' + R(r.prev) : ''}</div></div><span>${R(r.falta)} ›</span></button>`).join('') : ''; }).join('') + '<div class="s" style="margin-top:8px">Recebeu? Toque no item para dar baixa.</div></div>';
}
let G = null;
const chR = r => r.e + '|' + r.linha;
function abrirRep(c) { const r = reps().find(x => chR(x) === c); if (!r) return; G = { b: r.bloco, sel: [c], data: hoje(), txt: br(r.falta) }; folhaRep(); }
function folhaRep() {
  const l = reps().filter(r => r.bloco === G.b), s = l.filter(r => G.sel.includes(chR(r))), um = s.length === 1;
  caixa('Recebi reposição', `<div class="val"><label for="rv">R$</label><input id="rv" inputmode="decimal" autocomplete="off" value="${esc(G.txt)}" ${um ? '' : 'readonly'}></div>
  <div class="s" style="text-align:center">${um ? 'Veio só uma parte? Mude o valor.' : s.length ? 'Soma dos itens marcados.' : 'Marque o que você recebeu.'}</div>
  <div class="rot">O que voltou?</div>${l.map(r => `<button class="it" data-rs="${chR(r)}" aria-pressed="${s.includes(r)}"><span class="ck ${s.includes(r) ? 'lig' : ''}">${s.includes(r) ? '✓' : ''}</span><div>${esc(nomeRep(r))}<div class="s">${nomeMes(r.e).toLowerCase()}</div></div><span>${R(r.falta)}</span></button>`).join('')}
  <div class="rot"><label for="rd">Dia em que recebeu</label></div><input class="cx" type="date" id="rd" value="${esc(G.data)}" min="2026-12-01" max="2027-12-31">
  <div class="ok"><div class="inf" id="ri"></div><button id="rk">Dar baixa</button></div>`);
  const conf = () => {
    const v = num(G.txt), m = mesDe(G.data, ''), mm = [...new Set(s.map(r => Math.max(m, r.e)))];
    const h = !s.length ? 'Marque pelo menos um item.' : !(v > 0) ? 'Digite o valor.' : um && v > s[0].falta + .004 ? `Falta só ${R(s[0].falta)} neste item.` : m < 0 || m > 12 ? 'Esse dia cai fora da planilha.' : '';
    $('ri').innerHTML = h || `Conta em <b>${mm.map(nomeMes).join(' e ')}</b>. Não lance também como Entrada.${um && v < s[0].falta - .004 ? ` Ainda faltarão ${R(s[0].falta - v)}.` : ''}`; $('rk').disabled = !!h;
  };
  $('rv').oninput = e => { G.txt = e.target.value; conf(); }; $('rd').onchange = e => { G.data = e.target.value || hoje(); conf(); }; conf();
  $('rk').onclick = () => {
    const v = num(G.txt), itens = s.map(r => ({ e: r.e, linha: r.linha, nome: r.nome, valor: br(um ? v : r.falta) })), d = G.data, rot = 'Reposição recebida ' + R(v);
    fecharF(); aviso(rot + ': enviando…'); enfileirar('appReposReceber', [{ itens, data: d }], rot);
  };
}
function marcarRep(c) { G.sel = G.sel.includes(c) ? G.sel.filter(x => x !== c) : [...G.sel, c]; const s = reps().filter(r => r.bloco === G.b && G.sel.includes(chR(r))); G.txt = s.length ? br(somaRep(s)) : ''; folhaRep(); }
// ---------- livre para gastar: o que resta da meta, já descontadas as contas e cobranças de cartão que ainda vêm ----------
function telaLivre(g, mg) {
  if (!op('livre') || !mg || mes < D.atual) return '';
  const doMes = c => { const [, m, a] = c.data.split('/').map(Number); return (a - 2027) * 12 + m === mes; }, grupo = c => (D.cats.find(x => x.chave.toLowerCase() === String(c.cat).toLowerCase()) || {}).g;
  const contas = D.pag.abertos.filter(c => doMes(c) && c.cat && !c.fat && !/^fatura /i.test(c.cat) && grupo(c) !== 'Diz/fam').reduce((s, c) => s + c.valor, 0);
  const cartoes = (D.fat || []).filter(f => f.mes === mes).reduce((s, f) => s + f.itens.reduce((t, i) => t + (i.r ? 0 : i.p), 0), 0);
  const h = new Date(), ult = new Date(mes === 0 ? 2026 : 2027, mes === 0 ? 12 : mes, 0).getDate(), agora = mes === D.atual, dias = agora ? ult - h.getDate() + 1 : ult, livre = mg.p - mg.r - contas - cartoes;
  const ja = contas + cartoes > .5 ? ` Já descontei ${R0(contas + cartoes)} de contas e cartão que ainda vêm.` : '';
  const pg = mg.p > 0 ? Math.round(100 * mg.r / mg.p) : 0, pm = Math.round(100 * h.getDate() / ult);
  return `<div class="c"><div class="s">Livre para gastar${agora ? ' até o dia ' + ult : ' em ' + nomeMes(mes).toLowerCase()}</div>` + (livre > 0 ? `<div class="gr pos">${R0(livre)}</div><div class="s">cerca de <b>${R0(livre / dias)}</b> por dia.${ja}</div>` : `<div class="gr neg">${R0(0)}</div><div class="s">A meta está ${R0(-livre)} estourada.${ja}</div>`) +
    (agora && livre > 0 && !oculto ? `<div class="s ${pg > pm + 5 ? 'neg' : ''}" style="margin-top:6px">${pg}% da meta usada em ${pm}% do mês${pg > pm + 5 ? ': ritmo acima do ideal' : ''}.</div>` : '') + '</div>';
}
// ---------- metas de economia ----------
function telaMetas() {
  if (!op('metas')) return '';
  return `<div class="c"><h2>Metas de economia</h2>${(D.metas || []).map(m => {
    const f = Math.max(0, m.alvo - m.tem), [a, k] = (m.ate || '').split('-').map(Number), h = new Date(), n = a ? (a - h.getFullYear()) * 12 + k - h.getMonth() : 0;
    return `<button class="cat" data-mt="${esc(m.id)}"><div class="l"><b>${esc(m.nome)}</b><span>${f > .005 ? 'faltam ' + R0(f) : 'alcançada'}</span></div>${barra(Math.min(m.tem, m.alvo), m.alvo)}<div class="s" style="margin-top:6px">${R0(m.tem)} de ${R0(m.alvo)}${a ? ' · até ' + dois(k) + '/' + a : ''}${a && f > .005 ? n > 0 ? ' · guardar ' + R0(f / n) + ' por mês' : ' · prazo vencido' : ''}</div></button>`;
  }).join('') || '<div class="s">Nenhuma ainda. Ex.: viagem, reserva, troca de carro.</div>'}<div class="ac"><button class="ch" data-x="meta">Nova meta</button></div></div>`;
}
function verMeta(id) {
  const m = id ? (D.metas || []).find(x => x.id === id) : null; if (id && !m) return;
  caixa(m ? 'Meta de economia' : 'Nova meta', campo('mn', 'Para quê?', `maxlength="40" value="${esc(m ? m.nome : '')}"`) + '<div class="duas">' + campo('ma', 'Quanto precisa (R$)', `inputmode="decimal" placeholder="0,00" value="${m ? br(m.alvo) : ''}"`) + campo('mt', 'Já guardado (R$)', `inputmode="decimal" placeholder="0,00" value="${m && m.tem ? br(m.tem) : ''}"`) + '</div>' + campo('md', 'Até quando (opcional)', `type="month" value="${esc(m ? m.ate : '')}"`) +
    '<p class="s">A meta só acompanha. Ela não lança gasto nem investimento.</p>' + (m ? '<div class="ac"><button class="pr" id="mp">Tirar da lista</button></div>' : '') + '<div class="ok"><button id="ms">Salvar</button></div>');
  if (!m) $('mn').focus();
  $('ms').onclick = () => { const n = $('mn').value.trim(), a = num($('ma').value), t = $('mt').value.trim(), v = num(t), d = $('md').value; if (!n || !(a > 0) || v < 0 || (d && !/^\d{4}-\d{2}$/.test(d))) return aviso('Preencha o nome e o valor da meta.'); fecharF(); agir('appMetaSalvar', [{ id: m ? m.id : '', nome: n, alvo: br(a), tem: t ? br(v) : '', ate: d }]); };
  if (m) $('mp').onclick = () => { const b = $('mp'); if (b.dataset.cf) { fecharF(); agir('appMetaSalvar', [{ id: m.id, tirar: true }]); } else { b.dataset.cf = 1; b.textContent = 'Confirmar'; } };
}
// ---------- relatório mês a mês ----------
let RL = null, rlSel = 'Gasto';
async function relatorio() {
  RL = null; caixa('Mês a mês', '<p class="s">Lendo a planilha…</p>'); const no = $('folha').querySelector('p');
  try { const r = await api('appRelatorio', []); if (!no.isConnected || !K) return; RL = r; folhaRel(); } catch (e) { if (no.isConnected) no.textContent = e.message; }
}
function folhaRel() {
  const ops = ['Gasto', 'Entradas', 'Investido', ...Object.keys(RL.meses[0].cats)], val = m => rlSel === 'Gasto' ? [m.meta, m.gasto[1]] : rlSel === 'Entradas' ? m.ent : rlSel === 'Investido' ? m.inv : m.cats[rlSel];
  const max = Math.max(1, ...RL.meses.flatMap(val));
  caixa('Mês a mês', `<div class="chips">${ops.map(o => `<button data-rl="${esc(o)}" class="${o === rlSel ? 'on' : ''}">${esc(o)}</button>`).join('')}</div><div style="margin-top:16px">${RL.meses.map(m => { const [p, r] = val(m), f = m.m > RL.atual && !r, w = x => Math.max(0, Math.min(100, 100 * x / max)); return `<div class="rl"><div class="l"><span>${nomeMes(m.m)}</span><span class="${f ? 's' : ''}">${f ? 'previsto ' + R0(p) : `<b>${R0(r)}</b> <span class="s">de ${R0(p)}</span>`}</span></div><div class="rb"><i style="width:${w(p)}%"></i><b class="${rlSel !== 'Entradas' && rlSel !== 'Investido' && r > p + .5 ? 'x' : ''}" style="width:${w(r)}%"></b></div></div>`; }).join('')}</div><p class="s">Barra clara: ${rlSel === 'Gasto' ? 'a meta' : 'o previsto'}. Barra escura: o que já aconteceu. As categorias incluem as compras no cartão.</p>`);
}
// Faturas: compras lançadas + fixos e parcelas. Só mostra; quem conta como gasto são as compras.
const fats = () => (D.fat || []).filter(f => mes === D.atual || f.mes === mes);
const difFat = f => f.banco == null ? '' : Math.abs(f.banco - f.conf) < .005 ? '<span class="pos">Bate com o banco</span>' : f.banco > f.conf ? `<span class="neg">Faltam lançar ${R(f.banco - f.conf)}</span>` : `<span class="neg">${R(f.conf - f.banco)} a mais que no banco</span>`;
function telaFat() {
  const l = fats(); if (!l.length) return '';
  return `<div class="c"><h2>Faturas</h2>${l.map(f => `<button class="it" data-ft="${f.k}|${f.mes}"><div><b>${esc(f.nome)}</b><div class="s">${f.paga ? 'paga' : (f.aberta ? 'aberta, fecha em ' : 'fechou em ') + esc(f.fecha) + (f.vence ? ' · vence em ' + esc(f.vence) : '')}</div><div class="s">${R(f.conf)} já lançados${f.banco != null ? ' · ' + difFat(f) : ''}</div></div><span>${R(f.est)} ›</span></button>`).join('')}<div class="s" style="margin-top:8px">O valor à direita é a estimativa: o que já entrou mais o previsto.</div></div>`;
}
const achaFat = c => (D.fat || []).find(f => f.k + '|' + f.mes === c);
function verFat(c) {
  const f = achaFat(c); if (!f) return;
  const li = (a, b, v) => `<div class="it"><div>${a}${b ? `<div class="s">${b}</div>` : ''}</div><span>${v}</span></div>`;
  caixa(esc(f.nome), `<div class="s">Fatura de ${nomeMes(f.mes).toLowerCase()}, ${f.aberta ? 'fecha' : 'fechou'} em ${esc(f.fecha)}</div><div class="gr">${R(f.est)}</div><div class="s">estimativa · ${R(f.conf)} já lançados</div>
  <div class="rot" style="margin-top:20px"><label for="fb">Total que o banco mostra agora</label></div><div class="duas"><div><input class="cx" id="fb" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${f.banco != null ? br(f.banco) : ''}"></div><div class="ac" style="margin:0"><button class="ch" id="fbs">Comparar</button></div></div>
  ${f.banco != null ? `<div class="s" style="margin-top:8px">${difFat(f)} · conferido em ${esc(f.bancoEm)}</div>` : ''}
  <h2 style="margin:22px 0 4px;font-size:16px;color:var(--az)">Fixos e parcelas</h2><div class="s">Toque quando a cobrança aparecer na fatura.</div>${f.itens.map(i => `<button class="it" data-fi="${f.k}|${f.mes}|${i.linha}"><div>${esc(i.n)}<div class="s">${i.r ? '<span class="pos">já na fatura</span>' : 'previsto'}</div></div><span class="${i.r ? '' : 's'}">${R(i.r || i.p)}</span></button>`).join('') || '<div class="s">Nenhum.</div>'}
  <h2 style="margin:22px 0 4px;font-size:16px;color:var(--az)">Compras · ${R(f.totCompras)}</h2>${f.compras.map(x => { const q = partes(x.t); return li(esc(q.n), esc([x.d, q.d].filter(Boolean).join(' · ')), q.v === null ? '' : R(q.v)); }).join('') || '<div class="s">Nenhuma compra lançada.</div>'}`);
  $('fbs').onclick = () => { const v = num($('fb').value); if (!(v > 0)) return aviso('Digite o total que o banco mostra.'); fecharF(); agir('appFaturaBanco', [f.k, f.mes, br(v)]); };
}
function itemFat(c) {
  const [k, m, l] = c.split('|'), f = achaFat(k + '|' + m), i = f && f.itens.find(x => x.linha == l); if (!i) return;
  caixa(esc(i.n), `<div class="val"><label for="pv">R$</label><input id="pv" inputmode="decimal" autocomplete="off" value="${br(i.r || i.p)}"></div><p class="s">Valor cobrado na fatura do ${esc(f.nome)}.</p>${i.r ? '<div class="ac"><button class="pr" id="fiv">Ainda não veio na fatura</button></div>' : ''}<div class="ok"><button id="pvs">Já está na fatura</button></div>`);
  const vai = t => { fecharF(); agir('appFaturaItem', [f.k, f.mes, i.linha, i.n, t]); };
  $('pvs').onclick = () => { const v = num($('pv').value); if (!(v > 0)) return aviso('Digite o valor cobrado.'); vai(br(v)); };
  if (i.r) $('fiv').onclick = () => vai('');
}
// Fatura que corresponde a uma conta "Cartão ..." da lista de contas, para sugerir o valor.
const fatDaConta = c => { if (!c.fat) return null; const [, m, a] = c.data.split('/').map(Number), e = (a - 2027) * 12 + m; return (D.fat || []).find(f => f.nome === c.desc && f.mes === e) || null; };
// Investido: total guardado e aporte do mês. Aqui passar da meta é bom, por isso a barra não fica vermelha.
function cartaoInv(g) {
  const iv = item(g, 'Saldo investido'), a = item(g, 'Aporte do mês'); if (!iv && !a) return '';
  const falta = a ? a.p - a.r : 0;
  return `<div class="c"><div class="s">Investido</div>${iv ? `<div style="font-size:26px;font-weight:700">${R0(iv.r)}</div>` : ''}` +
    (a ? `<div class="l" style="margin-top:8px"><b>Aporte do mês</b><span>${falta > .5 ? 'faltam ' + R0(falta) : a.p > 0 ? 'meta alcançada' : ''}</span></div>${barra(Math.max(0, Math.min(a.r, a.p)), a.p)}<div class="s" style="margin-top:6px">${R0(a.r)}${a.p > 0 ? ' da meta de ' + R0(a.p) : ''}</div>` : '') +
    '<div class="ac"><button class="ch" data-x="aporte">Investir</button><button data-x="resgate">Resgatar</button></div></div>';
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
  $('pen').innerHTML = er + pends().map(p => `<div class="c"><div class="l"><b>${esc(p.loja || p.titulo || p.app)}</b><b class="${p.tipo === 'pixrec' ? 'pos' : ''}">${p.valor != null ? (p.tipo === 'pixrec' ? '+ ' : '') + R(p.valor) : '?'}</b></div><div class="s">${esc(p.quando)} · ${esc(semV(p.texto))}</div>${p.ja ? `<div class="inf av" style="margin:8px 0 0">Parece já lançado: ${esc(semV(p.ja))}. Se for o mesmo, descarte.</div>` : ''}<div class="ac"><button class="ch" data-pc="${p.linha}">Conferir e lançar</button><button class="pr" data-pd="${p.linha}">Descartar</button></div></div>`).join('');
  const l = D.ultimos.map(x => ({ ...x, q: partes(x.texto) })).filter(x => (x.q.n + ' ' + x.texto).toLowerCase().includes(busca)), hj = hoje(), hd = hj.slice(8) + '/' + hj.slice(5, 7);
  $('ex').innerHTML = [...new Set(l.map(x => x.data))].map(d => `<div class="c"><h2>${d === hd ? 'Hoje' : esc(d)}</h2>${l.filter(x => x.data === d).map(x => { const f = /\[desfeito/i.test(x.desc); return `<button class="it" data-lc="${x.linha}"><div class="${f ? 'fx' : ''}">${esc(x.q.n)}<div class="s">${esc([x.q.d, x.q.c ? cart(x.q.c) : 'À vista', x.sit !== 'Lançado' ? x.sit : '', f ? 'desfeito' : ''].filter(Boolean).join(' · '))}</div></div><span class="${f ? 'fx' : ''}">${x.q.v === null ? '' : R(x.q.v)}</span></button>`; }).join('')}</div>`).join('') || '<div class="c s">Nenhum gasto encontrado.</div>';
}

// ---------- pop-up da tela Mês: confirma um movimento do banco por vez ----------
// Quem já está na fila de envio não aparece mais como pendente.
const pends = () => D.pend.filter(p => !fila.some(x => x.fn === 'pgConfirmarPendente' && x.args[0].linha == p.linha && x.args[0].texto === p.texto));
const chaveP = p => p.linha + '|' + p.quando + '|' + p.texto, adiados = new Set();
const pop = document.body.appendChild(document.createElement('div')); pop.id = 'pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Movimento do banco');
let P = null, popHtml = '';
// Aviso sem valor só interrompe se fala de dinheiro que já se moveu; propaganda do banco fica só no Extrato.
const ehMov = p => p.valor != null || /efetivad|realizad|aprovad|enviou|recebeu|recebid|pagou/i.test((p.titulo || '') + ' ' + (p.texto || ''));
const formP = p => ({ pend: p, t: p.tipo === 'pixrec' ? 'e' : 'g', txt: p.valor != null ? br(p.valor) : '', cat: p.cat || '', pag: p.cartao || '', data: p.dataISO || hoje(), desc: p.tipo === 'pixrec' ? '' : p.loja || '' });
const ultDias = d => Number(d.slice(8)) >= 25 && d < '2027-12';
function popup() {
  const l = K && D && aba === 'inicio' && !$('tranca').classList.contains('on') ? pends().filter(p => ehMov(p) && !adiados.has(chaveP(p))) : [], p = l[0];
  pop.classList.toggle('on', !!p); $('msg').classList.toggle('alto', !!p); if (!p) { P = null; pop.innerHTML = popHtml = ''; return; }
  if (!P || P.k !== chaveP(p)) P = { k: chaveP(p), p, cat: p.cat || '', prox: null, cf: false };
  P.p = p; const sv = p.valor == null;
  const e = p.tipo === 'pixrec', dt = p.dataISO || hoje(), igual = k => k.toLowerCase() === P.cat.toLowerCase();
  let ops = e ? D.tipos.filter(t => !ehRes(t)).map(t => ({ k: t, n: t })) : D.cats.filter(c => !ehInv(c.chave) && !/^fatura /i.test(c.chave)).sort((a, b) => (b.uso || 0) - (a.uso || 0)).map(c => ({ k: c.chave, n: rotulo(c) }));
  if (!e) { const s = ops.find(o => igual(o.k)); ops = ops.slice(0, 6); if (s && !ops.includes(s)) ops.unshift(s); }
  const pm = e && ultDias(dt) && !/^repos/i.test(P.cat), falta = sv ? 'O aviso do banco não traz o valor. Toque em Informar o valor.' : !P.cat ? 'Escolha ' + (e ? 'o tipo da entrada.' : 'a categoria.') : pm && P.prox === null ? 'Escolha em que mês conta.' : '';
  const m = mesDe(pm && P.prox === 1 ? mesSeg(dt) : dt, e ? '' : p.cartao || '');
  const h = `<div><div class="l"><span class="s">${e ? 'Entrada recebida' : 'Gasto'}${l.length > 1 ? ` · 1 de ${l.length}` : ''}</span><button class="lk" data-x="pdepois">Depois</button></div>
  <div class="gr ${e ? 'pos' : ''}">${p.valor != null ? (e ? '+ ' : '') + R(p.valor) : '?'}</div><b>${esc(p.loja || p.titulo || p.app)}</b><div class="s">${esc(p.quando)}${e ? '' : ' · ' + (p.cartao ? esc(cart(p.cartao)) : 'À vista')}</div>
  ${p.ja ? `<div class="inf av" style="margin:10px 0 0">Parece já lançado: ${esc(semV(p.ja))}. Se for o mesmo, descarte.</div>` : ''}
  <div class="rot">${e ? 'Tipo' : 'Com o quê?'}</div><div class="chips">${ops.map(o => `<button data-pk="${esc(o.k)}" class="${igual(o.k) ? 'on' : ''}">${esc(o.n)}</button>`).join('')}${e ? '' : '<button data-x="pmudar">Outra…</button>'}</div>
  ${pm ? `<div class="rot">Conta em</div><div class="chips">${[[0, dt], [1, mesSeg(dt)]].map(x => `<button data-pm="${x[0]}" class="${P.prox === x[0] ? 'on' : ''}">${nomeMes(mesDe(x[1], ''))}</button>`).join('')}</div>` : ''}
  <div class="s" style="margin-top:12px">${falta || `Entra em <b>${nomeMes(m)}</b>.`}</div>
  ${sv ? '<button class="pok" data-x="pmudar">Informar o valor</button>' : `<button class="pok" data-x="pok" ${falta ? 'disabled' : ''}>${p.ja ? 'Lançar mesmo assim' : 'Confirmar lançamento'}</button>`}
  <div class="ac"><button data-x="pmudar">Mudar</button><button class="pr" data-x="pdesc">${P.cf ? 'Toque de novo para descartar' : 'Descartar'}</button></div></div>`;
  // Só redesenha se algo mudou: redesenhar no meio do toque fazia o toque se perder.
  if (h !== popHtml) pop.innerHTML = popHtml = h;
}
function confirmarP() { const { p, cat, prox } = P; F = { ...formP(p), cat, prox }; lancar(); }

// ---------- lançar ----------
function abrirF(x) { F = { t: 'g', txt: '', cat: '', pag: '', data: hoje(), desc: '', ...x }; verTodas = false; $('folha').classList.add('on'); folha(); if (!F.txt) $('v').focus(); }
const ehInv = c => /^investimento$/i.test(c), ehRes = c => /^resgate/i.test(c);
function opcoes() {
  if (F.t === 'g') return D.cats.filter(c => !ehInv(c.chave)).map(c => ({ k: c.chave, n: rotulo(c), u: c.uso || 0 })).sort((a, b) => b.u - a.u);
  if (F.t === 'e') return D.tipos.filter(t => !ehRes(t)).map(t => ({ k: t, n: t }));
  return opcoesInv();
}
const opcoesInv = () => [{ k: 'Investimento', n: 'Aporte' }, { k: D.tipos.find(ehRes) || 'Resgate de investimento', n: 'Resgate' }];
// Entrada recebida nos últimos dias do mês (ex.: PIBI 1º pago dia 28): é preciso dizer em que mês conta.
const perguntaMes = () => F.t === 'e' && Number(F.data.slice(8)) >= 25 && F.data < '2027-12' && !/^repos/i.test(F.cat);
const mesSeg = d => { const [a, m] = d.split('-').map(Number); return m === 12 ? (a + 1) + '-01-01' : a + '-' + dois(m + 1) + '-01'; };
const dataConta = () => perguntaMes() && F.prox === 1 ? mesSeg(F.data) : F.data;
function folha() {
  let ops = opcoes(), corta = F.t === 'g' && !verTodas && ops.length > 10;
  if (corta) { const s = ops.find(o => o.k === F.cat); ops = ops.slice(0, 9); if (s && !ops.includes(s)) ops.push(s); }
  $('folha').firstChild.innerHTML = `<button class="x" data-x="fechar" aria-label="Fechar">×</button><h2 style="margin:4px 0 14px;font-size:20px">${F.pend ? (F.t === 'e' ? 'Confirmar entrada' : 'Confirmar gasto') : 'Lançar'}</h2>
  ${F.pend ? '' : `<div class="seg">${[['g', 'Gasto'], ['e', 'Entrada'], ['i', 'Investir']].map(x => `<button data-t="${x[0]}" class="${F.t === x[0] ? 'on' : ''}">${x[1]}</button>`).join('')}</div>`}
  <div class="val"><label for="v">R$</label><input id="v" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${esc(F.txt)}"></div>
  <div class="rot">${F.t === 'g' ? 'Com o quê?' : 'Tipo'}</div><div class="chips">${ops.map(o => `<button data-c="${esc(o.k)}" class="${F.cat === o.k ? 'on' : ''}">${esc(o.n)}</button>`).join('')}${corta ? '<button data-x="todas">Mais…</button>' : ''}</div>
  ${F.t === 'g' && !/^fatura /i.test(F.cat) ? `<div class="rot">Paguei com</div><div class="chips">${[['', 'Dinheiro, Pix ou débito'], ['x', cart('x')], ['p', cart('p')]].map(p => `<button data-pg="${p[0]}" class="${F.pag === p[0] ? 'on' : ''}">${p[1]}</button>`).join('')}</div>` : ''}
  ${podeParc() ? `<div class="rot"><label for="pc">Parcelas (o valor acima é o total)</label></div><select class="cx" id="pc">${[...Array(12)].map((_, i) => `<option value="${i + 1}" ${(F.parc || 1) === i + 1 ? 'selected' : ''}>${i ? i + 1 + ' vezes' : 'Uma vez só'}</option>`).join('')}</select>` : ''}
  <div class="duas"><div><div class="rot"><label for="d">Dia</label></div><input class="cx" type="date" id="d" value="${esc(F.data)}" min="2026-12-01" max="2027-12-31"></div><div><div class="rot"><label for="o">Observação</label></div><input class="cx" id="o" autocomplete="off" placeholder="opcional" value="${esc(F.desc)}"></div></div>
  ${perguntaMes() ? `<div class="rot">Conta em</div><div class="chips">${[[0, F.data], [1, mesSeg(F.data)]].map(x => `<button data-mc="${x[0]}" class="${F.prox === x[0] ? 'on' : ''}">${nomeMes(mesDe(x[1], ''))}</button>`).join('')}</div>` : ''}
  <div class="ok"><div class="inf" id="inf"></div><button id="sv">Lançar</button></div>`;
  $('v').oninput = e => { F.txt = e.target.value; info(); }; $('d').onchange = e => { F.data = e.target.value || hoje(); F.prox = null; if (F.t === 'e') folha(); else info(); }; $('o').oninput = e => F.desc = e.target.value; if ($('pc')) $('pc').onchange = e => { F.parc = Number(e.target.value); info(); }; info();
}
// Mesma regra da planilha: compra no cartão depois do fechamento entra no mês seguinte.
function mesDe(data, pag) { const [a, m, d] = data.split('-').map(Number), f = pag ? D.fech[pag] : null; let x = (a - 2027) * 12 + m; if (f && d > f) x++; return x; }
const podeParc = () => op('parc') && F.t === 'g' && !!F.pag && !F.pend && !/^(repos|fatura )/i.test(F.cat), parcelas = () => podeParc() ? F.parc || 1 : 1;
function info() {
  const v = num(F.txt), fat = /^fatura /i.test(F.cat), rep = /^repos/i.test(F.cat), m = mesDe(dataConta(), F.t === 'g' && !fat ? F.pag : '');
  let h = !(v > 0) ? 'Digite o valor.' : !F.cat ? 'Escolha ' + (F.t === 'g' ? 'com o que gastou.' : 'o tipo.') : '', ok = !h;
  if (ok && perguntaMes() && F.prox == null) { h = 'Escolha em que mês esta entrada conta.'; ok = false; }
  if (ok && (m < 0 || m > 12)) { h = 'Esse dia cai fora da planilha (dez/2026 a dez/2027).'; ok = false; }
  const nx = parcelas();
  if (ok && nx > 1 && m + nx - 1 > 12) { h = 'Alguma parcela cai depois de dez/2027. Use menos parcelas.'; ok = false; }
  if (ok) {
    h = fat ? 'Só registra que a fatura foi paga. Não conta como gasto.' : `Entra em <b>${nomeMes(m)}</b>${F.t === 'g' && F.pag && m !== mesDe(F.data, '') ? ` (a fatura fechou no dia ${D.fech[F.pag]})` : ''}.` + (rep && F.t === 'g' ? ' Fica em <b>Reposições a receber</b> até o dinheiro voltar.' : '') + (nx > 1 ? ` ${nx} parcelas de <b>${R(v / nx)}</b>, até ${nomeMes(m + nx - 1).toLowerCase()}.` : '');
    const c = F.t === 'g' && D.cats.find(x => x.chave === F.cat), g = c && c.g && D.g[m], d = g && (item(g, c.g)?.det || []).find(x => x.n === c.i);
    if (d) { const s = d.p - d.r - v / nx; h += s < -.005 ? ` ${esc(d.n)} <b class="neg">passa ${R(-s)}</b> do previsto.` : ` Depois deste, restam <b>${R(s)}</b> em ${esc(d.n)}.`; }
  }
  $('inf').innerHTML = h; $('sv').disabled = !ok;
}
function lancar() {
  const nx = parcelas();
  const v = num(F.txt), o = opcoes().find(x => x.k === F.cat), rot = `${o ? o.n : F.cat} ${R(v)}`, dc = dataConta(), desc = (F.desc.trim() + (dc !== F.data ? ` (recebido em ${F.data.split('-').reverse().join('/')})` : '')).trim(), x = F; fecharF();
  aviso(rot + ': enviando…');
  if (x.pend && x.t === 'e') return enfileirar('pgConfirmarPendente', [{ linha: x.pend.linha, texto: x.pend.texto, valor: br(v), cat: x.cat, ent: true, data: dc, loja: x.pend.loja, desc }], rot);
  if (x.pend) return enfileirar('pgConfirmarPendente', [{ linha: x.pend.linha, texto: x.pend.texto, valor: br(v), cat: x.cat, cartao: x.pag, data: x.data, loja: desc }], rot);
  if (x.t === 'e' || ehRes(x.cat)) return enfileirar('pgLancarEntrada', [{ valor: br(v), tipo: x.cat, data: dc, desc }], rot);
  if (nx > 1) return enfileirar('appParcelar', [{ valor: br(v), cat: x.cat, cartao: x.pag, data: x.data, desc, parcelas: nx }], rot + ' em ' + nx + 'x');
  enfileirar('pgLancar', [{ valor: br(v), cat: x.cat, cartao: x.t === 'g' ? x.pag : '', data: x.data, desc }], rot);
}
function fecharF() { $('folha').classList.remove('on'); F = null; }
function caixa(t, h) { $('folha').firstChild.innerHTML = `<button class="x" data-x="fechar" aria-label="Fechar">×</button><h2 style="margin:4px 0 14px;font-size:20px">${t}</h2>${h}`; $('folha').classList.add('on'); }

// ---------- outras ações ----------
function verLanc(l) {
  const x = D.ultimos.find(y => y.linha == l), q = partes(x.texto);
  caixa(esc(q.n), `<div class="gr">${q.v === null ? '' : R(q.v)}</div><p>${esc([x.data, q.d, x.sit].filter(Boolean).join(' · '))}</p><p class="s">${esc(semV(x.texto))}<br>${esc(x.onde)}</p>` +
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
const campo = (id, rot, extra) => `<div><div class="rot"><label for="${id}">${rot}</label></div><input class="cx" id="${id}" autocomplete="off" ${extra || ''}></div>`;
const catsConta = () => D.cats.filter(c => !/\(Credito\)$/.test(c.rotulo || '') && !/^(fatura |reposi|investimento)/i.test(c.chave)).map(c => ({ k: c.chave, n: rotulo(c) })).sort((a, b) => a.n.localeCompare(b.n));
const selCat = v => `<div class="rot"><label for="cc">Conta como gasto em</label></div><select class="cx" id="cc"><option value="?" ${v === null ? 'selected' : ''} disabled>Escolha</option>${catsConta().map(c => `<option value="${esc(c.k)}" ${v !== null && c.k.toLowerCase() === v.toLowerCase() ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}<option value="" ${v === '' ? 'selected' : ''}>Não contar como gasto</option></select>`;
const AVCARTAO = '<p class="s">Só para o que você paga por Pix, débito ou boleto. O que vai no cartão já entra na fatura.</p>';
function novaConta() {
  caixa('Conta só deste mês', campo('cn', 'Conta') + '<div class="duas">' + campo('cv', 'Valor (R$)', 'inputmode="decimal" placeholder="0,00"') + campo('cd', 'Vence em', `type="date" value="${hoje()}" min="2026-12-01" max="2027-12-31"`) + '</div>' + selCat(null) + AVCARTAO + '<div class="ok"><button id="cs">Anotar</button></div>');
  $('cn').focus(); $('cs').onclick = () => { const n = $('cn').value.trim(), v = num($('cv').value), d = $('cd').value, c = $('cc').value; if (!n || !(v > 0) || !d || c === '?') return aviso('Preencha a conta, o valor, o dia e a categoria.'); fecharF(); agir('pgPagNovo', [{ desc: n, data: d, valor: br(v), pago: false, cat: c }]); };
}
function contaMensal(id) {
  const f = id ? (D.pag.fixas || []).find(x => x.id == id) : null; if (id && !f) return;
  caixa(f ? 'Conta mensal' : 'Nova conta mensal', (f && f.fat ? `<p><b>${esc(f.nome)}</b></p>` : campo('cn', 'Conta', `value="${esc(f ? f.nome : '')}"`)) + '<div class="duas">' + (f && f.fat ? '' : campo('cv', 'Valor (R$)', `inputmode="decimal" value="${f && f.valor ? br(f.valor) : ''}" placeholder="${f && f.prev ? 'Previsto: ' + br(f.agora) : 'Vazio = varia'}"`)) + campo('cd', 'Vence todo dia', `inputmode="numeric" maxlength="2" value="${f ? f.dia : ''}" placeholder="1 a 31"`) + '</div>' +
    (f && f.fat ? '<p class="s">O valor é pedido quando você marcar a fatura como paga.</p>' : (f && f.prev && !f.valor ? '<p class="s">Sem valor fixo, ela segue o previsto da planilha em cada mês.</p>' : '<p class="s">Se o valor muda todo mês, deixe vazio: o app pergunta quando você marcar.</p>') + selCat(f ? f.cat : null) + (f ? '' : AVCARTAO)) +
    (f ? '<div class="ac"><button class="pr" id="cp">Parar de repetir</button></div>' : '') + `<div class="ok"><button id="cs">${f ? 'Salvar' : 'Criar'}</button></div>`);
  if (!f) $('cn').focus();
  $('cs').onclick = () => {
    const fat = f && f.fat, n = fat ? f.nome : $('cn').value.trim(), t = fat ? '' : $('cv').value.trim(), v = num(t), d = Number($('cd').value), c = fat ? f.cat : $('cc').value;
    if (!n || !(d >= 1 && d <= 31) || d % 1 || c === '?') return aviso('Preencha a conta, o dia (1 a 31) e a categoria.'); if (t && !(v > 0)) return aviso('Confira o valor.');
    fecharF(); agir('pgFixaSalvar', [{ id: f ? f.id : '', nome: n, valor: t ? br(v) : '', dia: d, cat: c }]);
  };
  if (f) $('cp').onclick = () => { const b = $('cp'); if (b.dataset.cf) { fecharF(); agir('pgFixaParar', [f.id, f.nome]); } else { b.dataset.cf = 1; b.textContent = 'Confirmar: parar de repetir'; } };
}
const achaConta = l => D.pag.abertos.concat(D.pag.pagos).find(x => x.linha == l);
function mudarConta(l) {
  const c = achaConta(l); if (!c) return; const [d, m, a] = c.data.split('/');
  caixa(esc(c.desc), '<div class="duas">' + campo('cv', 'Valor (R$)', `inputmode="decimal" value="${c.valor ? br(c.valor) : ''}" placeholder="0,00"`) + campo('cd', 'Vence em', `type="date" value="${a}-${m}-${d}" min="2026-12-01" max="2027-12-31"`) + `</div><p class="s">${c.fixa ? 'Muda só este mês. Para mudar sempre, toque nela em Contas mensais.' : ''}</p><div class="ac"><button class="pr" id="cp">${c.fixa ? 'Pular este mês' : 'Tirar da lista'}</button></div><div class="ok"><button id="cs">Salvar</button></div>`);
  $('cs').onclick = () => { const t = $('cv').value.trim(), v = num(t), dt = $('cd').value; if (!dt || (t && !(v > 0))) return aviso('Confira o valor e o dia.'); fecharF(); agir('pgPagEditar', [c.linha, c.desc, t ? br(v) : '', dt]); };
  $('cp').onclick = () => { const b = $('cp'); if (b.dataset.cf) { fecharF(); agir('pgPagExcluir', [c.linha, c.desc]); } else { b.dataset.cf = 1; b.textContent = 'Confirmar'; } };
}
function marcar(l) {
  const c = achaConta(l); if (!c || c.ocup) return;
  const vai = v => { c.ocup = true; agir('pgPagMarcar', v ? [c.linha, c.desc, true, br(v)] : [c.linha, c.desc, !c.pago]).then(() => { c.ocup = false; }); };
  if (c.pago || c.valor) return vai();
  const ft = fatDaConta(c), usa = ft && !ft.aberta && ft.banco != null, sg = ft ? (usa ? ft.banco : ft.est) : 0;
  caixa(esc(c.desc), `<div class="val"><label for="pv">R$</label><input id="pv" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${sg > 0 ? br(sg) : ''}"></div>` + (sg > 0 ? `<p class="s">${usa ? 'É o total do banco que você anotou em ' + esc(ft.bancoEm) + '.' : 'É a estimativa do app.'} Confira com a fatura fechada.</p>` : '') + '<p class="s">Quanto você pagou?</p><div class="ok"><button id="pvs">Marcar como paga</button></div>');
  $('pv').focus(); $('pvs').onclick = () => { const v = num($('pv').value); if (!(v > 0)) return aviso('Digite o valor pago.'); fecharF(); vai(v); };
}
$('ant').onclick = () => irMes(mes - 1); $('prox').onclick = () => irMes(mes + 1);
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !D || $('tranca').classList.contains('on')) return; const d = b.dataset;
  if (pop.contains(b) && !P) return popup();
  if (b.id === 'lancar') abrirF();
  else if (b.id === 'sv') lancar();
  else if (d.p || d.ir) { aba = d.p || d.ir; tela(); scrollTo(0, 0); }
  else if (d.at) { enviarFila(); atualizar(); }
  else if (d.gr) { aberto = aberto === d.gr ? '' : d.gr; tela(); }
  else if (d.ed) previsto(...d.ed.split('|'));
  else if (d.ct) marcar(d.ct);
  else if (d.lc) verLanc(d.lc);
  else if (d.ft) verFat(d.ft);
  else if (d.fi) itemFat(d.fi);
  else if (d.df) desfazerL(d.df);
  else if (d.t) { F.t = d.t; F.cat = d.t === 'i' ? 'Investimento' : ''; folha(); }
  else if (d.c) { F.cat = d.c; folha(); }
  else if (d.mc) { F.prox = Number(d.mc); folha(); }
  else if (d.pg !== undefined) { F.pag = d.pg; folha(); }
  else if (d.fr) { const x = fila.find(y => y.id === d.fr); delete x.erro; tela(); enviarFila(); }
  else if (d.fd) { fila = fila.filter(y => y.id !== d.fd); guardar('fin_fila', fila); tela(); }
  else if (d.pc) { const p = D.pend.find(y => y.linha == d.pc); abrirF(formP(p)); }
  else if (d.pd) { const p = D.pend.find(y => y.linha == d.pd); if (d.cf) agir('pgDescartarPendente', [p.linha, p.texto]); else { d.cf = 1; b.textContent = 'Confirmar'; } }
  else if (d.rp) abrirRep(d.rp);
  else if (d.rs) marcarRep(d.rs);
  else if (d.mt) verMeta(d.mt);
  else if (d.rl) { rlSel = d.rl; folhaRel(); }
  else if (d.op) { const f = opsFora(); LS.setItem('fin_ops', JSON.stringify(f.includes(d.op) ? f.filter(k => k !== d.op) : [...f, d.op])); if (!op('olho')) { oculto = false; LS.removeItem('fin_oculto'); } tela(); }
  else if (d.x === 'olho') { oculto = !oculto; LS.setItem('fin_oculto', oculto ? '1' : '0'); tela(); }
  else if (d.x === 'meta') verMeta();
  else if (d.x === 'relat') relatorio();
  else if (d.x === 'fechar') fecharF();
  else if (d.x === 'todas') { verTodas = true; folha(); }
  else if (d.ce) mudarConta(d.ce);
  else if (d.fx) contaMensal(d.fx);
  else if (d.x === 'conta') novaConta();
  else if (d.x === 'fixa') contaMensal();
  else if (d.x === 'aporte') abrirF({ t: 'i', cat: 'Investimento' });
  else if (d.x === 'resgate') abrirF({ t: 'i', cat: opcoesInv()[1].k });
  else if (d.x === 'pin') telaCriarPin(con, true);
  else if (d.pk) { P.cat = d.pk; P.prox = null; P.cf = false; popup(); }
  else if (d.pm) { P.prox = Number(d.pm); popup(); }
  else if (d.x === 'pok') confirmarP();
  else if (d.x === 'pmudar') abrirF({ ...formP(P.p), cat: P.cat, prox: P.prox });
  else if (d.x === 'pdepois') { adiados.add(P.k); popup(); }
  else if (d.x === 'pdesc') { if (P.cf) { const q = P.p; adiados.add(P.k); popup(); agir('pgDescartarPendente', [q.linha, q.texto]).then(ok => { if (!ok) { adiados.delete(chaveP(q)); popup(); } }); } else { P.cf = true; popup(); } }
  else if (d.x === 'not') trocarNot();
  else if (d.x === 'dig') telaNovaDigital(con, entrar);
  else if (d.x === 'sair') { if (d.cf) { esquecer(); mes = null; telaConectar(); } else { d.cf = 1; b.textContent = fila.length ? 'Há envio pendente. Confirmar?' : 'Confirmar'; } }
});
if ('serviceWorker' in navigator && !document.documentElement.dataset.teste) navigator.serviceWorker.register('sw.js').catch(() => { });
let podeDig = false; temDigital().then(v => { podeDig = v; });
if (LS.getItem('fin_con') && (LS.getItem('fin_sal') || digGuardada())) telaAbrir(); else telaConectar();
}
