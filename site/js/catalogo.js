/* O catálogo do configurador: o que pode ser escolhido e como cada escolha
   vira material. Preços são ilustrativos (a faixa do topo diz isso). */

export const METAIS = {
  aco:      { nome: 'Aço 904L',        cor: '#bcc1c4', rug: 0.22,  preco: 0 },
  amarelo:  { nome: 'Ouro amarelo 18 k',  cor: '#dcab5e', rug: 0.2, preco: 158000 },
  rose:     { nome: 'Ouro rosé 18 k',     cor: '#dc967b', rug: 0.2, preco: 172000 },
  branco:   { nome: 'Ouro branco 18 k',   cor: '#cbcac5', rug: 0.2, preco: 176000 }
};

/* Bicolor: caixa de aço com luneta e elos do meio em ouro. É uma escolha de
   metal da caixa. */
export const CAIXAS = {
  aco:       { nome: 'Aço 904L',             caixa: 'aco',     luneta: 'aco' },
  duo:       { nome: 'Bicolor amarelo',      caixa: 'aco',     luneta: 'amarelo' },
  amarelo:   { nome: 'Ouro amarelo 18 k',    caixa: 'amarelo', luneta: 'amarelo' },
  rose:      { nome: 'Ouro rosé 18 k',       caixa: 'rose',    luneta: 'rose' },
  branco:    { nome: 'Ouro branco 18 k',     caixa: 'branco',  luneta: 'branco' }
};

/* lunetas: tipo de peça + cores. `topo`/`base` só no GMT (24 h em duas cores). */
export const LUNETAS = {
  preta:    { nome: 'Cerâmica preta',          tipo: 'ceramica', cor: '#121414' },
  verde:    { nome: 'Cerâmica verde',          tipo: 'ceramica', cor: '#0f4a32' },
  azul:     { nome: 'Cerâmica azul',           tipo: 'ceramica', cor: '#14306b' },
  pepsi:    { nome: 'Vermelho e azul',         tipo: 'ceramica', topo: '#8c1d22', base: '#1b2f6e' },
  batman:   { nome: 'Azul e preto',            tipo: 'ceramica', topo: '#1b3474', base: '#141516' },
  sprite:   { nome: 'Verde e preto',           tipo: 'ceramica', topo: '#1f5a3a', base: '#141516' },
  cafe:     { nome: 'Marrom e preto',          tipo: 'ceramica', topo: '#5a3424', base: '#141516' },
  canelada: { nome: 'Canelada, no metal',      tipo: 'canelada' },
  lisa:     { nome: 'Lisa abaulada, no metal', tipo: 'lisa' },
  taqui:    { nome: 'Taquímetro em cerâmica',  tipo: 'ceramica', cor: '#121414' },
  taquiMetal: { nome: 'Taquímetro no metal',   tipo: 'metal' }
};

export const MOSTRADORES = {
  preto:     { nome: 'Preto laca',       cor: '#0c0d0e', raio: 0.0, tinta: '#e9ece8' },
  azul:      { nome: 'Azul raiado',      cor: '#163a7a', raio: 0.5, tinta: '#eef1f4' },
  verde:     { nome: 'Verde raiado',     cor: '#0f4f34', raio: 0.5, tinta: '#eef1ea' },
  menta:     { nome: 'Verde-menta',      cor: '#9cc9b1', raio: 0.35, tinta: '#123326' },
  ardosia:   { nome: 'Ardósia',          cor: '#5d6266', raio: 0.45, tinta: '#eef0f0' },
  prata:     { nome: 'Prata raiado',     cor: '#c9ccce', raio: 0.45, tinta: '#1d2226' },
  champanhe: { nome: 'Champanhe',        cor: '#cdb27a', raio: 0.5, tinta: '#2a2216' },
  branco:    { nome: 'Branco laca',      cor: '#eeeee8', raio: 0.0, tinta: '#151617' }
};

export const MODELOS = {
  abissal: {
    nome: 'Abissal Date', linha: 'ABISSAL', sub: 'DATE', preco: 71900,
    luneta: ['preta', 'verde', 'azul'], mostrador: ['preto', 'azul', 'verde'],
    data: true, guardas: true, ponteiros: 'mercedes', indices: 'pontos', segundos: true
  },
  meridiano: {
    nome: 'Meridiano GMT', linha: 'MERIDIANO', sub: 'GMT', preco: 86400,
    luneta: ['pepsi', 'batman', 'sprite', 'cafe'], mostrador: ['preto', 'verde'],
    data: true, guardas: true, ponteiros: 'mercedes', indices: 'pontos', segundos: true, gmt: true
  },
  diario: {
    nome: 'Diário 41', linha: 'DIÁRIO', sub: '', preco: 63200,
    luneta: ['canelada', 'lisa'], mostrador: ['prata', 'azul', 'menta', 'ardosia', 'champanhe', 'preto'],
    data: true, guardas: false, ponteiros: 'bastao', indices: 'bastoes', segundos: true
  },
  pista: {
    nome: 'Cronógrafo Pista', linha: 'CRONÓGRAFO', sub: 'PISTA', preco: 118500,
    luneta: ['taqui', 'taquiMetal'], mostrador: ['branco', 'preto', 'champanhe', 'ardosia'],
    data: false, guardas: false, ponteiros: 'bastao', indices: 'bastoes', segundos: false, crono: true
  }
};

export const PULSEIRAS = {
  atlantica: { nome: 'Atlântica', detalhe: 'três elos por fileira', preco: 0 },
  riviera:   { nome: 'Riviera',   detalhe: 'cinco elos por fileira', preco: 4200 },
  flex:      { nome: 'Flex',      detalhe: 'lâmina de metal coberta de borracha', preco: -3800 }
};

/* cor da pulseira: nos tipos de metal, o acabamento; na Flex, a borracha */
export const CORES_PULSEIRA = {
  metal: {
    caixa:   { nome: 'Igual à caixa' },
    aco:     { nome: 'Aço 904L',          lados: 'aco',     meio: 'aco' },
    amarelo: { nome: 'Ouro amarelo',      lados: 'amarelo', meio: 'amarelo' },
    rose:    { nome: 'Ouro rosé',         lados: 'rose',    meio: 'rose' },
    bicolor: { nome: 'Aço com meio em ouro', lados: 'aco',  meio: 'amarelo' }
  },
  borracha: {
    preta:  { nome: 'Preta',          cor: '#151617' },
    verde:  { nome: 'Verde-floresta', cor: '#173d2c' },
    azul:   { nome: 'Azul-marinho',   cor: '#172a4d' },
    marrom: { nome: 'Chocolate',      cor: '#3b2419' }
  }
};

export const PADRAO = {
  modelo: 'abissal', caixa: 'aco', luneta: 'verde', mostrador: 'preto',
  pulseira: 'atlantica', corPulseira: 'caixa', gravacao: ''
};

/** Mantém uma configuração coerente quando o modelo ou a pulseira mudam. */
export function ajustar(c) {
  const m = MODELOS[c.modelo] || MODELOS.abissal;
  if (!MODELOS[c.modelo]) c.modelo = 'abissal';
  if (!CAIXAS[c.caixa]) c.caixa = 'aco';
  if (!m.luneta.includes(c.luneta)) c.luneta = m.luneta[0];
  if (!m.mostrador.includes(c.mostrador)) c.mostrador = m.mostrador[0];
  if (!PULSEIRAS[c.pulseira]) c.pulseira = 'atlantica';
  const grupo = c.pulseira === 'flex' ? CORES_PULSEIRA.borracha : CORES_PULSEIRA.metal;
  if (!grupo[c.corPulseira]) c.corPulseira = Object.keys(grupo)[0];
  c.gravacao = String(c.gravacao || '').slice(0, 22);
  return c;
}

/** Os metais de cada peça, já resolvidos (a pulseira "igual à caixa" segue o bicolor). */
export function metaisDe(c) {
  const cx = CAIXAS[c.caixa];
  let lados = cx.caixa, meio = cx.caixa === 'aco' && cx.luneta !== 'aco' ? cx.luneta : cx.caixa;
  if (c.pulseira !== 'flex' && c.corPulseira !== 'caixa') {
    const p = CORES_PULSEIRA.metal[c.corPulseira];
    lados = p.lados; meio = p.meio;
  }
  return { caixa: cx.caixa, luneta: cx.luneta, lados, meio };
}

export function preco(c) {
  const m = MODELOS[c.modelo], cx = CAIXAS[c.caixa];
  let v = m.preco;
  if (c.caixa === 'duo') v += 31000;
  else v += METAIS[cx.caixa].preco * (c.modelo === 'pista' ? 1.25 : 1);
  v += PULSEIRAS[c.pulseira].preco;
  if (c.pulseira !== 'flex' && c.corPulseira === 'bicolor' && c.caixa === 'aco') v += 18000;
  if (c.gravacao) v += 900;
  return Math.round(v / 100) * 100;
}

export function resumo(c) {
  const m = MODELOS[c.modelo];
  const pul = PULSEIRAS[c.pulseira];
  const corP = c.pulseira === 'flex' ? CORES_PULSEIRA.borracha[c.corPulseira] : CORES_PULSEIRA.metal[c.corPulseira];
  return [
    ['Modelo', m.nome],
    ['Caixa', CAIXAS[c.caixa].nome],
    ['Luneta', LUNETAS[c.luneta].nome],
    ['Mostrador', MOSTRADORES[c.mostrador].nome],
    ['Pulseira', `${pul.nome}, ${corP.nome.toLowerCase()}`],
    ['Gravação', c.gravacao ? `“${c.gravacao}”` : 'Sem gravação']
  ];
}
