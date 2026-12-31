import type { MemoriaFigure } from '@gamefamily/shared';

const files = import.meta.glob<string>('./cards/*/*.webp', { eager: true, import: 'default' });
const images = new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.webp$/g, ''), url]));

export const imageOf = (figure: MemoriaFigure) => images.get(figure)!;

export const FIGURE_NAMES: Record<MemoriaFigure, string> = {
  fliperama: 'Fliperama',
  cogumelo: 'Cogumelo',
  controle: 'Controle',
  estrela: 'Estrela',
  coracao: 'Coração',
  bau: 'Baú',
  chave: 'Chave',
  pocao: 'Poção',
  cartucho: 'Cartucho',
  espada: 'Espada',
  fantasma: 'Fantasma',
  portatil: 'Videogame portátil',
  trofeu: 'Troféu',
  escudo: 'Escudo',
  moeda: 'Moeda',
  caveira: 'Caveira',
  pistola: 'Pistola espacial',
  bomba: 'Bomba',
  fone: 'Fone de ouvido',
  oculos: 'Óculos de realidade virtual',
  alvo: 'Alvo',
  pato: 'Pato de borracha',
  estilingue: 'Estilingue',
  varinha: 'Varinha mágica',
  pizza: 'Pizza',
  martelo: 'Martelo de brinquedo',
  mapa: 'Mapa do tesouro',
  despertador: 'Despertador',
  picole: 'Picolé',
  disco: 'Disco voador',
  queijo: 'Queijo',
  dinamite: 'Dinamite',
  lata: 'Lata de conserva',
  chapeu: 'Chapéu de bruxa',
  joinha: 'Joinha',
  bigorna: 'Bigorna',
  mel: 'Pote de mel',
  lupa: 'Lupa',
  osso: 'Osso',
  televisao: 'Televisão',
};
