/** Só os dígitos, com DDD e sem o código do Brasil. É assim que o telefone é salvo. */
export function normalizarTelefone(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  return /^55\d{10,11}$/.test(digitos) ? digitos.slice(2) : digitos;
}

/** (11) 98765-4321. O que não for um número brasileiro com DDD volta como veio. */
export function formatarTelefone(valor: string): string {
  const d = normalizarTelefone(valor);
  if (d.length !== 10 && d.length !== 11) return valor;
  return `(${d.slice(0, 2)}) ${d.slice(2, -4)}-${d.slice(-4)}`;
}

/** Número no formato do wa.me, com o código do país. */
export function numeroWhatsApp(valor: string): string {
  const d = normalizarTelefone(valor);
  return d.length === 10 || d.length === 11 ? `55${d}` : d;
}
