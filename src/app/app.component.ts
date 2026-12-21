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
import { matchesQuery } from './module-search';
import { SkyScene } from './sky-scene';
import { NativeAuth } from './shell/native-auth.service';
import { isNativeShell, isReloadShortcut, serverOrigin } from './shell/shell';

@Component({
  imports: [SkyScene],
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
  /** Texto del buscador de la portada: filtra los módulos por nombre, descripción y categoría. */
  protected readonly query = signal('');
  protected readonly filteredModules = computed(() => {
    const query = this.query();
    return this.modules().filter((module) => matchesQuery(module, query));
  });
  /** Nombre de pila para el saludo; nunca el correo. */
  protected readonly firstName = computed(() => {
    const name = this.profile()?.name?.trim();
    return name && !name.includes('@') ? name.split(/\s+/)[0] : null;
  });
  /** Segunda línea del titular, la que brilla: «hoy, Ana?» o solo «hoy?». */
  protected readonly greetingHighlight = computed(() => {
    const name = this.firstName();
    return name ? `hoy, ${name}?` : 'hoy?';
  });
  protected readonly initials = computed(() => {
    const name = this.profile()?.name?.trim() || this.profile()?.email || '';
    const parts = name.includes('@') ? [name] : name.split(/\s+/);
    return parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('');
  });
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

    // Ctrl/Cmd+K lleva al buscador desde cualquier sitio del portal.
    const onSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.goHome();
        setTimeout(() => document.getElementById('module-search')?.focus());
      }
    };
    // Atrás/adelante del navegador abre y cierra módulos, igual que en una web normal.
    const onPopState = () => this.selectedModule.set(this.moduleFromHash());
    window.addEventListener('keydown', onSearchShortcut);
    window.addEventListener('popstate', onPopState);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('keydown', onSearchShortcut);
      window.removeEventListener('popstate', onPopState);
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
        // Al recargar dentro de un módulo se vuelve a ese módulo, no a la portada.
        this.selectedModule.set(this.moduleFromHash());
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudo conectar con la plataforma. Inténtalo de nuevo.');
        this.loading.set(false);
      },
    });
  }

  protected openModule(module: ModuleCatalogItem): void {
    if (this.selectedModule()?.id !== module.id) {
      history.pushState(null, '', `#${encodeURIComponent(module.id)}`);
    }
    this.selectedModule.set(module);
  }

  protected goHome(): void {
    if (this.selectedModule()) {
      history.pushState(null, '', location.pathname + location.search);
      this.selectedModule.set(null);
    }
  }

  /** Enter en el buscador abre el primer módulo que coincide. */
  protected openFirstMatch(event: Event): void {
    event.preventDefault();
    const first = this.filteredModules()[0];
    if (first) {
      this.openModule(first);
    }
  }

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  private moduleFromHash(): ModuleCatalogItem | null {
    const id = decodeURIComponent(location.hash.slice(1));
    return (id && this.modules().find((module) => module.id === id)) || null;
  }
}
