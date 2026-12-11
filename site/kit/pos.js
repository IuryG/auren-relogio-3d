/* Pós-produção de cinema.

   A cena é desenhada em ponto flutuante (HDR, cor linear) com 4x de
   antisserrilhado, recebe o brilho em volta das luzes (bloom) e passa por um
   último passe que faz tudo o que dá cara de filme:

     aberração   as cores se separam de leve nas bordas, como numa lente real
     exposição   quanto de luz entra
     ACES        a curva de tom de cinema: realces rolam para o branco em vez de estourar
     saturação
     gradação    sombras puxadas para uma cor, realces para outra (teal & orange)
     vinheta     bordas mais escuras, olho no centro
     grão        ruído de película, que também esconde as faixas dos degradês
     fade        entrada do preto na abertura

   Tudo lê de `pos.cfg` a cada quadro, então dá para ajustar ao vivo (o modo
   diretor tem controles para isso). `?pos=0` desliga a pós inteira. */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { qs, mesclar } from './util.js';
import { LITE } from './desempenho.js';

export const POS_PADRAO = {
  bloom: { forca: 0.85, raio: 0.55, limiar: 0.82 },
  exposicao: 1.0,
  saturacao: 1.0,
  sombras: { cor: [0.74, 1.03, 1.11], quanto: 0.7 },
  realces: { cor: [1.04, 0.99, 0.95], quanto: 0.3 },
  vinheta: 0.9,
  grao: 0.035,
  aberracao: 1.0,
  contraste: 1.04,
  fade: 1
};

const GRADE = {
  name: 'KitGradacao',
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uT: { value: 0 },
    uExp: { value: 1 }, uSat: { value: 1 },
    uSombra: { value: new THREE.Vector3(1, 1, 1) }, uSombraQ: { value: 0 },
    uRealce: { value: new THREE.Vector3(1, 1, 1) }, uRealceQ: { value: 0 },
    uVin: { value: 1 }, uGrao: { value: 0.03 }, uCA: { value: 1 },
    uContraste: { value: 1 }, uFade: { value: 1 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uT, uExp, uSat, uSombraQ, uRealceQ, uVin, uGrao, uCA, uContraste, uFade;
    uniform vec3 uSombra, uRealce;
    varying vec2 vUv;

    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    vec3 srgb(vec3 c){
      c = max(c, 0.0);
      return mix(c * 12.92, 1.055 * pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c));
    }
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    void main(){
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      float ca = uCA * (0.25 + r2 * 2.6) * 0.0014;
      vec3 c;
      c.r = texture2D(tDiffuse, vUv + d * ca).r;
      c.g = texture2D(tDiffuse, vUv).g;
      c.b = texture2D(tDiffuse, vUv - d * ca).b;

      c *= uExp;
      c = aces(c);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);
      c = mix(c, c * uSombra, smoothstep(0.55, 0.0, l) * uSombraQ);
      c = mix(c, c * uRealce, smoothstep(0.45, 1.0, l) * uRealceQ);

      float v = smoothstep(1.22, 0.26, length(d * vec2(1.0, 0.94)) * 1.42);
      c *= mix(1.0, v, uVin);

      vec3 e = srgb(c);
      /* contraste depois da codificação: em linear a mesma curva esmaga as
         sombras, e um quadro noturno é quase todo sombra */
      e = clamp((e - 0.3) * uContraste + 0.3, 0.0, 1.0);
      float g = hash(vUv * uRes + fract(uT * 7.13) * 137.0);
      e += (g - 0.5) * uGrao;
      gl_FragColor = vec4(e * uFade, 1.0);
    }`
};

export function criarPos(palco, cfg = {}) {
  const { renderer, scene, camera } = palco;
  const C = mesclar(POS_PADRAO, cfg);
  const ligada = qs('pos', '1') !== '0';

  if (!ligada) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pos = {
      cfg: C, ligada: false,
      render() {
        renderer.toneMappingExposure = C.exposicao * C.fade;
        renderer.render(scene, camera);
      }
    };
    return pos;
  }

  const composer = new EffectComposer(renderer);
  /* antisserrilhado 4x no alvo HDR; no celular sai caro demais */
  const amostras = LITE ? 0 : 4;
  composer.renderTarget1.samples = amostras;
  composer.renderTarget2.samples = amostras;

  const render = new RenderPass(scene, camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(palco.largura(), palco.altura()), C.bloom.forca, C.bloom.raio, C.bloom.limiar);
  const grade = new ShaderPass(GRADE);
  composer.addPass(render);
  composer.addPass(bloom);
  composer.addPass(grade);

  const U = grade.uniforms;
  function redimensionar(w, h, dpr) {
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    U.uRes.value.set(w * dpr, h * dpr);
  }
  palco.aoRedimensionar(redimensionar);
  redimensionar(palco.largura(), palco.altura(), renderer.getPixelRatio());

  return {
    cfg: C, ligada: true, composer, bloom, grade,
    render(dt, t) {
      bloom.strength = C.bloom.forca; bloom.radius = C.bloom.raio; bloom.threshold = C.bloom.limiar;
      U.uT.value = t;
      U.uExp.value = C.exposicao; U.uSat.value = C.saturacao;
      U.uSombra.value.fromArray(C.sombras.cor); U.uSombraQ.value = C.sombras.quanto;
      U.uRealce.value.fromArray(C.realces.cor); U.uRealceQ.value = C.realces.quanto;
      U.uVin.value = C.vinheta; U.uGrao.value = C.grao; U.uCA.value = C.aberracao;
      U.uContraste.value = C.contraste; U.uFade.value = C.fade;
      composer.render(dt);
    }
  };
}
