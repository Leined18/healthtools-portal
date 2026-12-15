# Cliente Angular

La aplicación principal se desarrolla aquí, consume el catálogo REST de Spring Boot en `/api/modules` y usa Auth0 para autenticar a las personas.

## Desarrollo

Desde esta carpeta instala dependencias y levanta el servidor de desarrollo:

```powershell
npm ci
npm start
```

Abre `http://localhost:4200`. `proxy.conf.json` envía el catálogo y los recursos de módulos a `http://localhost:8080`, y `/user-api/*` al servicio de usuarios en `http://localhost:8083/api/v1/*`.

Arranca el backend principal y `modules/user-service` en terminales separadas. Configura `AUTH0_AUDIENCE=https://health-tools-api` para el servicio. El dominio, Client ID público y audience de la SPA están en `src/app/auth.config.ts`; no coloques secretos de Auth0 en Angular.

La aplicación Auth0 `HealthTools` debe permitir `http://localhost:4200/` como callback y logout URL, y `http://localhost:4200` como origen web. Los roles deben asignarse a los usuarios desde Auth0; el perfil del usuario autenticado se obtiene de `/user-api/users/me`.

## Producción

```powershell
npm ci
npm run build
```

La compilación genera recursos en `../bootstrap-app/src/main/resources/static/`, listos para empaquetar en el artefacto Spring Boot.

En producción, configura el proxy/reverse proxy del dominio para enrutar `/user-api/*` al servicio de usuarios y eliminar ese prefijo al reenviar a `/api/v1/*`. La SPA usa una ruta same-origin para evitar exponer el puerto interno del servicio.
