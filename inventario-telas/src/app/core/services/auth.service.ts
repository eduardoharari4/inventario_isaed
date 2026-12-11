import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Session } from '@supabase/supabase-js';
import { SupabaseService } from './supabase.service';
import { Profile } from '../../shared/models/models';

/** La sesión dura como máximo 2 horas desde que se inicia; después se cierra sola. */
const DURACION_MAXIMA_SESION_MS = 2 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly session = signal<Session | null>(null);
  readonly profile = signal<Profile | null>(null);
  /** true mientras se resuelve la sesión inicial al cargar la app. */
  readonly loading = signal(true);

  private router = inject(Router);
  private timerExpiracion: ReturnType<typeof setTimeout> | null = null;

  constructor(private supabase: SupabaseService) {
    this.supabase.client.auth.onAuthStateChange((_event, session) => {
      // Sesión que ya pasó de las 2 horas (p. ej. al reabrir el navegador):
      // se trata como si no hubiera sesión y se cierra en segundo plano.
      // (No se llama a signOut aquí dentro: supabase-js no lo permite en este callback.)
      if (session && this.sesionVencida(session)) {
        session = null;
        setTimeout(() => this.cerrarPorExpiracion());
      }

      this.session.set(session);
      this.programarExpiracion(session);
      if (session) {
        this.loadProfile(session.user.id);
      } else {
        this.profile.set(null);
        this.loading.set(false);
      }
    });

    // Los timers se pausan si la computadora se duerme o la pestaña queda en
    // segundo plano; al regresar se revisa de nuevo.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.revisarExpiracion();
    });
    setInterval(() => this.revisarExpiracion(), 60_000);
  }

  /** Momento en que inició la sesión (último login con contraseña). */
  private inicioSesion(session: Session): number {
    const ultimoLogin = session.user.last_sign_in_at;
    return ultimoLogin ? new Date(ultimoLogin).getTime() : Date.now();
  }

  private sesionVencida(session: Session): boolean {
    return Date.now() - this.inicioSesion(session) >= DURACION_MAXIMA_SESION_MS;
  }

  private programarExpiracion(session: Session | null) {
    if (this.timerExpiracion) clearTimeout(this.timerExpiracion);
    this.timerExpiracion = null;
    if (!session) return;
    const restante = this.inicioSesion(session) + DURACION_MAXIMA_SESION_MS - Date.now();
    this.timerExpiracion = setTimeout(() => this.revisarExpiracion(), Math.max(restante, 0));
  }

  private revisarExpiracion() {
    const session = this.session();
    if (session && this.sesionVencida(session)) this.cerrarPorExpiracion();
  }

  private async cerrarPorExpiracion() {
    await this.signOut();
    this.router.navigate(['/login'], { queryParams: { expirada: 1 } });
  }

  private async loadProfile(userId: string) {
    const { data } = await this.supabase.client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    this.profile.set(data as Profile | null);
    this.loading.set(false);
  }

  isAdmin(): boolean {
    return this.profile()?.rol === 'admin';
  }

  /** Solo el dueño ve saldos de clientes, reporte del negocio, costos y totales. */
  esDueno(): boolean {
    return this.profile()?.es_dueno === true;
  }

  async signIn(email: string, password: string) {
    const { error } = await this.supabase.client.auth.signInWithPassword({ email, password });
    if (error) throw error;
  }

  async signUp(email: string, password: string, nombre: string) {
    const { error } = await this.supabase.client.auth.signUp({
      email,
      password,
      options: { data: { nombre } }
    });
    if (error) throw error;
  }

  async signOut() {
    await this.supabase.client.auth.signOut();
  }
}
