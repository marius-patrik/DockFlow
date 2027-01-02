//! Integrated class (issue #1900): when the bundle carries a
//! `server-bundle` resource, spawn it (Bun + integrated launcher:
//! embedded Postgres, migrations, API on loopback) and kill it with
//! the app. Brainless builds carry no resource and never spawn a
//! server; they pair with a configurable remote API base instead.

use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use tauri::Manager;

#[derive(Default)]
pub struct IntegratedServer(Mutex<Option<Child>>);

/// The one integrated-class test: the bundle carries the server
/// resource. The updater endpoint selection derives from this too,
/// so an integrated install can never be offered a brainless bundle
/// (or the reverse) by a second, drifting definition of the class.
pub fn is_integrated(app: &tauri::AppHandle) -> bool {
    app.path()
        .resource_dir()
        .map(|resource_dir| {
            resource_dir
                .join("server-bundle")
                .join("integrated-launcher.ts")
                .exists()
        })
        .unwrap_or(false)
}

pub fn spawn_if_bundled(app: &tauri::AppHandle) {
    if !is_integrated(app) {
        return; // brainless build
    }
    let Ok(resource_dir) = app.path().resource_dir() else {
        return;
    };
    let bundle = resource_dir.join("server-bundle");
    let launcher = bundle.join("integrated-launcher.ts");
    let bun = bundle.join(if cfg!(windows) { "bun.exe" } else { "bun" });
    let data_dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| bundle.clone());
    match Command::new(&bun)
        .arg(&launcher)
        .current_dir(&bundle)
        .env("DOCKFLOW_DATA_DIR", &data_dir)
        .env("PORT", "3001")
        .stdout(Stdio::inherit())
        .stderr(Stdio::inherit())
        .spawn()
    {
        Ok(child) => {
            if let Some(state) = app.try_state::<IntegratedServer>() {
                *state.0.lock().unwrap_or_else(|err| err.into_inner()) = Some(child);
            }
        }
        Err(error) => eprintln!("integrated server failed to spawn: {error}"),
    }
}
