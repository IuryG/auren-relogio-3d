// Captura telas com o Chrome headless e GPU de verdade (ANGLE/D3D11).
// O painel do Claude, escondido, mede a janela como 0×0; este script é o
// jeito confiável de ver a cena renderizada em qualquer tamanho.
//
// uso: node ferramentas/foto.mjs lista.json
// lista.json: [{ "url": "http://localhost:4441/?shot=2", "arquivo": "fotos/x.png",
//                "w": 1440, "h": 900, "mobile": false, "dpr": 1, "espera": 4000,
//                "movimento": "reduce", "js": "expressão avaliada na página",
//                "mostrarJs": true, "depoisJs": 1500 }]
// Imprime erros e avisos do console de cada página.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORTA = 9333;
const lista = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const perfil = join(tmpdir(), 'kit-camera-chrome');
// perfil novo a cada rodada: o cache servia CSS velho, e o localStorage
// guardava tomadas de testes anteriores (o kill do Chrome perde as remoções)
rmSync(perfil, { recursive: true, force: true });

const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${PORTA}`, `--user-data-dir=${perfil}`,
  '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars',
  '--window-size=1440,900', '--no-first-run', '--no-default-browser-check', 'about:blank'
], { stdio: 'ignore' });

const dormir = ms => new Promise(r => setTimeout(r, ms));
let alvo;
for (let i = 0; i < 50; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORTA}/json/list`);
    alvo = (await r.json()).find(t => t.type === 'page');
    if (alvo) break;
  } catch { /* ainda subindo */ }
  await dormir(200);
}
if (!alvo) { console.error('Chrome não respondeu'); chrome.kill(); process.exit(1); }

const ws = new WebSocket(alvo.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pend = new Map();
const logs = [];
ws.addEventListener('message', ev => {
  const m = JSON.parse(ev.data);
  if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type))
    logs.push(`[${m.params.type}] ` + m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  if (m.method === 'Runtime.exceptionThrown') logs.push('[exceção] ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 400));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') logs.push('[log] ' + m.params.entry.text.slice(0, 300));
});
const cmd = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

await cmd('Page.enable'); await cmd('Runtime.enable'); await cmd('Log.enable'); await cmd('Network.enable'); await cmd('Network.setCacheDisabled', { cacheDisabled: true });
for (const f of lista) {
  const w = f.w || 1440, h = f.h || 900, mob = !!f.mobile;
  await cmd('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: f.dpr || 1, mobile: mob });
  await cmd('Emulation.setTouchEmulationEnabled', { enabled: mob, maxTouchPoints: mob ? 5 : 0 });
  if (f.movimento) await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: f.movimento }] });
  logs.length = 0;
  await cmd('Page.navigate', { url: f.url });
  await dormir(f.espera || 4000);
  if (f.js) {
    const r = await cmd('Runtime.evaluate', { expression: f.js, awaitPromise: true, returnByValue: true });
    if (f.mostrarJs) console.log('js →', JSON.stringify(r.result?.result?.value));
    await dormir(f.depoisJs || 1500);
  }
  const shot = await cmd('Page.captureScreenshot', { format: 'png' });
  mkdirSync(dirname(f.arquivo), { recursive: true });
  writeFileSync(f.arquivo, Buffer.from(shot.result.data, 'base64'));
  console.log('ok', f.arquivo, logs.length ? '\n  ' + logs.join('\n  ') : '');
}
ws.close();
chrome.kill();
