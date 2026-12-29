import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Idea } from './ideas.service';

/** «Yo también»: sumarse a lo que escribió otra persona. */
@Component({
  selector: 'app-me-too',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './me-too.scss',
  template: `
    <button
      type="button"
      class="metoo"
      [attr.aria-pressed]="idea().supported"
      [disabled]="disabled()"
      (click)="pressed.emit()"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20Z"
        />
      </svg>
      Yo también
      @if (idea().supports) {
        <span>{{ idea().supports }}</span>
      }
    </button>
  `,
})
export class MeToo {
  readonly idea = input.required<Idea>();
  readonly disabled = input(false);
  readonly pressed = output<void>();
}
