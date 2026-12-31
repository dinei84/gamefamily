/** Remove acentos e diferenças de caixa, para comparar textos digitados por pessoas. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Nomes com a mesma chave são da mesma pessoa: "Zé  Maria" e "ze maria". */
export const nameKey = (name: string) => foldText(name).replace(/\s+/g, ' ').trim();
