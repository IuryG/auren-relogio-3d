# Auren — o relógio desmontado pela rolagem

Site de uma relojoaria fictícia. Um relógio gerado inteiramente em código desce a página numa linha em S, se desmonta em seis camadas, monta de novo e termina num configurador que troca modelo, metal, luneta, mostrador, pulseira e gravação.

**No ar:** https://auren-iota-swart.vercel.app

![Auren — primeira tela](docs/captura.jpg)
![Auren — vista explodida](docs/captura-2.jpg)

## Destaques

- **Nenhum arquivo 3D:** cada peça do relógio é geometria gerada em Three.js (torno, extrusão, instâncias). Por isso a troca de metal, luneta e pulseira no configurador é material de verdade, não imagem.
- **A linha dourada em S é o rastro real do relógio**, calculado das mesmas poses que o movem pela página, então ela sempre chega nele.
- **Animação que responde à escolha:** trocar a luneta faz a luneta levantar e assentar; trocar a pulseira afasta os elos; ao focar a gravação, o relógio vira de costas.
- **O relógio marca a hora certa** (horário local), com o ponteiro de segundos em 8 passos por segundo.
- **Abre direto do arquivo:** um script empacota os módulos com esbuild e embute as fontes em base64, então dá para abrir o `index.html` com dois cliques.
- **Responsivo:** tablet em pé e celular usam outro layout (relógio em cima, texto embaixo); sem WebGL, a página continua legível e o configurador ainda calcula o preço.

## Stack

HTML, CSS e JavaScript (módulos ES), Three.js, esbuild para empacotar.

## Rodar

```bash
python -m http.server 4521 --directory site
```

Ou abra `site/index.html` direto. Depois de mexer em `site/js/` ou `site/kit/`, regenere o pacote:

```bash
npm i -D esbuild
node ferramentas/empacotar.mjs <pasta que tem node_modules/esbuild>
```

Parâmetros na URL: `?lite=1`, `?nogl=1`, `?k=N` (abre parado no capítulo N).

## Plano de design

| cor | hex | uso |
|---|---|---|
| verde-noite | `#05120d` | fundo da página e da cena |
| verde-caixa | `#0c3326` | superfícies, painel do configurador |
| ouro | `#c9a65b` | a linha em S, foco, botão principal |
| aço | `#e4e7e3` | texto |

Tipografia: Marcellus nos títulos (capitulares romanas gravadas) e Jost no texto, em escala 1.25.

```
 ┌───────────────────────────┐
 │ texto           ◯ relógio │  00 entrada
 │                ╱          │
 │ ◯ caixa      texto        │  01 a caixa (cristal e luneta soltam)
 │   ╲                       │
 │ texto       ⊙⊙⊙ explodido │  02 seis camadas
 │            ╱              │
 │ ◯ montado     texto       │  03 montado de novo, pulseira
 │   ╲                       │
 │ [painel]        ◯ girável │  04 configurador
 │        ╲                  │
 │           ◯               │  05 boutique
 └───────────────────────────┘
```

> Projeto de portfólio: Auren é uma marca fictícia; modelos e preços são de demonstração.
