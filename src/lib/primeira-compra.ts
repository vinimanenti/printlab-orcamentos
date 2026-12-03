import Decimal from "decimal.js";

export const DESCONTO_PRIMEIRA_COMPRA_PCT = 10;

export function descontoPrimeiraCompra(total: number): number {
  return new Decimal(total).times(DESCONTO_PRIMEIRA_COMPRA_PCT).div(100).toDecimalPlaces(2).toNumber();
}

const reais = (v: number) =>
  `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Linhas finais do texto do WhatsApp, com o desconto detalhado quando houver. */
export function linhasTotal(total: number, primeiraCompra: boolean): string[] {
  if (!primeiraCompra) return [`*Total: ${reais(total)}*`];
  const desconto = descontoPrimeiraCompra(total);
  return [
    `Subtotal: ${reais(total)}`,
    `Desconto de primeira compra (${DESCONTO_PRIMEIRA_COMPRA_PCT}%): ${reais(desconto)}`,
    `*Total: ${reais(total - desconto)}*`,
  ];
}
