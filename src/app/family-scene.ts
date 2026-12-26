import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Paisaje de fondo de la página de una familia, con el mismo arco de luz que la portada: un lago al amanecer en
 * HealthTools y un barrio al anochecer en HomeTools. Es decoración y no enseña nada de ningún módulo.
 *
 * Lo importante está a la derecha: al recortarse se ve siempre, y a la izquierda queda sitio para el texto.
 */
@Component({
  selector: 'app-family-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  templateUrl: './family-scene.html',
  styleUrl: './family-scene.scss',
})
export class FamilyScene {
  /** Id de la familia: 'health' o 'home'. */
  readonly family = input.required<string>();
}
