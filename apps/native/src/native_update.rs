//! Channel-aware native auto-update (issue #1770).
//!
//! The updater plugin's JS `check()` cannot set endpoints — runtime
//! endpoints are Rust-only, deliberately, so a compromised webview
//! cannot point the signed updater at an arbitrary manifest. The
//! frontend therefore sends only the resolved `update.channel` name
//! and this module owns the channel → endpoint mapping:
//! `stable` reads the rolling `updater` manifest release, `insider`
//! reads `updater-dev` (mirrored by every green dev release). The
//! manifest file is per asset class (`latest-brainless.json` /
//! `latest-integrated.json`, requirements release-assets-0026): an
//! integrated install must never be offered the brainless bundle
//! (it would silently lose its bundled server), which the previous
//! single `latest.json` endpoint did. Class comes from the bundle
//! identifier (`com.patrik.dockflow.integrated`, set by
//! tauri.integrated.conf.json), never from the webview. Anything
//! else — including `none`, which the frontend gates before
//! invoking — is refused here too, so the native boundary fails
//! closed on its own. The pubkey and Windows install mode still come
//! from `tauri.conf.json` `plugins.updater`; only the endpoint is
//! overridden per channel via `updater_builder().endpoints(...)`.
//!
//! A checked `Update` is held in managed state between the check and
//! the user's Install click; `install_native_update` downloads and
//! installs exactly that update (signature verified by the plugin
//! against the configured pubkey). A failed install keeps the pending
//! update so the same offer can be retried.

use std::sync::Mutex;

use serde::Serialize;

/// The manifest endpoint for a channel + asset class, or `None`
/// for a channel that must not check (`none` and anything
/// unrecognised).
fn endpoint_for_channel(channel: &str, integrated: bool) -> Option<&'static str> {
    match (channel, integrated) {
        ("stable", false) => Some(
            "https://github.com/marius-patrik/DockFlow/releases/download/updater/latest-brainless.json",
        ),
        ("stable", true) => Some(
            "https://github.com/marius-patrik/DockFlow/releases/download/updater/latest-integrated.json",
        ),
        ("insider", false) => Some(
            "https://github.com/marius-patrik/DockFlow/releases/download/updater-dev/latest-brainless.json",
        ),
        ("insider", true) => Some(
            "https://github.com/marius-patrik/DockFlow/releases/download/updater-dev/latest-integrated.json",
        ),
        _ => None,
    }
}

/// Asset class from the bundle identifier: the integrated build
/// overrides it to `com.patrik.dockflow.integrated`
/// (tauri.integrated.conf.json); brainless is `com.patrik.dockflow`.
fn is_integrated(identifier: &str) -> bool {
    identifier.ends_with(".integrated")
}

/// What the frontend needs to render the update offer. Field names
/// match the shape the JS updater plugin used to return.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NativeUpdateInfo {
    pub version: String,
    pub current_version: String,
    pub body: Option<String>,
}

/// The update found by the last successful check, awaiting install.
#[cfg(desktop)]
#[derive(Default)]
pub struct PendingNativeUpdate(pub Mutex<Option<tauri_plugin_updater::Update>>);

#[cfg(not(desktop))]
#[derive(Default)]
pub struct PendingNativeUpdate;

#[cfg(desktop)]
#[tauri::command]
pub async fn check_native_update(
    app: tauri::AppHandle,
    pending: tauri::State<'_, PendingNativeUpdate>,
    channel: String,
) -> Result<Option<NativeUpdateInfo>, String> {
    use tauri_plugin_updater::UpdaterExt;

    let integrated = is_integrated(&app.config().identifier);
    let endpoint = endpoint_for_channel(&channel, integrated)
        .ok_or_else(|| format!("update channel \"{channel}\" does not check for updates"))?;
    let url = endpoint
        .parse::<url::Url>()
        .map_err(|err| format!("invalid updater endpoint for channel \"{channel}\": {err}"))?;
    let update = app
        .updater_builder()
        .endpoints(vec![url])
        .map_err(|err| err.to_string())?
        .build()
        .map_err(|err| err.to_string())?
        .check()
        .await
        .map_err(|err| err.to_string())?;
    let info = update.as_ref().map(|update| NativeUpdateInfo {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        body: update.body.clone(),
    });
    *pending.0.lock().unwrap_or_else(|err| err.into_inner()) = update;
    Ok(info)
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn check_native_update(
    _app: tauri::AppHandle,
    _pending: tauri::State<'_, PendingNativeUpdate>,
    channel: String,
) -> Result<Option<NativeUpdateInfo>, String> {
    // The updater plugin is desktop-only; mobile shells get the same
    // honest refusal the missing plugin used to produce.
    let _ = endpoint_for_channel(&channel, is_integrated(&_app.config().identifier))
        .ok_or_else(|| format!("update channel \"{channel}\" does not check for updates"))?;
    Err("native updates are desktop-only".to_string())
}

#[cfg(desktop)]
#[tauri::command]
pub async fn install_native_update(
    pending: tauri::State<'_, PendingNativeUpdate>,
) -> Result<(), String> {
    let update = pending
        .0
        .lock()
        .unwrap_or_else(|err| err.into_inner())
        .clone()
        .ok_or_else(|| "no checked native update is pending install".to_string())?;
    update
        .download_and_install(|_chunk_length, _content_length| {}, || {})
        .await
        .map_err(|err| err.to_string())?;
    *pending.0.lock().unwrap_or_else(|err| err.into_inner()) = None;
    Ok(())
}

#[cfg(not(desktop))]
#[tauri::command]
pub async fn install_native_update(
    _pending: tauri::State<'_, PendingNativeUpdate>,
) -> Result<(), String> {
    Err("native updates are desktop-only".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stable_channel_reads_the_stable_manifest_per_class() {
        assert_eq!(
            endpoint_for_channel("stable", false),
            Some(
                "https://github.com/marius-patrik/DockFlow/releases/download/updater/latest-brainless.json"
            )
        );
        assert_eq!(
            endpoint_for_channel("stable", true),
            Some(
                "https://github.com/marius-patrik/DockFlow/releases/download/updater/latest-integrated.json"
            )
        );
    }

    #[test]
    fn insider_channel_reads_the_dev_manifest_per_class() {
        assert_eq!(
            endpoint_for_channel("insider", false),
            Some(
                "https://github.com/marius-patrik/DockFlow/releases/download/updater-dev/latest-brainless.json"
            )
        );
        assert_eq!(
            endpoint_for_channel("insider", true),
            Some(
                "https://github.com/marius-patrik/DockFlow/releases/download/updater-dev/latest-integrated.json"
            )
        );
    }

    #[test]
    fn integrated_class_comes_from_the_bundle_identifier() {
        assert!(is_integrated("com.patrik.dockflow.integrated"));
        assert!(!is_integrated("com.patrik.dockflow"));
    }

    #[test]
    fn none_and_unknown_channels_do_not_check() {
        assert_eq!(endpoint_for_channel("none", false), None);
        assert_eq!(endpoint_for_channel("beta", true), None);
        assert_eq!(endpoint_for_channel("", false), None);
    }
}
