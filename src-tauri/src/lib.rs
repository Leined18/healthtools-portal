//! Health Tools de escritorio: una ventana con el portal empaquetado (ADR-004 del repo paraguas).
//!
//! - `single-instance` (va primero): si el sistema abre la app con un enlace profundo y ya había una ventana,
//!   el enlace se entrega a esa ventana en vez de abrir otra.
//! - `deep-link`: recibe `io.github.leined18.healthtools://callback?...` al volver del login de Auth0.
//! - `opener`: abre el login en el navegador del sistema (solo Auth0, ver capabilities/default.json).
//! - `http`: canjea el código y renueva tokens con Auth0 desde Rust, sin CORS ni cabecera Origin, como una app
//!   nativa (solo Auth0, ver capabilities/default.json y src/app/shell/auth0-fetch.ts).

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }

    builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .setup(|_app| {
            // En desarrollo (Windows y Linux) el esquema no está instalado: se intenta registrar al arrancar.
            // Si falla (p. ej. Linux sin xdg-utils), la app arranca igual; solo el login no podría volver.
            #[cfg(all(debug_assertions, any(windows, target_os = "linux")))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                if let Err(error) = _app.deep_link().register_all() {
                    eprintln!("No se pudo registrar el esquema de enlaces profundos: {error}");
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("no se pudo arrancar Health Tools");
}
