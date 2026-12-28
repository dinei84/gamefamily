/** Remove acentos e diferenças de caixa, para comparar textos digitados por pessoas. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
