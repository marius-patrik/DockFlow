# Dockflow desktop supervisor: keeps db+api running, auto-updates to latest origin/dev.
# The web client is not served on this host (Patrik, 2026-12-31: "stop serving
# the web client"); the native Tauri app is the client, API+DB stay up.
# Dedicated checkout only - local package.json/bun.lock trust edits are reset on update.
$ErrorActionPreference = 'Continue'
$Repo = 'C:\Users\patrik\dockflow'
$Ops = 'C:\Users\patrik\dockflow-ops'
$Logs = Join-Path $Ops 'logs'
$Bun = 'C:\Users\patrik\.bun\bin\bun.exe'
$Git = 'C:\Program Files\Git\cmd\git.exe'
# Web-client serving is off and stays off across restarts and updates:
# Ensure-Stack stops a running dev client instead of starting one, and
# health is read from the API directly, never through the dev proxy.
$ServeWebClient = $false
New-Item -ItemType Directory -Force -Path $Logs | Out-Null

# single instance
$mutex = New-Object System.Threading.Mutex($false, 'DockflowSupervisor')
if (-not $mutex.WaitOne(0)) { exit 0 }

function Log($msg) {
  $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $msg"
  Add-Content -Path (Join-Path $Logs 'supervisor.log') -Value $line
  Write-Output $line
}
function Test-Port($port) {
  try {
    $c = New-Object System.Net.Sockets.TcpClient
    $iar = $c.BeginConnect('127.0.0.1', $port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(700)
    if ($ok -and $c.Connected) { $c.Close(); return $true }
    $c.Close(); return $false
  } catch { return $false }
}
function Wait-Port($port, $seconds) {
  for ($i = 0; $i -lt $seconds; $i++) { if (Test-Port $port) { return $true }; Start-Sleep 1 }
  return $false
}
function Start-Svc($name, $args_) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $p = Start-Process -FilePath $Bun -ArgumentList $args_ -WorkingDirectory $Repo -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $Logs "$name-$stamp.out.log") `
    -RedirectStandardError (Join-Path $Logs "$name-$stamp.err.log")
  Set-Content -Path (Join-Path $Ops "$name.pid") -Value $p.Id
  Log "started $name pid=$($p.Id)"
  return $p
}
function Stop-Svc($name) {
  $pidFile = Join-Path $Ops "$name.pid"
  if (Test-Path $pidFile) {
    $id = Get-Content $pidFile | Select-Object -First 1
    if ($id) { & taskkill.exe /PID $id /T /F 2>$null | Out-Null; Log "stopped $name pid=$id" }
    Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  }
}
function Ensure-Env {
  $envFile = Join-Path $Repo '.env'
  if (-not (Test-Path $envFile)) {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $secret = -join ($bytes | ForEach-Object { $_.ToString('x2') })
    @(
      'DATABASE_URL=postgres://dockflow:dockflow@127.0.0.1:5432/dockflow'
      'API_PORT=3001'
      "BETTER_AUTH_SECRET=$secret"
      'BETTER_AUTH_URL=http://127.0.0.1:3001'
    ) | Set-Content -Path $envFile -Encoding ascii
    Log 'created .env'
  }
}
function Trust-Deps {
  & $Bun pm trust '@embedded-postgres/windows-x64' '@parcel/watcher' '@prisma/client' '@vgpu/adapter-node' 'better-sqlite3' 'bufferutil' 'cbor-extract' 'dugite' 'esbuild' 'lfa-ponyfill' 'protobufjs' 'webgpu' 2>&1 | Out-Null
}
function Install-Deps {
  Log 'bun install'
  Push-Location $Repo
  & $Bun install 2>&1 | Select-Object -Last 5 | ForEach-Object { Log "install: $_" }
  Trust-Deps
  & $Bun -e "import('@embedded-postgres/windows-x64').then(()=>process.exit(0)).catch(()=>process.exit(1))" 2>$null
  if ($LASTEXITCODE -ne 0) { Log 'embedded-postgres platform package unresolvable, bun install --force'; & $Bun install --force 2>&1 | Select-Object -Last 5 | ForEach-Object { Log "install-force: $_" }; Trust-Deps }
  Pop-Location
}
function Db-Push {
  Push-Location $Repo
  for ($attempt = 1; $attempt -le 3; $attempt++) {
    Log "db:push (attempt $attempt)"
    & $Bun run db:push 2>&1 | Select-Object -Last 8 | ForEach-Object { Log "dbpush: $_" }
    if ($LASTEXITCODE -eq 0) { Pop-Location; return $true }
    Log "db:push FAILED exit=$LASTEXITCODE"
    Start-Sleep 5
  }
  Pop-Location
  return $false
}
function Health {
  try {
    $r = Invoke-WebRequest -Uri 'http://127.0.0.1:3001/api/health' -TimeoutSec 6 -UseBasicParsing
    return ($r.StatusCode -eq 200 -and $r.Content -match '"ok":true')
  } catch { return $false }
}
function Ensure-Stack($pushDb) {
  Ensure-Env
  if (-not (Test-Port 55432)) {
    Start-Svc 'db' @('run','db:embedded') | Out-Null
    if (-not (Wait-Port 55432 90)) { Log 'db did not come up'; return $false }
    Start-Sleep 3
    $pushDb = $true
  }
  if ($pushDb -and -not (Db-Push)) { Log 'db:push failed after retries'; return $false }
  if (-not (Test-Port 3001)) {
    Start-Svc 'api' @('run','server') | Out-Null
    if (-not (Wait-Port 3001 60)) { Log 'api did not come up' }
  }
  if ($ServeWebClient) {
    if (-not (Test-Port 5173)) {
      Start-Svc 'dev' @('run','dev') | Out-Null
      if (-not (Wait-Port 5173 90)) { Log 'dev did not come up' }
    }
  } elseif (Test-Port 5173) {
    Log 'web client serving disabled, stopping dev client on 5173'
    Stop-Svc 'dev'
    Start-Sleep 2
    if (Test-Port 5173) { Log 'dev client still listening on 5173 after stop' }
  }
  for ($i = 0; $i -lt 30; $i++) { if (Health) { Log 'health ok'; return $true }; Start-Sleep 2 }
  Log 'health FAILED'
  return $false
}
function Clear-StaleGitLock {
  # A crashed git leaves .git/index.lock; every merge/reset then fails
  # silently while health stays ok on old code (stuck 21:14-23:53 2026-12-28).
  $lock = Join-Path $Repo '.git\index.lock'
  if ((Test-Path $lock) -and -not (Get-Process git -ErrorAction SilentlyContinue)) {
    Remove-Item $lock -Force -ErrorAction SilentlyContinue
    Log 'removed stale .git/index.lock (no git process)'
  }
}
function Update-Dev {
  # Restart only what changed. The web client is not served, so
  # client-only merges need no restart at all. API
  # restarts only for server/db/deps, batched max 1 per 10 min;
  # db:push only for schema; install only for lockfile/package.
  Clear-StaleGitLock
  Push-Location $Repo
  & $Git fetch origin dev 2>&1 | Out-Null
  $head = (& $Git rev-parse HEAD).Trim()
  $remote = (& $Git rev-parse origin/dev).Trim()
  if ($head -eq $remote) { Pop-Location; return }
  $changed = @(& $Git diff --name-only "$head..$remote")
  Pop-Location
  # Classify with the repo's own classifier (.dev/scripts/classify-update.ts)
  # so path layout changes land in one place; inline fallback covers both
  # pre- and post-packages layouts if the script cannot run.
  $install = $false; $dbPush = $false; $devRestart = $false; $apiRestart = $false
  try {
    Push-Location $Repo
    $class = ($changed | & $Bun run .dev/scripts/classify-update.ts 2>$null) | ConvertFrom-Json
    Pop-Location
    $install = [bool]$class.install; $dbPush = [bool]$class.dbPush
    $devRestart = [bool]$class.devRestart; $apiRestart = [bool]$class.apiRestart
  } catch {
    Pop-Location -ErrorAction SilentlyContinue
    $install = @($changed | Where-Object { $_ -eq 'bun.lock' -or $_ -like '*package.json' }).Count -gt 0
    $dbPush = @($changed | Where-Object { $_ -like 'src/db/*' -or $_ -like 'packages/client/src/db/*' -or $_ -like 'packages/server/src/db/migrations/*' }).Count -gt 0
    $devRestart = $changed -contains 'rsbuild.config.ts' -or $changed -contains 'tsconfig.json'
    $apiRestart = $install -or $dbPush -or @($changed | Where-Object { $_ -like 'src/server/*' -or $_ -like 'packages/server/src/*' -or $_ -like '.dev/scripts/db*' }).Count -gt 0
  }
  $stamp = Join-Path $Ops 'last-api-restart.txt'
  if ($apiRestart -and (Test-Path $stamp) -and ((Get-Date) - (Get-Item $stamp).LastWriteTime).TotalMinutes -lt 10) {
    Log "update pending (api restart batched <10m) $head -> $remote"; return
  }
  Log "update $head -> $remote clientOnly=$(-not ($apiRestart -or $devRestart)) api=$apiRestart db=$dbPush install=$install dev=$devRestart"
  Push-Location $Repo
  & $Git checkout -- package.json bun.lock 2>&1 | Out-Null
  & $Git merge --ff-only origin/dev 2>&1 | Select-Object -Last 3 | ForEach-Object { Log "merge: $_" }
  $newHead = (& $Git rev-parse HEAD).Trim()
  if ($newHead -ne $remote) { Clear-StaleGitLock; & $Git reset --hard origin/dev 2>&1 | Out-Null; $newHead = (& $Git rev-parse HEAD).Trim() }
  Pop-Location
  if ($newHead -ne $remote) { Log "update FAILED head=$newHead remote=$remote (not restarting old stack)"; return }
  if ($install) { Install-Deps } else { Trust-Deps }
  if ($devRestart) { Stop-Svc 'dev'; Start-Sleep 2 }
  if ($apiRestart) { Stop-Svc 'api'; Start-Sleep 2; Set-Content $stamp (Get-Date -Format o) }
  if (-not (Ensure-Stack $dbPush)) {
    Log "health failed after update, rolling back to $head"
    Stop-Svc 'api'; Start-Sleep 2
    Push-Location $Repo
    & $Git checkout -- package.json bun.lock 2>&1 | Out-Null
    & $Git reset --hard $head 2>&1 | Out-Null
    Pop-Location
    Install-Deps
    Ensure-Stack $true | Out-Null
  }
}

$env:PGPORT = '55432'
# Direct outbound on this host: empty egress proxy disables any
# proxy fallback in server code (desktop has no egress proxy).
if ($null -eq $env:DOCKFLOW_EGRESS_PROXY) { $env:DOCKFLOW_EGRESS_PROXY = '' }
Log 'supervisor start (PGPORT 55432; 5432 in Windows excluded range)'
Push-Location $Repo
& $Git config core.autocrlf false
& $Git config pull.ff only
Pop-Location
Ensure-Stack $true | Out-Null
while ($true) {
  Start-Sleep 60
  try {
    if (-not (Health)) {
      Log 'health check failed, ensuring stack'
      # restart whichever layer is down; if the API port is up but
      # unhealthy, restart db+api (db may refuse new connections while
      # listening). Stop-Svc 'dev' enforces web-client serving off.
      if (Test-Port 3001) { Log 'api port up but unhealthy: restarting db+api'; Stop-Svc 'dev'; Stop-Svc 'api'; Stop-Svc 'db'; Start-Sleep 2 }
      Ensure-Stack $false | Out-Null
    }
  } catch { Log "ensure error: $_" }
  # check for dev updates every ~5 minutes
  $script:tick++
  if ($script:tick -ge 5) {
    $script:tick = 0
    try { Update-Dev } catch { Log "update error: $_" }
  }
}


