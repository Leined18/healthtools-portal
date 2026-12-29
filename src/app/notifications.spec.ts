import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { firstValueFrom, lastValueFrom, NEVER, Observable, of, throwError } from 'rxjs';
import { Notifications } from './notifications';
import { Idea, IdeasService } from './ideas.service';
import {
  fromIdea,
  fromInvitation,
  fromNotice,
  fromRequest,
  fromWeeklyCheck,
  isWaiting,
  Notice,
  NotificationsService,
} from './notifications.service';

const LUIS = {
  userId: 'auth0|luis',
  role: 'HOGAR',
  at: '2026-12-28T01:00:00Z',
  email: 'luis@example.org',
  name: null,
  displayName: 'Luis',
};
const HELLO: Notice = {
  id: 'n1',
  kind: 'ANNOUNCEMENT',
  detail: 'Mañana hay mejoras',
  createdAt: '2026-12-28T02:00:00Z',
  unread: true,
};

describe('Notifications', () => {
  const load = vi.fn();
  const mark = vi.fn();
  const announce = vi.fn();
  const withdraw = vi.fn();
  const almacenChanged = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    load.mockReset().mockReturnValue(of({ items: [fromRequest(LUIS)], more: 0 }));
    mark.mockReset().mockReturnValue(of(undefined));
    announce.mockReset();
    almacenChanged.mockReset();
    withdraw.mockReset().mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: NotificationsService,
          useValue: { load, mark, announce, withdraw, almacenChanged },
        },
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  function render(admin = false) {
    const fixture = TestBed.createComponent(Notifications);
    fixture.componentRef.setInput('admin', admin);
    const pass = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    fixture.detectChanges();
    pass(0);
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('.trigger')!;
    const count = () => root.querySelector('.count')?.textContent;
    const press = (element: HTMLElement = trigger) => {
      element.click();
      fixture.detectChanges();
    };
    const button = (text: string) =>
      [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;
    return { fixture, root, trigger, count, press, pass, button };
  }

  it('says how many are new, what they are, and leads to them', () => {
    const { fixture, root, trigger, count, press } = render();
    const opened = vi.fn();
    fixture.componentInstance.opened.subscribe(opened);
    expect(count()).toBe('1');
    expect(trigger.getAttribute('aria-label')).toBe('Notificaciones: 1 nueva');
    expect(root.querySelector('.panel')).toBeNull();

    press();
    const item = root.querySelector('.item')!;
    expect(item.textContent).toContain('Luis');
    expect(item.textContent).toContain('Pide acceso a HomeTools');
    // Visto: deja de contar, pero sigue en la lista porque espera respuesta.
    expect(count()).toBeUndefined();
    expect(mark).toHaveBeenCalledExactlyOnceWith([fromRequest(LUIS).id], false);

    press(item.querySelector<HTMLButtonElement>('button.title')!);
    expect(opened).toHaveBeenCalledExactlyOnceWith({ opens: 'users', entry: undefined });
    expect(root.querySelector('.panel')).toBeNull();
  });

  it('stops counting a notice once it is seen, and only once', () => {
    load.mockReturnValue(of({ items: [fromNotice(HELLO)], more: 0 }));
    const { root, count, press } = render();
    expect(count()).toBe('1');
    press();
    expect(root.querySelector('.item.new')!.textContent).toContain('Mañana hay mejoras');
    expect(root.querySelector('button.title')).toBeNull();
    expect(count()).toBeUndefined();
    press();
    press();
    expect(mark).toHaveBeenCalledExactlyOnceWith(['n1'], false);
  });

  it('takes off one or all, and they do not come back', () => {
    const items = [fromRequest(LUIS), fromNotice(HELLO)];
    load.mockReturnValue(of({ items, more: 0 }));
    const { root, press, button } = render();
    press();
    const left = () => root.querySelectorAll('.item').length;
    press(root.querySelector<HTMLButtonElement>('.remove')!);
    expect(mark).toHaveBeenLastCalledWith([items[0].id], true);
    // La lectura que sigue aún la trae: ya se quitó.
    expect(left()).toBe(1);
    expect(button('Quitar todas')).toBeUndefined();

    mark.mockReturnValueOnce(throwError(() => new Error('boom')));
    press(root.querySelector<HTMLButtonElement>('.remove')!);
    expect(left()).toBe(1);
    expect(root.querySelector('[role=alert]')!.textContent).toContain('No se pudo quitar');
  });

  it('takes off everything at once', () => {
    load.mockReturnValue(of({ items: [fromRequest(LUIS), fromNotice(HELLO)], more: 0 }));
    const { root, press, button } = render();
    press();
    press(button('Quitar todas'));
    expect(mark).toHaveBeenLastCalledWith([fromRequest(LUIS).id, 'n1'], true);
    expect(root.querySelector('.panel')!.textContent).toContain('No tienes notificaciones.');
  });

  it('looks again when asked, also in Almacén', () => {
    const { root, press } = render();
    press();
    const before = load.mock.calls.length;
    load.mockReturnValue(of({ items: [fromNotice(HELLO)], more: 0 }));
    press(root.querySelector<HTMLButtonElement>('.head .round')!);
    expect(almacenChanged).toHaveBeenCalledOnce();
    expect(load).toHaveBeenCalledTimes(before + 1);
    expect(root.querySelector('.item')!.textContent).toContain('Mañana hay mejoras');
  });

  it('lets only the administration write to everyone and take it back', () => {
    expect(render().button('Avisar a todos')).toBeUndefined();
    const { fixture, root, press, button } = render(true);
    press();
    press(button('Avisar a todos'));
    const box = root.querySelector('textarea')!;
    box.value = ' Hola ';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    announce.mockReturnValueOnce(throwError(() => new Error('boom')));
    press(button('Enviar a todos'));
    expect(root.querySelector('[role=alert]')!.textContent).toContain('No se pudo enviar');
    expect(root.querySelector('textarea')!.value).toBe(' Hola ');

    announce.mockReturnValueOnce(of(fromNotice({ ...HELLO, detail: 'Hola' })));
    press(button('Enviar a todos'));
    expect(announce).toHaveBeenLastCalledWith('Hola');
    expect(root.querySelectorAll('.item')[1].textContent).toContain('Hola');

    press(button('Retirar'));
    expect(withdraw).toHaveBeenCalledExactlyOnceWith('n1');
    expect(root.querySelectorAll('.item').length).toBe(1);
  });

  it('looks again by itself, and keeps what it knew if that fails', () => {
    const { count, pass } = render();
    const many = Array.from({ length: 10 }, (_, n) => fromNotice({ ...HELLO, id: `${n}` }));
    load.mockReturnValue(of({ items: many, more: 0 }));
    pass(120_000);
    expect(count()).toBe('9+');

    load.mockReturnValue(throwError(() => new Error('boom')));
    pass(120_000);
    expect(count()).toBe('9+');
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('looks again when the ideas box is left, where they are decided', () => {
    const { fixture, count, pass } = render();
    fixture.componentRef.setInput('inIdeas', true);
    pass(0);
    load.mockReturnValue(of({ items: [], more: 0 }));
    fixture.componentRef.setInput('inIdeas', false);
    pass(0);
    pass(0);
    expect(count()).toBeUndefined();
  });

  it('asks Almacén again only when coming back from it', () => {
    const { fixture, pass } = render();
    pass(120_000);
    window.dispatchEvent(new Event('focus'));
    expect(load).toHaveBeenCalledTimes(3);
    expect(almacenChanged).not.toHaveBeenCalled();

    fixture.componentRef.setInput('inAlmacen', true);
    pass(0);
    window.dispatchEvent(new Event('focus'));
    expect(almacenChanged).toHaveBeenCalledTimes(2);
    fixture.componentRef.setInput('inAlmacen', false);
    pass(0);
    expect(almacenChanged).toHaveBeenCalledTimes(3);
    expect(load).toHaveBeenCalledTimes(6);
  });

  it('is quiet when there is nothing', () => {
    load.mockReturnValue(of({ items: [], more: 0 }));
    const { root, count, press } = render();
    expect(count()).toBeUndefined();
    press();
    expect(root.querySelector('.panel')!.textContent).toContain('No tienes notificaciones.');
  });
});

describe('what is loaded', () => {
  const requests: string[] = [];
  const answers: Record<string, unknown> = {
    '/me/notices': [HELLO],
    '/me/notices/marks': [],
    '/access-requests': { items: [LUIS], totalItems: 1 },
  };

  function service(answer: (path: string) => Observable<unknown>) {
    requests.length = 0;
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { getAccessTokenSilently: () => of('t') } },
        { provide: IdeasService, useValue: { list: () => of({ items: [] }) } },
        {
          provide: HttpClient,
          useValue: {
            get: (url: string) => {
              requests.push(url.replace(/^.*\/api\/v1/, ''));
              return answer(requests.at(-1)!);
            },
          },
        },
      ],
    });
    return TestBed.inject(NotificationsService);
  }

  it('asks only for what each person can see', async () => {
    const api = service((path) => of(answers[path] ?? []));
    const list = await firstValueFrom(api.load({ admin: false, home: false }));
    expect(requests).toEqual(['/me/notices', '/me/notices/marks']);
    expect(list.items.map(({ id }) => id)).toEqual(['n1']);

    const all = await lastValueFrom(api.load({ admin: true, home: true }));
    // Lo que espera respuesta va antes, aunque sea más antiguo.
    expect(all.items.map(({ id }) => id)).toEqual([fromRequest(LUIS).id, 'n1']);
  });

  it('leaves out what was taken off, and does not count what was seen', async () => {
    const other = { ...LUIS, userId: 'auth0|eva' };
    const api = service((path) =>
      of(
        {
          '/me/notices': [HELLO],
          '/me/notices/marks': [
            { item: fromRequest(LUIS).id, removed: true },
            { item: 'n1', removed: false },
          ],
          '/access-requests': { items: [LUIS, other], totalItems: 2 },
        }[path],
      ),
    );
    const list = await lastValueFrom(api.load({ admin: true, home: false }));
    expect(list.items.map(({ id, unread }) => [id, unread])).toEqual([
      [fromRequest(other).id, true],
      ['n1', false],
    ]);
    expect(list.more).toBe(0);
  });

  it('shows the rest when Almacén does not answer', async () => {
    const api = service((path) =>
      path === '/invitations' || path === '/checks'
        ? throwError(() => new Error('503'))
        : of(answers[path]),
    );
    const list = await lastValueFrom(api.load({ admin: false, home: true }));
    expect(list.items.length).toBe(1);
  });

  it('shows the rest without waiting for Almacén to start', async () => {
    const api = service((path) => (path.startsWith('/me/') ? of(answers[path]) : NEVER));
    const list = await firstValueFrom(api.load({ admin: false, home: true }));
    expect(list.items.map(({ id }) => id)).toEqual(['n1']);
  });

  it('lets Almacén sleep: asks it once an hour, or when something changed there', async () => {
    vi.useFakeTimers();
    try {
      const invitation = {
        id: 'inv',
        space: 'Casa',
        invitedBy: 'Eva',
        expiresAt: '2026-12-31T10:00:00Z',
      };
      const api = service((path) => of(path === '/invitations' ? [invitation] : []));
      const look = () => lastValueFrom(api.load({ admin: false, home: true }));
      const asked = () => requests.filter((path) => path === '/invitations').length;
      await look();
      vi.advanceTimersByTime(59 * 60_000);
      // No se le pregunta, pero lo que dijo sigue a la vista.
      expect((await look()).items.map(({ id }) => id)).toEqual(['invitation:inv']);
      expect(asked()).toBe(1);

      vi.advanceTimersByTime(60_000);
      await look();
      expect(asked()).toBe(2);

      api.almacenChanged();
      await look();
      expect(asked()).toBe(3);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('what is notified', () => {
  it('uses the best name there is', () => {
    expect(fromRequest({ ...LUIS, displayName: null }).title).toBe('luis@example.org');
    expect(fromRequest({ ...LUIS, displayName: null, email: null }).title).toBe('Alguien');
  });

  it('includes the ideas nobody has decided yet, except the ones from the administration', () => {
    const idea = { id: 'i', text: 'Un mapa', alias: 'Eva', status: 'NEW', createdAt: 'x' } as Idea;
    expect(fromIdea(idea)).toMatchObject({
      title: 'Idea nueva de Eva',
      detail: 'Un mapa',
      at: 'x',
    });
    expect(fromIdea({ ...idea, alias: null }).title).toBe('Idea nueva');
    expect(isWaiting(idea)).toBe(true);
    expect(isWaiting({ ...idea, status: 'PENDING' })).toBe(true);
    expect(isWaiting({ ...idea, status: 'ACCEPTED' })).toBe(false);
    expect(isWaiting({ ...idea, staff: true })).toBe(false);
    expect(isWaiting({ ...idea, mine: true })).toBe(false);
  });

  it('leads to the weekly check of its space', () => {
    expect(
      fromWeeklyCheck({ spaceId: 's1', space: 'Casa', pending: 5, since: '2026-12-28T00:00:00Z' }),
    ).toMatchObject({
      title: 'Repaso de la semana: Casa',
      detail: '5 preguntas de un toque. Dos minutos.',
      opens: 'almacen',
      entry: '#repaso/s1',
      waiting: true,
    });
  });

  it('explains what was decided and who invites', () => {
    const say = (kind: Notice['kind'], detail: string) => fromNotice({ ...HELLO, kind, detail });
    expect(say('ACCESS_GRANTED', 'HOGAR')).toMatchObject({
      title: 'Ya puedes entrar en HomeTools',
      opens: 'home',
    });
    expect(say('IDEA_DONE', 'Un mapa')).toMatchObject({ detail: 'Un mapa', opens: 'ideas' });
    expect(
      fromInvitation({
        id: 'x',
        space: 'Casa',
        invitedBy: 'Eva',
        expiresAt: '2026-12-31T10:00:00Z',
      }),
    ).toMatchObject({
      title: 'Eva te invita a Casa',
      at: '2026-12-01T10:00:00.000Z',
      waiting: true,
    });
  });
});
