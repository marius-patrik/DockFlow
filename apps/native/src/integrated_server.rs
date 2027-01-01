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

pub fn spawn_if_bundled(app: &tauri::AppHandle) {
    let Ok(resource_dir) = app.path().resource_dir() else {
        return;
    };
    let bundle = resource_dir.join("server-bundle");
    let launcher = bundle.join("integrated-launcher.ts");
    if !launcher.exists() {
        return; // brainless build
    }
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
