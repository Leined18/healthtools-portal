import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App móvil (Capacitor): el portal empaquetado (ADR-004 del paraguas). Compila primero con
 * `npm run build:native` (fija HEALTHTOOLS_SERVER_URL) y luego `npx cap sync android`.
 */
const config: CapacitorConfig = {
  appId: 'io.github.leined18.healthtools',
  appName: 'Health Tools',
  webDir: 'dist',
  android: {
    // Nada de contenido http dentro de una página https (salvo localhost, que el navegador ya trata como seguro).
    allowMixedContent: false,
  },
};

export default config;
