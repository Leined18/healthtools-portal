import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { of } from 'rxjs';
import { isSafeLink } from './place';
import { UniversalSearchService } from './universal-search.service';

describe('UniversalSearchService', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getAccessTokenSilently: () => of('token') } },
      ],
    });
  });

  it('busca en todo desde la portada y solo en su familia desde una página', () => {
    const service = TestBed.inject(UniversalSearchService);
    const http = TestBed.inject(HttpTestingController);

    service.search(' taladro ').subscribe();
    service.search('mareo', 'health').subscribe();

    const [all, health] = http.match(() => true).map(({ request }) => request);
    expect(all.params.toString()).toBe('q=taladro');
    expect(all.headers.get('Authorization')).toBe('Bearer token');
    expect(health.params.toString()).toBe('q=mareo&family=health');
  });

  it('repite la búsqueda mientras queden módulos encendiéndose, sin perder lo encontrado si falla', () => {
    vi.useFakeTimers();
    try {
      const http = TestBed.inject(HttpTestingController);
      const seen: string[][] = [];
      let failed = false;
      TestBed.inject(UniversalSearchService)
        .search('arroz')
        .subscribe({
          next: ({ waking }) => seen.push(waking ?? []),
          error: () => (failed = true),
        });
      const answer = (waking: string[]) =>
        http.expectOne(() => true).flush({ query: 'arroz', groups: [], unavailable: [], waking });

      answer(['Almacén', 'Cocina']);
      http.expectNone(() => true);
      vi.advanceTimersByTime(4000);
      answer(['Cocina']);
      vi.advanceTimersByTime(4000);
      http.expectOne(() => true).flush(null, { status: 502, statusText: 'Bad Gateway' });
      vi.advanceTimersByTime(60_000);

      http.expectNone(() => true);
      expect(seen).toEqual([['Almacén', 'Cocina'], ['Cocina']]);
      expect(failed).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('isSafeLink', () => {
  it('acepta enlaces dentro del módulo', () => {
    expect(isSafeLink('#par/6f1c4a8e-0000-4000-8000-000000000001')).toBe(true);
    expect(isSafeLink('#pacientes')).toBe(true);
  });

  it('rechaza cualquier otra cosa', () => {
    expect(isSafeLink('https://evil.example/')).toBe(false);
    expect(isSafeLink('//evil.example')).toBe(false);
    expect(isSafeLink('#a?b=c')).toBe(false);
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
  });
});
