/* O painel "Monte o seu": monta os grupos de escolha a partir do catálogo,
   guarda a configuração no endereço (#c=…) e avisa quem estiver ouvindo. */
import { MODELOS, CAIXAS, LUNETAS, MOSTRADORES, PULSEIRAS, CORES_PULSEIRA, METAIS, PADRAO, ajustar, preco, resumo } from './catalogo.js';

const ORDEM = ['modelo', 'caixa', 'luneta', 'mostrador', 'pulseira', 'corPulseira', 'gravacao'];

function lerEndereco() {
  const m = location.hash.match(/c=([^&]+)/);
  if (!m) return null;
  try {
    const v = decodeURIComponent(m[1]).split('~');
    const c = {}; ORDEM.forEach((k, i) => { c[k] = v[i] || ''; });
    return c;
  } catch { return null; }
}
function escreverEndereco(c) {
  const v = ORDEM.map(k => encodeURIComponent(String(c[k] || '').replace(/~/g, '-'))).join('~');
  history.replaceState(null, '', `#c=${v}`);
}

const brl = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });

function amostra(tipo, chave, cfg) {
  if (tipo === 'caixa') {
    const cx = CAIXAS[chave];
    return cx.caixa === cx.luneta ? METAIS[cx.caixa].cor
      : `linear-gradient(135deg, ${METAIS[cx.caixa].cor} 50%, ${METAIS[cx.luneta].cor} 50%)`;
  }
  if (tipo === 'luneta') {
    const L = LUNETAS[chave];
    if (L.topo) return `linear-gradient(180deg, ${L.topo} 50%, ${L.base} 50%)`;
    if (L.cor) return L.cor;
    const m = METAIS[CAIXAS[cfg.caixa].luneta].cor;
    return L.tipo === 'canelada' ? `repeating-linear-gradient(90deg, ${m} 0 3px, #8d9093 3px 5px)` : m;
  }
  if (tipo === 'mostrador') {
    const d = MOSTRADORES[chave];
    return d.raio ? `radial-gradient(circle at 35% 30%, color-mix(in srgb, ${d.cor} 70%, white), ${d.cor} 70%)` : d.cor;
  }
  if (tipo === 'corPulseira') {
    if (cfg.pulseira === 'flex') return CORES_PULSEIRA.borracha[chave].cor;
    if (chave === 'caixa') return amostra('caixa', cfg.caixa, cfg);
    const p = CORES_PULSEIRA.metal[chave];
    return p.lados === p.meio ? METAIS[p.lados].cor
      : `linear-gradient(90deg, ${METAIS[p.lados].cor} 33%, ${METAIS[p.meio].cor} 33% 67%, ${METAIS[p.lados].cor} 67%)`;
  }
  return null;
}

export function criarConfigurador({ raiz, aoMudar, aoFocarGravacao }) {
  const grupos = raiz.querySelector('.grupos');
  const cfg = ajustar(Object.assign({}, PADRAO, lerEndereco() || {}));

  const titulo = { modelo: 'Modelo', caixa: 'Caixa e luneta', luneta: 'Luneta', mostrador: 'Mostrador', pulseira: 'Pulseira', corPulseira: 'Cor da pulseira' };

  function opcoes(k) {
    const m = MODELOS[cfg.modelo];
    switch (k) {
      case 'modelo': return Object.keys(MODELOS).map(c => [c, MODELOS[c].nome]);
      case 'caixa': return Object.keys(CAIXAS).map(c => [c, CAIXAS[c].nome]);
      case 'luneta': return m.luneta.map(c => [c, LUNETAS[c].nome]);
      case 'mostrador': return m.mostrador.map(c => [c, MOSTRADORES[c].nome]);
      case 'pulseira': return Object.keys(PULSEIRAS).map(c => [c, PULSEIRAS[c].nome, PULSEIRAS[c].detalhe]);
      case 'corPulseira': {
        const g = cfg.pulseira === 'flex' ? CORES_PULSEIRA.borracha : CORES_PULSEIRA.metal;
        return Object.keys(g).map(c => [c, g[c].nome]);
      }
    }
    return [];
  }

  function desenhar() {
    grupos.innerHTML = '';
    ['modelo', 'caixa', 'luneta', 'mostrador', 'pulseira', 'corPulseira'].forEach(k => {
      const fs = document.createElement('fieldset');
      fs.className = `grupo grupo-${k}`;
      const lista = opcoes(k);
      const atual = lista.find(o => o[0] === cfg[k]);
      fs.innerHTML = `<legend>${titulo[k]} <span>${atual ? atual[1] : ''}</span></legend><div class="opcoes"></div>`;
      const box = fs.querySelector('.opcoes');
      const comAmostra = !['modelo', 'pulseira'].includes(k);
      lista.forEach(([valor, nome, detalhe]) => {
        const id = `o-${k}-${valor}`;
        const lab = document.createElement('label');
        lab.className = comAmostra ? 'op op-amostra' : 'op op-texto';
        lab.htmlFor = id;
        lab.innerHTML = `<input type="radio" name="${k}" id="${id}" value="${valor}" ${cfg[k] === valor ? 'checked' : ''}>`
          + (comAmostra ? `<span class="cor" style="background:${amostra(k, valor, cfg)}"></span><span class="sr">${nome}</span>`
            : `<span class="nome">${nome}</span>${detalhe ? `<span class="det">${detalhe}</span>` : ''}`);
        if (comAmostra) lab.title = nome;
        box.appendChild(lab);
      });
      grupos.appendChild(fs);
    });
    const fg = document.createElement('div');
    fg.className = 'grupo grupo-gravacao';
    fg.innerHTML = `<label for="gravacao">Gravação no fundo <span>opcional, até 22 caracteres</span></label>
      <input id="gravacao" name="gravacao" type="text" maxlength="22" autocomplete="off" spellcheck="false" placeholder="Ex.: Para o Rui, 2026" value="${cfg.gravacao.replace(/"/g, '&quot;')}">`;
    grupos.appendChild(fg);
    const inp = fg.querySelector('input');
    inp.addEventListener('focus', () => aoFocarGravacao?.(true));
    inp.addEventListener('blur', () => aoFocarGravacao?.(false));
    inp.addEventListener('input', () => { cfg.gravacao = inp.value.slice(0, 22); publicar(false); });
  }

  function publicar(redesenhar) {
    ajustar(cfg);
    if (redesenhar) {
      const foco = document.activeElement?.id;
      desenhar();
      if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
    }
    document.querySelectorAll('[data-preco]').forEach(el => { el.textContent = brl(preco(cfg)); });
    const corpo = resumo(cfg).map(([a, b]) => `${a}: ${b}`).join('\n');
    const href = `mailto:boutique@auren.example?subject=${encodeURIComponent('Configuração ' + MODELOS[cfg.modelo].nome)}&body=${encodeURIComponent(corpo + '\n\n' + location.href)}`;
    document.querySelectorAll('[data-email]').forEach(a => { a.href = href; });
    escreverEndereco(cfg);
    aoMudar?.({ ...cfg });
  }

  grupos.addEventListener('change', e => {
    const t = e.target;
    if (t.type !== 'radio') return;
    cfg[t.name] = t.value;
    publicar(true);
  });

  /* reserva: diálogo com o resumo */
  const dlg = document.querySelector('.reserva');
  document.querySelector('[data-reservar]').addEventListener('click', () => {
    dlg.querySelector('.reserva-lista').innerHTML = resumo(cfg).map(([a, b]) => `<div><dt>${a}</dt><dd>${b.replace(/</g, '&lt;')}</dd></div>`).join('');
    dlg.querySelector('.reserva-status').textContent = '';
    dlg.showModal();
  });
  dlg.querySelector('[data-copiar]').addEventListener('click', async () => {
    const st = dlg.querySelector('.reserva-status');
    try { await navigator.clipboard.writeText(location.href); st.textContent = 'Link copiado.'; }
    catch { st.textContent = 'Não deu para copiar. Copie o endereço da barra do navegador.'; }
  });

  desenhar();
  publicar(false);
  return { cfg };
}
