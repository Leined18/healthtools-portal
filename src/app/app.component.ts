import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '@auth0/auth0-angular';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { SwUpdate } from '@angular/service-worker';
import { HttpErrorResponse } from '@angular/common/http';
import { filter, Subscription } from 'rxjs';
import { SearchResults, SearchState } from './search-results';
import {
  AuthenticatedProfileService,
  AuthenticatedUserProfile,
} from './authenticated-profile.service';
import { EmbeddedAppBridge } from './embedded-app-bridge';
import { ModuleCatalogItem, ModuleCatalogService } from './module-catalog.service';
import { AccountMenu } from './account-menu';
import { AskName } from './ask-name';
import { LaunchCard, LaunchCards } from './launch-cards';
import { FamilyScene } from './family-scene';
import { FeedbackDialog } from './feedback-dialog';
import { Ideas } from './ideas';
import { Notifications } from './notifications';
import { Notification } from './notifications.service';
import { groupByFamily, platformModules, searchModules } from './module-families';
import { moduleCard } from './module-icons';
import { hashOf, isSafeLink, placeFromHash, returnPlace } from './place';
import {
  MIN_QUERY_LENGTH,
  SearchGroup,
  SearchHit,
  UniversalSearchService,
} from './universal-search.service';
import { SkyScene } from './sky-scene';
import { NativeAuth } from './shell/native-auth.service';
import { isNativeShell, isReloadShortcut, serverOrigin, serverUrl } from './shell/shell';

@Component({
  imports: [
    SkyScene,
    FamilyScene,
    SearchResults,
    LaunchCards,
    AccountMenu,
    AskName,
    FeedbackDialog,
    Ideas,
    Notifications,
  ],
  selector: 'app-root',
  styleUrl: './app.component.scss',
  templateUrl: './app.component.html',
})
export class App implements OnInit {
  private readonly catalog = inject(ModuleCatalogService);
  private readonly universalSearch = inject(UniversalSearchService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly auth = inject(AuthService);
  private readonly profileService = inject(AuthenticatedProfileService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly nativeAuth = inject(NativeAuth);
  private readonly server = serverOrigin();
  protected readonly native = isNativeShell();

  protected readonly modules = signal<ModuleCatalogItem[]>([]);
  protected readonly selectedModule = signal<ModuleCatalogItem | null>(null);
  /** Ficha que se abre dentro del módulo, p. ej. «#par/…» desde un resultado del buscador. */
  private readonly selectedEntry = signal('');
  /** Por dónde va la persona dentro del módulo: lo cambia ella, y aquí solo se anota. */
  private entry = '';
  /** El módulo abierto ya se ve; hasta entonces, un aviso en vez de un hueco en blanco. */
  protected readonly moduleReady = linkedSignal({
    source: () => this.selectedModule()?.id,
    computation: () => false,
  });
  /** Resultados del buscador universal (Enter en la portada con la sesión iniciada). */
  protected readonly search = signal<SearchState>({ kind: 'idle' });
  /** Búsqueda en curso: escribir, borrar o cambiar de página la cancela. */
  private searching: Subscription | null = null;
  protected readonly minQueryLength = MIN_QUERY_LENGTH;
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
  /** Texto del buscador de la portada: filtra los módulos de la página. */
  protected readonly query = signal('');
  protected readonly families = computed(() => groupByFamily(this.modules()));
  /** Página abierta: una familia, o null en la portada. */
  private readonly familySlug = signal<string | null>(null);
  protected readonly family = computed(
    () => this.families().find((family) => family.slug === this.familySlug()) ?? null,
  );
  /** Familia con paisaje y colores propios, si se está viendo su página; «Más módulos» usa los de la portada. */
  protected readonly landscape = computed(() => {
    const family = this.selectedModule() ? null : this.family();
    return family?.landscape ? family.id : null;
  });
  /** De qué página viene el módulo abierto: a ella se vuelve. Administración vuelve a la portada. */
  protected readonly moduleFamily = computed(() => {
    const id = this.selectedModule()?.id;
    return this.families().find((family) => family.modules.some((m) => m.id === id)) ?? null;
  });
  /** Administración y lo que sirva a toda la plataforma: en el menú de la cuenta. */
  protected readonly accountModules = computed(() => platformModules(this.modules()));
  /** Buscar dentro de los módulos: en todos desde la portada; en su familia, desde su página. */
  protected readonly contentSearch = computed(
    () => this.authenticated() && this.family()?.id !== 'other',
  );
  protected readonly showResults = computed(
    () => this.contentSearch() && this.search().kind !== 'idle',
  );
  protected readonly filtering = computed(() => !!this.query().trim() && !this.showResults());
  /** El cuadro para escribir sin salir de donde se está. */
  protected readonly writingFeedback = signal(false);
  /** Módulo sobre el que se escribe: el abierto o, en su página, el que dice la dirección (`#ideas/almacen`). */
  protected readonly feedbackAbout = computed(() => this.selectedModule()?.id ?? this.ideasAbout());
  private readonly ideasAbout = signal<string | null>(null);
  /** Feedback, en `#ideas`: todo lo que se ha pedido. */
  protected readonly ideasOpen = computed(
    () => !this.selectedModule() && this.familySlug() === IDEAS_PLACE,
  );
  /** Dejó lo del nombre para otro momento: no se le vuelve a pedir hasta la próxima visita. */
  protected readonly nameLater = signal(false);
  protected readonly askName = computed(() => !!this.profile()?.needsName && !this.nameLater());
  /** Solo decide qué botones se ven: los permisos los comprueba el servidor. */
  protected readonly isAdmin = computed(() => !!this.profile()?.roles.includes('ADMIN'));
  protected readonly hasHome = computed(() => !!this.profile()?.roles.includes('HOGAR'));
  /** Administración no se instala aparte: es de toda la plataforma. */
  protected readonly installable = computed(() =>
    this.moduleFamily() ? (this.selectedModule()?.name ?? null) : null,
  );
  /** La campana, para quien ha entrado. Dentro de Administración sobra; al salir, se vuelve a leer. */
  protected readonly notifiable = computed(
    () =>
      this.authenticated() &&
      !!this.profile() &&
      !this.accountModules().some((module) => module.id === this.selectedModule()?.id),
  );
  /** Módulos de la página: los de la familia abierta o, al buscar en la portada, los de todas. */
  protected readonly visibleModules = computed(() => {
    const family = this.family();
    return searchModules(family ? [family] : this.families(), this.filtering() ? this.query() : '');
  });
  protected readonly moduleCards = computed(() => this.visibleModules().map(moduleCard));
  /** Módulo que abriría Enter mientras se filtra. */
  protected readonly enterTarget = computed(() =>
    this.filtering() ? (this.visibleModules()[0]?.id ?? null) : null,
  );
  /** Una familia sin módulos no tiene nada que buscar. */
  protected readonly searchable = computed(() => this.family()?.modules.length !== 0);
  protected readonly familyCards = computed<LaunchCard[]>(() =>
    this.families().map(({ slug, name, description, icon, modules }) => ({
      id: slug,
      name,
      description,
      icon,
      note: this.loading() || this.error() ? undefined : moduleCount(modules.length),
    })),
  );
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

      const entry = this.selectedEntry();
      if (entry && isSafeLink(entry)) {
        url.hash = entry;
      }
      return this.sanitizer.bypassSecurityTrustResourceUrl(url.href);
    } catch {
      return null;
    }
  });

  constructor() {
    // La pestaña y el historial dicen dónde estás.
    effect(() => {
      const place =
        this.selectedModule()?.name ??
        this.family()?.name ??
        (this.ideasOpen() ? 'Feedback' : null);
      document.title = place ? `${place} | VitaTools` : 'VitaTools';
    });

    // En «Mi cuenta» se cambia el nombre: al salir de Administración se vuelve a leer.
    let openPlatformModule: string | null = null;
    effect(() => {
      const id = this.selectedModule()?.id ?? null;
      const accountModules = untracked(this.accountModules);
      if (openPlatformModule && openPlatformModule !== id) {
        untracked(() => this.refreshProfile());
      }
      openPlatformModule = accountModules.some((module) => module.id === id) ? id : null;
    });

    // Las apps abiertas en el iframe usan la sesión del portal: sin login propio ni ventanas emergentes.
    inject(EmbeddedAppBridge).start(
      () => this.login(),
      (entry) => this.noteEntry(entry),
    );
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

    // Ctrl/Cmd+K lleva al buscador de la página desde cualquier sitio del portal.
    const onSearchShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        this.leaveModule();
        if (this.ideasOpen()) {
          this.goHome();
        }
        setTimeout(() => document.getElementById('module-search')?.focus());
      }
    };
    // Atrás/adelante del navegador abre y cierra módulos, igual que en una web normal.
    const onPopState = () => this.syncWithHash();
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

  /** Sin tocar la dirección: aquí el hash dice qué módulo o familia está abierto. */
  protected skipToContent(): void {
    document.getElementById('contenido')?.focus();
  }

  protected reload(): void {
    document.location.reload();
  }

  ngOnInit(): void {
    this.syncWithHash();
    // De vuelta del inicio de sesión: a donde se estaba, no a la portada.
    this.auth.appState$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((state) => {
      const target = returnPlace(state?.target);
      if (target) {
        history.replaceState(null, '', target);
        this.syncWithHash();
      }
    });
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
      .login(this.whereToReturn())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: () => this.authError.set('No se pudo iniciar sesión. Inténtalo de nuevo.'),
      });
  }

  private whereToReturn(): string {
    return returnPlace(`/${location.hash}`) ?? '/';
  }

  /** La dirección dice también por dónde va dentro del módulo: vale para recargar, compartirla o volver. */
  private noteEntry(entry: string): void {
    const module = this.selectedModule();
    if (module && (!entry || isSafeLink(entry))) {
      this.entry = entry;
      history.replaceState(history.state, '', hashOf(module.id, entry));
    }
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
          this.authError.set('Se inició sesión, pero no se pudo validar el perfil con VitaTools.');
        },
      });
  }

  /** Relee el perfil sin avisos: si falla, se queda el que ya se ve. */
  private refreshProfile(): void {
    if (!this.authenticated()) {
      return;
    }
    this.profileService
      .getCurrentProfile()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (profile) => this.profile.set(profile), error: () => undefined });
  }

  protected loadModules(): void {
    this.loading.set(true);
    this.error.set(null);
    this.catalog.getModules().subscribe({
      next: (modules) => {
        this.modules.set(modules);
        // Al recargar dentro de un módulo o de una familia se vuelve ahí, no a la portada.
        this.syncWithHash();
        this.loading.set(false);
      },
      error: () => {
        this.error.set('No se pudo conectar con la plataforma. Inténtalo de nuevo.');
        this.loading.set(false);
      },
    });
  }

  protected openModule(module: ModuleCatalogItem, entry = ''): void {
    if (this.selectedModule()?.id !== module.id) {
      this.navigate(hashOf(module.id, entry));
    }
    this.entry = entry;
    this.selectedEntry.set(entry);
    this.selectedModule.set(module);
  }

  /** Solo se puede instalar desde su propia página, y siempre desde el navegador. */
  protected installModule(): void {
    const path = this.selectedModule()?.uiPath;
    if (path) {
      this.nativeAuth.openInBrowser(serverUrl(path));
    }
  }

  /** Abre la ficha de un resultado dentro de su módulo. */
  protected openResult(group: SearchGroup, hit: SearchHit): void {
    const module = this.modules().find((m) => m.id === group.module);
    if (module && isSafeLink(hit.link)) {
      this.openModule(module, hit.link);
    }
  }

  protected openModuleById(id: string, entry?: string): void {
    const module = this.modules().find((m) => m.id === id);
    if (module) {
      this.openModule(module, entry);
    }
  }

  /** Lleva a donde se atiende o se ve aquello de lo que trata la notificación. */
  protected openNotification({ opens, entry }: Pick<Notification, 'opens' | 'entry'>): void {
    switch (opens) {
      case 'ideas':
        this.openIdeas();
        break;
      case 'home':
        this.openFamily('hometools');
        break;
      case 'almacen':
        this.openModuleById('almacen', entry);
        break;
      case 'users': {
        const admin = this.accountModules().find((module) => module.id === 'admin');
        if (admin) {
          this.openModule(admin, '#usuarios');
        }
      }
    }
  }

  protected openFamily(slug: string): void {
    this.clearQuery();
    this.navigate(hashOf(slug));
    this.selectedModule.set(null);
    this.familySlug.set(slug);
    window.scrollTo(0, 0);
  }

  protected openIdeas(): void {
    const about = this.selectedModule()?.id ?? null;
    this.openFamily(IDEAS_PLACE);
    this.ideasAbout.set(about);
  }

  /** Vuelve de un módulo a la página de su familia (o a la portada) sin perder la búsqueda. */
  protected leaveModule(): void {
    if (this.selectedModule()) {
      const slug = this.moduleFamily()?.slug ?? null;
      this.navigate(slug && hashOf(slug));
      this.selectedModule.set(null);
      this.familySlug.set(slug);
    }
  }

  protected goHome(): void {
    if (this.selectedModule() || this.familySlug()) {
      this.clearQuery();
      this.navigate(null);
      this.selectedModule.set(null);
      this.familySlug.set(null);
    }
  }

  private navigate(hash: string | null): void {
    history.pushState(null, '', hash ?? location.pathname + location.search);
  }

  /**
   * Enter en el buscador: con la sesión iniciada busca en el contenido de los módulos de todas las
   * familias (o de la que se está viendo); sin sesión, abre el primer módulo que coincide.
   */
  protected submitSearch(event: Event): void {
    event.preventDefault();
    const query = this.query().trim();
    if (this.contentSearch() && query.length >= MIN_QUERY_LENGTH) {
      this.runSearch(query);
      return;
    }
    const target = this.enterTarget();
    if (target) {
      this.openModuleById(target);
    }
  }

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    // Al escribir de nuevo se vuelve a filtrar módulos; Enter repite la búsqueda en su contenido.
    this.stopSearch();
  }

  protected clearQuery(): void {
    this.query.set('');
    this.stopSearch();
  }

  private stopSearch(): void {
    this.searching?.unsubscribe();
    this.search.set({ kind: 'idle' });
  }

  private runSearch(query: string): void {
    this.searching?.unsubscribe();
    this.search.set({ kind: 'loading', query });
    this.searching = this.universalSearch
      .search(query, this.family()?.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.search.set({ kind: 'ready', response }),
        error: (error: unknown) =>
          this.search.set({
            kind: 'error',
            message:
              error instanceof HttpErrorResponse && error.status === 401
                ? 'Tu sesión ha caducado. Vuelve a iniciar sesión para buscar.'
                : 'No se pudo buscar en los módulos. Inténtalo de nuevo.',
          }),
      });
  }

  /** La dirección manda: `#cocina/receta/…` abre esa receta y `#healthtools`, la página de la familia. */
  private syncWithHash(): void {
    const place = placeFromHash(location.hash);
    const module = this.modules().find(({ id }) => id === place.id) ?? null;
    // Al volver la conexión se relee el catálogo: el módulo ya abierto no se recarga (se perdería lo escrito).
    if (module?.id !== this.selectedModule()?.id || place.entry !== this.entry) {
      this.selectedEntry.set(place.entry);
      this.selectedModule.set(module);
    }
    this.entry = place.entry;
    this.familySlug.set(place.id);
    this.ideasAbout.set(place.id === IDEAS_PLACE && place.entry ? place.entry.slice(1) : null);
  }
}

/** Sitio de Feedback en la dirección. Se llamaba «Buzón de ideas»: los enlaces de entonces siguen valiendo. */
const IDEAS_PLACE = 'ideas';

function moduleCount(count: number): string {
  return count === 0 ? 'Próximamente' : count === 1 ? '1 módulo' : `${count} módulos`;
}
