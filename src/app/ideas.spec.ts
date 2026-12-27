import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Ideas, explain } from './ideas';
import { Idea, IdeasService } from './ideas.service';

const IDEA: Idea = {
  id: '1',
  text: 'Un modo oscuro',
  alias: null,
  staff: false,
  guest: false,
  status: 'NEW',
  createdAt: '2026-12-27T00:00:00Z',
  mine: false,
};

describe('Ideas', () => {
  const api = { list: vi.fn(), propose: vi.fn(), changeStatus: vi.fn(), delete: vi.fn() };
  let fixture: ComponentFixture<Ideas>;
  const element = () => fixture.nativeElement as HTMLElement;

  function show(inputs: { authenticated?: boolean; admin?: boolean }, items = [IDEA]): void {
    api.list.mockReturnValue(of({ items, totalItems: items.length, totalPages: 1 }));
    TestBed.configureTestingModule({ providers: [{ provide: IdeasService, useValue: api }] });
    fixture = TestBed.createComponent(Ideas);
    fixture.componentRef.setInput('authenticated', !!inputs.authenticated);
    fixture.componentRef.setInput('admin', !!inputs.admin);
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

    expect(api.propose).toHaveBeenCalledWith('Recetas', '', true);
    expect(element().querySelector('.text')!.textContent).toBe('Recetas');
    expect(box.value).toBe('');
  });

  it('tells a guest that the idea waits for a review, and does not show it as published', () => {
    show({});
    api.propose.mockReturnValue(of({ ...IDEA, id: '2', guest: true, status: 'PENDING' }));
    element().querySelector('textarea')!.value = 'Recetas';
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(api.propose).toHaveBeenCalledWith('Recetas', '', false);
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
    const select = element().querySelector('select')!;
    select.value = 'DONE';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(select.value).toBe('NEW');
    expect(element().querySelector('.status')!.textContent).toBe('Nueva');
  });

  it('asks before deleting', () => {
    show({ authenticated: true }, [{ ...IDEA, mine: true }]);
    api.delete.mockReturnValue(of(undefined));
    element().querySelector<HTMLButtonElement>('.tools button')!.click();
    fixture.detectChanges();
    expect(api.delete).not.toHaveBeenCalled();

    element().querySelector<HTMLButtonElement>('.tools button')!.click();
    fixture.detectChanges();
    expect(api.delete).toHaveBeenCalledWith('1');
    expect(element().querySelector('.idea')).toBeNull();
  });

  it('explains errors without showing the internal ones', () => {
    const error = (status: number, body: unknown) =>
      explain(new HttpErrorResponse({ status, error: body }));
    expect(error(400, { detail: 'x', errors: { alias: 'Reservado' } })).toBe('Reservado');
    expect(error(500, { detail: 'NullPointer' })).toContain('Inténtalo de nuevo');
    expect(error(0, new ProgressEvent('error'))).toContain('Inténtalo de nuevo');
  });
});
