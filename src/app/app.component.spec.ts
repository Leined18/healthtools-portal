import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { AuthService } from '@auth0/auth0-angular';
import { of, Subject } from 'rxjs';
import { App } from './app.component';
import { AuthenticatedProfileService } from './authenticated-profile.service';
import { EmbeddedAppBridge } from './embedded-app-bridge';
import { IdeasService } from './ideas.service';
import { ModuleCatalogItem, ModuleCatalogService } from './module-catalog.service';
import { NotificationsService } from './notifications.service';
import { NativeAuth } from './shell/native-auth.service';
import { SearchResponse, UniversalSearchService } from './universal-search.service';

const MODULES = [
  { id: 'notas', name: 'Notas', description: '', uiPath: '/apps/notas/', family: 'health' },
  { id: 'cuentas', name: 'Cuentas', description: '', uiPath: '/apps/cuentas/', family: 'platform' },
  { id: 'admin', name: 'Administración', uiPath: '/apps/admin/', family: 'platform' },
] as ModuleCatalogItem[];

describe('App', () => {
  const search = vi.fn();
  const getCurrentProfile = vi.fn();
  const login = vi.fn();
  const openInBrowser = vi.fn();
  const appState$ = new Subject<{ target?: string }>();
  let fixture: ComponentFixture<App>;
  let app: App;
  let place: (entry: string) => void;
  const element = () => fixture.nativeElement as HTMLElement;

  /** Se descargan aparte, al abrirlos. */
  const loaded = async (tag: string) => {
    fixture.detectChanges();
    await vi.waitFor(() => expect(element().querySelector(tag)).not.toBeNull());
    fixture.detectChanges();
  };

  beforeEach(() => {
    history.replaceState(null, '', '/');
    search.mockReset();
    getCurrentProfile.mockReset().mockReturnValue(of({ name: 'Ana', email: null, roles: [] }));
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { isAuthenticated$: of(true), appState$ } },
        { provide: NativeAuth, useValue: { start: () => undefined, login, openInBrowser } },
        {
          provide: EmbeddedAppBridge,
          useValue: { start: (_: unknown, onPlace: typeof place) => (place = onPlace) },
        },
        { provide: SwUpdate, useValue: { isEnabled: false } },
        // Una lista nueva en cada lectura, como la de verdad.
        {
          provide: ModuleCatalogService,
          useValue: { getModules: () => of(MODULES.map((module) => ({ ...module }))) },
        },
        {
          provide: IdeasService,
          useValue: { list: () => of({ items: [], totalItems: 0, totalPages: 0 }) },
        },
        {
          provide: NotificationsService,
          useValue: { load: () => of({ items: [], more: 0 }) },
        },
        { provide: UniversalSearchService, useValue: { search } },
        { provide: AuthenticatedProfileService, useValue: { getCurrentProfile } },
      ],
    });
    fixture = TestBed.createComponent(App);
    app = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('forgets a search that answers after the box was cleared', () => {
    const response = new Subject<SearchResponse>();
    search.mockReturnValue(response);
    app['query'].set('mareo');
    app['submitSearch'](new Event('submit'));
    expect(app['search']().kind).toBe('loading');

    app['clearQuery']();
    response.next({} as SearchResponse);

    expect(app['search']().kind).toBe('idle');
  });

  it('keeps the open module as it is when the connection comes back', () => {
    app['openModuleById']('notas');
    fixture.detectChanges();
    const url = app['selectedModuleUrl']();

    window.dispatchEvent(new Event('online'));
    fixture.detectChanges();

    expect(app['selectedModuleUrl']()).toBe(url);
  });

  it('comes back from the login to the very same place', () => {
    login.mockReturnValue(of(undefined));
    app['openModule'](MODULES[0], '#ficha/a-1');
    fixture.detectChanges();
    expect(location.hash).toBe('#notas/ficha/a-1');
    app['login']();
    expect(login).toHaveBeenCalledWith('/#notas/ficha/a-1');

    app['goHome']();
    appState$.next({ target: '/#notas/ficha/a-1' });
    fixture.detectChanges();
    expect(app['selectedModule']()?.id).toBe('notas');
    expect(element().querySelector('iframe')!.src).toMatch(/\/apps\/notas\/#ficha\/a-1$/);

    app['goHome']();
    appState$.next({ target: 'https://otro.sitio/#notas' });
    expect(app['selectedModule']()).toBeNull();
  });

  it('writes in the address where the person is inside the module', () => {
    app['openModuleById']('notas');
    place('#ficha/b-2');
    expect(location.hash).toBe('#notas/ficha/b-2');
    place('https://otro.sitio');
    expect(location.hash).toBe('#notas/ficha/b-2');
    place('');
    expect(location.hash).toBe('#notas');
  });

  it('says in the tab title where you are', () => {
    expect(document.title).toBe('VitaTools');
    app['openModuleById']('notas');
    fixture.detectChanges();
    expect(document.title).toBe('Notas | VitaTools');
  });

  it('reads the profile again after leaving the account module', () => {
    app['openModuleById']('cuentas');
    fixture.detectChanges();
    app['leaveModule']();
    fixture.detectChanges();

    expect(getCurrentProfile).toHaveBeenCalledTimes(2);
  });

  it('asks for a name only to who has none, and not again after «Ahora no»', () => {
    const question = () => fixture.nativeElement.querySelector('app-ask-name');
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    expect(question()).toBeNull();

    const noName = { subject: '1', name: 'ana@example.org', email: null, roles: [] };
    app['profile'].set({ ...noName, needsName: true });
    fixture.detectChanges();
    expect(question()).not.toBeNull();

    question().querySelector('dialog').dispatchEvent(new Event('close'));
    fixture.detectChanges();
    expect(question()).toBeNull();
  });

  it('offers to install the open module, from its own page', () => {
    app['openModuleById']('admin');
    expect(app['installable']()).toBeNull();
    app['openModuleById']('notas');
    expect(app['installable']()).toBe('Notas');
    app['installModule']();
    expect(openInBrowser).toHaveBeenCalledExactlyOnceWith('/apps/notas/');
  });

  it('takes feedback without leaving the module, and about it', async () => {
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    HTMLDialogElement.prototype.close ??= () => undefined;
    app['openModuleById']('notas');
    fixture.detectChanges();
    element().querySelector<HTMLButtonElement>('[aria-label=Feedback]')!.click();
    await loaded('app-feedback-dialog');
    const dialog = element().querySelector('app-feedback-dialog')!;
    expect(dialog.querySelector('select')!.value).toBe('notas');
    expect(element().querySelector('iframe')).not.toBeNull();

    dialog.querySelector<HTMLButtonElement>('.all')!.click();
    await loaded('app-ideas');
    expect(location.hash).toBe('#ideas');
    expect(element().querySelector<HTMLSelectElement>('app-ideas select')!.value).toBe('notas');
  });

  it('opens the ideas box from the menu, on its own page, and goes back home', async () => {
    const ideas = () => fixture.nativeElement.querySelector('app-ideas');
    expect(ideas()).toBeNull();

    app['openIdeas']();
    await loaded('app-ideas');
    expect(ideas()).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.hero')).toBeNull();
    expect(location.hash).toBe('#ideas');
    expect(document.title).toBe('Feedback | VitaTools');

    app['goHome']();
    fixture.detectChanges();
    expect(ideas()).toBeNull();
    expect(location.hash).toBe('');
  });

  it('dresses the page of a family in its own landscape, and only that page', () => {
    const shell = () => fixture.nativeElement.querySelector('.app-shell') as HTMLElement;
    const scene = () => fixture.nativeElement.querySelector('app-family-scene');
    expect(shell().dataset['family']).toBeUndefined();

    app['openFamily']('healthtools');
    fixture.detectChanges();
    expect(shell().dataset['family']).toBe('health');
    expect(scene()).not.toBeNull();

    app['openModuleById']('notas');
    fixture.detectChanges();
    expect(shell().dataset['family']).toBeUndefined();
    expect(scene()).toBeNull();
  });

  it('has notifications for whoever signs in, and they lead to what they are about', () => {
    getCurrentProfile.mockReturnValue(of({ name: 'Ana', email: null, roles: [] }));
    const bell = () => fixture.nativeElement.querySelector('app-notifications');
    app['profile'].set(null);
    fixture.detectChanges();
    expect(bell()).toBeNull();

    app['refreshProfile']();
    fixture.detectChanges();
    expect(bell()).not.toBeNull();

    app['openNotification']({ opens: 'users' });
    fixture.detectChanges();
    expect(app['selectedModule']()?.id).toBe('admin');
    expect(app['selectedEntry']()).toBe('#usuarios');
    // Ya se está donde se deciden.
    expect(bell()).toBeNull();

    app['leaveModule']();
    fixture.detectChanges();
    expect(bell()).not.toBeNull();

    app['openNotification']({ opens: 'ideas' });
    fixture.detectChanges();
    expect(location.hash).toBe('#ideas');
  });
});
