import "server-only";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";

// No PDF o logo tem menos de 1 cm de altura; isto já sobra.
const LADO_MAIOR_PX = 1000;

/** Logo da empresa pronto para usar como `src` de imagem, ou null se não houver. */
export async function lerLogo(): Promise<string | null> {
  const logo = await prisma.empresaLogo.findUnique({ where: { id: "singleton" } });
  return logo?.dataUrl ?? null;
}

/**
 * Converte o arquivo enviado (SVG, PNG, JPG ou WebP) para PNG. O PDF só aceita
 * PNG e JPG, e um SVG guardado como veio poderia executar código no navegador.
 */
export async function converterLogo(file: File): Promise<string> {
  const entrada = Buffer.from(await file.arrayBuffer());
  const { format, width = 1, height = 1 } = await sharp(entrada).metadata();
  // SVG não tem resolução própria: desenha já no tamanho final, para não borrar.
  const density =
    format === "svg"
      ? Math.min(100_000, Math.max(1, (72 * LADO_MAIOR_PX) / Math.max(width, height)))
      : undefined;
  const png = await sharp(entrada, { density })
    .rotate()
    .resize(LADO_MAIOR_PX, LADO_MAIOR_PX, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
