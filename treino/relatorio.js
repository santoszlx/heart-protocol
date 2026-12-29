// Desenha o relatório do mês numa folha A4 e gera o PDF aqui mesmo, sem biblioteca e sem servidor.
'use strict';
const Relatorio = (() => {
  const W = 1240, H = 1754, M = 76, ESC = 4 / 3, F = 'Inter,system-ui,sans-serif', TINTA = '#1a1012', CINZA = '#6a5d60', LINHA = '#ddd3d5', VERM = '#c8000a';
  function folha(d, fotos = []) {
    const c = document.createElement('canvas'); c.width = W * ESC; c.height = H * ESC;
    const x = c.getContext('2d'); x.scale(ESC, ESC); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = VERM; x.fillRect(0, 0, W, 16);
    const t = (s, X, Y, tam = 22, peso = 400, cor = TINTA, al = 'left') => { x.font = `${peso} ${tam}px ${F}`; x.fillStyle = cor; x.textAlign = al; x.fillText(s, X, Y); };
    const cabe = (s, larg, tam, peso) => { x.font = `${peso} ${tam}px ${F}`; if (x.measureText(s).width <= larg) return s; while (s.length > 1 && x.measureText(s + '…').width > larg) s = s.slice(0, -1); return s + '…'; };
    const quebra = (s, X, Y, larg, tam = 22, alt = 32) => { x.font = `400 ${tam}px ${F}`; let l = ''; for (const p of s.split(' ')) { if (l && x.measureText(l + ' ' + p).width > larg) { t(l, X, Y, tam); Y += alt; l = p; } else l = l ? l + ' ' + p : p; } t(l, X, Y, tam); return Y + alt; };
    const risco = (X, Y, larg, cor = LINHA, alt = 1.5) => { x.fillStyle = cor; x.fillRect(X, Y, larg, alt); };
    let y = 96; t(d.titulo, M, y, 50, 700); y += 44;
    if (d.nome) { t(cabe(d.nome, W - 2 * M, 26, 600), M, y, 26, 600); y += 36; }
    t(d.perfil, M, y, 22, 400, CINZA); y += 32; t(d.periodo, M, y, 22, 400, CINZA); y += 40;
    // quatro números
    const cx = (W - 2 * M - 3 * 20) / 4;
    d.numeros.forEach((n, i) => { const X = M + i * (cx + 20); x.fillStyle = '#f8f3f3'; x.fillRect(X, y, cx, 142); x.fillStyle = VERM; x.fillRect(X, y, cx, 5); t(n.nome, X + 18, y + 40, 19, 400, CINZA); t(cabe(n.valor, cx - 30, 36, 700), X + 18, y + 86, 36, 700); t(cabe(n.sub, cx - 30, 19, 400), X + 18, y + 120, 19, 400, CINZA); });
    y += 196;
    // duas colunas
    const col = (W - 2 * M - 56) / 2, X2 = M + col + 56;
    const tabela = (tit, linhas, X, Y, vazio) => { t(tit, X, Y, 27, 700); Y += 16; risco(X, Y, col, TINTA, 3); Y += 34;
      if (!linhas.length) return quebra(vazio, X, Y, col, 20, 28) + 24;
      for (const [a, b, z] of linhas) { t(b, X + col - (z ? 112 : 0), Y, 20, 600, TINTA, 'right'); if (z) t(z, X + col, Y, 20, 600, VERM, 'right'); x.font = `600 20px ${F}`; const lb = x.measureText(b).width; t(cabe(a, col - lb - (z ? 112 : 0) - 16, 20, 400), X, Y, 20); risco(X, Y + 13, col); Y += 41; }
      return Y + 24; };
    let y1 = tabela('Cargas no mês', d.cargas, M, y, 'Ainda não há dois treinos do mesmo exercício neste mês.');
    let y2 = y; t('Peso', X2, y2, 27, 700); risco(X2, y2 + 16, col, TINTA, 3); y2 = grafico(d.pesos, X2, y2 + 38, col, 190) + 40;
    y2 = tabela('Medidas', d.medidas, X2, y2, 'Sem duas medições para comparar.');
    // a dieta entra na coluna que estiver mais curta
    if (y1 <= y2) y1 = tabela('Dieta atual', d.dieta, M, y1 + 14, ''); else y2 = tabela('Dieta atual', d.dieta, X2, y2 + 14, '');
    y = Math.max(y1, y2) + 14;
    // pontos para conversar, ao lado das fotos se houver
    const larg = fotos.length ? W - 2 * M - 420 : W - 2 * M, y0 = y;
    t('Pontos para conversar', M, y, 27, 700); risco(M, y + 16, larg, TINTA, 3); y += 52;
    for (const p of d.pontos) { x.fillStyle = VERM; x.fillRect(M, y - 13, 9, 9); y = quebra(p, M + 26, y, larg - 26, 21, 30) + 10; }
    if (fotos.length) { const h = Math.min(330, H - 120 - y0), l = h * 9 / 16; fotos.forEach((f, i) => { const X = W - M - (fotos.length - i) * (l + 14) + 14; x.drawImage(f.im, X, y0 - 22, l, h); t(f.nome, X, y0 + h + 4, 18, 400, CINZA); }); }
    risco(M, H - 86, W - 2 * M); t('Dados anotados pela própria pessoa. Medidas por vídeo têm margem de uns 2 cm.', M, H - 56, 17, 400, CINZA); t('Não substitui avaliação de nutricionista, médico ou profissional de educação física.', M, H - 32, 17, 400, CINZA);
    c.altura = y; return c;

    function grafico(P, X, Y, larg2, alt) {
      if (!P.length) { t('Nenhuma pesagem neste mês.', X, Y + 24, 20); return Y + 40; }
      const ks = P.map(p => p.kg), lo = Math.min(...ks) - .5, hi = Math.max(...ks) + .5, px = i => X + 56 + (P.length < 2 ? .5 : (P[i].n - P[0].n) / (P.at(-1).n - P[0].n)) * (larg2 - 90), py = k => Y + 26 + (hi - k) / (hi - lo) * (alt - 56);
      [lo + .5, hi - .5].forEach((k, i, a) => { if (i && a[0] === k) return; risco(X + 50, py(k), larg2 - 50); t(k.toLocaleString('pt-BR', { maximumFractionDigits: 1 }), X, py(k) + 6, 18, 400, CINZA); });
      x.strokeStyle = VERM; x.lineWidth = 3; x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](px(i), py(p.kg))); x.stroke();
      P.forEach((p, i) => { x.fillStyle = VERM; x.beginPath(); x.arc(px(i), py(p.kg), 6, 0, 7); x.fill(); });
      t(P[0].d, px(0), Y + alt, 18, 400, CINZA, 'center'); if (P.length > 1) t(P.at(-1).d, px(P.length - 1), Y + alt, 18, 400, CINZA, 'center');
      return Y + alt;
    }
  }
  async function pdf(d, fotos) {
    try { await Promise.all([400, 600, 700].map(p => document.fonts.load(`${p} 20px Inter`))); } catch {}
    const c = folha(d, fotos), jpg = new Uint8Array(await (await new Promise(r => c.toBlob(r, 'image/jpeg', .9))).arrayBuffer());
    const cod = new TextEncoder(), partes = [], pos = []; let n = 0;
    const poe = b => { const u = typeof b === 'string' ? cod.encode(b) : b; partes.push(u); n += u.length; }, obj = (i, ...b) => { pos[i] = n; poe(`${i} 0 obj\n`); b.forEach(poe); poe('\nendobj\n'); };
    const hex = 'FEFF' + [...d.titulo].map(ch => ch.charCodeAt().toString(16).padStart(4, '0')).join(''), desenho = 'q 595.28 0 0 841.89 0 0 cm /I Do Q';
    poe('%PDF-1.4\n%'); poe(new Uint8Array([226, 227, 207, 211, 10]));
    obj(1, '<</Type/Catalog/Pages 2 0 R/Lang(pt-BR)>>'); obj(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
    obj(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>');
    obj(4, `<</Type/XObject/Subtype/Image/Width ${c.width}/Height ${c.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`, jpg, '\nendstream');
    obj(5, `<</Length ${desenho.length}>>\nstream\n${desenho}\nendstream`); obj(6, `<</Title<${hex}>>>`);
    const xref = n; poe(`xref\n0 7\n0000000000 65535 f \n${[1, 2, 3, 4, 5, 6].map(i => String(pos[i]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size 7/Root 1 0 R/Info 6 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(partes, { type: 'application/pdf' });
  }
  return { folha, pdf };
})();
