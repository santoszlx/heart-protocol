// Lê o vídeo da semana e mede o corpo, tudo neste aparelho: o vídeo não é enviado a lugar nenhum.
// 1) pontos do corpo em ~30 quadros para achar frente, lado e costas; 2) silhueta dos escolhidos;
// 3) a altura informada no perfil converte pixels em centímetros.
'use strict';
const Medidor = (() => {
  const BASE = new URL('visao/', document.baseURI).href;
  const PESADOS = [['vision_wasm_internal.wasm', 9574032], ['pose.task', 5777746], ['silhueta.tflite', 249537]];
  const N = 512; // lado do recorte usado na silhueta
  let carga = null;

  // --------------------------------------------------------- carregar
  async function baixa(aviso) {
    const total = PESADOS.reduce((a, p) => a + p[1], 0), bufs = {}; let ja = 0;
    for (const [nome] of PESADOS) {
      const r = await fetch(BASE + nome); if (!r.ok) throw new Error('medidor');
      const leitor = r.body.getReader(), partes = [];
      for (;;) { const { done, value } = await leitor.read(); if (done) break; partes.push(value); ja += value.length; aviso(Math.min(1, ja / total)); }
      const b = new Uint8Array(partes.reduce((a, p) => a + p.length, 0)); let i = 0; for (const p of partes) { b.set(p, i); i += p.length; }
      bufs[nome] = b;
    }
    return bufs;
  }
  const carregar = (aviso = () => {}) => (carga ||= (async () => {
    const [V, b] = await Promise.all([import(BASE + 'vision_bundle.mjs'), baixa(aviso)]);
    const arq = { wasmLoaderPath: BASE + 'vision_wasm_internal.js', wasmBinaryPath: BASE + 'vision_wasm_internal.wasm' };
    const op = nome => ({ baseOptions: { modelAssetBuffer: b[nome], delegate: 'CPU' }, runningMode: 'IMAGE' });
    const pose = await V.PoseLandmarker.createFromOptions(arq, { ...op('pose.task'), numPoses: 1 });
    const sil = await V.ImageSegmenter.createFromOptions(arq, { ...op('silhueta.tflite'), outputConfidenceMasks: true, outputCategoryMask: false });
    return { pose, sil };
  })().catch(e => { carga = null; throw e; }));

  // --------------------------------------------------------- vídeo
  const espera = (alvo, ev, ms) => new Promise((ok, erro) => {
    const fim = f => () => { clearTimeout(t); alvo.removeEventListener(ev, a); alvo.removeEventListener('error', b); f(); };
    const a = fim(ok), b = fim(() => erro(new Error('video'))), t = setTimeout(b, ms);
    alvo.addEventListener(ev, a); alvo.addEventListener('error', b);
  });
  async function abrir(arquivo) {
    const v = document.createElement('video'), url = URL.createObjectURL(arquivo);
    Object.assign(v, { muted: true, playsInline: true, preload: 'auto' });
    const fechar = () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); };
    try {
      const meta = espera(v, 'loadeddata', 20000); v.src = url; v.load(); await meta;
      // O iPhone só entrega imagens de um vídeo que já tocou uma vez.
      try { await v.play(); v.pause(); } catch {}
      if (!Number.isFinite(v.duration)) { const p = espera(v, 'seeked', 8000); v.currentTime = 1e7; await p; }
      const dur = Number.isFinite(v.duration) ? v.duration : v.currentTime;
      if (!v.videoWidth || !(dur > 0)) throw new Error('video');
      return { v, dur, fechar };
    } catch (e) { fechar(); throw new Error('video'); }
  }
  async function quadro({ v, dur }, t) {
    t = Math.min(Math.max(0, t), Math.max(0, dur - .05));
    if (Math.abs(v.currentTime - t) > .002) { const p = espera(v, 'seeked', 8000); v.currentTime = t; await p; await new Promise(r => setTimeout(r, 20)); }
    const e = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * e); c.height = Math.round(v.videoHeight * e);
    c.getContext('2d', { willReadFrequently: true }).drawImage(v, 0, 0, c.width, c.height);
    return c;
  }

  // --------------------------------------------------------- corpo
  const media = (a, b) => (a + b) / 2;
  function pontos(M, c) {
    const l = M.pose.detect(c).landmarks[0]; if (!l) return null;
    const p = l.map(q => ({ x: q.x * c.width, y: q.y * c.height, v: q.visibility ?? 1 }));
    const pe = Math.max(p[27].y, p[28].y, p[31].y, p[32].y), corpo = pe - p[0].y;
    const inteiro = p[0].y > c.height * .02 && pe < c.height * .995 && Math.max(p[27].v, p[28].v) > .4 && corpo > c.height * .3;
    return { p, corpo, inteiro, giro: (p[11].x - p[12].x) / corpo };
  }
  function silhueta(M, c, { p, corpo }) {
    const lado = corpo * 1.42, cx = (p[11].x + p[12].x + p[23].x + p[24].x) / 4, cy = p[0].y + corpo / 2 - corpo * .045;
    const k = document.createElement('canvas'); k.width = k.height = N;
    const x = k.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#888'; x.fillRect(0, 0, N, N);
    x.drawImage(c, cx - lado / 2, cy - lado / 2, lado, lado, 0, 0, N, N);
    const r = M.sil.segment(k), m = r.confidenceMasks.at(-1), a = Float32Array.from(m.getAsFloat32Array()); r.close?.();
    const e = N / lado, q = p.map(i => ({ x: (i.x - cx) * e + N / 2, y: (i.y - cy) * e + N / 2 }));
    const em = (X, Y) => (X < 0 || Y < 0 || X >= N || Y >= N ? 0 : a[(Y | 0) * N + (X | 0)]);
    // topo da cabeça e sola do pé
    const hx = media(q[7].x, q[8].x); let topo = q[0].y; while (topo > 0 && em(hx, topo - 1) > .5) topo--;
    const desce = i => { let y = q[i].y; while (y < N - 1 && em(q[i].x, y + 1) > .5) y++; return y; };
    const base = Math.max(desce(27), desce(28), desce(29), desce(30));
    // largura contínua que passa por x0 na linha y, com borda interpolada; tolera falhas de até 3 px
    const corrida = (x0, y) => {
      if (em(x0, y) <= .5) return null;
      const borda = s => { let i = x0 | 0, ult = i; for (let falha = 0; falha <= 3 && i > 0 && i < N - 1;) { i += s; if (em(i, y) > .5) { ult = i; falha = 0; } else falha++; } const d = em(ult, y), f = em(ult + s, y); return ult + s * (d - f > 0 ? (d - .5) / (d - f) : 0); };
      const e0 = borda(-1), e1 = borda(1); return { e0, e1, w: e1 - e0 };
    };
    return { q, v: p.map(i => i.v), topo, base, alt: base - topo, corrida, e, cx, cy };
  }
  const mediana = v => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : null; };
  function frente(s, altura) {
    const { q, corrida } = s, cm = altura / s.alt, sy = media(q[11].y, q[12].y), hy = media(q[23].y, q[24].y), ky = media(q[25].y, q[26].y), tr = hy - sy;
    const eixo = y => { const k = (y - sy) / tr; return media(q[11].x, q[12].x) * (1 - k) + media(q[23].x, q[24].x) * k; };
    const linha = (y, x = eixo(y)) => mediana([-2, -1, 0, 1, 2].map(d => corrida(x, y + d)?.w ?? NaN));
    const faixa = (a, b) => { const o = []; for (let y = a; y <= b; y++) { const w = linha(y); if (w) o.push([y, w]); } return o; };
    const om = Math.max(0, ...faixa(sy - .02 * tr, sy + .14 * tr).map(i => i[1])) || null;
    const ci = faixa(sy + .5 * tr, hy - .05 * tr).sort((a, b) => a[1] - b[1])[0];
    const qu = Math.max(0, ...faixa(hy - .08 * tr, hy + .22 * tr).map(i => i[1])) || null;
    const cy = hy + .4 * (ky - hy), perna = [[23, 25, 24, 26], [24, 26, 23, 25]].map(([a, b, c, d]) => {
      const x = q[a].x + .4 * (q[b].x - q[a].x), o = q[c].x + .4 * (q[d].x - q[c].x), r = corrida(x, cy); return r && !(o > r.e0 && o < r.e1) ? linha(cy, x) : NaN; });
    const colado = !om || !ci || ci[1] > .88 * om;
    return { colado, om: om && om * cm, ci: colado ? null : ci[1] * cm, yc: colado ? null : (ci[0] - s.topo) / s.alt, qu: colado || !qu || qu > 1.1 * om ? null : qu * cm, co: (x => x && x * cm)(mediana(perna)) };
  }
  function fundo(s, altura, yc) {
    const { q, corrida } = s, y = s.topo + yc * s.alt, x = media(media(q[11].x, q[12].x), media(q[23].x, q[24].x));
    const w = mediana([-2, -1, 0, 1, 2].map(d => corrida(x, y + d)?.w ?? NaN)); return w && w * altura / s.alt;
  }
  // De lado: quanto a cabeça avança sobre o ombro. A espessura do tórax não entra: errou até 4 cm nos testes.
  function perfilLateral(s, altura) {
    const { q, v } = s, cm = altura / s.alt, [o, m] = v[7] + v[11] >= v[8] + v[12] ? [7, 11] : [8, 12], dir = Math.sign(q[0].x - media(q[7].x, q[8].x)) || 1;
    return (q[o].x - q[m].x) * dir * cm;
  }
  const volta = (l, f) => { const a = l / 2, b = f / 2, h = ((a - b) / (a + b)) ** 2; return Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))); };

  // --------------------------------------------------------- escolher momentos
  function escolhe(L) {
    const ok = L.filter(i => i.inteiro), max = Math.max(0, ...ok.map(i => Math.abs(i.giro))); if (!max) return {};
    const larga = ok.filter(i => Math.abs(i.giro) > .78 * max), de = (s, l = larga) => l.filter(i => Math.sign(i.giro) === s).sort((a, b) => Math.abs(b.giro) - Math.abs(a.giro))[0];
    // De frente, o ombro esquerdo aparece à direita da imagem. Se isso não ajudar, vale a ordem do vídeo.
    let f = de(1), c = de(-1);
    if (!f) { f = larga[0]; c = null; }
    // De lado: o meio do trecho em que os ombros ficam sobrepostos, de preferência depois da frente.
    const trechos = []; let aberto = null;
    for (const i of ok) { if (Math.abs(i.giro) < .45 * max) { if (!aberto) trechos.push(aberto = []); aberto.push(i); } else aberto = null; }
    const inteiroT = trechos.filter(s => s.some(i => Math.abs(i.giro) < .25 * max)), s = inteiroT.find(x => x[0].t > f.t) || inteiroT[0];
    const l = s && { t: media(s[0].t, s.at(-1).t) };
    if (!c && l) c = larga.filter(i => i.t > l.t).sort((x, y) => Math.abs(y.giro) - Math.abs(x.giro))[0];
    // 45 graus: entre a frente e o lado, quando os ombros parecem ter uns 70% da largura.
    const entre = f && l ? ok.filter(i => (i.t - f.t) * (i.t - l.t) <= 0) : [], q45 = i => Math.abs(Math.abs(i.giro) - .7 * max);
    const o = entre.filter(i => q45(i) < .2 * max).sort((x, y) => q45(x) - q45(y))[0];
    return { f: f?.t, l: l?.t, c: c?.t, o: o?.t };
  }
  async function procurar(filme, aviso = () => {}) {
    const M = await carregar(), fim = Math.min(filme.dur, 60), n = Math.round(Math.min(36, Math.max(14, fim * 3))), L = [];
    for (let i = 0; i < n; i++) {
      const t = fim * (i + .5) / n, r = pontos(M, await quadro(filme, t));
      if (r) L.push({ t, giro: r.giro, inteiro: r.inteiro });
      aviso((i + 1) / n); await new Promise(r2 => setTimeout(r2));
    }
    return { ...escolhe(L), vistos: L.length, inteiros: L.filter(i => i.inteiro).length, total: n };
  }

  // Recorte 540x960 com a pessoa sempre no mesmo tamanho e lugar, para as semanas ficarem alinhadas.
  function recorta(c, s) {
    const k = document.createElement('canvas'), W = 540, H = 960; k.width = W; k.height = H;
    const x = k.getContext('2d'); x.fillStyle = '#141316'; x.fillRect(0, 0, W, H);
    if (s) { const e = H * .88 / s.alt * s.e, ox = s.cx, oy = s.cy + (s.topo - N / 2) / s.e; x.drawImage(c, W / 2 - ox * e, H * .06 - oy * e, c.width * e, c.height * e); }
    else { const e = Math.min(W / c.width, H / c.height); x.drawImage(c, (W - c.width * e) / 2, (H - c.height * e) / 2, c.width * e, c.height * e); }
    return k;
  }
  // Peito de perto, tirado do vídeo na resolução original: do queixo ao umbigo, sempre na mesma escala.
  function recortaPeito({ v }, c, s) {
    const k = document.createElement('canvas'), L = 720, z = v.videoWidth / c.width, corpo = s.alt / s.e * z; k.width = k.height = L;
    const lado = .34 * corpo, X = i => (s.cx + (s.q[i].x - N / 2) / s.e) * z, Y = i => (s.cy + (s.q[i].y - N / 2) / s.e) * z;
    const x = k.getContext('2d'), e = L / lado; x.fillStyle = '#141316'; x.fillRect(0, 0, L, L);
    const x0 = media(X(11), X(12)) - lado / 2, y0 = media(Y(11), Y(12)) - .045 * corpo; x.drawImage(v, -x0 * e, -y0 * e, v.videoWidth * e, v.videoHeight * e);
    return k;
  }
  // Mede com os momentos escolhidos. Usa 5 quadros vizinhos de cada um e fica com a mediana.
  async function medir(filme, mom, altura, aviso = () => {}, ladoCerto = true, peito = false) {
    const M = await carregar(), fotos = {}, F = [], P = [], T = []; let feito = 0; const passos = ['f', 'l', 'c'].filter(k => mom[k] != null).length * 5;
    for (const lado of ['f', 'l', 'c']) {
      if (mom[lado] == null) continue;
      const vis = []; let ref = null;
      for (const d of [0, -.08, .08, -.16, .16]) {
        const c = await quadro(filme, mom[lado] + d), r = pontos(M, c); aviso(++feito / passos);
        if (d === 0) { ref = r; const s = r && silhueta(M, c, r); fotos[lado] = recorta(c, s); if (peito && s && lado !== 'c') fotos['p' + lado] = recortaPeito(filme, c, s); }
        if (lado === 'c' || !r?.inteiro || !ref || Math.abs(Math.abs(r.giro) - Math.abs(ref.giro)) > .03) continue;
        vis.push(silhueta(M, c, r));
      }
      if (lado === 'f') F.push(...vis.map(s => frente(s, altura)));
      if (lado === 'l' && ladoCerto) { const yc = mediana(F.map(i => i.yc ?? NaN)); if (yc) P.push(...vis.map(s => fundo(s, altura, yc))); if (peito) T.push(...vis.map(s => perfilLateral(s, altura))); }
    }
    if (peito && mom.o != null) { const c = await quadro(filme, mom.o), r = pontos(M, c); if (r) fotos.po = recortaPeito(filme, c, silhueta(M, c, r)); }
    const r1 = v => v == null ? null : Math.round(v * 10) / 10, md = k => mediana(F.map(i => i[k] ?? NaN)), ci = md('ci'), pr = mediana(P.map(v => v ?? NaN));
    return { fotos, colado: F.length > 0 && F.filter(i => i.colado).length > F.length / 2, semCorpo: !F.length,
      m: { om: r1(md('om')), cl: r1(ci), cv: ci && pr && pr > .4 * ci && pr < 1.25 * ci ? r1(volta(ci, pr)) : null, qu: r1(md('qu')), co: r1(md('co')), ...(peito ? { cf: r1(mediana(T)) } : {}) } };
  }
  return { carregar, abrir, quadro, procurar, medir, recorta };
})();
