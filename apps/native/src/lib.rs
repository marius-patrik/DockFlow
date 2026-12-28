mod ssh_runner;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(ssh_runner::SshTunnels::default())
        .invoke_handler(tauri::generate_handler![
            ssh_runner::ssh_probe,
            ssh_runner::ssh_tunnel_start,
            ssh_runner::ssh_tunnel_stop
        ])
        .run(tauri::generate_context!())
        .expect("error while running Dockflow");
}
