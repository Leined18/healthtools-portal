import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ModuleCatalogItem } from './module-catalog.service';
import { ModuleFamily } from './module-families';

/** Una familia en la portada: su nombre, las tarjetas de sus módulos y su aviso, si lo tiene. */
@Component({
  selector: 'app-family-section',
  templateUrl: './family-section.html',
  styleUrl: './family-section.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FamilySection {
  readonly family = input.required<ModuleFamily>();
  /** Id del módulo que abriría Enter; se marca en su tarjeta. */
  readonly highlighted = input<string | null>(null);
  readonly opened = output<ModuleCatalogItem>();
}
