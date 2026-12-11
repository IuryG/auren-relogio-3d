/* A cena: luz de estúdio para metal, um halo verde atrás do relógio e poeira
   dourada que nunca para. O relógio em si vem de relogio.js. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { tela, aleatorio } from '../kit/util.js';
import { criarRelogio } from './relogio.js';

export function montarCena({ palco, lite }) {
  const { scene, renderer } = palco;

  /* reflexos: o metal precisa de um ambiente para refletir */
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  /* a luz de teto do ambiente estourava nos elos de cima: o ambiente gira para trás */
  if (scene.environmentRotation) scene.environmentRotation.set(-0.7, 0.4, 0);

  scene.add(new THREE.HemisphereLight('#cfe6da', '#05120d', 0.18));
  const chave = new THREE.DirectionalLight('#fff3e2', 0.85); chave.position.set(-5, 7, 9); scene.add(chave);
  const recorte = new THREE.DirectionalLight('#e2bd73', 1.5); recorte.position.set(6, 3, -7); scene.add(recorte);
  const baixo = new THREE.DirectionalLight('#9fd6bb', 0.35); baixo.position.set(2, -6, 5); scene.add(baixo);

  /* halo atrás do relógio (segue com atraso, dá profundidade) */
  const c = tela(256, 256), x = c.getContext('2d');
  const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(36,110,78,0.55)'); g.addColorStop(0.45, 'rgba(18,64,45,0.22)'); g.addColorStop(1, 'rgba(5,18,13,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  halo.position.z = -10; halo.scale.setScalar(22); scene.add(halo);

  /* poeira dourada */
  const n = lite ? 160 : 420, rnd = aleatorio(11);
  const pos = new Float32Array(n * 3), fase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (rnd() - 0.5) * 26; pos[i * 3 + 1] = (rnd() - 0.5) * 16; pos[i * 3 + 2] = -8 + rnd() * 12;
    fase[i] = rnd() * 6.28;
  }
  const gp = new THREE.BufferGeometry();
  gp.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const poeira = new THREE.Points(gp, new THREE.PointsMaterial({ color: '#d9b56a', size: 0.035, transparent: true, opacity: 0.55, depthWrite: false }));
  scene.add(poeira);
  const base = pos.slice();

  const relogio = criarRelogio({ lite });
  scene.add(relogio.raiz);

  return {
    relogio, halo,
    atualizar(dt, t) {
      const a = gp.attributes.position.array;
      for (let i = 0; i < n; i++) {
        let y = base[i * 3 + 1] + (t * 0.12 + fase[i]) % 16;
        while (y > 8) y -= 16;
        a[i * 3 + 1] = y;
        a[i * 3] = base[i * 3] + Math.sin(t * 0.3 + fase[i]) * 0.3;
      }
      gp.attributes.position.needsUpdate = true;
      halo.position.x += (relogio.raiz.position.x * 0.8 - halo.position.x) * Math.min(1, dt * 2);
      halo.position.y += (relogio.raiz.position.y * 0.8 - halo.position.y) * Math.min(1, dt * 2);
    }
  };
}
