import { ApplicationConfig, isDevMode, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideAuth0 } from '@auth0/auth0-angular';
import { routes } from './app.routes';
import { auth0Options } from './auth.config';
import { detectShell, isNativeShell } from './shell/shell';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter(routes),
    provideAuth0(auth0Options(detectShell())),
    // PWA: el service worker solo guarda la interfaz (ngsw-config.json), nunca respuestas de la API.
    provideServiceWorker('ngsw-worker.js', {
      // En las apps instaladas la interfaz ya va dentro: el service worker no aporta.
      enabled: !isDevMode() && !isNativeShell(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
