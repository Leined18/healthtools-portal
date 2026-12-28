import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '@auth0/auth0-angular';
import { of } from 'rxjs';
import { isSafeLink } from './place';
import { UniversalSearchService } from './universal-search.service';

describe('UniversalSearchService', () => {
  it('busca en todo desde la portada y solo en su familia desde una página', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getAccessTokenSilently: () => of('token') } },
      ],
    });
    const service = TestBed.inject(UniversalSearchService);
    const http = TestBed.inject(HttpTestingController);

    service.search(' taladro ').subscribe();
    service.search('mareo', 'health').subscribe();

    const [all, health] = http.match(() => true).map(({ request }) => request);
    expect(all.params.toString()).toBe('q=taladro');
    expect(all.headers.get('Authorization')).toBe('Bearer token');
    expect(health.params.toString()).toBe('q=mareo&family=health');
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
