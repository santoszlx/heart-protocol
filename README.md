# heart.protocol

Uma pequena experiência interativa: uma tela de abertura em estética de terminal
e, após o clique, um coração formado por centenas de "I love you" desenhados em
HTML5 Canvas 2D.

## Rodando

Site estático, sem build e sem dependências. Basta servir a pasta:

```bash
python -m http.server 5173
```

E abrir <http://localhost:5173>.

## Como funciona

Tudo vive em três arquivos:

| Arquivo | Responsabilidade |
| --- | --- |
| `index.html` | O canvas e o painel do terminal da abertura |
| `style.css` | Estética do terminal, botão `DECRYPT MESSAGE`, transição de saída |
| `script.js` | Geometria, layout, animação e renderização do coração |

O `script.js` está dividido em seções numeradas: geometria do coração → sprites
offscreen → layout/responsividade → construção das partículas → sequência da
intro → mouse → loop de render → resize.

### Forma do coração

A silhueta vem da equação paramétrica clássica:

```
x = 16 sin³(t)
y = 13 cos(t) − 5 cos(2t) − 2 cos(3t) − cos(4t)
```

O preenchimento **não** é aleatório. A curva é projetada para coordenadas de
tela e varrida linha a linha; para cada linha as interseções com o contorno são
pareadas em spans, e cada span recebe textos com espaçamento uniforme,
centralizados. Isso mantém os textos organizados e faz o contorno emergir
naturalmente. Linhas estreitas demais para uma frase inteira (a ponta inferior,
o topo de cada lóbulo) recebem um único texto reduzido para caber, de modo que a
silhueta afunila em vez de terminar reta.

### Notas de performance

O loop foi construído em torno de duas restrições do Canvas 2D:

- **`shadowBlur` + `fillText` por partícula é caro.** Cada texto tem escala
  própria variando por frame, o que invalida o cache de glifos do navegador.
  Em vez disso, os textos são pré-renderizados uma vez por combinação
  (cor × nível de glow) — 15 bitmaps no total — e o loop só faz `drawImage`.
- **Gradiente radial em tela cheia custa 5–33 ms por preenchimento**, conforme a
  resolução. O brilho de fundo é renderizado uma vez a ¼ de resolução e
  reescalado; num gradiente suave a diferença é invisível e sai ~25× mais barato.

Durante a intro o fundo é estático, então nenhum frame é renderizado até o
clique. O `devicePixelRatio` é limitado a 1,5 acima de ~4,5 M pixels, já que
fill rate é o gargalo em telas grandes.

Medido na animação real: frame médio de 5,7 ms, p95 de 6,9 ms, pior frame de
9,9 ms — cerca de 3× de folga sobre o orçamento de 16,7 ms para 60 FPS.

## Treino e dieta (`/treino/`)

Um segundo site, independente do coração, na pasta `treino/`: treino do dia com
séries, cargas e cronômetro de descanso, seis refeições em gramas com troca de
alimentos, lista de compras e gráfico de peso. Também é estático e sem build:
com o servidor acima ligado, abra <http://localhost:5173/treino/>.

| Arquivo | Responsabilidade |
| --- | --- |
| `treino/dados.js` | Exercícios, alimentos, refeições e as contas de calorias |
| `treino/app.js` | Telas, anotações e cronômetro |
| `treino/bonecos.js` | Bonecos 3D em WebGL, sem biblioteca |
| `treino/medidor.js` | Lê o vídeo da semana e estima as medidas |
| `treino/agenda.js` | Lembretes em `.ics` e links do Google Agenda |
| `treino/relatorio.js` | Relatório do mês em PDF, gerado no navegador |
| `treino/visao/` | MediaPipe Tasks Vision 0.10.21 e modelos (Apache 2.0) |
| `treino/app.css` | Visual preto e vermelho |
| `treino/sw.js` | Abre da cópia guardada, com ou sem internet |

Perfil, cargas e pesos ficam só no `localStorage` do aparelho, e as fotos dos
vídeos no IndexedDB; nada disso vai para o repositório nem para um servidor. Em **Perfil** dá para copiar as
anotações e restaurar em outro aparelho.

**Ao mudar qualquer arquivo de `treino/`, troque o número de `CACHE` em
`treino/sw.js`.** Sem isso, quem já abriu o site continua na versão antiga.

O `id` de cada exercício em `dados.js` é a chave do histórico de cargas: ao
renomear um exercício, mude só o `nome`.

### Vídeo da semana

O vídeo é processado no navegador e descartado; ficam só três fotos alinhadas e
as medidas. A altura do perfil é a régua, e a margem é de uns 2 cm. Não atualize
o MediaPipe em `treino/visao/` sem conferir: versões mais novas enviam
estatísticas de uso ao Google, e a 0.10.21 não envia.

### Foco no peitoral

Opção do Perfil para quem tem pectus excavatum. Muda o treino (`TREINOS_PEITO`),
liga uma rotina diária de postura e tira do vídeo fotos do peito de perto, na
mesma escala toda semana. O vídeo não mede a profundidade do osso: ela é anotada
com régua. O site não faz diagnóstico e pede avaliação médica antes de carga alta.
