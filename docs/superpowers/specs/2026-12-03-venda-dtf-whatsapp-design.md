# Venda DTF pelo WhatsApp: da cotação ao rastreio

Itens marcados **(proposta)** foram decididos por quem escreveu o documento, não pelo dono do sistema.

## Objetivo

As vendas da PrintLab são fechadas pelo WhatsApp e o vendedor recebe comissão sobre cada venda. O vendedor precisa informar medida e quantidade, copiar o orçamento, e registrar a venda quando o cliente aceita. A partir daí o pedido aparece no painel de execução e recebe o código de rastreio.

## Fora do escopo

- Salvar cotações DTF que não fecharam.
- Preço ou perfil de revendedor (deixa de existir).
- Consulta automática aos Correios ou transportadoras.
- Mudar as calculadoras por m² e por cartela.

O projeto falha se fechar uma venda exigir passar pelas etapas do orçamento comum, ou se a comissão for para a pessoa errada.

## Abordagens

- **A. Fechar a venda na calculadora (escolhida pelo dono).** Copia, negocia e registra só o que fechou. Rápida; não guarda cotações perdidas.
- **B. Salvar toda cotação como orçamento.** Guarda o histórico de perdas, mas acrescenta passos a cada atendimento.

## 1. Calculadora DTF

Cada adesivo tem largura (cm), altura (cm), quantidade e descrição opcional. É possível adicionar vários. Saem o seletor cliente/revendedor e a foto, que não era salva nem enviada **(proposta)**.

### Encaixe

- Largura útil: 29 cm. Espaço entre artes: 3 mm, nos dois sentidos, sem espaço após a última.
- As artes ficam lado a lado. Cada medida pode girar 90°, na posição que gastar menos comprimento **(proposta)**.
- Medidas diferentes podem dividir a mesma fileira: ordenar por altura, preencher as fileiras já abertas e só então abrir outra **(proposta)**.
- Arte que não cabe em 29 cm em nenhuma posição é recusada com mensagem clara.

### Preço, pelo comprimento total do pedido

| Comprimento | Preço |
|---|---|
| até 21,7 cm (A4) | R$ 35,00 |
| até 42 cm (A3) **(proposta: 29 × 42)** | R$ 55,00 |
| entre 42 e 100 cm | `55 + (120 − 55) × (comprimento − 42) / 58` |
| acima de 100 cm | R$ 120,00 por metro, proporcional **(proposta)** |

O total é arredondado para centavos só no fim. Os três preços continuam editáveis em Configurações, pelo ADM, com A4 ≤ A3 ≤ metro.

Conferência:

| Pedido | Comprimento | Total |
|---|---|---|
| 1 de 5×5 | 5 cm | R$ 35,00 |
| 1 de 29×21,7 | 21,7 cm | R$ 35,00 |
| 1 de 29×42 | 42 cm | R$ 55,00 |
| 1 de 29×70 | 70 cm | R$ 86,38 |
| 1 de 29×100 | 100 cm | R$ 120,00 |
| 100 de 5×5 | 105,7 cm | R$ 126,84 |

### Texto para o WhatsApp

Botão "Copiar para WhatsApp" e botão para abrir o WhatsApp, ambos com a mesma formatação. Sem detalhes técnicos **(proposta)**:

```
*Orçamento DTF — PrintLab*

• 100 adesivos 5 × 5 cm — Logo

*Total: R$ 126,84*
```

## 2. Fechar venda

O botão abre uma janela com:

- cliente: buscar por nome ou telefone, ou cadastrar ali com nome e telefone;
- prazo em dias, desconto em reais e observações, todos opcionais **(proposta: desconto, porque o preço é negociado no WhatsApp)**;
- vendedor: quem está logado. O ADM pode escolher outro **(proposta)**.

Regras:

- Só ADM e VEN fecham vendas.
- O servidor recalcula o preço com os valores configurados; não confia no total enviado pela tela.
- Orçamento (já aprovado) e pedido são criados juntos, em uma transação. O clique duplo não pode gerar dois pedidos.
- O total é dividido entre os itens pela área, com o ajuste de centavos no último.
- Os itens não têm material nem impressão do catálogo. Etapas: impressão, recorte e embalagem **(proposta)**.
- Ao terminar, abre o pedido criado.

## 3. Comissão

Continua sendo criada na entrega, com a porcentagem do cadastro do vendedor e sobre o total do pedido, já com desconto. Correção: ao converter um orçamento comum, o pedido passa a ficar com o vendedor do orçamento, e não com quem clicou em converter. Pedidos antigos não mudam.

## 4. Pedidos em execução

O painel `/producao` já existe. Passa a se chamar "Pedidos em execução" e ganha destaque na página inicial. Cada cartão mostra cliente, itens (medida e quantidade), vendedor, prazo, atraso e rastreio, e permite avançar o status ali mesmo.

## 5. Rastreio

- Campo de texto no pedido, editável no cartão e na página do pedido por ADM, VEN (só nos próprios pedidos) e PRO.
- Com o pedido "Pronto" e rastreio preenchido, a mensagem ao cliente usa o modelo "Pedido enviado", com o código. Sem rastreio, continua "Pronto para retirada".
- Com o pedido "Entregue", a mensagem passa a ser a de agradecimento **(proposta)**.
- Não há status novo **(proposta)**.

## 6. Clientes e orçamento comum

- Endereço de entrega opcional no cadastro, exibido no pedido. Se começar a preencher, só o complemento é opcional.
- Busca por telefone: hoje falha quando o número foi salvo com parênteses ou traço. Telefones passam a ser salvos só com dígitos, inclusive os já cadastrados, e exibidos formatados.
- Avisar, sem impedir, quando o telefone já pertence a outro cliente.
- Orçamento comum: o primeiro cliente da lista vem selecionado, o que permite salvar para a pessoa errada. Passa a começar vazio e a usar a mesma busca e cadastro rápido de "Fechar venda".

## Restrições

- O `.env` local aponta para o banco Supabase em uso. Desenvolvimento e testes usam um banco local; nada de migração ou seed contra o Supabase a partir desta máquina.
- A publicação roda as migrações antes de o site novo entrar no ar. Elas devem apenas acrescentar colunas; as colunas antigas de preço DTF ficam no banco, sem uso.
- Seguir os componentes, a identidade visual e o formato de ações já existentes, e a documentação do Next.js em `node_modules/next/dist/docs/`.

## A critério de quem constrói

Organização dos arquivos, aparência dos detalhes e ordem de construção. O cálculo de encaixe e preço deve ser função pura, coberta por testes com a tabela de conferência.
