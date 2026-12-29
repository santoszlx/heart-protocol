// Telas, anotações e cronômetro. As contas e os textos do plano ficam em dados.js.
'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const nf = (n, d = 0) => (+n).toLocaleString('pt-BR', { maximumFractionDigits: d });
const num = s => { const n = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const DIA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const SEMANA = [1, 2, 3, 4, 5, 6, 0];

// ------------------------------------------------------------- datas (sempre no horário local)
// O dia vira às 4h: treino e ceia depois da meia-noite ainda contam no dia que começou.
const agora = () => new Date(Date.now() - 4 * 36e5);
const iso = (d = agora()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const diaN = s => Date.UTC(+s.slice(0, 4), s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
const isoN = n => new Date(n * 864e5).toISOString().slice(0, 10); // n já é um dia de calendário em UTC
const br = s => esc(s.slice(8, 10) + '/' + s.slice(5, 7));
const segunda = (s = iso()) => { const n = diaN(s); return isoN(n - (n + 3) % 7); };

// ------------------------------------------------------------- anotações
// S guarda um documento por chave. No site, tudo fica no localStorage deste aparelho.
// Dentro do Claude, as mesmas chaves ficam no banco privado da página.
const CHAVE = 'treino:v1';
const VALIDA = /^(perfil|trocas|compras|lembretes|carga-[a-z0-9]+(-b)?|peso-\d{4}-\d\d-\d\d|dia-\d{4}-\d\d-\d\d|video-\d{4}-\d\d-\d\d)$/;
let S = {}, banco = null, arquivos = null, pronto = false;
const fila = {};
const limpa = o => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => VALIDA.test(k) && v && typeof v === 'object'));
function grava(k, v) {
  if (v) S[k] = v; else delete S[k];
  if (banco) {
    const copia = v && JSON.parse(JSON.stringify(v));
    fila[k] = (fila[k] || Promise.resolve()).then(() => copia ? banco.doc(k).set(copia) : banco.doc(k).delete())
      .catch(() => avisa('Não consegui salvar. Confira a conexão e tente de novo.'));
    return;
  }
  try { localStorage.setItem(CHAVE, JSON.stringify(S)); }
  catch { avisa('Este navegador não deixou salvar. Saia do modo anônimo ou libere espaço.'); }
}
function abreLocal() {
  try { S = limpa(JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch { S = {}; }
  addEventListener('storage', e => { if (e.key === CHAVE) { try { S = limpa(JSON.parse(e.newValue || '{}')); } catch { return; } tela(); } });
  pronto = true; tela(); faxina();
}
async function abreBanco() {
  const falhou = t => { if (!pronto) $('tela').innerHTML = `<p class="espera">${t}</p>`; };
  const relogio = setTimeout(() => falhou('Está demorando para abrir suas anotações. Confira a conexão.'), 10000);
  const [db, user, arq] = await Promise.all([window.claude.use('db'), window.claude.use('user'), window.claude.use('assets')]);
  arquivos = arq;
  const id = await user?.id?.();
  if (!db || !id) { clearTimeout(relogio); return falhou('Entre na sua conta do Claude para abrir seu plano.'); }
  banco = db.collection('data/users/' + id);
  banco.onSnapshot(s => {
    if (s.metadata?.fromCache && !pronto) return;
    clearTimeout(relogio);
    const novo = limpa(Object.fromEntries(s.docs.map(d => [d.id, JSON.parse(JSON.stringify(d.data()))])));
    const ord = o => JSON.stringify(Object.keys(o).sort().map(k => [k, Object.entries(o[k]).sort((a, b) => a[0] < b[0] ? -1 : 1)]));
    const igual = pronto && ord(novo) === ord(S);
    if (igual) return;
    S = novo;
    const primeira = !pronto; pronto = true;
    if (primeira || !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName)) tela();
  }, () => { clearTimeout(relogio); falhou('Não consegui abrir suas anotações. Recarregue a página.'); });
}

// ------------------------------------------------------------- leituras
const perfil = () => (perfilOk(S.perfil) ? S.perfil : null);
const pesos = () => Object.entries(S).filter(([k, v]) => k.startsWith('peso-') && num(v.kg) != null).map(([k, v]) => ({ d: k.slice(5), kg: +v.kg })).sort((a, b) => a.d < b.d ? -1 : 1);
const doDia = (d = iso()) => S['dia-' + d] || {};
const semanaPlano = () => Math.max(1, Math.floor((diaN(iso()) - diaN(segunda(perfil().ini))) / 7) + 1);
const semAval = (p = perfil()) => !!p?.pectus && !p.liberado;
const treinos = () => (semAval() ? TREINOS_LEVE : perfil()?.pectus ? TREINOS_PEITO : TREINOS);
const segundo = d => (semAval() && d === 3 ? 'Esporte ou cardio num ritmo em que você consiga conversar, 40 a 60 minutos.' : SEGUNDO_TREINO[d]);
const pesoAtual = () => pesos().at(-1)?.kg ?? perfil().peso;
const litros = ml => nf(ml / 1000, 2) + '\u00a0L';
const chegouEm = () => pesos().find(x => x.kg >= perfil().meta)?.d;
const contasHoje = () => contas(perfil(), pesoAtual(), !!chegouEm());
const menu = () => cardapio(contasHoje().alvo, pesoAtual(), S.trocas);
const comidas = d => (Array.isArray(d.m) ? d.m : []);
const kcalFeitas = (m, d) => m.refeicoes.filter(r => comidas(d).includes(r.id)).reduce((t, r) => t + macros(r.itens)[0], 0);
const CHECK = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M5 12.5 10 17.5 19.5 7"/></svg>';

const chaveEx = e => 'carga-' + e.id + (S.trocas?.['ex-' + e.id] ? '-b' : '');
const historico = e => (Array.isArray(S[chaveEx(e)]?.h) ? S[chaveEx(e)].h : []).filter(x => x && typeof x.d === 'string' && Array.isArray(x.s));
const feitas = x => { const s = x.s.filter(Boolean), ok = s.filter(i => i.ok); return ok.length ? ok : s.filter(i => i.r != null); };
// Sugestão: se todas as séries da última vez chegaram ao máximo da faixa, sobe a carga.
function sugestao(e) {
  const ult = historico(e).filter(x => x.d < iso() && feitas(x).length).at(-1);
  if (!ult) return {};
  const s = feitas(ult), cargas = s.map(i => num(i.kg)).filter(n => n != null), kg = cargas.length ? Math.max(...cargas) : null;
  const bateu = s.length >= 2 && s.every(i => i.r >= e.max);
  return { ult, s, bateu, kg: kg == null ? null : bateu ? kg + (PERNA.includes(e.musculo) ? 5 : 2) : kg };
}

// ------------------------------------------------------------- telas
const T = {};
let dia = agora().getDay();
const ico = (d, t = 24) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const I = {
  raio: '<path d="M13 2 4 14h7l-1 8 10-13h-7z" fill="currentColor" stroke="none"/>', fogo: '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-9-2 1-3 3-3 5-1-1-2-2-2-3-3 2-5 4-5 7a7 7 0 0 0 7 7z"/>',
  alvo: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>', agenda: '<path d="M4 5h16v16H4zM4 10h16M8 2v5M16 2v5"/>',
  halter: '<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>', gota: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>', prato: '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 1-4 5-4 9h4"/>',
  balanca: '<path d="M4 4h16v16H4zM8 9a5 5 0 0 1 8 0zM12 9l2-3"/>', pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>', pulso: '<path d="M2 12h4l3-8 5 16 3-8h5"/>', camera: '<path d="M3 7h11v10H3zM14 11l7-4v10l-7-4z"/>', seta: '<path d="M4 12h16M14 6l6 6-6 6"/>',
};
const ABAS = [['hoje', 'Hoje', 'agenda'], ['treino', 'Treino', 'halter'], ['dieta', 'Dieta', 'prato'], ['peso', 'Peso', 'balanca'], ['video', 'Vídeo', 'camera'], ['perfil', 'Perfil', 'pessoa']];
const enfase = t => t.replace(/(\S+)$/, '<em>$1</em>');
const topo = (olho, titulo, sub = '') => `<p class="olho">${ico(I.raio, 16)}<span>${olho}</span></p><h1>${titulo}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}`;
const dado = (icone, nome, valor, un, id = '') => `<div class="dado">${ico(I[icone], 22)}<span>${nome}</span><b ${id ? `id="${id}"` : ''}>${valor} <i>${un}</i></b></div>`;
const meses = kg => { const n = Math.max(1, Math.round(kg / RITMO / 4.345)); return [n, n === 1 ? 'mês' : 'meses']; };
const emMeses = (de, ate) => ate > de ? 'Em ~' + meses(ate - de).join(' ') : 'Mantendo';

// Os dois bonecos com os cartões de peso, como na primeira tela.
const palco = (kgAgora, p) => `<div class="palco"><div class="nomes"><span>Você agora</span><span id="v-em">${emMeses(kgAgora, p.meta)}</span></div><div class="boneco3d" id="boneco"></div></div>
  <div class="dupla"><div class="dado"><b id="v-peso">${nf(kgAgora, 1)} kg</b><small id="v-imc">${nf(p.alt)} cm, IMC ${nf(imc(kgAgora, p.alt), 1)}</small></div><div class="dado meta"><b id="v-meta">${nf(p.meta, 1)} kg</b><small id="v-imcm">${nf(p.alt)} cm, IMC ${nf(imc(p.meta, p.alt), 1)}</small></div></div>`;
const corposDe = (kg, p) => [{ imc: imc(kg, p.alt), alt: p.alt, sexo: p.sexo }, { imc: imc(p.meta, p.alt), alt: p.alt, sexo: p.sexo }];

const refeicaoTopo = (r, d) => { const m = macros(r.itens), ok = comidas(d).includes(r.id); return `<div class="refc"><div><h2 class="t3">${r.nome}</h2><small>${r.hora}, ${nf(m[0])} kcal, ${nf(m[1])} g de proteína</small></div><button class="ok" data-a="comi" data-r="${r.id}" aria-pressed="${ok}" aria-label="Comi: ${r.nome}">${CHECK}</button></div>`; };
// Cada dia guarda quais treinos foram feitos nele (t); a semana mostra o treino, não a data em que foi feito.
const feitosDe = d => (d.t == null ? [] : [].concat(d.t)).filter(x => TREINOS[x]);
const feitosSemana = () => { const seg = diaN(segunda()), o = new Map(); for (let i = 0; i < 7; i++) { const d = isoN(seg + i); for (const t of feitosDe(doDia(d))) o.set(t, d); } return o; };
function diasSemana(alvo) {
  const fs = feitosSemana();
  return `<div class="semana" role="group" aria-label="Dias da semana">${SEMANA.map(d => {
    const f = fs.has(d), t = treinos()[d];
    return `<button data-a="${alvo}" data-d="${d}" class="${f ? 'feito' : ''}" aria-pressed="${d === (alvo === 'irdia' ? agora().getDay() : dia)}" aria-label="${DIAL[d]}: ${t ? t.nome : 'sem musculação'}${f ? ', treino feito' : ''}">${DIA[d]}<i>${f ? '✓' : t ? '•' : '–'}</i></button>`; }).join('')}</div>`;
}

function aguaHoje(d, alvo) {
  const ml = num(d.a) || 0, g = creatina(pesoAtual());
  return `<section class="bloco agua"><h2>Água: ${litros(ml)} de ${litros(alvo)}</h2><div class="nivel" role="img" aria-label="${litros(ml)} de ${litros(alvo)}"><i style="width:${Math.min(100, ml / alvo * 100)}%"></i></div>
  <div class="botoes"><button id="ag250" data-a="bebi" data-q="250">+ 250 ml</button><button id="ag500" data-a="bebi" data-q="500">+ 500 ml</button>${ml ? '<button id="agm" data-a="bebi" data-q="-250">Tirar 250 ml</button>' : ''}</div></section>
  <section class="bloco"><div class="refc"><div><h2>Creatina: ${g} g</h2><small>Todo dia, mesmo sem treino, em qualquer horário.</small></div><button class="ok" id="cr" data-a="creatina" aria-pressed="${!!d.c}" aria-label="Tomei a creatina">${CHECK}</button></div></section>`;
}
T.hoje = () => {
  const p = perfil(), hj = agora().getDay(), d = doDia(), t = treinos()[hj], s = semanaPlano(), c = contasHoje(), m = menu(), ult = pesos().at(-1), fs = feitosSemana(), feito = fs.has(hj), alvoAgua = agua(pesoAtual(), treinosNoDia(hj, p.ativ));
  const semPeso = !ult || diaN(iso()) - diaN(ult.d) >= 7;
  return `<header class="quadro">${topo(`${DIAL[hj]}, semana ${s}`, t ? enfase(t.nome) : 'Dia de <em>descanso</em>', feito ? 'Treino concluído. Agora é comer e dormir bem.' : t ? fase(s).texto : p.ativ > 1.6 && SEGUNDO_TREINO[hj] ? segundo(hj) : 'Descanse da musculação e coma igual aos outros dias.')}
  ${palco(pesoAtual(), p)}
  <div class="trio">${dado('fogo', 'Comeu', nf(kcalFeitas(m, d)), 'kcal', 'k-comeu')}${dado('alvo', 'Para meta', nf(m.total[0]), 'kcal')}${dado('halter', 'Treinos', fs.size, 'de 5')}</div>
  ${t ? `<button class="pri cta" data-a="irdia" data-d="${hj}">${feito ? 'Ver treino' : 'Abrir treino'}${ico(I.seta)}</button>` : ''}</header>
  ${folegoHoje()}
  ${avisoMedico()}
  <section class="bloco"><h2>Sua semana</h2>${diasSemana('irdia')}</section>
  ${videoVence() ? `<section class="bloco vermelho"><h2>Vídeo da semana</h2><p>${videos().length ? 'Já faz 7 dias. Grave o próximo para medir a evolução.' : 'Grave o primeiro para ter de onde comparar.'}</p><a class="pri cta" href="#video">${ico(I.camera)}Enviar vídeo</a></section>` : ''}
  ${+iso().slice(8) <= 5 && mesesPlano().length > 1 && !relatorio(mesPadrao()).vazio ? `<section class="bloco vermelho"><h2>Relatório de ${MESES[+mesPadrao().slice(5) - 1]} pronto</h2><p>Veja o mês em uma página e envie para quem acompanha você.</p><a class="pri cta" href="#relatorio">Abrir relatório${ico(I.seta)}</a></section>` : ''}
  ${posturaHoje(d)}
  ${aguaHoje(d, alvoAgua)}
  ${m.refeicoes.map(r => `<section class="bloco">${refeicaoTopo(r, d)}<p class="lin">${r.itens.map(i => ALIMENTOS[i.id].nome + ': ' + ALIMENTOS[i.id].qtd(i.q)).join('; ')}</p></section>`).join('')}
  <section class="bloco vermelho"><h2>${semPeso ? 'Hora de se pesar' : `Último peso: ${nf(ult.kg, 1)} kg`}</h2><p>${semPeso ? 'Uma pesagem por semana, em jejum, mostra se a comida está certa.' : verdicto(c).texto}</p>${semPeso ? formPeso() : ''}</section>`;
};

function cartao(e, fs) {
  const troca = !!S.trocas?.['ex-' + e.id], sg = sugestao(e), hj = historico(e).find(x => x.d === iso()), n = Math.max(seriesNaFase(e.series, fs), hj?.s.length || 0), tempo = e.unidade === 's';
  const u = tempo ? ' s' : '', ant = historico(e).filter(x => x.d < iso() && feitas(x).length).slice(-6).reverse();
  const resumo = x => feitas(x).map(i => (num(i.kg) != null ? nf(i.kg, 2) + ' kg × ' : '') + nf(i.r ?? 0) + u).join(', ');
  return `<article class="bloco ex" data-ex="${e.id}"><div class="exc"><h2 class="t3">${troca ? e.troca : e.nome}</h2><b>${seriesNaFase(e.series, fs)} × ${e.min}–${e.max}${u}</b><small>${e.musculo}</small><small>descanso ${e.desc % 60 ? nf(e.desc / 60, 1) : e.desc / 60} min</small></div>
  <p class="dicas nota">${troca ? 'Você trocou este exercício. A dica do original não vale aqui; peça ajuda ao professor.' : e.dica}</p>
  ${sg.ult ? `<p class="nota ${sg.bateu ? 'sobe' : ''}">${sg.bateu ? (sg.kg != null ? `Você bateu o máximo. Suba para ${nf(sg.kg, 2)} kg.` : 'Você bateu o máximo. Hora de dificultar.') : `Última vez, ${br(sg.ult.d)}: ${resumo(sg.ult)}`}</p>` : ''}
  ${Array.from({ length: n }, (_, i) => { const v = hj?.s[i] || {}, a = sg.s?.[Math.min(i, sg.s.length - 1)]; const id = e.id + '-' + i;
    return `<div class="serie ${tempo ? 'so1' : ''}" data-i="${i}"><span>${i + 1}ª</span>${tempo ? '' : `<input id="kg-${id}" aria-label="Carga em kg, série ${i + 1}" inputmode="decimal" autocomplete="off" value="${num(v.kg) != null ? nf(v.kg, 2) : ''}" placeholder="${sg.kg != null ? nf(sg.kg, 2) + ' kg' : 'kg'}" data-p="${sg.kg ?? ''}">`}<input id="rp-${id}" aria-label="${tempo ? 'Segundos' : 'Repetições'}, série ${i + 1}" inputmode="numeric" autocomplete="off" value="${num(v.r) != null ? nf(v.r) : ''}" placeholder="${sg.bateu || !a ? e.min : nf(a.r ?? e.min)} ${tempo ? 's' : 'reps'}" data-p="${sg.bateu || !a ? e.min : num(a.r) ?? e.min}"><button data-a="serie" aria-pressed="${!!v.ok}" aria-label="Série ${i + 1} feita">${CHECK}</button></div>`; }).join('')}
  <details><summary>Trocar ou ver histórico</summary><button data-a="troca" data-x="${e.id}">Usar ${troca ? e.nome : e.troca}</button>${ant.length ? `<ul style="margin-top:12px">${ant.map(x => `<li>${br(x.d)}: ${resumo(x)}</li>`).join('')}</ul>` : '<p class="nota" style="margin-top:10px">O histórico aparece a partir do segundo treino.</p>'}</details></article>`;
}
T.treino = () => {
  const s = semanaPlano(), f = fase(s), t = treinos()[dia], p = perfil(), dois = p.ativ > 1.6 && segundo(dia);
  const vol = {}; Object.values(treinos()).forEach(x => x.lista.forEach(e => { vol[e.musculo] = (vol[e.musculo] || 0) + seriesNaFase(e.series, f.id); }));
  const vs = Object.entries(vol).sort((a, b) => b[1] - a[1]), feito = feitosSemana().has(dia);
  return `<header class="quadro">${topo(`${DIAL[dia]}, semana ${s}`, t ? enfase(t.nome) : 'Dia de <em>descanso</em>', t ? (semAval(p) ? 'Modo leve até a avaliação: 10 a 15 repetições, com 3 sobrando.' : f.texto) : 'O músculo cresce na recuperação. A comida continua igual.')}
  ${diasSemana('dia')}${t ? `<p class="fim">${t.lista.reduce((a, e) => a + seriesNaFase(e.series, f.id), 0)} séries. Marque cada uma para salvar e iniciar o descanso.</p>` : ''}</header>
  ${t ? avisoMedico() : ''}
  ${t ? t.lista.map(e => cartao(e, f.id)).join('') + `<button class="pri cta" data-a="concluir" style="margin-top:0">${feito ? 'Desmarcar treino concluído' : `Concluir treino de ${dia === agora().getDay() ? 'hoje' : DIAL[dia].toLowerCase()}`}</button>` : ''}
  ${folegoHoje()}
  ${dois ? `<section class="bloco vermelho"><h2>Segundo treino do dia</h2><p>${dois}${dia === 6 ? '' : ' Se você já pratica um esporte, ele entra aqui, a umas 6 horas da musculação.'}</p></section>` : ''}
  <div class="cols"><section class="bloco"><h2 class="t3">Como subir a carga</h2><ol><li>Comece com um peso que deixe 2 repetições sobrando. No agachamento, supino e stiff, comece só com a barra.</li><li>Repita o peso até fazer o máximo de repetições em todas as séries. O site avisa quando subir.</li><li>Antes do primeiro exercício, faça 5 minutos de bike e 2 ou 3 séries leves dele.</li></ol></section>
  <section class="bloco"><h2 class="t3">Séries por músculo nesta semana</h2>${vs.map(([n, v]) => `<div class="vol"><span>${n}</span><i style="width:${v / vs[0][1] * 100}%"></i><b>${v}</b></div>`).join('')}</section></div>
  <section class="bloco"><h2 class="t3">Pare o treino se sentir</h2><p>Dor no peito, desmaio, falta de ar fora do normal ou dor aguda na articulação. Procure atendimento. Emergência: SAMU 192.</p></section>`;
};

T.dieta = () => {
  const p = perfil(), colPeso = [...new Set([pesoAtual(), p.meta])], m = menu(), d = doDia(), c = contasHoje(), sem = segunda(), ok = S.compras?.sem === sem && Array.isArray(S.compras.ok) ? S.compras.ok : [];
  const q = {}; m.refeicoes.forEach(r => r.itens.forEach(i => { q[i.id] = (q[i.id] || 0) + i.q * 7; }));
  const feito = kcalFeitas(m, d);
  return `<header class="quadro">${topo('Dieta do dia', `<em>${nf(Math.round(m.total[0] / 10) * 10)} kcal</em> em 6 refeições`, `Com ${nf(pesoAtual(), 1)} kg, seu gasto estimado é ${nf(c.gasto)} kcal${c.ganha ? ' e o resto é para ganhar peso' : '. A dieta está em manutenção'}.`)}
  <div class="trio">${['Proteína', 'Carbo', 'Gordura'].map((n, i) => `<div class="dado"><span>${n}</span><b>${nf(m.total[i + 1])} <i>g</i></b></div>`).join('')}</div>
  <div class="nivel" style="margin-top:22px" role="img" aria-label="${nf(feito)} de ${nf(m.total[0])} kcal"><i style="width:${Math.min(100, feito / m.total[0] * 100)}%"></i></div><p class="fim" style="margin-top:0">Você marcou ${nf(feito)} kcal hoje. Pese arroz, feijão e carnes depois de prontos. Toque num alimento com seta para trocar.</p></header>
  ${m.refeicoes.map(r => `<section class="bloco">${refeicaoTopo(r, d)}${r.itens.map(i => { const op = TROCAS[i.orig], a = ALIMENTOS[i.id];
    return `<div class="item">${op ? `<select id="s-${r.id}-${i.orig}" data-t="${r.id}-${i.orig}" aria-label="Alimento, ${r.nome}">${op.map(o => `<option value="${o}" ${o === i.id ? 'selected' : ''}>${ALIMENTOS[o].nome}</option>`).join('')}</select>` : `<span>${a.nome}</span>`}<b>${a.qtd(i.q)}</b></div>`; }).join('')}</section>`).join('')}
  <section class="bloco"><h2>Compras da semana</h2><div class="duas">${Object.keys(ALIMENTOS).filter(id => q[id]).map(id => { const [n, f] = ALIMENTOS[id].compra; return `<label class="compra"><input type="checkbox" id="c-${id}" data-c="${id}" ${ok.includes(id) ? 'checked' : ''}><span>${n}</span><b>${f(q[id])}</b></label>`; }).join('')}</div></section>
  <div class="cols"><section class="bloco"><h2 class="t3">Água por dia</h2><table><thead><tr><th>Dia</th>${colPeso.map(x => `<th>${nf(x, 1)} kg</th>`).join('')}</tr></thead><tbody>${['Sem treino', '1 treino', '2 treinos'].map((t, i) => `<tr><td>${t}</td>${colPeso.map(x => `<td>${litros(agua(x, i))}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="nota" style="margin-top:10px">São 35 ml por kg, mais 500 ml por treino que faz suar. No calor, beba mais. Divida ao longo do dia: urina amarelo-clara é bom sinal.</p></section>
  <section class="bloco"><h2 class="t3">Creatina: ${creatina(pesoAtual())} g por dia</h2><ul><li>${creatina(p.meta) === creatina(pesoAtual()) ? `A dose continua a mesma até os ${nf(p.meta, 1)} kg.` : `Perto dos ${nf(p.meta, 1)} kg, passe para ${creatina(p.meta)} g.`}</li><li>Tome todo dia, com água ou na vitamina. Não precisa de fase de saturação; o efeito completo vem em 3 a 4 semanas.</li><li>Use creatina monoidratada.</li><li>Não tome sem falar com o médico se tiver problema nos rins ou usar remédio contínuo. Avise também antes de exame de sangue, porque a creatinina pode subir.</li></ul></section>
  <section class="bloco"><h2 class="t3">Para dar certo</h2><ul><li>Sem fome? Beba a vitamina em qualquer hora do dia.</li><li>Durma 8 horas.</li><li>Whey não é necessário, a comida já cobre a proteína.</li></ul></section>
  <section class="bloco"><h2 class="t3">Cuidado</h2><p>Alergia, doença ou remédio de uso contínuo pedem ajuste com nutricionista ou médico.</p></section></div>`;
};

const formPeso = () => `<form class="linha" data-f="peso"><div><label for="w">Peso de hoje (kg)</label><input id="w" inputmode="decimal" autocomplete="off"></div><button class="pri">Salvar</button></form>`;
function verdicto(c) {
  const p = perfil(), chegou = !c.ganha && p.meta > p.peso && chegouEm(), W = pesos().filter(x => (!p.adjEm || x.d >= p.adjEm) && (!chegou || x.d >= chegou)), n = W.at(-1), ref = n && W.filter(x => diaN(x.d) <= diaN(n.d) - 13).at(-1);
  if (chegou && !ref) return { texto: `Você chegou aos ${nf(p.meta, 1)} kg. A dieta já passou para manutenção. Para continuar subindo, aumente a meta no Perfil.` };
  if (!ref) return { texto: 'Com duas pesagens separadas por 2 semanas, o site diz se é para comer mais ou menos.' };
  const g = Math.round((n.kg - ref.kg) / (diaN(n.d) - diaN(ref.d)) * 700) * 10, r = `${g < 0 ? 'Perdendo' : 'Ganhando'} ${nf(Math.abs(g))} g por semana.`;
  const [min, max] = c.ganha ? [200, 500] : [-200, 200];
  if (g < min) return { texto: r + ' É pouco para a sua meta.', adj: 150 };
  if (g > max && c.ganha && semanaPlano() <= 4) return { texto: r + ' No primeiro mês é comum subir 1 a 2 kg de água, pela creatina e por comer mais. Espere antes de mexer na dieta.' };
  if (g > max) return { texto: r + (c.ganha ? ' Rápido demais, o extra vira principalmente gordura.' : ' Está acima da manutenção.'), adj: -150 };
  return { texto: r + ' No ritmo, não mude nada.' };
}
T.peso = () => {
  const p = perfil(), c = contasHoje(), W = pesos(), n = W.at(-1), v = verdicto(c), at = n?.kg ?? p.peso, falta = p.meta - at;
  return `<header class="quadro">${topo('Evolução do peso', falta > 0 ? `Faltam <em>${nf(falta, 1)} kg</em> para a meta` : 'Meta de peso <em>alcançada</em>', 'Pese-se uma vez por semana, no mesmo dia, em jejum e depois de ir ao banheiro.')}
  <div class="trio"><div class="dado"><span>${n ? 'Agora' : 'Início'}</span><b>${nf(at, 1)} <i>kg</i></b></div><div class="dado meta"><span>Meta</span><b>${nf(p.meta, 1)} <i>kg</i></b></div><div class="dado"><span>IMC</span><b>${nf(imc(at, p.alt), 1)}</b></div></div></header>
  <section class="bloco">${formPeso()}<svg id="graf" role="img" aria-label="Gráfico do peso registrado e da linha até a meta"></svg></section>
  <section class="bloco vermelho"><p class="verd" style="margin:0">${v.texto}</p>${v.adj ? `<button class="pri" style="margin-top:14px" data-a="ajusta" data-k="${v.adj}">${v.adj > 0 ? 'Somar 150 kcal à' : 'Tirar 150 kcal da'} dieta</button>` : ''}
  <ul class="lista">${[...W].reverse().map(x => `<li><span>${br(x.d)}</span><b>${nf(x.kg, 1)} kg</b><button data-a="apaga" data-d="${esc(x.d)}" aria-label="Apagar peso de ${br(x.d)}">Apagar</button></li>`).join('')}</ul></section>`;
};
function grafico() {
  const s = $('graf'), w = s?.clientWidth; if (!w) return;
  const p = perfil(), W = pesos(), sem = contas(p).semanas, h = 300, l = 34, b = 30, d0 = Math.min(diaN(p.ini), W[0] ? diaN(W[0].d) : Infinity), xf = d => (d - d0) / 7;
  const wmax = Math.max(sem, W.length ? xf(diaN(W.at(-1).d)) : 0), ys = [p.peso, p.meta, ...W.map(x => x.kg)], lo = Math.floor((Math.min(...ys) - 1) / 2) * 2, hi = Math.max(...ys) + 1.5;
  const X = v => l + v / wmax * (w - l - 12), Y = v => 14 + (hi - v) / (hi - lo) * (h - b - 14), passo = hi - lo > 16 ? 4 : 2, ps = Math.ceil(wmax / 4 / 4) * 4; let o = '';
  for (let v = lo; v <= hi; v += passo) o += `<line x1="${l}" x2="${w}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="0" y="${Y(v) + 5}">${nf(v)}</text>`;
  for (let v = 0; v < wmax - 1; v += ps) o += `<text x="${X(v)}" y="${h - 4}" text-anchor="${v ? 'middle' : 'start'}">${v ? 'sem. ' + v : 'início'}</text>`;
  const x0 = xf(diaN(p.ini));
  o += `<line x1="${X(x0)}" y1="${Y(p.peso)}" x2="${X(Math.min(wmax, x0 + sem))}" y2="${Y(p.meta)}" stroke="var(--soft)" stroke-width="2" stroke-dasharray="6 5"/><text x="${X(sem) - 6}" y="${Y(p.meta) - 9}" text-anchor="end" style="fill:var(--ink);font-weight:600">Meta: ${nf(p.meta, 1)} kg</text>`;
  const P = W.map(x => [X(xf(diaN(x.d))), Y(x.kg), x]);
  if (P.length > 1) o += `<polyline fill="none" stroke="#ff2020" stroke-width="2.5" points="${P.map(a => a[0] + ',' + a[1]).join(' ')}"/>`;
  s.setAttribute('viewBox', `0 0 ${w} ${h}`);
  s.innerHTML = o + P.map(a => `<g><title>${br(a[2].d)}: ${nf(a[2].kg, 1)} kg</title><circle cx="${a[0]}" cy="${a[1]}" r="14" fill="transparent"/><circle cx="${a[0]}" cy="${a[1]}" r="5" fill="#ff2020" stroke="var(--quadro)" stroke-width="2"/></g>`).join('');
}


// ------------------------------------------------------------- vídeo da semana
// Fotos: no site ficam no IndexedDB deste aparelho; dentro do Claude, nos arquivos privados da página.
const fotos = (() => {
  let bd = null; const urls = {};
  const abre = () => (bd ||= new Promise((ok, erro) => { const r = indexedDB.open('treino-fotos', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos'); r.onsuccess = () => ok(r.result); r.onerror = () => { bd = null; erro(r.error); }; }));
  const faz = async (modo, f) => { const d = await abre(); return new Promise((ok, erro) => { const t = d.transaction('fotos', modo), r = f(t.objectStore('fotos')); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => erro(t.error); }); };
  return {
    guarda: async (id, blob) => { if (arquivos) return (await arquivos.upload(blob)).id; await faz('readwrite', s => s.put(blob, id)); navigator.storage?.persist?.(); return id; },
    le: id => faz('readonly', s => s.get(id)),
    chaves: () => faz('readonly', s => s.getAllKeys()),
    url: async id => { if (banco) return '/_blob/' + id; if (urls[id]) return urls[id]; const b = await faz('readonly', s => s.get(id)); return b ? (urls[id] = URL.createObjectURL(b)) : null; },
    apaga: async id => { if (urls[id]) { URL.revokeObjectURL(urls[id]); delete urls[id]; } if (arquivos) return arquivos.delete(id); return faz('readwrite', s => s.delete(id)); },
  };
})();
const LADOS = [['f', 'Frente'], ['l', 'Lado'], ['c', 'Costas']];
const TODAS = ['f', 'l', 'c', 'pf', 'po', 'pl'];
const MEDIDAS = [['om', 'Ombros, largura'], ['cv', 'Cintura, volta'], ['cl', 'Cintura, largura'], ['qu', 'Quadril, largura'], ['co', 'Coxa, largura']];
// chave, nome, mínimo e máximo aceitos em cm
const FITA_BASE = [['peito', 'Peito', 40, 200], ['cintura', 'Cintura', 40, 200], ['braco', 'Braço', 15, 70], ['coxa', 'Coxa', 25, 110]];
const FITA_PEITO = [['prof', 'Profundidade do peito', 0, 12], ['torax', 'Altura do tórax', 10, 45]];
const fita = () => (perfil()?.pectus ? [...FITA_BASE, ...FITA_PEITO] : FITA_BASE);
const MARGEM = 2; // cm: diferença menor que isso, no vídeo, não conta como mudança
const idFoto = x => (typeof x === 'string' && /^[\w-]{1,120}$/.test(x) ? x : null);
const videos = () => Object.entries(S).filter(([k]) => k.startsWith('video-')).map(([k, v]) => ({ d: k.slice(6), p: Object.fromEntries(TODAS.map(l => [l, idFoto(v.p?.[l])])), m: v.m || {}, fita: v.fita || {} })).sort((a, b) => a.d < b.d ? -1 : 1);
const videoVence = () => { const u = videos().at(-1); return !u || diaN(iso()) - diaN(u.d) >= 7; };
const semanaDe = d => Math.max(1, Math.floor((diaN(d) - diaN(segunda(perfil().ini))) / 7) + 1);
const pesoPerto = d => pesos().filter(x => Math.abs(diaN(x.d) - diaN(d)) <= 6).sort((a, b) => Math.abs(diaN(a.d) - diaN(d)) - Math.abs(diaN(b.d) - diaN(d)))[0]?.kg;

let V = null, vez = 0, vista = 'f', par = [null, null];
const FASES = { baixa: 'Baixando o medidor, só na primeira vez', procura: 'Procurando você de frente, de lado e de costas', mede: 'Medindo' };
function passoVideo(eu, fase, pct) {
  if (eu !== vez) throw new Error('cancelado');
  Object.assign(V, { fase, pct });
  if ($('vbarra')) { $('vbarra').style.width = pct * 100 + '%'; $('vfase').textContent = `${FASES[fase]}: ${Math.round(pct * 100)}%`; }
}
function fechaVideo() { vez++; V?.filme?.fechar(); V = null; }
async function analisa(arquivo) {
  fechaVideo(); const eu = vez; V = { fase: 'baixa', pct: 0 }; tela();
  let filme;
  try {
    filme = await Medidor.abrir(arquivo); if (eu !== vez) return filme.fechar();
    V.filme = filme;
    let a = {}, avisos = [], mede = true;
    try { await Medidor.carregar(p => passoVideo(eu, 'baixa', p)); a = await Medidor.procurar(filme, p => passoVideo(eu, 'procura', p)); }
    catch (e) { if (e.message === 'cancelado') throw e; mede = false; avisos.push('O medidor não abriu neste aparelho. As fotos funcionam, e as medidas podem ser com fita.'); }
    if (mede && !a.vistos) avisos.push('Não achei uma pessoa neste vídeo. Escolha os momentos à mão ou grave de novo.');
    else if (mede && a.inteiros < a.vistos * .3) avisos.push('Seu corpo inteiro precisa aparecer, da cabeça aos pés. Afaste mais o celular.');
    if (filme.dur > 60) avisos.push('O vídeo tem mais de 1 minuto, então olhei só o começo.');
    const achou = Object.fromEntries(LADOS.map(([l]) => [l, a[l] != null]));
    if (mede && a.vistos && !achou.l) avisos.push('Não achei você de lado. Ajuste o momento abaixo para medir a volta da cintura.');
    const mom = { f: a.f ?? Math.min(.5, filme.dur / 4), l: a.l ?? filme.dur * .45, c: a.c ?? filme.dur * .8 };
    if (perfil().pectus) { mom.o = a.o ?? (mom.f + mom.l) / 2; if (mede && a.vistos && a.o == null) avisos.push('Não achei você a 45 graus. Se a foto do peito sair errada, ajuste o momento.'); }
    Object.assign(V, { mom, achou, avisos, mede });
    await remede(eu);
  } catch (e) {
    if (eu !== vez) return filme?.fechar();
    fechaVideo(); tela(); avisa(filme ? 'Algo deu errado ao ler o vídeo. Tente de novo.' : 'Não consegui abrir esse vídeo. Tente gravar pela câmera do celular.');
  }
}
async function remede(eu) {
  const { filme, mom, achou, mede } = V;
  if (mede) V.res = await Medidor.medir(filme, mom, perfil().alt, p => passoVideo(eu, 'mede', p), achou.l, !!perfil().pectus);
  else { const f = {}; for (const [l] of LADOS) f[l] = Medidor.recorta(await Medidor.quadro(filme, mom[l])); V.res = { fotos: f, m: {}, colado: false }; }
  if (eu !== vez) throw new Error('cancelado');
  V.ver = Object.fromEntries(Object.entries(V.res.fotos).map(([l, c]) => [l, c.toDataURL('image/jpeg', .85)]));
  V.fase = 'revisa'; tela();
}
let previaOcupada = false;
async function previa(l, t) {
  if (previaOcupada || V?.fase !== 'revisa') return; previaOcupada = true;
  try { const c = Medidor.recorta(await Medidor.quadro(V.filme, t)); if ($('vi-' + l)) $('vi-' + l).src = c.toDataURL('image/jpeg', .6); } catch {} previaOcupada = false;
}
async function salvaVideo() {
  if (V?.fase !== 'revisa') return avisa('Medindo de novo. Espere um instante.');
  const d = iso(), k = 'video-' + d, antigo = S[k], p = {}, bt = $('vsalva');
  const medidas = {}; for (const [f, n, min, max] of fita()) { const v = num($('fi-' + f).value); if (v == null) continue; if (v < min || v > max) return avisa(`Confira a medida: ${n.toLowerCase()} em centímetros.`); medidas[f] = Math.round(v * 10) / 10; }
  const kg = num($('vkg').value); if (kg != null && (kg < 35 || kg > 200)) return avisa('Digite um peso entre 35 e 200 kg.');
  bt.disabled = true; bt.textContent = 'Salvando…';
  try {
    for (const [l, c] of Object.entries(V.res.fotos)) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); p[l] = await fotos.guarda(`${d}-${l}-${Date.now()}`, b); }
  } catch { bt.disabled = false; bt.textContent = 'Salvar semana'; return avisa('Não consegui guardar as fotos. Saia do modo anônimo ou libere espaço.'); }
  const m = Object.fromEntries(Object.entries(V.res.m).filter(([, v]) => v != null));
  grava(k, { p, m, fita: medidas }); if (kg != null) grava('peso-' + d, { kg: Math.round(kg * 10) / 10 });
  if (antigo?.p) limpaFotos(Object.values(antigo.p));
  fechaVideo(); par = [null, null]; tela(); scrollTo(0, 0); avisa('Semana salva.');
}
// Só apaga depois que o prazo do "Desfazer" passou e se nenhuma semana usa mais a foto.
const emUso = () => new Set(videos().flatMap(v => Object.values(v.p)));
const limpaFotos = ids => setTimeout(() => { const u = emUso(); ids.filter(i => idFoto(i) && !u.has(i)).forEach(i => fotos.apaga(i).catch(() => {})); }, 9000);
async function faxina() { if (banco) return; try { const u = emUso(); for (const i of await fotos.chaves()) if (!u.has(i)) await fotos.apaga(i); } catch {} }
async function poeFotos() {
  for (const im of document.querySelectorAll('img[data-foto]')) { const u = await fotos.url(im.dataset.foto).catch(() => null); if (u) im.src = u; else im.replaceWith(Object.assign(document.createElement('p'), { className: 'semfoto', textContent: 'Foto não está neste aparelho' })); }
}

const traco = (v, min = MARGEM) => { const x = v.map((n, i) => [i, n]).filter(i => i[1] != null); if (x.length < 2) return ''; const lo = Math.min(...x.map(i => i[1])), hi = Math.max(...x.map(i => i[1])), r = Math.max(hi - lo, min), md = (hi + lo) / 2;
  const P = x.map(([i, n]) => [4 + i / (v.length - 1) * 82, 14 - (n - md) / r * 20]); return `<svg width="90" height="28" viewBox="0 0 90 28" aria-hidden="true"><polyline fill="none" stroke="#ff2020" stroke-width="2" points="${P.map(p => p.join(',')).join(' ')}"/><circle cx="${P.at(-1)[0]}" cy="${P.at(-1)[1]}" r="3.5" fill="#ff2020"/></svg>`; };
function linhasMedidas(W) {
  const temVolta = W.some(v => num(v.m.cv) != null);
  const L = [...MEDIDAS.filter(([k]) => k !== 'cl' || !temVolta).map(([k, n]) => [n, W.map(v => num(v.m[k])), MARGEM]), ...FITA_BASE.map(([k, n]) => [n + ', fita', W.map(v => num(v.fita[k])), .5])];
  return L.map(([n, v, mg]) => { const x = v.filter(i => i != null); if (!x.length) return ''; const dif = x.at(-1) - x[0];
    const t = x.length < 2 ? 'primeira medida' : Math.abs(dif) < mg ? 'igual, dentro da margem' : `${dif > 0 ? '+' : '−'}${nf(Math.abs(dif), 1)} cm desde o início`;
    return `<div class="med"><div><b>${n}</b><small>${t}</small></div>${traco(v)}<strong>${nf(x.at(-1), 1)} <i>cm</i></strong></div>`; }).join('');
}
function verdictoVideo(W) {
  if (W.length < 2) return 'O segundo vídeo abre a comparação e a montagem.';
  const dif = k => { const x = W.map(v => num(v.m[k])).filter(i => i != null); return x.length > 1 ? x.at(-1) - x[0] : 0; }, om = dif('om'), ci = dif('cv') || dif('cl');
  if (om >= MARGEM && ci < MARGEM) return 'Os ombros cresceram e a cintura ficou estável. É isso que você quer.';
  if (ci >= MARGEM * 2 && om < MARGEM) return 'A cintura cresceu mais que os ombros. Confira na aba Peso se o ganho está rápido demais.';
  if (om >= MARGEM) return 'Ombros e cintura cresceram juntos, o esperado para quem está ganhando peso.';
  return 'As diferenças ainda estão na margem de erro. Músculo aparece em meses, então olhe a tendência e não uma semana só.';
}
const opSemana = (W, sel) => W.map(v => `<option value="${esc(v.d)}" ${v.d === sel ? 'selected' : ''}>Sem. ${semanaDe(v.d)}, ${br(v.d)}</option>`).join('');
const foto = (id, alt) => id ? `<img data-foto="${id}" alt="${alt}">` : '<p class="semfoto">Sem foto</p>';

function areaVideo() {
  if (!V) return `<label class="pri cta arq">${ico(I.camera)}Escolher vídeo da semana<input type="file" id="vfile" accept="video/*"></label>
    <p class="fim">${banco ? 'O vídeo é lido no seu aparelho. Só 3 fotos e as medidas ficam salvas, nesta sua página do Claude.' : 'O vídeo não sai deste aparelho. O site guarda só 3 fotos e as medidas.'} Na primeira vez, baixa uns 15 MB: prefira o Wi-Fi.</p>`;
  if (V.fase !== 'revisa') return `<p id="vfase" style="margin-top:24px" role="status">${FASES[V.fase]}: ${Math.round(V.pct * 100)}%</p><div class="nivel"><i id="vbarra" style="width:${V.pct * 100}%"></i></div><button data-a="vcancela">Cancelar</button>`;
  const r = V.res, tem = MEDIDAS.filter(([k]) => r.m[k] != null && (k !== 'cl' || r.m.cv == null)), av = [...V.avisos, ...(r.colado ? ['Os braços estão colados no corpo, então não medi cintura e quadril. No próximo vídeo, afaste um pouco os braços.'] : [])];
  return `${av.map(t => `<p class="alerta">${t}</p>`).join('')}
  <div class="tres">${LADOS.map(([l, n]) => `<figure><img id="vi-${l}" src="${V.ver[l]}" alt="${n}"><figcaption>${n}</figcaption><input type="range" id="vm-${l}" data-vm="${l}" min="0" max="${Math.min(V.filme.dur, 60).toFixed(2)}" step="0.05" value="${V.mom[l].toFixed(2)}" aria-label="Momento da foto: ${n}"></figure>`).join('')}</div>
  <p class="fim" style="margin-top:4px">Foto errada? Arraste o controle embaixo dela.</p>
  ${tem.length ? `<div class="medidas">${tem.map(([k, n]) => `<div class="med"><div><b>${n}</b></div><strong>${nf(r.m[k], 1)} <i>cm</i></strong></div>`).join('')}</div><p class="fim" style="margin-top:8px">Estimativa pela sua altura, ${nf(perfil().alt)} cm. Margem de uns ${MARGEM} cm.</p>` : ''}
  <div class="fitas">${V.ver.pf ? `<h2 class="t3">Peito de perto</h2><div class="tres" style="margin:10px 0 22px">${VISTAS_P.map(([l, n]) => `<figure>${V.ver[l] ? `<img class="qd" src="${V.ver[l]}" alt="Peito, ${n}">` : '<p class="semfoto qd">Sem foto</p>'}<figcaption>${n}</figcaption>${l === 'po' ? `<input type="range" id="vm-o" data-vm="o" min="0" max="${Math.min(V.filme.dur, 60).toFixed(2)}" step="0.05" value="${V.mom.o.toFixed(2)}" aria-label="Momento da foto: 45 graus">` : ''}</figure>`).join('')}</div>` : ''}<h2 class="t3">Fita métrica, régua e peso (opcional)</h2><p class="nota">A fita é mais precisa que o vídeo. Meça sempre no mesmo ponto.</p><div class="grade">${fita().map(([k, n]) => `<div><label for="fi-${k}">${n} (cm)</label><input id="fi-${k}" inputmode="decimal" autocomplete="off"></div>`).join('')}<div><label for="vkg">Peso (kg)</label><input id="vkg" inputmode="decimal" autocomplete="off"></div></div></div>
  <button class="pri cta" id="vsalva" data-a="vsalva">Salvar semana</button><div class="botoes" style="justify-content:center"><button data-a="vcancela">Descartar</button></div>`;
}
T.video = () => {
  const W = videos(), u = W.at(-1), vence = videoVence(), prox = u && isoN(diaN(u.d) + 7);
  if (!W.some(v => v.d === par[0])) par[0] = W[0]?.d; if (!W.some(v => v.d === par[1])) par[1] = u?.d;
  const a = W.find(v => v.d === par[0]), b = W.find(v => v.d === par[1]), nome = LADOS.find(l => l[0] === vista)[1].toLowerCase();
  const abas = `<div class="ops" style="--n:3">${LADOS.map(([l, n]) => `<label class="op"><input type="radio" name="vista" id="vv-${l}" value="${l}" ${l === vista ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`;
  return `<header class="quadro">${topo(u ? `Semana ${semanaPlano()}` : 'Vídeo da semana', 'Sua <em>evolução</em> em vídeo', V?.fase === 'revisa' ? 'Confira as fotos e salve.' : !u ? 'Um vídeo curto por semana vira fotos alinhadas, medidas e uma montagem.' : vence ? 'Está na hora do vídeo desta semana.' : `Próximo vídeo: ${DIAL[new Date(prox + 'T12:00').getDay()].toLowerCase()}, ${br(prox)}.`)}${areaVideo()}</header>
  ${W.length > 1 ? `<section class="bloco"><h2>Antes e depois</h2>${abas}${comparador(a, b, vista, nome)}<div class="grade"><div><label for="va">Antes</label><select id="va" data-par="0">${opSemana(W, a.d)}</select></div><div><label for="vb">Depois</label><select id="vb" data-par="1">${opSemana(W, b.d)}</select></div></div></section>` : ''}
  ${V ? '' : areaPeito(W, a, b)}
  ${W.length ? `<section class="bloco vermelho"><h2>Medidas</h2><p>${verdictoVideo(W)}</p><div class="medidas">${linhasMedidas(W) || '<p class="nota">Ainda não há medidas. Siga as dicas de gravação ou use a fita.</p>'}</div><p class="nota" style="margin-top:12px">Pelo vídeo, a margem é de uns ${MARGEM} cm. Roupa, distância e postura mudam o resultado.</p></section>` : ''}
  ${W.length > 1 ? `<section class="bloco"><h2>Montagem</h2><p>Todas as semanas em sequência, na posição escolhida acima: ${nome}.</p><canvas id="mont" width="540" height="960" role="img" aria-label="Montagem das semanas"></canvas><div class="botoes" style="justify-content:center"><button class="pri" data-a="vtoca">Tocar</button>${!banco && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? '<button data-a="vexporta">Criar vídeo</button>' : ''}</div><p class="fim" id="vlink" style="text-align:center" role="status"></p></section>` : ''}
  <section class="bloco"><h2>Como gravar</h2><ol style="margin-top:12px"><li>Apoie o celular na altura da cintura, a uns 3 metros, com o corpo inteiro na tela.</li><li>Use roupa justa ou bermuda, sempre a mesma, ${perfil().pectus ? 'com o peito à mostra, luz vindo de lado' : 'com luz de frente'} e fundo liso.</li><li>Fique de frente, braços um pouco afastados do corpo, por 3 segundos.</li>${perfil().pectus ? '<li>Vire 45 graus, pare 3 segundos. É o ângulo que melhor mostra o peito.</li>' : ''}<li>Vire de lado, pare 3 segundos. Vire de costas, pare 3 segundos.</li><li>Grave no mesmo lugar, dia e horário toda semana, de preferência em jejum e antes do treino.</li></ol></section>
  ${W.length ? `<section class="bloco"><h2>Suas semanas</h2><ul class="lista">${[...W].reverse().map(v => `<li><span>Semana ${semanaDe(v.d)}, ${br(v.d)}</span><b>${pesoPerto(v.d) ? nf(pesoPerto(v.d), 1) + ' kg' : ''}</b><button data-a="vapaga" data-d="${esc(v.d)}" aria-label="Apagar vídeo de ${br(v.d)}">Apagar</button></li>`).join('')}</ul></section>` : ''}`;
};

// ------------------------------------------------------------- peitoral (pectus excavatum)
// Opção do Perfil. O vídeo mostra forma e postura; a profundidade só a régua mede.
const VISTAS_P = [['pf', 'Frente'], ['po', '45 graus'], ['pl', 'Lado']];
let vistaP = 'pf', relevo = false;
const indice = v => { const p = num(v.fita.prof), t = num(v.fita.torax); return p != null && t ? p / t : null; };
const NOTA_MEDICA = 'Dor no peito, desmaio, palpitação ou falta de ar fora do normal: pare e procure atendimento. Emergência: SAMU 192.';
function avisoMedico() {
  const p = perfil(); if (!p.pectus || p.liberado) return '';
  return `<section class="bloco vermelho"><h2>Antes de pegar pesado, faça uma avaliação</h2><p>Quem tem pectus excavatum deve ver com um médico como estão coração, pulmão e aorta antes de treinar com muita carga. Isso vale ainda mais para quem é alto e magro.</p><p>Até lá, o treino fica no modo leve: 10 a 15 repetições, 3 sobrando. Solte o ar na subida e descanse até conseguir falar uma frase inteira.</p><div class="botoes"><button data-a="liberado">Já fui avaliado e liberado</button></div></section>`;
}
// Depois do treino: como ficou o fôlego. Vai para o relatório, para mostrar ao médico.
function folegoHoje() {
  const d = doDia(); if (!perfil().pectus || !feitosDe(d).length) return '';
  return `<section class="bloco" id="folego"><h2>Como ficou o fôlego?</h2><div class="folego">${FOLEGO.map(([n, t, x]) => `<button id="fo-${n}" data-a="folego" data-n="${n}" aria-pressed="${d.f === n}"><b>${t}</b><small>${x}</small></button>`).join('')}</div>${d.f === 3 ? `<p class="alerta">Não aumente a carga e marque a consulta. ${NOTA_MEDICA}</p>` : ''}</section>`;
}
function posturaHoje(d) {
  if (!perfil().pectus) return '';
  return `<section class="bloco"><div class="refc"><div><h2>Postura e respiração</h2><small>Todo dia, uns 8 minutos.</small></div><button class="ok" id="px" data-a="postura" aria-pressed="${!!d.x}" aria-label="Fiz a rotina de postura">${CHECK}</button></div><details><summary>Ver a rotina</summary><ul>${POSTURA.map(([n, q]) => `<li>${n}: ${q}.</li>`).join('')}</ul></details></section>`;
}
function verdictoPeito(W) {
  const dif = f => { const x = W.map(f).filter(i => i != null); return x.length > 1 ? x.at(-1) - x[0] : null; }, o = [];
  const pr = dif(v => num(v.fita.prof)), pe = dif(v => num(v.fita.peito)), cf = dif(v => num(v.m.cf));
  if (pr != null) o.push(pr <= -.3 ? `A profundidade medida caiu ${nf(-pr, 1)} cm.` : pr >= .3 ? `A profundidade medida aumentou ${nf(pr, 1)} cm. Meça de novo; se repetir, mostre a um médico.` : 'A profundidade está igual, dentro da margem da régua.');
  if (pe != null) o.push(pe >= 1 ? `O peito ganhou ${nf(pe, 1)} cm na fita.` : pe <= -1 ? `O peito perdeu ${nf(-pe, 1)} cm na fita. Confira o peso e a dieta.` : 'O peito está igual na fita.');
  if (cf != null && Math.abs(cf) >= MARGEM) o.push(cf < 0 ? 'A cabeça está mais alinhada com o ombro: a postura melhorou.' : 'A cabeça está mais à frente do ombro. Capriche na rotina de postura.');
  return o.join(' ') || 'Este é o ponto de partida. Meça a profundidade com a régua uma vez por mês e a comparação aparece aqui.';
}
function linhasPeito(W) {
  return [['Profundidade, régua', W.map(v => num(v.fita.prof)), .3, 'cm', 1], ['Índice, régua', W.map(indice), .02, '', 2], ['Peito, fita', W.map(v => num(v.fita.peito)), 1, 'cm', 1], ['Cabeça à frente do ombro', W.map(v => num(v.m.cf)), MARGEM, 'cm', 1]].map(([n, v, mg, u, c]) => {
    const x = v.filter(i => i != null); if (!x.length) return ''; const df = x.at(-1) - x[0];
    return `<div class="med"><div><b>${n}</b><small>${x.length < 2 ? 'primeira medida' : Math.abs(df) < mg - 1e-9 ? 'igual, dentro da margem' : `${df > 0 ? '+' : '−'}${nf(Math.abs(df), c)}${u && ' ' + u} desde o início`}</small></div>${traco(v, mg)}<strong>${c === 2 ? x.at(-1).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : nf(x.at(-1), c)} <i>${u}</i></strong></div>`; }).join('');
}
function areaPeito(W, a, b) {
  if (!perfil().pectus) return `<section class="bloco"><h2>Foco no peitoral</h2><p>Tem pectus excavatum, o peito afundado no centro? Ative para acompanhar o peitoral de perto e ajustar o treino.</p><div class="botoes"><button data-a="pectus">Ativar</button></div></section>`;
  const nome = VISTAS_P.find(l => l[0] === vistaP)[1].toLowerCase(), tem = W.some(v => VISTAS_P.some(([l]) => v.p[l]));
  const abas = `<div class="ops" style="--n:3">${VISTAS_P.map(([l, n]) => `<label class="op"><input type="radio" name="vistap" id="vp-${l}" value="${l}" ${l === vistaP ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div>`;
  return `<section class="bloco vermelho" id="peitoral"><h2>Peitoral</h2><p>${verdictoPeito(W)}</p>
  ${tem ? abas + (a && b && a !== b ? comparador(a, b, vistaP, 'Peito, ' + nome, 'peito' + (relevo ? ' relevo' : '')) : `<div class="compara peito um${relevo ? ' relevo' : ''}">${foto(b.p[vistaP], `Peito, ${nome}`)}</div>`) + `<label class="compra" style="justify-content:center;border:0"><input type="checkbox" id="rv" ${relevo ? 'checked' : ''}><span class="lt">Realçar o relevo</span></label>` : '<p class="nota" style="margin-top:10px">As fotos de perto aparecem quando você salvar o próximo vídeo.</p>'}
  <div class="medidas">${linhasPeito(W)}</div>
  <details><summary>Como medir a profundidade</summary><ol><li>Deite de costas no chão, encha o peito de ar e peça ajuda a alguém.</li><li>Apoie uma régua reta atravessada no peito, sobre a parte mais funda.</li><li>Profundidade: da régua até a pele, no ponto mais fundo.</li><li>Altura do tórax: do chão até a régua.</li><li>Repita 3 vezes e anote o valor do meio. Uma vez por mês basta.</li></ol><p class="nota" style="margin-top:10px">O índice é a profundidade dividida pela altura do tórax, inspirado num <a href="https://revistas.usp.br/clinics/article/view/17636" target="_blank" rel="noopener">estudo da USP</a>. Serve para comparar você com você. Um valor baixo não descarta problema no coração ou no pulmão.</p></details>
  <details><summary>O que o treino muda</summary><ul><li>Muda: músculo do peito, costas e ombros, e a postura. Isso disfarça o afundamento.</li><li>Não muda: a posição do osso. Exercício não corrige o esterno.</li><li>Ventosa torácica e cirurgia existem, mas quem indica é o cirurgião torácico, depois dos exames.</li><li>Fontes: <a href="https://www.stanfordchildrens.org/en/services/chest-wall/physical-therapy.html" target="_blank" rel="noopener">Stanford</a> e <a href="https://www.webmd.com/a-to-z-guides/top-exercises-pectus-excavatum" target="_blank" rel="noopener">WebMD</a>.</li></ul></details>
  <details><summary>O que levar ao médico</summary><ul><li>Diga se sente falta de ar no esforço, dor no peito, palpitação ou cansaço fora do normal.</li><li>Conte se tem braços muito longos, juntas muito flexíveis, problema no cristalino do olho ou caso de aorta na família. São sinais que pedem investigar a síndrome de Marfan.</li><li>Pergunte sobre ecocardiograma, teste de esforço e imagem do tórax.</li><li>Leve o relatório do mês, que inclui estas medidas.</li></ul><p class="nota" style="margin-top:10px">${NOTA_MEDICA}</p></details></section>`;
}
const comparador = (a, b, l, nome, classe = '') => `<div class="compara ${classe}" style="--x:50%">${foto(a.p[l], `Semana ${semanaDe(a.d)}, ${nome}`)}<div class="cima">${foto(b.p[l], `Semana ${semanaDe(b.d)}, ${nome}`)}</div><span class="et">${br(a.d)}</span><span class="et dir">${br(b.d)}</span></div><input type="range" data-vx min="0" max="100" value="50" aria-label="Arraste para comparar: ${nome}">`;

// ------------------------------------------------------------- montagem
let mont = null;
async function preparaMontagem() {
  const c = $('mont'); if (!c) return;
  const W = videos().filter(v => v.p[vista]), eu = {}; mont = eu; const q = [];
  for (const v of W) { const u = await fotos.url(v.p[vista]).catch(() => null); if (!u) continue; const im = new Image(); im.src = u; try { await im.decode(); q.push({ im, t: `Semana ${semanaDe(v.d)}`, s: v.d.slice(8) + '/' + v.d.slice(5, 7) + (pesoPerto(v.d) ? ', ' + nf(pesoPerto(v.d), 1) + ' kg' : '') }); } catch {} }
  if (mont !== eu) return; eu.q = q; if (q.length) pintaMontagem(q, 0);
}
const CENA = 1200, TROCA = 350;
function pintaMontagem(q, ms) {
  const c = $('mont'), x = c?.getContext('2d'); if (!x) return;
  const i = Math.min(q.length - 1, Math.floor(ms / CENA)), k = Math.max(0, (ms - i * CENA - (CENA - TROCA)) / TROCA);
  x.globalAlpha = 1; x.fillStyle = '#0e0d10'; x.fillRect(0, 0, 540, 960); x.drawImage(q[i].im, 0, 0, 540, 960);
  if (k > 0 && q[i + 1]) { x.globalAlpha = Math.min(1, k); x.drawImage(q[i + 1].im, 0, 0, 540, 960); x.globalAlpha = 1; }
  const at = q[k > .5 && q[i + 1] ? i + 1 : i], gr = x.createLinearGradient(0, 780, 0, 960); gr.addColorStop(0, '#0000'); gr.addColorStop(1, '#000d'); x.fillStyle = gr; x.fillRect(0, 780, 540, 180);
  x.fillStyle = '#fff'; x.font = '700 38px Inter,system-ui,sans-serif'; x.fillText(at.t, 28, 896); x.font = '500 25px Inter,system-ui,sans-serif'; x.fillText(at.s, 28, 930);
  x.fillStyle = '#ffffff40'; x.fillRect(0, 952, 540, 8); x.fillStyle = '#f40000'; x.fillRect(0, 952, 540 * Math.min(1, ms / (q.length * CENA)), 8);
}
function tocaMontagem() {
  const eu = mont, q = eu?.q; if (!q?.length) return Promise.resolve(false);
  const n = eu.n = (eu.n || 0) + 1, t0 = performance.now(), fim = q.length * CENA + 400;
  return new Promise(ok => { const f = t => { if (mont !== eu || eu.n !== n || !$('mont')) return ok(false); const ms = t - t0; pintaMontagem(q, Math.max(0, ms)); ms < fim ? requestAnimationFrame(f) : ok(true); }; requestAnimationFrame(f); });
}
async function exportaMontagem(bt) {
  const tipo = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!tipo || !mont?.q?.length) return avisa('Este navegador não cria vídeos. Grave a tela enquanto a montagem toca.');
  bt.disabled = true; $('vlink').textContent = 'Criando o vídeo. Deixe esta tela aberta.';
  const fluxo = $('mont').captureStream(30), g = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: 4e6 }), partes = [];
  g.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
  const parou = new Promise(r => { g.onstop = r; }); g.start(250); const inteiro = await tocaMontagem(); g.stop(); await parou; fluxo.getTracks().forEach(t => t.stop());
  if (bt.isConnected) bt.disabled = false; if (!inteiro || !$('vlink')) return $('vlink') && ($('vlink').textContent = '');
  const b = new Blob(partes, { type: tipo.split(';')[0] }), l = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: `minha-evolucao-${iso()}.${tipo.includes('mp4') ? 'mp4' : 'webm'}`, textContent: `Baixar vídeo (${nf(b.size / 1e6, 1)} MB)`, className: 'baixar' });
  $('vlink').replaceChildren(l);
}

// ------------------------------------------------------------- lembretes no calendário
const LEMB_BASE = [['treino', 'Musculação', 'Segunda, terça, quinta, sexta e sábado', '17:30', true], ['creatina', 'Creatina', 'Todo dia', '08:00', true], ['semana', 'Pesagem e vídeo', 'Uma vez por semana', '07:30', true], ['refeicoes', 'Refeições', 'Seis por dia, nos horários do cardápio', '', false], ['mes', 'Relatório e cópia', 'Todo dia 1º', '20:00', true]];
const RD = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const LEMB_P = ['postura', 'Postura e respiração', 'Todo dia', '21:00', true];
const lemb = () => (perfil()?.pectus ? [...LEMB_BASE, LEMB_P] : LEMB_BASE);
function lembretes() {
  const s = S.lembretes || {}, o = Object.fromEntries(lemb().map(([k, , , h, on]) => [k, { on: s[k]?.on ?? on, h: /^([01]\d|2[0-3]):[0-5]\d$/.test(s[k]?.h) ? s[k].h : h }]));
  o.semana.d = Number.isInteger(s.semana?.d) && s.semana.d >= 0 && s.semana.d < 7 ? s.semana.d : new Date((videos().at(-1)?.d || perfil().ini) + 'T12:00').getDay();
  return o;
}
const fimPlano = () => isoN(Math.max(diaN(perfil().ini) + contas(perfil()).semanas * 7, diaN(iso()) + 84));
function eventos() {
  const c = lembretes(), hoje = diaN(iso()), ate = fimPlano(), prox = d => isoN(hoje + (d - new Date(iso() + 'T12:00').getDay() + 7) % 7), E = [];
  const site = banco ? '' : '\n' + location.href.split('#')[0], ev = (id, titulo, desc, data, hora, min, regra, aviso = 0) => E.push({ id, titulo, desc: desc + site, data, hora, min, regra, ate, aviso });
  const dia1 = () => { const d = new Date(iso() + 'T12:00'); return `${d.getDate() === 1 ? iso() : iso(new Date(d.getFullYear(), d.getMonth() + 1, 1, 12))}`; };
  if (c.treino.on) for (const [d, t] of Object.entries(treinos())) ev('treino-' + d, 'Treino: ' + t.nome, t.lista.map(e => `${e.nome}, ${e.series} x ${e.min} a ${e.max}${e.unidade === 's' ? ' s' : ''}`).join('\n'), prox(+d), c.treino.h, 75, 'FREQ=WEEKLY;BYDAY=' + RD[d], 30);
  if (c.creatina.on) ev('creatina', `Creatina: ${creatina(pesoAtual())} g`, 'Todo dia, mesmo sem treino.', iso(), c.creatina.h, 5, 'FREQ=DAILY');
  if (c.postura?.on) ev('postura', 'Postura e respiração', POSTURA.map(([n, q]) => `${n}: ${q}`).join('\n'), iso(), c.postura.h, 10, 'FREQ=DAILY');
  if (c.semana.on) ev('semana', 'Pesagem e vídeo da semana', 'Em jejum, mesma roupa e mesmo lugar. Frente, lado e costas, 3 segundos cada.', prox(c.semana.d), c.semana.h, 15, 'FREQ=WEEKLY;BYDAY=' + RD[c.semana.d]);
  if (c.refeicoes.on) for (const r of REFEICOES) ev('ref-' + r.id, r.nome, 'Veja as quantidades na tela Dieta.', iso(), r.hora.replace(/^(\d+)h(\d*)$/, (_, h, m) => h.padStart(2, '0') + ':' + (m || '00')), 20, 'FREQ=DAILY');
  if (c.mes.on) ev('mes', 'Relatório do mês e cópia de segurança', 'Abra o Perfil, crie o relatório e baixe a cópia com fotos.', dia1(), c.mes.h, 15, 'FREQ=MONTHLY;BYMONTHDAY=1');
  return E;
}
// No Google cada lembrete é um link; os cinco treinos viram um só.
function linksGoogle() {
  const E = eventos(), tr = E.filter(e => e.id.startsWith('treino-')).sort((a, b) => a.data < b.data ? -1 : 1), L = E.filter(e => !e.id.startsWith('treino-') && !e.id.startsWith('ref-'));
  if (tr.length) L.unshift({ ...tr[0], titulo: 'Musculação', desc: 'O treino do dia está no site.', regra: 'FREQ=WEEKLY;BYDAY=MO,TU,TH,FR,SA' });
  return L.map(e => `<li><a href="${esc(Agenda.google(e))}" target="_blank" rel="noopener">${esc(e.titulo)}</a></li>`).join('');
}
function blocoLembretes() {
  const c = lembretes(), n = eventos().length;
  return `<section class="bloco" id="lemb"><h2>Lembretes no calendário</h2><p>Escolha o que quer lembrar e os horários. Vão até ${br(fimPlano())}/${fimPlano().slice(0, 4)}.</p>
  <div class="lembs">${lemb().map(([k, n, d]) => `<div class="lemb"><label class="compra"><input type="checkbox" id="lb-${k}" data-lb="${k}" ${c[k].on ? 'checked' : ''}><span class="lt"><b>${n}</b><small>${d}</small></span></label>${k === 'semana' ? `<select id="ld-semana" data-lb="semana" aria-label="Dia da pesagem e do vídeo">${SEMANA.map(i => `<option value="${i}" ${i === c.semana.d ? 'selected' : ''}>${DIA[i]}</option>`).join('')}</select>` : ''}${c[k].h ? `<input type="time" id="lh-${k}" data-lb="${k}" value="${c[k].h}" aria-label="Horário: ${n}">` : ''}</div>`).join('')}</div>
  ${banco ? '' : `<button class="pri cta" data-a="agenda" ${n ? '' : 'disabled'}>${ico(I.agenda)}Baixar lembretes</button><p class="nota" style="margin-top:12px">Abra o arquivo baixado e confirme para adicionar tudo ao calendário. Mudou os horários? Apague os lembretes antigos antes, para não repetir.</p>`}
  <details><summary>Usa o Google Agenda? Adicione por aqui</summary><p class="nota">Cada link abre o lembrete pronto. Falta só tocar em Salvar.</p><ul style="margin-top:10px">${linksGoogle()}</ul></details></section>`;
}

// ------------------------------------------------------------- relatório do mês
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
let mesRel = null, comFotos = false;
const nomeMes = m => `${MESES[+m.slice(5) - 1]} de ${m.slice(0, 4)}`;
function mesesPlano() { const o = []; let [a, m] = perfil().ini.split('-').map(Number); const fim = iso().slice(0, 7); for (let i = 0; i < 240; i++) { const k = `${a}-${String(m).padStart(2, '0')}`; if (k > fim) break; o.push(k); if (++m > 12) { m = 1; a++; } } return o.length ? o : [fim]; }
// Nos primeiros dias do mês, o relatório que interessa é o do mês que acabou.
const mesPadrao = () => { const L = mesesPlano(); return L.length > 1 && +iso().slice(8) <= 5 ? L.at(-2) : L.at(-1); };
function relatorio(mes) {
  const p = perfil(), ult = new Date(+mes.slice(0, 4), +mes.slice(5), 0).getDate(), fimMes = `${mes}-${String(ult).padStart(2, '0')}`;
  const de = p.ini > mes + '-01' ? p.ini : mes + '-01', ate = iso() < fimMes ? iso() : fimMes, dias = Math.max(1, diaN(ate) - diaN(de) + 1), dentro = d => d >= de && d <= ate;
  const D = Object.entries(S).filter(([k]) => k.startsWith('dia-') && dentro(k.slice(4))).map(([, v]) => v), sg = (n, u = '') => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf(Math.abs(n), 1)}${u}`;
  const planejados = Array.from({ length: dias }, (_, i) => new Date(isoN(diaN(de) + i) + 'T12:00').getDay()).filter(d => TREINOS[d]).length, feitos = D.reduce((a, d) => a + feitosDe(d).length, 0);
  const refs = D.reduce((a, d) => a + comidas(d).length, 0), pRef = Math.round(refs / (6 * dias) * 100), creat = D.filter(d => d.c).length, ag = D.map(d => num(d.a)).filter(Boolean);
  // cargas: primeira e última sessão do mês em cada exercício
  let series = 0; const cargas = [];
  for (const e of Object.values(treinos()).flatMap(t => t.lista)) for (const suf of ['', '-b']) {
    const h = (Array.isArray(S['carga-' + e.id + suf]?.h) ? S['carga-' + e.id + suf].h : []).filter(x => x && typeof x.d === 'string' && Array.isArray(x.s) && dentro(x.d) && feitas(x).length);
    series += h.reduce((a, x) => a + feitas(x).length, 0); if (h.length < 2) continue;
    const kg = x => Math.max(0, ...feitas(x).map(i => num(i.kg) || 0)), rp = x => Math.max(0, ...feitas(x).map(i => num(i.r) || 0)), usaKg = kg(h[0]) > 0 && kg(h.at(-1)) > 0, f = usaKg ? kg : rp, u = usaKg ? ' kg' : e.unidade === 's' ? ' s' : ' reps';
    cargas.push({ nome: suf ? e.troca : e.nome, a: f(h[0]), b: f(h.at(-1)), u });
  }
  cargas.sort((x, y) => (y.b / (y.a || 1)) - (x.b / (x.a || 1)));
  const W = pesos(), noMes = W.filter(x => dentro(x.d)), antes = W.filter(x => x.d < de).at(-1), PP = [...(antes && noMes.length && diaN(noMes[0].d) - diaN(antes.d) <= 14 ? [antes] : []), ...noMes];
  const difP = PP.length > 1 ? PP.at(-1).kg - PP[0].kg : null, ritmo = difP == null ? null : Math.round(difP / Math.max(1, diaN(PP.at(-1).d) - diaN(PP[0].d)) * 700) * 10;
  const VV = videos().filter(v => v.d <= ate), vf = VV.filter(v => dentro(v.d)).at(-1), vi = vf && (VV.filter(v => v.d < de).at(-1) || VV.find(v => dentro(v.d))), med = [];
  if (vf && vi && vf !== vi) for (const [L, k] of [[MEDIDAS, 'm'], [fita().map(([a, b]) => [a, b + (a === 'prof' || a === 'torax' ? ', régua' : ', fita')]), 'fita']]) for (const [id, n] of L) { const a = num(vi[k][id]), b = num(vf[k][id]); if (a != null && b != null && !(id === 'cl' && num(vf.m.cv) != null)) med.push([n, `${nf(a, 1)} → ${nf(b, 1)} cm`, Math.abs(b - a) < (k === 'm' ? MARGEM : id === 'prof' ? .3 : .5) - 1e-9 ? 'igual' : sg(b - a)]); }
  const c = contasHoje(), m = menu(), sobe = cargas.filter(x => x.b > x.a).length, pT = planejados ? feitos / planejados : 1, pontos = [];
  if (planejados) pontos.push(pT >= .85 ? `Frequência muito boa: ${feitos} de ${planejados} treinos.` : pT >= .6 ? `Fez ${feitos} de ${planejados} treinos. Vale ver o que atrapalhou os outros ${planejados - feitos}.` : `Fez só ${feitos} de ${planejados} treinos marcados. Talvez 5 dias por semana seja muito para a rotina atual.`);
  if (cargas.length) pontos.push(sobe ? `${sobe} de ${cargas.length} exercícios subiram de carga ou repetições.` : 'Nenhum exercício subiu de carga no mês. Rever descanso, sono e comida.');
  if (ritmo != null) pontos.push(`${ritmo < 0 ? 'Perdeu' : 'Ganhou'} ${nf(Math.abs(ritmo))} g por semana. ` + (!c.ganha ? 'A fase é de manutenção.' : ritmo < 200 ? 'Está abaixo do alvo de 200 a 500 g.' : ritmo <= 500 ? 'Dentro do alvo de 200 a 500 g.' : 'Acima do alvo de 200 a 500 g; no primeiro mês, parte é água.'));
  else pontos.push('Faltam pesagens para calcular o ritmo de ganho. Uma por semana basta.');
  if (pRef < 70) pontos.push(`Marcou ${pRef}% das refeições. Faltou comer ou só faltou marcar?`);
  if (creat < dias * .8) pontos.push(`Marcou creatina em ${creat} de ${dias} dias. O efeito depende de tomar todo dia.`);
  if (p.pectus) { const x = D.filter(d => d.x).length; pontos.push(`Fez a rotina de postura e respiração em ${x} de ${dias} dias.`); const fo = D.map(d => d.f).filter(Boolean), n = k => fo.filter(i => i === k).length; if (fo.length) pontos.push(`Fôlego depois do treino, em ${fo.length} registros: ${n(1)} normal, ${n(2)} com falta de ar que passou logo, ${n(3)} com falta de ar forte.`); if (!p.liberado) pontos.push('Ainda sem avaliação médica do pectus excavatum para treinar com carga alta.'); }
  const ativ = ATIV.find(a => a[0] === p.ativ);
  return { mes, vazio: !D.length && !series && !noMes.length && !vf, titulo: `Relatório de ${nomeMes(mes)}`, perfil: `${p.sexo === 'f' ? 'Mulher' : 'Homem'}, ${nf(p.idade)} anos, ${nf(p.alt)} cm. Meta: ${nf(p.meta, 1)} kg. Atividade: ${ativ[1].toLowerCase()}.${p.pectus ? ' Pectus excavatum.' : ''}`, periodo: `De ${br(de)} a ${br(ate)}, ${dias} ${dias === 1 ? 'dia' : 'dias'}.`,
    numeros: [{ nome: 'Peso', valor: PP.length ? nf(PP.at(-1).kg, 1) + ' kg' : '–', sub: difP == null ? 'sem comparação' : sg(difP, ' kg') + ' no período' }, { nome: 'Treinos', valor: `${feitos} de ${planejados}`, sub: `${nf(series)} séries feitas` }, { nome: 'Refeições', valor: pRef + '%', sub: `${refs} de ${6 * dias} marcadas` }, { nome: 'Creatina', valor: `${creat} de ${dias}`, sub: ag.length ? `água: ${nf(ag.reduce((a, b) => a + b, 0) / ag.length / 1000, 1)} L por dia` : 'dias marcados' }],
    cargas: cargas.slice(0, 9).map(x => [x.nome, `${nf(x.a, 1)} → ${nf(x.b, 1)}${x.u}`, x.b === x.a ? 'igual' : sg(x.b - x.a)]), medidas: (p.pectus ? [...med].sort((x, y) => /régua|Peito/.test(y[0]) - /régua|Peito/.test(x[0])) : med).slice(0, 7), pesos: PP.map(x => ({ n: diaN(x.d), d: br(x.d), kg: x.kg })),
    dieta: [['Meta por dia', nf(m.total[0]) + ' kcal'], ['Gasto estimado', nf(c.gasto) + ' kcal'], ['Proteína', nf(m.total[1]) + ' g'], ['Carboidrato', nf(m.total[2]) + ' g'], ['Gordura', nf(m.total[3]) + ' g']], pontos, fotos: vf && vi && vf !== vi ? [vi, vf] : [] };
}
const relTexto = d => [d.titulo, d.perfil, d.periodo, '', ...d.numeros.map(n => `${n.nome}: ${n.valor} (${n.sub})`), ...(d.cargas.length ? ['', 'Cargas'] : []), ...d.cargas.map(l => `${l[0]}: ${l[1]}`), ...(d.medidas.length ? ['', 'Medidas'] : []), ...d.medidas.map(l => `${l[0]}: ${l[1]}`), '', 'Dieta atual', ...d.dieta.map(l => `${l[0]}: ${l[1]}`), '', 'Pontos para conversar', ...d.pontos.map(x => '- ' + x)].join('\n');
T.relatorio = () => {
  const L = mesesPlano(); if (!L.includes(mesRel)) mesRel = mesPadrao();
  const d = relatorio(mesRel), lin = l => l.map(([a, b, z]) => `<div class="item"><span>${a}</span><b>${b}${z ? ` <i class="dif">${z}</i>` : ''}</b></div>`).join('');
  return `<header class="quadro">${topo('Resumo para enviar', `Relatório de <em>${MESES[+mesRel.slice(5) - 1]}</em>`, d.periodo)}
  <div class="dupla quatro">${d.numeros.map(n => `<div class="dado"><small>${n.nome}</small><b>${n.valor}</b><small>${n.sub}</small></div>`).join('')}</div>
  <div class="grade" style="text-align:left;margin-top:20px;grid-template-columns:minmax(0,1fr)"><div><label for="rm">Mês</label><select id="rm">${[...L].reverse().map(m => `<option value="${m}" ${m === mesRel ? 'selected' : ''}>${nomeMes(m)}</option>`).join('')}</select></div>${banco ? '' : '<div><label for="rn">Nome no PDF (opcional)</label><input id="rn" autocomplete="off" maxlength="60"></div>'}</div>
  ${d.vazio ? '<p class="alerta">Ainda não há anotações neste mês. Marque treinos, refeições e peso para o relatório ganhar vida.</p>' : ''}
  ${banco ? '' : `${d.fotos.length ? `<label class="compra" style="justify-content:center;border:0;margin-top:8px"><input type="checkbox" id="rf" ${comFotos ? 'checked' : ''}><span>Incluir fotos de antes e depois</span></label>` : ''}<button class="pri cta" data-a="pdf">Criar PDF${ico(I.seta)}</button>`}<div class="botoes" id="rlink" style="justify-content:center"><button data-a="reltexto">Copiar resumo</button></div></header>
  <section class="bloco vermelho"><h2>Pontos para conversar</h2><ul style="margin-top:12px">${d.pontos.map(x => `<li>${x}</li>`).join('')}</ul></section>
  <div class="cols"><section class="bloco"><h2 class="t3">Cargas no mês</h2>${lin(d.cargas) || '<p class="nota">Ainda não há dois treinos do mesmo exercício neste mês.</p>'}</section>
  <section class="bloco"><h2 class="t3">Medidas</h2>${lin(d.medidas) || '<p class="nota">Sem duas medições para comparar.</p>'}</section>
  <section class="bloco"><h2 class="t3">Dieta atual</h2>${lin(d.dieta)}</section></div>`;
};
async function criaPdf(bt) {
  const d = relatorio(mesRel); d.nome = $('rn')?.value.trim().slice(0, 60) || ''; bt.disabled = true;
  try {
    const f = []; if (comFotos) for (const [i, v] of d.fotos.entries()) { const u = v.p.f && await fotos.url(v.p.f); if (!u) continue; const im = new Image(); im.src = u; await im.decode(); f.push({ im, nome: (i ? 'Depois, ' : 'Antes, ') + br(v.d) }); }
    const nome = `relatorio-${mesRel}.pdf`, b = await Relatorio.pdf(d, f), arq = new File([b], nome, { type: 'application/pdf' }); if (!$('rlink')) return;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: nome, textContent: `Baixar PDF (${nf(b.size / 1024)} KB)`, className: 'baixar' }); $('rlink').replaceChildren(a);
    if (navigator.canShare?.({ files: [arq] })) { const c = Object.assign(document.createElement('button'), { textContent: 'Compartilhar' }); c.onclick = () => navigator.share({ files: [arq] }).catch(() => {}); $('rlink').append(c); }
  } catch { avisa('Não consegui criar o PDF. Tente sem as fotos ou use Copiar resumo.'); }
  bt.disabled = false;
}

const ATIV = [[1.2, 'Sedentário', 'Sem exercício. Ao começar os treinos deste plano, mude para Moderado.'], [1.375, 'Leve', 'Exercício 1 a 3 dias por semana. Com os 5 treinos deste plano, use Moderado.'], [1.55, 'Moderado', '1 treino por dia, 5 dias por semana'], [1.725, 'Intenso', '2 treinos por dia em 2 ou 3 dias da semana'], [1.9, 'Atleta', '2 treinos por dia, quase todo dia']];
const PADRAO = { sexo: 'm', idade: 25, alt: 172, peso: 65, meta: 72, ativ: 1.55 };
const DESLIZA = [['idade', 'Idade', 18, 80, 'anos'], ['alt', 'Altura', 140, 210, 'cm'], ['peso', 'Peso atual', 40, 150, 'kg'], ['meta', 'Peso desejado', 40, 150, 'kg']];
function calculadora(p, novo) {
  const kg = novo ? p.peso : pesoAtual(), c = novo ? contas(p) : contasHoje(), falta = p.meta - kg;
  return `<form class="quadro" data-f="perfil" novalidate>${topo('Visualizador 3D', 'Veja sua <em>transformação</em> em 3D', 'Cálculos com a fórmula Mifflin-St Jeor. Gire os bonecos com o dedo ou o mouse.')}
  ${palco(kg, p)}
  <div class="trio">${dado('fogo', 'Gasto/dia', nf(c.gasto), 'kcal', 'v-gasto')}${dado('alvo', 'Para meta', nf(c.alvo), 'kcal', 'v-alvo')}${dado('agenda', 'Tempo', falta > 0 ? '~' + meses(falta)[0] : '–', falta > 0 ? meses(falta)[1] : '', 'v-tempo')}</div>
  <fieldset class="campo"><legend class="rot">${ico(I.pessoa, 20)}Sexo biológico</legend><div class="ops" style="--n:2">${[['m', 'Masculino'], ['f', 'Feminino']].map(([v, n]) => `<label class="op"><input type="radio" name="sexo" id="p-sexo-${v}" value="${v}" ${p.sexo === v ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
  ${DESLIZA.map(([k, n, a, b, u]) => `<div class="campo ${k === 'meta' ? 'meta-peso' : ''}"><label class="rot" for="p-${k}">${k === 'peso' && !novo ? 'Peso no início' : n}<output id="o-${k}" for="p-${k}">${nf(p[k])} ${u}</output></label><input type="range" id="p-${k}" min="${a}" max="${b}" step="1" value="${p[k]}"></div>`).join('')}
  <fieldset class="campo ativ"><legend class="rot">${ico(I.pulso, 20)}Ritmo de atividade</legend><div class="ops" style="--n:5">${ATIV.map(([v, n]) => `<label class="op"><input type="radio" name="ativ" id="p-ativ-${v * 1000}" value="${v}" ${p.ativ === v ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div><p class="explica" id="v-ativ">${ATIV.find(a => a[0] === p.ativ)[2]}</p></fieldset>
  <p class="erro" id="p-erro" role="alert"></p>
  <button class="pri cta">${novo ? 'Montar meu plano' : 'Salvar mudanças'}${ico(I.seta)}</button>
  <p class="fim">Estimativa com erro de uns 10%. O resultado depende de comida, sono, genética e constância. Os bonecos são ilustração.</p></form>`;
}
function lePerfil() {
  const f = document.querySelector('form[data-f=perfil]'), v = k => +$('p-' + k).value, a = perfil();
  return { sexo: f.elements.sexo.value, idade: v('idade'), alt: v('alt'), peso: v('peso'), meta: v('meta'), ativ: +f.elements.ativ.value, ini: a?.ini || iso(), adj: a?.adj || 0, ...((a || window.PERFIL)?.pectus ? { pectus: true, liberado: !!a?.liberado } : {}), ...(a?.adjEm ? { adjEm: a.adjEm } : {}) };
}
// Move os bonecos e as contas enquanto a pessoa arrasta. O plano é para ganhar ou manter, então a meta nunca fica abaixo do peso.
function aoVivo() {
  if (+$('p-meta').value < +$('p-peso').value) $('p-meta').value = $('p-peso').value;
  const p = lePerfil(), pesou = !!perfil() && pesos().length > 0, kg = pesou ? pesoAtual() : p.peso, c = contas(p, kg, pesou && pesos().some(x => x.kg >= p.meta)), t = (i, s) => { $(i).textContent = s; }, un = (i, a, b) => { $(i).innerHTML = `${a} <i>${b}</i>`; };
  for (const [k, , , , u] of DESLIZA) t('o-' + k, `${nf(p[k])} ${u}`);
  t('v-em', emMeses(kg, p.meta)); t('v-peso', nf(kg, 1) + ' kg'); t('v-meta', nf(p.meta) + ' kg');
  t('v-imc', `${p.alt} cm, IMC ${nf(imc(kg, p.alt), 1)}`); t('v-imcm', `${p.alt} cm, IMC ${nf(imc(p.meta, p.alt), 1)}`);
  un('v-gasto', nf(c.gasto), 'kcal'); un('v-alvo', nf(c.alvo), 'kcal');
  if (p.meta > kg) un('v-tempo', '~' + meses(p.meta - kg)[0], meses(p.meta - kg)[1]); else un('v-tempo', '–', '');
  t('v-ativ', ATIV.find(a => a[0] === p.ativ)[2]); t('p-erro', erroPerfil(p));
  Bonecos.atualiza(...corposDe(kg, p));
}
T.inicio = () => calculadora({ ...PADRAO, ...window.PERFIL }, true) + `<p class="nota" style="text-align:center">${banco ? 'Seus dados ficam salvos só na sua conta.' : 'Seus dados ficam só neste aparelho e não são enviados a ninguém.'}</p>`;
T.perfil = () => {
  const p = perfil(), c = contasHoje(), obs = [p.adj ? `A meta inclui ${p.adj > 0 ? '+' : ''}${nf(p.adj)} kcal de ajuste pela balança.` : '', c.limitado ? `O cardápio vai de ${nf(KCAL_MIN)} a ${nf(KCAL_MAX)} kcal, então a meta foi limitada.` : ''].filter(Boolean).join(' ');
  return calculadora(p) + (obs ? `<section class="bloco vermelho"><p style="margin:0">${obs}</p></section>` : '') + `
  <section class="bloco"><h2>Foco no peitoral</h2><p>${p.pectus ? 'Ativo para pectus excavatum: treino com mais peito e costas, rotina de postura e fotos do peito na aba Vídeo.' : 'Tem pectus excavatum, o peito afundado no centro? Ative para adaptar o treino e acompanhar o peitoral nos vídeos.'}</p>${p.pectus ? `<label class="compra" style="border:0;margin-top:8px"><input type="checkbox" id="lib" ${p.liberado ? 'checked' : ''}><span class="lt">Já fui avaliado e liberado por um médico</span></label>` : ''}<div class="botoes"><button data-a="pectus">${p.pectus ? 'Desativar' : 'Ativar'}</button>${p.pectus ? '<a class="bt" href="#video">Ver peitoral</a>' : ''}</div></section>
  <section class="bloco vermelho"><h2>Relatório do mês</h2><p>Uma página com treinos, cargas, peso, medidas e dieta, pronta para enviar.</p><a class="pri cta" href="#relatorio">Abrir relatório${ico(I.seta)}</a></section>
  ${blocoLembretes()}
  <section class="bloco"><h2>Cópia de segurança</h2><p>${banco ? 'As anotações ficam na sua conta.' : 'As anotações ficam só neste aparelho e somem se você limpar os dados do navegador.'} Copie o texto e guarde numa nota para levar a outro lugar. O texto não leva as fotos dos vídeos.</p><div class="botoes"><button data-a="copiar">Copiar anotações</button>${banco ? '' : '<button data-a="baixar">Baixar cópia com fotos</button>'}</div>
  <label class="nota" for="bk" style="display:block;margin:18px 0 6px">Para restaurar, cole o texto aqui</label><textarea id="bk" spellcheck="false" autocomplete="off"></textarea><div class="botoes"><button data-a="restaurar">Restaurar</button>${banco ? '' : '<label class="bt">Restaurar de um arquivo<input type="file" id="bkf" accept=".json,application/json"></label>'}</div></section>
  <section class="bloco"><h2>Recomeçar</h2><p>Apaga perfil, cargas, água, refeições marcadas, pesos, medidas e fotos.</p><div class="botoes"><button data-a="zerar">Apagar tudo</button></div></section>`;
};

const atual = () => { const h = location.hash.slice(1); return T[h] && h !== 'inicio' ? h : 'hoje'; };
let anterior = '';
function tela() {
  if (!pronto) return;
  const tem = !!perfil(), v = tem ? atual() : 'inicio', foco = document.activeElement?.id, y = scrollY;
  const soltos = [...document.querySelectorAll('.bloco:not(.ex) details[open] summary')].map(x => x.textContent), abertos = [...document.querySelectorAll('.ex details[open]')].map(d => d.closest('.ex').dataset.ex);
  $('tela').innerHTML = T[v]();
  if ($('boneco')) { const p = perfil() || { ...PADRAO, ...window.PERFIL }; Bonecos.mostra($('boneco'), ...corposDe(perfil() ? pesoAtual() : p.peso, p)); }
  $('abas').hidden = !tem;
  $('abas').innerHTML = ABAS.map(([id, n, i]) => `<a href="#${id}" ${id === (v === 'relatorio' ? 'perfil' : v) ? 'aria-current="page"' : ''}>${ico(I[i])}${n}</a>`).join('');
  if (v !== anterior) { scrollTo(0, 0); if (anterior) $('tela').focus({ preventScroll: true }); }
  else { abertos.forEach(x => document.querySelector(`[data-ex="${x}"] details`)?.setAttribute('open', '')); for (const x of document.querySelectorAll('.bloco:not(.ex) summary')) if (soltos.includes(x.textContent)) x.parentElement.open = true; scrollTo(0, y); if (foco) $(foco)?.focus({ preventScroll: true }); }
  anterior = v;
  if (v === 'video') { poeFotos(); preparaMontagem(); } else mont = null;
  ro.disconnect(); if ($('graf')) { ro.observe($('graf')); grafico(); }
}
const ro = new ResizeObserver(() => grafico());

// ------------------------------------------------------------- avisos e cronômetro
let tAviso, desfaz;
function avisa(texto, volta) {
  clearTimeout(tAviso); desfaz = volta; $('aviso').textContent = texto;
  if (volta) $('aviso').insertAdjacentHTML('beforeend', '<button data-a="desfazer">Desfazer</button>');
  tAviso = setTimeout(() => { $('aviso').textContent = ''; }, volta ? 7000 : 4500);
}
let fim = 0, tic = null, som = null;
function descanso(seg) {
  try { som ||= new (window.AudioContext || window.webkitAudioContext)(); som.resume(); } catch {}
  fim = Date.now() + seg * 1000; $('timer').className = ''; $('timer').hidden = false; $('tnome').textContent = 'Descanso';
  guardaFim(fim); acende(true); clearInterval(tic); tic = setInterval(passo, 250); passo();
}
// O descanso continua se a página recarregar, e a tela fica acesa para o aviso poder tocar.
const guardaFim = v => { try { v ? localStorage.setItem('treino:descanso', v) : localStorage.removeItem('treino:descanso'); } catch {} };
let trava = null;
async function acende(sim) { try { if (!sim) { const t = trava; trava = null; await t?.release(); } else if (!trava || trava.released) trava = await navigator.wakeLock?.request('screen'); } catch { trava = null; } }
function retoma() { let v = 0; try { v = +localStorage.getItem('treino:descanso'); } catch {} if (v > Date.now() - 20000 && v < Date.now() + 36e5) { fim = v; $('timer').className = ''; $('timer').hidden = false; $('tnome').textContent = 'Descanso'; acende(true); tic = setInterval(passo, 250); passo(); } }
function passo() {
  const s = Math.ceil((fim - Date.now()) / 1000);
  if (s > 0) { $('tvalor').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); return; }
  if (!$('timer').className) {
    $('timer').className = 'fim'; $('tnome').textContent = 'Próxima série'; $('tvalor').textContent = 'Já!';
    try { navigator.vibrate?.([200, 100, 200]); [0, .25].forEach(t => { const o = som.createOscillator(), g = som.createGain(); o.frequency.value = 880; g.gain.value = .2; o.connect(g).connect(som.destination); o.start(som.currentTime + t); o.stop(som.currentTime + t + .15); }); } catch {}
  }
  if (s < -20) para();
}
const para = () => { clearInterval(tic); $('timer').hidden = true; guardaFim(0); acende(false); };

// ------------------------------------------------------------- ações
const exDe = el => { const id = el.closest('.ex').dataset.ex; return Object.values(treinos()).flatMap(t => t.lista).find(e => e.id === id); };
function salvaSerie(linha, alterna) {
  const e = exDe(linha), i = +linha.dataset.i, k = $(`kg-${e.id}-${i}`), r = $(`rp-${e.id}-${i}`), bt = linha.querySelector('button');
  let ok = bt.getAttribute('aria-pressed') === 'true';
  if (alterna) { ok = !ok; if (ok) { if (k && !k.value && k.dataset.p) k.value = nf(k.dataset.p, 2); if (!r.value) r.value = r.dataset.p; } }
  const h = historico(e).filter(x => x.d !== iso()), hoje = historico(e).find(x => x.d === iso()), s = hoje ? [...hoje.s] : [];
  const kg = k ? num(k.value) : null, rp = num(r.value);
  while (s.length < i) s.push({});
  s[i] = { kg: kg == null ? null : limita(kg, 0, 999), r: rp == null ? null : limita(Math.round(rp), 0, 999), ok };
  while (s.length && !s.at(-1).ok && s.at(-1).kg == null && s.at(-1).r == null) s.pop();
  if (s.length) h.push({ d: iso(), s });
  grava(chaveEx(e), h.length ? { h: h.slice(-80) } : null);
  bt.setAttribute('aria-pressed', ok);
  if (alterna) ok ? descanso(e.desc) : para();
}
const mudaDia = f => { const k = 'dia-' + iso(), d = { ...doDia() }; f(d); grava(k, Object.keys(d).length ? d : null); };
let certeza = 0;
const A = {
  dia: b => { dia = +b.dataset.d; tela(); document.querySelector(`.semana [data-d="${dia}"]`)?.focus({ preventScroll: true }); },
  irdia: b => { dia = +b.dataset.d; location.hash = 'treino'; },
  serie: b => salvaSerie(b.closest('.serie'), true),
  mais: () => descanso(Math.max(0, Math.ceil((fim - Date.now()) / 1000)) + 15),
  parar: para,
  comi: b => { const id = b.dataset.r; mudaDia(d => { const m = comidas(d); d.m = m.includes(id) ? m.filter(x => x !== id) : [...m, id]; if (!d.m.length) delete d.m; }); tela(); document.querySelector(`[data-r="${id}"]`)?.focus({ preventScroll: true }); },
  bebi: b => { mudaDia(d => { d.a = limita((num(d.a) || 0) + +b.dataset.q, 0, 10000); if (!d.a) delete d.a; }); tela(); },
  postura: () => { mudaDia(d => { if (d.x) delete d.x; else d.x = 1; }); tela(); },
  pectus: () => {
    const a = perfil(), n = { ...a }; if (a.pectus) { delete n.pectus; delete n.liberado; } else n.pectus = true;
    grava('perfil', n); tela(); avisa(n.pectus ? 'Foco no peitoral ativado. O treino já mudou.' : 'Foco no peitoral desativado.', () => grava('perfil', a));
  },
  folego: b => { const n = +b.dataset.n; mudaDia(d => { if (d.f === n) delete d.f; else d.f = n; }); tela(); },
  liberado: () => { const a = perfil(); grava('perfil', { ...a, liberado: true }); tela(); avisa('Anotado.', () => grava('perfil', a)); },
  creatina: () => { mudaDia(d => { if (d.c) delete d.c; else d.c = 1; }); tela(); },
  concluir: () => {
    const em = feitosSemana().get(dia);
    if (em) { const d = { ...doDia(em) }, r = feitosDe(d).filter(x => x !== dia); if (r.length) d.t = r; else delete d.t; grava('dia-' + em, Object.keys(d).length ? d : null); }
    else mudaDia(d => { d.t = [...feitosDe(d), dia]; });
    tela(); if (!em) { para(); avisa(`Treino de ${DIAL[dia].toLowerCase()} concluído e salvo.`); }
  },
  troca: b => { const t = { ...S.trocas }, k = 'ex-' + b.dataset.x; if (t[k]) delete t[k]; else t[k] = 1; grava('trocas', Object.keys(t).length ? t : null); tela(); },
  ajusta: b => { const antes = perfil(); grava('perfil', { ...antes, adj: (antes.adj || 0) + +b.dataset.k, adjEm: iso() }); tela(); avisa('Dieta ajustada.', () => grava('perfil', antes)); },
  apaga: b => { const k = 'peso-' + b.dataset.d, v = S[k]; grava(k, null); tela(); avisa('Peso apagado.', () => grava(k, v)); },
  agenda: () => {
    const l = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([Agenda.ics(eventos())], { type: 'text/calendar;charset=utf-8' })), download: 'lembretes-treino.ics' });
    l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); avisa('Arquivo criado. Abra-o para adicionar ao calendário.');
  },
  pdf: b => criaPdf(b),
  reltexto: async () => { try { await navigator.clipboard.writeText(relTexto(relatorio(mesRel))); avisa('Resumo copiado.'); } catch { avisa('Este navegador não deixou copiar.'); } },
  vcancela: () => { fechaVideo(); tela(); },
  vsalva: () => salvaVideo(),
  vtoca: () => tocaMontagem(),
  vexporta: b => exportaMontagem(b),
  vapaga: b => { const k = 'video-' + b.dataset.d, v = S[k]; grava(k, null); tela(); limpaFotos(Object.values(v.p || {})); avisa('Semana apagada.', () => grava(k, v)); },
  baixar: async () => {
    const f = {}; try { for (const id of emUso()) { const b = id && await fotos.le(id); if (b) f[id] = await new Promise(r => { const l = new FileReader(); l.onload = () => r(l.result); l.readAsDataURL(b); }); } } catch {}
    const l = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify({ anotacoes: S, fotos: f })], { type: 'application/json' })), download: `treino-copia-${iso()}.json` });
    l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); avisa('Cópia criada. Guarde o arquivo num lugar seguro.');
  },
  desfazer: () => { desfaz?.(); $('aviso').textContent = ''; tela(); },
  copiar: async () => { const t = JSON.stringify(S); try { await navigator.clipboard.writeText(t); avisa('Anotações copiadas.'); } catch { $('bk').value = t; $('bk').select(); avisa('Copie o texto selecionado no campo abaixo.'); } },
  restaurar: () => { let n; try { n = limpa(JSON.parse($('bk').value)); } catch {}
    if (!n || !perfilOk(n.perfil)) return avisa('Esse texto não é uma cópia válida. Nada foi alterado.');
    const antes = S; troca(n); avisa('Anotações restauradas.', () => troca(antes)); },
  zerar: b => { if (Date.now() - certeza > 6000) { certeza = Date.now(); b.textContent = 'Toque de novo para apagar'; return; } certeza = 0; const antes = S, ids = [...emUso()]; fechaVideo(); troca({}); limpaFotos(ids); avisa('Tudo apagado.', () => troca(antes)); },
};
async function restauraArquivo(arq) {
  let j; try { j = JSON.parse(await arq.text()); } catch {}
  const n = limpa(j?.anotacoes); if (!perfilOk(n.perfil)) return avisa('Esse arquivo não é uma cópia válida. Nada foi alterado.');
  try { for (const [id, u] of Object.entries(j.fotos || {})) if (idFoto(id) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u)) await fotos.guarda(id, await (await fetch(u)).blob()); }
  catch { return avisa('Não consegui guardar as fotos. Libere espaço e tente de novo.'); }
  const antes = S; troca(n); avisa('Cópia restaurada.', () => troca(antes));
}
function troca(novo) { const velho = S; S = {}; for (const k of new Set([...Object.keys(velho), ...Object.keys(novo)])) grava(k, novo[k] || null); tela(); }
const FAIXA = { idade: [18, 80, 'A idade precisa ficar entre 18 e 80 anos.'], alt: [130, 220, 'Digite a altura em centímetros, entre 130 e 220.'], peso: [35, 200, 'O peso precisa ficar entre 35 e 200 kg.'], meta: [35, 200, 'O peso desejado precisa ficar entre 35 e 200 kg.'] };
function erroPerfil(p) {
  for (const k in FAIXA) { const [a, b, t] = FAIXA[k]; if (typeof p[k] !== 'number' || !(p[k] >= a && p[k] <= b)) return t; }
  if (p.meta < p.peso) return 'Este plano é para ganhar ou manter peso. Para emagrecer, procure um nutricionista.';
  if (imc(p.meta, p.alt) > 30) return 'O peso desejado passa do IMC 30. Escolha uma meta menor.';
  return '';
}
const perfilOk = p => !!p && !erroPerfil(p) && ATIV.some(a => a[0] === p.ativ) && /^\d{4}-\d\d-\d\d$/.test(p.ini) && (p.adj == null || typeof p.adj === 'number');

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b); });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'vfile') { if (el.files[0]) analisa(el.files[0]); }
  else if (el.id === 'bkf') { if (el.files[0]) restauraArquivo(el.files[0]); el.value = ''; }
  else if (el.dataset.vm && V?.fase === 'revisa') { V.mom[el.dataset.vm] = +el.value; V.achou[el.dataset.vm] = true; V.avisos = V.avisos.filter(t => el.dataset.vm !== 'l' || !t.startsWith('Não achei você de lado')); const eu = vez, dg = guardaDigitado(); V.fase = 'mede'; V.pct = 0; avisa('Medindo de novo…'); remede(eu).then(() => dg()).catch(() => { if (eu === vez) { fechaVideo(); tela(); avisa('Algo deu errado ao ler o vídeo. Tente de novo.'); } }); }
  else if (el.dataset.lb) { const k = el.dataset.lb, s = { ...S.lembretes }, c = lembretes()[k]; s[k] = { ...c, ...(el.type === 'checkbox' ? { on: el.checked } : el.type === 'time' ? { h: el.value || c.h } : { d: +el.value }) }; grava('lembretes', s); tela(); }
  else if (el.id === 'rm') { mesRel = el.value; tela(); }
  else if (el.id === 'rf') comFotos = el.checked;
  else if (el.id === 'lib') { grava('perfil', { ...perfil(), liberado: el.checked }); tela(); }
  else if (el.id === 'rv') { relevo = el.checked; tela(); }
  else if (el.name === 'vistap') { vistaP = el.value; tela(); }
  else if (el.name === 'vista') { vista = el.value; tela(); }
  else if (el.dataset.par) { par[+el.dataset.par] = el.value; tela(); }
  else if (el.closest('.serie')) salvaSerie(el.closest('.serie'));
  else if (el.dataset.t) { const t = { ...S.trocas }; if (el.value === el.dataset.t.split('-')[1]) delete t[el.dataset.t]; else t[el.dataset.t] = el.value; grava('trocas', Object.keys(t).length ? t : null); tela(); }
  else if (el.dataset.c) { const sem = segunda(), ok = S.compras?.sem === sem && Array.isArray(S.compras.ok) ? S.compras.ok : []; grava('compras', { sem, ok: el.checked ? [...ok, el.dataset.c] : ok.filter(x => x !== el.dataset.c) }); }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.dataset.f === 'peso') {
    const v = num($('w').value); if (v == null || v < 35 || v > 200) return avisa('Digite um peso entre 35 e 200 kg.');
    grava('peso-' + iso(), { kg: Math.round(v * 10) / 10 }); $('w').value = ''; $('w').blur(); tela(); avisa('Peso salvo.');
  } else {
    const a = perfil(), p = lePerfil();
    const erro = erroPerfil(p); $('p-erro').textContent = erro; if (erro) return;
    // O ajuste da balança corrigia o gasto antigo; se o gasto muda, ele não vale mais.
    const zera = p.adj && ['ativ', 'peso', 'alt', 'sexo'].some(k => a[k] !== p[k]); if (zera) { p.adj = 0; delete p.adjEm; }
    grava('perfil', p); navigator.storage?.persist?.().catch(() => {}); if (!a) location.hash = 'hoje'; tela(); avisa(!a ? 'Plano pronto.' : zera ? 'Perfil salvo. O ajuste antigo da balança foi zerado.' : 'Perfil salvo.');
  }
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.closest('form[data-f=perfil]')) aoVivo();
  else if ('vx' in el.dataset) el.previousElementSibling.style.setProperty('--x', el.value + '%');
  else if (el.dataset.vm && el.dataset.vm !== 'o') previa(el.dataset.vm, +el.value);
});
// Ajustar uma foto redesenha a revisão: guarda o que já foi digitado na fita e no peso.
function guardaDigitado() { const v = [...fita().map(f => 'fi-' + f[0]), 'vkg'].map(i => [i, $(i)?.value || '']); return () => v.forEach(([i, t]) => { if ($(i)) $(i).value = t; }); }
addEventListener('hashchange', tela);
// Virou o dia com a página aberta: mostra o dia novo.
let hojeAberto = iso();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('timer').hidden) acende(true); if (!document.hidden && iso() !== hojeAberto) { hojeAberto = iso(); dia = agora().getDay(); tela(); } });

if (window.claude?.use) {
  window.claude.hot?.snapshot?.(() => ({ dia, bk: $('bk')?.value || '' }));
  window.claude.hot?.ready?.(d => { if (d?.dia != null) { dia = d.dia; tela(); } if (d?.bk && $('bk')) $('bk').value = d.bk; });
  retoma();
  abreBanco().catch(() => { if (!pronto) $('tela').innerHTML = '<p class="espera">Não consegui abrir suas anotações. Recarregue a página.</p>'; });
} else {
  abreLocal(); retoma();
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
