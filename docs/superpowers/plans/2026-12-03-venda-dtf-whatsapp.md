# Venda DTF pelo WhatsApp — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cotar DTF, fechar a venda na própria calculadora e acompanhar o pedido até o rastreio.

**Architecture:** O cálculo é função pura em `src/lib/dtf.ts`, usada pela tela e refeita no servidor. Uma server action cria orçamento aprovado e pedido na mesma transação. Painel e página do pedido já existentes ganham rastreio.

**Tech Stack:** Next.js 16, React 19, Prisma 7, Postgres, Base UI, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-03-venda-dtf-whatsapp-design.md`

## Global Constraints

- Nunca rodar migração, seed ou servidor local contra o `DATABASE_URL` do `.env`; sempre sobrescrever com o banco local.
- Migração só acrescenta colunas; única alteração de dados é a limpeza dos telefones.
- Largura útil 29 cm; espaço 0,3 cm; A4 21,7 cm = R$ 35; A3 42 cm = R$ 55; metro = R$ 120.
- Textos em português; componentes de `src/components/ui`.

## Review Focus

- Dez artes de mesmo tamanho em dez linhas custam o mesmo que uma linha com quantidade 10 (Task 1).
- Medida digitada com vírgula (`5,5`) é aceita (Task 1).
- Preço alterado pelo ADM com a calculadora aberta: a venda é recusada com aviso, não gravada com valor diferente do cotado (Task 3).
- Clique duplo em "Fechar venda" gera um só pedido (Task 3).
- Campo com dois telefones não é juntado em um número só pela migração (Task 2).

---

### Task 1: Cálculo e texto DTF

**Files:** Modify `src/lib/dtf.ts`, `src/lib/dtf-config.ts`; Test `scripts/verificar-calculadoras.ts` (`npm run test:calc`)

**Interfaces — Produces:**
- `DtfItemInput = { larguraCm: number; alturaCm: number; quantidade: number }`, `DtfPricing = { a4: number; a3: number; metro: number }`, `DEFAULT_DTF_PRICING`
- `lerNumero(texto: string): number`; `erroItemDtf(item): string | null`
- `calcularDtf(itens, pricing): { comprimentoCm: number; total: number; precosItens: number[] } | null`
- `textoOrcamentoDtf(itens: (DtfItemInput & { descricao: string })[], total: number, empresa: string): string`
- `dtfPricingSchema` com `a4`, `a3`, `metro` e regra A4 ≤ A3 ≤ metro

- [ ] Trocar os testes DTF pela tabela de conferência da spec, mais: 10 linhas de 5×20 = 1 linha com 10; medidas diferentes dividindo fileira; arte de 30×30 recusada; soma de `precosItens` = total; texto exato da spec. Rodar e ver falhar.
- [ ] Implementar. Encaixe em inteiros (0,1 mm): juntar medidas iguais, testar as combinações de rotação, preencher fileiras por altura decrescente. Rodar e ver passar.

### Task 2: Banco, telefone e preços

**Files:** Modify `prisma/schema.prisma`, `src/lib/actions/dtf.ts`, `src/app/configuracoes/dtf/*`, `src/components/whatsapp-button.tsx`; Create `prisma/migrations/20261203120000_venda_dtf/migration.sql`, `src/lib/telefone.ts`

**Interfaces — Produces:**
- Colunas `ConfiguracaoSistema.dtfPrecoA4/dtfPrecoA3/dtfPrecoMetro`, `Pedido.codigoRastreio String?`, `Orcamento.chaveVenda String? @unique`
- `normalizarTelefone(v): string`, `formatarTelefone(v): string`, `numeroWhatsApp(v): string`

- [ ] Testes de telefone: `+55 (11) 98765-4321` → `11987654321`; DDD 55 (`55 99999-1234`) vira `5555999991234` no WhatsApp. Ver falhar, implementar, ver passar.
- [ ] Migração aplicada no banco local com telefones antigos de exemplo, incluindo um campo com dois números, que deve ficar intacto.
- [ ] Tela de preços com os três valores.

### Task 3: Fechar venda e comissão

**Files:** Create `src/lib/actions/vendas-dtf.ts`, `src/components/cliente-picker.tsx`, `src/app/calculadora/fechar-venda-dialog.tsx`; Modify `src/app/calculadora/dtf-form.tsx`, `dtf.css` (remover), `page.tsx`, `src/lib/actions/clientes.ts`, `src/lib/actions/pedidos.ts`

**Interfaces — Produces:**
- `fecharVendaDtf(input): Promise<{ ok: true; id: string } | { error: string }>`; `input` = `{ chave, clienteId, vendedorId?, prazoDias, desconto, observacoes, totalCotado, itens }`
- `<ClientePicker value onChange />`, com `ClienteResumo = { id; nome; telefone }`
- `cadastrarClienteRapido({ nome, telefone, confirmar })`

- [ ] Implementar as regras da seção 2 da spec e trocar o vendedor na conversão de orçamento (`orcamento.vendedorId`).
- [ ] Verificar no navegador, com banco local: venda por VEN, venda por ADM em nome de VEN, mesma `chave` duas vezes, preço alterado, comissão na entrega.

### Task 4: Painel e rastreio

**Files:** Modify `src/app/producao/page.tsx`, `src/app/pedidos/[id]/page.tsx`, `avisar-cliente.tsx`, `src/lib/actions/pedidos.ts`, `src/app/page.tsx`; Create `src/components/rastreio-form.tsx`

**Interfaces — Produces:** `salvarRastreio(pedidoId: string, codigo: string): Promise<PedidoActionResult>`

- [ ] Implementar as seções 4 e 5 da spec. Verificar no navegador: salvar código no painel, mensagem "Pedido enviado" com o código, avançar status.

### Task 5: Clientes e orçamento comum

**Files:** Modify `src/app/clientes/*`, `src/lib/actions/clientes.ts`, `src/app/orcamentos/novo/*`

- [ ] Implementar a seção 6 da spec. O formulário de cliente não pode perder o que foi digitado quando há erro. Verificar no navegador.

### Task 6: Fechamento

- [ ] `npm run test:calc`, `npx tsc --noEmit`, `npm run lint` (sem problemas novos além dos 9 atuais), `npx next build`. Atualizar `docs/03-schema-banco.md` e `docs/04-calculadoras.md`.
