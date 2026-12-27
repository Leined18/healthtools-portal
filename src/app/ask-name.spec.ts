import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AskName } from './ask-name';
import { AuthenticatedProfileService } from './authenticated-profile.service';

describe('AskName', () => {
  const rename = vi.fn();
  const named = vi.fn();
  let fixture: ComponentFixture<AskName>;
  const element = () => fixture.nativeElement as HTMLElement;

  function submit(name: string): void {
    element().querySelector('input')!.value = name;
    element().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  }

  beforeEach(() => {
    rename.mockReset();
    named.mockReset();
    // El navegador de las pruebas no abre diálogos.
    HTMLDialogElement.prototype.showModal ??= () => undefined;
    TestBed.configureTestingModule({
      providers: [{ provide: AuthenticatedProfileService, useValue: { rename } }],
    });
    fixture = TestBed.createComponent(AskName);
    fixture.componentInstance.named.subscribe(named);
    fixture.detectChanges();
  });

  it('saves the name', () => {
    const profile = { name: 'Ana' };
    rename.mockReturnValue(of(profile));
    submit(' Ana ');
    expect(rename).toHaveBeenCalledWith('Ana');
    expect(named).toHaveBeenCalledWith(profile);
  });

  it('does not take an empty name or an email', () => {
    submit('  ');
    expect(element().querySelector('.problem')!.textContent).toBe('Escribe tu nombre.');
    submit('ana@example.org');
    expect(element().querySelector('.problem')!.textContent).toContain('no tu correo');
    expect(rename).not.toHaveBeenCalled();
  });

  it('lets you try again when it could not be saved', () => {
    rename.mockReturnValue(throwError(() => new Error('sin red')));
    submit('Ana');
    expect(element().querySelector('.problem')!.textContent).toContain('Inténtalo de nuevo');
    expect(element().querySelector<HTMLButtonElement>('.save')!.disabled).toBe(false);
    expect(named).not.toHaveBeenCalled();
  });
});
