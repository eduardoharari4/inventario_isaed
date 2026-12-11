import { CargoManual, Cliente, Empresa, Pago, Remision } from '../../shared/models/models';

export interface MovimientoCuenta {
  tipo: 'remision' | 'cargo' | 'pago';
  id: number; // id de la remisión, del cargo o del pago
  fecha: string; // yyyy-mm-dd
  concepto: string;
  cargo: number;
  abono: number;
  saldo: number; // saldo acumulado después del movimiento
}

export interface EstadoCuenta {
  empresa: Empresa | null;
  cliente: Cliente;
  fechaCorte: Date;
  movimientos: MovimientoCuenta[];
  totalCargos: number;
  totalAbonos: number;
  saldo: number;
}

/**
 * Arma el estado de cuenta con saldo acumulado. Usa el mismo criterio que
 * saldos_clientes(): remisiones activas por su subtotal + cargos manuales − pagos.
 */
export function armarEstadoCuenta(
  cliente: Cliente,
  empresa: Empresa | null,
  remisiones: Remision[],
  cargos: CargoManual[],
  pagos: Pago[]
): EstadoCuenta {
  type Base = Omit<MovimientoCuenta, 'saldo'> & { orden: number; creado: string };

  const base: Base[] = [
    ...remisiones
      .filter((r) => r.estado === 'activa')
      .map((r) => ({
        fecha: r.fecha,
        concepto: `Nota de remisión #${r.folio}`,
        cargo: Number(r.subtotal),
        abono: 0,
        tipo: 'remision' as const,
        id: r.id,
        orden: 0,
        creado: r.created_at
      })),
    ...cargos.map((c) => ({
      fecha: c.fecha,
      concepto: c.concepto ? `Cargo: ${c.concepto}` : 'Cargo',
      cargo: Number(c.monto),
      abono: 0,
      tipo: 'cargo' as const,
      id: c.id,
      orden: 0,
      creado: c.created_at
    })),
    ...pagos.map((p) => ({
      fecha: p.fecha,
      concepto: p.forma_pago ? `Pago (${p.forma_pago})` : 'Pago',
      cargo: 0,
      abono: Number(p.monto),
      tipo: 'pago' as const,
      id: p.id,
      orden: 1,
      creado: p.created_at
    }))
  ];

  // Cronológico; el mismo día, primero cargos y luego pagos.
  base.sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) || a.orden - b.orden || a.creado.localeCompare(b.creado)
  );

  let saldo = 0;
  const movimientos = base.map(({ tipo, id, fecha, concepto, cargo, abono }) => {
    saldo = redondear(saldo + cargo - abono);
    return { tipo, id, fecha, concepto, cargo, abono, saldo };
  });

  const totalCargos = redondear(movimientos.reduce((a, m) => a + m.cargo, 0));
  const totalAbonos = redondear(movimientos.reduce((a, m) => a + m.abono, 0));

  return {
    empresa,
    cliente,
    fechaCorte: new Date(),
    movimientos,
    totalCargos,
    totalAbonos,
    saldo: redondear(totalCargos - totalAbonos)
  };
}

const MAX_MOVIMIENTOS_TEXTO = 15;

/** Mensaje para WhatsApp (usa *negritas* de WhatsApp). */
export function textoWhatsApp(ec: EstadoCuenta): string {
  const lineas: string[] = [];
  const nombreEmpresa = ec.empresa?.nombre?.trim();

  lineas.push(`*Estado de cuenta${nombreEmpresa ? ' · ' + nombreEmpresa : ''}*`);
  lineas.push(`Cliente: ${ec.cliente.nombre}`);
  lineas.push(`Fecha de corte: ${fechaCorta(ec.fechaCorte)}`);
  lineas.push('');

  if (ec.movimientos.length === 0) {
    lineas.push('Sin movimientos registrados.');
  } else {
    let lista = ec.movimientos;
    if (lista.length > MAX_MOVIMIENTOS_TEXTO) {
      const omitidos = lista.length - MAX_MOVIMIENTOS_TEXTO;
      const anterior = lista[omitidos - 1];
      lista = lista.slice(omitidos);
      lineas.push(`Saldo anterior al ${fechaTexto(anterior.fecha)}: ${moneda(anterior.saldo)}`);
    }
    lineas.push('*Movimientos*');
    for (const m of lista) {
      const importe = m.cargo > 0 ? moneda(m.cargo) : `−${moneda(m.abono)}`;
      lineas.push(`${fechaTexto(m.fecha)} · ${m.concepto} · ${importe}`);
    }
  }

  lineas.push('');
  lineas.push(`Total de cargos: ${moneda(ec.totalCargos)}`);
  lineas.push(`Total de pagos: ${moneda(ec.totalAbonos)}`);
  if (ec.saldo > 0) {
    lineas.push(`*Saldo pendiente: ${moneda(ec.saldo)}*`);
  } else if (ec.saldo < 0) {
    lineas.push(`*Saldo a su favor: ${moneda(-ec.saldo)}*`);
  } else {
    lineas.push('*Su cuenta está al corriente. ¡Gracias!*');
  }
  lineas.push('');
  lineas.push('Cualquier duda, con gusto le atendemos.');
  return lineas.join('\n');
}

/**
 * Convierte un teléfono capturado a formato internacional para wa.me.
 * 10 dígitos se toman como celular de México (+52). Devuelve '' si no es válido.
 */
export function telefonoWhatsApp(telefono: string | null | undefined): string {
  const digitos = (telefono ?? '').replace(/\D/g, '');
  if (digitos.length === 10) return '52' + digitos;
  if (digitos.length >= 11 && digitos.length <= 15) return digitos;
  return '';
}

export function enlaceWhatsApp(telefono: string, texto: string): string {
  const destino = telefonoWhatsApp(telefono);
  return `https://wa.me/${destino}?text=${encodeURIComponent(texto)}`;
}

export function moneda(n: number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(n);
}

/** yyyy-mm-dd → dd/mm/yyyy, sin desfase de zona horaria. */
export function fechaTexto(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function fechaCorta(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}
