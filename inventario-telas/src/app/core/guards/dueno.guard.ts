import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { waitUntilAuthResolved } from './wait-auth';

/** Solo deja pasar al dueño del negocio (profiles.es_dueno). */
export const duenoGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await waitUntilAuthResolved(auth);

  if (!auth.session()) {
    return router.parseUrl('/login');
  }
  if (auth.esDueno()) {
    return true;
  }
  return router.parseUrl('/');
};
