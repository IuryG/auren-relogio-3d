/* Camadas 2.5D: imagens com transparência presas em planos dentro da cena.

   É o atalho de maior efeito por menor esforço: um PNG de capim, cabos ou
   um painel holográfico, posto a uma profundidade, ganha paralaxe de verdade
   quando a câmera se move.

   Cada camada:
     - aceita uma URL de imagem, um <canvas> ou uma THREE.Texture;
     - apaga as bordas (para o recorte não terminar numa linha reta);
     - pode balançar com o vento (mais no topo, nada na base);
     - some sozinha quando a câmera chega perto, para a câmera atravessar;
     - pode ser aditiva (luz: hologramas, feixes) ou normal (silhuetas). */
import * as THREE from 'three';
import { smooth } from './util.js';

const uT = { value: 0 };
const carregador = new THREE.TextureLoader();

function textura(mapa, aniso) {
  let t;
  if (mapa && mapa.isTexture) t = mapa;
  else if (typeof mapa === 'string') t = carregador.load(mapa);
  else t = new THREE.CanvasTexture(mapa);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  return t;
}

/**
 * Largura e altura visíveis do quadro a uma distância da câmera. Serve para
 * dimensionar um plano que precisa cobrir a tela inteira naquela profundidade.
 */
export function quadroNaDistancia(camera, distancia) {
  const h = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * distancia;
  return { largura: h * camera.aspect, altura: h };
}

/**
 * @param {object} o
 * @param {string|HTMLCanvasElement|THREE.Texture} o.mapa
 * @param {number} o.largura  em metros
 * @param {number} o.altura   em metros
 * @param {number[]} o.posicao [x, y, z]
 * @param {number} [o.giro]    rotação em torno de y, em graus
 * @param {number} [o.balanco] amplitude do vento (0 = parado; 0,05 = capim)
 * @param {number[]} [o.bordas] [lados, base, topo] — fração apagada em cada borda
 * @param {boolean} [o.aditiva] soma luz em vez de cobrir (hologramas)
 * @param {number} [o.opacidade]
 * @param {number[]} [o.dissolver] [some, aparece] — distância em metros à frente da câmera
 * @param {number} [o.cintilar] 0–1: tremulação de tela (hologramas)
 * @param {THREE.WebGLRenderer} [o.renderer] para ligar o filtro anisotrópico máximo
 */
export function criarCamada(o) {
  const aniso = o.renderer ? o.renderer.capabilities.getMaxAnisotropy() : 4;
  const [bl, bb, bt] = o.bordas || [0.1, 0.06, 0];
  const mat = new THREE.MeshBasicMaterial({
    map: textura(o.mapa, aniso),
    transparent: true,
    depthWrite: !o.aditiva,
    alphaTest: o.aditiva ? 0 : 0.01,
    side: THREE.DoubleSide,
    blending: o.aditiva ? THREE.AdditiveBlending : THREE.NormalBlending,
    opacity: o.opacidade ?? 1,
    fog: true,
    toneMapped: true
  });
  if (o.cor) mat.color.set(o.cor);
  const U = {
    uT, uBalanco: { value: o.balanco || 0 }, uFase: { value: Math.random() * 6.28 },
    uBordas: { value: new THREE.Vector3(bl, bb, bt) }, uCintilar: { value: o.cintilar || 0 }
  };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'uniform float uT, uBalanco, uFase;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float h = uv.y;
       float ph = position.x * 0.3 + uFase;
       transformed.x += sin(uT * 0.85 + ph) * uBalanco * h * h;
       transformed.y += cos(uT * 0.62 + ph * 1.7) * uBalanco * 0.35 * h * h;`);
    sh.fragmentShader = 'uniform vec3 uBordas;\nuniform float uT, uCintilar, uFase;\n' + sh.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `float feX = smoothstep(0.0, max(uBordas.x, 1e-4), vMapUv.x) * (1.0 - smoothstep(1.0 - max(uBordas.x, 1e-4), 1.0, vMapUv.x));
       float feY = smoothstep(0.0, max(uBordas.y, 1e-4), vMapUv.y) * (1.0 - smoothstep(1.0 - max(uBordas.z, 1e-4), 1.0, vMapUv.y));
       diffuseColor.a *= feX * feY;
       if (uCintilar > 0.0) {
         float scan = 0.82 + 0.18 * sin(vMapUv.y * 420.0 - uT * 6.0);
         float pisca = 0.9 + 0.1 * sin(uT * 23.0 + uFase) * sin(uT * 3.7);
         diffuseColor.rgb *= mix(1.0, scan * pisca, uCintilar);
       }
       #include <alphatest_fragment>`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.largura, o.altura), mat);
  mesh.position.fromArray(o.posicao);
  if (o.giro) mesh.rotation.y = THREE.MathUtils.degToRad(o.giro);
  mesh.renderOrder = o.aditiva ? 2 : 1;
  mesh.userData.camada = { dissolver: o.dissolver || [0.6, 3.5], opacidade: o.opacidade ?? 1 };
  return mesh;
}

const _f = new THREE.Vector3(), _d = new THREE.Vector3();

/** Chame a cada quadro: anima o vento e dissolve o que a câmera alcançou. */
export function atualizarCamadas(lista, camera, t) {
  uT.value = t;
  camera.getWorldDirection(_f);
  for (let i = 0; i < lista.length; i++) {
    const m = lista[i], c = m.userData.camada;
    /* distância à frente da câmera, no eixo em que ela olha */
    const d = _d.subVectors(m.position, camera.position).dot(_f);
    const a = smooth(c.dissolver[0], c.dissolver[1], d) * c.opacidade;
    m.material.opacity = a;
    m.visible = a > 0.004;
  }
}
