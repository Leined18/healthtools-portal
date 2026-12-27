import { TestBed } from '@angular/core/testing';
import { AccountMenu } from './account-menu';
import { ModuleCatalogItem } from './module-catalog.service';

const admin = { id: 'admin', name: 'Administración' } as ModuleCatalogItem;

describe('AccountMenu', () => {
  async function render() {
    const fixture = TestBed.createComponent(AccountMenu);
    fixture.componentRef.setInput('name', 'Ana Prueba');
    fixture.componentRef.setInput('modules', [admin]);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const trigger = root.querySelector<HTMLButtonElement>('.trigger')!;
    const items = () =>
      [...root.querySelectorAll('.menu button')].map((item) => item.textContent?.trim());
    return { fixture, root, trigger, items };
  }

  it('está cerrado hasta que se pulsa y lleva a Administración', async () => {
    const { fixture, root, trigger, items } = await render();
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe((module) => opened.push(module.id));
    expect(items()).toEqual([]);

    trigger.click();
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(items()).toEqual(['Administración', 'Buzón de ideas', 'Cerrar sesión']);

    root.querySelector<HTMLButtonElement>('.menu button')!.click();
    await fixture.whenStable();
    expect(opened).toEqual(['admin']);
    expect(items()).toEqual([]);
  });

  it('lleva al buzón de ideas', async () => {
    const { fixture, root, trigger, items } = await render();
    const ideas = vi.fn();
    fixture.componentInstance.ideas.subscribe(ideas);
    trigger.click();
    await fixture.whenStable();

    root.querySelectorAll<HTMLButtonElement>('.menu button')[1].click();
    await fixture.whenStable();
    expect(ideas).toHaveBeenCalledOnce();
    expect(items()).toEqual([]);
  });

  it('se cierra con Escape y con un clic fuera', async () => {
    const { fixture, trigger, items } = await render();
    for (const close of [
      () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })),
      () => document.dispatchEvent(new MouseEvent('click')),
    ]) {
      trigger.click();
      await fixture.whenStable();
      expect(items().length).toBe(3);
      close();
      await fixture.whenStable();
      expect(items()).toEqual([]);
    }
  });
});
