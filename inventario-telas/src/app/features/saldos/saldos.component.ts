import { Component, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { SaldosService } from './saldos.service';
import { PagosService } from '../pagos/pagos.service';
import { CargosManualesService } from '../pagos/cargos-manuales.service';
import { RemisionesService } from '../remisiones/remisiones.service';
import { SaldoCliente, Pago, CargoManual, Remision } from '../../shared/models/models';
import { PagoFormDialogComponent } from '../pagos/pago-form-dialog.component';
import { CargoFormDialogComponent } from '../pagos/cargo-form-dialog.component';
import { EstadoCuentaDialogComponent } from './estado-cuenta-dialog.component';
import { MatSelectModule } from '@angular/material/select';
import { ordenarPor } from '../../shared/utils/orden';
import { monedaCorta } from '../../shared/utils/moneda';
import { PantallaService } from '../../core/services/pantalla.service';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';

type OrdenSaldos = 'nombre-asc' | 'nombre-desc' | 'saldo-desc' | 'saldo-asc';

@Component({
  selector: 'app-saldos',
  standalone: true,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    MatDialogModule,
    MatExpansionModule,
    MatCheckboxModule,
    MatSelectModule,
    MatMenuModule,
    MatDividerModule
  ],
  templateUrl: './saldos.component.html',
  styleUrl: './saldos.component.scss'
})
export class SaldosComponent {
  saldos = signal<SaldoCliente[]>([]);
  filtro = signal('');
  soloConSaldo = signal(false);
  orden = signal<OrdenSaldos>('nombre-asc');
  readonly pantalla = inject(PantallaService);
  readonly corta = monedaCorta;
  readonly opcionesOrden: { valor: OrdenSaldos; etiqueta: string }[] = [
    { valor: 'nombre-asc', etiqueta: 'Nombre (A–Z)' },
    { valor: 'nombre-desc', etiqueta: 'Nombre (Z–A)' },
    { valor: 'saldo-desc', etiqueta: 'Saldo (mayor a menor)' },
    { valor: 'saldo-asc', etiqueta: 'Saldo (menor a mayor)' }
  ];
  cargando = signal(true);
  pagosPorCliente = signal<Map<number, Pago[]>>(new Map());
  cargosPorCliente = signal<Map<number, CargoManual[]>>(new Map());
  remisionesPorCliente = signal<Map<number, Remision[]>>(new Map());

  constructor(
    private saldosService: SaldosService,
    private pagosService: PagosService,
    private cargosService: CargosManualesService,
    private remisionesService: RemisionesService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar
  ) {
    this.cargar();
  }

  async cargar() {
    this.cargando.set(true);
    try {
      this.saldos.set(await this.saldosService.listar());
    } catch (e: unknown) {
      const detalle = e instanceof Error ? e.message : JSON.stringify(e);
      this.snackBar.open(`No se pudieron cargar los saldos: ${detalle}`, 'Cerrar', {
        duration: 10000
      });
    } finally {
      this.cargando.set(false);
    }
  }

  saldosFiltrados(): SaldoCliente[] {
    const f = this.filtro().trim().toLowerCase();
    const filtrados = this.saldos().filter((s) => {
      if (this.soloConSaldo() && s.saldo <= 0) return false;
      if (f && !s.nombre.toLowerCase().includes(f)) return false;
      return true;
    });
    const [active, direction] = this.orden().split('-') as [string, 'asc' | 'desc'];
    return ordenarPor(filtrados, { active, direction }, (s, col) =>
      col === 'saldo' ? Number(s.saldo) : s.nombre
    );
  }

  abrirEstadoCuenta(saldo: SaldoCliente, event: Event) {
    event.stopPropagation();
    this.dialog.open(EstadoCuentaDialogComponent, {
      width: '760px',
      maxWidth: '95vw',
      data: { clienteId: saldo.cliente_id, clienteNombre: saldo.nombre }
    });
  }

  totalCargos(): number {
    return this.saldosFiltrados().reduce((acc, s) => acc + Number(s.total_cargos), 0);
  }

  totalPagos(): number {
    return this.saldosFiltrados().reduce((acc, s) => acc + Number(s.total_pagos), 0);
  }

  totalSaldoPendiente(): number {
    return this.saldosFiltrados().reduce((acc, s) => acc + Math.max(0, Number(s.saldo)), 0);
  }

  async verHistorial(clienteId: number) {
    if (!this.pagosPorCliente().has(clienteId)) {
      const pagos = await this.pagosService.listarPorCliente(clienteId);
      const mapa = new Map(this.pagosPorCliente());
      mapa.set(clienteId, pagos);
      this.pagosPorCliente.set(mapa);
    }
    if (!this.cargosPorCliente().has(clienteId)) {
      const cargos = await this.cargosService.listarPorCliente(clienteId);
      const mapa = new Map(this.cargosPorCliente());
      mapa.set(clienteId, cargos);
      this.cargosPorCliente.set(mapa);
    }
    if (!this.remisionesPorCliente().has(clienteId)) {
      const remisiones = await this.remisionesService.listarPorCliente(clienteId);
      const mapa = new Map(this.remisionesPorCliente());
      mapa.set(clienteId, remisiones);
      this.remisionesPorCliente.set(mapa);
    }
  }

  historialDe(clienteId: number): Pago[] {
    return this.pagosPorCliente().get(clienteId) ?? [];
  }

  cargosDe(clienteId: number): CargoManual[] {
    return this.cargosPorCliente().get(clienteId) ?? [];
  }

  remisionesDe(clienteId: number): Remision[] {
    return this.remisionesPorCliente().get(clienteId) ?? [];
  }

  private invalidarCache(clienteId: number) {
    const pagos = new Map(this.pagosPorCliente());
    pagos.delete(clienteId);
    this.pagosPorCliente.set(pagos);

    const cargos = new Map(this.cargosPorCliente());
    cargos.delete(clienteId);
    this.cargosPorCliente.set(cargos);
  }

  registrarPago(saldo: SaldoCliente) {
    const ref = this.dialog.open(PagoFormDialogComponent, {
      width: '400px',
      data: { clienteId: saldo.cliente_id, clienteNombre: saldo.nombre }
    });
    ref.afterClosed().subscribe(async (ok) => {
      if (ok) {
        this.invalidarCache(saldo.cliente_id);
        await this.cargar();
        await this.verHistorial(saldo.cliente_id);
      }
    });
  }

  registrarCargo(saldo: SaldoCliente) {
    const ref = this.dialog.open(CargoFormDialogComponent, {
      width: '400px',
      data: { clienteId: saldo.cliente_id, clienteNombre: saldo.nombre }
    });
    ref.afterClosed().subscribe(async (ok) => {
      if (ok) {
        this.invalidarCache(saldo.cliente_id);
        await this.cargar();
        await this.verHistorial(saldo.cliente_id);
      }
    });
  }

  async eliminarPago(pago: Pago) {
    if (!confirm('¿Borrar este pago? El saldo del cliente subirá de nuevo. No se puede deshacer.')) {
      return;
    }
    try {
      await this.pagosService.eliminar(pago.id);
      this.invalidarCache(pago.cliente_id);
      await this.cargar();
      await this.verHistorial(pago.cliente_id);
    } catch {
      this.snackBar.open('No se pudo borrar el pago', 'Cerrar', { duration: 4000 });
    }
  }

  async eliminarCargo(cargo: CargoManual) {
    if (!confirm('¿Borrar este cargo? El saldo del cliente bajará. No se puede deshacer.')) {
      return;
    }
    try {
      await this.cargosService.eliminar(cargo.id);
      this.invalidarCache(cargo.cliente_id);
      await this.cargar();
      await this.verHistorial(cargo.cliente_id);
    } catch {
      this.snackBar.open('No se pudo borrar el cargo', 'Cerrar', { duration: 4000 });
    }
  }
}
