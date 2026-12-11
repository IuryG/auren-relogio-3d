/* O rig de câmera: tomadas ligadas por uma curva, dirigidas pela rolagem.

   Uma tomada é { p: [x,y,z], t: [x,y,z], fov, r?, cel? }:
     p   onde a câmera está
     t   para onde ela olha
     fov a lente, em graus (menor = teleobjetiva, maior = grande-angular)
     r   rolo, em graus (inclina o horizonte; opcional)
     cel a mesma tomada para tela vertical: { p?, t?, fov? } (opcional)

   Três curvas Catmull-Rom passam exatamente por cada tomada: uma para a
   posição, uma para o alvo e uma para lente+rolo. O progresso 0…n−1 anda por
   elas; o valor inteiro cai em cima da tomada.

   Tela vertical: um quadro composto para 16:9 corta metade da cena num
   celular. Cada tomada tem uma variante vertical — a `cel` dela, se houver,
   ou uma automática que recua ao longo do eixo de visão e abre a lente — e
   um segundo trio de curvas passa por essas variantes. Conforme a tela
   estreita, a câmera desliza de um trajeto para o outro. Em cena fechada o
   recuo automático pode enfiar a câmera numa parede: é para isso que
   existe o `cel`.

   Por cima da curva entram três camadas, nesta ordem:
     pausa     cada tomada segura a câmera um trecho antes de ela seguir
     intro     um recuo que se fecha devagar na abertura da página
     mouse     uma deriva de câmera na mão, pequena demais para quebrar o quadro */
import * as THREE from 'three';
import { clamp, sat, damp, easeOut, mesclar, vpW, vpH, REDUCE } from './util.js';

const GRAU = Math.PI / 180;

export const RIG_PADRAO = {
  /* 0 = curva frouxa (passa longe das quinas), 1 = esticada */
  tensao: 0.42,
  /* velocidade com que a câmera alcança a rolagem: 5 = pesada, 12 = colada */
  suavidade: 5.2,
  /* fração de cada trecho em que a câmera fica parada na tomada (0 a 0,8) */
  pausa: 0.2,
  mouse: { x: 0.45, y: 0.26, alvoX: 0.14, alvoY: 0.09, suavidade: 2.6 },
  intro: { recuo: 5, sobe: 0.6, fov: 8, duracao: 2.6 },
  /* abaixo do aspecto `limite` a câmera começa a passar para o trajeto
     vertical, e chega nele inteiro `faixa` depois. `recuo`, `sobe` e `abre`
     montam a variante automática das tomadas que não têm `cel`. */
  vertical: { limite: 1.62, faixa: 1.05, recuo: 8, sobe: 1, abre: 0.4 }
};

const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);

export class CameraRig {
  constructor(camera, tomadas, opcoes = {}) {
    this.camera = camera;
    this.o = mesclar(RIG_PADRAO, opcoes);
    this.alvo = 0;
    this.atual = 0;
    this.mx = 0; this.my = 0; this.tmx = 0; this.tmy = 0;
    this.intro = 1;
    this.introLigada = false;
    /** Quando true, o rig não mexe na câmera (o modo diretor assume). */
    this.livre = false;
    this.posicao = new THREE.Vector3();
    this.olhar = new THREE.Vector3();
    this.fov = camera.fov;
    this._P = new THREE.Vector3(); this._T = new THREE.Vector3(); this._L = new THREE.Vector3();
    this._Pc = new THREE.Vector3(); this._Tc = new THREE.Vector3();
    this._f = new THREE.Vector3(); this._r = new THREE.Vector3(); this._u = new THREE.Vector3();
    this.definir(tomadas);
  }

  /** Troca as tomadas (o modo diretor usa isto para editar ao vivo). */
  definir(tomadas) {
    this.tomadas = tomadas.map(c => {
      const o = { p: c.p.slice(), t: c.t.slice(), fov: c.fov ?? 40, r: c.r ?? 0 };
      if (c.nome) o.nome = c.nome;
      if (c.cel) o.cel = structuredClone(c.cel);
      return o;
    });
    const lista = this.tomadas.length > 1 ? this.tomadas : [this.tomadas[0], this.tomadas[0]];
    const curva = pts => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', this.o.tensao);
    this.curvaP = curva(lista.map(c => v3(c.p)));
    this.curvaT = curva(lista.map(c => v3(c.t)));
    this.curvaL = curva(lista.map(c => new THREE.Vector3(c.fov, c.r, 0)));
    const cel = lista.map(c => this.variante(c));
    this.curvaPc = curva(cel.map(c => v3(c.p)));
    this.curvaTc = curva(cel.map(c => v3(c.t)));
    this.curvaLc = curva(cel.map(c => new THREE.Vector3(c.fov, c.r, 0)));
    this.alvo = clamp(this.alvo, 0, this.total);
    this.atual = clamp(this.atual, 0, this.total);
  }

  /** A variante vertical de uma tomada: a `cel` dela, ou a automática. */
  variante(c) {
    if (c.cel) return { p: c.cel.p || c.p, t: c.cel.t || c.t, fov: c.cel.fov ?? c.fov, r: c.cel.r ?? c.r };
    const V = this.o.vertical;
    const p = v3(c.p), t = v3(c.t);
    p.addScaledVector(this._f.subVectors(p, t).normalize(), V.recuo);
    p.y += V.sobe;
    return { p: p.toArray(), t: c.t, fov: c.fov * (1 + V.abre), r: c.r };
  }

  /** 0 = tela larga (trajeto normal), 1 = tela alta (trajeto vertical). */
  get vertical() {
    const V = this.o.vertical;
    return clamp((V.limite - vpW() / vpH()) / V.faixa, 0, 1);
  }

  get total() { return Math.max(0, this.tomadas.length - 1); }

  /** Progresso pedido (a câmera chega lá com amortecimento). */
  irPara(p) { this.alvo = clamp(p, 0, this.total); }
  /** Progresso imediato, sem amortecimento. */
  pular(p) { this.alvo = this.atual = clamp(p, 0, this.total); }

  /** Posição do ponteiro em −1…1 (x para a direita, y para cima). */
  ponteiro(nx, ny) { this.tmx = clamp(nx, -1, 1); this.tmy = clamp(ny, -1, 1); }

  /** Liga a deriva do mouse. Em tela de toque não faz nada. */
  ouvirPonteiro() {
    if (!matchMedia('(hover: hover)').matches) return this;
    addEventListener('pointermove', e => this.ponteiro(e.clientX / vpW() * 2 - 1, -(e.clientY / vpH() * 2 - 1)), { passive: true });
    document.documentElement.addEventListener('pointerleave', () => this.ponteiro(0, 0));
    return this;
  }

  comecarIntro() { if (!REDUCE) { this.intro = 0; this.introLigada = true; } }

  /* A pausa: o trecho entre duas tomadas é redistribuído para que a câmera
     fique parada perto de cada uma e faça o movimento no meio do caminho. */
  remapear(x) {
    const h = clamp(this.o.pausa, 0, 0.8);
    if (h <= 0) return x;
    const i = Math.floor(x), f = x - i;
    const g = sat((f - h / 2) / (1 - h));
    return i + g * g * (3 - 2 * g);
  }

  /**
   * Pose crua da curva num progresso (sem pausa, intro nem mouse), para uma
   * mistura `nf` entre o trajeto largo (0) e o vertical (1). Escreve em `pos`
   * e `alvo`; devolve { fov, rolo }.
   */
  pose(x, pos, alvo, nf = 0) {
    const n = Math.max(1, this.tomadas.length - 1);
    const u = this.tomadas.length > 1 ? clamp(x / n, 0, 1) : 0;
    this.curvaP.getPoint(u, pos);
    this.curvaT.getPoint(u, alvo);
    this.curvaL.getPoint(u, this._L);
    let fov = this._L.x, rolo = this._L.y;
    if (nf > 0) {
      this.curvaPc.getPoint(u, this._Pc);
      this.curvaTc.getPoint(u, this._Tc);
      this.curvaLc.getPoint(u, this._L);
      pos.lerp(this._Pc, nf); alvo.lerp(this._Tc, nf);
      fov += (this._L.x - fov) * nf; rolo += (this._L.y - rolo) * nf;
    }
    return { fov, rolo };
  }

  atualizar(dt) {
    if (this.livre) return;
    const o = this.o;
    /* movimento reduzido: corte seco entre tomadas, sem voo nem deriva */
    if (REDUCE) this.atual = Math.round(this.alvo);
    else this.atual = damp(this.atual, this.alvo, o.suavidade, dt);
    if (!REDUCE) {
      this.mx = damp(this.mx, this.tmx, o.mouse.suavidade, dt);
      this.my = damp(this.my, this.tmy, o.mouse.suavidade, dt);
    }
    if (this.introLigada) this.intro = Math.min(1, this.intro + dt / o.intro.duracao);

    const P = this._P, T = this._T;
    const L = this.pose(this.remapear(this.atual), P, T, this.vertical);
    let fov = L.fov;

    const io = 1 - easeOut(this.intro);
    if (io > 0) {
      this._f.subVectors(P, T).normalize();
      P.addScaledVector(this._f, io * o.intro.recuo);
      P.y += io * o.intro.sobe;
      fov += io * o.intro.fov;
    }

    /* a deriva acontece no espaço da câmera, então funciona olhando para
       qualquer lado, não só para −z */
    const f = this._f.subVectors(T, P).normalize();
    const r = this._r.crossVectors(f, THREE.Object3D.DEFAULT_UP).normalize();
    const u = this._u.crossVectors(r, f);
    const M = o.mouse;
    P.addScaledVector(r, this.mx * M.x).addScaledVector(u, this.my * M.y);
    T.addScaledVector(r, -this.mx * M.alvoX).addScaledVector(u, -this.my * M.alvoY);

    this.posicao.copy(P); this.olhar.copy(T); this.fov = fov;
    const cam = this.camera;
    cam.position.copy(P);
    cam.up.set(0, 1, 0);
    cam.lookAt(T);
    if (L.rolo) cam.rotateZ(L.rolo * GRAU);
    if (Math.abs(cam.fov - fov) > 1e-4) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
}
