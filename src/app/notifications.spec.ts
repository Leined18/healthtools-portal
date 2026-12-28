import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Notifications } from './notifications';
import { Idea } from './ideas.service';
import { fromIdea, fromRequest, isWaiting, NotificationsService } from './notifications.service';

const LUIS = {
  userId: 'auth0|luis',
  role: 'HOGAR',
  at: '2026-12-28T01:00:00Z',
  email: 'luis@example.org',
  name: null,
  displayName: 'Luis',
};

describe('Notifications', () => {
  const pending = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    pending.mockReset().mockReturnValue(of({ items: [fromRequest(LUIS)], total: 1 }));
    TestBed.configureTestingModule({
      providers: [{ provide: NotificationsService, useValue: { pending } }],
    });
  });
  afterEach(() => vi.useRealTimers());

  function render() {
    const fixture = TestBed.createComponent(Notifications);
    const pass = (ms: number) => {
      vi.advanceTimersByTime(ms);
      fixture.detectChanges();
    };
    fixture.detectChanges();
    pass(0);
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('.trigger')!;
    const count = () => root.querySelector('.count')?.textContent;
    const press = () => {
      trigger.click();
      fixture.detectChanges();
    };
    return { fixture, root, trigger, count, press, pass };
  }

  it('says how many are waiting, who they are, and leads to them', () => {
    const { fixture, root, trigger, count, press } = render();
    const opened = vi.fn();
    fixture.componentInstance.opened.subscribe(opened);
    expect(count()).toBe('1');
    expect(trigger.getAttribute('aria-label')).toBe('Notificaciones: 1 pendiente');
    expect(root.querySelector('.panel')).toBeNull();

    press();
    const item = root.querySelector<HTMLButtonElement>('.item')!;
    expect(item.textContent).toContain('Luis');
    expect(item.textContent).toContain('Pide acceso a HomeTools');

    item.click();
    fixture.detectChanges();
    expect(opened).toHaveBeenCalledExactlyOnceWith('access');
    expect(root.querySelector('.panel')).toBeNull();
  });

  it('looks again by itself, and keeps what it knew if that fails', () => {
    const { count, pass } = render();
    pending.mockReturnValue(of({ items: [fromRequest(LUIS)], total: 12 }));
    pass(120_000);
    expect(count()).toBe('9+');

    pending.mockReturnValue(throwError(() => new Error('boom')));
    pass(120_000);
    expect(count()).toBe('9+');
    expect(pending).toHaveBeenCalledTimes(3);
  });

  it('looks again when the ideas box is left, where they are decided', () => {
    const { fixture, count, pass } = render();
    fixture.componentRef.setInput('inIdeas', true);
    pass(0);
    pending.mockReturnValue(of({ items: [], total: 0 }));
    fixture.componentRef.setInput('inIdeas', false);
    pass(0);
    pass(0);
    expect(count()).toBeUndefined();
  });

  it('is quiet when nothing is waiting', () => {
    pending.mockReturnValue(of({ items: [], total: 0 }));
    const { root, count, press } = render();
    expect(count()).toBeUndefined();
    press();
    expect(root.querySelector('.panel')!.textContent).toContain('No tienes nada pendiente.');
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
});
