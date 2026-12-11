import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet, Router } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AuthService } from '../core/services/auth.service';
import { PantallaService } from '../core/services/pantalla.service';

interface AccesoInferior {
  ruta: string;
  icono: string;
  etiqueta: string;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    MatSidenavModule,
    MatToolbarModule,
    MatListModule,
    MatIconModule,
    MatButtonModule
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss'
})
export class ShellComponent {
  auth = inject(AuthService);
  pantalla = inject(PantallaService);
  private router = inject(Router);

  /** Secciones de la barra inferior en celular; el resto queda en "Más". */
  accesosInferiores(): AccesoInferior[] {
    const accesos: AccesoInferior[] = [
      { ruta: '/remisiones', icono: 'receipt_long', etiqueta: 'Remisiones' },
      { ruta: '/telas', icono: 'checkroom', etiqueta: 'Telas' }
    ];
    if (this.auth.esDueno()) {
      accesos.push({ ruta: '/saldos', icono: 'account_balance_wallet', etiqueta: 'Saldos' });
    } else if (this.auth.isAdmin()) {
      accesos.push({ ruta: '/clientes', icono: 'groups', etiqueta: 'Clientes' });
    }
    return accesos;
  }

  cerrarSiMovil(drawer: { close: () => void }) {
    if (this.pantalla.esMovil()) drawer.close();
  }

  async logout() {
    await this.auth.signOut();
    this.router.navigateByUrl('/login');
  }
}
