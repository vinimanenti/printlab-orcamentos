export type EnderecoDados = {
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  uf: string;
};

export function formatarEndereco(e: EnderecoDados): string {
  const complemento = e.complemento ? `, ${e.complemento}` : "";
  const cep = e.cep.replace(/^(\d{5})(\d{3})$/, "$1-$2");
  return `${e.logradouro}, ${e.numero}${complemento} — ${e.bairro}, ${e.cidade}/${e.uf}, CEP ${cep}`;
}
