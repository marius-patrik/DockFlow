//! Native SSH runner for the remote-server host shell.
//!
//! Spawns system OpenSSH for registry servers the user configured in
//! the client. The argv is built and validated in TypeScript
//! (`plugins/remote/functions/remote-servers/ssh-login/build-ssh-bootstrap-plan.ts`)
//! and re-validated here at the spawn boundary: only `ssh`, only an
//! allowlist of `-o` options (never ProxyCommand/LocalCommand or a
//! config-file override), no shell ever. Stdin is closed and no
//! password/passphrase is accepted, stored or forwarded — ssh-key
//! auth runs BatchMode against the agent/keychain, and a login that
//! would need a password prompt fails for the client to explain.
//!
//! `ssh_probe` runs the fixed `id -un` probe to completion (bounded).
//! `ssh_tunnel_start` spawns the long-lived `ssh -N -L` forward,
//! resolves once the local port accepts connections, and keeps the
//! child in managed state keyed by server id; `ssh_tunnel_stop`
//! kills it. One tunnel per server; different servers use different
//! local ports (derived client-side) so a switch can prove the new
//! server before the old tunnel is stopped.

use std::collections::HashMap;
use std::io::Read;
use std::net::TcpStream;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::State;

const MAX_ARGV: usize = 40;
const MAX_ARG_LEN: usize = 512;
const MAX_OUTPUT: usize = 64 * 1024;
const PROBE_TIMEOUT: Duration = Duration::from_secs(30);
const TUNNEL_READY_TIMEOUT: Duration = Duration::from_secs(30);

/// `-o` keys the client plan may set. Anything else — above all
/// command-executing options — is refused at this boundary.
const ALLOWED_OPTIONS: &[&str] = &[
    "StrictHostKeyChecking",
    "ConnectTimeout",
    "ServerAliveInterval",
    "ServerAliveCountMax",
    "ForwardAgent",
    "PreferredAuthentications",
    "BatchMode",
    "IdentitiesOnly",
    "ExitOnForwardFailure",
];

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SshRunResult {
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
}

#[derive(Default)]
pub struct SshTunnels(pub Mutex<HashMap<String, Child>>);

fn validate_argv(argv: &[String]) -> Result<(), String> {
    if argv.is_empty() || argv.len() > MAX_ARGV {
        return Err("invalid ssh argv".into());
    }
    if argv[0] != "ssh" {
        return Err("only system ssh may be spawned".into());
    }
    let mut i = 1;
    while i < argv.len() {
        let arg = &argv[i];
        if arg.is_empty() || arg.len() > MAX_ARG_LEN || arg.contains('\0') {
            return Err("invalid ssh argument".into());
        }
        match arg.as_str() {
            "-N" | "-T" => i += 1,
            "-o" => {
                let value = argv.get(i + 1).ok_or("missing -o value")?;
                let key = value.split('=').next().unwrap_or("");
                if !ALLOWED_OPTIONS.contains(&key) {
                    return Err(format!("ssh option not allowed: {key}"));
                }
                i += 2;
            }
            "-p" | "-i" | "-J" | "-L" => {
                let value = argv.get(i + 1).ok_or("missing option value")?;
                if value.starts_with('-') {
                    return Err("invalid ssh option value".into());
                }
                i += 2;
            }
            // Destination (and the fixed probe command `id -un`).
            _ => {
                if arg.starts_with('-') && arg != "-un" {
                    return Err(format!("ssh flag not allowed: {arg}"));
                }
                i += 1;
            }
        }
    }
    Ok(())
}

fn spawn_ssh(argv: &[String], capture_stdout: bool) -> Result<Child, String> {
    validate_argv(argv)?;
    Command::new("ssh")
        .args(&argv[1..])
        .stdin(Stdio::null())
        .stdout(if capture_stdout {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("failed to spawn ssh: {e}"))
}

fn read_capped<R: Read + Send + 'static>(mut reader: R) -> std::thread::JoinHandle<String> {
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let mut chunk = [0u8; 4096];
        loop {
            match reader.read(&mut chunk) {
                Ok(0) | Err(_) => break,
                Ok(n) => {
                    if buf.len() < MAX_OUTPUT {
                        let take = (MAX_OUTPUT - buf.len()).min(n);
                        buf.extend_from_slice(&chunk[..take]);
                    }
                }
            }
        }
        String::from_utf8_lossy(&buf).into_owned()
    })
}

fn wait_bounded(mut child: Child, timeout: Duration) -> SshRunResult {
    let stdout = child.stdout.take().map(read_capped);
    let stderr = child.stderr.take().map(read_capped);
    let deadline = Instant::now() + timeout;
    let exit_code = loop {
        match child.try_wait() {
            Ok(Some(status)) => break status.code().unwrap_or(1),
            Ok(None) => {
                if Instant::now() >= deadline {
                    let _ = child.kill();
                    let _ = child.wait();
                    break 124;
                }
                std::thread::sleep(Duration::from_millis(50));
            }
            Err(_) => break 1,
        }
    };
    SshRunResult {
        exit_code,
        stdout: stdout.map(|h| h.join().unwrap_or_default()).unwrap_or_default(),
        stderr: stderr.map(|h| h.join().unwrap_or_default()).unwrap_or_default(),
    }
}

/// Run the `id -un` probe to completion; the client classifies the
/// result (host-key TOFU, auth-denied, verified username).
#[tauri::command]
pub async fn ssh_probe(argv: Vec<String>) -> Result<SshRunResult, String> {
    let child = spawn_ssh(&argv, true)?;
    Ok(tauri::async_runtime::spawn_blocking(move || wait_bounded(child, PROBE_TIMEOUT))
        .await
        .map_err(|e| format!("ssh probe task failed: {e}"))?)
}

/// Start (or replace) one server's `ssh -N -L` tunnel. Resolves
/// with `null` once the local forward accepts connections, or with
/// the finished run result when ssh exits before that (the client
/// classifies it). The child stays in managed state until stopped.
#[tauri::command]
pub async fn ssh_tunnel_start(
    tunnels: State<'_, SshTunnels>,
    server_id: String,
    argv: Vec<String>,
    local_forward_port: u16,
) -> Result<Option<SshRunResult>, String> {
    if server_id.is_empty() || server_id.len() > 128 {
        return Err("invalid server id".into());
    }
    // Replace any previous tunnel for this server first.
    ssh_tunnel_stop(tunnels.clone(), server_id.clone())?;
    let started = tauri::async_runtime::spawn_blocking(move || {
        start_tunnel_blocking(&argv, local_forward_port)
    })
    .await
    .map_err(|e| format!("ssh tunnel task failed: {e}"))??;
    match started {
        Ok(child) => {
            tunnels
                .0
                .lock()
                .map_err(|_| "tunnel state poisoned".to_string())?
                .insert(server_id, child);
            Ok(None)
        }
        Err(result) => Ok(Some(result)),
    }
}

/// Spawn the tunnel and wait (blocking) until its local forward
/// accepts connections. Ok(child) = ready; Err(result) = ssh exited
/// or timed out first.
fn start_tunnel_blocking(
    argv: &[String],
    local_forward_port: u16,
) -> Result<Result<Child, SshRunResult>, String> {
    let mut child = spawn_ssh(argv, false)?;
    let stderr = child.stderr.take().map(read_capped);
    let addr = format!("127.0.0.1:{local_forward_port}")
        .parse()
        .map_err(|_| "invalid local forward port".to_string())?;
    let deadline = Instant::now() + TUNNEL_READY_TIMEOUT;
    loop {
        match child.try_wait() {
            Ok(Some(status)) => {
                return Ok(Err(SshRunResult {
                    exit_code: status.code().unwrap_or(1),
                    stdout: String::new(),
                    stderr: stderr.map(|h| h.join().unwrap_or_default()).unwrap_or_default(),
                }));
            }
            Ok(None) => {}
            Err(e) => return Err(format!("ssh tunnel wait failed: {e}")),
        }
        if TcpStream::connect_timeout(&addr, Duration::from_millis(200)).is_ok() {
            return Ok(Ok(child));
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Ok(Err(SshRunResult {
                exit_code: 124,
                stdout: String::new(),
                stderr: stderr.map(|h| h.join().unwrap_or_default()).unwrap_or_default(),
            }));
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// Stop one server's tunnel. Idempotent: unknown ids are fine.
#[tauri::command]
pub fn ssh_tunnel_stop(tunnels: State<'_, SshTunnels>, server_id: String) -> Result<(), String> {
    let mut map = tunnels.0.lock().map_err(|_| "tunnel state poisoned".to_string())?;
    if let Some(mut child) = map.remove(&server_id) {
        let _ = child.kill();
        let _ = child.wait();
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::validate_argv;

    fn argv(parts: &[&str]) -> Vec<String> {
        parts.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn accepts_client_probe_and_tunnel_argv() {
        assert!(validate_argv(&argv(&[
            "ssh",
            "-o",
            "StrictHostKeyChecking=ask",
            "-o",
            "BatchMode=yes",
            "-T",
            "-p",
            "22",
            "user@host.example",
            "id",
            "-un",
        ]))
        .is_ok());
        assert!(validate_argv(&argv(&[
            "ssh",
            "-o",
            "ExitOnForwardFailure=yes",
            "-N",
            "-p",
            "22",
            "-L",
            "15173:127.0.0.1:5173",
            "user@host.example",
        ]))
        .is_ok());
    }

    #[test]
    fn rejects_command_execution_and_config_override() {
        for bad in [
            argv(&["ssh", "-o", "ProxyCommand=evil", "host"]),
            argv(&["ssh", "-o", "LocalCommand=evil", "host"]),
            argv(&["ssh", "-F", "/tmp/config", "host"]),
            argv(&["sh", "-c", "evil"]),
            argv(&["ssh", "--", "host"]),
        ] {
            assert!(validate_argv(&bad).is_err(), "{bad:?}");
        }
    }
}
