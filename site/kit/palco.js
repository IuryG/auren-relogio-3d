/* O palco: renderer, cena, câmera, tamanho e o laço de quadros.

   Se o WebGL falhar (ou com `?nogl=1`), `criarPalco` devolve null e marca
   <html class="sem-webgl">; o CSS do site mostra um fundo estático no lugar.
   `?relogio=timer` troca o requestAnimationFrame por setTimeout, para testes
   automatizados em que a aba não recebe quadros. */
import * as THREE from 'three';
import { qs, vpW, vpH } from './util.js';
import { DPR_MAX, criarRegulador } from './desempenho.js';

export function criarPalco({
  canvas,
  fundo = 0x05070a,
  fov = 40,
  perto = 0.1,
  longe = 400,
  regulador = {}
} = {}) {
  let renderer;
  try {
    if (qs('nogl', '0') !== '0') throw new Error('WebGL desligado por parâmetro');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  } catch (e) {
    document.documentElement.classList.add('sem-webgl');
    console.warn('[kit] sem WebGL:', e.message);
    return null;
  }
  document.documentElement.classList.add('com-webgl');

  renderer.setClearColor(fundo, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  /* Com a pós-produção ligada, o tom (ACES) e a gradação são feitos no último
     passe; `pos.js` troca isso quando ela está desligada. */
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(fundo);
  const camera = new THREE.PerspectiveCamera(fov, vpW() / vpH(), perto, longe);
  scene.add(camera);

  const redims = [];
  const quadros = [];
  const reg = criarRegulador(Object.assign({ aoMudar: () => redimensionar() }, regulador));
  const dpr = () => Math.min(window.devicePixelRatio || 1, DPR_MAX) * reg.escala;

  function redimensionar() {
    const w = vpW(), h = vpH();
    document.documentElement.style.setProperty('--vw', w + 'px');
    document.documentElement.style.setProperty('--vh', h + 'px');
    renderer.setPixelRatio(dpr());
    /* updateStyle ligado: fixa o CSS do canvas no viewport de layout */
    renderer.setSize(w, h, true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    redims.forEach(fn => fn(w, h, renderer.getPixelRatio()));
  }
  let pendente = 0;
  addEventListener('resize', () => { cancelAnimationFrame(pendente); pendente = requestAnimationFrame(redimensionar); });

  let rodando = false, tAnt = 0, relogio = 0;
  const TIMER = qs('relogio', 'raf') === 'timer';
  const agendar = () => (TIMER ? setTimeout(() => quadro(performance.now()), 16) : requestAnimationFrame(quadro));
  function quadro(agora) {
    if (!rodando) return;
    const bruto = tAnt ? (agora - tAnt) / 1000 : 0;
    /* a animação nunca pula mais que 50 ms; o regulador lê o tempo real */
    const dt = Math.min(bruto, 0.05);
    tAnt = agora; relogio += dt;
    reg.medir(bruto);
    for (let i = 0; i < quadros.length; i++) quadros[i](dt, relogio);
    agendar();
  }

  const palco = {
    renderer, scene, camera, regulador: reg,
    largura: vpW, altura: vpH, dpr,
    get relogio() { return relogio; },
    /** Registra uma função chamada em todo redimensionamento: fn(w, h, dpr). */
    aoRedimensionar(fn) { redims.push(fn); return palco; },
    /** Registra uma função chamada a cada quadro: fn(dt, t). Roda na ordem de registro. */
    aCadaQuadro(fn) { quadros.push(fn); return palco; },
    redimensionar,
    iniciar() { if (rodando) return; rodando = true; tAnt = 0; agendar(); },
    parar() { rodando = false; }
  };
  redimensionar();
  /* aba escondida: o rAF já para sozinho, mas o timer de teste não */
  document.addEventListener('visibilitychange', () => { if (document.hidden) tAnt = 0; });
  return palco;
}
