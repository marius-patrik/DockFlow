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
//!
//! `ssh_sign_challenge` is the local half of challenge login: the
//! server issues a challenge, this machine signs it with the user's
//! own key (system `ssh-keygen -Y sign -n dockflow-login`), and only
//! the armoured signature travels back. No private key, passphrase
//! or other secret is read by this code, returned, or sent anywhere:
//! the identity is handed to ssh-keygen as a path, and the public
//! half (`.pub`) is preferred so an agent/keychain-held key signs
//! without the private file being opened by ssh-keygen at all.

use std::collections::HashMap;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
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
        stdout: stdout
            .map(|h| h.join().unwrap_or_default())
            .unwrap_or_default(),
        stderr: stderr
            .map(|h| h.join().unwrap_or_default())
            .unwrap_or_default(),
    }
}

/// Run the `id -un` probe to completion; the client classifies the
/// result (host-key TOFU, auth-denied, verified username).
#[tauri::command]
pub async fn ssh_probe(argv: Vec<String>) -> Result<SshRunResult, String> {
    let child = spawn_ssh(&argv, true)?;
    tauri::async_runtime::spawn_blocking(move || wait_bounded(child, PROBE_TIMEOUT))
        .await
        .map_err(|e| format!("ssh probe task failed: {e}"))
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
                    stderr: stderr
                        .map(|h| h.join().unwrap_or_default())
                        .unwrap_or_default(),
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
                stderr: stderr
                    .map(|h| h.join().unwrap_or_default())
                    .unwrap_or_default(),
            }));
        }
        std::thread::sleep(Duration::from_millis(100));
    }
}

/// Stop one server's tunnel. Idempotent: unknown ids are fine.
#[tauri::command]
pub fn ssh_tunnel_stop(tunnels: State<'_, SshTunnels>, server_id: String) -> Result<(), String> {
    let mut map = tunnels
        .0
        .lock()
        .map_err(|_| "tunnel state poisoned".to_string())?;
    if let Some(mut child) = map.remove(&server_id) {
        let _ = child.kill();
        let _ = child.wait();
    }
    Ok(())
}

const SIGN_NAMESPACE: &str = "dockflow-login";
const MAX_CHALLENGE_LEN: usize = 8192;
/// Agent/keychain confirmation prompts are user-paced; allow a minute.
const SIGN_TIMEOUT: Duration = Duration::from_secs(60);

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SshSignResult {
    /// Armoured SSHSIG (`-----BEGIN SSH SIGNATURE-----` …). The only
    /// thing that leaves this machine for the server to verify.
    pub signature: String,
}

fn validate_challenge(challenge: &str) -> Result<(), String> {
    if challenge.is_empty() || challenge.len() > MAX_CHALLENGE_LEN {
        return Err("invalid login challenge".into());
    }
    // The challenge is signed byte-for-byte; refuse anything that
    // could smuggle terminal/control sequences into the signer.
    if challenge.chars().any(|c| c.is_control()) {
        return Err("invalid login challenge".into());
    }
    Ok(())
}

fn validate_identity_path(path: &str) -> Result<(), String> {
    if path.is_empty() || path.len() > MAX_ARG_LEN || path.starts_with('-') {
        return Err("invalid identity file".into());
    }
    if path.chars().any(|c| c.is_control()) {
        return Err("invalid identity file".into());
    }
    Ok(())
}

fn home_dir() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .filter(|v| !v.is_empty())
        .or_else(|| std::env::var_os("USERPROFILE").filter(|v| !v.is_empty()))
        .map(PathBuf::from)
}

/// `~`/`~/…` expansion ssh-keygen does not do itself (the shell
/// normally would). Anything else is taken literally.
fn expand_home(path: &str, home: Option<&Path>) -> PathBuf {
    if path == "~" {
        if let Some(home) = home {
            return home.to_path_buf();
        }
    }
    for prefix in ["~/", "~\\"] {
        if let Some(rest) = path.strip_prefix(prefix) {
            if let Some(home) = home {
                return home.join(rest);
            }
        }
    }
    PathBuf::from(path)
}

/// Identity candidates for one signing attempt, best first.
///
/// The `.pub` half comes first when it exists: `ssh-keygen -Y sign
/// -f key.pub` delegates to the agent/keychain when the key lives
/// there, and falls back to the sibling private file when it does
/// not — either way this code never opens key material. The private
/// path itself is the second candidate (path only, same guarantee).
/// With no configured identity the default is `~/.ssh/id_ed25519`
/// (plus its `.pub`). Existence is metadata only.
fn identity_candidates(
    identity_file: Option<&str>,
    home: Option<&Path>,
    exists: impl Fn(&Path) -> bool,
) -> Result<Vec<PathBuf>, String> {
    let base = match identity_file {
        Some(path) => {
            validate_identity_path(path)?;
            expand_home(path, home)
        }
        None => home
            .ok_or("cannot locate home directory for the default SSH identity")?
            .join(".ssh")
            .join("id_ed25519"),
    };
    let name = base
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    let candidates: Vec<PathBuf> = if name.ends_with(".pub") {
        vec![base.clone()]
    } else {
        let public = base.with_file_name(format!("{name}.pub"));
        vec![public, base.clone()]
    };
    let present: Vec<PathBuf> = candidates.into_iter().filter(|p| exists(p)).collect();
    if present.is_empty() {
        return Err(format!(
            "no SSH identity found at {} (or its .pub half); configure an identity file for this server or load the key into your agent/keychain",
            base.display()
        ));
    }
    Ok(present)
}

/// Fixed argv, built here — the client supplies only the challenge
/// (stdin) and an optional identity path, never flags.
fn sign_argv(identity: &Path) -> Vec<String> {
    vec![
        "-Y".into(),
        "sign".into(),
        "-n".into(),
        SIGN_NAMESPACE.into(),
        "-f".into(),
        identity.to_string_lossy().into_owned(),
    ]
}

fn sign_with_identity(identity: &Path, challenge: &str) -> Result<String, String> {
    let mut child = Command::new("ssh-keygen")
        .args(sign_argv(identity))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("failed to spawn ssh-keygen: {e}"))?;
    // Exact challenge bytes, nothing appended: the server verifies
    // the signature over the challenge it issued.
    let bytes = challenge.as_bytes().to_vec();
    let writer = child.stdin.take().map(|mut stdin| {
        std::thread::spawn(move || {
            let _ = stdin.write_all(&bytes);
        })
    });
    let result = wait_bounded(child, SIGN_TIMEOUT);
    if let Some(writer) = writer {
        let _ = writer.join();
    }
    let signature = result.stdout.trim().to_string();
    if result.exit_code == 0
        && signature.starts_with("-----BEGIN SSH SIGNATURE-----")
        && signature.ends_with("-----END SSH SIGNATURE-----")
    {
        return Ok(signature);
    }
    let detail = result.stderr.trim();
    Err(if detail.is_empty() {
        format!("ssh-keygen signing failed (exit {})", result.exit_code)
    } else {
        // Bounded, signer-authored text only; never key material.
        detail.chars().take(512).collect()
    })
}

/// Sign a server-issued login challenge locally. Only the signature
/// is returned; the private key never leaves this machine and is
/// never read by Dockflow.
#[tauri::command]
pub async fn ssh_sign_challenge(
    challenge: String,
    identity_file: Option<String>,
) -> Result<SshSignResult, String> {
    validate_challenge(&challenge)?;
    tauri::async_runtime::spawn_blocking(move || {
        let home = home_dir();
        let candidates = identity_candidates(identity_file.as_deref(), home.as_deref(), |path| {
            path.exists()
        })?;
        let mut last_error = String::from("ssh-keygen signing failed");
        for candidate in &candidates {
            match sign_with_identity(candidate, &challenge) {
                Ok(signature) => return Ok(SshSignResult { signature }),
                Err(error) => last_error = error,
            }
        }
        Err(last_error)
    })
    .await
    .map_err(|e| format!("ssh sign task failed: {e}"))?
}

#[cfg(test)]
mod tests {
    use super::{
        expand_home, identity_candidates, sign_argv, validate_argv, validate_challenge, PathBuf,
    };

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

    #[test]
    fn sign_argv_is_fixed_and_namespaced() {
        assert_eq!(
            sign_argv(&PathBuf::from("/home/u/.ssh/id_ed25519.pub")),
            vec![
                "-Y",
                "sign",
                "-n",
                "dockflow-login",
                "-f",
                "/home/u/.ssh/id_ed25519.pub"
            ]
        );
    }

    #[test]
    fn challenge_validation_bounds_and_rejects_control() {
        assert!(validate_challenge("dockflow-login:v1:abc123").is_ok());
        assert!(validate_challenge("").is_err());
        assert!(validate_challenge(&"x".repeat(8193)).is_err());
        assert!(validate_challenge("abc\ndef").is_err());
        assert!(validate_challenge("abc\0def").is_err());
    }

    #[test]
    fn identity_candidates_prefer_public_half_for_agent() {
        let home = PathBuf::from("/home/u");
        let all = identity_candidates(None, Some(&home), |_| true).unwrap();
        assert_eq!(
            all,
            vec![
                PathBuf::from("/home/u/.ssh/id_ed25519.pub"),
                PathBuf::from("/home/u/.ssh/id_ed25519"),
            ]
        );
        // Private only: still signable via the path.
        let private_only = identity_candidates(None, Some(&home), |p| {
            !p.to_string_lossy().ends_with(".pub")
        })
        .unwrap();
        assert_eq!(private_only, vec![PathBuf::from("/home/u/.ssh/id_ed25519")]);
        // Agent/keychain only (.pub present, private absent).
        let public_only = identity_candidates(Some("~/.ssh/work"), Some(&home), |p| {
            p.to_string_lossy().ends_with(".pub")
        })
        .unwrap();
        assert_eq!(public_only, vec![PathBuf::from("/home/u/.ssh/work.pub")]);
        // Explicit .pub is used as-is; missing identity errors honestly.
        let explicit_pub =
            identity_candidates(Some("/keys/id.pub"), Some(&home), |_| true).unwrap();
        assert_eq!(explicit_pub, vec![PathBuf::from("/keys/id.pub")]);
        assert!(identity_candidates(None, Some(&home), |_| false).is_err());
        assert!(identity_candidates(Some("-oProxyCommand=evil"), Some(&home), |_| true).is_err());
        assert_eq!(
            expand_home("~/a b/id", Some(&home)),
            PathBuf::from("/home/u/a b/id")
        );
    }
}
