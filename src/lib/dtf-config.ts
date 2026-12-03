import { z } from "zod";

const preco = z.string()
  .trim()
  .regex(/^\d+(?:[.,]\d{1,2})?$/, "Informe um preço com até duas casas decimais.")
  .transform((value) => Number(value.replace(",", ".")))
  .pipe(z.number().min(0.01, "O preço deve ser maior que zero.").max(999999.99, "O preço máximo é R$ 999.999,99."));

export const dtfPricingSchema = z
  .object({ a4: preco, a3: preco, metro: preco })
  .refine((p) => p.a4 <= p.a3 && p.a3 <= p.metro, "O preço da A4 não pode passar o da A3, nem o da A3 o do metro.");
