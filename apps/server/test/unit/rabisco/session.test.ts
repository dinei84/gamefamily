import { DIFFICULTIES } from '@gamefamily/shared';
import { describe, expect, it } from 'vitest';
import { rabisco } from '../../../src/games/rabisco';
import { seededRandom, STROKE, testPersistence, WORDS } from '../../helpers/fixtures';
import { player, RabiscoGame } from '../../helpers/rabisco-game';

const VIEW = [{ type: 'view' }];

describe('módulo', () => {
  it('aceita configuração vazia com valores padrão', () => {
    expect(rabisco.settingsSchema.parse({})).toEqual({ mode: 'solo', theme: 'Sortido', rounds: 2, drawSeconds: 90 });
  });

  it('exige jogadores conectados suficientes', () => {
    const solo = rabisco.settingsSchema.parse({});
    const teams = rabisco.settingsSchema.parse({ mode: 'teams' });
    expect(rabisco.startBlockedReason([player('a')], solo)).toMatch('2 jogadores');
    expect(rabisco.startBlockedReason([player('a'), player('b', 'B', false)], solo)).toMatch('2 jogadores');
    expect(rabisco.startBlockedReason([player('a'), player('b')], solo)).toBeNull();
    const three = [player('a'), player('b'), player('c', 'B')];
    expect(rabisco.startBlockedReason(three, teams)).toMatch('Cada equipe');
    expect(rabisco.startBlockedReason([...three, player('d', 'B')], teams)).toBeNull();
    expect([rabisco.usesTeams(solo), rabisco.usesTeams(teams)]).toEqual([false, true]);
  });
});

describe('tema', () => {
  it('só oferece palavras do tema escolhido, nas três dificuldades', async () => {
    const persistence = await testPersistence();
    const animals = ['foca', 'tatu', 'urubu'].map((text, i) => ({ id: text, text, difficulty: DIFFICULTIES[i]!, category: 'Animais' }));
    await persistence.words.upsertMany(animals);
    const settings = rabisco.settingsSchema.parse({ theme: 'Animais' });
    const ctx = { now: 0, random: seededRandom(1) };
    const session = await rabisco.createSession({ players: [player('ana'), player('bia')], settings, ctx, persistence });
    expect(session.viewFor('ana', 0)).toMatchObject({ options: animals.map(({ text, difficulty }) => ({ text, difficulty, category: 'Animais' })) });
    expect(rabisco.settingsSchema.safeParse({ theme: 'Xadrez' }).success).toBe(false);
  });
});

describe('demora para começar a desenhar', () => {
  const lateBy = (ms: number, latencyMs = 0) => {
    const game = new RabiscoGame();
    game.choose();
    game.wait(ms);
    game.act('ana', { type: 'draw', turnId: 1, ops: STROKE }, latencyMs);
    return game;
  };

  it.each([
    [9_999, 0],
    [10_000, 10],
    [14_999, 10],
    [15_000, 20],
    [30_000, 50],
    [55_000, 50],
  ])('primeiro traço aos %i ms custa %i', (ms, penalty) => {
    const game = lateBy(ms);
    expect(game.scoreOf('ana')).toBe(penalty === 0 ? 0 : -penalty);
    expect(game.view('bia')).toMatchObject({ startBy: null, latePenalty: penalty });
  });

  it('cobra uma vez só, desconta a latência e soma com o que o desenho render', () => {
    expect(lateBy(10_200, 250).scoreOf('ana')).toBe(0);
    const game = lateBy(16_000);
    game.wait(20_000);
    game.draw(STROKE);
    game.guess('bia');
    game.guess('caio');
    expect(game.view().scores[0]).toMatchObject({ playerId: 'ana', score: 30, turnPoints: 30 });
  });

  it('limpar a folha vazia não conta como começar', () => {
    const game = new RabiscoGame();
    game.choose();
    game.draw([['c']]);
    expect(game.view().startBy).toBe(10_000);
  });

  it('quem nem começa perde o máximo quando a vez acaba', () => {
    const game = new RabiscoGame();
    game.choose();
    game.wait(60_000);
    expect(game.view()).toMatchObject({ phase: 'reveal', latePenalty: 50 });
    expect(game.scoreOf('ana')).toBe(-50);
  });

  it('o tempo sem conexão não conta', () => {
    const game = new RabiscoGame();
    game.choose();
    game.wait(5000);
    game.setConnected('ana', false);
    game.wait(8000);
    game.setConnected('ana', true);
    expect(game.view().startBy).toBe(18_000);
    game.wait(4000);
    game.draw(STROKE);
    expect(game.scoreOf('ana')).toBe(0);

    const dropped = new RabiscoGame();
    dropped.choose();
    dropped.wait(5000);
    dropped.setConnected('ana', false);
    dropped.wait(10_000);
    expect(dropped.view()).toMatchObject({ phase: 'reveal', latePenalty: 0 });
  });

  it('em equipes, sai também do placar da equipe', () => {
    const game = new RabiscoGame({
      players: [player('ana', 'A'), player('beto', 'B'), player('alex', 'A'), player('bruna', 'B')],
      settings: { mode: 'teams' },
    });
    game.choose();
    game.wait(12_000);
    game.draw(STROKE);
    expect(game.view().teamScores).toEqual({ A: -10, B: 0 });
  });
});

describe('escolha da palavra', () => {
  it('só o desenhista vê as três opções', () => {
    const game = new RabiscoGame();
    expect(game.view('ana')).toMatchObject({ phase: 'choosing', role: 'drawer', deadline: 30_000, word: null });
    expect(game.view('ana').options!.map((option) => option.difficulty)).toEqual(['easy', 'medium', 'hard']);
    expect(game.view('bia')).toMatchObject({ role: 'guesser', options: null, word: null, mask: null, difficulty: null });
  });

  it('só o desenhista escolhe, e só uma vez', () => {
    const game = new RabiscoGame();
    expect(game.act('bia', { type: 'choose', index: 1 })).toEqual([]);
    expect(game.choose(1)).toEqual(VIEW);
    expect(game.choose(2)).toEqual([]);
    expect(game.view('ana').word).toEqual({ text: 'guarda-chuva', difficulty: 'medium', category: 'Teste' });
    expect(game.view('bia')).toMatchObject({ word: null, mask: '______-_____', difficulty: 'medium', category: 'Teste' });
  });

  it('sem escolha em 30 s, sorteia uma das três', () => {
    const game = new RabiscoGame({ random: () => 0.99 });
    game.wait(29_999);
    expect(game.view().phase).toBe('choosing');
    game.wait(1);
    expect(game.view()).toMatchObject({ phase: 'drawing', difficulty: 'hard', deadline: 90_000 });
  });

  it('acordar antes da hora não muda nada', () => {
    const game = new RabiscoGame();
    expect(game.send({ type: 'timeout' })).toEqual([]);
  });
});

describe('desenho', () => {
  it('repassa aos demais só as operações aceitas, com o horário do servidor', () => {
    const game = new RabiscoGame();
    game.choose();
    game.now = 1234;
    expect(game.draw([['p', [1, 1]], ...STROKE])).toEqual([
      { type: 'stream', except: 'ana', payload: { type: 'draw', turnId: 1, at: 1234, ops: STROKE } },
      ...VIEW,
    ]);
    expect(game.draw([['c'], ['u']])).toMatchObject([{ payload: { ops: [['c']] } }]);
    expect(game.draw([['u']])).toEqual([]);
  });

  it('ignora traços de outro jogador, de outro turno ou fora da fase', () => {
    const game = new RabiscoGame();
    expect(game.draw(STROKE)).toEqual([]);
    game.choose();
    expect(game.draw(STROKE, 'bia')).toEqual([]);
    expect(game.draw(STROKE, 'ana', 2)).toEqual([]);
    game.wait(60_000);
    expect(game.draw(STROKE)).toEqual([]);
    expect(game.syncedOps()).toEqual([]);
  });

  it('sincroniza o desenho atual e recomeça vazio no turno seguinte', () => {
    const game = new RabiscoGame();
    game.choose();
    game.draw(STROKE);
    expect(game.session.syncFor()).toEqual([{ type: 'sync', turnId: 1, ops: STROKE }]);
    game.wait(60_000);
    expect(game.syncedOps()).toEqual(STROKE);
    game.wait(20_000);
    expect(game.session.syncFor()).toEqual([{ type: 'sync', turnId: 2, ops: [] }]);
  });
});

describe('palpites', () => {
  it('errado aparece para todos', () => {
    const game = new RabiscoGame();
    game.choose();
    expect(game.guess('bia', 'cachorro')).toEqual(VIEW);
    expect(game.view('caio').feed).toEqual([{ id: 1, playerId: 'bia', name: 'BIA', kind: 'guess', text: 'cachorro' }]);
    expect(game.view('bia').lastGuess).toEqual({ id: 1, result: 'wrong' });
    expect(game.view('caio').lastGuess).toBeNull();
  });

  it('quase certo é segredo de quem palpitou', () => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia', 'gatu');
    expect(game.view('bia').lastGuess).toEqual({ id: 1, result: 'close' });
    for (const id of ['ana', 'bia', 'caio']) expect(game.view(id).feed).toEqual([]);
  });

  it('certo não revela a palavra a ninguém, nem na tela de quem acertou', () => {
    const game = new RabiscoGame();
    game.choose();
    game.wait(30_000);
    game.guess('bia');
    expect(game.view('bia')).toMatchObject({ phase: 'drawing', word: null, mask: '____', lastGuess: { result: 'correct' } });
    expect(game.view('caio')).toMatchObject({ word: null, mask: '____' });
    expect(game.view('caio').feed).toEqual([{ id: 1, playerId: 'bia', name: 'BIA', kind: 'correct', points: 75 }]);
    expect(game.view('caio').scores[1]).toMatchObject({ playerId: 'bia', score: 75, turnPoints: 75, guessed: true });
    for (const id of ['bia', 'caio']) expect(JSON.stringify(game.view(id))).not.toContain('gato');
  });

  it('ignora desenhista, quem já acertou, turno divergente e fase errada', () => {
    const game = new RabiscoGame();
    expect(game.guess('bia', 'gato')).toEqual([]);
    game.choose();
    expect(game.guess('ana')).toEqual([]);
    expect(game.guess('bia', 'gato', { turnId: 99 })).toEqual([]);
    game.guess('bia');
    expect(game.guess('bia')).toEqual([]);
    expect(game.guess('bia', 'a palavra é gato')).toEqual([]);
    expect(game.guess('desconhecido')).toEqual([]);
  });

  it('desconta a latência até 250 ms, sem passar do início da fase', () => {
    const pointsWith = (elapsed: number, latencyMs: number) => {
      const game = new RabiscoGame();
      game.choose(2);
      game.now += elapsed;
      game.guess('bia', 'saudade', { latencyMs });
      return game.scoreOf('bia');
    };
    // Base 300 em 60 s: 2,5 pontos por segundo.
    expect(pointsWith(10_000, 0)).toBe(275);
    expect(pointsWith(10_300, 0)).toBe(274);
    expect(pointsWith(10_300, 200)).toBe(275);
    expect(pointsWith(12_000, 5000)).toBe(pointsWith(11_750, 0));
    expect(pointsWith(100, 250)).toBe(300);
    expect(pointsWith(10_000, -9999)).toBe(275);
  });

  it('é ignorado depois do prazo, mesmo antes de o temporizador disparar', () => {
    const game = new RabiscoGame();
    game.choose();
    game.now = 60_000;
    expect(game.guess('bia', 'gato', { latencyMs: 250 })).toEqual([]);
    game.send({ type: 'timeout' });
    expect(game.guess('bia', 'gato', { latencyMs: 250 })).toEqual([]);
    expect(game.scoreOf('bia')).toBe(0);
  });

  it('o histórico mostra só os 50 últimos', () => {
    const game = new RabiscoGame();
    game.choose();
    for (let i = 1; i <= 60; i++) game.guess('bia', `chute ${i}`);
    const { feed } = game.view();
    expect(feed).toHaveLength(50);
    expect(feed.at(-1)).toMatchObject({ id: 60, text: 'chute 60' });
  });
});

describe('ritmo da partida', () => {
  it('palavra marcada e não confirmada é a que vale no fim do tempo', () => {
    const game = new RabiscoGame();
    const marked = game.view('ana').options![2]!.text;
    game.act('ana', { type: 'pick', index: 1 });
    expect(game.act('ana', { type: 'pick', index: 2 })).toEqual([]);
    game.act('bia', { type: 'pick', index: 0 });
    expect(game.view().phase).toBe('choosing');
    game.wait(30_000);
    expect(game.view('ana')).toMatchObject({ phase: 'drawing', word: { text: marked } });
  });

  it('só o anfitrião encurta a revelação, e um toque repetido não pula a vez seguinte', () => {
    const game = new RabiscoGame();
    const next = { type: 'next', turnId: 1 } as const;
    expect(game.act('bia', next, 0, true)).toEqual([]);
    game.choose();
    expect(game.act('bia', next, 0, true)).toEqual([]);
    game.guess('bia');
    game.guess('caio');
    expect(game.act('ana', next)).toEqual([]);
    expect(game.view().phase).toBe('reveal');
    expect(game.act('bia', next, 0, true)).toEqual(VIEW);
    expect(game.view()).toMatchObject({ phase: 'choosing', turnId: 2, deadline: 30_000 });
    expect(game.act('bia', next, 0, true)).toEqual([]);
    expect(game.view().turnId).toBe(2);
  });
});

describe('partida individual', () => {
  it('encerra o turno quando todos acertam e só então paga o desenhista', () => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia');
    expect(game.scoreOf('ana')).toBe(0);
    game.guess('caio');
    expect(game.view('caio')).toMatchObject({ phase: 'reveal', deadline: 20_000, word: { text: 'gato' } });
    expect(game.scoreOf('ana')).toBe(50);
  });

  it('paga proporcionalmente se o tempo acaba, e nada sem acertos', () => {
    const game = new RabiscoGame();
    game.choose();
    game.draw(STROKE);
    game.guess('bia');
    game.wait(60_000);
    expect(game.view().phase).toBe('reveal');
    expect(game.scoreOf('ana')).toBe(25);
    game.wait(20_000);
    game.choose();
    game.draw(STROKE);
    game.wait(60_000);
    expect(game.scoreOf('bia')).toBe(100);
  });

  it('percorre todas as rodadas e devolve a classificação', () => {
    const game = new RabiscoGame({ settings: { rounds: 2 } });
    const drawers: string[] = [];
    while (!game.session.result()) {
      drawers.push(`${game.view().round}:${game.drawer}`);
      game.choose();
      game.draw(STROKE);
      if (game.drawer !== 'caio') game.guess('caio');
      game.wait(80_000);
    }
    expect(drawers).toEqual(['1:ana', '1:bia', '1:caio', '2:ana', '2:bia', '2:caio']);
    expect(game.session.result()).toEqual({
      ranking: [
        { playerId: 'caio', name: 'CAIO', team: null, score: 400 },
        { playerId: 'ana', name: 'ANA', team: null, score: 50 },
        { playerId: 'bia', name: 'BIA', team: null, score: 50 },
      ],
      teamScores: null,
    });
    expect(game.view()).toMatchObject({ phase: 'finished', deadline: null, drawer: null, word: null, role: 'watcher' });
    expect(game.session.nextDeadline()).toBeNull();
    expect(game.session.syncFor()).toEqual([]);
    expect(game.leave('ana')).toEqual([]);
  });

  it('não repete palavras enquanto houver inéditas', () => {
    const game = new RabiscoGame({ settings: { rounds: 2 }, words: WORDS });
    const seen: string[] = [];
    while (!game.session.result()) {
      game.choose();
      seen.push(game.word);
      game.wait(80_000);
    }
    expect(new Set(seen).size).toBe(6);
  });

  it('esgotadas as inéditas, volta a oferecer as recusadas antes das já desenhadas', () => {
    const game = new RabiscoGame({ settings: { rounds: 3 } });
    game.choose(1);
    const drawn = game.word;
    for (let turn = 2; turn <= 7; turn++) {
      game.wait(80_000);
      if (turn < 7) game.choose(0);
    }
    expect(game.view().turnId).toBe(7);
    expect(game.view(game.drawer).options![1]!.text).not.toBe(drawn);
  });
});

describe('presença', () => {
  it('desenhista ausente por 10 s perde a vez e a palavra é revelada', () => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia');
    game.wait(5000);
    game.setConnected('ana', false);
    game.wait(9999);
    expect(game.view().phase).toBe('drawing');
    game.wait(1);
    expect(game.view('caio')).toMatchObject({ phase: 'reveal', word: { text: 'gato' } });
    expect(game.scoreOf('ana')).toBe(25);
  });

  it('desenhista que volta a tempo continua', () => {
    const game = new RabiscoGame();
    game.choose();
    game.setConnected('ana', false);
    game.wait(9000);
    game.setConnected('ana', true);
    game.wait(9000);
    expect(game.view('ana')).toMatchObject({ phase: 'drawing', role: 'drawer', word: { text: 'gato' } });
  });

  it('quem já estava ausente quando chegou sua vez também tem 10 s, e o turno é pulado', () => {
    const game = new RabiscoGame({ players: [player('ana', 'A', false), player('bia'), player('caio')] });
    game.wait(9999);
    expect(game.drawer).toBe('ana');
    game.wait(1);
    expect(game.view()).toMatchObject({ phase: 'choosing', turnId: 2, drawer: { id: 'bia' } });
  });

  it('a carência atravessa da escolha para o desenho', () => {
    const game = new RabiscoGame();
    game.wait(27_000);
    game.setConnected('ana', false);
    game.wait(3000);
    expect(game.view().phase).toBe('drawing');
    game.wait(7000);
    expect(game.view().phase).toBe('reveal');
  });

  it('desenhista que sai encerra o turno; quem acertou mantém os pontos', () => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia');
    game.leave('ana');
    expect(game.view('bia')).toMatchObject({ phase: 'reveal', drawer: { id: 'ana', name: 'ANA' } });
    expect(game.scoreOf('ana')).toBeUndefined();
    expect(game.scoreOf('bia')).toBe(100);
    game.wait(20_000);
    expect(game.drawer).toBe('bia');
  });

  it('desenhista que sai durante a escolha passa a vez direto; durante a revelação, nada muda', () => {
    const game = new RabiscoGame({ players: ['ana', 'bia', 'caio', 'davi'].map((id) => player(id)) });
    game.leave('ana');
    expect(game.view('bia')).toMatchObject({ phase: 'choosing', turnId: 2, drawer: { id: 'bia' } });
    game.choose();
    game.wait(60_000);
    game.leave('bia');
    expect(game.view('caio')).toMatchObject({ phase: 'reveal', turnId: 2 });
  });

  it.each(['sai', 'cai'])('adivinhador que %s completa "todos acertaram"', (how) => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia');
    if (how === 'sai') game.leave('caio');
    else game.setConnected('caio', false);
    expect(game.view().phase).toBe('reveal');
    expect(game.scoreOf('ana')).toBe(50);
  });

  it('se todos os adivinhadores caem sem acertar, o turno continua até o prazo', () => {
    const game = new RabiscoGame();
    game.choose();
    game.setConnected('bia', false);
    game.setConnected('caio', false);
    expect(game.view().phase).toBe('drawing');
  });

  it('quem entra no meio adivinha já e desenha só na rodada seguinte', () => {
    const game = new RabiscoGame({ players: [player('ana'), player('bia')] });
    game.choose();
    game.send({ type: 'join', player: player('davi') });
    expect(game.view('davi').role).toBe('guesser');
    game.guess('bia');
    expect(game.view().phase).toBe('drawing');
    game.guess('davi');
    const drawers = ['ana'];
    game.wait(20_000);
    while (!game.session.result()) {
      drawers.push(game.drawer);
      game.choose();
      game.wait(80_000);
    }
    expect(drawers.slice(0, 2)).toEqual(['ana', 'bia']);
    expect(drawers.slice(2).sort()).toEqual(['ana', 'bia', 'davi']);
  });

  it('reconexão mantém os pontos, mesmo anunciada como entrada', () => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia');
    game.setConnected('bia', false);
    game.send({ type: 'join', player: player('bia') });
    expect(game.view('bia').scores).toHaveLength(3);
    expect(game.view('bia')).toMatchObject({ scores: [{}, { score: 100, connected: true, guessed: true }, {}] });
  });

  it('com menos de 2 jogadores a partida termina, pagando o desenhista', () => {
    const game = new RabiscoGame();
    game.choose();
    game.guess('bia');
    game.leave('caio');
    game.wait(20_000);
    game.leave('ana');
    expect(game.session.result()!.ranking).toEqual([{ playerId: 'bia', name: 'BIA', team: null, score: 100 }]);

    const drawerAlone = new RabiscoGame();
    drawerAlone.choose();
    drawerAlone.guess('bia');
    drawerAlone.leave('bia');
    drawerAlone.leave('caio');
    expect(drawerAlone.session.result()!.ranking).toMatchObject([{ playerId: 'ana', score: 50 }]);

    const other = new RabiscoGame({ players: [player('ana'), player('bia')] });
    other.choose();
    other.leave('bia');
    expect(other.view()).toMatchObject({ phase: 'finished' });
  });
});

describe('partida em equipes', () => {
  const teams = () =>
    new RabiscoGame({
      players: [player('ana', 'A'), player('beto', 'B'), player('alex', 'A'), player('bruna', 'B')],
      settings: { mode: 'teams', rounds: 1 },
    });

  it('só a equipe de quem desenha palpita; a outra assiste sem ver a palavra', () => {
    const game = teams();
    game.choose();
    expect(game.view('alex').role).toBe('guesser');
    expect(game.view('beto')).toMatchObject({ role: 'watcher', word: null, mask: '____' });
    expect(game.guess('beto')).toEqual([]);
    expect(game.view().teamScores).toEqual({ A: 0, B: 0 });
  });

  it('o primeiro acerto encerra o turno e pontua a equipe, sem bônus ao desenhista', () => {
    const game = teams();
    game.choose();
    game.guess('alex');
    expect(game.view()).toMatchObject({ phase: 'reveal', teamScores: { A: 100, B: 0 } });
    expect(game.scoreOf('alex')).toBe(100);
    expect(game.scoreOf('ana')).toBe(0);
  });

  it('alterna as equipes até o fim e informa a equipe no resultado', () => {
    const game = teams();
    const drawers: string[] = [];
    while (!game.session.result()) {
      drawers.push(game.drawer);
      game.choose();
      game.draw(STROKE);
      if (game.drawer === 'ana') game.guess('alex');
      game.wait(game.view().phase === 'reveal' ? 20_000 : 80_000);
    }
    expect(drawers).toEqual(['ana', 'beto', 'alex', 'bruna']);
    expect(game.session.result()).toMatchObject({ teamScores: { A: 100, B: 0 }, ranking: [{ playerId: 'alex', team: 'A' }, {}, {}, {}] });
  });

  it('pontos da equipe ficam mesmo que quem acertou saia', () => {
    const game = teams();
    game.choose();
    game.guess('alex');
    game.leave('alex');
    expect(game.view().teamScores).toEqual({ A: 100, B: 0 });
  });

  it('termina com o placar atual se uma equipe fica com menos de 2 por saída', () => {
    const game = teams();
    game.choose();
    game.guess('alex');
    game.leave('bruna');
    expect(game.view('beto').phase).toBe('finished');
    expect(game.session.result()).toMatchObject({ teamScores: { A: 100, B: 0 }, ranking: [{ playerId: 'alex', score: 100 }, {}, {}] });
  });

  it('queda não encerra a partida, e equipe que segue com 2 continua após uma saída', () => {
    const game = teams();
    game.setConnected('beto', false);
    game.setConnected('bruna', false);
    expect(game.session.result()).toBeNull();
    game.send({ type: 'join', player: player('bento', 'B') });
    game.leave('beto');
    expect(game.session.result()).toBeNull();
  });

  it('quem entra no meio joga pela equipe indicada', () => {
    const game = teams();
    game.choose();
    game.send({ type: 'join', player: player('bento', 'B') });
    game.send({ type: 'join', player: player('aline', 'A') });
    expect([game.view('bento').role, game.view('aline').role]).toEqual(['watcher', 'guesser']);
  });
});
