/* Modo diretor — abra a página com `?diretor=1`.

   Serve para compor as tomadas com o olho, sem editar número às cegas:

     Livre     solta a câmera. Arraste para girar, botão direito (ou Shift)
               para deslocar, roda para aproximar.
     Gravar N  substitui a tomada N pelo enquadramento atual. Com a janela
               em pé (mais alta que larga), grava a versão vertical (`cel`).
     Ver N     leva a câmera até a tomada N.
     Trajeto   desenha a curva que a câmera percorre e cada tomada numerada.
     Checar    procura trechos em que a câmera atravessa (ou raspa) alguma
               malha opaca da cena, nos trajetos largo e vertical, e marca
               cada um de vermelho. Dê nome às malhas (`mesh.name`) para o
               relatório dizer o que foi atingido.
     Imagem    bloom, exposição, vinheta, grão… ao vivo.

   As edições ficam salvas neste navegador (localStorage) até você restaurar.
   "Copiar todas" põe no clipboard o array pronto para colar no código do site.
   H esconde e mostra o painel. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const n2 = v => Math.round(v * 100) / 100;
const fmtV = v => `[${n2(v.x)}, ${n2(v.y)}, ${n2(v.z)}]`;
const fmtPose = c => `p: [${c.p.map(n2).join(', ')}], t: [${c.t.map(n2).join(', ')}], fov: ${n2(c.fov)}`;
const fmtTomada = c =>
  `{ ${fmtPose(c)}${c.r ? `, r: ${n2(c.r)}` : ''}${c.nome ? `, nome: '${c.nome}'` : ''}` +
  `${c.cel ? `,
    cel: { ${fmtPose({ p: c.cel.p || c.p, t: c.cel.t || c.t, fov: c.cel.fov ?? c.fov })} }` : ''} }`;

function ler(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function gravar(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem storage: só não persiste */ } }

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch {
    const ta = document.createElement('textarea');
    ta.value = texto; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* nada */ }
    ta.remove();
    console.log('[diretor]\n' + texto);
    return ok;
  }
}

const IMAGEM = [
  ['Bloom', 'bloom.forca', 0, 3, 0.01],
  ['Limiar do bloom', 'bloom.limiar', 0, 2, 0.01],
  ['Raio do bloom', 'bloom.raio', 0, 1, 0.01],
  ['Exposição', 'exposicao', 0.2, 3, 0.01],
  ['Saturação', 'saturacao', 0, 2, 0.01],
  ['Sombras frias', 'sombras.quanto', 0, 1.5, 0.01],
  ['Realces quentes', 'realces.quanto', 0, 1.5, 0.01],
  ['Vinheta', 'vinheta', 0, 1.5, 0.01],
  ['Grão', 'grao', 0, 0.15, 0.001],
  ['Aberração', 'aberracao', 0, 4, 0.01],
  ['Contraste', 'contraste', 0.7, 1.5, 0.01]
];
const pegar = (o, c) => c.split('.').reduce((a, k) => a[k], o);
const por = (o, c, v) => { const k = c.split('.'); const u = k.pop(); k.reduce((a, x) => a[x], o)[u] = v; };

export function ligarDiretor({ palco, rig, rolagem, pos, chave = 'kit-camera' }) {
  const { camera, renderer, scene } = palco;
  const KT = chave + ':tomadas', KI = chave + ':imagem';
  const originais = rig.tomadas.map(c => structuredClone(c));
  const imagemOriginal = pos ? structuredClone(pos.cfg) : null;

  const salvas = ler(KT);
  if (Array.isArray(salvas) && salvas.length === originais.length) rig.definir(salvas);
  const imgSalva = ler(KI);
  if (pos && imgSalva) Object.assign(pos.cfg, imgSalva);

  const controles = new OrbitControls(camera, renderer.domElement);
  controles.enabled = false;
  controles.enableDamping = true;
  controles.dampingFactor = 0.08;
  controles.screenSpacePanning = true;
  controles.keys = {};

  /* ------------------------------------------------------------ o painel */
  const hud = document.createElement('aside');
  hud.className = 'kd';
  hud.setAttribute('aria-label', 'Modo diretor');
  hud.innerHTML = `
    <header class="kd-topo"><b>Modo diretor</b><span class="kd-leitura" data-l="prog">—</span></header>
    <div class="kd-modos" role="group">
      <button data-modo="rolagem" class="on">Rolagem</button>
      <button data-modo="livre">Livre</button>
    </div>
    <div class="kd-leitura kd-pose" data-l="pose"></div>
    <label class="kd-faixa"><span>Lente <i data-l="fov"></i></span><input type="range" min="12" max="90" step=".5" data-fov></label>
    <ol class="kd-lista"></ol>
    <div class="kd-acoes">
      <button data-a="copiar-atual">Copiar atual</button>
      <button data-a="copiar-todas">Copiar todas</button>
      <button data-a="trajeto">Trajeto</button>
      <button data-a="checar">Checar trajeto</button>
      <button data-a="pagina">Esconder página</button>
      <button data-a="restaurar" class="kd-perigo">Restaurar originais</button>
    </div>
    <details class="kd-imagem"><summary>Imagem</summary><div class="kd-sliders"></div>
      <div class="kd-acoes"><button data-a="copiar-imagem">Copiar imagem</button></div></details>
    <p class="kd-aviso" data-l="aviso">H esconde o painel.</p>`;
  document.body.appendChild(hud);
  const $ = s => hud.querySelector(s);
  const L = k => hud.querySelector(`[data-l="${k}"]`);
  const fovIn = $('[data-fov]');

  function avisar(msg, ms = 2200) {
    const el = L('aviso'); el.textContent = msg; el.classList.add('kd-flash');
    clearTimeout(avisar.t); avisar.t = setTimeout(() => { el.classList.remove('kd-flash'); el.textContent = 'H esconde o painel.'; }, ms);
  }

  function listar() {
    const ol = $('.kd-lista');
    ol.innerHTML = '';
    rig.tomadas.forEach((c, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="kd-n">${i}</span><span class="kd-nome">${c.nome || 'tomada ' + i}</span>
        <button data-ver="${i}">Ver</button><button data-gravar="${i}" ${modo === 'livre' ? '' : 'disabled'}>Gravar</button>`;
      ol.appendChild(li);
    });
  }

  /* -------------------------------------------------------------- modos */
  let modo = 'rolagem';
  function definirModo(m) {
    modo = m;
    hud.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === m));
    const livre = m === 'livre';
    rig.livre = livre;
    controles.enabled = livre;
    document.documentElement.classList.toggle('kd-livre', livre);
    if (livre) { controles.target.copy(rig.olhar); controles.update(); }
    listar();
  }
  hud.querySelectorAll('[data-modo]').forEach(b => b.addEventListener('click', () => definirModo(b.dataset.modo)));

  const emPe = () => rig.vertical >= 0.5;

  function irTomada(i) {
    if (modo !== 'livre') { rolagem.irPara(i); return; }
    const c = emPe() ? rig.variante(rig.tomadas[i]) : rig.tomadas[i];
    camera.position.fromArray(c.p);
    controles.target.fromArray(c.t);
    camera.fov = c.fov; camera.updateProjectionMatrix();
    controles.update();
  }

  function gravarTomada(i) {
    const nova = rig.tomadas.map(c => structuredClone(c));
    const pose = { p: camera.position.toArray().map(n2), t: controles.target.toArray().map(n2), fov: n2(camera.fov) };
    const vert = emPe();
    nova[i] = vert ? { ...nova[i], cel: pose } : { ...nova[i], ...pose };
    rig.definir(nova);
    gravar(KT, rig.tomadas);
    if (trajeto.visible) desenharTrajeto();
    avisar(`Tomada ${i} gravada${vert ? ' (versão vertical)' : ''}.`);
  }

  hud.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.ver) irTomada(+b.dataset.ver);
    else if (b.dataset.gravar) gravarTomada(+b.dataset.gravar);
    else if (b.dataset.a === 'copiar-atual') {
      const c = { p: camera.position.toArray(), t: (modo === 'livre' ? controles.target : rig.olhar).toArray(), fov: camera.fov };
      avisar(await copiar(fmtTomada(c) + ',') ? 'Enquadramento copiado.' : 'Veja o console (F12).');
    } else if (b.dataset.a === 'copiar-todas') {
      const txt = 'const TOMADAS = [\n' + rig.tomadas.map(c => '  ' + fmtTomada(c)).join(',\n') + '\n];';
      avisar(await copiar(txt) ? 'Tomadas copiadas.' : 'Veja o console (F12).');
    } else if (b.dataset.a === 'copiar-imagem') {
      const { fade, ...resto } = pos.cfg;
      avisar(await copiar(JSON.stringify(resto, null, 2)) ? 'Imagem copiada.' : 'Veja o console (F12).');
    } else if (b.dataset.a === 'trajeto') {
      trajeto.visible = !trajeto.visible;
      b.classList.toggle('on', trajeto.visible);
      if (trajeto.visible) desenharTrajeto();
    } else if (b.dataset.a === 'checar') {
      b.disabled = true; avisar('Checando…', 60000);
      setTimeout(() => { const r = checarTrajeto(); b.disabled = false; avisar(r, 12000); }, 30);
    } else if (b.dataset.a === 'pagina') {
      const sem = document.documentElement.classList.toggle('kd-sem-pagina');
      b.classList.toggle('on', sem);
    } else if (b.dataset.a === 'restaurar') {
      rig.definir(originais); gravar(KT, null);
      if (pos) { Object.assign(pos.cfg, structuredClone(imagemOriginal)); gravar(KI, null); montarSliders(); }
      if (trajeto.visible) desenharTrajeto();
      listar(); avisar('Tomadas e imagem originais de volta.');
    }
  });

  fovIn.addEventListener('input', () => {
    if (modo !== 'livre') return;
    camera.fov = +fovIn.value; camera.updateProjectionMatrix();
  });

  /* ------------------------------------------------------------ imagem */
  function montarSliders() {
    const box = $('.kd-sliders');
    if (!pos) { box.textContent = 'Pós-produção desligada.'; return; }
    box.innerHTML = '';
    IMAGEM.forEach(([rot, cam, min, max, passo]) => {
      const lab = document.createElement('label');
      lab.className = 'kd-faixa';
      const v = pegar(pos.cfg, cam);
      lab.innerHTML = `<span>${rot} <i>${v}</i></span><input type="range" min="${min}" max="${max}" step="${passo}" value="${v}">`;
      const inp = lab.querySelector('input'), val = lab.querySelector('i');
      inp.addEventListener('input', () => {
        por(pos.cfg, cam, +inp.value); val.textContent = inp.value;
        const { fade, ...resto } = pos.cfg;
        gravar(KI, resto);
      });
      box.appendChild(lab);
    });
  }
  montarSliders();

  /* ----------------------------------------------------------- trajeto */
  const trajeto = new THREE.Group();
  trajeto.visible = false;
  scene.add(trajeto);
  function rotulo(txt, cor) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = cor; x.beginPath(); x.arc(32, 32, 26, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#05070a'; x.font = '600 34px ui-monospace, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(txt, 32, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    s.scale.setScalar(0.7); s.renderOrder = 999;
    return s;
  }
  function desenharTrajeto() {
    trajeto.children.slice().forEach(o => { trajeto.remove(o); o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
    const P = new THREE.Vector3(), T = new THREE.Vector3(), pts = [];
    const n = Math.max(1, rig.total) * 80;
    const nf = rig.vertical;
    for (let i = 0; i <= n; i++) { rig.pose(i / n * rig.total, P, T, nf); pts.push(P.clone()); }
    const linha = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x8fe6ff, depthTest: false, transparent: true, opacity: 0.95 }));
    linha.renderOrder = 998;
    trajeto.add(linha);
    rig.tomadas.forEach((c0, i) => {
      const c = nf >= 0.5 ? rig.variante(c0) : c0;
      const a = new THREE.Vector3().fromArray(c.p), b = new THREE.Vector3().fromArray(c.t);
      const s = rotulo(String(i), '#ffd166'); s.position.copy(a); trajeto.add(s);
      const mira = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]),
        new THREE.LineDashedMaterial({ color: 0xffd166, dashSize: 0.4, gapSize: 0.25, depthTest: false, transparent: true, opacity: 0.6 }));
      mira.computeLineDistances(); mira.renderOrder = 997;
      trajeto.add(mira);
    });
  }

  /* ------------------------------------------------------- colisões */
  const batidas = new THREE.Group();
  scene.add(batidas);
  function checarTrajeto({ amostras = 480, margem = 0.25 } = {}) {
    batidas.children.slice().forEach(o => { batidas.remove(o); o.geometry.dispose(); });
    const alvos = [];
    scene.traverse(o => {
      if (!o.isMesh || !o.visible || o.parent === trajeto || o.parent === batidas) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (m && !m.transparent) alvos.push(o);
    });
    const ray = new THREE.Raycaster();
    const P = new THREE.Vector3(), T = new THREE.Vector3(), Q = new THREE.Vector3(), d = new THREE.Vector3();
    const eixos = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(a => new THREE.Vector3(...a));
    const bola = new THREE.SphereGeometry(0.12, 12, 8), verm = new THREE.MeshBasicMaterial({ color: 0xff2a2a, depthTest: false });
    const trechos = [];
    for (const nf of [0, 1]) {
      let aberto = null;
      for (let i = 0; i <= amostras; i++) {
        const x = i / amostras * rig.total;
        rig.pose(x, P, T, nf);
        let hit = null;
        /* raspando: alguma malha a menos de `margem` em qualquer eixo */
        for (const e of eixos) {
          ray.set(P, e); ray.far = margem;
          const h = ray.intersectObjects(alvos, false)[0];
          if (h) { hit = h; break; }
        }
        /* atravessando: o segmento até a próxima amostra corta alguma malha */
        if (!hit && i < amostras) {
          rig.pose((i + 1) / amostras * rig.total, Q, T, nf);
          const len = d.subVectors(Q, P).length();
          if (len > 1e-5) { ray.set(P, d.normalize()); ray.far = len; hit = ray.intersectObjects(alvos, false)[0] || null; }
        }
        if (hit) {
          const nome = hit.object.name || hit.object.type;
          if (!aberto) { aberto = { nf, de: x, ate: x, nome }; trechos.push(aberto); }
          aberto.ate = x;
          const m = new THREE.Mesh(bola, verm); m.position.copy(hit.point); m.renderOrder = 999; batidas.add(m);
        } else aberto = null;
      }
    }
    if (!trechos.length) return 'Trajeto livre nas telas larga e vertical.';
    const txt = trechos.slice(0, 4).map(t => `${t.nf ? 'vertical' : 'larga'} ${t.de.toFixed(2)}–${t.ate.toFixed(2)} (${t.nome})`).join('; ');
    console.table(trechos);
    return `${trechos.length} trecho(s) batendo: ${txt}${trechos.length > 4 ? '…' : ''}`;
  }

  /* ------------------------------------------------------------ quadro */
  let acc = 0;
  palco.aCadaQuadro(dt => {
    if (modo === 'livre') controles.update();
    acc += dt; if (acc < 0.1) return; acc = 0;
    const tela = emPe() ? 'vertical' : 'larga';
    L('prog').textContent = (modo === 'livre' ? 'câmera livre' : `progresso ${rig.atual.toFixed(2)} / ${rig.total}`) + ` · tela ${tela}`;
    const alvo = modo === 'livre' ? controles.target : rig.olhar;
    L('pose').innerHTML = `p ${fmtV(camera.position)}<br>t ${fmtV(alvo)}`;
    L('fov').textContent = n2(camera.fov);
    if (document.activeElement !== fovIn) fovIn.value = camera.fov;
  });

  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (e.key === 'h' || e.key === 'H') hud.classList.toggle('kd-oculto');
  });

  listar();
  if (Array.isArray(salvas) && salvas.length === originais.length) avisar('Tomadas editadas carregadas deste navegador.');
  return { controles, definirModo, desenharTrajeto, checarTrajeto };
}
