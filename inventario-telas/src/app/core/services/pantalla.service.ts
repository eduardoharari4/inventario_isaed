import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver } from '@angular/cdk/layout';
import { map } from 'rxjs/operators';

/** Ancho máximo (px) que se considera celular. Debe coincidir con $movil en styles.scss. */
export const ANCHO_MOVIL = 599.98;

@Injectable({ providedIn: 'root' })
export class PantallaService {
  private breakpoints = inject(BreakpointObserver);

  /** true en celulares (vista de tarjetas, barra inferior, botón flotante). */
  readonly esMovil = toSignal(
    this.breakpoints
      .observe(`(max-width: ${ANCHO_MOVIL}px)`)
      .pipe(map((r) => r.matches)),
    { initialValue: window.matchMedia(`(max-width: ${ANCHO_MOVIL}px)`).matches }
  );
}
