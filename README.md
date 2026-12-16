# healthtools-portal

Portal de [HealthTools](https://github.com/Leined18/Health_Tools_JavaProyect): la página principal que muestra
una tarjeta por cada módulo o app registrada e inicia sesión con Auth0.
Aplicación Angular standalone con Bootstrap.

## Cómo encaja

El portal es una SPA estática. No conoce ninguna app concreta: pide el catálogo a `/api/modules` y el perfil
del usuario a `/user-api/users/me`. Todo va por rutas del mismo origen, que el
[gateway](https://github.com/Leined18/healthtools-gateway) reparte:

| Ruta | Destino |
|---|---|
| `/api/**`, `/modules/**`, `/database/**`, `/css/**` | monolito modular (transitorio) |
| `/user-api/**` | user-service (`/api/v1/**`) |
| resto | este portal |

## Desarrollo

```powershell
npm ci
npm start
```

Abre `http://localhost:4200`. `proxy.conf.json` envía el catálogo y los recursos de módulos al monolito en
`http://localhost:8080`, y `/user-api/*` a user-service en `http://localhost:8083/api/v1/*`.
Arranca esos dos servicios en otras terminales (ver el README del paraguas).

## Autenticación

El dominio, el Client ID público y la audience de Auth0 están en `src/app/auth.config.ts`. No pongas secretos
de Auth0 en Angular. La aplicación SPA de Auth0 debe permitir `http://localhost:4200/` y `http://localhost:8080/`
como callback y logout URL, y `http://localhost:4200` y `http://localhost:8080` como orígenes web.

## Compilar

```powershell
npm ci
npm run build
```

Los recursos quedan en `dist/`.

## Docker

```bash
docker build -t healthtools-portal .
docker run -p 8080:8080 healthtools-portal
```

La imagen sirve la SPA con nginx sin root en el puerto 8080. Las rutas desconocidas devuelven `index.html`
para que funcione el enrutado de Angular.
