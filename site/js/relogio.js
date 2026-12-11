/* O relógio, peça por peça, todo gerado em código.

   Unidade: 1 = 10 mm. Eixo local: o mostrador olha para +Z, as 12 h ficam
   em +Y e a pulseira corre ao longo de ±Y, dando a volta por trás (−Z).

   Camadas da vista explodida, da frente para trás (é a ordem da lista do
   capítulo 02): cristal, luneta, ponteiros, mostrador, calibre, caixa, rotor,
   fundo. `atualizar(dt, t, explode)` afasta cada uma ao longo de Z com uma
   cascata, e `pulsar(nome)` levanta só uma peça por um instante (resposta a
   uma troca no configurador). */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { METAIS, LUNETAS, MOSTRADORES, MODELOS, CORES_PULSEIRA, metaisDe } from './catalogo.js';
import { tela, smooth, damp } from '../kit/util.js';

const TAU = Math.PI * 2;
const R_MOST = 1.56;

/* ---------------------------------------------------------------- helpers */
function torno(pts, seg = 128) {
  const g = new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2);
  return g;
}
function poly(pts) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}
function circulo(x, y, r) {
  const s = new THREE.Shape();
  s.absarc(x, y, r, 0, TAU, false);
  return s;
}
function extrudar(shapes, prof, bevel = 0) {
  return new THREE.ExtrudeGeometry(shapes, {
    depth: prof, curveSegments: 24,
    bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2
  });
}
const metal = (cor, rug = 0.2) => new THREE.MeshStandardMaterial({ color: cor, metalness: 1, roughness: rug, envMapIntensity: 0.55 });
const canvasTex = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/* textura de perlage (o pontilhado circular das platinas do calibre) */
function texPerlage() {
  const c = tela(512, 512), x = c.getContext('2d');
  x.fillStyle = '#b9bdc2'; x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 22; j++) for (let i = 0; i < 22; i++) {
    const cx = i * 24 + (j % 2) * 12, cy = j * 24;
    const g = x.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, 17);
    g.addColorStop(0, '#f1f3f5'); g.addColorStop(0.55, '#c4c8cc'); g.addColorStop(1, '#9fa4a9');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, 17, 0, TAU); x.fill();
  }
  return canvasTex(c);
}
/* côtes de Genève: faixas onduladas do rotor e das pontes */
function texCotes() {
  const c = tela(512, 512), x = c.getContext('2d');
  for (let i = 0; i < 16; i++) {
    const g = x.createLinearGradient(0, i * 32, 0, i * 32 + 32);
    g.addColorStop(0, '#9a9ea3'); g.addColorStop(0.5, '#f4f5f6'); g.addColorStop(1, '#9a9ea3');
    x.fillStyle = g; x.fillRect(0, i * 32, 512, 32);
  }
  return canvasTex(c);
}

/* ------------------------------------------------------------- o mostrador */
function desenharMostrador(c, cfg) {
  const m = MODELOS[cfg.modelo], d = MOSTRADORES[cfg.mostrador];
  const S = c.width, R = S / 2, x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, S, S);
  x.translate(R, R);

  /* base: cor + raios de sol (gradiente cônico) + borda mais escura */
  x.fillStyle = d.cor; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
  if (d.raio > 0 && x.createConicGradient) {
    const g = x.createConicGradient(-0.6, 0, 0);
    const a = 0.16 * d.raio;
    [[0, a], [0.25, -a], [0.5, a], [0.75, -a], [1, a]].forEach(([p, v]) =>
      g.addColorStop(p, v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v * 1.4})`));
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
  }
  const vin = x.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
  vin.addColorStop(0, 'rgba(0,0,0,0)'); vin.addColorStop(1, 'rgba(0,0,0,.28)');
  x.fillStyle = vin; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();

  const tinta = d.tinta;
  /* trilho de minutos */
  x.strokeStyle = tinta; x.lineCap = 'butt';
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * TAU, cinco = i % 5 === 0;
    x.lineWidth = cinco ? 5 : 2.4;
    x.beginPath();
    x.moveTo(Math.sin(a) * R * (cinco ? 0.905 : 0.93), -Math.cos(a) * R * (cinco ? 0.905 : 0.93));
    x.lineTo(Math.sin(a) * R * 0.975, -Math.cos(a) * R * 0.975);
    x.stroke();
  }

  /* índices */
  const lume = '#f3f1e3', borda = cfg.caixa === 'amarelo' || cfg.caixa === 'rose' || cfg.caixa === 'duo'
    ? (cfg.caixa === 'rose' ? '#e2a48b' : '#e5bd78') : '#e1e3e4';
  const metalGrad = (w) => {
    const g = x.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, '#6d7074'); g.addColorStop(0.5, borda); g.addColorStop(1, '#7b7e82');
    return g;
  };
  for (let h = 0; h < 12; h++) {
    if (m.data && h === 3) continue;
    if (m.crono && (h === 3 || h === 6 || h === 9)) { if (h !== 6 || true) continue; }
    x.save(); x.rotate(h / 12 * TAU);
    if (m.indices === 'pontos') {
      if (h === 0) {
        x.fillStyle = borda; x.beginPath(); x.moveTo(-46, -R * 0.875); x.lineTo(46, -R * 0.875); x.lineTo(0, -R * 0.72); x.closePath(); x.fill();
        x.fillStyle = lume; x.beginPath(); x.moveTo(-36, -R * 0.865); x.lineTo(36, -R * 0.865); x.lineTo(0, -R * 0.745); x.closePath(); x.fill();
      } else if (h === 6 || h === 9 || h === 3) {
        x.fillStyle = borda; x.fillRect(-17, -R * 0.875, 34, R * 0.17);
        x.fillStyle = lume; x.fillRect(-12, -R * 0.865, 24, R * 0.15);
      } else {
        x.fillStyle = borda; x.beginPath(); x.arc(0, -R * 0.8, 28, 0, TAU); x.fill();
        x.fillStyle = lume; x.beginPath(); x.arc(0, -R * 0.8, 22, 0, TAU); x.fill();
      }
    } else {
      const largo = h === 0 ? 2 : 1;
      for (let k = 0; k < largo; k++) {
        const dx = largo === 2 ? (k ? 14 : -14) : 0;
        x.fillStyle = metalGrad(12); x.fillRect(dx - 10, -R * 0.885, 20, R * 0.19);
        x.fillStyle = lume; x.fillRect(dx - 4, -R * 0.87, 8, R * 0.13);
      }
    }
    x.restore();
  }

  /* cronógrafo: três contadores (3, 6 e 9 h) */
  if (m.crono) {
    const claro = d.cor === '#eeeee8' || d.cor === '#cdb27a';
    const fundoSub = claro ? '#141516' : '#d5d7d8';
    const tintaSub = claro ? '#eceee9' : '#151617';
    [[R * 0.42, 0], [0, R * 0.42], [-R * 0.42, 0]].forEach(([cx, cy]) => {
      x.fillStyle = fundoSub; x.beginPath(); x.arc(cx, cy, R * 0.2, 0, TAU); x.fill();
      x.strokeStyle = borda; x.lineWidth = 5; x.beginPath(); x.arc(cx, cy, R * 0.2, 0, TAU); x.stroke();
      x.strokeStyle = tintaSub; x.lineWidth = 2;
      for (let i = 0; i < 30; i++) {
        const a = i / 30 * TAU, l = i % 5 ? 0.86 : 0.74;
        x.beginPath(); x.moveTo(cx + Math.sin(a) * R * 0.2 * l, cy - Math.cos(a) * R * 0.2 * l);
        x.lineTo(cx + Math.sin(a) * R * 0.19, cy - Math.cos(a) * R * 0.19); x.stroke();
      }
    });
  }

  /* janela da data */
  if (m.data) {
    const dia = String(new Date().getDate());
    x.fillStyle = borda; x.fillRect(R * 0.6, -R * 0.105, R * 0.26, R * 0.21);
    x.fillStyle = '#f7f6f0'; x.fillRect(R * 0.615, -R * 0.09, R * 0.23, R * 0.18);
    x.fillStyle = '#111'; x.font = `600 ${R * 0.15}px Jost, sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(dia, R * 0.73, R * 0.005);
  }

  /* escrita */
  x.fillStyle = tinta; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.font = `400 ${R * 0.105}px Marcellus, serif`;
  try { x.letterSpacing = `${R * 0.012}px`; } catch { /* navegador antigo */ }
  x.fillText('AUREN', 0, -R * 0.42);
  x.font = `500 ${R * 0.046}px Jost, sans-serif`;
  try { x.letterSpacing = `${R * 0.006}px`; } catch { }
  x.fillText('PERPÉTUO', 0, -R * 0.34);
  if (m.crono) {
    x.fillText(m.linha, 0, -R * 0.27);
    x.fillStyle = '#b5322f'; x.font = `500 ${R * 0.05}px Jost, sans-serif`;
    x.fillText(m.sub, 0, R * 0.16);
  } else {
    if (m.data && m.linha === 'DIÁRIO') x.fillText('DIÁRIO', 0, -R * 0.275);
    x.font = `500 ${R * 0.05}px Jost, sans-serif`;
    if (m.linha !== 'DIÁRIO') x.fillText(m.linha, 0, R * 0.3);
    if (m.sub && !m.crono) x.fillText(m.sub, 0, R * 0.37);
    x.font = `500 ${R * 0.034}px Jost, sans-serif`;
    x.fillText('CRONÔMETRO', 0, R * (m.linha === 'DIÁRIO' ? 0.38 : 0.47));
    x.fillText('CERTIFICADO', 0, R * (m.linha === 'DIÁRIO' ? 0.43 : 0.52));
  }
  try { x.letterSpacing = '0px'; } catch { }
}

/* inserto da luneta: anel desenhado num quadrado (o RingGeometry mapeia assim) */
const R_INS_IN = 1.71, R_INS_OUT = 1.99;
function desenharLuneta(c, cfg) {
  const L = LUNETAS[cfg.luneta], m = MODELOS[cfg.modelo];
  const S = c.width, R = S / 2, ri = R * R_INS_IN / R_INS_OUT, x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, S, S); x.translate(R, R);
  const anel = (cor, a0, a1) => {
    x.fillStyle = cor; x.beginPath(); x.arc(0, 0, R, a0, a1); x.arc(0, 0, ri, a1, a0, true); x.closePath(); x.fill();
  };
  const metalico = L.tipo === 'metal';
  const tintaNum = metalico ? '#1b1c1d' : (cfg.caixa === 'aco' ? '#dfe2e2' : '#e7c58a');
  if (metalico) anel('#ffffff', 0, TAU);
  else if (L.topo) { anel(L.topo, Math.PI, TAU); anel(L.base, 0, Math.PI); }
  else anel(L.cor, 0, TAU);
  const rm = (ri + R) / 2;
  x.fillStyle = tintaNum; x.strokeStyle = tintaNum; x.textAlign = 'center'; x.textBaseline = 'middle';

  if (m.gmt) {
    for (let i = 0; i < 24; i++) {
      x.save(); x.rotate(i / 24 * TAU);
      if (i === 0) { x.beginPath(); x.moveTo(-22, -R + 8); x.lineTo(22, -R + 8); x.lineTo(0, -ri - 6); x.closePath(); x.fill(); }
      else if (i % 2 === 0) { x.font = `500 ${(R - ri) * 0.5}px Jost, sans-serif`; x.fillText(String(i), 0, -rm); }
      else { x.fillRect(-7, -rm - 7, 14, 14); }
      x.restore();
    }
  } else if (m.crono) {
    x.font = `500 ${(R - ri) * 0.32}px Jost, sans-serif`;
    const vals = [400, 300, 250, 200, 180, 160, 150, 140, 130, 120, 110, 100, 90, 85, 80, 75, 70, 65, 60];
    vals.forEach(v => {
      const a = 3600 / v / 60 * TAU; /* segundos para 1 unidade → ângulo no ponteiro de segundos */
      x.save(); x.rotate(a); x.fillText(String(v), 0, -rm); x.restore();
    });
    x.font = `500 ${(R - ri) * 0.2}px Jost, sans-serif`;
    x.save(); x.rotate(0.05 * TAU); x.fillText('TACHYMETRE', 0, -rm); x.restore();
  } else {
    for (let i = 0; i < 60; i++) {
      x.save(); x.rotate(i / 60 * TAU);
      if (i === 0) {
        x.beginPath(); x.moveTo(-24, -R + 6); x.lineTo(24, -R + 6); x.lineTo(0, -ri - 4); x.closePath(); x.fill();
        x.fillStyle = '#f3f1e3'; x.beginPath(); x.arc(0, -rm + 2, 8, 0, TAU); x.fill(); x.fillStyle = tintaNum;
      } else if (i % 10 === 0) { x.font = `500 ${(R - ri) * 0.5}px Jost, sans-serif`; x.fillText(String(i), 0, -rm); }
      else if (i < 15) { x.fillRect(-2.5, -R + 10, 5, (R - ri) * 0.5); }
      else if (i % 5 === 0) { x.fillRect(-6, -R + 10, 12, (R - ri) * 0.62); }
      x.restore();
    }
  }
}

/* rehaut: a parede inclinada entre mostrador e luneta, com o nome gravado */
function texRehaut() {
  const c = tela(2048, 64), x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 2048, 64);
  x.fillStyle = '#3a3c3e'; x.font = '400 30px Marcellus, serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
  for (let i = 0; i < 20; i++) x.fillText('AUREN', (i + 0.5) * 2048 / 20, 34);
  return canvasTex(c);
}

/* gravação no fundo: o texto da pessoa em arco + uma linha reta no centro */
function desenharFundo(c, texto) {
  const S = c.width, R = S / 2, x = c.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, S, S);
  if (!texto) return;
  x.translate(R, R);
  x.fillStyle = '#2b2c2d'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const tam = texto.length > 14 ? R * 0.15 : R * 0.2;
  x.font = `400 ${tam}px Marcellus, serif`;
  x.fillText(texto, 0, 0);
  x.strokeStyle = '#2b2c2d'; x.lineWidth = 2;
  x.beginPath(); x.arc(0, 0, R * 0.82, 0, TAU); x.stroke();
  x.beginPath(); x.arc(0, 0, R * 0.78, 0, TAU); x.stroke();
}

/* ------------------------------------------------------------- ponteiros */
function pMercedesHora() {
  return {
    metal: [poly([[-0.035, -0.18], [0.035, -0.18], [0.035, 0.52], [-0.035, 0.52]]), circulo(0, 0.66, 0.175),
      poly([[-0.07, 0.8], [0.07, 0.8], [0, 0.98]])],
    lume: [circulo(0, 0.66, 0.135), poly([[-0.045, 0.82], [0.045, 0.82], [0, 0.93]])]
  };
}
function pEspadaMinuto() {
  return {
    metal: [poly([[-0.035, -0.25], [0.035, -0.25], [0.048, 0.1], [0.062, 1.22], [0, 1.37], [-0.062, 1.22], [-0.048, 0.1]])],
    lume: [poly([[-0.03, 0.16], [0.03, 0.16], [0.042, 1.17], [0, 1.28], [-0.042, 1.17]])]
  };
}
function pBastao(comp, larg) {
  return {
    metal: [poly([[-larg, -0.16], [larg, -0.16], [larg * 0.8, comp], [0, comp + 0.06], [-larg * 0.8, comp]])],
    lume: [poly([[-larg * 0.35, 0.18], [larg * 0.35, 0.18], [larg * 0.3, comp - 0.06], [-larg * 0.3, comp - 0.06]])]
  };
}
function pSegundos() {
  return {
    metal: [poly([[-0.012, -0.36], [0.012, -0.36], [0.009, 1.45], [-0.009, 1.45]]), circulo(0, 1.08, 0.075), circulo(0, -0.3, 0.06)],
    lume: [circulo(0, 1.08, 0.058)]
  };
}
function pGmt() {
  return {
    metal: [poly([[-0.014, -0.15], [0.014, -0.15], [0.014, 1.28], [-0.014, 1.28]])],
    seta: [poly([[-0.1, 1.24], [0.1, 1.24], [0, 1.46]])]
  };
}

/* ------------------------------------------------------------- pulseira */
function curvaPulseira(sinal) {
  const P = [[2.62, -0.2], [3.02, -0.5], [3.28, -1.25], [3.28, -2.3], [2.92, -3.3], [2.05, -4.05], [0.95, -4.45], [0.25, -4.55]];
  return new THREE.CatmullRomCurve3(P.map(([y, z]) => new THREE.Vector3(0, y * sinal, z)), false, 'centripetal');
}

export function criarRelogio({ lite = false } = {}) {
  const seg = lite ? 72 : 128;
  const raiz = new THREE.Group(); raiz.name = 'relogio';
  const cabeca = new THREE.Group(); raiz.add(cabeca);

  /* materiais compartilhados: trocar a cor deles troca o relógio inteiro */
  const M = {
    caixa: metal('#d9dcdd', 0.2), luneta: metal('#d9dcdd', 0.2),
    lados: metal('#d9dcdd', 0.45), meio: metal('#d9dcdd', 0.3),
    /* os elos de cima pegam a luz de teto em cheio quando o relógio inclina */
    ponteiro: metal('#e8e8e4', 0.15),
    lume: new THREE.MeshStandardMaterial({ color: '#f1efe1', roughness: 0.5, emissive: '#7fbf98', emissiveIntensity: 0.08 }),
    gmt: new THREE.MeshStandardMaterial({ color: '#c22b2b', roughness: 0.35, metalness: 0.3 }),
    rodio: new THREE.MeshStandardMaterial({ color: '#ffffff', map: texPerlage(), metalness: 1, roughness: 0.4, envMapIntensity: 0.7 }),
    cotes: new THREE.MeshStandardMaterial({ color: '#d7b48a', map: texCotes(), metalness: 1, roughness: 0.33 }),
    ponte: new THREE.MeshStandardMaterial({ color: '#dfe2e5', map: texCotes(), metalness: 1, roughness: 0.32 }),
    rodas: metal('#d8b46e', 0.28),
    rubi: new THREE.MeshStandardMaterial({ color: '#9b1530', roughness: 0.15, metalness: 0.1, emissive: '#3a0510', emissiveIntensity: 0.6 }),
    espiral: new THREE.MeshStandardMaterial({ color: '#4562d6', metalness: 0.9, roughness: 0.3 }),
    borracha: new THREE.MeshStandardMaterial({ color: '#151617', roughness: 0.62, metalness: 0 }),
    cristal: new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.06, envMapIntensity: 0.45, clearcoat: 1, depthWrite: false }),
    lente: new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.02, transparent: true, opacity: 0.12, envMapIntensity: 0.6, depthWrite: false })
  };

  M.lados.envMapIntensity = M.meio.envMapIntensity = 0.38;

  /* --- caixa (parte do meio, chifres, rehaut) */
  const caixa = new THREE.Group(); caixa.name = 'caixa'; cabeca.add(caixa);
  /* caixa e chifres numa peça só: a silhueta vista de cima é extrudada com
     borda arredondada, e os chifres descem em direção ao pulso */
  const meio = new THREE.Mesh(geomCaixa(lite), M.caixa);
  meio.name = 'caixa-meio'; caixa.add(meio);
  const rehaut = new THREE.Mesh(torno([[1.56, 0.0], [1.72, 0.19]], seg),
    new THREE.MeshStandardMaterial({ color: '#d9dcdd', map: texRehaut(), metalness: 1, roughness: 0.25, side: THREE.DoubleSide }));
  rehaut.name = 'rehaut'; caixa.add(rehaut);
  /* fundo escuro da caixa, para não se ver através dela */
  const tampa = new THREE.Mesh(new THREE.CircleGeometry(1.71, 64), new THREE.MeshStandardMaterial({ color: '#202224', roughness: 0.8 }));
  tampa.position.z = -0.35; caixa.add(tampa);

  /* guardas da coroa (Abissal e Meridiano) e botões do cronógrafo */
  const guardas = new THREE.Group(); caixa.add(guardas);
  const gGuarda = new RoundedBoxGeometry(0.34, 0.17, 0.4, 2, 0.06);
  [1, -1].forEach(s => { const g = new THREE.Mesh(gGuarda, M.caixa); g.position.set(2.06, s * 0.36, -0.09); guardas.add(g); });
  const botoes = new THREE.Group(); caixa.add(botoes);
  [1, -1].forEach(s => {
    const a = s * 0.55;
    const b = new THREE.Group();
    const tubo = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 24), M.caixa);
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 24), M.caixa);
    tubo.position.y = 0.15; cab.position.y = 0.33; b.add(tubo, cab);
    b.rotation.z = -Math.PI / 2 + a; b.position.set(Math.cos(a) * 2.0, Math.sin(a) * 2.0, -0.09);
    botoes.add(b);
  });

  /* --- coroa (sai para a direita quando explode) */
  const coroa = new THREE.Group(); coroa.name = 'coroa'; cabeca.add(coroa);
  const gCoroa = new THREE.CylinderGeometry(0.25, 0.25, 0.24, 64, 1);
  const pos = gCoroa.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i), vz = pos.getZ(i), r = Math.hypot(vx, vz);
    if (r < 0.2) continue;
    const a = Math.atan2(vz, vx), k = 1 + (Math.cos(a * 24) > 0 ? 0.04 : 0);
    pos.setX(i, vx * k); pos.setZ(i, vz * k);
  }
  gCoroa.computeVertexNormals();
  const cab = new THREE.Mesh(gCoroa, M.caixa); cab.rotation.z = Math.PI / 2; cab.position.x = 2.3;
  const tuboC = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.2, 24), M.caixa); tuboC.rotation.z = Math.PI / 2; tuboC.position.x = 2.12;
  coroa.add(cab, tuboC); coroa.position.z = -0.09;

  /* --- luneta: corpo de metal (três formas) + inserto */
  const luneta = new THREE.Group(); luneta.name = 'luneta'; cabeca.add(luneta);
  const gCorpo = torno([[1.7, 0.18], [2.05, 0.18], [2.07, 0.25], [2.02, 0.325], [1.7, 0.325], [1.7, 0.18]], lite ? 240 : 480);
  {
    /* serrilhado na borda, como nas lunetas giratórias */
    const p = gCorpo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), r = Math.hypot(x, y);
      if (r < 2.03) continue;
      const k = 1 - (Math.cos(Math.atan2(y, x) * 120) > 0 ? 0 : 0.012);
      p.setX(i, x * k); p.setY(i, y * k);
    }
    gCorpo.computeVertexNormals();
  }
  const corpoLuneta = new THREE.Mesh(gCorpo, M.luneta);
  const lisa = new THREE.Mesh(torno([[1.7, 0.18], [2.05, 0.18], [2.06, 0.24], [1.98, 0.33], [1.84, 0.36], [1.7, 0.34], [1.7, 0.18]], seg), M.luneta);
  const canelada = new THREE.Mesh(geomCanelada(lite), M.luneta);
  const canvasLuneta = tela(1024, 1024);
  const texLuneta = canvasTex(canvasLuneta);
  const matInserto = new THREE.MeshPhysicalMaterial({ map: texLuneta, metalness: 0.05, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true });
  const matInsertoMetal = new THREE.MeshStandardMaterial({ map: texLuneta, metalness: 1, roughness: 0.22, transparent: true });
  const inserto = new THREE.Mesh(new THREE.RingGeometry(R_INS_IN, R_INS_OUT, seg, 1), matInserto);
  inserto.position.z = 0.327;
  luneta.add(corpoLuneta, lisa, canelada, inserto);

  /* --- mostrador */
  const mostrador = new THREE.Group(); mostrador.name = 'mostrador'; cabeca.add(mostrador);
  const canvasMost = tela(lite ? 1024 : 2048, lite ? 1024 : 2048);
  const texMost = canvasTex(canvasMost);
  const disco = new THREE.Mesh(new THREE.CircleGeometry(R_MOST, seg), new THREE.MeshStandardMaterial({ map: texMost, metalness: 0.3, roughness: 0.36, envMapIntensity: 0.8 }));
  disco.name = 'mostrador'; mostrador.add(disco);

  /* --- ponteiros */
  const ponteiros = new THREE.Group(); ponteiros.name = 'ponteiros'; cabeca.add(ponteiros);
  const mao = (forma, z) => {
    const g = new THREE.Group();
    const mt = new THREE.Mesh(extrudar(forma.metal, 0.014), M.ponteiro); g.add(mt);
    if (forma.lume) { const l = new THREE.Mesh(extrudar(forma.lume, 0.006), M.lume); l.position.z = 0.012; g.add(l); }
    if (forma.seta) { const s = new THREE.Mesh(extrudar(forma.seta, 0.016), M.gmt); g.add(s); }
    g.position.z = z;
    return g;
  };
  const H = {
    horaM: mao(pMercedesHora(), 0.03), minM: mao(pEspadaMinuto(), 0.075),
    horaB: mao(pBastao(0.92, 0.05), 0.03), minB: mao(pBastao(1.36, 0.042), 0.075),
    seg: mao(pSegundos(), 0.1), gmt: mao(pGmt(), 0.052),
    sub: mao({ metal: [poly([[-0.012, -0.05], [0.012, -0.05], [0.008, 0.28], [-0.008, 0.28]])] }, 0.012)
  };
  Object.values(H).forEach(h => ponteiros.add(h));
  H.sub.position.y = -R_MOST * 0.42;
  const pino = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.13, 20), M.ponteiro);
  pino.rotation.x = Math.PI / 2; pino.position.z = 0.065; ponteiros.add(pino);

  /* --- cristal com a lupa sobre a data */
  const cristal = new THREE.Group(); cristal.name = 'cristal'; cabeca.add(cristal);
  const vidro = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.06, seg), M.cristal);
  vidro.rotation.x = Math.PI / 2; vidro.position.z = 0.37; vidro.renderOrder = 2;
  const lente = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.38, 0.08, 3, 0.035), M.lente);
  lente.position.set(R_MOST * 0.73, 0, 0.43); lente.renderOrder = 3;
  cristal.add(vidro, lente);

  /* --- calibre: platina, rodas, balanço com espiral azul, pontes, rubis */
  const calibre = new THREE.Group(); calibre.name = 'calibre'; cabeca.add(calibre);
  const platina = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.55, 0.1, seg), M.rodio);
  platina.rotation.x = Math.PI / 2; platina.position.z = -0.22; calibre.add(platina);
  const rodas = [];
  [[0, 0, 0.62, 40, 0.5], [0.72, 0.55, 0.36, 24, -1.3], [-0.2, 0.92, 0.28, 18, 2.1], [0.95, -0.35, 0.3, 20, -1.8], [0.15, -0.62, 0.22, 14, 3.2]]
    .forEach(([px, py, r, dentes, vel]) => {
      const rd = new THREE.Mesh(extrudar(engrenagem(r, dentes), 0.035), M.rodas);
      rd.position.set(px, py, -0.16); rd.userData.vel = vel; calibre.add(rd); rodas.push(rd);
      const rubi = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), M.rubi);
      rubi.rotation.x = Math.PI / 2; rubi.position.set(px, py, -0.11); calibre.add(rubi);
    });
  const ponteForma = new THREE.Shape();
  ponteForma.absarc(-0.75, -0.55, 0.22, Math.PI * 0.5, Math.PI * 1.5, false);
  ponteForma.lineTo(0.6, -0.85); ponteForma.absarc(0.6, -0.63, 0.22, -Math.PI * 0.5, Math.PI * 0.5, false); ponteForma.closePath();
  const ponte = new THREE.Mesh(extrudar(ponteForma, 0.05), M.ponte); ponte.position.z = -0.1; calibre.add(ponte);
  const balanco = new THREE.Group(); balanco.position.set(-0.78, -0.58, -0.13); calibre.add(balanco);
  balanco.add(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 8, 48), M.rodas));
  const raio = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.04, 0.025), M.rodas); balanco.add(raio);
  const raio2 = raio.clone(); raio2.rotation.z = Math.PI / 2; balanco.add(raio2);
  const espiralPts = [];
  for (let i = 0; i <= 260; i++) { const a = i / 260 * TAU * 9; const r = 0.05 + 0.25 * i / 260; espiralPts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.03)); }
  const espiral = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(espiralPts), 520, 0.006, 4), M.espiral);
  balanco.add(espiral);

  /* rotor (atrás do calibre, gira como no pulso) */
  const rotor = new THREE.Group(); rotor.name = 'rotor'; cabeca.add(rotor);
  const formaRotor = new THREE.Shape();
  formaRotor.absarc(0, 0, 1.5, 0, Math.PI, false); formaRotor.lineTo(-0.25, 0); formaRotor.absarc(0, 0, 0.25, Math.PI, 0, true); formaRotor.closePath();
  const rot = new THREE.Mesh(extrudar(formaRotor, 0.05), M.cotes); rot.position.z = -0.33; rotor.add(rot);

  /* fundo rosqueado com caneluras e a gravação */
  const fundo = new THREE.Group(); fundo.name = 'fundo'; cabeca.add(fundo);
  fundo.add(new THREE.Mesh(torno([[0.001, -0.63], [1.5, -0.63], [1.76, -0.55], [1.84, -0.44], [1.86, -0.36], [0.001, -0.36]], seg), M.caixa));
  const nCan = lite ? 30 : 48;
  const caneluras = new THREE.InstancedMesh(new RoundedBoxGeometry(0.1, 0.24, 0.06, 1, 0.02), M.caixa, nCan);
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), vP = new THREE.Vector3(), vS = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < nCan; i++) {
    const a = i / nCan * TAU;
    q.setFromEuler(e3.set(0, 0, a - Math.PI / 2));
    mm.compose(vP.set(Math.cos(a) * 1.6, Math.sin(a) * 1.6, -0.64), q, vS);
    caneluras.setMatrixAt(i, mm);
  }
  fundo.add(caneluras);
  const canvasFundo = tela(1024, 1024);
  const texFundo = canvasTex(canvasFundo);
  const gravacao = new THREE.Mesh(new THREE.CircleGeometry(1.32, seg), new THREE.MeshStandardMaterial({ color: '#d9dcdd', map: texFundo, metalness: 1, roughness: 0.24 }));
  gravacao.rotation.y = Math.PI; gravacao.position.z = -0.635; fundo.add(gravacao);

  /* --- pulseira */
  const pulseira = new THREE.Group(); pulseira.name = 'pulseira'; raiz.add(pulseira);
  const metades = [1, -1].map(s => { const g = new THREE.Group(); g.userData.sinal = s; g.userData.curva = curvaPulseira(s); pulseira.add(g); return g; });
  const fecho = new THREE.Mesh(new RoundedBoxGeometry(1.62, 1.7, 0.26, 3, 0.1), M.lados);
  fecho.position.set(0, 0, -4.6); pulseira.add(fecho);
  let elos = [];

  const gTerminal = new RoundedBoxGeometry(2.0, 0.86, 0.26, 3, 0.1);
  function montarPulseira(tipo) {
    metades.forEach(g => { g.children.slice().forEach(c => { g.remove(c); if (c.geometry !== gTerminal) c.geometry?.dispose?.(); }); });
    elos = [];
    /* terminal: a peça que preenche o vão entre os chifres e liga a pulseira à caixa */
    metades.forEach(g => {
      const t = new THREE.Mesh(gTerminal, M.lados);
      t.position.set(0, g.userData.sinal * 2.22, -0.2);
      t.rotation.x = -g.userData.sinal * 0.18;
      g.add(t);
    });
    if (tipo === 'flex') {
      metades.forEach(g => {
        const curva = g.userData.curva;
        const sec = new THREE.Shape();
        /* o quadro de Frenet desta curva plana põe a normal em X: a largura vai no x da seção */
        sec.moveTo(-0.98, -0.13); sec.lineTo(0, -0.15); sec.lineTo(0.98, -0.13); sec.lineTo(0.98, 0.13); sec.lineTo(0, 0.15); sec.lineTo(-0.98, 0.13); sec.closePath();
        const geo = new THREE.ExtrudeGeometry(sec, { steps: lite ? 60 : 110, bevelEnabled: false, extrudePath: curva });
        const m = new THREE.Mesh(geo, M.borracha); g.add(m);
      });
      return;
    }
    const jub = tipo === 'riviera';
    const passoBase = jub ? 0.34 : 0.42;
    /* peças de uma fileira: [deslocamento x, largura, material, meio-passo] */
    const pecas = jub
      ? [[-0.8, 0.42, 'lados', 0], [0.8, 0.42, 'lados', 0], [-0.4, 0.34, 'meio', 0.5], [0.4, 0.34, 'meio', 0.5], [0, 0.44, 'meio', 0]]
      : [[-0.7, 0.62, 'lados', 0], [0.7, 0.62, 'lados', 0], [0, 0.78, 'meio', 0]];
    metades.forEach(g => {
      /* o passo se ajusta para os elos irem do chifre até o fecho sem vão */
      const curva = g.userData.curva, comp = curva.getLength() - 0.45;
      const n = Math.max(4, Math.round(comp / passoBase));
      const passo = comp / n;
      pecas.forEach(([dx, w, mat, meioPasso]) => {
        const alto = mat === 'meio' ? 0.22 : 0.19;
        const geo = new RoundedBoxGeometry(w * 0.985, alto, (comp / n) * (jub && mat === 'meio' && dx !== 0 ? 0.8 : 0.97), 3, 0.075);
        const inst = new THREE.InstancedMesh(geo, M[mat], n);
        inst.userData = { dx, meioPasso, passo, n, curva };
        g.add(inst); elos.push(inst);
      });
    });
    posicionarElos(0);
  }

  const _T = new THREE.Vector3(), _N = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0), _P = new THREE.Vector3(), _B = new THREE.Matrix4(), _S = new THREE.Vector3();
  let explodeElos = -1;
  function posicionarElos(e) {
    if (Math.abs(e - explodeElos) < 1e-4) return;
    explodeElos = e;
    elos.forEach(inst => {
      const { dx, meioPasso, passo, n, curva } = inst.userData;
      const L = curva.getLength();
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5 + meioPasso * 0.5) * passo;
        const u = Math.min(0.999, s / L);
        curva.getPointAt(u, _P); curva.getTangentAt(u, _T);
        _N.crossVectors(_T, _X).normalize();
        const afina = 1 - 0.2 * (s / L);
        _P.x = dx * afina;
        _P.addScaledVector(_N, -e * (0.15 + i * 0.07));
        _B.makeBasis(_X, _N, _T); _B.setPosition(_P);
        _S.set(afina, 1, 1);
        _B.scale(_S);
        inst.setMatrixAt(i, _B);
      }
      inst.instanceMatrix.needsUpdate = true;
    });
  }

  /* --------------------------------------------------- aplicar a escolha */
  let cfgAtual = null;
  function aplicar(cfg) {
    const ant = cfgAtual; cfgAtual = { ...cfg };
    const m = MODELOS[cfg.modelo], L = LUNETAS[cfg.luneta], met = metaisDe(cfg);
    const cor = (mat, k) => { mat.color.set(METAIS[k].cor); };
    cor(M.caixa, met.caixa); cor(M.luneta, met.luneta); cor(M.lados, met.lados); cor(M.meio, met.meio);
    const ouro = met.caixa !== 'aco' && met.caixa !== 'branco';
    M.ponteiro.color.set(ouro ? METAIS[met.caixa].cor : '#e8e8e4');
    rehaut.material.color.set(METAIS[met.caixa].cor);
    gravacao.material.color.set(METAIS[met.caixa].cor);

    guardas.visible = !!m.guardas;
    botoes.visible = !!m.crono;
    lente.visible = !!m.data;
    corpoLuneta.visible = L.tipo === 'ceramica' || L.tipo === 'metal';
    inserto.visible = corpoLuneta.visible;
    canelada.visible = L.tipo === 'canelada';
    lisa.visible = L.tipo === 'lisa';
    inserto.material = L.tipo === 'metal' ? matInsertoMetal : matInserto;
    if (L.tipo === 'metal') matInsertoMetal.color.set(METAIS[met.luneta].cor);

    const merc = m.ponteiros === 'mercedes';
    H.horaM.visible = H.minM.visible = merc;
    H.horaB.visible = H.minB.visible = !merc;
    H.seg.visible = true;
    H.gmt.visible = !!m.gmt;
    H.sub.visible = !!m.crono;
    M.gmt.color.set({ pepsi: '#c22b2b', batman: '#2a62c9', sprite: '#2d8a55', cafe: '#b6772f' }[cfg.luneta] || '#c22b2b');

    desenharMostrador(canvasMost, cfg); texMost.needsUpdate = true;
    if (corpoLuneta.visible) { desenharLuneta(canvasLuneta, cfg); texLuneta.needsUpdate = true; }
    desenharFundo(canvasFundo, cfg.gravacao); texFundo.needsUpdate = true;

    if (cfg.pulseira === 'flex') M.borracha.color.set(CORES_PULSEIRA.borracha[cfg.corPulseira].cor);
    if (!ant || ant.pulseira !== cfg.pulseira) { explodeElos = -1; montarPulseira(cfg.pulseira); }

    /* resposta visual: a peça que mudou levanta e assenta */
    if (ant) {
      if (ant.modelo !== cfg.modelo) ['cristal', 'luneta', 'ponteiros', 'mostrador'].forEach(pulsar);
      if (ant.luneta !== cfg.luneta || ant.caixa !== cfg.caixa) pulsar('luneta');
      if (ant.mostrador !== cfg.mostrador) { pulsar('cristal'); pulsar('mostrador'); }
      if (ant.pulseira !== cfg.pulseira || ant.corPulseira !== cfg.corPulseira) pulsar('pulseira');
    }
  }

  /* ------------------------------------------------------ explosão */
  const CAMADAS = [
    { g: cristal,   z: 4.7,  o: 0.0 },
    { g: luneta,    z: 3.7,  o: 0.06 },
    { g: coroa,     x: 1.1,  o: 0.08 },
    { g: ponteiros, z: 2.75, o: 0.14 },
    { g: mostrador, z: 1.95,  o: 0.22 },
    { g: calibre,   z: 1.05, o: 0.3 },
    { g: rotor,     z: -1.25, o: 0.36 },
    { g: fundo,     z: -2.4, o: 0.36 }
  ];
  const pulsos = {};
  function pulsar(nome) { pulsos[nome] = 1; }

  const agora = new Date();
  let aberta = 0;
  /* vista do fundo: a pulseira, que dá a volta por trás, se abre para mostrar a gravação */
  function atualizar(dt, t, explode, abrirPulseira = 0) {
    aberta = damp(aberta, abrirPulseira, 4, dt);
    CAMADAS.forEach(c => {
      const p = pulsos[c.g.name] || 0;
      const k = smooth(c.o, c.o + 0.62, explode) + p * 0.22;
      if (c.z) c.g.position.z = c.z * k;
      if (c.x) c.g.position.x = c.x * k;
    });
    for (const n in pulsos) pulsos[n] = damp(pulsos[n], 0, 3.2, dt);
    /* pulseira: metades se afastam, elos abrem */
    const kp = smooth(0.45, 0.95, explode) + (pulsos.pulseira || 0) * 0.35;
    const ab = aberta * aberta * (3 - 2 * aberta);
    metades.forEach(g => {
      g.position.y = g.userData.sinal * (kp * 0.75 + ab * 2.6);
      g.position.z = -kp * 0.2 + ab * 1.2;
    });
    fecho.position.z = -4.6 - kp * 0.9 + ab * 1.2;
    fecho.position.y = -ab * 3.6;
    posicionarElos(Math.round(kp * 200) / 200);

    /* hora certa, segundos em 8 passos por segundo */
    agora.setTime(Date.now());
    const s = agora.getSeconds() + Math.floor(agora.getMilliseconds() / 125) / 8;
    const mi = agora.getMinutes() + s / 60, h = (agora.getHours() % 12) + mi / 60;
    const hU = agora.getUTCHours() + mi / 60;
    H.horaM.rotation.z = H.horaB.rotation.z = -h / 12 * TAU;
    H.minM.rotation.z = H.minB.rotation.z = -mi / 60 * TAU;
    H.seg.rotation.z = cfgAtual && MODELOS[cfgAtual.modelo].crono ? 0 : -s / 60 * TAU;
    H.sub.rotation.z = -s / 60 * TAU;
    H.gmt.rotation.z = -hU / 24 * TAU;

    /* o calibre trabalha: balanço a 4 Hz, rodas e rotor */
    balanco.rotation.z = Math.sin(t * TAU * 4) * 1.4;
    espiral.rotation.z = -balanco.rotation.z * 0.18;
    rodas.forEach(r => { r.rotation.z += r.userData.vel * dt * 0.4; });
    rotor.rotation.z = Math.sin(t * 0.35) * 2.2;
  }

  return { raiz, cabeca, pulseira, aplicar, atualizar, pulsar, materiais: M };
}

/* silhueta da caixa vista de cima: círculo com quatro chifres que se
   afinam; o vão entre os chifres tem a largura da pulseira (2,04) */
function geomCaixa(lite) {
  const R = 2.0, LI = 1.02, PONTA = 2.58, LO = 1.34;
  const yi = Math.sqrt(R * R - LI * LI);
  const ao = Math.asin(1.45 / R);          /* onde o lado de fora do chifre nasce */
  const ai = Math.atan2(yi, LI);
  const s = new THREE.Shape();
  s.moveTo(R * Math.cos(-ao), R * Math.sin(-ao));
  s.absarc(0, 0, R, -ao, ao, false);                                   /* flanco da coroa */
  s.bezierCurveTo(1.5, 1.75, 1.38, 2.15, LO, PONTA - 0.06);            /* chifre sup. dir. */
  s.quadraticCurveTo(LO - 0.02, PONTA, LO - 0.14, PONTA);
  s.lineTo(LI, PONTA);
  s.lineTo(LI, yi);
  s.absarc(0, 0, R, ai, Math.PI - ai, false);                          /* topo, entre chifres */
  s.lineTo(-LI, PONTA);
  s.lineTo(-LO + 0.14, PONTA);
  s.quadraticCurveTo(-LO + 0.02, PONTA, -LO, PONTA - 0.06);
  s.bezierCurveTo(-1.38, 2.15, -1.5, 1.75, R * Math.cos(Math.PI - ao), R * Math.sin(Math.PI - ao));
  s.absarc(0, 0, R, Math.PI - ao, Math.PI + ao, false);                /* flanco esquerdo */
  s.bezierCurveTo(-1.5, -1.75, -1.38, -2.15, -LO, -PONTA + 0.06);
  s.quadraticCurveTo(-LO + 0.02, -PONTA, -LO + 0.14, -PONTA);
  s.lineTo(-LI, -PONTA);
  s.lineTo(-LI, -yi);
  s.absarc(0, 0, R, Math.PI + ai, TAU - ai, false);                    /* baixo, entre chifres */
  s.lineTo(LI, -PONTA);
  s.lineTo(LO - 0.14, -PONTA);
  s.quadraticCurveTo(LO - 0.02, -PONTA, LO, -PONTA + 0.06);
  s.bezierCurveTo(1.38, -2.15, 1.5, -1.75, R * Math.cos(-ao), R * Math.sin(-ao));
  const furo = new THREE.Path(); furo.absarc(0, 0, 1.7, 0, TAU, true); s.holes.push(furo);

  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.36, curveSegments: lite ? 24 : 48,
    bevelEnabled: true, bevelThickness: 0.09, bevelSize: 0.07, bevelSegments: lite ? 3 : 5
  });
  g.translate(0, 0, -0.25);   /* corpo de −0,34 a +0,2 com o chanfro: encosta na luneta */
  /* os chifres descem para o pulso: só a face de cima, a partir do fim da caixa */
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = Math.abs(p.getY(i)), z = p.getZ(i);
    if (y < 1.75) continue;
    const k = (y - 1.75) / (PONTA - 1.75);
    const peso = THREE.MathUtils.smoothstep(z, -0.2, 0.2);
    p.setZ(i, z - k * k * 0.32 * peso);
  }
  /* as normais da extrusão continuam (recalcular deixaria o flanco facetado) */
  return g;
}

/* luneta canelada: anel com caneluras radiais (faces planas, aresta viva) */
function geomCanelada(lite) {
  const N = lite ? 40 : 60, sub = 8, nr = 14;
  const r0 = 1.7, r1 = 2.07;
  const pts = [], idx = [];
  const cols = N * sub;
  for (let j = 0; j <= nr; j++) {
    const f = j / nr, r = r0 + (r1 - r0) * f;
    const dom = 0.18 + 0.15 * Math.sin(Math.PI * Math.min(1, f * 1.05)) + 0.03;
    for (let i = 0; i < cols; i++) {
      const a = i / cols * TAU;
      const fase = (i % sub) / sub;
      const crista = 1 - Math.abs(fase * 2 - 1);
      const z = dom + crista * 0.1 * Math.sin(Math.PI * f);
      pts.push(Math.cos(a) * r, Math.sin(a) * r, j === 0 || j === nr ? 0.18 : z);
    }
  }
  for (let j = 0; j < nr; j++) for (let i = 0; i < cols; i++) {
    const a = j * cols + i, b = j * cols + (i + 1) % cols, c = (j + 1) * cols + i, d = (j + 1) * cols + (i + 1) % cols;
    idx.push(a, d, b, a, c, d);   /* sentido anti-horário visto de cima, senão a face some */
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setIndex(idx);
  /* normais suaves: as caneluras viram cristas contínuas, sem xadrez */
  g.computeVertexNormals();
  return g;
}

function engrenagem(r, dentes) {
  const s = new THREE.Shape();
  const passo = TAU / dentes;
  for (let i = 0; i < dentes; i++) {
    const a = i * passo;
    const p = [[a, r * 0.88], [a + passo * 0.2, r], [a + passo * 0.5, r], [a + passo * 0.7, r * 0.88]];
    p.forEach(([aa, rr], k) => (i === 0 && k === 0 ? s.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr) : s.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr)));
  }
  s.closePath();
  const furo = new THREE.Path(); furo.absarc(0, 0, r * 0.12, 0, TAU, true); s.holes.push(furo);
  const nj = r > 0.4 ? 5 : 4;
  for (let i = 0; i < nj; i++) {
    const a0 = i / nj * TAU + 0.15, a1 = (i + 1) / nj * TAU - 0.15;
    const j = new THREE.Path();
    j.absarc(0, 0, r * 0.7, a0, a1, false);
    j.absarc(0, 0, r * 0.28, a1, a0, true);
    j.closePath();
    s.holes.push(j);
  }
  return s;
}
