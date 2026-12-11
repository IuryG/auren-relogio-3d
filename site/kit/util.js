/* Utilitários compartilhados pelo kit. Nada aqui depende do three.js. */

export const Q = new URLSearchParams(location.search);
/** Lê um parâmetro da URL como texto, com valor padrão. */
export const qs = (k, d) => (Q.has(k) ? Q.get(k) : d);
/** Lê um parâmetro da URL como número, com valor padrão. */
export const qn = (k, d) => { const v = parseFloat(Q.get(k)); return Number.isFinite(v) ? v : d; };

export const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = v => clamp(v, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
/** smoothstep: 0 antes de e0, 1 depois de e1, curva suave no meio. */
export const smooth = (e0, e1, x) => { const t = sat((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* Amortecimento independente da taxa de quadros: o valor persegue o alvo e
   cobre a mesma fração do caminho por segundo a 30 ou a 144 quadros.
   `taxa` alta = responde rápido; baixa = pesado, "câmera de cinema". */
export const damp = (atual, alvo, taxa, dt) => lerp(atual, alvo, 1 - Math.exp(-taxa * dt));

/** Mescla profunda de objetos de opções: `extra` sobrescreve `base` campo a campo. */
export function mesclar(base, extra = {}) {
  const out = Object.assign({}, base);
  for (const k in extra) {
    const v = extra[k], b = base[k];
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && b && typeof b === 'object' && !Array.isArray(b)
      ? mesclar(b, v) : v;
  }
  return out;
}

/** Gerador pseudoaleatório com semente: a mesma cena sai igual a cada carga. */
export function aleatorio(semente) {
  let a = semente | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* O viewport de layout, não a janela. No celular `innerWidth` pode passar da
   largura visível (437 contra 390 numa medição), e o canvas sairia
   mais largo que a tela, cortando a borda direita da cena. */
export const vpW = () => document.documentElement.clientWidth || innerWidth;
export const vpH = () => document.documentElement.clientHeight || innerHeight;

/** Cria um <canvas> 2D do tamanho pedido. */
export function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
