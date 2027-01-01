# Arquitetura

Monorepo com npm workspaces, TypeScript de ponta a ponta.

| Pasta | Papel |
|---|---|
| `packages/shared` | Contrato entre cliente e servidor: tipos, esquemas zod e constantes. |
| `apps/server` | Fastify + Socket.IO. Autoridade sobre salas, tempo, palavras e pontos. |
| `apps/web` | React + Vite, mobile first. Só exibe e envia intenções. |

## Camadas do servidor

- `core/`: salas, jogadores, reconexão e temporizadores. Não conhece nenhum jogo.
- `games/<id>/`: regras de um jogo, implementando `GameModule` (`core/game.ts`). Não conhece sockets, relógio nem banco.
- `persistence/`: portas em `types.ts`, com `memory/` (padrão) e `postgres/` (com `DATABASE_URL`).
- `transport/`: HTTP e Socket.IO; valida entradas com zod e chama o `core`.

Dependências apontam para dentro: `transport → core ← games`. Detalhes são injetados em `src/app.ts`.

## Regras do Rabisco

- Turno: **escolha** (30 s, 3 palavras: fácil, média, difícil; `pick` marca e `choose` confirma; no fim do tempo vale a marcada ou uma sorteada) → **desenho** (60, 90 ou 120 s) → **revelação** (20 s; o anfitrião pode encurtar com `next`).
- Palpite certo vale `arred(base × (0,5 + 0,5 × tempo restante ÷ tempo total))`, com base 100, 200 ou 300.
- **Individual** (mín. 2): em cada rodada todos desenham uma vez. O turno acaba quando todos os adivinhadores conectados acertam. O desenhista ganha `arred(base × 0,5 × acertos ÷ adivinhadores)` ao fim do turno.
- **Equipes** (mín. 2 em cada): as equipes alternam; só a de quem desenha dá palpites, a outra assiste. O primeiro acerto encerra o turno e os pontos vão para a equipe (e aparecem no jogador que acertou). Cada rodada tem `2 × tamanho da maior equipe` turnos; a equipe menor repete desenhistas.
- Em equipes, se uma equipe ficar com menos de 2 jogadores por saída definitiva (queda de conexão não conta), a partida termina com o placar atual: não haveria quem adivinhasse.
- Comparação ignora acentos, caixa, hífens, pontuação e espaços repetidos. Todo palpite que entregaria a palavra devolve "quase" só para quem palpitou e não aparece para os outros: erros de digitação (1 a cada 4 letras, até 3), letras invertidas, plural, diminutivo e parte de uma expressão.
- A palavra só vai ao desenhista até a revelação; nem quem acertou a recebe.
- `theme` filtra as palavras por `Word.category`. Todo tema em `THEMES` precisa das três dificuldades.
- O desenhista tem `LATE_START_SECONDS` para o primeiro traço (`startBy`); depois, `latePenalty` tira pontos dele e, em equipes, da equipe. O tempo sem conexão não conta.
- Quem entra no meio já pode adivinhar e desenha a partir da próxima rodada.
- Desenhista ausente por 10 s perde a vez. Palavras não se repetem na partida enquanto houver inéditas.

## Regras do Stop

- Rodada: **letra** (4 s) → **escrita** (60, 90 ou 120 s) → **parada** (até 5 s, só se alguém pedir STOP) → **conferência** (20 s por categoria) → **placar** (20 s; na última rodada vai direto ao pódio).
- STOP exige todas as categorias com a letra certa. Letras não se repetem na partida.
- Cada tecla envia `fill`; o servidor só reenvia a visão quando muda o número de categorias preenchidas. Respostas alheias só saem do servidor na conferência da sua categoria.
- Votação: votam os conectados, menos o autor. Anula com `piso(votantes ÷ 2) + 1` votos contra; empate e abstenção mantêm a palavra. A contestação para o relógio; a votação fecha quando todos votam (ou no `closeVote` do anfitrião) e o resultado fica congelado. Fechada a última, o relógio volta com o que restava, no mínimo 8 s.
- `pause` (anfitrião) tira o prazo da conferência; o `next` seguinte fecha a categoria.
- O anfitrião encurta a conferência e o placar com `next`, mas nunca com votação aberta, nem na pausa.
- Pontos: 15 (única válida na categoria), 10 (diferente), 5 (repetida, ignorando acentos, caixa e pontuação). Resposta anulada não conta como repetida.
- Quem entra durante a escrita já joga; depois dela, espera a próxima letra.

## Regras do Impostor

- Rodada: **carta** (`secret`, até 30 s ou todos os conectados com `seen`) → **dicas** (`clues`, 30 s por pessoa, 1 ou 2 voltas) → **discussão** (60 s, com `pause`) → **votação** (sem prazo) → **última chance** (20 s, só se o impostor é pego) → **resultado** (20 s).
- Toda ação leva `stepId`, que muda a cada etapa e a cada vez de falar.
- A palavra só vai aos inocentes até o resultado; as visões do impostor e dos inocentes só diferem em `role` e `word`. Na tela, os dois só aparecem com a carta aberta.
- É pego quem é o mais votado sozinho. Pontos em `IMPOSTOR_POINTS`.
- Impostor sorteado entre os conectados, sem rodízio. Sortido sorteia o tema e depois a palavra; palavras não se repetem enquanto houver inéditas.
- Saída do impostor, ou menos de 3 participantes na rodada, antes do fim da votação: outra carta, na mesma rodada. Depois dela, vale o resultado.
- Quem está sem conexão perde a vez de falar e não é esperado; com todos fora do ar, o jogo espera.
- O palpite final aceita erro de digitação (1 letra, ou 1 a cada 5), a não ser que forme outra palavra do banco.

## Regras do Desenho sem fio

- Rodada: **criação** (`phrase` 60 s, depois `drawing` e `describing` alternados) → para cada caderno, **apresentação** (`showing`, uma página por `next`), **votação** (`voting`) e **resultado** (`tally`). Da apresentação em diante não há prazo.
- A roda (`seats`) é sorteada por rodada e não muda: o caderno `i`, na página `p`, está com `seats[(i + p) % n]`. Quem sai mantém o lugar, com páginas em branco. São `min(8, n)` páginas.
- Cada tecla envia `write` e cada traço envia `draw`: no fim do prazo o servidor já tem tudo. Só `ready` reenvia a visão.
- Os traços nunca vão na visão, que leva só uma chave (`drawingKey`). Eles chegam pelo evento `page`, antes da visão que os mostra, e só a quem pode vê-los; `syncFor` os repete na reconexão.
- Votam os conectados que tenham página votável no caderno. Se ninguém tiver, vai direto ao resultado.
- Com menos de 3 na criação a partida termina; na apresentação, bastam 2.
- Folha e estojo são os do Rabisco (`rabisco/drawing/`, `Toolbar`).

## Regras da Memória

- `turn` (tempo configurável por tentativa) → par: nova tentativa da mesma pessoa; erro: `reveal` (2 s) e vez do próximo. O último par também passa por `reveal` antes do fim. `stepId` muda a cada tentativa.
- A visão é igual para todos, e carta fechada vai com `figure: null`. O aparelho baixa todas as imagens da categoria no início, para o tráfego não contar o que há na mesa.
- `players` fica na ordem de jogar. Quem sai é marcado com `gone` e continua na lista, para guardar os pares e a posição; volta a jogar se entrar com o mesmo nome.
- Quem cai na própria vez tem até o fim do prazo para voltar; depois é pulado enquanto estiver sem conexão. Com todos fora do ar não há prazo.
- Nova figura: um `.webp` de 174 x 188 em `memoria/cards/<categoria>`, o nome na categoria em `MEMORIA_FIGURES` e em `FIGURE_NAMES`. Nova categoria: outra chave em `MEMORIA_FIGURES`, com pelo menos `MAX_PAIRS` figuras; a escolha aparece sozinha.

## Regras do Mico

- Rodada: `deal` (6 s, pares da distribuição à vista) → `turn` (15 s) → `drawn` (2 s, carta puxada em destaque) → ... → `result` (`breakSeconds`, ou `next` do anfitrião). `stepId` muda a cada etapa.
- `pause` (anfitrião) para o relógio em qualquer etapa; ao retomar, vale o tempo que faltava. Na pausa dá para embaralhar, mas não para puxar.
- Cada visão leva só a própria mão; das outras, a quantidade. A figura de `lastDraw` só vai aos dois envolvidos, a não ser que tenha formado par.
- Carta nova entra num lugar sorteado da mão: no fim, todos saberiam qual é.
- Par é baixado na hora, então quem sobra sozinho com cartas só pode ter o Mico. Tamanho do baralho em `micoPairsFor`; pontos, dados ao se salvar, em `MICO_POINTS`.
- Quem está na vez sem conexão tem 4 s para voltar antes de o jogo puxar. Com todos fora do ar não há prazo, e a etapa recomeça quando alguém volta.
- Quem sai é marcado com `gone`, como na Memória, e as cartas são repartidas a partir do próximo da ordem. Com menos de dois restantes com cartas, a rodada acaba e quem saiu é o `loser`.

## Salas e reconexão

- A sala nasce sem jogo (`gameId: null`). Fora de partida, o anfitrião escolhe e troca o jogo com `room:configure`; sem `settings`, voltam as últimas regras usadas nele.
- Dá para entrar a qualquer momento. O que acontece com quem chega no meio é regra de cada jogo (evento `join`).
- Queda de conexão não tira ninguém na hora: o aparelho retoma o lugar com um token secreto. Fora de partida, a ausência por 5 min remove o jogador.
- Quem perdeu o token recupera o lugar entrando com o mesmo nome, se o dono anterior estiver desconectado. É uma escolha de conveniência para uso em família: não há senha.
- Anfitrião ausente por 20 s passa a função ao conectado mais antigo. Sala sem ninguém conectado por 10 min é apagada.

## Latência e justiça

1. Traços vão em lotes de 33 ms, com coordenadas inteiras e compactas, por WebSocket sem compressão. O servidor repassa na hora.
2. Cada lote leva o horário do servidor e todos o exibem em `at + 100 ms`, com relógio sincronizado. Uma rede oscilante não dá vantagem a ninguém dentro dessa folga; lote atrasado é exibido imediatamente.
3. O servidor mede a latência de cada jogador e a desconta do horário do palpite (até 250 ms). O valor nunca vem do cliente.
4. A pontuação depende do tempo e não da ordem de chegada, então milissegundos valem no máximo um ou dois pontos.

## Adicionar um jogo

1. Contrato em `packages/shared/src/games/<id>.ts`.
2. Regras em `apps/server/src/games/<id>/` e registro em `apps/server/src/games/index.ts`.
3. Telas em `apps/web/src/games/<id>/` e registro em `apps/web/src/games/registry.tsx`. Cronômetro, placar, pódio e opções prontos em `games/common/`.

## Histórico e banco

- `Room.finish` salva o resultado de toda partida que termina com pelo menos duas pessoas. Salas e partidas em andamento nunca vão ao banco.
- Com `DATABASE_URL` (ambiente ou `.env` na raiz), usa Postgres; sem, memória. As tabelas `matches` e `match_players` são criadas no início. O servidor espera até 15 s pelo banco e, se ele não responder, não abre.
- Banco fora do ar durante o jogo não interrompe a partida: o resultado se perde e o erro vai para o console.
- `persistence/winners.ts` decide quem venceu, igual para os dois bancos. No Postgres a decisão é gravada junto com `name_key`, a chave que junta as grafias do mesmo nome.
- `GET /api/history` alimenta a tela `/historico`: últimas 30 partidas e um resumo por pessoa e jogo, sem códigos de sala nem ids de jogadores. No fim da partida, `games/common/Finished.tsx` abre a mesma tela por cima do pódio, sem sair da sala.
- As palavras continuam no código (`persistence/seed`), mesmo com Postgres.

**Outro banco:** implemente `Persistence`, crie-o em `persistence/index.ts` e rode a suíte de contrato contra ele.
