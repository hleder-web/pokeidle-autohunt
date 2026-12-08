// A barra do AutoHunt Deck: abas das contas, nova conta, opções da conta em foco e layout.
// Fala com o app pelos comandos do main.rs.
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

let cfg = { contas: [], layout: 'grade', foco: null };
const carga = {}; // id → 'carregando' | 'pronto'

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const semHifen = (id) => String(id || '').replace(/-/g, '');

function focoAtual() {
  return cfg.contas.some((c) => c.id === cfg.foco) ? cfg.foco : cfg.contas[0]?.id;
}

function desenhar() {
  const foco = focoAtual();
  $('#contas').innerHTML = cfg.contas
    .map((c) => `<button class="conta ${c.id === foco ? 'on' : ''}" data-id="${c.id}" title="Mostrar e destacar esta conta">
        <span class="pt ${carga[semHifen(c.id)] || ''}"></span>${esc(c.nome)}</button>`)
    .join('');
  const cheio = cfg.contas.length >= 4;
  $('#nova').disabled = cheio;
  $('#nova').style.opacity = cheio ? '.4' : '1';
  document.querySelectorAll('[data-layout]').forEach((b) => b.classList.toggle('on', b.dataset.layout === cfg.layout));
  if (typeof desenharPainel === 'function') desenharPainel();
}

// Caixa de diálogo do Deck. Fora do 📋 Painel a barra é uma faixa de 42 px e o alert/confirm/prompt do
// navegador sai cortado nela: enquanto a caixa está aberta, a barra ocupa a janela (barra_cheia).
let dialogoAberto = Promise.resolve();
function dialogo({ texto, entrada = null, ok = 'OK', cancelar = null }) {
  const vez = dialogoAberto.then(
    () =>
      new Promise(async (fim) => {
        await invoke('barra_cheia', { aberta: true }).catch(() => {});
        const fundo = document.createElement('div');
        fundo.className = 'dlg-fundo';
        fundo.innerHTML = `<form class="dlg"><p></p>${entrada !== null ? '<input>' : ''}
          <div class="dlg-bts">${cancelar ? `<button type="button" data-c>${esc(cancelar)}</button>` : ''}<button type="submit" class="dlg-ok">${esc(ok)}</button></div></form>`;
        fundo.querySelector('p').textContent = texto;
        const campo = fundo.querySelector('input');
        if (campo) campo.value = entrada;
        document.body.appendChild(fundo);
        (campo || fundo.querySelector('.dlg-ok')).focus();
        campo?.select();
        const fechar = async (valor) => {
          fundo.remove();
          await invoke('barra_cheia', { aberta: false }).catch(() => {});
          fim(valor);
        };
        fundo.querySelector('form').addEventListener('submit', (e) => {
          e.preventDefault();
          fechar(campo ? campo.value : true);
        });
        fundo.querySelector('[data-c]')?.addEventListener('click', () => fechar(campo ? null : false));
        fundo.addEventListener('keydown', (e) => e.key === 'Escape' && fechar(cancelar ? (campo ? null : false) : true));
      })
  );
  dialogoAberto = vez.catch(() => {});
  return vez;
}
const avisar = (texto) => dialogo({ texto });
const perguntar = (texto, ok = 'Sim') => dialogo({ texto, ok, cancelar: 'Cancelar' });
const pedirTexto = (texto, valor = '') => dialogo({ texto, entrada: valor, ok: 'Salvar', cancelar: 'Cancelar' });

async function rodar(cmd, args) {
  try {
    const r = await invoke(cmd, args);
    if (r && r.contas) cfg = r;
  } catch (e) {
    await avisar(String(e));
  }
  desenhar();
}

$('#contas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b) rodar('focar', { id: b.dataset.id });
});
$('#acoes').addEventListener('click', async (e) => {
  const acao = e.target.closest('[data-acao]')?.dataset.acao;
  const id = focoAtual();
  if (!acao || !id) return;
  const i = cfg.contas.findIndex((c) => c.id === id);
  const conta = cfg.contas[i];
  if (acao === 'renomear') {
    const nome = await pedirTexto('Nome da conta:', conta?.nome || '');
    if (nome) rodar('renomear', { id, nome });
  } else if (acao === 'recarregar') rodar('recarregar', { id });
  else if (acao === 'esq') rodar('mover', { id, para: Math.max(0, i - 1) });
  else if (acao === 'dir') rodar('mover', { id, para: i + 1 });
  else if (acao === 'remover') {
    if (await perguntar(`Remover "${conta?.nome}"? O login desta conta no deck é apagado (a conta do jogo não é afetada).`, 'Remover')) rodar('remover', { id });
  }
});
$('#nova').addEventListener('click', () => rodar('adicionar', {}));
document.querySelectorAll('[data-layout]').forEach((b) => b.addEventListener('click', () => rodar('mudar_layout', { layout: b.dataset.layout })));

listen('estado', (ev) => {
  if (ev.payload && ev.payload.contas) cfg = ev.payload;
  desenhar();
});
listen('conta-carga', (ev) => {
  const { id, estado } = ev.payload || {};
  if (!id) return;
  carga[semHifen(id)] = estado;
  desenhar();
});

rodar('estado');

// ───────────── 📋 Painel: todas as contas num lugar só ─────────────
// Cada conta manda o resumo do AutoHunt a cada 5 s (evento "relatorio"); os botões pedem ações ao
// AutoHunt daquela conta (comando acao_conta).
const rel = {}; // id → { dados, em }
const logAberto = new Set();

const fmt = (n) => {
  n = Number(n);
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e9) return (n / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' bi';
  if (n >= 1e6) return (n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' mi';
  if (n >= 1e3) return (n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
  return Math.round(n).toLocaleString('pt-BR');
};
const hora = (t) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function cardHtml(c) {
  const r = rel[c.id];
  const d = r?.dados;
  const idade = r ? Math.round((Date.now() - r.em) / 1000) : null;
  const velho = idade == null || idade > 20;
  if (!d || !d.ok) {
    return `<div class="card ${velho ? 'velho' : ''}"><div class="cab"><b>${esc(c.nome)}</b></div>
      <div class="dim">${esc(d?.status || (r ? 'esperando os dados do jogo…' : 'sem notícias desta conta ainda (fez login?)'))}</div>
      <div class="acoes"><button data-ver="${c.id}">🔍 abrir conta</button><button data-rec="${c.id}">↻ recarregar</button></div></div>`;
  }
  const a = d.ativo;
  const hp = a && a.maxHp ? Math.max(0, Math.min(100, (a.hp / a.maxHp) * 100)) : 0;
  const onde = d.noCentro ? `🏥 Centro Pokémon${d.centroMotivo ? ' (' + esc(d.centroMotivo) + ')' : ''}` : `🎯 ${esc(d.hunt || '?')}`;
  const melhor = d.melhor && d.melhor.nome !== d.hunt ? `<div class="dim">melhor agora: ${esc(d.melhor.nome)} (${fmt(d.criterio === 'ouro' ? d.melhor.ouroh : d.melhor.xph)} ${d.criterio === 'ouro' ? 'ouro' : 'xp'}/h)</div>` : '';
  const log = logAberto.has(c.id)
    ? `<div class="log">${(d.log || []).slice().reverse().map(([t, x]) => `${hora(t)}  ${esc(x)}`).join('\n') || 'nada ainda'}</div>`
    : '';
  return `<div class="card ${d.alerta ? 'alerta' : ''} ${velho ? 'velho' : ''}">
    <div class="cab"><b>${esc(c.nome)}</b><span class="dim">${esc(d.nick || '')} · Nv ${d.nivel}</span><span class="esp"></span>
      <span class="dim" title="AutoHunt v${esc(d.versao)}">${velho ? `sem notícias há ${idade ?? '?'} s` : d.pausado ? '⏸ pausado' : '▶ ativo'}</span></div>
    ${d.alerta ? `<div class="alerta-txt">${esc(d.alerta)}</div>` : `<div class="dim">${esc(d.status)}</div>`}
    <div class="linha"><span>${onde}</span><span>${a ? `${esc(a.nome)} Nv ${a.nivel}${d.ativoEhPrincipal ? '' : ' ⚠'}` : ''}</span></div>
    ${a ? `<div class="hp" title="HP ${fmt(a.hp)} / ${fmt(a.maxHp)}"><i style="width:${hp}%;${hp < 30 ? 'background:#f87171' : ''}"></i></div>` : ''}
    <div class="linha"><span>XP/h <span class="num">${fmt(d.xph)}</span>${d.medido ? ' ●' : ''}</span><span>ouro/h <span class="num">${fmt(d.ouroh)}</span></span><span>ouro <span class="num">${fmt(d.ouro)}</span></span></div>
    <div class="linha dim"><span>poções ${fmt(d.cura)} · revives ${fmt(d.revive)}</span><span>${d.principal ? 'principal: ' + esc(d.principal) : ''}</span></div>
    ${melhor}
    <div class="acoes">
      <button data-a="pausar" data-v="${!d.pausado}" data-id="${c.id}">${d.pausado ? '▶ retomar' : '⏸ pausar'}</button>
      <button data-a="foco" data-v="xp" data-id="${c.id}" class="${d.criterio !== 'ouro' ? 'on' : ''}">XP</button>
      <button data-a="foco" data-v="ouro" data-id="${c.id}" class="${d.criterio === 'ouro' ? 'on' : ''}">Gold</button>
      <button data-a="autoCompra" data-v="${!d.autoCompra}" data-id="${c.id}" class="${d.autoCompra ? 'on' : ''}" title="Auto compra de bolas, poções e revives">🛒 ${d.autoCompra ? 'ligada' : 'desligada'}</button>
      <button data-a="checar" data-v="null" data-id="${c.id}" title="Procurar a melhor hunt agora">🔎 checar</button>
      <button data-ver="${c.id}">🔍 abrir conta</button>
      <button data-detalhes="${c.id}" title="Abre a conta com o 📊 do AutoHunt">📊 detalhes</button>
      <button data-log="${c.id}" class="${logAberto.has(c.id) ? 'on' : ''}">🧾 log</button>
    </div>
  </div>`;
}

// ── 📺 Lives: vinculação e bônus de cada conta, e quem está no ar (do próprio jogo) ──
const ROT_BONUS = { xp: 'XP', captura: 'Captura', shiny: 'Shiny' };
const AVISO_MIN = 30; // avisa quando um bônus ativo acaba em menos que isto
function falta(ms) {
  const min = Math.round((ms - Date.now()) / 60000);
  return min >= 60 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}` : `${Math.max(1, min)} min`;
}
function avisosLives() {
  const out = [];
  for (const c of cfg.contas) {
    const lv = rel[c.id]?.dados?.lives;
    if (!lv) continue;
    for (const [site, rot] of [['twitch', 'Twitch'], ['kick', 'Kick']]) {
      const t = lv[site];
      if (!t?.vinculado) continue;
      for (const [b, ms] of Object.entries(t.bonus || {})) {
        if (ms > Date.now() && ms - Date.now() < AVISO_MIN * 60000) out.push(`⏰ ${esc(c.nome)}: bônus de ${ROT_BONUS[b] || esc(b)} da ${rot} acaba em ${falta(ms)}`);
      }
    }
  }
  return out;
}
// Janelas de live que o Deck abriu: rótulo → { id, conta, site, canal, nome, original, trocas }.
// Se a live sair do ar, a janela vai para outra live oficial no ar do mesmo site (a reserva).
const assistindo = new Map();
const siteDe = (url) => (/kick\.com/.test(url) ? 'kick' : 'twitch');
function livesNoAr(site) {
  for (const c of cfg.contas) {
    const l = rel[c.id]?.dados?.lives?.[site]?.aoVivo;
    if (Array.isArray(l)) return l;
  }
  return null;
}
async function cobrirLivesForaDoAr() {
  for (const [label, w] of assistindo) {
    const noAr = livesNoAr(w.site);
    if (!noAr || noAr.some((x) => x.canal === w.canal)) continue; // sem dados, ou continua no ar
    // reserva: a mais assistida que esta conta ainda não tem aberta
    const abertas = new Set([...assistindo.values()].filter((o) => o.id === w.id && o.site === w.site).map((o) => o.canal));
    const reserva = noAr.find((x) => !abertas.has(x.canal));
    if (!reserva) {
      w.aviso = 'saiu do ar e não há outra live no ar agora';
      continue;
    }
    try {
      await invoke('trocar_live', { label, url: reserva.url });
      w.aviso = `${w.nome} saiu do ar → trocou para ${reserva.nome} às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      Object.assign(w, { canal: reserva.canal, nome: reserva.nome, url: reserva.url });
    } catch (e) {
      assistindo.delete(label);
    }
  }
}
function assistindoHtml() {
  if (!assistindo.size) return '';
  const linhas = [...assistindo.entries()]
    .map(([label, w]) => {
      const voltou = w.canal !== w.original.canal && (livesNoAr(w.site) || []).some((x) => x.canal === w.original.canal);
      return `<div class="linha" style="align-items:center"><span>📺 <b>${esc(w.nome)}</b> <span class="dim">${w.site === 'kick' ? 'Kick' : 'Twitch'} · ${esc(w.conta)}</span>
        ${w.aviso ? `<br><span class="dim">${esc(w.aviso)}</span>` : ''}</span>
        <span>${voltou ? `<button data-voltar="${esc(label)}" title="A live que você abriu voltou ao ar">↩ voltar para ${esc(w.original.nome)}</button>` : ''}
        <button data-fechar-live="${esc(label)}" class="perigo" title="Fechar esta live">✕</button></span></div>`;
    })
    .join('');
  return `<div class="card" style="margin-top:12px"><b>Assistindo agora</b>${linhas}
    <div class="dim" style="font-size:11px">Se uma live sair do ar, a janela troca sozinha para outra live oficial no ar do mesmo site (com o bônus ligado).</div></div>`;
}

function livesHtml() {
  const contas = cfg.contas.filter((c) => rel[c.id]?.dados?.lives);
  if (!contas.length) return '';
  const linhaSite = (c, site, rot) => {
    const t = rel[c.id].dados.lives[site];
    if (!t) return `<div class="dim">${rot}: o jogo não mandou</div>`;
    if (!t.vinculado) return `<div><b>${rot}</b> <span style="color:#ffb74d">não vinculada no jogo</span> <span class="dim">(os pontos não viram bônus)</span></div>`;
    const ativos = Object.entries(t.bonus || {}).filter(([, ms]) => ms > Date.now());
    const txt = ativos.length
      ? ativos.map(([b, ms]) => `<span style="color:${ms - Date.now() < AVISO_MIN * 60000 ? '#fcd34d' : '#86efac'}">+${t.pct || 15}% ${ROT_BONUS[b] || esc(b)} · falta ${falta(ms)}</span>`).join(' · ')
      : '<span class="dim">nenhum bônus ativo</span>';
    return `<div><b>${rot}</b> <span class="dim">${esc(t.login || '')}</span> · ${txt}</div>`;
  };
  const contasHtml = contas
    .map((c) => `<div class="card" style="gap:4px"><div class="cab"><b>${esc(c.nome)}</b><span class="dim">${esc(rel[c.id].dados.nick || '')}</span></div>
      ${linhaSite(c, 'twitch', 'Twitch')}${linhaSite(c, 'kick', 'Kick')}</div>`)
    .join('');
  // quem está no ar (lista do jogo, só canais com o bônus ligado): igual para todas as contas
  const base = rel[contas[0].id].dados.lives;
  const opcoes = cfg.contas.map((c) => `<option value="${c.id}">${esc(c.nome)}</option>`).join('');
  const listaSite = (site, rot) => {
    const l = base[site]?.aoVivo || [];
    if (!l.length) return `<div class="dim">${rot}: ninguém no ar agora</div>`;
    return `<div><b>${rot}</b> · ${l.length} no ar</div>` + l
      .map((x) => `<div class="linha" style="align-items:center"><span><span style="color:#f87171">●</span> ${esc(x.nome)} <span class="dim">${Number(x.espectadores).toLocaleString('pt-BR')} assistindo</span></span>
        <button data-assistir="${esc(x.url)}" title="Abre a live na coluna da direita do Deck, com o login da conta escolhida">▶ assistir</button></div>`)
      .join('');
  };
  return `<h3 style="margin:18px 0 8px">📺 Lives</h3>
    <div class="cards">${contasHtml}</div>
    ${assistindoHtml()}
    <div class="card" style="margin-top:12px">
      <div class="linha" style="align-items:center"><b>No ar agora</b>
        <label class="dim">assistir na conta <select id="conta-live" style="background:#120c18;color:#e9d5ff;border:1px solid #4c3760;border-radius:4px">${opcoes}</select></label></div>
      ${listaSite('twitch', 'Twitch')}${listaSite('kick', 'Kick')}
      <div class="dim" style="font-size:11px">A live abre na coluna da direita do Deck (sempre à vista, até 4), com o login da Twitch/Kick daquela conta:
        assista como qualquer pessoa. Os pontos só viram bônus com a Twitch/Kick vinculada no jogo; resgate pelo próprio site.</div>
    </div>`;
}

function desenharPainel() {
  const p = $('#painel');
  const mostrar = cfg.layout === 'painel';
  p.hidden = !mostrar;
  if (!mostrar) return;
  if (p.contains(document.activeElement) && document.activeElement.tagName === 'SELECT') return;
  const vivos = cfg.contas.map((c) => rel[c.id]?.dados).filter((d) => d?.ok);
  const soma = (k) => vivos.reduce((t, d) => t + (Number(d[k]) || 0), 0);
  const alertas = vivos.filter((d) => d.alerta).length;
  const rolagem = p.scrollTop;
  const contaLive = $('#conta-live')?.value;
  const avisos = avisosLives();
  p.innerHTML = `
    <div class="topo">
      <b>📋 ${cfg.contas.length} conta${cfg.contas.length === 1 ? '' : 's'}</b>
      <span>XP/h total <span class="num">${fmt(soma('xph'))}</span></span>
      <span>ouro/h total <span class="num">${fmt(soma('ouroh'))}</span></span>
      <span>ouro total <span class="num">${fmt(soma('ouro'))}</span></span>
      ${alertas ? `<span style="color:#fca5a5">⚠ ${alertas} conta${alertas === 1 ? '' : 's'} precisando de atenção</span>` : ''}
      <span class="esp"></span>
      <button data-todas="false">▶ retomar todas</button>
      <button data-todas="true">⏸ pausar todas</button>
    </div>
    ${avisos.length ? `<div class="card alerta" style="margin-bottom:12px">${avisos.map((a) => `<div>${a}</div>`).join('')}</div>` : ''}
    <div class="cards">${cfg.contas.map(cardHtml).join('')}</div>
    ${livesHtml()}`;
  if (contaLive && $('#conta-live')) $('#conta-live').value = contaLive;
  p.scrollTop = rolagem;
}

$('#painel').addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.a) {
    // data-v é true/false/null ou um texto ("xp", "ouro"), que não é JSON.
    let v = b.dataset.v;
    try { v = JSON.parse(v); } catch { /* fica o texto */ }
    await invoke('acao_conta', { id: b.dataset.id, nome: b.dataset.a, valor: v }).catch((x) => avisar(String(x)));
  } else if (b.dataset.todas) {
    for (const c of cfg.contas) await invoke('acao_conta', { id: c.id, nome: 'pausar', valor: b.dataset.todas === 'true' }).catch(() => {});
  } else if (b.dataset.ver) {
    await rodar('focar', { id: b.dataset.ver });
    await rodar('mudar_layout', { layout: 'uma' });
  } else if (b.dataset.detalhes) {
    await rodar('focar', { id: b.dataset.detalhes });
    await rodar('mudar_layout', { layout: 'uma' });
    await invoke('acao_conta', { id: b.dataset.detalhes, nome: 'abrir', valor: true }).catch(() => {});
  } else if (b.dataset.rec) {
    await rodar('recarregar', { id: b.dataset.rec });
  } else if (b.dataset.assistir) {
    const id = $('#conta-live')?.value || focoAtual();
    const url = b.dataset.assistir;
    const site = siteDe(url);
    const x = (livesNoAr(site) || []).find((l) => l.url === url);
    // já aberta nesta conta: não abre outra igual
    if ([...assistindo.values()].some((w) => w.id === id && w.url === url)) {
      await avisar('Esta live já está aberta nesta conta (na coluna da direita).');
      return;
    }
    try {
      const label = await invoke('assistir', { id, url });
      const info = { canal: x?.canal || url.split('/').pop(), nome: x?.nome || url.split('/').pop(), url };
      assistindo.set(label, { id, conta: cfg.contas.find((c) => c.id === id)?.nome || '', site, ...info, original: { ...info } });
    } catch (e) {
      await avisar(String(e));
    }
  } else if (b.dataset.fecharLive) {
    await invoke('fechar_live', { label: b.dataset.fecharLive }).catch(() => {});
    assistindo.delete(b.dataset.fecharLive);
  } else if (b.dataset.voltar) {
    const w = assistindo.get(b.dataset.voltar);
    if (w) {
      await invoke('trocar_live', { label: b.dataset.voltar, url: w.original.url }).catch(() => {});
      Object.assign(w, { canal: w.original.canal, nome: w.original.nome, url: w.original.url, aviso: '' });
    }
  } else if (b.dataset.log) {
    logAberto.has(b.dataset.log) ? logAberto.delete(b.dataset.log) : logAberto.add(b.dataset.log);
  }
  setTimeout(desenharPainel, 300);
});

listen('relatorio', (ev) => {
  const { id, dados } = ev.payload || {};
  if (!id) return;
  rel[id] = { dados, em: Date.now() };
  desenharPainel();
});
listen('live-fechada', (ev) => {
  assistindo.delete(ev.payload);
  desenharPainel();
});
// a cada 30 s confere se alguma live aberta saiu do ar (a lista do jogo vem nos resumos das contas)
setInterval(() => cobrirLivesForaDoAr().then(desenharPainel), 30000);
invoke('relatorios').then((m) => {
  for (const [id, dados] of Object.entries(m || {})) rel[id] = { dados, em: Date.now() };
  desenharPainel();
});
setInterval(desenharPainel, 5000);

// ───────────── Atualização ─────────────
// Ao abrir e a cada 6 h: se a última release do GitHub tem versão nova do Deck, mostra o aviso na barra.
async function verificarAtualizacao() {
  let nova = null;
  try {
    nova = await invoke('verificar_atualizacao');
  } catch {
    return; // sem internet ou GitHub fora: tenta de novo na próxima
  }
  const caixa = $('#atualizacao');
  caixa.hidden = !nova;
  if (!nova) return;
  $('#atualizacao-txt').textContent = `Nova versão ${nova.versao} (você tem ${nova.atual})`;
  caixa.title = nova.pagina;
}
$('#atualizar').addEventListener('click', async () => {
  const b = $('#atualizar');
  if (!(await perguntar('Baixar e abrir o instalador da versão nova? O Deck fecha para atualizar; os logins das contas continuam salvos.', 'Atualizar'))) return;
  b.disabled = true;
  b.textContent = '⏳ baixando…';
  try {
    await invoke('atualizar');
  } catch (e) {
    await avisar(String(e));
    b.disabled = false;
    b.textContent = '⬆ Atualizar';
  }
});
verificarAtualizacao();
setInterval(verificarAtualizacao, 6 * 3600 * 1000);
