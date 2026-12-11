import { Component, inject, signal } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TelasService } from './telas.service';
import { Tela } from '../../shared/models/models';
import { TelaFormDialogComponent } from './tela-form-dialog.component';
import { mensajeError } from '../../shared/utils/errors';
import { AuthService } from '../../core/services/auth.service';
import { MatSortModule, Sort } from '@angular/material/sort';
import { ordenarPor } from '../../shared/utils/orden';
import { PantallaService } from '../../core/services/pantalla.service';
import { OpcionOrden, OrdenMenuComponent } from '../../shared/components/orden-menu.component';

interface TelaFila extends Tela {
  rollosDisponibles: number;
  metrosDisponibles: number;
}

@Component({
  selector: 'app-telas-list',
  standalone: true,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    FormsModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatTableModule,
    MatSortModule,
    MatButtonToggleModule,
    MatTooltipModule,
    RouterLink,
    OrdenMenuComponent,
    MatDialogModule
  ],
  templateUrl: './telas-list.component.html',
  styleUrl: './telas-list.component.scss'
})
export class TelasListComponent {
  filas = signal<TelaFila[]>([]);
  filtro = signal('');
  cargando = signal(true);
  exportando = signal(false);
  /** 'existencia' = telas con rollos disponibles; 'agotadas' = telas en 0. */
  vista = signal<'existencia' | 'agotadas'>('existencia');
  readonly auth = inject(AuthService);
  orden = signal<Sort | null>(null);
  readonly pantalla = inject(PantallaService);

  opcionesOrden(): OpcionOrden[] {
    const opciones: OpcionOrden[] = [
      { etiqueta: 'Nombre (A–Z)', active: 'nombre', direction: 'asc' },
      { etiqueta: 'Nombre (Z–A)', active: 'nombre', direction: 'desc' },
      { etiqueta: 'Más metros', active: 'metros', direction: 'desc' },
      { etiqueta: 'Menos metros', active: 'metros', direction: 'asc' },
      { etiqueta: 'Más rollos', active: 'rollos', direction: 'desc' },
      { etiqueta: 'Color', active: 'color', direction: 'asc' }
    ];
    if (this.auth.esDueno()) {
      opciones.push({ etiqueta: 'Mayor costo de inventario', active: 'costo', direction: 'desc' });
    }
    return opciones;
  }

  /** Costos y totales solo los ve el dueño. */
  columnas(): string[] {
    return this.auth.esDueno()
      ? ['nombre', 'composicion', 'color', 'precio', 'rollos', 'metros', 'costo', 'acciones']
      : ['nombre', 'composicion', 'color', 'rollos', 'metros', 'acciones'];
  }

  constructor(
    private telasService: TelasService,
    private dialog: MatDialog,
    private snackBar: MatSnackBar,
    private router: Router
  ) {
    this.cargar();
  }

  async cargar() {
    this.cargando.set(true);
    try {
      const [telas, disponibilidad] = await Promise.all([
        this.telasService.listar(),
        this.telasService.disponibilidadPorTela()
      ]);
      this.filas.set(
        telas.map((t) => {
          const d = disponibilidad.get(t.id);
          return { ...t, rollosDisponibles: d?.rollos ?? 0, metrosDisponibles: d?.metros ?? 0 };
        })
      );
    } catch {
      this.snackBar.open('No se pudieron cargar las telas', 'Cerrar', { duration: 4000 });
    } finally {
      this.cargando.set(false);
    }
  }

  private agotada(t: TelaFila): boolean {
    return t.rollosDisponibles === 0;
  }

  conteoExistencia(): number {
    return this.filas().filter((t) => !this.agotada(t)).length;
  }

  conteoAgotadas(): number {
    return this.filas().filter((t) => this.agotada(t)).length;
  }

  filasFiltradas(): TelaFila[] {
    const enAgotadas = this.vista() === 'agotadas';
    const base = this.filas().filter((t) => this.agotada(t) === enAgotadas);
    const f = this.filtro().trim().toLowerCase();
    const filtradas = !f
      ? base
      : base.filter(
          (t) =>
            t.nombre.toLowerCase().includes(f) ||
            t.composicion.toLowerCase().includes(f) ||
            t.color.toLowerCase().includes(f)
        );
    return ordenarPor(filtradas, this.orden(), (t, col) => {
      switch (col) {
        case 'precio': return Number(t.precio_costo);
        case 'rollos': return t.rollosDisponibles;
        case 'metros': return t.metrosDisponibles;
        case 'costo': return t.metrosDisponibles * Number(t.precio_costo);
        case 'composicion': return t.composicion;
        case 'color': return t.color;
        default: return t.nombre;
      }
    });
  }

  totalRollos(): number {
    return this.filasFiltradas().reduce((acc, t) => acc + t.rollosDisponibles, 0);
  }

  totalMetros(): number {
    return this.filasFiltradas().reduce((acc, t) => acc + t.metrosDisponibles, 0);
  }

  totalCosto(): number {
    return this.filasFiltradas().reduce(
      (acc, t) => acc + t.metrosDisponibles * Number(t.precio_costo),
      0
    );
  }

  async descargarExcel() {
    this.exportando.set(true);
    try {
      // Carga diferida: la librería de Excel solo se descarga al usar el botón.
      const { exportarInventarioExcel } = await import('./telas-excel');
      await exportarInventarioExcel(this.filas(), this.auth.esDueno());
    } catch {
      this.snackBar.open('No se pudo generar el archivo de Excel', 'Cerrar', { duration: 4000 });
    } finally {
      this.exportando.set(false);
    }
  }

  abrirDetalle(tela: TelaFila) {
    this.router.navigate(['/telas', tela.id]);
  }

  abrirNuevaTela() {
    const ref = this.dialog.open(TelaFormDialogComponent, { width: '400px' });
    ref.afterClosed().subscribe((creada) => {
      if (creada) this.cargar();
    });
  }

  async eliminar(tela: TelaFila, event: Event) {
    event.stopPropagation();
    if (!confirm(`¿Borrar la tela "${tela.nombre}"? Esto también borra sus rollos disponibles. No se puede deshacer.`)) {
      return;
    }
    try {
      await this.telasService.eliminar(tela.id);
      await this.cargar();
    } catch (e: unknown) {
      this.snackBar.open(mensajeError(e, 'esta tela'), 'Cerrar', { duration: 6000 });
    }
  }
}
