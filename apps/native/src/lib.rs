mod integrated_server;
mod native_update;
mod ssh_runner;

use std::sync::Mutex;
use tauri::{Emitter, Manager};
use tauri_plugin_deep_link::DeepLinkExt;

/// Deep links (`dockflow://action/…`, PLAN row 50) that arrived before
/// the frontend executor mounted. The webview drains this queue once
/// on mount (`take_pending_deep_links`); links arriving afterwards are
/// also emitted as `dockflow:deep-link` events. Links carry no host:
/// they resolve against whichever host the client is connected to.
#[derive(Default)]
struct PendingDeepLinks(Mutex<Vec<String>>);

#[tauri::command]
fn take_pending_deep_links(state: tauri::State<'_, PendingDeepLinks>) -> Vec<String> {
    let mut pending = state.0.lock().unwrap_or_else(|err| err.into_inner());
    std::mem::take(&mut *pending)
}

/// Only the canonical hostless spelling reaches the frontend:
/// `dockflow://action/<path>`. Anything else the OS hands us (a host in
/// the link, credentials, another scheme) is dropped here, and the
/// client parser refuses it again — fail closed at both layers, links
/// resolve against the current host only.
fn is_canonical_deep_link(url: &str) -> bool {
    let Some(rest) = url
        .get(.."dockflow://action/".len())
        .filter(|prefix| prefix.eq_ignore_ascii_case("dockflow://action/"))
        .map(|_| &url["dockflow://action/".len()..])
    else {
        return false;
    };
    !rest.is_empty()
        && !rest.contains(['\\', ' ', '#'])
        && rest.chars().all(|c| !c.is_control())
}

fn queue_deep_links<T: ToString>(app: &tauri::AppHandle, urls: Vec<T>) {
    let links: Vec<String> = urls
        .iter()
        .map(ToString::to_string)
        .filter(|url| is_canonical_deep_link(url))
        .collect();
    if links.is_empty() {
        return;
    }
    if let Some(state) = app.try_state::<PendingDeepLinks>() {
        let mut pending = state.0.lock().unwrap_or_else(|err| err.into_inner());
        pending.extend(links.iter().cloned());
    }
    for link in &links {
        let _ = app.emit("dockflow:deep-link", link);
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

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
        .manage(integrated_server::IntegratedServer::default())
        .manage(PendingDeepLinks::default())
        .manage(native_update::PendingNativeUpdate::default())
        .invoke_handler(tauri::generate_handler![
            ssh_runner::ssh_probe,
            ssh_runner::ssh_tunnel_start,
            ssh_runner::ssh_tunnel_stop,
            ssh_runner::ssh_sign_challenge,
            restart_app,
            take_pending_deep_links,
            native_update::check_native_update,
            native_update::install_native_update
        ]);
    // Single instance first (desktop): a `dockflow://` open on
    // Windows/Linux launches a second process, and this routes it —
    // deep-link event included — to the running window instead.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.show();
            let _ = window.set_focus();
        }
    }));
    let builder = builder.plugin(tauri_plugin_deep_link::init());
    // Signed auto-update (TODO 111, issue #1770): pubkey + install
    // mode live in tauri.conf.json `plugins.updater`; the endpoint is
    // chosen per `update.channel` and install class in
    // native_update.rs (stable → `updater` manifest release, insider
    // → `updater-dev`; integrated → `latest-integrated.json`),
    // because the JS plugin API cannot set endpoints. The frontend
    // checks on launch and offers the install; signatures verify
    // natively.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .setup(|app| {
            // Integrated build: spawn the bundled server (brainless
            // builds have no server-bundle resource and skip this).
            integrated_server::spawn_if_bundled(app.handle());
            // macOS: Tauri's implicit default menu puts predefined
            // Close Window items (Cmd+W) in File and Window, and macOS
            // resolves menu key equivalents before the webview sees a
            // keydown — Cmd+W would close the whole window instead of
            // the active Dockflow tab. Install the standard menu minus
            // those items so Cmd+W reaches the frontend keybinding
            // registry (`window.close-panel`, rebindable there); the
            // window still closes via its traffic light and Cmd+Q.
            // Windows/Linux get no default menu accelerator for
            // Ctrl+W, so the webview already receives it.
            #[cfg(target_os = "macos")]
            {
                use tauri::menu::{MenuBuilder, SubmenuBuilder};
                let app_name = app.handle().package_info().name.clone();
                let app_menu = SubmenuBuilder::new(app.handle(), app_name)
                    .about(None)
                    .separator()
                    .services()
                    .separator()
                    .hide()
                    .hide_others()
                    .show_all()
                    .separator()
                    .quit()
                    .build()?;
                let edit_menu = SubmenuBuilder::new(app.handle(), "Edit")
                    .undo()
                    .redo()
                    .separator()
                    .cut()
                    .copy()
                    .paste()
                    .select_all()
                    .build()?;
                let view_menu = SubmenuBuilder::new(app.handle(), "View").fullscreen().build()?;
                let window_menu = SubmenuBuilder::new(app.handle(), "Window")
                    .minimize()
                    .maximize()
                    .separator()
                    .bring_all_to_front()
                    .build()?;
                let menu = MenuBuilder::new(app.handle())
                    .items(&[&app_menu, &edit_menu, &view_menu, &window_menu])
                    .build()?;
                let _ = app.set_menu(menu);
            }
            // Cold start: the link that launched the app.
            if let Ok(Some(urls)) = app.deep_link().get_current() {
                queue_deep_links(app.handle(), urls);
            }
            let handle = app.handle().clone();
            app.deep_link().on_open_url(move |event| {
                queue_deep_links(&handle, event.urls());
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Dockflow");
}

#[cfg(test)]
mod tests {
    use super::is_canonical_deep_link;

    #[test]
    fn canonical_hostless_links_pass() {
        assert!(is_canonical_deep_link(
            "dockflow://action/ui.openPanel?panelId=settings"
        ));
        assert!(is_canonical_deep_link("DOCKFLOW://ACTION/settings.get"));
    }

    #[test]
    fn host_in_link_and_unknown_forms_drop() {
        for url in [
            "dockflow://evil.example/action/ui.openPanel",
            "dockflow://user:pass@action/ui.openPanel",
            "dockflow://action:8443/ui.openPanel",
            "dockflow://ui.openPanel",
            "dockflow://action/",
            "https://evil.example/link/ui.openPanel",
            "dockflow://action/ui.openPanel#fragment",
        ] {
            assert!(!is_canonical_deep_link(url), "{url}");
        }
    }
}
