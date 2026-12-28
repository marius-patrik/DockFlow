mod ssh_runner;

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {name}! Dockflow is running in Tauri.")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ssh_runner::SshTunnels::default())
        .invoke_handler(tauri::generate_handler![
            greet,
            ssh_runner::ssh_probe,
            ssh_runner::ssh_tunnel_start,
            ssh_runner::ssh_tunnel_stop
        ])
        .run(tauri::generate_context!())
        .expect("error while running Dockflow");
}
