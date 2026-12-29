// Dois bonecos 3D em WebGL puro, sem biblioteca: "você agora" e "sua meta".
// A largura do corpo segue o IMC. É uma ilustração, não uma previsão.
'use strict';
const Bonecos = (() => {
  const VOLTAS = 26;
  const tela = document.createElement('canvas');
  tela.className = 'bonecos'; tela.setAttribute('role', 'img');
  tela.setAttribute('aria-label', 'Dois bonecos 3D: seu corpo agora e na meta. Arraste para girar.');
  let gl = null, prog, U = {}, corpos = [null, null], medidas = '', giro = 0, extra = 0, quadro = 0, visivel = false, arrasta = null;
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');

  // ----------------------------------------------------------- malha
  // Cada peça é uma pilha de anéis [y, raioX, raioZ, centroX, centroZ].
  function peca(M, aneis, quina = 2, marca = 0) {
    const base = M.p.length / 3, n = aneis.length, P = [], N = [], ex = 2 / quina;
    const pot = v => Math.sign(v) * Math.abs(v) ** ex;
    for (const [y, rx, rz, cx = 0, cz = 0] of aneis) for (let i = 0; i < VOLTAS; i++) {
      const a = i / VOLTAS * Math.PI * 2;
      P.push([cx + rx * pot(Math.cos(a)), y, cz + rz * pot(Math.sin(a))]); N.push([0, 0, 0]);
    }
    const tri = (a, b, c) => {
      const [A, B, C] = [P[a], P[b], P[c]], u = B.map((v, k) => v - A[k]), w = C.map((v, k) => v - A[k]);
      const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const k of [a, b, c]) f.forEach((v, j) => { N[k][j] += v; });
      M.i.push(base + a, base + b, base + c);
    };
    for (let r = 0; r < n - 1; r++) for (let i = 0; i < VOLTAS; i++) {
      const a = r * VOLTAS + i, b = r * VOLTAS + (i + 1) % VOLTAS, c = a + VOLTAS, d = b + VOLTAS;
      tri(a, b, c); tri(b, d, c);
    }
    P.forEach((v, k) => { const t = Math.hypot(...N[k]) || 1; M.p.push(...v); M.n.push(...N[k].map(x => x / t)); M.m.push(marca); });
  }
  // De cima para baixo, com pontas fechadas e arredondadas.
  function tubo(M, pts, quina, marca) {
    const [a, b] = [pts[0], pts.at(-1)], ponta = (q, s) => [.35, .7, .92].map((k, j) => [q[0] + s * [.9, .6, .28][j] * Math.min(q[1], q[2]) * .8, q[1] * k, q[2] * k, q[3], q[4]]);
    const fecho = (q, s) => [q[0] + s * Math.min(q[1], q[2]) * .8, 1e-4, 1e-4, q[3], q[4]];
    peca(M, [fecho(a, 1), ...ponta(a, 1), ...pts, ...ponta(b, -1).reverse(), fecho(b, -1)], quina, marca);
  }
  function bola(M, x, y, z, rx, ry, rz) {
    const R = []; for (let k = 0; k <= 14; k++) { const a = k / 14 * Math.PI; R.push([y + ry * Math.cos(a), Math.max(1e-4, rx * Math.sin(a)), Math.max(1e-4, rz * Math.sin(a)), x, z]); }
    peca(M, R);
  }
  function traco(M, x, y, z, larg, alt) { peca(M, [[y + alt, 1e-4, 1e-4, x, z], [y + alt, larg, .006, x, z], [y - alt, larg, .006, x, z], [y - alt, 1e-4, 1e-4, x, z]], 8, 1); }

  function corpo({ imc, sexo, treinado }) {
    const M = { p: [], n: [], m: [], i: [] }, f = (Math.min(38, Math.max(15, imc)) / 21.5) ** .85, fem = sexo === 'f';
    const om = (fem ? .9 : 1) * (treinado ? 1.05 : 1), qd = fem ? 1.12 : 1, mus = f * (treinado ? 1.06 : 1), cint = fem ? .9 : 1;
    const S = f ** .6 * om;
    bola(M, 0, .855, 0, .115, .135, .122);
    tubo(M, [[.73, .052 * mus, .054 * mus], [.67, .062 * mus, .058 * mus]]);
    // tronco, mais largo em cima
    tubo(M, [[.655, .175 * S, .075 * f], [.6, .205 * S, .1 * f], [.5, .2 * S, .112 * f], [.38, .168 * f ** .8 * cint, .1 * f], [.27, .145 * f * cint, .092 * f], [.2, .143 * f * cint, .09 * f]], 3);
    tubo(M, [[.165, .143 * f * cint, .09 * f], [.08, .16 * f ** .8 * qd, .1 * f], [.0, .15 * f ** .8 * qd, .095 * f]], 2.6);
    for (const l of [-1, 1]) {
      const ox = .238 * S;
      bola(M, l * ox, .605, 0, .068 * mus, .075 * mus ** .5, .07 * mus);
      tubo(M, [[.58, .055 * mus, .058 * mus, l * (ox + .012)], [.46, .058 * mus, .064 * mus, l * (ox + .024)], [.33, .043 * mus, .046 * mus, l * (ox + .036)]]);
      tubo(M, [[.285, .044 * mus, .046 * mus, l * (ox + .04)], [.2, .046 * mus, .046 * mus, l * (ox + .046), .01], [.06, .029 * f ** .5, .03 * f ** .5, l * (ox + .052), .03]]);
      bola(M, l * (ox + .054), -.02, .038, .03, .055, .036);
      const px = .088 * qd * f ** .55;
      tubo(M, [[-.05, .083 * mus, .092 * mus, l * px], [-.2, .08 * mus, .09 * mus, l * px], [-.4, .056 * mus, .06 * mus, l * px]]);
      tubo(M, [[-.475, .052 * mus, .056 * mus, l * px], [-.6, .056 * mus, .064 * mus, l * px, -.014], [-.88, .032 * f ** .5, .036 * f ** .5, l * px, -.008]]);
      peca(M, [[-.925, 1e-4, 1e-4, l * px, .04], [-.93, .03, .05, l * px, .035], [-.955, .043, .085, l * px, .045], [-.985, .046, .095, l * px, .05], [-.985, 1e-4, 1e-4, l * px, .05]], 2.6);
    }
    // traços claros do peito e do abdômen
    const zf = .098 * f + .012;
    traco(M, 0, .345, zf - .004, .0035, .115);
    traco(M, 0, .54, .112 * f + .006, .11 * S, .0035);
    [.4, .345, .29].forEach(y => traco(M, 0, y, zf - .002, .052, .0035));
    return M;
  }

  // ----------------------------------------------------------- WebGL
  const VS = `attribute vec3 p,n;attribute float m;uniform float ry,inf,asp,esc,chapa;varying vec3 vn;varying float vm;
  void main(){vec3 q=(p+n*inf)*esc;q.y+=(esc-1.)*.0;float c=cos(ry),s=sin(ry);vec3 r=vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z);vn=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);vm=m;float w=6.-r.z;gl_Position=vec4(r.x*5.5/asp,r.y*5.5,chapa>.5?0.:-r.z*.5*w,w);}`;
  const FS = `precision mediump float;varying vec3 vn;varying float vm;uniform vec3 cor;uniform float luz,alfa;
  void main(){if(alfa>0.){gl_FragColor=vec4(vec3(1.,.02,.02)*alfa,alfa);return;}
  vec3 n=normalize(vn);float d=max(dot(n,normalize(vec3(-.5,.55,.75))),0.),b=pow(1.-max(n.z,0.),2.5),e=pow(max(dot(n,normalize(vec3(-.3,.45,.95))),0.),22.);
  vec3 c=cor*(.2+.95*d)+cor*b*.45*luz+vec3(1.,.75,.72)*e*.28*luz;gl_FragColor=vec4(mix(c,vec3(1.,.72,.7)*(.45+.5*luz),vm*.85),1.);}`;
  function inicia() {
    gl = tela.getContext('webgl', { antialias: true, alpha: true });
    if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    ['p', 'n', 'm'].forEach((a, i) => gl.bindAttribLocation(prog, i, a)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    ['ry', 'inf', 'asp', 'esc', 'chapa', 'cor', 'luz', 'alfa'].forEach(u => { U[u] = gl.getUniformLocation(prog, u); });
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  }
  function envia(k, m) {
    const c = corpos[k] ||= { p: gl.createBuffer(), n: gl.createBuffer(), m: gl.createBuffer(), i: gl.createBuffer() }, M = corpo(m);
    for (const a of ['p', 'n', 'm']) { gl.bindBuffer(gl.ARRAY_BUFFER, c[a]); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(M[a]), gl.DYNAMIC_DRAW); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, c.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(M.i), gl.DYNAMIC_DRAW);
    c.total = M.i.length; c.esc = .9 + .1 * Math.min(1, Math.max(0, (m.alt - 140) / 70));
  }
  function desenha(agora) {
    quadro = 0;
    if (!gl || !tela.isConnected || gl.isContextLost()) return;
    const r = Math.min(2, devicePixelRatio || 1), w = Math.round(tela.clientWidth * r), h = Math.round(tela.clientHeight * r);
    if (!w || !h) return;
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    if (!arrasta) extra *= calmo.matches ? 1 : .985;
    giro = (calmo.matches ? .35 : Math.sin(agora / 1900) * .55) + extra;
    gl.clearColor(0, 0, 0, 0); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    corpos.forEach((c, k) => {
      if (!c) return;
      const meia = Math.floor(w / 2); gl.viewport(k * meia, 0, meia, h);
      gl.uniform1f(U.asp, meia / h); gl.uniform1f(U.ry, giro); gl.uniform1f(U.esc, c.esc);
      ['p', 'n', 'm'].forEach((a, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, c[a]); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, a === 'm' ? 1 : 3, gl.FLOAT, false, 0, 0); });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, c.i);
      const pinta = () => gl.drawElements(gl.TRIANGLES, c.total, gl.UNSIGNED_SHORT, 0);
      // brilho: cascas cada vez menores, cada pixel pintado uma vez por casca
      gl.uniform1f(U.chapa, 1);
      for (let j = 11; j > 0; j--) { gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(U.inf, (j / 11) ** 1.3 * .12); gl.uniform1f(U.alfa, k ? .05 : .018); pinta(); }
      gl.clear(gl.DEPTH_BUFFER_BIT); gl.uniform1f(U.chapa, 0); gl.uniform1f(U.inf, 0); gl.uniform1f(U.alfa, 0);
      gl.uniform3fv(U.cor, k ? [1, .03, .03] : [.5, .13, .14]); gl.uniform1f(U.luz, k ? 1 : .55); pinta();
    });
    if (visivel && !document.hidden && !calmo.matches) pede();
  }
  const pede = () => { quadro ||= requestAnimationFrame(desenha); };
  const olho = new IntersectionObserver(e => { visivel = e.at(-1).isIntersecting; if (visivel) pede(); });
  document.addEventListener('visibilitychange', pede);
  addEventListener('resize', pede);
  tela.addEventListener('pointerdown', e => { arrasta = { x: e.clientX, g: extra }; tela.setPointerCapture(e.pointerId); });
  tela.addEventListener('pointermove', e => { if (arrasta) { extra = arrasta.g + (e.clientX - arrasta.x) * .012; pede(); } });
  for (const t of ['pointerup', 'pointercancel']) tela.addEventListener(t, () => { arrasta = null; pede(); });
  tela.addEventListener('webglcontextlost', e => e.preventDefault());
  tela.addEventListener('webglcontextrestored', () => { corpos = [null, null]; const m = medidas; medidas = ''; if (inicia() && m) atualiza(...JSON.parse(m)); });

  function atualiza(agora, meta) {
    const nova = JSON.stringify([agora, meta]);
    if (!gl || nova === medidas) return;
    medidas = nova; envia(0, agora); envia(1, { ...meta, treinado: meta.imc > agora.imc }); pede();
  }
  // Um só canvas para o site todo: trocar de tela apenas muda onde ele fica.
  function mostra(lugar, agora, meta) {
    if (!gl && !inicia()) { lugar.textContent = 'Este navegador não mostra os bonecos em 3D.'; return; }
    lugar.append(tela); olho.observe(tela); atualiza(agora, meta); pede();
  }
  return { mostra, atualiza };
})();
