import type { Difficulty } from '@gamefamily/shared';
import type { Word } from '../types';

/**
 * Palavras iniciais, por dificuldade e categoria, separadas por vírgula.
 * Para acrescentar, basta incluir na lista: o id vem do próprio texto, então a ordem não importa.
 * Evite palavras com nomes diferentes por região (ex.: mandioca/aipim) e sinônimos de outras já listadas.
 */
const LISTS: Record<Difficulty, Record<string, string>> = {
  easy: {
    Animal:
      'gato, cachorro, peixe, cavalo, vaca, porco, galinha, pato, coelho, rato, sapo, cobra, leão, elefante, girafa, macaco, urso, tartaruga, borboleta, abelha, aranha, formiga, caracol, coruja, baleia, tubarão, polvo, pinguim, jacaré, zebra',
    Comida:
      'banana, maçã, uva, abacaxi, melancia, morango, laranja, cenoura, milho, ovo, queijo, pizza, bolo, sorvete, pirulito, pipoca, pão, hambúrguer, cachorro-quente, batata frita',
    Objeto:
      'cadeira, mesa, cama, sofá, porta, janela, chave, relógio, lâmpada, vela, livro, lápis, tesoura, garrafa, copo, colher, garfo, panela, escada, balde, vassoura, guarda-chuva, telefone, televisão, câmera, sino, martelo, espelho, mala, travesseiro, escova de dentes, pente, caixa',
    'Roupa e acessório': 'chapéu, camiseta, calça, meia, luva, gravata, óculos, vestido, botão, coroa',
    Natureza:
      'sol, lua, estrela, nuvem, chuva, arco-íris, árvore, flor, folha, montanha, fogo, cacto, cogumelo, ilha, rio, raio',
    Transporte: 'carro, ônibus, bicicleta, barco, avião, trem, foguete, caminhão, helicóptero, trator, skate',
    'Parte do corpo': 'mão, pé, olho, boca, nariz, orelha, dente, coração, osso, cabelo',
    Lugar: 'casa, castelo, igreja, ponte, estrada',
    Brinquedo: 'bola, boneca, ioiô, dado, balanço, quebra-cabeça',
    'Filmes e histórias': 'fantasma, dragão, sereia, bruxa, pirata, princesa, robô',
    Música: 'violão, tambor, piano, nota musical',
  },
  medium: {
    Animal:
      'camelo, canguru, camaleão, flamingo, pavão, morcego, golfinho, caranguejo, água-viva, cavalo-marinho, estrela-do-mar, rinoceronte, hipopótamo, esquilo, escorpião, joaninha, bicho-preguiça, tamanduá, tucano, tatu, minhoca, lagarta, foca',
    Comida:
      'brigadeiro, coxinha, churrasco, feijoada, macarronada, sushi, panqueca, sanduíche, salada de frutas, algodão-doce, chocolate, coco, abacate, alho, pimenta, picolé, café da manhã, pão de queijo',
    Objeto:
      'ampulheta, bússola, binóculo, microfone, fone de ouvido, controle remoto, computador, impressora, ventilador, geladeira, máquina de lavar, liquidificador, ferro de passar, aspirador de pó, chuveiro, torneira, banheira, extintor, lanterna, telescópio, microscópio, cofre, mochila, cadeado, termômetro, âncora, paraquedas, carrinho de bebê, carrinho de compras, caixa de ferramentas, parafuso, furadeira, regador, cortador de grama, rede, mapa, calculadora',
    Lugar:
      'praia, deserto, floresta, aeroporto, hospital, escola, biblioteca, circo, zoológico, museu, estádio, cinema, supermercado, parque de diversões, posto de gasolina, padaria, fazenda, labirinto, caverna, piscina',
    Natureza:
      'vulcão, cachoeira, tornado, terremoto, eclipse, boneco de neve, iceberg, onda, girassol, planeta Terra, sistema solar, pôr do sol',
    Profissão:
      'bombeiro, médico, dentista, palhaço, professor, cozinheiro, astronauta, policial, carteiro, mágico, pintor, jardineiro, pescador, cabeleireiro',
    Esporte: 'futebol, basquete, vôlei, natação, surfe, boliche, judô, xadrez, corrida, golfe, boxe, esqui',
    'Filmes e histórias':
      'vampiro, múmia, lobisomem, unicórnio, super-herói, gênio da lâmpada, tapete voador, mapa do tesouro, ninja, zumbi, fada, disco voador',
    Comemoração: 'Papai Noel, árvore de Natal, fogos de artifício, festa junina, carnaval, casamento, presente',
    Ação: 'dormir, pular corda, dirigir, chorar, abraçar',
  },
  hard: {
    Expressão:
      'pagar o pato, engolir sapo, pisar na bola, chutar o balde, quebrar o gelo, quebrar o galho, mão na roda, cabeça nas nuvens, pulga atrás da orelha, tirar o cavalo da chuva, segurar vela, coração partido, encher linguiça, viajar na maionese, comer com os olhos, fazer vaquinha, lágrimas de crocodilo, falar pelos cotovelos, cair a ficha, enfiar o pé na jaca, boca de siri, acertar na mosca, agulha no palheiro, salvo pelo gongo, barata tonta, memória de elefante, vender o peixe, chover canivete, frio na barriga, mão de vaca, estômago de avestruz, mão no fogo, nadar contra a maré, beco sem saída, luz no fim do túnel',
    Profissão:
      'detetive, juiz, arqueólogo, equilibrista, fotógrafo, garçom, mecânico, eletricista, encanador, veterinário, maestro, bailarina, cientista, piloto de avião, apicultor, costureira, motorista de táxi, guia turístico, repórter, arquiteto, sapateiro, escultor, dublê',
    Ação:
      'espirrar, roncar, escalar uma montanha, trocar uma lâmpada, trocar o pneu, lavar a louça, passear com o cachorro, tirar uma selfie, meditar, cochichar, tropeçar, acampar, mergulhar, plantar uma árvore, soprar as velinhas, fazer as malas, contar carneirinhos, pedir carona, dançar na chuva, sonhar, espreguiçar, fazer cócegas, pintar a parede, empurrar o carro, atravessar a rua, hipnotizar',
    Situação:
      'fila do banco, perder o ônibus, chuva no piquenique, dor de dente, dor de barriga, falta de luz, elevador lotado, goteira no teto, festa do pijama, pedido de casamento, primeiro dia de aula, mudança de casa, amor à primeira vista, sala de espera, guerra de travesseiros, dia da mentira, bagunça no quarto, banho de mangueira, câmera lenta, trabalho em equipe, montanha-russa, gol contra, perna engessada, castelo de areia, cobrança de pênalti',
    'Filmes e histórias':
      'Chapeuzinho Vermelho, Três Porquinhos, Cinderela, Branca de Neve, João e o Pé de Feijão, Cavalo de Troia, Arca de Noé, monstro debaixo da cama, máquina do tempo, Lobo Mau, poção mágica, espada na pedra, Patinho Feio, casa mal-assombrada, bola de cristal',
    Ciência:
      'gravidade, fotossíntese, esqueleto, eco, miragem, ilusão de ótica, reciclagem, camuflagem, buraco negro, chuva de meteoros, metamorfose',
  },
};

/** "Pão de queijo" -> "pao-de-queijo" */
function toId(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
}

export const SEED_WORDS: Word[] = Object.entries(LISTS).flatMap(([difficulty, categories]) =>
  Object.entries(categories).flatMap(([category, words]) =>
    words.split(', ').map((text) => ({ id: toId(text), text, difficulty: difficulty as Difficulty, category })),
  ),
);
