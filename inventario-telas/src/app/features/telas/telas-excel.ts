import { Workbook, Worksheet } from 'exceljs';
import { Tela } from '../../shared/models/models';

export interface TelaInventarioExcel extends Tela {
  rollosDisponibles: number;
  metrosDisponibles: number;
}

const FORMATO_MONEDA = '"$"#,##0.00';
const FORMATO_METROS = '#,##0.00';

/**
 * Genera y descarga un .xlsx con el inventario de telas:
 * hoja "Con existencia" y hoja "Agotadas".
 * Con `verCostos` (solo el dueño) incluye costos y la fila de totales.
 */
export async function exportarInventarioExcel(
  filas: TelaInventarioExcel[],
  verCostos: boolean
): Promise<void> {
  const libro = new Workbook();
  libro.created = new Date();

  const conExistencia = filas.filter((t) => t.rollosDisponibles > 0);
  const agotadas = filas.filter((t) => t.rollosDisponibles === 0);

  llenarHoja(libro.addWorksheet('Con existencia'), conExistencia, verCostos, verCostos);
  llenarHoja(libro.addWorksheet('Agotadas'), agotadas, verCostos, false);

  const buffer = await libro.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  descargar(blob, `inventario-telas-${fechaHoy()}.xlsx`);
}

function llenarHoja(
  hoja: Worksheet,
  filas: TelaInventarioExcel[],
  verCostos: boolean,
  conTotales: boolean
) {
  hoja.columns = [
    { header: 'Nombre', key: 'nombre', width: 28 },
    { header: 'Composición', key: 'composicion', width: 24 },
    { header: 'Color', key: 'color', width: 16 },
    { header: 'Rollos disp.', key: 'rollos', width: 12 },
    { header: 'Metros disp.', key: 'metros', width: 14, style: { numFmt: FORMATO_METROS } },
    ...(verCostos
      ? [
          { header: 'Costo/metro', key: 'precio', width: 14, style: { numFmt: FORMATO_MONEDA } },
          { header: 'Costo inventario', key: 'costo', width: 18, style: { numFmt: FORMATO_MONEDA } }
        ]
      : [])
  ];

  for (const t of filas) {
    hoja.addRow({
      nombre: t.nombre,
      composicion: t.composicion,
      color: t.color,
      rollos: t.rollosDisponibles,
      metros: t.metrosDisponibles,
      ...(verCostos
        ? {
            precio: Number(t.precio_costo),
            costo: t.metrosDisponibles * Number(t.precio_costo)
          }
        : {})
    });
  }

  const encabezado = hoja.getRow(1);
  encabezado.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  encabezado.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2C4A8C' } };
  encabezado.alignment = { vertical: 'middle' };
  hoja.views = [{ state: 'frozen', ySplit: 1 }];

  if (filas.length > 0) {
    hoja.autoFilter = { from: 'A1', to: { row: 1, column: hoja.columnCount } };
  }

  if (conTotales && filas.length > 0) {
    const ultima = filas.length + 1;
    const total = hoja.addRow({
      nombre: 'Total',
      rollos: { formula: `SUM(D2:D${ultima})` },
      metros: { formula: `SUM(E2:E${ultima})` },
      costo: { formula: `SUM(G2:G${ultima})` }
    });
    total.font = { bold: true };
    total.border = { top: { style: 'thin' } };
  }
}

function fechaHoy(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
