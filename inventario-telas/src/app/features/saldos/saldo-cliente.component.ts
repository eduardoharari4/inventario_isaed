import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ClientesService } from '../clientes/clientes.service';
import { RemisionesService } from '../remisiones/remisiones.service';
import { PagosService } from '../pagos/pagos.service';
import { CargosManualesService } from '../pagos/cargos-manuales.service';
import { PagoFormDialogComponent } from '../pagos/pago-form-dialog.component';
import { CargoFormDialogComponent } from '../pagos/cargo-form-dialog.component';
import { EstadoCuentaDialogComponent } from './estado-cuenta-dialog.component';
import {
  EstadoCuenta,
  MovimientoCuenta,
  armarEstadoCuenta,
  fechaTexto,
  telefonoWhatsApp
} from './estado-cuenta';

/** Pantalla completa de un cliente: saldo, movimientos y acciones de cobranza. */
@Component({
  selector: 'app-saldo-cliente',
  standalone: true,
  imports: [
    CurrencyPipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    MatDialogModule
  ],
  templateUrl: './saldo-cliente.component.html',
  styleUrl: './saldo-cliente.component.scss'
})
export class SaldoClienteComponent {
  private clientesService = inject(ClientesService);
  private remisionesService = inject(RemisionesService);
  private pagosService = inject(PagosService);
  private cargosService = inject(CargosManualesService);
  private dialog = inject(MatDialog);
  private snackBar = inject(MatSnackBar);

  cargando = signal(true);
  estado = signal<EstadoCuenta | null>(null);
  /** Movimientos del más reciente al más antiguo. */
  movimientos = computed(() => [...(this.estado()?.movimientos ?? [])].reverse());
  telefonoLlamada = computed(() => (this.estado()?.cliente.telefono ?? '').replace(/[^\d+]/g, ''));
  tieneWhatsApp = computed(() => telefonoWhatsApp(this.estado()?.cliente.telefono) !== '');

  readonly fechaTexto = fechaTexto;
  private clienteId: number;

  constructor(route: ActivatedRoute) {
    this.clienteId = Number(route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  async cargar() {
    try {
      const id = this.clienteId;
      const [cliente, remisiones, cargos, pagos] = await Promise.all([
        this.clientesService.obtener(id),
        this.remisionesService.listarPorCliente(id),
        this.cargosService.listarPorCliente(id),
        this.pagosService.listarPorCliente(id)
      ]);
      this.estado.set(armarEstadoCuenta(cliente, null, remisiones, cargos, pagos));
    } catch {
      this.snackBar.open('No se pudo cargar el cliente', 'Cerrar', { duration: 4000 });
    } finally {
      this.cargando.set(false);
    }
  }

  private datosDialogo() {
    return { clienteId: this.clienteId, clienteNombre: this.estado()?.cliente.nombre ?? '' };
  }

  registrarPago() {
    this.dialog
      .open(PagoFormDialogComponent, { width: '400px', data: this.datosDialogo() })
      .afterClosed()
      .subscribe((ok) => ok && this.cargar());
  }

  registrarCargo() {
    this.dialog
      .open(CargoFormDialogComponent, { width: '400px', data: this.datosDialogo() })
      .afterClosed()
      .subscribe((ok) => ok && this.cargar());
  }

  abrirEstadoCuenta() {
    this.dialog.open(EstadoCuentaDialogComponent, {
      width: '760px',
      maxWidth: '95vw',
      data: this.datosDialogo()
    });
  }

  async eliminar(m: MovimientoCuenta) {
    const esPago = m.tipo === 'pago';
    const aviso = esPago
      ? '¿Borrar este pago? El saldo del cliente subirá de nuevo. No se puede deshacer.'
      : '¿Borrar este cargo? El saldo del cliente bajará. No se puede deshacer.';
    if (!confirm(aviso)) return;
    try {
      if (esPago) await this.pagosService.eliminar(m.id);
      else await this.cargosService.eliminar(m.id);
      await this.cargar();
    } catch {
      this.snackBar.open('No se pudo borrar', 'Cerrar', { duration: 4000 });
    }
  }
}
