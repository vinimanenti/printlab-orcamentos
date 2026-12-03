"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/session";
import { documentoValido, normalizarDocumento } from "@/lib/documento";
import { normalizarTelefone } from "@/lib/telefone";
import { filtroBuscaCliente } from "@/lib/cliente-busca";

/**
 * Server actions de clientes.
 *
 * Regras (spec §27):
 *  - ADM e VEN podem criar/editar clientes.
 *  - PRO e FIN podem apenas visualizar.
 */

export type ClienteResumo = { id: string; nome: string; telefone: string; documento: string | null };

/** Outro cliente já usa o telefone. Para salvar mesmo assim, reenvie `telefone` como confirmação. */
export type TelefoneDuplicado = { cliente: ClienteResumo; telefone: string };

export type ClienteActionResult =
  | { ok: true; id?: string }
  | { error: string; duplicado?: TelefoneDuplicado };

const resumo = { id: true, nome: true, telefone: true, documento: true } as const;

async function denyIfNotSalesperson(): Promise<ClienteActionResult | null> {
  const user = await verifySession();
  if (user.perfil === "PRO" || user.perfil === "FIN") {
    return { error: "Apenas vendedores e administradores podem editar clientes." };
  }
  return null;
}

const telefoneSchema = z
  .string()
  .transform(normalizarTelefone)
  .refine((v) => v.length >= 8 && v.length <= 15, "Informe um telefone válido, com DDD.");

const texto = (max: number) => z.string().trim().max(max);

/** Endereço opcional: se algum campo vier preenchido, só o complemento pode ficar vazio. */
const enderecoSchema = z
  .object({
    cep: texto(10).transform((v) => v.replace(/\D/g, "")),
    logradouro: texto(150),
    numero: texto(20),
    complemento: texto(100),
    bairro: texto(100),
    cidade: texto(100),
    uf: texto(2).toUpperCase(),
  })
  .transform((e, ctx) => {
    if (Object.values(e).every((v) => v === "")) return null;
    const { complemento, ...obrigatorios } = e;
    if (Object.values(obrigatorios).some((v) => v === "")) {
      ctx.addIssue({ code: "custom", message: "Complete o endereço de entrega ou deixe todo em branco." });
    } else if (e.cep.length !== 8) {
      ctx.addIssue({ code: "custom", message: "O CEP deve ter 8 dígitos." });
    } else if (!/^[A-Z]{2}$/.test(e.uf)) {
      ctx.addIssue({ code: "custom", message: "Informe a UF com duas letras." });
    }
    return { ...obrigatorios, complemento: complemento || null };
  });

async function avisoDuplicado(telefone: string, confirmado: string | undefined, idAtual?: string) {
  if (telefone === confirmado) return null;
  const donos = await prisma.cliente.findMany({
    where: { ativo: true, OR: [{ telefone }, { whatsapp: telefone }] },
    select: resumo,
  });
  // Ao editar sem trocar o telefone, não há o que avisar.
  if (donos.some((c) => c.id === idAtual) || donos.length === 0) return null;
  return {
    error: `Este telefone já é de ${donos[0].nome}.`,
    duplicado: { cliente: donos[0], telefone },
  };
}

const documentoSchema = z
  .string()
  .transform(normalizarDocumento)
  .refine((v) => v === "" || documentoValido(v), "CPF deve ter 11 dígitos e CNPJ, 14 caracteres.");

const clienteSchema = z.object({
  id: z.string().optional(),
  tipo: z.enum(["PF", "PJ"]),
  nome: z.string().trim().min(1, "Nome obrigatório").max(120),
  documento: documentoSchema,
  email: z.union([z.email("E-mail inválido"), z.literal("")]).optional(),
  telefone: telefoneSchema,
  whatsapp: z.literal("").or(telefoneSchema),
  endereco: enderecoSchema,
  observacoes: z.string().trim().max(2000).optional().or(z.literal("")),
  ativo: z.preprocess((v) => v === "on" || v === true || v === "true", z.boolean()),
});

export async function salvarCliente(
  _prev: ClienteActionResult | undefined,
  formData: FormData,
): Promise<ClienteActionResult> {
  const denied = await denyIfNotSalesperson();
  if (denied) return denied;

  const parsed = clienteSchema.safeParse({
    id: formData.get("id") || undefined,
    tipo: formData.get("tipo"),
    nome: formData.get("nome"),
    documento: formData.get("documento") ?? "",
    email: formData.get("email") ?? "",
    telefone: formData.get("telefone"),
    whatsapp: formData.get("whatsapp") ?? "",
    observacoes: formData.get("observacoes") ?? "",
    endereco: {
      cep: formData.get("cep") ?? "",
      logradouro: formData.get("logradouro") ?? "",
      numero: formData.get("numero") ?? "",
      complemento: formData.get("complemento") ?? "",
      bairro: formData.get("bairro") ?? "",
      cidade: formData.get("cidade") ?? "",
      uf: formData.get("uf") ?? "",
    },
    ativo: formData.get("ativo") ?? true,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  }
  const { id, ...rest } = parsed.data;
  const data = {
    tipo: rest.tipo,
    nome: rest.nome,
    documento: rest.documento || null,
    email: rest.email || null,
    telefone: rest.telefone,
    whatsapp: rest.whatsapp || null,
    observacoes: rest.observacoes || null,
    ativo: rest.ativo,
  };

  const endereco = rest.endereco ? { create: { ...rest.endereco, principal: true } } : undefined;

  try {
    const aviso = await avisoDuplicado(data.telefone, String(formData.get("confirmarTelefone") ?? ""), id);
    if (aviso) return aviso;

    if (id) {
      await prisma.$transaction([
        prisma.endereco.deleteMany({ where: { clienteId: id, principal: true } }),
        prisma.cliente.update({ where: { id }, data: { ...data, enderecos: endereco } }),
      ]);
      revalidatePath("/clientes");
      revalidatePath(`/clientes/${id}`);
      return { ok: true, id };
    }
    const novo = await prisma.cliente.create({ data: { ...data, enderecos: endereco } });
    revalidatePath("/clientes");
    return { ok: true, id: novo.id };
  } catch {
    return { error: "Erro ao salvar cliente." };
  }
}

/** Cadastro só com nome e telefone, usado no meio de uma venda. */
export async function cadastrarClienteRapido(input: {
  nome: string;
  telefone: string;
  confirmarTelefone?: string;
}): Promise<{ ok: true; cliente: ClienteResumo } | { error: string; duplicado?: TelefoneDuplicado }> {
  const denied = await denyIfNotSalesperson();
  if (denied && "error" in denied) return denied;

  const parsed = z
    .object({
      nome: z.string().trim().min(1, "Informe o nome do cliente.").max(120),
      telefone: telefoneSchema,
      confirmarTelefone: z.string().optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const { nome, telefone, confirmarTelefone } = parsed.data;

  try {
    const aviso = await avisoDuplicado(telefone, confirmarTelefone);
    if (aviso) return aviso;
    const cliente = await prisma.cliente.create({ data: { nome, telefone }, select: resumo });
    revalidatePath("/clientes");
    return { ok: true, cliente };
  } catch {
    return { error: "Erro ao salvar cliente." };
  }
}

export async function arquivarCliente(id: string) {
  const denied = await denyIfNotSalesperson();
  if (denied) return denied;
  await prisma.cliente.update({ where: { id }, data: { ativo: false } });
  revalidatePath("/clientes");
  return { ok: true } as const;
}

export async function reativarCliente(id: string) {
  const denied = await denyIfNotSalesperson();
  if (denied) return denied;
  await prisma.cliente.update({ where: { id }, data: { ativo: true } });
  revalidatePath("/clientes");
  return { ok: true } as const;
}

/** Clientes ativos por nome, telefone ou documento. Sem termo, os mais recentes. */
export async function buscarClientes(q: string): Promise<ClienteResumo[]> {
  await verifySession();
  return prisma.cliente.findMany({
    where: { ativo: true, ...filtroBuscaCliente(q) },
    select: resumo,
    take: 8,
    orderBy: q.trim() ? { nome: "asc" } : { criadoEm: "desc" },
  });
}
