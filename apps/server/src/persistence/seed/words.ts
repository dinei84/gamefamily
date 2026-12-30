import type { Difficulty, Theme } from '@gamefamily/shared';
import type { Word } from '../types';

/**
 * Palavras iniciais, por tema e dificuldade, separadas por vírgula.
 * Para acrescentar, basta incluir na lista: o id vem do próprio texto, então a ordem não importa.
 * Evite palavras com nomes diferentes por região (ex.: mandioca/aipim) e sinônimos de outras já listadas.
 */
const LISTS: Record<Theme, Record<Difficulty, string>> = {
  Animais: {
    easy:
      'gato, cachorro, peixe, cavalo, vaca, porco, galinha, pato, coelho, rato, sapo, cobra, leão, elefante, girafa, macaco, urso, tartaruga, borboleta, abelha, aranha, formiga, caracol, coruja, baleia, tubarão, polvo, pinguim, jacaré, zebra',
    medium:
      'camelo, canguru, camaleão, flamingo, pavão, morcego, golfinho, caranguejo, água-viva, cavalo-marinho, estrela-do-mar, rinoceronte, hipopótamo, esquilo, escorpião, joaninha, bicho-preguiça, tamanduá, tucano, tatu, minhoca, lagarta, foca, avestruz, papagaio',
    hard:
      'ornitorrinco, vaga-lume, louva-a-deus, porco-espinho, peixe-espada, lula gigante, dragão-de-komodo, beija-flor, pica-pau, gafanhoto, lagosta, enguia, arara-azul, onça-pintada, lobo-guará, guaxinim, gambá, suricato, mosquito da dengue, peixe-palhaço, urso-polar, urubu, bicho-da-seda, cupim',
  },
  Comidas: {
    easy:
      'banana, maçã, uva, abacaxi, melancia, morango, laranja, cenoura, milho, ovo, queijo, pizza, bolo, sorvete, pirulito, pipoca, pão, hambúrguer, cachorro-quente, batata frita',
    medium:
      'brigadeiro, coxinha, churrasco, macarronada, sushi, panqueca, sanduíche, algodão-doce, chocolate, coco, abacate, alho, pimenta, picolé, pão de queijo, pudim, pastel, sopa, tomate, limão',
    hard:
      'feijoada, salada de frutas, café da manhã, bala de goma, caldo de cana, espetinho de camarão, ovo frito, torta de limão, arroz com feijão, bife acebolado, água de coco, milho assado, chocolate quente, pé de moleque, leite condensado, queijo ralado, purê de batata, vitamina de banana, gelatina, castanha, canela em pau, maçã do amor, fondue',
  },
  Objetos: {
    easy:
      'cadeira, mesa, cama, sofá, porta, janela, chave, relógio, lâmpada, vela, livro, lápis, tesoura, garrafa, copo, colher, garfo, panela, escada, balde, vassoura, guarda-chuva, telefone, televisão, sino, martelo, espelho, mala, travesseiro, escova de dentes, caixa',
    medium:
      'ampulheta, binóculo, controle remoto, computador, impressora, ventilador, geladeira, chuveiro, torneira, banheira, lanterna, mochila, cadeado, termômetro, âncora, parafuso, regador, rede, mapa, calculadora, câmera, pente',
    hard:
      'bússola, máquina de lavar, liquidificador, ferro de passar, aspirador de pó, extintor, telescópio, microscópio, cofre, carrinho de bebê, carrinho de compras, caixa de ferramentas, furadeira, cortador de grama, saca-rolhas, abridor de latas, máquina de costura, grampeador, ratoeira, para-raios, cubo de gelo, porta-retratos, despertador',
  },
  'Corpo e roupas': {
    easy:
      'mão, pé, olho, boca, nariz, orelha, dente, coração, osso, cabelo, chapéu, camiseta, calça, meia, luva, gravata, óculos, vestido, botão, coroa',
    medium:
      'joelho, cotovelo, barriga, bigode, barba, língua, umbigo, sobrancelha, cérebro, dedo, unha, bota, chinelo, cachecol, cinto, biquíni, colar, brinco, pijama, capacete, tênis',
    hard:
      'esqueleto, impressão digital, dor de dente, dor de barriga, perna engessada, costela, pulmão, estômago, músculo, calcanhar, salto alto, suspensório, gravata-borboleta, roupa de mergulho, sapatilha, meia furada, colete salva-vidas, chapéu de palha, dentadura, olho roxo, rabo de cavalo, tatuagem, zíper',
  },
  'Natureza e ciência': {
    easy:
      'sol, lua, estrela, nuvem, chuva, arco-íris, árvore, flor, folha, montanha, fogo, cacto, cogumelo, ilha, rio, raio',
    medium:
      'vulcão, cachoeira, tornado, iceberg, onda, girassol, planeta Terra, sistema solar, pôr do sol, coqueiro, semente, raiz, lago, pedra, gota, cometa, ímã, boneco de neve, vento',
    hard:
      'terremoto, eclipse, gravidade, fotossíntese, eco, miragem, ilusão de ótica, reciclagem, camuflagem, buraco negro, chuva de meteoros, metamorfose, energia eólica, aquecimento global, enchente, avalanche, maré alta, aurora boreal, cadeia alimentar, vitória-régia, átomo',
  },
  'Lugares e transportes': {
    easy:
      'casa, castelo, igreja, ponte, estrada, carro, ônibus, bicicleta, barco, avião, trem, foguete, caminhão, helicóptero, trator, moto, prédio, farol',
    medium:
      'praia, deserto, floresta, aeroporto, hospital, escola, biblioteca, zoológico, estádio, cinema, supermercado, posto de gasolina, padaria, fazenda, labirinto, caverna, piscina, submarino, ambulância, balão, carroça, canoa, paraquedas, parque de diversões',
    hard:
      'museu, fila do banco, sala de espera, elevador lotado, beco sem saída, torre inclinada, teleférico, engarrafamento, faixa de pedestres, ponto de ônibus, caminhão de lixo, disco voador, estação espacial, muralha, navio cargueiro, pirâmide, cemitério, prisão, moinho de vento, túnel, sinal de trânsito',
  },
  Profissões: {
    easy:
      'médico, bombeiro, palhaço, professor, cozinheiro, policial, pintor, pescador, astronauta, rei, soldado, cantor, motorista, fazendeiro, dentista, bailarina',
    medium:
      'carteiro, mágico, jardineiro, cabeleireiro, juiz, garçom, fotógrafo, mecânico, cientista, piloto de avião, padeiro, enfermeira, vendedor, marinheiro, pedreiro, manicure',
    hard:
      'detetive, arqueólogo, equilibrista, eletricista, encanador, veterinário, maestro, apicultor, costureira, motorista de táxi, guia turístico, repórter, arquiteto, sapateiro, escultor, dublê, salva-vidas, porteiro, gari',
  },
  'Filmes e histórias': {
    easy:
      'fantasma, dragão, sereia, bruxa, pirata, princesa, robô, fada, príncipe, gigante, monstro, varinha mágica, espada, baú do tesouro, vampiro, zumbi',
    medium:
      'múmia, lobisomem, unicórnio, super-herói, gênio da lâmpada, tapete voador, mapa do tesouro, ninja, Chapeuzinho Vermelho, Três Porquinhos, Cinderela, Branca de Neve, Lobo Mau, dinossauro, extraterrestre, caveira',
    hard:
      'João e o Pé de Feijão, Cavalo de Troia, Arca de Noé, monstro debaixo da cama, máquina do tempo, poção mágica, espada na pedra, Patinho Feio, casa mal-assombrada, bola de cristal, Saci-Pererê, mula sem cabeça, Pinóquio, Rapunzel, Peter Pan, chapéu de bruxa, sapo encantado, homem invisível',
  },
  'Esportes e brincadeiras': {
    easy:
      'bola, boneca, ioiô, dado, balanço, quebra-cabeça, skate, pipa, futebol, basquete, patins, peteca, escorregador, troféu, medalha, apito',
    medium:
      'vôlei, natação, surfe, boliche, judô, xadrez, corrida, golfe, boxe, esqui, pular corda, amarelinha, cama elástica, gangorra, pião, videogame, carrinho de rolimã',
    hard:
      'cobrança de pênalti, gol contra, montanha-russa, castelo de areia, guerra de travesseiros, cabo de guerra, esconde-esconde, salto com vara, arco e flecha, salto em altura, corrida de saco, cabra-cega, tiro ao alvo, nado sincronizado, ginástica olímpica, queda de braço, jogo da velha, dança das cadeiras, asa-delta',
  },
  'Festas e música': {
    easy:
      'violão, tambor, piano, nota musical, presente, bexiga, bolo de aniversário, fogueira, máscara, Papai Noel, coelho da Páscoa, flauta, palco, buquê, chocalho',
    medium:
      'microfone, fone de ouvido, árvore de Natal, fogos de artifício, casamento, bateria, guitarra, sanfona, trompete, violino, pandeiro, bandeirinhas, abóbora iluminada, circo, chapéu de festa',
    hard:
      'carnaval, festa junina, pedido de casamento, festa do pijama, soprar as velinhas, quadrilha, festa surpresa, trio elétrico, amigo secreto, escola de samba, roda de samba, orquestra, karaokê, estátua viva, noite de Ano-Novo, chuva de arroz, globo espelhado, presépio',
  },
  'Ações e expressões': {
    easy:
      'dormir, chorar, dirigir, abraçar, comer, beber, correr, nadar, cantar, dançar, rir, ler, escrever, cair, beijar, voar',
    medium:
      'espirrar, roncar, trocar uma lâmpada, lavar a louça, passear com o cachorro, tirar uma selfie, meditar, tropeçar, acampar, mergulhar, plantar uma árvore, pedir carona, sonhar, espreguiçar, pintar a parede, empurrar o carro, atravessar a rua, coração partido, escalar uma montanha, segurar vela',
    hard:
      'pagar o pato, engolir sapo, pisar na bola, chutar o balde, quebrar o gelo, quebrar o galho, mão na roda, cabeça nas nuvens, pulga atrás da orelha, tirar o cavalo da chuva, encher linguiça, viajar na maionese, comer com os olhos, fazer vaquinha, lágrimas de crocodilo, falar pelos cotovelos, cair a ficha, enfiar o pé na jaca, boca de siri, acertar na mosca, agulha no palheiro, salvo pelo gongo, barata tonta, memória de elefante, vender o peixe, chover canivete, frio na barriga, mão de vaca, estômago de avestruz, mão no fogo, nadar contra a maré, luz no fim do túnel, contar carneirinhos, dançar na chuva, fazer cócegas, hipnotizar, cochichar, trocar o pneu, fazer as malas, perder o ônibus, chuva no piquenique, falta de luz, goteira no teto, primeiro dia de aula, mudança de casa, amor à primeira vista, dia da mentira, bagunça no quarto, banho de mangueira, câmera lenta, trabalho em equipe',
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

export const SEED_WORDS: Word[] = Object.entries(LISTS).flatMap(([category, difficulties]) =>
  Object.entries(difficulties).flatMap(([difficulty, words]) =>
    words.split(', ').map((text) => ({ id: toId(text), text, difficulty: difficulty as Difficulty, category })),
  ),
);
