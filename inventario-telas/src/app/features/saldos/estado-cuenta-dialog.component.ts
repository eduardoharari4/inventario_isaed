import { Component, Inject, computed, signal } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ClientesService } from '../clientes/clientes.service';
import { EmpresaService } from '../empresa/empresa.service';
import { RemisionesService } from '../remisiones/remisiones.service';
import { PagosService } from '../pagos/pagos.service';
import { CargosManualesService } from '../pagos/cargos-manuales.service';
import {
  EstadoCuenta,
  armarEstadoCuenta,
  enlaceWhatsApp,
  fechaTexto,
  telefonoWhatsApp,
  textoWhatsApp
} from './estado-cuenta';

type ModuloPdf = typeof import('./estado-cuenta-pdf');

@Component({
  selector: 'app-estado-cuenta-dialog',
  standalone: true,
  imports: [
    CurrencyPipe,
    FormsModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTooltipModule
  ],
  templateUrl: './estado-cuenta-dialog.component.html',
  styleUrl: './estado-cuenta-dialog.component.scss'
})
export class EstadoCuentaDialogComponent {
  cargando = signal(true);
  error = signal('');
  estado = signal<EstadoCuenta | null>(null);
  telefono = signal('');
  texto = computed(() => {
    const ec = this.estado();
    return ec ? textoWhatsApp(ec) : '';
  });
  telefonoValido = computed(() => telefonoWhatsApp(this.telefono()) !== '');
  /** En celulares se puede mandar el PDF directo a WhatsApp con el menú de compartir. */
  puedeCompartirArchivo = signal(false);

  readonly fechaTexto = fechaTexto;
  private pdf: ModuloPdf | null = null;

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: { clienteId: number; clienteNombre: string },
    private clientesService: ClientesService,
    private empresaService: EmpresaService,
    private remisionesService: RemisionesService,
    private pagosService: PagosService,
    private cargosService: CargosManualesService,
    private snackBar: MatSnackBar
  ) {
    this.cargar();
  }

  private async cargar() {
    try {
      const id = this.data.clienteId;
      const [cliente, empresa, remisiones, cargos, pagos] = await Promise.all([
        this.clientesService.obtener(id),
        this.empresaService.obtener().catch(() => null),
        this.remisionesService.listarPorCliente(id),
        this.cargosService.listarPorCliente(id),
        this.pagosService.listarPorCliente(id)
      ]);
      this.estado.set(armarEstadoCuenta(cliente, empresa, remisiones, cargos, pagos));
      this.telefono.set(cliente.telefono ?? '');

      // Precarga el generador de PDF para que compartir funcione al primer clic.
      this.pdf = await import('./estado-cuenta-pdf');
      const prueba = new File([''], 'prueba.pdf', { type: 'application/pdf' });
      this.puedeCompartirArchivo.set(!!navigator.canShare?.({ files: [prueba] }));
    } catch {
      this.error.set('No se pudo cargar el estado de cuenta.');
    } finally {
      this.cargando.set(false);
    }
  }

  enviarWhatsApp() {
    window.open(enlaceWhatsApp(this.telefono(), this.texto()), '_blank', 'noopener');
  }

  async copiarTexto() {
    try {
      await navigator.clipboard.writeText(this.texto());
      this.snackBar.open('Texto copiado', undefined, { duration: 2000 });
    } catch {
      this.snackBar.open('No se pudo copiar', 'Cerrar', { duration: 3000 });
    }
  }

  descargarPdf() {
    const ec = this.estado();
    if (!ec || !this.pdf) return;
    const blob = this.pdf.generarPdfEstadoCuenta(ec);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = this.pdf.nombreArchivoEstadoCuenta(ec);
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async compartirPdf() {
    const ec = this.estado();
    if (!ec || !this.pdf) return;
    const archivo = new File(
      [this.pdf.generarPdfEstadoCuenta(ec)],
      this.pdf.nombreArchivoEstadoCuenta(ec),
      { type: 'application/pdf' }
    );
    try {
      await navigator.share({ files: [archivo], title: 'Estado de cuenta' });
    } catch (e: unknown) {
      // AbortError = el usuario cerró el menú de compartir; no es un error.
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        this.snackBar.open('No se pudo compartir; se descargará el PDF', 'Cerrar', {
          duration: 4000
        });
        this.descargarPdf();
      }
    }
  }
}
