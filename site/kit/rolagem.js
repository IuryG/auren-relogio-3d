/* Rolagem → progresso da câmera.

   Cada elemento com `data-cam` vira um marco. A tomada 0 vale no topo da
   página, a última no fim, e as do meio quando o centro da seção passa pelo
   centro da tela. Entre dois marcos o progresso cresce linearmente: 2,5 quer
   dizer "no meio do caminho entre a tomada 2 e a 3".

   Precisa haver uma seção `data-cam` para cada tomada, na mesma ordem. */
import { clamp, vpH, REDUCE } from './util.js';

export class MapaRolagem {
  constructor({ seletor = '[data-cam]', raiz = document } = {}) {
    this.secoes = Array.from(raiz.querySelectorAll(seletor));
    this.ancoras = [];
    this.max = 1;
    this.medir();
    /* fonte que chega depois, imagem que carrega, menu que abre: tudo muda a
       altura da página sem disparar resize na janela */
    if ('ResizeObserver' in window) new ResizeObserver(() => this.medir()).observe(document.body);
    addEventListener('resize', () => this.medir());
  }

  medir() {
    const doc = document.documentElement;
    this.max = Math.max(1, doc.scrollHeight - vpH());
    const n = this.secoes.length;
    this.ancoras = this.secoes.map((el, i) => {
      if (i === 0) return 0;
      if (i === n - 1) return this.max;
      const r = el.getBoundingClientRect();
      const topo = r.top + scrollY;
      return clamp(topo + r.height * 0.5 - vpH() * 0.5, 0, this.max);
    });
    for (let i = 1; i < n; i++) this.ancoras[i] = Math.max(this.ancoras[i], this.ancoras[i - 1] + 1);
  }

  /** Progresso (0 … n−1) para uma posição de rolagem. */
  progresso(y = scrollY) {
    const A = this.ancoras;
    if (!A.length || y <= A[0]) return 0;
    for (let i = 0; i < A.length - 1; i++) {
      if (y <= A[i + 1]) return i + (y - A[i]) / (A[i + 1] - A[i]);
    }
    return A.length - 1;
  }

  /** Posição de rolagem em que a tomada `i` fica exatamente enquadrada. */
  ancora(i) { return this.ancoras[clamp(i | 0, 0, this.ancoras.length - 1)] || 0; }

  /** Rola até a tomada `i`. */
  irPara(i, suave = true) {
    scrollTo({ top: this.ancora(i), behavior: suave && !REDUCE ? 'smooth' : 'auto' });
  }
}
