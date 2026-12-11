/* Animações do HTML por cima da cena.

   Marcação:
     data-rv="up"        entra subindo com fade
     data-rv="fade"      entra só com fade
     data-palavras       (em h1/h2) cada palavra sobe de trás de uma máscara
     data-contar="1234"  o número conta de 0 até o valor quando aparece
                         (data-casas="1" para decimais, data-sufixo=" ms")

   Itens com o mesmo pai entram em cascata (85 ms entre um e outro). Com
   "reduzir movimento" ligado, tudo aparece de uma vez. O CSS está em kit.css. */
import { REDUCE, clamp, smooth, vpH, easeOut } from './util.js';

function separarPalavras(raiz) {
  raiz.querySelectorAll('[data-palavras]').forEach(el => {
    if (el.dataset.pronto) return;
    el.dataset.pronto = '1';
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    /* percorre os nós para manter <em>, <br> e spans de destaque */
    let i = 0;
    const embrulhar = no => {
      Array.from(no.childNodes).forEach(filho => {
        if (filho.nodeType === 3) {
          const partes = filho.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          partes.forEach(p => {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            const m = document.createElement('span');
            m.className = 'rv-mascara'; m.setAttribute('aria-hidden', 'true');
            const w = document.createElement('span');
            w.className = 'rv-palavra'; w.textContent = p;
            w.style.setProperty('--atraso', (i++ * 70) + 'ms');
            m.appendChild(w); frag.appendChild(m);
          });
          filho.replaceWith(frag);
        } else if (filho.nodeType === 1 && filho.tagName !== 'BR') {
          embrulhar(filho);
        }
      });
    };
    embrulhar(el);
    el.classList.add('rv-palavras');
  });
}

function contar(el) {
  const fim = parseFloat(el.dataset.contar);
  const casas = parseInt(el.dataset.casas || '0', 10);
  const sufixo = el.dataset.sufixo || '';
  const fmt = v => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + sufixo;
  if (REDUCE) { el.textContent = fmt(fim); return; }
  const dur = 1600, t0 = performance.now();
  const passo = agora => {
    const k = clamp((agora - t0) / dur, 0, 1);
    el.textContent = fmt(fim * easeOut(k));
    if (k < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/**
 * Liga as revelações. Elementos dentro de `ignorar` (o hero, por exemplo)
 * ficam de fora, para o site disparar quando quiser com `mostrar(el)`.
 */
export function revelar({ raiz = document, ignorar = null, cascata = 85 } = {}) {
  separarPalavras(raiz);
  const itens = Array.from(raiz.querySelectorAll('[data-rv], [data-palavras], [data-contar]'));
  const grupos = new Map();
  itens.forEach(el => {
    const g = grupos.get(el.parentElement) || [];
    g.push(el); grupos.set(el.parentElement, g);
  });
  grupos.forEach(g => g.forEach((el, i) => { el.dataset.rvAtraso = i * cascata; }));

  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    mostrar(e.target, REDUCE ? 0 : parseFloat(e.target.dataset.rvAtraso || 0));
  }), { rootMargin: '0px 0px -10% 0px', threshold: 0.05 });

  itens.forEach(el => {
    if (ignorar && el.closest(ignorar)) return;
    io.observe(el);
  });
}

/** Revela um elemento (e conta, se for contador) depois de `atraso` ms. */
export function mostrar(el, atraso = 0) {
  setTimeout(() => {
    el.classList.add('rv-in');
    if (el.dataset.contar) contar(el);
  }, atraso);
}

/**
 * Saída guiada pela rolagem: cada item some numa janela própria enquanto a
 * página desce os primeiros `distancia` × altura da tela. Use no hero, para
 * ele se desfazer peça por peça em vez de subir em bloco.
 *   seq = [{ el, de: 0, dura: .3, sobe: 16, desfoque: 0 }, …]
 */
export function saida(seq, { distancia = 0.6 } = {}) {
  seq = seq.filter(o => o.el);
  let ligada = false;
  const aplicar = () => {
    const t = clamp(scrollY / Math.max(1, vpH() * distancia), 0, 1);
    if (t <= 0) {
      if (!ligada) return;
      seq.forEach(o => {
        o.el.style.opacity = ''; o.el.style.transform = ''; o.el.style.filter = '';
        o.el.style.pointerEvents = ''; o.el.style.transition = '';
      });
      ligada = false; return;
    }
    ligada = true;
    seq.forEach(o => {
      /* a transição da entrada animaria cada valor escrito aqui, e a saída
         ficaria quase um segundo atrás da rolagem */
      o.el.style.transition = 'none';
      const a = 1 - smooth(o.de || 0, (o.de || 0) + (o.dura || 0.3), t);
      o.el.style.opacity = a.toFixed(3);
      if (o.sobe) o.el.style.transform = `translate3d(0, ${(-(1 - a) * o.sobe).toFixed(1)}px, 0)`;
      if (o.desfoque) o.el.style.filter = a > 0.999 ? '' : `blur(${((1 - a) * o.desfoque).toFixed(1)}px)`;
      o.el.style.pointerEvents = a < 0.05 ? 'none' : '';
    });
  };
  addEventListener('scroll', aplicar, { passive: true });
  addEventListener('resize', aplicar, { passive: true });
  aplicar();
}
