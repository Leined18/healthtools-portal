import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';
import {
  AuthenticatedProfileService,
  AuthenticatedUserProfile,
} from './authenticated-profile.service';
import { EmbeddedAppBridge } from './embedded-app-bridge';
import { ModuleCatalogItem, ModuleCatalogService } from './module-catalog.service';
import { NativeAuth } from './shell/native-auth.service';
import { isNativeShell, isReloadShortcut, serverOrigin } from './shell/shell';

@Component({
  imports: [],
  selector: 'app-root',
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class App implements OnInit {
  private readonly catalog = inject(ModuleCatalogService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly auth = inject(AuthService);
  private readonly profileService = inject(AuthenticatedProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly nativeAuth = inject(NativeAuth);
  private readonly server = serverOrigin();
  protected readonly native = isNativeShell();

  protected readonly modules = signal<ModuleCatalogItem[]>([]);
  protected readonly selectedModule = signal<ModuleCatalogItem | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly authenticated = signal(false);
  protected readonly profile = signal<AuthenticatedUserProfile | null>(null);
  protected readonly authError = signal<string | null>(null);
  protected readonly profileLoading = signal(false);
  /** Hay una versión nueva del portal descargada: se ofrece recargar en vez de hacerlo por sorpresa. */
  protected readonly updateReady = signal(false);
  /** Sin conexión, la PWA abre la interfaz, pero los datos siguen solo en el servidor. */
  protected readonly online = signal(navigator.onLine);
  protected readonly selectedModuleUrl = computed<SafeResourceUrl | null>(() => {
    const path = this.selectedModule()?.uiPath;
    if (!path) {
      return null;
    }

    try {
      // Las apps viven detrás del gateway: nunca se abre en el iframe una URL de otro servidor.
      const url = new URL(path, this.server);
      if (url.origin !== this.server || !url.pathname.startsWith('/')) {
        return null;
      }

      return this.sanitizer.bypassSecurityTrustResourceUrl(url.href);
    } catch {
      return null;
    }
  });

  constructor() {
    // Las apps abiertas en el iframe usan la sesión del portal: sin login propio ni ventanas emergentes.
    inject(EmbeddedAppBridge).start(() => this.login());
    this.nativeAuth.start(() =>
      this.authError.set('No se pudo completar el inicio de sesión. Inténtalo de nuevo.'),
    );

    const onOnline = () => {
      this.online.set(true);
      this.loadModules();
    };
    const onOffline = () => this.online.set(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    });

    if (this.native) {
      // En las apps instaladas no hay barra del navegador: F5 y Ctrl/Cmd+R recargan, como en la web.
      const onKeydown = (event: KeyboardEvent) => {
        if (isReloadShortcut(event)) {
          event.preventDefault();
          this.reload();
        }
      };
      window.addEventListener('keydown', onKeydown);
      inject(DestroyRef).onDestroy(() => window.removeEventListener('keydown', onKeydown));
    }

    const updates = inject(SwUpdate);
    if (updates.isEnabled) {
      updates.versionUpdates
        .pipe(
          filter((event) => event.type === 'VERSION_READY'),
          takeUntilDestroyed(),
        )
        .subscribe(() => this.updateReady.set(true));
      updates.unrecoverable.pipe(takeUntilDestroyed()).subscribe(() => this.reload());
    }
  }

  protected reload(): void {
    document.location.reload();
  }

  ngOnInit(): void {
    this.loadModules();
    this.auth.isAuthenticated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((authenticated) => {
        this.authenticated.set(authenticated);
        this.authError.set(null);
        if (authenticated) {
          this.loadProfile();
        } else {
          this.profile.set(null);
          this.profileLoading.set(false);
        }
      });
  }

  protected login(): void {
    this.authError.set(null);
    this.nativeAuth
      .login()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.authError.set('No se pudo iniciar sesión. Inténtalo de nuevo.'),
      });
  }

  protected logout(): void {
    this.nativeAuth
      .logout()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.authError.set('No se pudo cerrar la sesión. Inténtalo de nuevo.'),
      });
  }

  private loadProfile(): void {
    this.profileLoading.set(true);
    this.profileService
      .getCurrentProfile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (profile) => {
          this.profile.set(profile);
          this.profileLoading.set(false);
        },
        error: () => {
          this.profile.set(null);
          this.profileLoading.set(false);
          this.authError.set(
            'Se inició sesión, pero no se pudo validar el perfil con Health Tools.',
          );
        },
      });
  }

  protected loadModules(): void {
    this.loading.set(true);
    this.error.set(null);
    this.catalog.getModules().subscribe({
      next: (modules) => {
        this.modules.set(modules);
        this.selectedModule.set(modules[0] ?? null);
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudo conectar con la plataforma. Inténtalo de nuevo.');
        this.loading.set(false);
      },
    });
  }

  protected selectModule(module: ModuleCatalogItem): void {
    this.selectedModule.set(module);
  }

  protected moduleIcon(moduleId: string): string {
    switch (moduleId) {
      case 'psychobiology':
        return 'Ψ';
      case 'biomagnetism':
        return '⊕';
      case 'music-therapy':
        return '♫';
      default:
        return '▦';
    }
  }

  protected scrollToModules(): void {
    document.getElementById('modules')?.scrollIntoView({ behavior: 'smooth' });
  }
}
