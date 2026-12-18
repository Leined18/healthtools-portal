import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app.component';
import { routeAuth0ThroughNative } from './app/shell/auth0-fetch';
import { detectShell } from './app/shell/shell';

routeAuth0ThroughNative(detectShell());
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
