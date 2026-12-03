import Decimal from "decimal.js";

export type DtfItemInput = { larguraCm: number; alturaCm: number; quantidade: number };
export type DtfPricing = { a4: number; a3: number; metro: number };
export type DtfResultado = {
  /** Comprimento de rolo usado pelo pedido inteiro. */
  comprimentoCm: number;
  total: number;
  /** Parte do total que cabe a cada item, na ordem recebida. A soma é igual ao total. */
  precosItens: number[];
};

export const LARGURA_UTIL_CM = 29;
export const ESPACO_CM = 0.3;
export const COMPRIMENTO_A4_CM = 21.7;
export const COMPRIMENTO_A3_CM = 42;
export const MAX_ITENS_DTF = 50;
export const DEFAULT_DTF_PRICING: Readonly<DtfPricing> = { a4: 35, a3: 55, metro: 120 };

/** Converte os preços salvos em ConfiguracaoSistema; sem configuração, usa os padrões. */
export function precosDtf(
  config: { dtfPrecoA4: unknown; dtfPrecoA3: unknown; dtfPrecoMetro: unknown } | null,
): DtfPricing {
  return config
    ? { a4: Number(config.dtfPrecoA4), a3: Number(config.dtfPrecoA3), metro: Number(config.dtfPrecoMetro) }
    : DEFAULT_DTF_PRICING;
}

const MAX_LADO_CM = 1000;
const MAX_QUANTIDADE = 100_000;

// O encaixe é feito em décimos de milímetro inteiros, para não acumular erro decimal.
const unidades = (cm: number) => Math.round(cm * 100);
const LARGURA = unidades(LARGURA_UTIL_CM);
const ESPACO = unidades(ESPACO_CM);

/** Lê um número digitado com vírgula ou ponto. Texto vazio ou inválido vira NaN. */
export function lerNumero(texto: string): number {
  const limpo = texto.trim().replace(",", ".");
  return limpo === "" ? NaN : Number(limpo);
}

export function erroItemDtf({ larguraCm, alturaCm, quantidade }: DtfItemInput): string | null {
  if (!(unidades(larguraCm) > 0) || !(unidades(alturaCm) > 0)) return "Informe a largura e a altura.";
  if (!Number.isInteger(quantidade) || quantidade < 1) return "Informe a quantidade.";
  if (quantidade > MAX_QUANTIDADE) return "A quantidade máxima é 100.000.";
  if (unidades(Math.min(larguraCm, alturaCm)) > LARGURA) {
    return `Não cabe no rolo: um dos lados precisa ter até ${LARGURA_UTIL_CM} cm.`;
  }
  if (Math.max(larguraCm, alturaCm) > MAX_LADO_CM) return "O lado maior pode ter até 10 metros.";
  return null;
}

type Grupo = { largura: number; altura: number; quantidade: number };

/** Preenche as fileiras da arte mais alta para a mais baixa e devolve o comprimento usado. */
function encaixar(grupos: Grupo[]): number {
  // Fileiras com a mesma sobra são contadas juntas, para o tempo não depender da quantidade.
  let fileiras: { livre: number; total: number }[] = [];
  let comprimento = -ESPACO;

  for (const g of [...grupos].sort((a, b) => b.altura - a.altura || b.largura - a.largura)) {
    const passo = g.largura + ESPACO;
    let resta = g.quantidade;
    const proximas: typeof fileiras = [];

    const ocupar = (livre: number, total: number) => {
      const porFileira = Math.floor(livre / passo);
      const cheias = porFileira > 0 ? Math.min(total, Math.floor(resta / porFileira)) : 0;
      resta -= cheias * porFileira;
      if (cheias > 0) proximas.push({ livre: livre - porFileira * passo, total: cheias });
      let sobram = total - cheias;
      if (sobram > 0 && porFileira > 0 && resta > 0) {
        proximas.push({ livre: livre - resta * passo, total: 1 });
        resta = 0;
        sobram--;
      }
      if (sobram > 0) proximas.push({ livre, total: sobram });
    };

    for (const f of fileiras) ocupar(f.livre, f.total);
    if (resta > 0) {
      const porFileira = Math.floor((LARGURA + ESPACO) / passo);
      const novas = Math.ceil(resta / porFileira);
      comprimento += novas * (g.altura + ESPACO);
      ocupar(LARGURA + ESPACO, novas);
    }
    fileiras = proximas;
  }
  return comprimento;
}

function menorComprimento(itens: DtfItemInput[]): number {
  // Medidas iguais são um grupo só, mesmo digitadas em linhas separadas ou invertidas.
  const porMedida = new Map<string, { menor: number; maior: number; quantidade: number }>();
  for (const it of itens) {
    const [menor, maior] = [unidades(it.larguraCm), unidades(it.alturaCm)].sort((a, b) => a - b);
    const chave = `${menor}x${maior}`;
    const atual = porMedida.get(chave);
    if (atual) atual.quantidade += it.quantidade;
    else porMedida.set(chave, { menor, maior, quantidade: it.quantidade });
  }

  const medidas = [...porMedida.values()];
  const emPe = (m: (typeof medidas)[number]): Grupo => ({ largura: m.menor, altura: m.maior, quantidade: m.quantidade });
  const deitada = (m: (typeof medidas)[number]): Grupo =>
    m.maior <= LARGURA ? { largura: m.maior, altura: m.menor, quantidade: m.quantidade } : emPe(m);

  // Com poucas medidas testa todas as rotações; com muitas, só as três mais promissoras.
  if (medidas.length <= 8) {
    let melhor = Infinity;
    for (let combinacao = 0; combinacao < 2 ** medidas.length; combinacao++) {
      melhor = Math.min(melhor, encaixar(medidas.map((m, i) => ((combinacao >> i) & 1 ? deitada(m) : emPe(m)))));
    }
    return melhor;
  }
  const individual = medidas.map((m) => (encaixar([deitada(m)]) < encaixar([emPe(m)]) ? deitada(m) : emPe(m)));
  return Math.min(encaixar(medidas.map(emPe)), encaixar(medidas.map(deitada)), encaixar(individual));
}

function precoPorComprimento(cm: number, { a4, a3, metro }: DtfPricing): number {
  if (cm <= COMPRIMENTO_A4_CM) return a4;
  if (cm <= COMPRIMENTO_A3_CM) return a3;
  const preco =
    cm <= 100
      ? new Decimal(metro).minus(a3).times(new Decimal(cm).minus(COMPRIMENTO_A3_CM)).div(100 - COMPRIMENTO_A3_CM).plus(a3)
      : new Decimal(metro).times(cm).div(100);
  return preco.toDecimalPlaces(2).toNumber();
}

/** Calcula o pedido inteiro. Devolve null se não houver itens ou se algum for inválido. */
export function calcularDtf(itens: DtfItemInput[], pricing: DtfPricing): DtfResultado | null {
  if (itens.length === 0 || itens.length > MAX_ITENS_DTF || itens.some((it) => erroItemDtf(it))) return null;

  const comprimentoCm = menorComprimento(itens) / 100;
  const total = precoPorComprimento(comprimentoCm, pricing);

  const areas = itens.map((it) => it.larguraCm * it.alturaCm * it.quantidade);
  const areaTotal = areas.reduce((s, a) => s + a, 0);
  const totalCentavos = Math.round(total * 100);
  const centavos = areas.map((a) => Math.floor((totalCentavos * a) / areaTotal));
  centavos[centavos.length - 1] += totalCentavos - centavos.reduce((s, c) => s + c, 0);

  return { comprimentoCm, total, precosItens: centavos.map((c) => c / 100) };
}

export const DESCONTO_PRIMEIRA_COMPRA_PCT = 10;

export function descontoPrimeiraCompra(total: number): number {
  return new Decimal(total).times(DESCONTO_PRIMEIRA_COMPRA_PCT).div(100).toDecimalPlaces(2).toNumber();
}

export function textoOrcamentoDtf(
  itens: (DtfItemInput & { descricao: string })[],
  total: number,
  empresa: string,
  primeiraCompra = false,
): string {
  const n = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const reais = (v: number) =>
    `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const linhas = itens.map(({ larguraCm, alturaCm, quantidade, descricao }) => {
    const nome = descricao.trim() ? ` — ${descricao.trim()}` : "";
    return `• ${n(quantidade)} ${quantidade === 1 ? "adesivo" : "adesivos"} ${n(larguraCm)} × ${n(alturaCm)} cm${nome}`;
  });
  const desconto = primeiraCompra ? descontoPrimeiraCompra(total) : 0;
  const detalhe = primeiraCompra
    ? [`Subtotal: ${reais(total)}`, `Desconto de primeira compra (${DESCONTO_PRIMEIRA_COMPRA_PCT}%): ${reais(desconto)}`]
    : [];
  return [`*Orçamento DTF — ${empresa}*`, "", ...linhas, "", ...detalhe, `*Total: ${reais(total - desconto)}*`].join("\n");
}
