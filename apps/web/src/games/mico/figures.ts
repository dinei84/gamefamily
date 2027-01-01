import { MICO_ANIMALS, MICO_CARD, type MicoFigure } from '@gamefamily/shared';

const files = import.meta.glob<string>('./cards/*.webp', { eager: true, import: 'default' });
const images = new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.webp$/g, ''), url]));

export const MICO_FIGURES: readonly MicoFigure[] = [MICO_CARD, ...MICO_ANIMALS];

export const imageOf = (figure: MicoFigure) => images.get(figure)!;

export const FIGURE_NAMES: Record<MicoFigure, string> = {
  mico: 'Mico',
  cachorro: 'Cachorro',
  coelho: 'Coelho',
  coruja: 'Coruja',
  tigre: 'Tigre',
  elefante: 'Elefante',
  girafa: 'Girafa',
  ourico: 'Ouriço',
  guaxinim: 'Guaxinim',
  ovelha: 'Ovelha',
  raposa: 'Raposa',
  urso: 'Urso',
  sapo: 'Sapo',
  panda: 'Panda',
  gato: 'Gato',
  coala: 'Coala',
  porco: 'Porco',
  pato: 'Pato',
  leao: 'Leão',
  pinguim: 'Pinguim',
};
