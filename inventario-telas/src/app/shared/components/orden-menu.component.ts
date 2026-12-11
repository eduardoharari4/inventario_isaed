import { Component, input, model } from '@angular/core';
import { Sort } from '@angular/material/sort';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';

export interface OpcionOrden {
  etiqueta: string;
  active: string;
  direction: 'asc' | 'desc';
}

/**
 * Botón "Ordenar" para la vista de celular (donde no hay encabezados de tabla).
 * Comparte el mismo `Sort` que usa matSort en la vista de escritorio.
 * La primera opción se considera el orden por defecto.
 */
@Component({
  selector: 'app-orden-menu',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatMenuModule],
  template: `
    <button
      mat-icon-button
      [matMenuTriggerFor]="menu"
      [class.activo]="!esDefecto()"
      [attr.aria-label]="'Ordenar: ' + etiquetaActual()"
    >
      <mat-icon>sort</mat-icon>
    </button>
    <mat-menu #menu="matMenu">
      <div class="titulo-menu">Ordenar por</div>
      @for (o of opciones(); track o.etiqueta) {
        <button mat-menu-item (click)="orden.set({ active: o.active, direction: o.direction })">
          <mat-icon>{{ esActual(o) ? 'radio_button_checked' : 'radio_button_unchecked' }}</mat-icon>
          <span>{{ o.etiqueta }}</span>
        </button>
      }
    </mat-menu>
  `,
  styles: `
    .activo {
      color: var(--brand-primary);
      background: color-mix(in srgb, var(--brand-primary) 12%, transparent);
    }
    .titulo-menu {
      padding: 8px 16px 4px;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #5b6272;
    }
  `
})
export class OrdenMenuComponent {
  opciones = input.required<OpcionOrden[]>();
  orden = model<Sort | null>(null);

  esActual(o: OpcionOrden): boolean {
    const actual = this.orden();
    if (!actual || !actual.direction) return o === this.opciones()[0];
    return actual.active === o.active && actual.direction === o.direction;
  }

  esDefecto(): boolean {
    return this.esActual(this.opciones()[0]);
  }

  etiquetaActual(): string {
    return this.opciones().find((o) => this.esActual(o))?.etiqueta ?? '';
  }
}
