import Decimal from "decimal.js";

export const DESCONTO_PRIMEIRA_COMPRA_PCT = 10;

/** Prazo de produção sugerido nos orçamentos, em dias úteis. */
export const PRAZO_PRODUCAO_PADRAO = 3;

export const TIPOS_PAGAMENTO = [
  "Pix",
  "Dinheiro",
  "Cartão de crédito",
  "Cartão de débito",
  "Boleto",
  "Transferência",
];

/** O que é combinado com o cliente além dos produtos. */
export type Condicoes = {
  primeiraCompra: boolean;
  /** NaN quando o valor digitado é inválido. */
  frete: number;
  pagamento: string;
  /** Prazo de produção em dias úteis. */
  prazoDias: number | null;
};

export function descontoPrimeiraCompra(total: number): number {
  return new Decimal(total).times(DESCONTO_PRIMEIRA_COMPRA_PCT).div(100).toDecimalPlaces(2).toNumber();
}

export function diasUteis(dias: number): string {
  return dias === 1 ? "1 dia útil" : `${dias} dias úteis`;
}

/** Valor final: o desconto de primeira compra vale só para os produtos, não para o frete. */
export function totalComCondicoes(subtotal: number, { primeiraCompra, frete }: Condicoes): number {
  return subtotal - (primeiraCompra ? descontoPrimeiraCompra(subtotal) : 0) + frete;
}

const reais = (v: number) =>
  `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Linhas finais do texto do WhatsApp: valores, pagamento e prazo. */
export function linhasCondicoes(subtotal: number, condicoes: Condicoes): string[] {
  const { primeiraCompra, frete, pagamento, prazoDias } = condicoes;
  const linhas: string[] = [];
  if (primeiraCompra || frete > 0) linhas.push(`Subtotal: ${reais(subtotal)}`);
  if (primeiraCompra) {
    linhas.push(
      `Desconto de primeira compra (${DESCONTO_PRIMEIRA_COMPRA_PCT}%): ${reais(descontoPrimeiraCompra(subtotal))}`,
    );
  }
  if (frete > 0) linhas.push(`Frete: ${reais(frete)}`);
  linhas.push(`*Total: ${reais(totalComCondicoes(subtotal, condicoes))}*`);
  if (pagamento) linhas.push(`Pagamento: ${pagamento}`);
  if (prazoDias !== null) linhas.push(`Prazo de produção: ${diasUteis(prazoDias)}`);
  return linhas;
}
