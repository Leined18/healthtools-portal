import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Ideas, explain } from './ideas';
import { readable } from './idea-board';
import { Idea, IdeasService } from './ideas.service';
import { ModuleCatalogItem } from './module-catalog.service';
import { similarIdeas } from './similar-ideas';

const IDEA: Idea = {
  id: '1',
  text: 'Un modo oscuro',
  alias: null,
  staff: false,
  guest: false,
  status: 'NEW',
  createdAt: '2026-12-27T00:00:00Z',
  editedAt: null,
  mine: false,
  module: null,
  supports: 0,
  supported: false,
  leavesAt: null,
};
const MODULES = [
  { id: 'almacen', name: 'Almacén' },
  { id: 'cocina', name: 'Cocina' },
] as ModuleCatalogItem[];

describe('Ideas', () => {
  const api = {
    list: vi.fn(),
    propose: vi.fn(),
    edit: vi.fn(),
    changeStatus: vi.fn(),
    changeModule: vi.fn(),
    support: vi.fn(),
    delete: vi.fn(),
  };
  let fixture: ComponentFixture<Ideas>;
  const element = () => fixture.nativeElement as HTMLElement;

  function show(inputs: { authenticated?: boolean; admin?: boolean }, items = [IDEA]): void {
    api.list.mockReturnValue(of({ items, totalItems: items.length, totalPages: 1 }));
    TestBed.configureTestingModule({ providers: [{ provide: IdeasService, useValue: api }] });
    fixture = TestBed.createComponent(Ideas);
    fixture.componentRef.setInput('authenticated', !!inputs.authenticated);
    fixture.componentRef.setInput('admin', !!inputs.admin);
    fixture.componentRef.setInput('modules', MODULES);
    fixture.detectChanges();
  }

  beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()));

  it('lets anyone read and write, but not decide', () => {
    show({});
    expect(element().textContent).toContain('Un modo oscuro');
    expect(element().textContent).toContain('Sin firma');
    expect(element().querySelector('textarea')).not.toBeNull();
    expect(element().querySelector('.tools')).toBeNull();
  });

  it('adds the new idea on top and empties the box', () => {
    show({ authenticated: true });
    api.propose.mockReturnValue(of({ ...IDEA, id: '2', text: 'Recetas', mine: true }));
    const box = element().querySelector('textarea')!;
    box.value = 'Recetas';
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.propose).toHaveBeenCalledWith('Recetas', '', null, true);
    expect(element().querySelector('.board')!.textContent).toContain('Recetas');
    expect(box.value).toBe('');
  });

  it('tells a guest that the idea waits for a review, and does not show it as published', () => {
    show({});
    api.propose.mockReturnValue(of({ ...IDEA, id: '2', guest: true, status: 'PENDING' }));
    element().querySelector('textarea')!.value = 'Recetas';
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.propose).toHaveBeenCalledWith('Recetas', '', null, false);
    expect(element().querySelector('.sent')!.textContent).toContain('cuando la revisemos');
    expect(element().querySelectorAll('.idea').length).toBe(1);
  });

  it('keeps what was written when the server says no', () => {
    show({ authenticated: true });
    api.propose.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 429, error: { detail: 'Espera un rato' } })),
    );
    const box = element().querySelector('textarea')!;
    box.value = 'Recetas';
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(element().querySelector('[role=alert]')!.textContent).toBe('Espera un rato');
    expect(box.value).toBe('Recetas');
  });

  it('puts the status back if it could not be changed', () => {
    show({ authenticated: true, admin: true });
    api.changeStatus.mockReturnValue(throwError(() => new Error()));
    const select = element().querySelector<HTMLSelectElement>('.tools select')!;
    select.value = 'DONE';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(select.value).toBe('NEW');
    expect(element().querySelector('.status')!.textContent).toBe('Nueva');
  });

  it('asks before deleting', () => {
    show({ authenticated: true }, [{ ...IDEA, mine: true }]);
    api.delete.mockReturnValue(of(undefined));
    const button = () =>
      element().querySelector<HTMLButtonElement>('.tools button:not([aria-label^=Editar])')!;
    button().click();
    fixture.detectChanges();
    expect(api.delete).not.toHaveBeenCalled();

    button().click();
    fixture.detectChanges();
    expect(api.delete).toHaveBeenCalledWith('1');
    expect(element().querySelector('.idea')).toBeNull();
  });

  it('lets people change what they wrote, and only that', () => {
    const mine: Idea = { ...IDEA, mine: true, alias: 'Ana', status: 'ACCEPTED' };
    show({ authenticated: true, admin: false }, [mine, { ...IDEA, id: '2', text: 'De otra' }]);
    const edit = element().querySelectorAll<HTMLButtonElement>('[aria-label^=Editar]');
    expect(edit.length).toBe(1);
    edit[0].click();
    fixture.detectChanges();

    const form = element().querySelector<HTMLFormElement>('.idea form')!;
    const box = form.querySelector('textarea')!;
    expect(box.value).toBe('Un modo oscuro');
    expect(form.textContent).toContain('volverá a «Nueva»');

    box.value = ' ';
    form.dispatchEvent(new Event('submit'));
    expect(api.edit).not.toHaveBeenCalled();

    api.edit.mockReturnValue(
      of({ ...mine, text: 'Un modo claro', status: 'NEW', editedAt: '2026-12-28T00:00:00Z' }),
    );
    box.value = 'Un modo claro';
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.edit).toHaveBeenCalledWith('1', 'Un modo claro', 'Ana', null);
    expect(element().querySelector('.idea form')).toBeNull();
    expect(element().querySelector('.idea')!.textContent).toContain('Un modo claro');
    expect(element().querySelector('.idea')!.textContent).toContain('Editada');
  });

  it('groups by module what is open, and keeps apart what is closed', () => {
    const idea = (id: string, more: Partial<Idea>) => ({ ...IDEA, id, text: id, ...more });
    show({}, [
      idea('sin-módulo', { module: 'desaparecido' }),
      idea('poco', { module: 'almacen', supports: 1 }),
      idea('mucho', { module: 'almacen', supports: 5 }),
      idea('hecha', { module: 'almacen', status: 'DONE', leavesAt: '2027-01-28T12:00:00Z' }),
    ]);
    const groups = () => [...element().querySelectorAll('.group h2')].map((h) => h.textContent);
    expect(groups()).toEqual(['Almacén', 'VitaTools en general']);
    const open = [...element().querySelectorAll('.group')[0].querySelectorAll(':scope > ul p')];
    expect(open.map((p) => p.textContent)).toEqual(['mucho', 'poco']);
    expect(element().querySelector('details')!.textContent).toContain('Se retira el 28/01');

    element().querySelectorAll<HTMLButtonElement>('.chips button')[2].click();
    fixture.detectChanges();
    expect(groups()).toEqual(['VitaTools en general']);
  });

  it('offers to join a similar idea while writing', () => {
    show({ authenticated: true }, [{ ...IDEA, text: 'Un modo oscuro para la noche' }]);
    api.support.mockReturnValue(of({ ...IDEA, supports: 1, supported: true }));
    const box = element().querySelector('textarea')!;
    box.value = 'Pantalla en modo oscuro por la noche';
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    element().querySelector<HTMLButtonElement>('.similar .metoo')!.click();
    fixture.detectChanges();
    expect(api.support).toHaveBeenCalledWith('1', true);
    expect(element().querySelector('.idea .metoo')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('asks guests to sign in before supporting, and nobody supports their own', () => {
    show({}, [IDEA, { ...IDEA, id: '2', mine: true, supports: 2 }]);
    const login = vi.fn();
    fixture.componentInstance.login.subscribe(login);
    const buttons = element().querySelectorAll<HTMLButtonElement>('.metoo');
    expect(buttons.length).toBe(1);
    buttons[0].click();
    expect(login).toHaveBeenCalled();
    expect(api.support).not.toHaveBeenCalled();
    expect(element().textContent).toContain('2 personas más la quieren');
  });

  it('finds similar ideas by what they are about, not by common words', () => {
    const idea = (text: string, more: Partial<Idea> = {}): Idea => ({ ...IDEA, text, ...more });
    const ideas = [
      idea('Avisar cuando caduca la comida'),
      idea('Me gustaría que hubiera una idea para poder hacer más cosas'),
      idea('Caducidad de la comida', { status: 'DONE' }),
      idea('Caducidad de la comida', { mine: true }),
    ];
    expect(similarIdeas('Me gustaría ver la caducidad de mi comida', ideas)).toEqual([ideas[0]]);
    expect(similarIdeas('Me gustaría que', ideas)).toEqual([]);
  });

  it('shows the first line as the title, without the module', () => {
    expect(readable('[Cocina] Menú\n\nQue proponga cenas')).toEqual({
      title: 'Menú',
      body: 'Que proponga cenas',
    });
    expect(readable('Una sola línea')).toEqual({ title: '', body: 'Una sola línea' });
  });

  it('explains errors without showing the internal ones', () => {
    const error = (status: number, body: unknown) =>
      explain(new HttpErrorResponse({ status, error: body }));
    expect(error(400, { detail: 'x', errors: { alias: 'Reservado' } })).toBe('Reservado');
    expect(error(500, { detail: 'NullPointer' })).toContain('Inténtalo de nuevo');
    expect(error(0, new ProgressEvent('error'))).toContain('Inténtalo de nuevo');
  });
});
