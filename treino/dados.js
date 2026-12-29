// Dados do plano: exercícios, alimentos e refeições. Só dados e contas, nada de tela.
'use strict';

// ---------------------------------------------------------------- treino
// id, nome, troca, séries, reps mín, reps máx, descanso (s), músculo, dica
// O id é a chave do histórico de cargas: não renomeie.
const ex = (id, nome, troca, series, min, max, desc, musculo, dica, unidade = 'reps') =>
  ({ id, nome, troca, series, min, max, desc, musculo, dica, unidade });

// Índice = dia da semana de Date.getDay()
const TREINOS = {
  1: { nome: 'Superior', lista: [
    ex('supino', 'Supino reto com barra', 'Supino com halteres', 4, 6, 8, 150, 'Peito', 'Escápulas juntas, pés firmes, barra desce até o meio do peito.'),
    ex('remcurv', 'Remada curvada', 'Remada na máquina', 4, 6, 8, 150, 'Costas', 'Coluna reta, puxe a barra até o umbigo sem balançar o tronco.'),
    ex('desenv', 'Desenvolvimento com halteres', 'Desenvolvimento na máquina', 3, 8, 10, 120, 'Ombros', 'Desça até a linha da orelha e não arqueie a lombar.'),
    ex('puxada', 'Puxada alta', 'Barra fixa assistida', 3, 8, 10, 120, 'Costas', 'Puxe com os cotovelos, barra até o alto do peito.'),
    ex('lat1', 'Elevação lateral', 'Lateral na polia', 3, 12, 15, 60, 'Ombros', 'Suba até a altura do ombro, devagar na descida.'),
    ex('rosca1', 'Rosca direta', 'Rosca na polia', 2, 10, 12, 60, 'Bíceps', 'Cotovelos parados ao lado do corpo.'),
    ex('tric1', 'Tríceps na corda', 'Tríceps na barra', 2, 10, 12, 60, 'Tríceps', 'Estenda até o fim e abra a corda embaixo.') ] },
  2: { nome: 'Pernas, foco em agachamento', lista: [
    ex('agacha', 'Agachamento livre', 'Agachamento no Smith', 4, 6, 8, 180, 'Quadríceps', 'Barra no trapézio, joelho na direção do pé, desça até a coxa ficar paralela.'),
    ex('stiff', 'Stiff com barra', 'Stiff com halteres', 3, 8, 10, 150, 'Posterior e glúteo', 'Leve o quadril para trás com a coluna reta e a barra perto da perna.'),
    ex('leg', 'Leg press', 'Agachamento hack', 3, 10, 12, 120, 'Quadríceps', 'Não tire a lombar do banco nem trave o joelho.'),
    ex('mesa', 'Mesa flexora', 'Cadeira flexora', 3, 10, 12, 90, 'Posterior e glúteo', 'Quadril colado no banco, volte devagar.'),
    ex('pant1', 'Panturrilha em pé', 'Panturrilha no leg press', 4, 10, 15, 60, 'Panturrilha', 'Pare 1 segundo embaixo e 1 segundo em cima.'),
    ex('prancha', 'Prancha', 'Prancha com joelhos no chão', 3, 30, 60, 60, 'Abdômen', 'Corpo em linha reta, glúteo e barriga contraídos.', 's') ] },
  4: { nome: 'Peito, ombro e tríceps', lista: [
    ex('inclin', 'Supino inclinado com halteres', 'Supino inclinado na máquina', 4, 8, 10, 120, 'Peito', 'Banco a 30 graus, cotovelos um pouco abaixo do ombro.'),
    ex('desmaq', 'Desenvolvimento na máquina', 'Desenvolvimento com barra', 3, 8, 10, 120, 'Ombros', 'Costas apoiadas do começo ao fim.'),
    ex('cross', 'Crossover', 'Crucifixo na máquina', 3, 12, 15, 90, 'Peito', 'Cotovelo levemente dobrado e fixo, junte as mãos à frente.'),
    ex('lat2', 'Elevação lateral', 'Lateral na polia', 4, 12, 20, 60, 'Ombros', 'Peso leve e controle, sem impulso do corpo.'),
    ex('franc', 'Tríceps francês', 'Tríceps testa', 3, 10, 12, 90, 'Tríceps', 'Cotovelos apontados para a frente, desça atrás da cabeça.'),
    ex('tric2', 'Tríceps na corda', 'Mergulho na máquina', 2, 12, 15, 60, 'Tríceps', 'Mantenha os cotovelos fixos ao lado do corpo.') ] },
  5: { nome: 'Costas e bíceps', lista: [
    ex('barrafx', 'Barra fixa', 'Puxada alta', 4, 6, 10, 150, 'Costas', 'Se não fizer 6, use elástico ou máquina assistida. Deixe a carga vazia se for só o peso do corpo.'),
    ex('rembx', 'Remada baixa', 'Remada cavalinho', 3, 8, 12, 120, 'Costas', 'Peito aberto, puxe até a barriga sem jogar o tronco.'),
    ex('remuni', 'Remada unilateral', 'Remada na máquina', 3, 10, 12, 90, 'Costas', 'Apoie a mão no banco e leve o cotovelo para trás.'),
    ex('inverso', 'Crucifixo inverso', 'Face pull', 3, 12, 20, 60, 'Ombros', 'Abra os braços pensando na parte de trás do ombro.'),
    ex('rosca2', 'Rosca no banco inclinado', 'Rosca Scott', 3, 10, 12, 90, 'Bíceps', 'Braço bem esticado embaixo, sem adiantar o cotovelo.'),
    ex('martelo', 'Rosca martelo', 'Martelo na corda', 2, 10, 12, 60, 'Bíceps', 'Palmas viradas uma para a outra.') ] },
  6: { nome: 'Pernas, foco em glúteo e posterior', lista: [
    ex('pelvica', 'Elevação pélvica', 'Glúteo na máquina', 3, 8, 12, 120, 'Posterior e glúteo', 'Queixo baixo, suba até o quadril alinhar e aperte o glúteo.'),
    ex('hack', 'Agachamento hack', 'Leg press', 3, 8, 12, 150, 'Quadríceps', 'Costas apoiadas, desça até onde a lombar não saia do lugar.'),
    ex('flex', 'Cadeira flexora', 'Mesa flexora', 3, 10, 12, 90, 'Posterior e glúteo', 'Ajuste o eixo da máquina na linha do joelho.'),
    ex('exten', 'Cadeira extensora', 'Avanço com halteres', 3, 12, 15, 90, 'Quadríceps', 'Pare 1 segundo em cima com a coxa contraída.'),
    ex('pant2', 'Panturrilha sentado', 'Panturrilha em pé', 4, 12, 20, 60, 'Panturrilha', 'Amplitude completa vale mais que carga.'),
    ex('abpolia', 'Abdominal na polia', 'Abdominal na máquina', 3, 10, 15, 60, 'Abdômen', 'Enrole a coluna, sem puxar com os braços.') ] },
};
// Foco no peitoral, para quem tem pectus excavatum: mais volume de peito e, na mesma medida,
// de costas e parte de trás do ombro, que seguram a postura. Os dias não mudam.
const TREINOS_PEITO = (() => {
  const com = (d, muda, novos) => ({ ...TREINOS[d], lista: [...TREINOS[d].lista.map(e => (muda[e.id] ? { ...e, series: muda[e.id] } : e)), ...novos] });
  const depois = (t, id) => { const n = t.lista.pop(), i = t.lista.findIndex(e => e.id === id); t.lista.splice(i + 1, 0, n); return t; };
  return { ...TREINOS,
    1: com(1, {}, [ex('flexplus', 'Flexão empurrando o chão no final', 'Flexão com as mãos no banco', 2, 10, 20, 60, 'Serrátil', 'No alto, empurre mais um pouco e afaste as escápulas. Solte o ar na subida.')]),
    4: depois(com(4, { cross: 4, desmaq: 2, lat2: 3 }, [ex('pullover', 'Pullover com halter', 'Pullover na polia', 3, 10, 15, 90, 'Peito', 'Desça atrás da cabeça até sentir o peito abrir, sem arquear a lombar.')]), 'cross'),
    5: depois(com(5, { rosca2: 2 }, [ex('face', 'Puxada para o rosto na polia', 'Rotação externa na polia', 3, 12, 20, 60, 'Ombros', 'Puxe a corda até a testa e termine com os polegares para trás.')]), 'inverso') };
})();
// Até a avaliação médica: as séries pesadas (até 10 repetições) viram 10 a 15, com carga menor. O volume não muda.
const TREINOS_LEVE = Object.fromEntries(Object.entries(TREINOS_PEITO).map(([d, t]) => [d, { ...t, lista: t.lista.map(e => (e.max <= 10 && e.unidade === 'reps' ? { ...e, min: 10, max: 15 } : e)) }]));
const FOLEGO = [[1, 'Normal', 'Cansaço esperado'], [2, 'Faltou ar, passou logo', 'Voltou ao normal em poucos minutos'], [3, 'Faltou ar forte', 'Demorou a passar ou veio cedo no treino']];
// Rotina diária curta. Sem prender o ar: segurar a respiração em esforço sobe muito a pressão.
const POSTURA = [
  ['Abrir o tórax sobre uma toalha enrolada', '2 séries de 10'],
  ['Alongar o peito no batente da porta', '2 vezes de 30 segundos'],
  ['Deslizar os braços para cima na parede', '2 séries de 12'],
  ['Juntar as escápulas com elástico', '2 séries de 15'],
  ['Respirar fundo abrindo as costelas: 4 segundos puxando, 6 soltando', '10 vezes'],
];
const SEGUNDO_TREINO = {
  1: 'Esporte ou cardio leve, 30 a 40 minutos.',
  2: 'Só mobilidade de quadril e tornozelo, 15 a 20 minutos.',
  3: 'Seu treino mais forte de esporte ou cardio, 40 a 60 minutos.',
  4: 'Esporte ou cardio leve, 30 a 40 minutos.',
  5: 'Só mobilidade de ombro e coluna, 15 a 20 minutos.',
  6: 'Nenhum. O treino de pernas basta.',
};
const PERNA = ['Quadríceps', 'Posterior e glúteo', 'Panturrilha'];

// Fase do plano: 2 semanas de adaptação e 1 semana leve a cada 8.
function fase(semana) {
  if (semana <= 2) return { id: 'adapta', nome: 'adaptação', texto: 'Semana de adaptação: 1 série a menos por exercício, foco na técnica.' };
  if (semana % 8 === 0) return { id: 'leve', nome: 'leve', texto: 'Semana leve: metade das séries com o mesmo peso, para recuperar.' };
  return { id: 'cheia', nome: 'completa', texto: 'Semana completa: tente subir a carga.' };
}
function seriesNaFase(series, id) {
  return id === 'adapta' ? Math.max(2, series - 1) : id === 'leve' ? Math.ceil(series / 2) : series;
}

// ---------------------------------------------------------------- comida
const num0 = n => Math.round(n).toLocaleString('pt-BR');
const g = q => num0(q) + '\u00a0g';
const un = (peso, a, b) => q => { const n = Math.max(1, Math.round(q / peso)); return n + '\u00a0' + (n === 1 ? a : b); };
const kg = q => q >= 1000 ? (q / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' kg' : num0(Math.ceil(q / 10) * 10) + ' g';
const L = q => (q / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' L';
const ud = peso => q => String(Math.round(q / peso));

// v: por 100 g, na forma em que se come [kcal, proteína, carboidrato, gordura] (valores aproximados, TACO)
// passo: arredondamento em g; qtd: como mostrar; compra: [nome no mercado, conversão]
const ALIMENTOS = {
  pao:      { nome: 'Pão francês', v: [300, 8, 58.6, 3.1], passo: 50, qtd: un(50, 'unidade', 'unidades'), compra: ['Pão francês', ud(50)] },
  forma:    { nome: 'Pão de forma integral', v: [253, 9.4, 49.9, 3.7], passo: 25, qtd: un(25, 'fatia', 'fatias'), compra: ['Pão de forma (fatias)', ud(25)] },
  cuscuz:   { nome: 'Cuscuz de milho', v: [113, 2.2, 25.3, .7], passo: 10, qtd: g, compra: ['Flocão de milho', q => kg(q / 2.5)] },
  ovo:      { nome: 'Ovos', v: [146, 13.3, .6, 9.5], passo: 50, qtd: un(50, 'unidade', 'unidades'), compra: ['Ovos', ud(50)] },
  banana:   { nome: 'Banana', v: [98, 1.3, 26, .1], passo: 80, qtd: un(80, 'unidade', 'unidades'), compra: ['Bananas', ud(80)] },
  leite:    { nome: 'Leite integral', v: [61, 3.2, 4.8, 3.3], passo: 50, qtd: q => q + ' ml', compra: ['Leite integral', L] },
  zero:     { nome: 'Leite sem lactose', v: [61, 3.2, 4.8, 3.3], passo: 50, qtd: q => q + ' ml', compra: ['Leite sem lactose', L] },
  soja:     { nome: 'Bebida de soja', v: [39, 2.4, 4.3, 1.6], passo: 50, qtd: q => q + ' ml', compra: ['Bebida de soja', L] },
  arroz:    { nome: 'Arroz cozido', v: [128, 2.5, 28.1, .2], passo: 10, qtd: g, compra: ['Arroz cru', q => kg(q / 2.5)] },
  integral: { nome: 'Arroz integral cozido', v: [124, 2.6, 25.8, 1], passo: 10, qtd: g, compra: ['Arroz integral cru', q => kg(q / 2.5)] },
  macarrao: { nome: 'Macarrão cozido', v: [158, 5.8, 30.9, .9], passo: 10, qtd: g, compra: ['Macarrão cru', q => kg(q / 2.3)] },
  batata:   { nome: 'Batata-doce cozida', v: [77, .6, 18.4, .1], passo: 10, qtd: g, compra: ['Batata-doce', q => kg(q * 1.15)] },
  mandioca: { nome: 'Mandioca cozida', v: [125, .6, 30.1, .3], passo: 10, qtd: g, compra: ['Mandioca', q => kg(q * 1.2)] },
  feijao:   { nome: 'Feijão carioca cozido', v: [76, 4.8, 13.6, .5], passo: 10, qtd: g, compra: ['Feijão carioca cru', q => kg(q / 2.3)] },
  preto:    { nome: 'Feijão preto cozido', v: [77, 4.5, 14, .5], passo: 10, qtd: g, compra: ['Feijão preto cru', q => kg(q / 2.3)] },
  lentilha: { nome: 'Lentilha cozida', v: [93, 6.3, 16.3, .5], passo: 10, qtd: g, compra: ['Lentilha crua', q => kg(q / 2.3)] },
  patinho:  { nome: 'Patinho ou carne magra', v: [219, 35.9, 0, 7.3], passo: 10, qtd: g, compra: ['Carne magra crua', q => kg(q / .7)] },
  frango:   { nome: 'Peito de frango', v: [159, 32, 0, 2.5], passo: 10, qtd: g, compra: ['Peito de frango cru', q => kg(q / .7)] },
  tilapia:  { nome: 'Tilápia', v: [128, 26.2, 0, 2.7], passo: 10, qtd: g, compra: ['Filé de tilápia cru', q => kg(q / .75)] },
  atum:     { nome: 'Atum em lata', v: [166, 26.2, 0, 6], passo: 10, qtd: g, compra: ['Atum (peso escorrido)', kg] },
  azeite:   { nome: 'Azeite', v: [884, 0, 0, 100], passo: 4, qtd: q => q >= 12 ? '1 colher de sopa' : q >= 8 ? '2 colheres de chá' : '1 colher de chá', compra: ['Azeite', q => Math.ceil(q / .92 / 10) * 10 + ' ml'] },
  aveia:    { nome: 'Aveia em flocos', v: [394, 13.9, 66.6, 8.5], passo: 10, qtd: g, compra: ['Aveia', kg] },
  amend:    { nome: 'Pasta de amendoim', v: [595, 25, 20, 50], passo: 5, qtd: g, compra: ['Pasta de amendoim', kg] },
  amendoim: { nome: 'Amendoim', v: [544, 27.2, 20.3, 43.9], passo: 5, qtd: g, compra: ['Amendoim', kg] },
  caju:     { nome: 'Castanha de caju', v: [570, 18.5, 29.1, 46.3], passo: 5, qtd: g, compra: ['Castanha de caju', kg] },
  iogurte:  { nome: 'Iogurte natural', v: [51, 4.1, 1.9, 3], passo: 170, qtd: () => '1 pote (170 g)', compra: ['Iogurte natural (potes)', ud(170)] },
  mel:      { nome: 'Mel', v: [309, 0, 84, 0], passo: 5, qtd: g, compra: ['Mel', kg] },
  queijo:   { nome: 'Queijo muçarela', v: [330, 22.6, 3, 25.2], passo: 10, qtd: g, compra: ['Queijo muçarela', kg] },
  minas:    { nome: 'Queijo minas', v: [264, 17.4, 3.2, 20.2], passo: 10, qtd: g, compra: ['Queijo minas', kg] },
  fruta:    { nome: 'Maçã ou outra fruta', v: [56, .3, 15.2, 0], passo: 130, qtd: () => '1 unidade', compra: ['Outras frutas', ud(130)] },
  legumes:  { nome: 'Salada e legumes', v: [25, 1.5, 5, .2], passo: 100, qtd: () => 'à vontade', compra: ['Legumes e verduras', kg] },
};
const CARNES = ['patinho', 'frango', 'tilapia', 'atum', 'ovo'];
const TROCAS = {
  pao: ['pao', 'forma', 'cuscuz'], arroz: ['arroz', 'integral', 'macarrao', 'batata', 'mandioca'],
  feijao: ['feijao', 'preto', 'lentilha'], patinho: CARNES, frango: CARNES,
  leite: ['leite', 'zero', 'soja'], queijo: ['queijo', 'minas'], amend: ['amend', 'amendoim', 'caju'],
};
// Quantidades em g para a base de 3.600 kcal. [alimento, base, mín, máx]; sem mín/máx = fixo. Mín 0 = pode sair do cardápio.
const BASE_KCAL = 3600;
const REFEICOES = [
  { id: 'cafe', nome: 'Café da manhã', hora: '7h', itens: [['pao', 100, 50, 150], ['ovo', 100, 50, 100], ['leite', 200, 100, 300], ['banana', 80]] },
  { id: 'lanche', nome: 'Lanche da manhã', hora: '10h', itens: [['pao', 50, 0, 100], ['queijo', 40, 20, 50], ['fruta', 130]] },
  { id: 'almoco', nome: 'Almoço', hora: '12h30', itens: [['arroz', 300, 50, 420], ['feijao', 150, 60, 200], ['patinho', 100, 60, 100], ['legumes', 100], ['azeite', 12, 4, 12]] },
  { id: 'pre', nome: 'Vitamina pré-treino', hora: '16h', itens: [['leite', 300, 150, 400], ['banana', 160, 80, 160], ['aveia', 50, 10, 80], ['amend', 20, 5, 30]] },
  { id: 'jantar', nome: 'Jantar pós-treino', hora: '19h30', itens: [['arroz', 300, 50, 420], ['feijao', 150, 60, 200], ['frango', 100, 60, 100], ['legumes', 100], ['azeite', 12, 4, 12]] },
  { id: 'ceia', nome: 'Ceia', hora: '22h', itens: [['iogurte', 170], ['aveia', 40, 10, 60], ['mel', 20, 0, 30]] },
];

const macros = itens => itens.reduce((t, i) => t.map((x, k) => x + ALIMENTOS[i.id].v[k] * i.q / 100), [0, 0, 0, 0]);
const limita = (n, a, b) => Math.min(b, Math.max(a, n));

// Monta o cardápio para uma meta de kcal, depois aplica as trocas de alimento mantendo as calorias.
function cardapio(meta, peso, trocas = {}) {
  const k = meta / BASE_KCAL;
  const R = REFEICOES.map(r => ({ ...r, itens: r.itens.map(([id, base, min, max]) => {
    // Carne e ovo só diminuem quando a meta é bem baixa; o resto acompanha a meta inteira.
    const p = ALIMENTOS[id].passo, e = CARNES.includes(id) ? Math.min(1, k / .65) : k;
    return { orig: id, id, q: min == null ? base : limita(Math.round(base * e / p) * p, min, max), min, max };
  }) }));
  const todos = R.flatMap(r => r.itens), tot = () => macros(todos);
  // Proteína mínima de 1,6 g por kg de peso
  const carnes = todos.filter(i => i.id === 'patinho' || i.id === 'frango');
  while (tot()[1] < 1.6 * peso && carnes[0].q < 200) carnes.forEach(i => { i.q += 10; });
  // Acerta a diferença com pequenos passos, começando pelo arroz
  const ordem = ['arroz', 'arroz', 'aveia', 'feijao', 'leite', 'pao', 'amend', 'mel'];
  for (let volta = 0, mudou = true; mudou && volta < 60; volta++) {
    mudou = false;
    for (const id of new Set(ordem)) for (const i of todos.filter(t => t.id === id)) {
      const falta = meta - tot()[0], p = ALIMENTOS[id].passo, passo = p * ALIMENTOS[id].v[0] / 100;
      const q = i.q + Math.sign(falta) * p;
      if (Math.abs(falta) > passo / 2 && q >= i.min && q <= i.max) { i.q = q; mudou = true; }
    }
  }
  for (const r of R) r.itens = r.itens.filter(i => i.q > 0);
  for (const r of R) for (const i of r.itens) {
    const novo = trocas[r.id + '-' + i.orig];
    if (!novo || novo === i.orig || !(TROCAS[i.orig] || []).includes(novo)) continue;
    const a = ALIMENTOS[i.orig], b = ALIMENTOS[novo];
    i.q = Math.max(b.passo, Math.round(i.q * a.v[0] / b.v[0] / b.passo) * b.passo);
    i.id = novo;
  }
  return { refeicoes: R, total: tot() };
}

// ---------------------------------------------------------------- contas do perfil
const RITMO = 400 * 7 / 7700; // kg por semana comendo 400 kcal acima do gasto
const KCAL_MIN = 1500, KCAL_MAX = 4700; // faixa em que o cardápio fecha a conta
// kg = peso de hoje: o gasto acompanha a balança. Arredondado para o cardápio não mudar a cada 100 g.
// Depois de chegar à meta, só volta a somar 400 kcal se o peso cair mais de 1 kg.
function contas(p, kg = p.peso, chegou = false) {
  const basal = 10 * Math.round(kg) + 6.25 * p.alt - 5 * p.idade + (p.sexo === 'f' ? -161 : 5);
  const gasto = basal * p.ativ, ganha = kg < p.meta - (chegou ? 1 : 0);
  const pedido = gasto + (ganha ? 400 : 0) + (p.adj || 0), alvo = limita(pedido, KCAL_MIN, KCAL_MAX);
  return { basal, gasto, alvo, limitado: alvo !== pedido, ganha, semanas: Math.max(12, Math.round((p.meta - p.peso) / RITMO)) };
}
// Água: 35 ml por kg de peso, mais 500 ml por treino que faz suar. Resultado em ml, de 100 em 100.
const agua = (peso, treinos) => Math.round((35 * peso + 500 * treinos) / 100) * 100;
const SO_MOBILIDADE = [2, 5]; // segundo treino leve, não conta para a água
const treinosNoDia = (d, ativ) => (TREINOS[d] ? 1 : 0) + (ativ > 1.6 && d >= 1 && d <= 5 && !SO_MOBILIDADE.includes(d) ? 1 : 0);
// Creatina: dose diária de manutenção, cerca de 0,07 g por kg, na faixa usual de 3 a 5 g.
const creatina = peso => limita(Math.round(peso * .07), 3, 5);
const imc = (kg, alt) => kg / (alt / 100) ** 2;
