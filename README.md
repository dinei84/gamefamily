# GameFamily

Jogos para a família: um computador da casa serve os jogos e cada pessoa participa pelo celular, no navegador, sem instalar nada. Já tem seis: o **Rabisco**, em que um desenha e os outros adivinham; o **Stop**, a adedonha de sempre sem papel nem caneta; o **Impostor**, em que todos sabem a palavra, menos um; o **Desenho sem fio**, o telefone sem fio com desenhos; a **Memória**, o jogo de achar os pares; e o **Mico**, em que ninguém quer terminar com a carta sem par.

## Começar

1. **Baixe o projeto.** No GitHub, clique em **Code > Download ZIP** e extraia. No Windows: botão direito no arquivo > **Extrair tudo**.
2. **Instale o Node.js**, versão LTS, em <https://nodejs.org>. É gratuito; aceite as opções padrão.
3. **Abra o GameFamily** com duplo clique na pasta extraída:
   - Windows: `iniciar.bat`
   - macOS: `iniciar.command`
   - Linux: `./iniciar.sh` no terminal

A primeira vez precisa de internet e pode levar alguns minutos. Depois, abre em segundos.

Abra uma sala, chame a família e escolha os jogos lá dentro, um depois do outro. Quem chegar atrasado pode entrar no meio: durante os jogos, o anfitrião tem o QR code da sala no botão ao lado do troféu e, em telas grandes, sempre à vista. A porta ao lado do troféu, também só dele, encerra o jogo para todos e volta à escolha de jogos, na mesma sala.

Quando aparecer o QR code, aponte a câmera do celular para ele. O celular precisa estar **no mesmo Wi-Fi** do computador. Para encerrar, pressione Ctrl+C ou feche a janela.

Em **Histórico e recordes**, na página inicial e no fim de cada partida, ficam as últimas partidas, quem mais venceu e a maior pontuação de cada jogo. Sem um banco configurado, **tudo some quando o GameFamily é fechado**. Para guardar, veja [Guardar o histórico](#guardar-o-histórico).

### O sistema bloqueou o arquivo

- **macOS:** abra o app Terminal, digite `sh` e um espaço, arraste o arquivo `iniciar.sh` para a janela e pressione Enter.
- **Windows** ("O Windows protegeu o computador"): clique em **Mais informações > Executar assim mesmo**.

## Guardar o histórico

É opcional e pede o [Docker](https://www.docker.com/products/docker-desktop/). Na pasta do projeto:

1. Suba o banco: `docker compose up -d --wait`
2. Copie o arquivo `.env.example` com o nome `.env`.
3. Abra o GameFamily de novo. A janela deve mostrar "Histórico: guardado no banco".

- Só entram partidas que chegaram ao pódio com pelo menos duas pessoas. A sala e a partida em andamento continuam na memória.
- Não há login: a pessoa é o nome. "Zé" e "ze" contam como a mesma; "Zezinho" é outra. Usem sempre o mesmo nome.
- Em empate, todos os empatados vencem. Partidas em equipe contam vitórias, mas não entram nas maiores pontuações.
- O banco só atende este computador, na porta 5435.
- Cópia de segurança: `docker exec gamefamily-db pg_dump -U gamefamily gamefamily > historico.sql`
- `docker compose down` desliga o banco e mantém o histórico. Com `-v`, **apaga tudo**.

## O celular não abre a página

Verifique nesta ordem:

1. **Mesma rede.** O celular está no Wi-Fi da casa, e não nos dados móveis?
2. **Rede de convidados.** Ela costuma impedir que os aparelhos se enxerguem. Use a rede principal. Alguns roteadores têm a mesma trava com o nome "isolamento de AP" ou "isolamento de clientes".
3. **Firewall do Windows.** Se ele perguntar sobre o Node.js, permita em **redes privadas**. Se a pergunta já passou, procure no menu Iniciar por "Permitir um aplicativo pelo Firewall do Windows" e marque **Node.js** em "Privada". Confira também se o seu Wi-Fi está definido como **rede privada** nas configurações de rede.
4. **VPN.** Desligue no computador e no celular.
5. **Endereço errado.** Se o computador tem mais de uma rede, a janela do GameFamily mostra outros endereços em "Se não abrir, tente".

**A porta 3000 já está em uso:** talvez o GameFamily já esteja aberto em outra janela. Para usar outra porta, abra um terminal na pasta do projeto:

- Windows (Prompt de Comando): `set PORT=3001`, Enter, e depois `iniciar.bat`
- macOS e Linux: `PORT=3001 ./iniciar.sh`

**Algo quebrou na instalação:** rode `node scripts/start.mjs --reinstall` na pasta do projeto.

## Como se joga o Rabisco

- Quem desenha recebe 3 palavras (fácil, média e difícil) e tem 30 segundos para marcar uma e tocar em **PRONTO!**. Se o tempo acabar, vale a palavra marcada; sem nenhuma marcada, o jogo sorteia.
- O desenho aparece ao vivo em todos os celulares, e os palpites são digitados. O tempo é de 60, 90 ou 120 segundos, conforme o anfitrião definir.
- A palavra vale 100, 200 ou 300 pontos, conforme a dificuldade. Quanto antes o acerto, mais pontos: no fim do tempo, vale metade.
- O anfitrião escolhe o tema das palavras (Animais, Comidas, Filmes e histórias...) ou deixa **Sortido**. Em todos há palavras fáceis, médias e difíceis.
- Quem desenha tem 10 segundos para começar. Depois disso perde 10 pontos, e mais 10 a cada 5 segundos parado, até 50. O total pode ficar negativo.
- Acentos, maiúsculas e hífens não importam. Se faltar pouco, o jogo avisa "quase" só para quem palpitou, e os outros não veem esse palpite.
- A palavra só aparece quando a vez acaba, até para quem já acertou: assim ninguém espia o celular do vizinho.
- O **?** no topo da tela mostra as regras durante o jogo.
- A cada acerto, a tela comemora com o nome de quem acertou, e o placar ao vivo se atualiza na hora.
- Entre uma vez e outra há 20 segundos de intervalo. O anfitrião pode tocar em **Continuar agora** para não esperar.

O anfitrião escolhe o modo no começo:

- **Individual** (2 ou mais pessoas): em cada rodada, todos desenham uma vez. Quem desenha também pontua, até metade do valor da palavra, conforme quantos acertarem.
- **Equipes** (2 ou mais em cada): as equipes se alternam, e só a equipe de quem desenha dá palpites. O primeiro acerto encerra a vez e pontua para a equipe.

## Como se joga o Stop

- Em cada rodada o jogo sorteia uma letra (K, W, X, Y e Z ficam de fora), e todos preenchem as categorias ao mesmo tempo.
- Com tudo preenchido, o botão **STOP!** libera. Quem tocar primeiro para a rodada; os outros têm mais 5 segundos para terminar a palavra.
- Na conferência aparece uma categoria por vez, com as respostas de todos. Qualquer um pode **contestar** a palavra de outra pessoa, e aí todos votam, menos quem escreveu. O relógio para e a tela mostra quem falta votar.
- A votação termina quando **todos votam**, e aparece “Votação concluída” com o resultado, que não muda mais. Só dá para seguir depois de concluir todas. Se alguém não votar, o anfitrião pode **encerrar a votação** com os votos que já tem.
- Se a discussão render, o anfitrião toca em **Pausar**: o relógio some e os votos continuam abertos. No **Play**, com as votações concluídas, o jogo segue para a próxima categoria.
- A palavra é anulada se **mais da metade** de quem pode votar disser que não vale. Empate ou voto que faltou favorecem a palavra. Quem está sem conexão não entra na conta.

| Pessoas na partida | Podem votar | Votos para anular |
|---|---|---|
| 2 | 1 | 1 |
| 3 | 2 | 2 |
| 4 | 3 | 2 |
| 5 | 4 | 3 |
| 6 | 5 | 3 |

- Pontos: 15 se só você respondeu, 10 se a resposta é diferente das outras, 5 se é repetida e 0 se está vazia, anulada ou com a letra errada.

O anfitrião escolhe as rodadas (3, 5 ou 8), o tempo (60, 90 ou 120 segundos) e de 4 a 8 categorias.

## Como se joga o Impostor

Para 3 ou mais pessoas, melhor com 5, todas perto umas das outras: as dicas são **em voz alta**.

1. **Carta:** segure o dedo na carta para ver a palavra; ao soltar, ela some. Um de vocês é o impostor e só conhece o tema. A rodada começa quando todos tocam em **Já vi** (ou depois de 30 segundos).
2. **Dicas:** na sua vez, diga uma palavra ou frase curta e toque em **Já falei**. São 30 segundos por pessoa.
3. **Discussão:** 60 segundos. O anfitrião pode pausar ou ir direto para a votação.
4. **Votação:** secreta, e termina quando todos votam. O impostor é pego se for o mais votado; **empate o salva**. Se alguém sumir, o anfitrião encerra.
5. **Última chance:** se for pego, o impostor tem 20 segundos e um palpite para acertar a palavra. Acento e pequenos erros de digitação não atrapalham.

| O que aconteceu | Quem votou certo | Todos os inocentes | Impostor |
|---|---|---|---|
| Impostor escapou | +10 | 0 | +30 |
| Pego, mas acertou a palavra | +10 | 0 | +20 |
| Pego e errou a palavra | +10 | +10 | 0 |

O impostor é sorteado a cada rodada e pode se repetir. Se ele sair da sala antes do fim da votação, a rodada recomeça com outra palavra. Quem chega no meio joga a partir da próxima.

O anfitrião escolhe o tema, as rodadas (3, 5 ou 8) e as voltas de dicas (1 ou 2). As palavras são as fáceis e médias do Rabisco.

## Como se joga o Desenho sem fio

Para 3 ou mais pessoas, melhor com 5. Todos escrevem e desenham ao mesmo tempo, e ninguém precisa saber desenhar.

1. **Frase:** cada um abre um caderno com uma frase, em até 60 segundos. Sem ideia, toque em **Sortear**.
2. **Desenho e descrição:** os cadernos passam adiante. Um desenha a frase (60, 90 ou 120 segundos), o próximo descreve só o desenho (45 segundos), e assim por diante, até todos passarem por todos os cadernos (no máximo 8 páginas). Você só vê a página anterior.
3. **Apresentação:** os cadernos se abrem um por vez, na mesma página em todos os celulares. O anfitrião passa as páginas, sem relógio.
4. **Voto:** no fim de cada caderno, cada um vota na página de que mais gostou, menos nas próprias. **Cada voto vale 10 pontos** para quem a fez.

- Cada etapa termina quando todos tocam em **Pronto** ou o tempo acaba, e vale o que estiver feito. Frase que faltar é sorteada; desenho que faltar vira "Invente o que era!".
- Frase sorteada e folha em branco não recebem votos.
- O jogo não espera quem está sem conexão. Quem chega no meio vê a apresentação, vota e joga a partir da próxima rodada.
- O anfitrião escolhe o tempo de desenho e as rodadas (1 a 3). Com 6 pessoas, uma rodada tem até 7 minutos de criação.

## Como se joga a Memória

Para 2 ou mais pessoas. Joga um de cada vez, então com mais de 6 a espera fica longa.

1. **Vez:** vire duas cartas em até 20 segundos. Todos veem a mesma mesa e as mesmas cartas.
2. **Formou par:** vale 1 ponto, o par fica aberto com o seu nome, e você joga de novo.
3. **Não formou:** as cartas ficam 2 segundos à vista, desviram, e a vez passa.
4. **Fim:** quando saem todos os pares, vence quem achou mais. Empate divide a vitória.

- O anfitrião escolhe as figuras (**Games**, **Diversos**, **Comidas** ou **Sortido**, que mistura tudo), 6, 10, 15 ou 20 pares e o tempo (10, 20 ou 30 segundos). As figuras são sorteadas a cada partida.
- Quem sai perde a vez, mas os pares continuam valendo, e quem volta com o mesmo nome os retoma. Quem chega no meio entra no fim da ordem.
- Em telas deitadas as cartas se arrumam em outras fileiras: a mesa é a mesma, mas a posição na tela pode mudar.

## Como se joga o Mico

De 2 a 10 pessoas; com 3 ou mais fica melhor. Todo animal tem par, menos o mico-leão. Cada um vê só a própria mão: não mostre o celular.

1. **Distribuição:** as cartas são repartidas, e os pares que saírem já são baixados sozinhos, à vista de todos.
2. **Vez:** puxe uma carta fechada do próximo jogador, em até 15 segundos. Se fizer par, ele é baixado; se não, a carta fica com você. Nos dois casos a vez passa.
3. **Salvo:** quem fica sem cartas sai da rodada. O último, com o Mico na mão, **paga o mico**.

- **Pontos:** 3 para o primeiro a se salvar, 2 para o segundo, 1 para os outros salvos e 0 para quem paga o mico. Quem se salva na mesma jogada divide o lugar.
- O anfitrião escolhe 1, 3 ou 5 rodadas e o intervalo entre elas (5, 10, 20 ou 30 segundos). Durante o jogo, só ele pausa e continua. O baralho tem de 17 a 39 cartas, conforme o número de pessoas.
- **Embaralhar** muda a ordem da sua mão quando você quiser. Só quem puxou e quem perdeu a carta sabem qual foi, a não ser que forme par.
- O jogo puxa uma carta qualquer por quem deixa o tempo acabar ou está sem conexão.
- As cartas de quem sai são repartidas entre os outros. Se só restavam dois com cartas, quem sai paga o mico. Quem chega no meio joga na próxima rodada.

## Para desenvolvedores

Requer Node 22.12 ou mais novo. Os testes do front (jsdom) pedem 22.22.2+, 24.15+ ou 26+. O Docker só é necessário para o banco opcional.

```sh
npm install
npm run dev
```

Abra <http://localhost:5173>. O Vite recarrega o front e encaminha a API para o servidor na porta 3000. Se mudar a porta do servidor com `PORT`, informe o endereço ao Vite com `SERVER_URL` (ex.: `http://localhost:3001`).

Para rodar como os jogadores rodam: `npm run build` e `npm start`, tudo na porta 3000.

### Branches

Nada vai direto para a `main`, que é a versão de produção:

1. Crie a branch de trabalho (`fix/...` ou `feat/...`) a partir da release atual (`release/x.y.z`).
2. Junte o trabalho na release e teste a partida por ela.
3. Só depois de aprovada, a release entra na `main`.

### Testes

| Comando | O que cobre |
|---|---|
| `npm test` | Unitários, integração, regressão e web |
| `npm run test:unit` | Regras e lógica pura (`unit`) e componentes React (`web`) |
| `npm run test:integration` | Servidor real com sockets reais |
| `npm run test:regression` | Partidas gravadas e contratos |
| `npm run test:postgres` | Contrato com o banco real (suba o Docker antes); não toca no histórico |
| `npm run test:e2e` | Jogo completo no navegador, com Playwright |
| `npm run test:scripts` | Decisões do iniciador (`scripts/start.mjs`) |
| `npm run typecheck` | Tipos de todos os pacotes |

Antes do primeiro e2e, baixe o navegador: `npx playwright install chromium`.

### Estender

- **Novo jogo:** crie o contrato, as regras e as telas nas pastas `games/` e registre em `apps/server/src/games/index.ts` e `apps/web/src/games/registry.tsx`.
- **Outro banco:** implemente `Persistence`, crie-o em `apps/server/src/persistence/index.ts` e rode o teste de contrato.
- **Mais palavras:** inclua na lista em `apps/server/src/persistence/seed/words.ts`.

Detalhes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
