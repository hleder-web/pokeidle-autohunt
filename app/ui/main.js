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
}

async function rodar(cmd, args) {
  try {
    const r = await invoke(cmd, args);
    if (r && r.contas) cfg = r;
  } catch (e) {
    alert(String(e));
  }
  desenhar();
}

$('#contas').addEventListener('click', (e) => {
  const b = e.target.closest('[data-id]');
  if (b) rodar('focar', { id: b.dataset.id });
});
$('#acoes').addEventListener('click', (e) => {
  const acao = e.target.closest('[data-acao]')?.dataset.acao;
  const id = focoAtual();
  if (!acao || !id) return;
  const i = cfg.contas.findIndex((c) => c.id === id);
  const conta = cfg.contas[i];
  if (acao === 'renomear') {
    const nome = prompt('Nome da conta:', conta?.nome || '');
    if (nome) rodar('renomear', { id, nome });
  } else if (acao === 'recarregar') rodar('recarregar', { id });
  else if (acao === 'esq') rodar('mover', { id, para: Math.max(0, i - 1) });
  else if (acao === 'dir') rodar('mover', { id, para: i + 1 });
  else if (acao === 'remover') {
    if (confirm(`Remover "${conta?.nome}"? O login desta conta no deck é apagado (a conta do jogo não é afetada).`)) rodar('remover', { id });
  }
});
$('#nova').addEventListener('click', () => rodar('adicionar', {}));
document.querySelectorAll('[data-layout]').forEach((b) => b.addEventListener('click', () => rodar('mudar_layout', { layout: b.dataset.layout })));

listen('conta-carga', (ev) => {
  const { id, estado } = ev.payload || {};
  if (!id) return;
  carga[semHifen(id)] = estado;
  desenhar();
});

rodar('estado');
