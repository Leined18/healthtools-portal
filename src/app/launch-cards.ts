import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface LaunchCard {
  id: string;
  name: string;
  description: string;
  /** Línea pequeña bajo la descripción, p. ej. «2 módulos». */
  note?: string;
  /** Trazo SVG de 24×24; sin él se ve la inicial. */
  icon?: string;
}

/** Tarjetas de cristal que abren algo: una familia en la portada o un módulo en su página. */
@Component({
  selector: 'app-launch-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './launch-cards.scss',
  template: `
    <ul class="grid" [class.large]="large()">
      @for (card of cards(); track card.id) {
        <li>
          <button
            class="card"
            [class.match]="card.id === highlighted()"
            type="button"
            (click)="opened.emit(card.id)"
          >
            <span class="mark" aria-hidden="true">
              @if (card.icon) {
                <svg viewBox="0 0 24 24"><path [attr.d]="card.icon" /></svg>
              } @else {
                {{ card.name.charAt(0) }}
              }
            </span>
            <span class="name">{{ card.name }}</span>
            <span class="description">{{ card.description }}</span>
            @if (card.note) {
              <span class="note">{{ card.note }}</span>
            }
            @if (large() && cards().length === 1 && card.icon) {
              <svg class="watermark" viewBox="0 0 24 24" aria-hidden="true">
                <path [attr.d]="card.icon" />
              </svg>
            }
            <span class="go" aria-hidden="true">→</span>
          </button>
        </li>
      }
    </ul>
  `,
})
export class LaunchCards {
  readonly cards = input.required<readonly LaunchCard[]>();
  /** Id de la tarjeta que abriría Enter; se marca. */
  readonly highlighted = input<string | null>(null);
  /** Pocas tarjetas y grandes: los accesos de la portada. */
  readonly large = input(false);
  readonly opened = output<string>();
}
