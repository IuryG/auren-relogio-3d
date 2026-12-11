/* =====================================================================
   Auren — liga o kit, o relógio, a linha em S e o configurador.

   A câmera fica parada; quem anda é o relógio. Cada seção [data-pose] é uma
   pose (onde o relógio fica na tela, tamanho, quanto está desmontado, como
   está girado). Entre duas poses o x anda numa curva suave, e como a página
   desce enquanto isso, o rastro do relógio na página é um S. Esse rastro é
   desenhado em ouro (svg.fio), calculado das mesmas poses, então ele sempre
   termina no relógio.

   Parâmetros: ?lite=1 ?nogl=1 ?pos=0 ?k=N (abre parado no capítulo N)
   ===================================================================== */
import * as THREE from 'three';
import { criarPalco } from '../kit/palco.js';
import { criarPos } from '../kit/pos.js';
import { revelar, mostrar, saida } from '../kit/revelar.js';
import { LITE } from '../kit/desempenho.js';
import { Q, qn, clamp, smooth, damp, sat, vpW, vpH, REDUCE } from '../kit/util.js';
import { montarCena } from './cena.js';
import { criarConfigurador } from './configurador.js';

/* x, y: posição na tela (0…1); s: tamanho; e: desmontado (0…1); r: giro em graus [x, y, z] */
const POSES = {
  hero:     { d: { x: 0.68, y: 0.53, s: 1.0,  e: 0,    r: [10, -24, 0] },  c: { x: 0.5,  y: 0.31, s: 0.92, e: 0,   r: [10, -20, 0] } },
  caixa:    { d: { x: 0.3,  y: 0.5,  s: 1.1,  e: 0.32, r: [6, 52, 0] },    c: { x: 0.42, y: 0.3,  s: 0.95, e: 0.3, r: [6, 48, 0] } },
  camadas:  { d: { x: 0.66, y: 0.52, s: 0.66, e: 1,    r: [-10, -66, -4] }, c: { x: 0.56, y: 0.31, s: 0.6,  e: 1,   r: [-16, -50, -6] } },
  montagem: { d: { x: 0.31, y: 0.52, s: 0.9,  e: 0,    r: [44, 20, 8] },   c: { x: 0.42, y: 0.3,  s: 0.8,  e: 0,   r: [44, 20, 8] } },
  config:   { d: { x: 0.69, y: 0.5,  s: 1.0,  e: 0,    r: [6, -14, 0] },   c: { x: 0.5,  y: 0.2,  s: 0.68, e: 0,   r: [6, -14, 0] } },
  fim:      { d: { x: 0.5,  y: 0.22, s: 0.42, e: 0,    r: [12, 0, 0] },    c: { x: 0.5,  y: 0.22, s: 0.62, e: 0,   r: [12, 0, 0] } }
};

const IMAGEM = {
  bloom: { forca: 0.18, raio: 0.4, limiar: 2.0 },
  exposicao: 0.85,
  saturacao: 1.02,
  sombras: { cor: [0.86, 1.06, 0.97], quanto: 0.55 },
  realces: { cor: [1.05, 1.0, 0.92], quanto: 0.3 },
  vinheta: 0.8,
  grao: 0.03,
  aberracao: 0.6,
  contraste: 1.04,
  fade: 0
};

/* câmera fixa: distância e lente */
const CAM_Z = 22, CAM_FOV = 26;

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const EM_PE = matchMedia('(max-width: 767px), (max-width: 1100px) and (max-aspect-ratio: 5/6)');
const estreito = () => EM_PE.matches;

/* ------------------------------------------------------------ trajeto */
function criarTrajeto() {
  const secoes = $$('[data-pose]');
  let chaves = [], max = 1;

  function medir() {
    const vh = vpH(), cel = estreito();
    max = Math.max(1, document.documentElement.scrollHeight - vh);
    chaves = secoes.map((sec, i) => {
      const nome = sec.dataset.pose;
      const r = sec.getBoundingClientRect(), topo = r.top + scrollY;
      let y;
      if (i === 0) y = 0;
      else if (i === secoes.length - 1) y = max;
      else if (nome === 'config') y = topo;
      else {
        const b = sec.querySelector('.bloco').getBoundingClientRect();
        const bt = b.top + scrollY;
        y = cel ? bt - vh * 0.56 : bt + b.height / 2 - vh / 2;
      }
      return { y: clamp(y, 0, max), pose: POSES[nome][cel ? 'c' : 'd'], nome };
    });
    for (let i = 1; i < chaves.length; i++) chaves[i].y = Math.max(chaves[i].y, chaves[i - 1].y + 1);
  }

  /* pose para uma rolagem `y`: segura perto de cada chave, anda no meio */
  const saidaPose = { x: 0, y: 0, s: 1, e: 0, r: [0, 0, 0], i: 0 };
  function pose(y, o = saidaPose) {
    const C = chaves;
    let i = 0;
    while (i < C.length - 2 && y > C[i + 1].y) i++;
    const a = C[i], b = C[Math.min(i + 1, C.length - 1)];
    const f = b === a ? 0 : sat((y - a.y) / (b.y - a.y));
    const h = 0.16, g = sat((f - h / 2) / (1 - h));
    const k = g * g * (3 - 2 * g);
    const A = a.pose, B = b.pose;
    o.x = A.x + (B.x - A.x) * k;
    o.y = A.y + (B.y - A.y) * k;
    o.s = A.s + (B.s - A.s) * k;
    o.e = A.e + (B.e - A.e) * k;
    for (let j = 0; j < 3; j++) o.r[j] = A.r[j] + (B.r[j] - A.r[j]) * k;
    o.i = i + k;
    return o;
  }

  /* o fio: amostra o rastro na página inteira */
  const svg = $('.fio'), pFeito = $('.fio-feito'), pFalta = $('.fio-falta');
  const rFeito = $('.fio-feito-r'), rFalta = $('.fio-falta-r');
  const tmp = { x: 0, y: 0, s: 1, e: 0, r: [0, 0, 0], i: 0 };
  function desenharFio() {
    const vw = vpW(), vh = vpH();
    const altura = document.documentElement.scrollHeight;
    /* o svg mora no <main>, que começa abaixo da faixa de aviso; o fio é
       calculado em coordenadas da página, então o svg sobe o mesmo tanto */
    const topoMain = svg.parentElement.getBoundingClientRect().top + scrollY;
    svg.setAttribute('viewBox', `0 0 ${vw} ${altura}`);
    svg.style.height = altura + 'px';
    svg.style.top = -topoMain + 'px';
    let d = '';
    for (let y = 0; y <= max; y += 6) {
      pose(y, tmp);
      d += (d ? 'L' : 'M') + (tmp.x * vw).toFixed(1) + ' ' + (y + tmp.y * vh).toFixed(1);
    }
    pose(max, tmp); d += 'L' + (tmp.x * vw).toFixed(1) + ' ' + (max + tmp.y * vh).toFixed(1);
    pFeito.setAttribute('d', d); pFalta.setAttribute('d', d);
  }
  /* corta o fio em volta do relógio: feito acima, por fazer abaixo */
  function cortar(yDoc, folga) {
    rFeito.setAttribute('height', Math.max(0, yDoc - folga).toFixed(1));
    rFalta.setAttribute('y', (yDoc + folga).toFixed(1));
    rFalta.setAttribute('height', '100000');
  }

  function atualizarTudo() { medir(); desenharFio(); }
  atualizarTudo();
  if ('ResizeObserver' in window) new ResizeObserver(() => atualizarTudo()).observe(document.body);
  addEventListener('resize', atualizarTudo);

  return {
    pose, cortar,
    get chaves() { return chaves; },
    get max() { return max; },
    irPara(i) { const c = chaves[clamp(i, 0, chaves.length - 1)]; scrollTo({ top: c.y, behavior: REDUCE ? 'auto' : 'smooth' }); }
  };
}

/* ------------------------------------------------------------ página */
function ligarAviso() {
  const aviso = $('.aviso'), raiz = document.documentElement;
  const pos = () => raiz.style.setProperty('--aviso-off', Math.max(0, aviso.offsetHeight - scrollY) + 'px');
  addEventListener('scroll', pos, { passive: true });
  addEventListener('resize', pos);
  pos();
}

function ligarMenu() {
  const b = $('.burger'), raiz = document.documentElement;
  const abrir = sim => {
    raiz.classList.toggle('menu-aberto', sim);
    b.setAttribute('aria-expanded', String(sim));
    b.setAttribute('aria-label', sim ? 'Fechar menu' : 'Abrir menu');
  };
  b.addEventListener('click', () => abrir(!raiz.classList.contains('menu-aberto')));
  addEventListener('keydown', e => { if (e.key === 'Escape') abrir(false); });
  $$('.nav-links a').forEach(a => a.addEventListener('click', () => abrir(false)));
}

function ligarNavegacao(trajeto) {
  $$('[data-ir]').forEach(el => el.addEventListener('click', e => { e.preventDefault(); trajeto.irPara(+el.dataset.ir); }));
  $('.marca').addEventListener('click', e => { e.preventDefault(); trajeto.irPara(0); });
  const trilho = $$('.trilho button'), links = $$('.nav-links a[data-ir]');
  const leitura = { r: [0, 0, 0] };
  let ativo = -1;
  const marcar = () => {
    const i = Math.round(trajeto.pose(scrollY, leitura).i);
    if (i === ativo) return;
    ativo = i;
    trilho.forEach(b => b.classList.toggle('ativo', +b.dataset.ir === i));
    links.forEach(a => a.classList.toggle('ativo', +a.dataset.ir === i));
    document.documentElement.classList.toggle('no-config', i === 4);
  };
  addEventListener('scroll', marcar, { passive: true });
  marcar();
}

function entradaDoHero(atraso) {
  $$('.hero [data-rv], .hero [data-palavras]').forEach((el, i) => mostrar(el, REDUCE ? 0 : atraso + i * 120));
}

/* arrastar para girar + botões de vista, só no configurador */
function ligarGiro() {
  const g = { ry: 0, rx: 0, alvoY: 0, alvoX: 0, vista: 0 };
  const VISTAS = { frente: 0, perfil: 70, fundo: 180 };
  const botoes = $$('.monte-vistas button');
  const marcar = nome => botoes.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vista === nome)));
  g.irVista = nome => { g.vista = VISTAS[nome]; g.alvoY = 0; g.alvoX = 0; marcar(nome); };
  botoes.forEach(b => b.addEventListener('click', () => g.irVista(b.dataset.vista)));
  const palco = $('.monte-palco');
  let px = 0, py = 0, arrastando = false;
  palco.addEventListener('pointerdown', e => { arrastando = true; px = e.clientX; py = e.clientY; palco.setPointerCapture(e.pointerId); });
  palco.addEventListener('pointermove', e => {
    if (!arrastando) return;
    g.alvoY += (e.clientX - px) * 0.45; g.alvoX = clamp(g.alvoX + (e.clientY - py) * 0.3, -50, 50);
    px = e.clientX; py = e.clientY;
  });
  const soltar = () => { arrastando = false; };
  palco.addEventListener('pointerup', soltar); palco.addEventListener('pointercancel', soltar);
  return g;
}

/* ------------------------------------------------------------ boot */
async function iniciar() {
  ligarAviso();
  ligarMenu();
  revelar({ ignorar: '.hero' });
  saida([
    { el: $('.hero .hora'), de: 0, dura: 0.25 },
    { el: $('.hero .acoes'), de: 0.08, dura: 0.3, sobe: 16 },
    { el: $('.hero-sub'), de: 0.16, dura: 0.3, sobe: 16 },
    { el: $('.hero h1'), de: 0.26, dura: 0.4, sobe: 24, desfoque: 6 }
  ], { distancia: 0.7 });

  if (document.fonts) {
    await Promise.race([
      Promise.all(['400 60px Marcellus', '500 30px Jost'].map(f => document.fonts.load(f))),
      new Promise(r => setTimeout(r, 2500))
    ]).catch(() => {});
  }

  const trajeto = criarTrajeto();
  ligarNavegacao(trajeto);
  const giro = ligarGiro();

  const palco = criarPalco({ canvas: $('.kit-gl'), fundo: 0x05120d, fov: CAM_FOV });
  let cena = null;
  const config = criarConfigurador({
    raiz: $('#painel'),
    aoMudar: c => cena?.relogio.aplicar(c),
    aoFocarGravacao: sim => giro.irVista(sim ? 'fundo' : 'frente')
  });
  if (!palco) { entradaDoHero(100); return; }

  palco.camera.position.set(0, 0, CAM_Z);
  palco.camera.lookAt(0, 0, 0);
  cena = montarCena({ palco, lite: LITE });
  cena.relogio.aplicar(config.cfg);
  const pos = criarPos(palco, IMAGEM);
  const R = cena.relogio.raiz;

  let yAt = Q.has('k') ? trajeto.chaves[clamp(qn('k', 0), 0, 5)].y : scrollY;
  if (Q.has('k')) { scrollTo(0, yAt); pos.cfg.fade = 1; }
  const p = { x: 0, y: 0, s: 1, e: 0, r: [0, 0, 0], i: 0 };
  let mx = 0, my = 0, tmx = 0, tmy = 0;
  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', e => { tmx = e.clientX / vpW() * 2 - 1; tmy = e.clientY / vpH() * 2 - 1; }, { passive: true });
  }
  let intro = Q.has('k') || REDUCE ? 1 : 0;
  const GRAU = Math.PI / 180;

  palco.aCadaQuadro((dt, t) => {
    /* o relógio persegue a rolagem com peso, e anda em cima do próprio fio */
    yAt = REDUCE ? scrollY : damp(yAt, scrollY, 4.2, dt);
    trajeto.pose(yAt, p);
    intro = Math.min(1, intro + dt / 2.2);
    const io = 1 - (1 - Math.pow(1 - intro, 3));

    const vw = vpW(), vh = vpH();
    const halfH = CAM_Z * Math.tan(CAM_FOV * GRAU / 2), halfW = halfH * vw / vh;
    const pxU = vh / (2 * halfH);
    const sy = p.y * vh + (yAt - scrollY);
    R.position.set((p.x * vw - vw / 2) / pxU, -(sy - vh / 2) / pxU - io * 1.2, 0);
    const base = Math.min(halfH * 0.66, halfW * 0.86) / 4.1;
    const s = base * p.s * (1 - io * 0.12);
    R.scale.setScalar(s);

    mx = damp(mx, tmx, 2.4, dt); my = damp(my, tmy, 2.4, dt);
    giro.ry = damp(giro.ry, giro.vista + giro.alvoY, 5, dt);
    giro.rx = damp(giro.rx, giro.alvoX, 5, dt);
    const noConfig = smooth(3.55, 3.98, p.i) * (1 - smooth(4.02, 4.45, p.i));
    const fim = smooth(4.4, 5, p.i);
    const balanco = REDUCE ? 0 : Math.sin(t * 0.45) * 4 * (1 - noConfig);
    R.rotation.set(
      (p.r[0] + my * 6 + giro.rx * noConfig) * GRAU,
      (p.r[1] + mx * 10 + balanco + giro.ry * noConfig + fim * t * 14 - io * 40) * GRAU,
      p.r[2] * GRAU, 'YXZ');

    /* de costas no configurador: a pulseira abre para a gravação aparecer */
    const deCostas = noConfig * smooth(0.25, 0.75, -Math.cos(giro.ry * GRAU));
    cena.relogio.atualizar(dt, t, p.e, deCostas);
    cena.atualizar(dt, t);

    /* o fio para no alto da pulseira e recomeça embaixo dela */
    trajeto.cortar(yAt + p.y * vh, 3.7 * s * pxU);

    if (pos.cfg.fade < 1) pos.cfg.fade = Math.min(1, pos.cfg.fade + dt / 1.2);
    pos.render(dt, t);
  });

  window.__auren = { palco, cena, trajeto, pos, config };
  palco.renderer.compile(palco.scene, palco.camera);
  palco.iniciar();
  document.documentElement.classList.add('pronto');
  entradaDoHero(Q.has('k') ? 0 : 500);
}

iniciar().catch(e => {
  console.error('[auren]', e);
  document.documentElement.classList.add('sem-webgl');
  entradaDoHero(0);
});
