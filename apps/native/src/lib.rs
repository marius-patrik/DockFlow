mod ssh_runner;

/// Restart after an updater install (the frontend owns the prompt;
/// this is the native half of that one action).
#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .manage(ssh_runner::SshTunnels::default())
        .invoke_handler(tauri::generate_handler![
            ssh_runner::ssh_probe,
            ssh_runner::ssh_tunnel_start,
            ssh_runner::ssh_tunnel_stop,
            restart_app
        ]);
    // Signed auto-update (TODO 111): endpoint + pubkey live in
    // tauri.conf.json `plugins.updater`; the frontend checks on
    // launch and offers the install, signatures verify natively.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .run(tauri::generate_context!())
        .expect("error while running Dockflow");
}
