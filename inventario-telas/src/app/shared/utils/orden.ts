import { Sort } from '@angular/material/sort';

export type ValorOrden = string | number | null | undefined;

/**
 * Ordena una copia de `lista` según el encabezado elegido en una tabla con matSort.
 * `valor` devuelve, para cada fila, el dato de la columna activa.
 * Textos: orden alfabético en español, ignorando mayúsculas y acentos.
 */
export function ordenarPor<T>(
  lista: T[],
  orden: Sort | null,
  valor: (fila: T, columna: string) => ValorOrden
): T[] {
  if (!orden || !orden.active || orden.direction === '') return lista;
  const signo = orden.direction === 'asc' ? 1 : -1;
  return [...lista].sort((a, b) => {
    const va = valor(a, orden.active);
    const vb = valor(b, orden.active);
    // Vacíos siempre al final.
    if (va == null || va === '') return vb == null || vb === '' ? 0 : 1;
    if (vb == null || vb === '') return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * signo;
    return String(va).localeCompare(String(vb), 'es', { sensitivity: 'base', numeric: true }) * signo;
  });
}
