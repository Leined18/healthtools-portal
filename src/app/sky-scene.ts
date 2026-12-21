import { ChangeDetectionStrategy, Component } from '@angular/core';

/** Decoración de la portada: arco de luz y cubos de cristal flotando. No tiene contenido. */
@Component({
  selector: 'app-sky-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <div class="arch"></div>
    <div class="orb"></div>
    @for (cube of cubes; track cube) {
      <div class="cube" [class]="cube"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    }
  `,
  styleUrl: './sky-scene.scss',
})
export class SkyScene {
  protected readonly cubes = ['cube cube-1', 'cube cube-2', 'cube cube-3', 'cube cube-4'];
}
