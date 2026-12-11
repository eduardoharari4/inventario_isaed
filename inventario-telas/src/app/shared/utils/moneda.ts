/** Moneda abreviada para espacios chicos: $16.49 M, $52.8 mil, $950.00. */
export function monedaCorta(n: number): string {
  const abs = Math.abs(n);
  const signo = n < 0 ? '-' : '';
  const fmt = (v: number, dec: number) =>
    v.toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: dec });
  if (abs >= 1_000_000) return `${signo}$${fmt(abs / 1_000_000, 2)} M`;
  if (abs >= 10_000) return `${signo}$${fmt(abs / 1_000, 1)} mil`;
  return `${signo}$${abs.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
