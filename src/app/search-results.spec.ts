import { TestBed } from '@angular/core/testing';
import { SearchResults } from './search-results';
import { SearchResponse } from './universal-search.service';

describe('SearchResults', () => {
  function render(response: Partial<SearchResponse>): HTMLElement {
    const fixture = TestBed.createComponent(SearchResults);
    fixture.componentRef.setInput('state', {
      kind: 'ready',
      response: { query: 'dolor en el pecho', groups: [], unavailable: [], ...response },
    });
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('muestra la señal de alarma antes que nada, aunque no haya resultados', () => {
    const view = render({
      alarms: [
        { advice: 'Llama al 112.', signs: ['Dolor en el pecho', 'Dificultad para respirar'] },
      ],
    });

    const alarm = view.querySelector('[role="alert"]');
    expect(alarm?.textContent).toContain('Dolor en el pecho · Dificultad para respirar');
    expect(alarm?.textContent).toContain('Llama al 112.');
    expect(alarm?.nextElementSibling?.classList).toContain('results-notice');
  });

  it('dice qué módulos se están encendiendo', () => {
    const view = render({ waking: ['Almacén', 'Cocina'] });

    expect(view.querySelector('[role="status"]')?.textContent).toContain(
      'Encendiendo Almacén, Cocina',
    );
  });

  it('funciona con un gateway que aún no envía señales de alarma', () => {
    const view = render({});

    expect(view.querySelector('[role="alert"]')).toBeNull();
    expect(view.textContent).toContain('no un diagnóstico');
  });
});
