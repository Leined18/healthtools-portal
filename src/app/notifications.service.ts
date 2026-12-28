import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import { forkJoin, map, Observable, switchMap } from 'rxjs';
import { AUTH0_CONFIG } from './auth.config';
import { Idea, IdeasService } from './ideas.service';
import { serverUrl } from './shell/shell';

/** Algo que espera una decisión: alguien pide acceso o hay una idea sin decidir. */
export interface Notification {
  id: string;
  kind: 'access' | 'idea';
  title: string;
  detail: string;
  /** Desde cuándo espera. */
  at: string;
}

export interface NotificationList {
  /** Primero lo más reciente. */
  items: Notification[];
  /** Puede haber más de las que se enseñan. */
  total: number;
}

/** Una solicitud de acceso, tal como la publica la app de Administración (solo los campos que usa el portal). */
export interface AccessRequest {
  userId: string;
  role: string;
  at: string;
  email: string | null;
  name: string | null;
  displayName: string | null;
}

const SHOWN = 8;
/** Cuántas ideas, de las más recientes, se miran para saber cuáles están sin decidir. */
const RECENT_IDEAS = 50;

export function fromRequest(request: AccessRequest): Notification {
  return {
    id: `${request.userId}/${request.role}`,
    kind: 'access',
    title: request.displayName || request.name || request.email || 'Alguien',
    detail: request.role === 'HOGAR' ? 'Pide acceso a HomeTools' : 'Pide acceso',
    at: request.at,
  };
}

export function fromIdea(idea: Idea): Notification {
  return {
    id: idea.id,
    kind: 'idea',
    title: idea.alias ? `Idea nueva de ${idea.alias}` : 'Idea nueva',
    detail: idea.text,
    at: idea.editedAt ?? idea.createdAt,
  };
}

/** Las que aún no se han aceptado ni descartado. Las que escribe la propia administración no avisan. */
export function isWaiting(idea: Idea): boolean {
  return (idea.status === 'PENDING' || idea.status === 'NEW') && !idea.staff && !idea.mine;
}

/** Lo que espera a la administración: solicitudes de acceso e ideas del buzón. */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly ideas = inject(IdeasService);
  private readonly url = serverUrl(`${AUTH0_CONFIG.accountApiBaseUrl}/access-requests`);

  /** Solo ADMIN: lo comprueba el servidor. */
  pending(): Observable<NotificationList> {
    return forkJoin([this.requests(), this.ideas.list(0, true, RECENT_IDEAS)]).pipe(
      map(([requests, ideas]) => {
        const waiting = ideas.items.filter(isWaiting);
        const all = [...requests.items.map(fromRequest), ...waiting.map(fromIdea)];
        return {
          items: all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, SHOWN),
          total: requests.totalItems + waiting.length,
        };
      }),
    );
  }

  private requests(): Observable<{ items: AccessRequest[]; totalItems: number }> {
    return this.auth.getAccessTokenSilently().pipe(
      switchMap((token) =>
        this.http.get<{ items: AccessRequest[]; totalItems: number }>(this.url, {
          params: { size: SHOWN },
          headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
        }),
      ),
    );
  }
}
