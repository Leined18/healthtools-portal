import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { serverUrl } from './shell/shell';

export interface ModuleCatalogItem {
  id: string;
  name: string;
  description: string;
  /** Nombre de un icono del portal (ver module-icons.ts). */
  icon?: string;
  category: string;
  basePath: string;
  uiPath: string;
  /** Familia de VitaTools: 'health', 'home' o 'platform' (ADR-007). Las apps antiguas no la mandan. */
  family?: string | null;
  /** El módulo responde al buscador universal (ADR-006). */
  search?: boolean;
}

@Injectable({ providedIn: 'root' })
export class ModuleCatalogService {
  private readonly http = inject(HttpClient);

  getModules(): Observable<ModuleCatalogItem[]> {
    return this.http.get<ModuleCatalogItem[]>(serverUrl('/api/modules'));
  }
}
