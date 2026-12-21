import { isSafeLink } from './universal-search.service';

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
