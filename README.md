# healthtools-portal

Portal de **VitaTools**, la plataforma que reúne las familias HealthTools (salud) y HomeTools (hogar). Es la página
principal: da acceso a cada familia (`#healthtools`, `#hometools`), cuya página muestra sus apps, e inicia sesión con
Auth0. Administración está en el menú de la cuenta. Aplicación Angular standalone. Los repositorios y los identificadores internos conservan el nombre `healthtools`
([ADR-007 de VitaTools](https://github.com/Leined18/VitaTools/blob/main/docs/adr/0007-vitatools-familias.md)).

## Cómo encaja

El portal es una SPA estática. No conoce ninguna app concreta: pide el catálogo a `/api/modules` y el perfil
del usuario a `/apps/admin/api/v1/me` (app de Administración). Todo va por rutas del mismo origen, que el
[gateway](https://github.com/Leined18/healthtools-gateway) reparte:

| Ruta | Destino |
|---|---|
| `/api/modules` | catálogo, armado por el gateway con el `/manifest` de cada app |
| `/api/search?q=` | buscador universal (ADR-006): Enter en la portada, con sesión, busca dentro de los módulos de salud |
| `/apps/admin/api/v1/ideas` | Feedback (`#ideas`, y el botón de la barra desde cualquier módulo, que ya lo trae elegido): leer y escribir es público; decidir, `ADMIN` |
| `/apps/admin/api/v1/me/notices` y `/notices` | la campana de notificaciones de la barra, para quien ha entrado: lo decidido sobre su acceso o sus ideas y los avisos para todos, que escribe `ADMIN` desde la propia campana. Se mira al abrir, al volver a la página y cada 2 minutos |
| `/apps/admin/api/v1/me/notices/marks` | la misma campana: qué ha visto y qué ha quitado cada persona, igual en todos sus dispositivos. El número cuenta solo lo que falta por ver |
| `/apps/admin/api/v1/access-requests` | la misma campana, solo `ADMIN`: quién espera acceso y, con `/ideas`, qué ideas están sin decidir |
| `/apps/almacen/api/v1/invitations` y `/checks` | la misma campana, solo `HOGAR`: invitaciones a un espacio de Almacén y el repaso de la semana. Se pregunta al abrir y al salir de Almacén y, si no, una vez por hora, para dejar que se apague. No retrasa lo demás ni lo oculta si falla |
| `/apps/<app>/**` | cada app (biomagnetismo, admin...) |
| resto | este portal |

Cada módulo le cuenta por dónde va la persona (`healthtools:place`): el portal lo guarda en su dirección
(`#almacen/listas`), así que recargar deja a cada uno donde estaba. El módulo abierto se puede instalar como app propia
desde el menú de la cuenta, que abre su página en el navegador: solo desde ella se puede instalar.

## Desarrollo

```powershell
npm ci
npm start
```

Abre `http://localhost:4200`. `proxy.conf.json` envía `/api/**` y `/apps/**` al gateway en
`http://localhost:8080`: arranca antes la plataforma con `docker compose up` desde el paraguas.

## Autenticación

El dominio, el Client ID público y la audience de Auth0 están en `src/app/auth.config.ts`. No pongas secretos
de Auth0 en Angular. La aplicación SPA de Auth0 debe permitir `http://localhost:4200/` y `http://localhost:8080/`
como callback y logout URL, y `http://localhost:4200` y `http://localhost:8080` como orígenes web.

## Instalar como aplicación (PWA)

El portal se puede instalar desde Chrome, Edge o Android ("Instalar VitaTools") y desde Safari en iPhone
("Añadir a pantalla de inicio"). El service worker (`ngsw-config.json`) solo guarda la interfaz: HTML, CSS, JS e
iconos. **Nunca guarda respuestas de la API** ni datos de pacientes, y no intercepta `/apps/**` ni `/api/**`. Siempre pide la página al servidor y solo usa la copia guardada sin conexión, para que una versión nueva se vea al recargar. Sin conexión se abre la interfaz con un aviso. Cuando hay una versión nueva, se ofrece
"Actualizar" en vez de recargar por sorpresa. Solo se activa en la build de producción (`npm run build`).

## App de escritorio (Tauri 2)

El mismo portal, empaquetado en una ventana para Windows, macOS y Linux (`src-tauri/`). Las apps
(biomagnetismo y las que vengan) se siguen cargando desde el servidor, así que una app nueva aparece sin
publicar otra versión del escritorio. Diseño en el ADR-004 del repo paraguas.

- **Servidor:** se fija al compilar con `HEALTHTOOLS_SERVER_URL` (https obligatorio salvo `localhost`). Sin
  ella, apunta a `http://localhost:8080`, el gateway del `docker compose` local.
- **Login:** se abre en el navegador del sistema y vuelve a la app por el esquema
  `io.github.leined18.healthtools://callback`, con la aplicación *Native* de Auth0 (`nativeClientId` en
  `src/app/auth.config.ts`). La sesión se mantiene con refresh tokens rotatorios.
- **Actualizar desde «Health Tools»:** el MSI fija `upgradeCode`, así que VitaTools sustituye a la versión anterior
  en vez de instalarse al lado (es el código que Tauri calculaba para «Health Tools»; no lo cambies). El instalador `-setup.exe` no puede hacerlo: desinstala antes «Health Tools».
- **Permisos mínimos** (`src-tauri/capabilities/default.json`): recibir enlaces profundos y abrir URLs de
  Auth0 en el navegador. Nada de acceso a ficheros ni a la shell.
- **Sin datos en el equipo:** la app no guarda respuestas de la API; solo la sesión de Auth0.

```bash
# Requisitos: Rust estable y, en Linux, libwebkit2gtk-4.1-dev (ver https://v2.tauri.app/start/prerequisites/)
npm run tauri dev                                  # ventana de desarrollo contra ng serve
HEALTHTOOLS_SERVER_URL=https://salud.example npx tauri build   # instaladores en src-tauri/target/release/bundle
```

La CI (`.github/workflows/desktop.yml`) compila Linux en cada PR y genera los instaladores de los tres
sistemas al fusionar en `main`, como artefactos descargables desde la pestaña Actions. Los instaladores no
van firmados: Windows (SmartScreen) y macOS (Gatekeeper) avisarán al abrirlos hasta que se compre un
certificado de firma.

## App móvil (Capacitor 8, Android)

El mismo portal empaquetado para Android (`android/`, `capacitor.config.ts`), con el mismo login que el
escritorio: Custom Tabs del sistema y vuelta por
`io.github.leined18.healthtools://leined-dev.eu.auth0.com/capacitor/io.github.leined18.healthtools/callback`.

- **Sin copias de seguridad** de la app (`allowBackup=false` y `data_extraction_rules.xml`): la sesión no sale
  del teléfono.
- **Sin tráfico http** en la build de publicación. La de depuración solo permite `localhost` y `10.0.2.2`, para
  probar contra el servidor local.
- **iOS** queda para cuando haya un Mac con Xcode y cuenta de Apple Developer (`npx cap add ios`). Mientras,
  en iPhone se usa la PWA ("Añadir a pantalla de inicio").

```bash
# Requisitos: Android Studio (SDK 36) y JDK 21
npm run build:native && npx cap sync android
npx cap open android                         # abrir en Android Studio y ejecutar en el móvil o el emulador
adb reverse tcp:8080 tcp:8080                # el móvil llega al docker compose local en http://localhost:8080
```

La CI (`.github/workflows/android.yml`) compila el APK de depuración en cada PR, conectado a
`https://vitatools.es`. Al fusionar en `main` lo publica en un enlace fijo:
[VitaTools.apk](https://github.com/Leined18/healthtools-portal/releases/download/android/VitaTools.apk). Para
instalarlo hay que permitir "instalar apps de origen desconocido". Cada build va firmada con una clave de
depuración distinta, así que para poner una versión nueva hay que desinstalar antes la anterior. Publicar en Google Play requiere una cuenta de desarrollador y una clave de firma propia.

## Compilar

```powershell
npm ci
npm run build
```

Los recursos quedan en `dist/`.

## Formato

```bash
npm run format          # aplica Prettier
npm run format:check    # lo que comprueba la CI
```

## Docker

```bash
docker build -t healthtools-portal .
docker run -p 8080:8080 healthtools-portal
```

La imagen sirve la SPA con nginx sin root en el puerto 8080. Las rutas desconocidas devuelven `index.html`
para que funcione el enrutado de Angular.

## Operación

- Salud: `GET /healthz` responde `ok` (lo usa el `HEALTHCHECK` de la imagen).
- Logs de acceso: una línea JSON por petición en la salida estándar, con método, ruta, estado, duración y la
  cabecera `traceparent` del gateway para cruzarla con su traza. No se guarda la IP, el navegador ni la query.

## Publicación

La CI publica la imagen en `ghcr.io/leined18/healthtools-portal` al fusionar en `main` (etiquetas
`sha-<commit>` y `main`) y al crear una etiqueta `v1.2.3`. Antes la analiza con Grype y falla si hay
vulnerabilidades críticas con arreglo. La firma con cosign es opcional y funciona igual que en
[healthtools-gateway](https://github.com/Leined18/healthtools-gateway#publicación).
