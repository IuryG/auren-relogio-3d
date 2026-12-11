/* Guardas de desempenho.

   LITE liga no celular e no tablet (toque como ponteiro principal) ou com
   `?lite=1`. A cena decide o que cortar nesse modo; o palco limita a
   resolução e liga o regulador de quadros. */
import { qs } from './util.js';

export const LITE = matchMedia('(hover: none) and (pointer: coarse)').matches || qs('lite', '0') === '1';

/* Teto de densidade de pixels. Um iPhone pede 3x; a 1,5x a diferença quase
   não se vê e o custo cai para um quarto. */
export const DPR_MAX = LITE ? 1.5 : 2;

/**
 * Regulador de quadros: mede a média real do tempo de quadro e baixa a
 * resolução quando ela passa do limite, sobe de volta quando sobra folga.
 * No desktop fica desligado por padrão (a resolução não oscila à toa).
 */
export function criarRegulador({ ativo = LITE, piso = 0.6, lentoMs = 23, folgaMs = 13.8, aoMudar } = {}) {
  const R = { escala: 1, acc: 0, n: 0, ativo, relogio: 0 };
  R.medir = rawDt => {
    R.relogio += rawDt;
    /* os primeiros segundos são carga de shader e textura, não regime */
    if (!R.ativo || R.relogio < 2.2) return;
    R.acc += rawDt; R.n++;
    if (R.n < 40 && R.acc < 0.9) return;
    const media = (R.acc / R.n) * 1000;
    R.acc = 0; R.n = 0;
    const antes = R.escala;
    if (media > lentoMs && R.escala > piso) R.escala = Math.max(piso, R.escala * (media > 50 ? 0.64 : 0.85));
    else if (media < folgaMs && R.escala < 1) R.escala = Math.min(1, R.escala + 0.08);
    if (R.escala !== antes && aoMudar) aoMudar(R.escala);
  };
  return R;
}
