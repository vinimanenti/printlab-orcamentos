import "server-only";
import sharp from "sharp";

const LADO_MAIOR_PX = 1600;

/**
 * Converte logos SVG e WebP para PNG. O PDF só aceita PNG e JPG, e um SVG
 * servido como veio poderia executar código no navegador.
 */
export async function prepararLogo(file: File): Promise<File> {
  const svg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  if (!svg && file.type !== "image/webp") return file;

  const entrada = Buffer.from(await file.arrayBuffer());
  try {
    let imagem = sharp(entrada);
    if (svg) {
      // SVG não tem resolução própria: desenha já no tamanho final, para não borrar.
      const { width = 1, height = 1 } = await imagem.metadata();
      const density = Math.min(100_000, Math.max(1, (72 * LADO_MAIOR_PX) / Math.max(width, height)));
      imagem = sharp(entrada, { density });
    }
    const png = await imagem
      .resize(LADO_MAIOR_PX, LADO_MAIOR_PX, { fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return new File([new Uint8Array(png)], file.name.replace(/\.[^.]*$/, "") + ".png", { type: "image/png" });
  } catch (e) {
    console.error("Erro ao converter logo:", e);
    throw new Error("Não foi possível ler a imagem. Confira o arquivo e tente novamente.");
  }
}
