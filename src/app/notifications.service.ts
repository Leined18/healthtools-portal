import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { AuthService } from '@auth0/auth0-angular';
import {
  catchError,
  combineLatest,
  defer,
  forkJoin,
  map,
  Observable,
  of,
  startWith,
  switchMap,
  tap,
} from 'rxjs';
import { AUTH0_CONFIG } from './auth.config';
import { Idea, IdeasService } from './ideas.service';
import { serverUrl } from './shell/shell';

/** Dónde se atiende o se ve aquello de lo que trata una notificación. */
export type NotificationPlace = 'users' | 'ideas' | 'home' | 'almacen';

export interface Notification {
  id: string;
  title: string;
  detail: string;
  /** Desde cuándo está. */
  at: string;
  /** null si basta con leerla. */
  opens: NotificationPlace | null;
  /** En qué parte de ese sitio, como un enlace interno del módulo. */
  entry?: string;
  /** Espera una respuesta: va antes que los avisos. */
  waiting: boolean;
  /** Aún no se ha visto en la campana. */
  unread: boolean;
  /** Es un mensaje de la administración para todas las personas. */
  announcement: boolean;
}

export interface NotificationList {
  /** Primero lo que espera respuesta y después lo demás; dentro de cada grupo, lo más reciente. */
  items: Notification[];
  /** Cuántas esperan respuesta y no caben en la lista. */
  more: number;
}

/** De quién es la campana. Solo decide qué se pregunta: los permisos los comprueba el servidor. */
export interface Viewer {
  admin: boolean;
  /** Tiene acceso a HomeTools: puede recibir invitaciones a un espacio de Almacén. */
  home: boolean;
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

/** Un aviso, tal como lo publica la app de Administración. */
export interface Notice {
  id: string;
  kind:
    | 'ACCESS_GRANTED'
    | 'ACCESS_DECLINED'
    | 'IDEA_ACCEPTED'
    | 'IDEA_DONE'
    | 'IDEA_DECLINED'
    | 'ANNOUNCEMENT';
  detail: string;
  createdAt: string;
  unread: boolean;
}

/** Una invitación a un espacio, tal como la publica Almacén (solo los campos que usa el portal). */
export interface Invitation {
  id: string;
  space: string;
  invitedBy: string;
  expiresAt: string;
}

/** Un espacio con preguntas del repaso semanal, tal como lo publica Almacén. */
export interface WeeklyCheck {
  spaceId: string;
  space: string;
  pending: number;
  /** Cuándo empezó la semana. */
  since: string;
}

/** Lo que esta persona ya ha visto en la campana o ha quitado de ella, tal como lo guarda Administración. */
interface Mark {
  item: string;
  removed: boolean;
}

/** Las notificaciones de una procedencia y cuántas hay en total, aunque no vengan todas. */
interface Group {
  items: Notification[];
  total: number;
}

const NONE: Group = { items: [], total: 0 };
const SHOWN = 8;
/** Almacén se apaga tras 15 minutos sin peticiones: preguntarle más a menudo lo tendría siempre encendido. */
const ALMACEN_EVERY_MS = 60 * 60_000;
/** Cuántas ideas, de las más recientes, se miran para saber cuáles están sin decidir. */
const RECENT_IDEAS = 50;
/** Lo que dura una invitación de Almacén: dice cuándo se envió. */
const INVITATION_MS = 30 * 24 * 3_600_000;

const ACCESS_GRANTED: Record<string, string> = {
  HOGAR: 'Ya puedes entrar en HomeTools',
  THERAPIST: 'Ya tienes acceso como terapeuta',
  ADMIN: 'Ya puedes administrar VitaTools',
};

export function fromRequest(request: AccessRequest): Notification {
  return {
    ...waiting(`access:${request.userId}/${request.role}/${request.at}`, request.at, 'users'),
    title: request.displayName || request.name || request.email || 'Alguien',
    detail: request.role === 'HOGAR' ? 'Pide acceso a HomeTools' : 'Pide acceso',
  };
}

export function fromIdea(idea: Idea): Notification {
  return {
    ...waiting(`idea:${idea.id}`, idea.editedAt ?? idea.createdAt, 'ideas'),
    title: idea.alias ? `Idea nueva de ${idea.alias}` : 'Idea nueva',
    detail: idea.text,
  };
}

export function fromInvitation(invitation: Invitation): Notification {
  const sent = new Date(Date.parse(invitation.expiresAt) - INVITATION_MS).toISOString();
  return {
    ...waiting(`invitation:${invitation.id}`, sent, 'almacen'),
    title: `${invitation.invitedBy} te invita a ${invitation.space}`,
    detail: 'Entra en Almacén para aceptar o rechazar.',
  };
}

export function fromWeeklyCheck({ spaceId, space, pending, since }: WeeklyCheck): Notification {
  return {
    ...waiting(`check:${spaceId}/${since}`, since, 'almacen'),
    entry: `#repaso/${spaceId}`,
    title: `Repaso de la semana: ${space}`,
    detail: `${pending} ${pending === 1 ? 'pregunta' : 'preguntas'} de un toque. Dos minutos.`,
  };
}

export function fromNotice(notice: Notice): Notification {
  return {
    id: notice.id,
    at: notice.createdAt,
    waiting: false,
    unread: notice.unread,
    announcement: notice.kind === 'ANNOUNCEMENT',
    ...messageOf(notice),
  };
}

function messageOf({ kind, detail }: Notice): Pick<Notification, 'title' | 'detail' | 'opens'> {
  switch (kind) {
    case 'ACCESS_GRANTED':
      return {
        title: ACCESS_GRANTED[detail] ?? 'Tienes un acceso nuevo',
        detail: 'La administración te ha dado acceso.',
        opens: detail === 'HOGAR' ? 'home' : null,
      };
    case 'ACCESS_DECLINED':
      return {
        title: 'No se ha aceptado tu acceso a HomeTools',
        detail: 'Puedes volver a pedirlo.',
        opens: null,
      };
    case 'IDEA_ACCEPTED':
      return { title: 'Tu idea se ha aceptado', detail, opens: 'ideas' };
    case 'IDEA_DONE':
      return { title: 'Tu idea ya está hecha', detail, opens: 'ideas' };
    case 'IDEA_DECLINED':
      return { title: 'Tu idea se ha descartado', detail, opens: 'ideas' };
    case 'ANNOUNCEMENT':
      return { title: 'Aviso para todos', detail, opens: null };
  }
}

function waiting(
  id: string,
  at: string,
  opens: NotificationPlace,
): Omit<Notification, 'title' | 'detail'> {
  return { id, at, opens, waiting: true, unread: true, announcement: false };
}

/** Sin lo que la persona quitó, y con lo que ya vio como visto. */
function withMarks({ items, total }: Group, marks: readonly Mark[]): Group {
  const removed = new Set(marks.filter((mark) => mark.removed).map(({ item }) => item));
  const seen = new Set(marks.map(({ item }) => item));
  const left = items
    .filter(({ id }) => !removed.has(id))
    .map((item) => (seen.has(item.id) ? { ...item, unread: false } : item));
  return { items: left, total: total - (items.length - left.length) };
}

/** Las que aún no se han aceptado ni descartado. Las que escribe la propia administración no avisan. */
export function isWaiting(idea: Idea): boolean {
  return (idea.status === 'PENDING' || idea.status === 'NEW') && !idea.staff && !idea.mine;
}

/** Lo que hay que contarle a quien ha entrado: lo que espera su respuesta y sus avisos. */
@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly ideas = inject(IdeasService);
  private readonly api = serverUrl(AUTH0_CONFIG.accountApiBaseUrl);
  private readonly almacen = serverUrl('/apps/almacen/api/v1');
  /** Lo último que dijo Almacén y cuándo se le preguntó. */
  private almacenGroups: Group[] = [];
  private almacenAskedAt = -Infinity;

  /** Lo de Almacén llega después si hay que encenderlo; mientras, se ve lo demás y lo último que dijo. */
  load({ admin, home }: Viewer): Observable<NotificationList> {
    const none = of(NONE);
    return combineLatest([
      forkJoin([
        this.notices(),
        this.marks(),
        admin ? this.requests() : none,
        admin ? this.undecidedIdeas() : none,
      ]),
      home ? this.fromAlmacen() : of([]),
    ]).pipe(
      map(([[notices, marks, ...platform], almacen]) => {
        const groups = [...platform, ...almacen].map((group) => withMarks(group, marks));
        const all = groups.flatMap(({ items }) => items).sort((a, b) => b.at.localeCompare(a.at));
        const shown = all.slice(0, SHOWN);
        const total = groups.reduce((sum, group) => sum + group.total, 0);
        const rest = withMarks({ items: notices, total: notices.length }, marks).items;
        return { items: [...shown, ...rest], more: total - shown.length };
      }),
    );
  }

  /** Lo de Almacén puede haber cambiado: la próxima vez se le pregunta, aunque haga poco de la anterior. */
  almacenChanged(): void {
    this.almacenAskedAt = -Infinity;
  }

  /** Dar por visto o quitar de la lista. Quitarlo de aquí no lo resuelve: sigue en su sitio. */
  mark(items: string[], removed: boolean): Observable<void> {
    return this.withSession((headers) =>
      this.http.put<void>(`${this.api}/me/notices/marks`, { items, removed }, { headers }),
    );
  }

  /** Solo ADMIN. */
  announce(text: string): Observable<Notification> {
    return this.withSession((headers) =>
      this.http.post<Notice>(`${this.api}/notices`, { text }, { headers }),
    ).pipe(map(fromNotice));
  }

  /** Solo ADMIN. */
  withdraw(id: string): Observable<void> {
    return this.withSession((headers) =>
      this.http.delete<void>(`${this.api}/notices/${encodeURIComponent(id)}`, { headers }),
    );
  }

  private notices(): Observable<Notification[]> {
    return this.withSession((headers) =>
      this.http.get<Notice[]>(`${this.api}/me/notices`, { headers }),
    ).pipe(map((notices) => notices.map(fromNotice)));
  }

  /** Si Administración aún no sabe de marcas, la campana sigue sirviendo. */
  private marks(): Observable<Mark[]> {
    return this.withSession((headers) =>
      this.http.get<Mark[]>(`${this.api}/me/notices/marks`, { headers }),
    ).pipe(catchError(() => of([])));
  }

  private requests(): Observable<Group> {
    return this.withSession((headers) =>
      this.http.get<{ items: AccessRequest[]; totalItems: number }>(`${this.api}/access-requests`, {
        params: { size: SHOWN },
        headers,
      }),
    ).pipe(map(({ items, totalItems }) => ({ items: items.map(fromRequest), total: totalItems })));
  }

  private undecidedIdeas(): Observable<Group> {
    return this.ideas.list(0, true, RECENT_IDEAS).pipe(
      map(({ items }) => items.filter(isWaiting).map(fromIdea)),
      map((items) => ({ items, total: items.length })),
    );
  }

  private fromAlmacen(): Observable<Group[]> {
    return defer(() => {
      if (Date.now() - this.almacenAskedAt < ALMACEN_EVERY_MS) {
        return of(this.almacenGroups);
      }
      return forkJoin([
        this.askAlmacen('invitations', fromInvitation),
        this.askAlmacen('checks', fromWeeklyCheck),
      ]).pipe(
        tap((groups) => {
          this.almacenGroups = groups;
          this.almacenAskedAt = Date.now();
        }),
        startWith(this.almacenGroups),
      );
    });
  }

  /** Es otra app: si está parada, lo demás se ve igual. */
  private askAlmacen<T>(
    path: string,
    toNotification: (item: T) => Notification,
  ): Observable<Group> {
    return this.withSession((headers) =>
      this.http.get<T[]>(`${this.almacen}/${path}`, { headers }),
    ).pipe(
      map((list) => ({ items: list.map(toNotification), total: list.length })),
      catchError(() => of(NONE)),
    );
  }

  private withSession<T>(request: (headers: HttpHeaders) => Observable<T>): Observable<T> {
    return this.auth
      .getAccessTokenSilently()
      .pipe(switchMap((token) => request(new HttpHeaders({ Authorization: `Bearer ${token}` }))));
  }
}
