// Junta os módulos do site (js/*.js, kit/, three.js) num único script comum,
// site/js/auren.js, para a página funcionar também aberta direto do arquivo
// (file://), onde o navegador bloqueia <script type="module">.
//
// uso: node auren/ferramentas/empacotar.mjs [pasta com node_modules/esbuild]
// Rodar de novo sempre que mexer em site/js/*.js ou em site/kit/.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const aqui = dirname(fileURLToPath(import.meta.url));
const site = join(aqui, '..', 'site');
const base = process.argv[2] ? join(process.argv[2], 'x.js') : import.meta.url;
const esbuild = createRequire(base)('esbuild');

const vendor = join(site, 'vendor', 'three');
const three = {
  name: 'three-local',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: join(vendor, 'three.module.js') }));
    b.onResolve({ filter: /^three\/addons\// }, a => ({ path: join(vendor, 'addons', a.path.slice('three/addons/'.length)) }));
  }
};

/* fontes embutidas no CSS: em file:// o Chrome bloqueia woff2 vindo de arquivo */
import { readFileSync, writeFileSync } from 'node:fs';
const fonte = (familia, arq, peso) => `@font-face { font-family: ${familia}; font-weight: ${peso}; font-display: swap; src: url(data:font/woff2;base64,${readFileSync(join(site, 'fontes', arq)).toString('base64')}) format('woff2'); }`;
writeFileSync(join(site, 'css', 'fontes.css'),
  '/* gerado por ferramentas/empacotar.mjs a partir de fontes/*.woff2 */\n' +
  fonte('Marcellus', 'marcellus-latin.woff2', '400') + '\n' + fonte('Jost', 'jost-latin.woff2', '300 700') + '\n');

await esbuild.build({
  entryPoints: [join(site, 'js', 'site.js')],
  outfile: join(site, 'js', 'auren.js'),
  bundle: true, format: 'iife', minify: true, target: 'es2020',
  plugins: [three], logLevel: 'info', legalComments: 'none',
  banner: { js: '/* Auren — gerado por ferramentas/empacotar.mjs a partir de js/*.js; não editar à mão */' }
});
