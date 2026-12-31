import type { MemoriaFigure } from '@gamefamily/shared';

const files = import.meta.glob<string>('./cards/*.webp', { eager: true, import: 'default' });

export const imageOf = (figure: MemoriaFigure) => files[`./cards/${figure}.webp`]!;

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
};
