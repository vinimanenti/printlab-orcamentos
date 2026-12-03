/**
 * Verifica encaixe, preços e texto do orçamento DTF, e a limpeza de telefones.
 * Rode com: npm run test:calc
 */
import {
  calcularDtf,
  DEFAULT_DTF_PRICING,
  erroItemDtf,
  lerNumero,
  textoOrcamentoDtf,
} from "../src/lib/dtf";
import { descontoPrimeiraCompra, type Condicoes } from "../src/lib/condicoes";
import { dtfPricingSchema } from "../src/lib/dtf-config";
import { documentoValido, formatarDocumento, normalizarDocumento } from "../src/lib/documento";
import { formatarTelefone, normalizarTelefone, numeroWhatsApp } from "../src/lib/telefone";

const semCondicoes: Condicoes = { primeiraCompra: false, frete: 0, pagamento: "", prazoDias: null };

let failures = 0;
function check(label: string, actual: unknown, expected: unknown) {
  const ok =
    typeof actual === "number" && typeof expected === "number"
      ? Math.abs(actual - expected) <= 1e-9
      : actual === expected;
  if (!ok) failures++;
  console.log(
    `[${ok ? "PASS" : "FAIL"}] ${label}${ok ? "" : `  esperado=${JSON.stringify(expected)}  obtido=${JSON.stringify(actual)}`}`,
  );
}

const item = (larguraCm: number, alturaCm: number, quantidade = 1) => ({ larguraCm, alturaCm, quantidade });
const dtf = (...itens: ReturnType<typeof item>[]) => calcularDtf(itens, DEFAULT_DTF_PRICING);

console.log("\n=== DTF: tabela de conferência ===");
const casos: [string, ReturnType<typeof item>[], number, number][] = [
  ["1 de 5×5", [item(5, 5)], 5, 35],
  ["1 de 29×21,7 (A4)", [item(29, 21.7)], 21.7, 35],
  ["1 de 29×21,8 já é A3", [item(29, 21.8)], 21.8, 55],
  ["1 de 29×42 (A3)", [item(29, 42)], 42, 55],
  ["1 de 29×70, entre A3 e metro", [item(29, 70)], 70, 86.38],
  ["1 de 29×100", [item(29, 100)], 100, 120],
  ["1 de 29×250", [item(29, 250)], 250, 300],
  ["100 de 5×5, lado a lado", [item(5, 5, 100)], 105.7, 126.84],
  ["Arte deitada gasta menos comprimento", [item(10, 29)], 10, 35],
  ["2 de 14,35 cabem exatas em 29", [item(14.35, 14.35, 2)], 14.35, 35],
  ["2 de 14,4 não cabem lado a lado", [item(14.4, 14.4, 2)], 29.1, 55],
  ["Medidas diferentes dividem a fileira", [item(20, 10), item(5, 5)], 10, 35],
  ["Resto da fileira recebe o item seguinte", [item(9, 9, 4), item(9, 5, 2)], 18.3, 35],
];
for (const [label, itens, comprimento, total] of casos) {
  const r = dtf(...itens);
  check(`${label}: comprimento`, r?.comprimentoCm, comprimento);
  check(`${label}: total`, r?.total, total);
}
const dezLinhas = dtf(...Array.from({ length: 10 }, () => item(5, 20)));
check("10 linhas de 5×20 ficam em duas fileiras", dezLinhas?.comprimentoCm, 40.3);
check("1 linha com 10 de 5×20 custa o mesmo", dtf(item(5, 20, 10))?.comprimentoCm, 40.3);
const variados = dtf(item(5, 5, 33), item(7, 3, 17), item(12, 9, 5));
check("Preços dos itens somam o total", variados?.precosItens.reduce((s, p) => s + p, 0), variados?.total);
const inicio = Date.now();
const muitos = dtf(...Array.from({ length: 50 }, (_, i) => item(3 + i / 10, 4 + i / 5, 100000)));
check("50 medidas com 100 mil unidades em menos de 1 s", muitos !== null && Date.now() - inicio < 1000, true);

console.log("\n=== DTF: entradas ===");
check("Vírgula decimal", lerNumero("5,5"), 5.5);
check("Ponto decimal", lerNumero("5.5"), 5.5);
check("Vazio é inválido", Number.isNaN(lerNumero(" ")), true);
check("Item válido não tem erro", erroItemDtf(item(5, 5)), null);
check("30×30 não cabe", typeof erroItemDtf(item(30, 30)), "string");
check("30×10 cabe girado", erroItemDtf(item(30, 10)), null);
const invalidos = [
  [0, 5, 1], [-1, 5, 1], [5, NaN, 1], [5, Infinity, 1], [5, 5, 0],
  [5, 5, 1.5], [5, 5, NaN], [5, 5, 1e9], [5, 1e9, 1],
];
for (const [l, a, q] of invalidos) check(`Recusa ${l}×${a} × ${q}`, dtf(item(l, a, q)), null);
check("Sem itens não há orçamento", dtf(), null);

console.log("\n=== DTF: texto do WhatsApp ===");
check(
  "Texto do orçamento",
  textoOrcamentoDtf(
    [{ ...item(5, 5, 100), descricao: "Logo" }, { ...item(5.5, 3), descricao: "" }],
    126.84,
    "PrintLab",
    semCondicoes,
  ),
  "*Orçamento DTF — PrintLab*\n\n• 100 adesivos 5 × 5 cm — Logo\n• 1 adesivo 5,5 × 3 cm\n\n*Total: R$ 126,84*",
);

check(
  "Texto com frete, pagamento e prazo",
  textoOrcamentoDtf([{ ...item(5, 5, 100), descricao: "" }], 126.84, "PrintLab", {
    primeiraCompra: true,
    frete: 20,
    pagamento: "Pix",
    prazoDias: 3,
  })
    .split("\n")
    .slice(4)
    .join(" | "),
  [
    "Subtotal: R$ 126,84",
    "Desconto de primeira compra (10%): R$ 12,68",
    "Frete: R$ 20,00",
    "*Total: R$ 134,16*",
    "Pagamento: Pix",
    "Prazo de produção: 3 dias úteis",
  ].join(" | "),
);
check("10% de R$ 126,84", descontoPrimeiraCompra(126.84), 12.68);
check("10% de R$ 35,00", descontoPrimeiraCompra(35), 3.5);
check("Meio centavo arredonda para cima", descontoPrimeiraCompra(91.25), 9.13);
check(
  "Texto com desconto de primeira compra",
  textoOrcamentoDtf([{ ...item(5, 5, 100), descricao: "" }], 126.84, "PrintLab", {
    ...semCondicoes,
    primeiraCompra: true,
  }),
  [
    "*Orçamento DTF — PrintLab*",
    "",
    "• 100 adesivos 5 × 5 cm",
    "",
    "Subtotal: R$ 126,84",
    "Desconto de primeira compra (10%): R$ 12,68",
    "*Total: R$ 114,16*",
  ].join("\n"),
);

console.log("\n=== DTF: preços configuráveis ===");
check(
  "Aceita vírgula e ponto",
  JSON.stringify(dtfPricingSchema.safeParse({ a4: "35,50", a3: "55.25", metro: "120" }).data),
  JSON.stringify({ a4: 35.5, a3: 55.25, metro: 120 }),
);
for (const p of [
  { a4: "60", a3: "55", metro: "120" },
  { a4: "35", a3: "130", metro: "120" },
  { a4: "0", a3: "55", metro: "120" },
  { a4: "35", a3: "", metro: "120" },
  { a4: "35", a3: "55", metro: "1.234,56" },
]) {
  check(`Recusa preços ${JSON.stringify(p)}`, dtfPricingSchema.safeParse(p).success, false);
}

console.log("\n=== Telefones ===");
check("Remove máscara e +55", normalizarTelefone("+55 (11) 98765-4321"), "11987654321");
check("DDD 55 não é confundido com o país", normalizarTelefone("(55) 99999-1234"), "55999991234");
check("WhatsApp com DDD 55", numeroWhatsApp("(55) 99999-1234"), "5555999991234");
check("WhatsApp já com país", numeroWhatsApp("+55 11 98765-4321"), "5511987654321");
check("Celular formatado", formatarTelefone("11987654321"), "(11) 98765-4321");
check("Fixo formatado", formatarTelefone("1133334444"), "(11) 3333-4444");
check("Fora do padrão fica como está", formatarTelefone("a combinar"), "a combinar");

console.log("=== CPF e CNPJ ===");
check("CPF formatado", formatarDocumento("12345678909"), "123.456.789-09");
check("CNPJ formatado", formatarDocumento("11222333000181"), "11.222.333/0001-81");
check("CNPJ com letras", formatarDocumento("12abc34501de35"), "12.ABC.345/01DE-35");
check("CNPJ com letras é válido", documentoValido(normalizarDocumento("12.ABC.345/01DE-35")), true);
check("CPF com letra é recusado", documentoValido("1234567890A"), false);
check("Documento incompleto é recusado", documentoValido("123456"), false);

console.log(`\n${failures === 0 ? "✓ Tudo OK" : "✗ " + failures + " falhas"}\n`);
process.exit(failures === 0 ? 0 : 1);
