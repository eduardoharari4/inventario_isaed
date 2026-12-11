import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import { EstadoCuenta, fechaCorta, fechaTexto, moneda } from './estado-cuenta';

const AZUL: [number, number, number] = [44, 74, 140]; // --brand-primary
const GRIS: [number, number, number] = [91, 98, 114];

/** Genera el PDF del estado de cuenta (carta, vertical). */
export function generarPdfEstadoCuenta(ec: EstadoCuenta): Blob {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const ancho = doc.internal.pageSize.getWidth();
  const margen = 40;
  let y = margen;

  // Membrete de la empresa.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...AZUL);
  doc.text(ec.empresa?.nombre || 'Estado de cuenta', margen, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  const datosEmpresa = [
    ec.empresa?.rfc ? `RFC: ${ec.empresa.rfc}` : '',
    ec.empresa?.direccion ?? '',
    ec.empresa?.telefono ? `Tel. ${ec.empresa.telefono}` : ''
  ].filter(Boolean);
  datosEmpresa.forEach((linea, i) => doc.text(linea, margen, y + 22 + i * 12));

  // Título a la derecha.
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 20, 20);
  doc.text('ESTADO DE CUENTA', ancho - margen, y + 6, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  doc.text(`Fecha de corte: ${fechaCorta(ec.fechaCorte)}`, ancho - margen, y + 22, {
    align: 'right'
  });

  y += 30 + Math.max(datosEmpresa.length, 1) * 12;
  doc.setDrawColor(...AZUL);
  doc.setLineWidth(1.5);
  doc.line(margen, y, ancho - margen, y);
  y += 20;

  // Cliente.
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  doc.text('CLIENTE', margen, y);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(20, 20, 20);
  doc.text(ec.cliente.nombre, margen, y + 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...GRIS);
  const datosCliente = [
    [ec.cliente.domicilio, ec.cliente.ciudad].filter(Boolean).join(', '),
    ec.cliente.telefono ? `Tel. ${ec.cliente.telefono}` : ''
  ].filter(Boolean);
  datosCliente.forEach((linea, i) => doc.text(linea, margen, y + 29 + i * 12));

  // Recuadro de saldo.
  const cajaAncho = 180;
  const cajaX = ancho - margen - cajaAncho;
  doc.setFillColor(...AZUL);
  doc.roundedRect(cajaX, y - 10, cajaAncho, 46, 4, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  const etiquetaSaldo = ec.saldo < 0 ? 'SALDO A SU FAVOR' : 'SALDO PENDIENTE';
  doc.text(etiquetaSaldo, cajaX + cajaAncho / 2, y + 5, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(moneda(Math.abs(ec.saldo)), cajaX + cajaAncho / 2, y + 25, { align: 'center' });
  doc.setFont('helvetica', 'normal');

  y += 29 + Math.max(datosCliente.length, 1) * 12 + 14;

  // Movimientos.
  autoTable(doc, {
    startY: y,
    margin: { left: margen, right: margen },
    head: [['Fecha', 'Concepto', 'Cargo', 'Pago', 'Saldo']],
    body: ec.movimientos.length
      ? ec.movimientos.map((m) => [
          fechaTexto(m.fecha),
          m.concepto,
          m.cargo ? moneda(m.cargo) : '',
          m.abono ? moneda(m.abono) : '',
          moneda(m.saldo)
        ])
      : [[{ content: 'Sin movimientos registrados.', colSpan: 5 }]],
    foot: [['', 'Totales', moneda(ec.totalCargos), moneda(ec.totalAbonos), moneda(ec.saldo)]],
    theme: 'striped',
    styles: { fontSize: 9, cellPadding: 5, textColor: [30, 30, 30] },
    headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [235, 238, 245], textColor: [20, 20, 20], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 70 },
      2: { halign: 'right', cellWidth: 80 },
      3: { halign: 'right', cellWidth: 80 },
      4: { halign: 'right', cellWidth: 85 }
    },
    didParseCell: (data) => {
      if (data.section !== 'body' && data.column.index >= 2) data.cell.styles.halign = 'right';
    }
  });

  // Pie de página con número de página.
  const paginas = doc.getNumberOfPages();
  const alto = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(...GRIS);
    doc.text('Gracias por su preferencia.', margen, alto - 20);
    doc.text(`Página ${i} de ${paginas}`, ancho - margen, alto - 20, { align: 'right' });
  }

  return doc.output('blob');
}

export function nombreArchivoEstadoCuenta(ec: EstadoCuenta): string {
  const cliente = ec.cliente.nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  const d = ec.fechaCorte;
  const fecha = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return `estado-de-cuenta-${cliente || 'cliente'}-${fecha}.pdf`;
}
