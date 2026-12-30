# Dockflow host supervisor/updater for Windows.
# Usage: powershell -File .dev\ops\host\dockflow-host.ps1 <install|start|stop|restart|status|update|watchdog|supervise|autostart|no-autostart|seed-e2e> [branch] [-Apply] [-ConfirmLiveHost]
# install: deps + .env (generated secrets stay local) + db schema. Does not start.
# autostart: Scheduled Tasks Dockflow (at logon, supervise) + DockflowWatchdog
#   (every 5 min: clear stale git lock, health probe + restart, ff-only update).
# seed-e2e: explicit operator seeding only (never automatic):
#   seed-e2e -Apply [-ConfirmLiveHost] forwards --apply/--confirm-live-host to
#   .dev/scripts/ci-seed-e2e.ts, whose guard refuses anything else.
# Fail closed at parameter binding, before any side effect: an unknown
# command (or extra argument) must never fall through to status.
[CmdletBinding()]
param(
  [ValidateSet('install', 'start', 'stop', 'restart', 'status', 'update', 'watchdog', 'supervise', 'autostart', 'no-autostart', 'seed-e2e')]
  [string]$Command = 'status',
  [ValidateNotNullOrEmpty()]
  [string]$Branch = 'dev',
  [switch]$Apply,
  [switch]$ConfirmLiveHost
)
if ([string]::IsNullOrWhiteSpace($Branch)) {
  [Console]::Error.WriteLine('empty branch argument')
  [Console]::Error.WriteLine('usage: dockflow-host.ps1 <install|start|stop|restart|status|update|watchdog|supervise|autostart|no-autostart|seed-e2e> [branch] [-Apply] [-ConfirmLiveHost]')
  exit 2
}
$ErrorActionPreference = 'Continue'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
Set-Location $Root
$LogDir = Join-Path $Root 'data\host-logs'
New-Item -ItemType Directory -Force $LogDir | Out-Null
$env:PGPORT = '55432' # 5432 often in Windows excluded port ranges
# Managed tools + assistant mailbox live inside the repo (writable on
# any checkout depth); never assume ~/workspace/projects/<repo>.
$env:DOCKFLOW_TOOLS_DIR = Join-Path $Root 'tools'
$env:PANDOC_BIN = Join-Path $Root 'tools\pandoc-3.8.2.1\pandoc.exe'
$env:TYPST_BIN = Join-Path $Root 'tools\typst-x86_64-pc-windows-msvc\typst.exe'
$env:ASSISTANT_BRIDGE_DIR = Join-Path $Root 'data\assistant-bridge'
$Bun = (Get-Command bun -ErrorAction SilentlyContinue).Source
if (-not $Bun) { $Bun = Join-Path $env:USERPROFILE '.bun\bin\bun.exe' }
function Log($m) { "$(Get-Date -Format o) $m" | Tee-Object -Append (Join-Path $LogDir 'host.log') }
function Ensure-Env {
  if (Test-Path '.env') { return }
  $secret = -join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })
  @"
DATABASE_URL=postgres://dockflow:dockflow@127.0.0.1:55432/dockflow
API_PORT=3001
BETTER_AUTH_SECRET=$secret
BETTER_AUTH_URL=http://127.0.0.1:5173
BETTER_AUTH_TRUSTED_ORIGINS=http://127.0.0.1:5173
"@ | Set-Content '.env' -Encoding ascii
  Log 'generated .env'
}
function Start-One($name, $args_) {
  $pidFile = Join-Path $LogDir "$name.pid"
  if (Test-Path $pidFile) { $old = Get-Content $pidFile; if (Get-Process -Id $old -ErrorAction SilentlyContinue) { return } }
  $p = Start-Process $Bun -ArgumentList $args_ -WorkingDirectory $Root -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput (Join-Path $LogDir "$name.out.log") -RedirectStandardError (Join-Path $LogDir "$name.err.log")
  $p.Id | Set-Content $pidFile
  Log "started $name pid $($p.Id)"
}
function Stop-One($name) {
  # Kill the whole tree: `bun run dev` spawns rsbuild/node children
  # that hold port 5173 after the parent dies, so stopping only the
  # pid-file process leaves a stale dev server serving (and the
  # replacement dies on strictPort).
  $pidFile = Join-Path $LogDir "$name.pid"
  if (Test-Path $pidFile) { & taskkill.exe /PID (Get-Content $pidFile) /T /F 2>$null | Out-Null; Remove-Item $pidFile -Force }
}
function Clear-BundlerCache {
  # A corrupted rspack build cache can keep serving a bundle that
  # does not parse (duplicate declaration, blank page) across
  # restarts; health-failure restarts start from a clean compile.
  Remove-Item -Recurse -Force (Join-Path $Root 'node_modules\.cache\rspack') -ErrorAction SilentlyContinue
}
function Ensure-Tools {
  # Document panel binaries (pandoc + typst), fail-soft like
  # .dev/ops/ensure-stack.sh: the stack runs without them, conversion
  # reports the missing binary instead of a bogus path.
  if (-not (Test-Path $env:PANDOC_BIN)) {
    try {
      $zip = Join-Path $env:TEMP 'dockflow-pandoc.zip'
      Invoke-WebRequest 'https://github.com/jgm/pandoc/releases/download/3.8.2.1/pandoc-3.8.2.1-windows-x86_64.zip' -OutFile $zip
      Expand-Archive $zip -DestinationPath $env:DOCKFLOW_TOOLS_DIR -Force
      Log 'installed pandoc'
    } catch { Log "pandoc download failed: $_" }
  }
  if (-not (Test-Path $env:TYPST_BIN)) {
    try {
      $zip = Join-Path $env:TEMP 'dockflow-typst.zip'
      Invoke-WebRequest 'https://github.com/typst/typst/releases/download/v0.15.1/typst-x86_64-pc-windows-msvc.zip' -OutFile $zip
      Expand-Archive $zip -DestinationPath $env:DOCKFLOW_TOOLS_DIR -Force
      Log 'installed typst'
    } catch { Log "typst download failed: $_" }
  }
  # Image/CAD decoder binaries (heif-convert, ffmpeg, dcraw_emu,
  # dwg2dxf) into tools\<dir>: pinned + sha256-verified downloads,
  # fail-soft like pandoc/typst above — a missing decoder reports
  # plainly in-product instead of faking a decode. Only invoked
  # while a managed binary is absent, so the supervise loop stays
  # cheap once provisioned.
  $decoders = @('libheif\heif-convert.exe','ffmpeg\ffmpeg.exe','libraw\dcraw_emu.exe','libredwg\dwg2dxf.exe')
  if ($decoders | Where-Object { -not (Test-Path (Join-Path $env:DOCKFLOW_TOOLS_DIR $_)) }) {
    try {
      & $Bun run .dev/scripts/provision-tools.ts --install
      Log "provision-tools exit $LASTEXITCODE"
    } catch { Log "provision-tools failed: $_" }
  }
}
function Start-Stack {
  Ensure-Env
  Ensure-Tools
  Start-One 'db' @('run','.dev/scripts/db-embedded.ts')
  Start-Sleep 5
  Start-One 'api' @('run','packages/server/src/index.ts')
  Start-One 'dev' @('run','dev')
}
function Stop-Stack { Stop-One 'dev'; Stop-One 'api'; Stop-One 'db' }
function Clear-StaleGitLock {
  # A crashed git leaves .git\index.lock behind and every later update
  # fails on it. Clear only a lock old enough that no live git holds it
  # (10 min; normal git operations finish in seconds), and log it.
  $lock = Join-Path $Root '.git\index.lock'
  if (-not (Test-Path $lock)) { return }
  $age = (Get-Date) - (Get-Item $lock).LastWriteTime
  if ($age.TotalMinutes -ge 10) {
    Remove-Item $lock -Force -ErrorAction SilentlyContinue
    Log "cleared stale .git/index.lock (age $([int]$age.TotalMinutes)m)"
  } else {
    Log "git index.lock present (age $([int]$age.TotalMinutes)m, left in place)"
  }
}
function Test-Health {
  # health-check.ts requires 2xx + ok:true + database connected and a
  # parseable client entry bundle, so a
  # rolled-back server (200/ok:true, database unreachable) counts as
  # unhealthy too; the current server's 503/ok:false fails the same probe.
  $health = & $Bun run .dev/scripts/health-check.ts 'http://127.0.0.1:5173/api/health'
  return @{ Ok = ($LASTEXITCODE -eq 0); Body = $health }
}
function Invoke-Update {
  # ff-only update to origin/$Branch, restarting only what changed
  # (.dev/scripts/classify-update.ts): client-only merges ff under the
  # running Rsbuild dev server and apply via HMR — page and session
  # untouched. API restarts only for server/db/deps, batched to at most
  # one per 10 min; db:push only for schema.
  Clear-StaleGitLock
  $before = git rev-parse HEAD
  git fetch origin $Branch
  $after = git rev-parse "origin/$Branch"
  if ($before -eq $after) { Log 'already at latest'; return }
  $changed = git diff --name-only "$before..$after"
  $class = ($changed | & $Bun run .dev/scripts/classify-update.ts) | ConvertFrom-Json
  $stamp = Join-Path $LogDir 'last-api-restart'
  if ($class.apiRestart -and (Test-Path $stamp) -and ((Get-Date) - (Get-Item $stamp).LastWriteTime).TotalMinutes -lt 10) {
    Log "update pending (api restart batched, <10m since last): $before -> $after"; return
  }
  git checkout $Branch
  git merge --ff-only "origin/$Branch"
  Log "updated $before -> $after clientOnly=$($class.clientOnly) api=$($class.apiRestart) db=$($class.dbPush) install=$($class.install) dev=$($class.devRestart)"
  if ($class.install) { & $Bun install }
  if ($class.dbPush) { Start-One 'db' @('run','.dev/scripts/db-embedded.ts'); Start-Sleep 5; & $Bun run db:push }
  if ($class.devRestart) { Stop-One 'dev' }
  if ($class.apiRestart) { Stop-One 'api'; Set-Content $stamp (Get-Date -Format o) }
  Start-Stack
}
switch ($Command) {
  'install' {
    Ensure-Env
    Ensure-Tools
    & $Bun install
    Start-One 'db' @('run','.dev/scripts/db-embedded.ts'); Start-Sleep 8
    & $Bun run db:push
    Stop-One 'db'
    Log 'install done (not running)'
  }
  'start' { Start-Stack }
  'stop' { Stop-Stack }
  'restart' { Stop-Stack; Clear-BundlerCache; Start-Sleep 2; Start-Stack }
  'supervise' {
    # Three consecutive failures before restarting: a fresh dev
    # compile takes longer than one 20s probe interval, and the
    # bundle-parse health check must not restart-loop the compile.
    $failures = 0
    while ($true) {
      Start-Stack
      Start-Sleep 20
      $health = Test-Health
      if ($health.Ok) { $failures = 0 } else {
        $failures++
        Log "health failed ($failures/3): $($health.Body)"
        if ($failures -ge 3) { Log 'restarting stack'; Stop-Stack; Clear-BundlerCache; Start-Sleep 5; $failures = 0 }
      }
    }
  }
  'update' { Invoke-Update }
  'watchdog' {
    # The 5-minute DockflowWatchdog task: clear a stale git lock, probe
    # health and restart the stack when unhealthy, then apply the
    # ff-only update (classify-update decides what restarts). Seeding
    # is never part of the watchdog — seed-e2e is operator-only.
    Clear-StaleGitLock
    $health = Test-Health
    if (-not $health.Ok) {
      Log "watchdog: health failed: $($health.Body); restarting stack"
      Stop-Stack; Clear-BundlerCache; Start-Sleep 5; Start-Stack; Start-Sleep 20
      $health = Test-Health
      Log "watchdog: health after restart ok=$($health.Ok) $($health.Body)"
    }
    Invoke-Update
  }
  'seed-e2e' {
    $seedArgs = @()
    if ($Apply) { $seedArgs += '--apply' }
    if ($ConfirmLiveHost) { $seedArgs += '--confirm-live-host' }
    & $Bun run .dev/scripts/ci-seed-e2e.ts @seedArgs
    exit $LASTEXITCODE
  }
  'autostart' {
    $ps = 'powershell.exe'
    $self = Join-Path $Root '.dev\ops\host\dockflow-host.ps1'
    $a1 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" supervise"
    $t1 = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    Register-ScheduledTask -TaskName 'Dockflow' -Action $a1 -Trigger $t1 -Force | Out-Null
    $a2 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" watchdog"
    $t2 = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
    Register-ScheduledTask -TaskName 'DockflowWatchdog' -Action $a2 -Trigger $t2 -Force | Out-Null
    Unregister-ScheduledTask -TaskName 'Dockflow-Update' -Confirm:$false -ErrorAction SilentlyContinue
    Log 'autostart registered: Dockflow (logon supervise) + DockflowWatchdog (5 min)'
  }
  'no-autostart' { Unregister-ScheduledTask -TaskName 'Dockflow','DockflowWatchdog','Dockflow-Update' -Confirm:$false -ErrorAction SilentlyContinue; Log 'autostart removed: Dockflow + DockflowWatchdog + Dockflow-Update' }
  'status' {
    git status -sb; git log --oneline -1
    Get-ScheduledTask -TaskName 'Dockflow*' -ErrorAction SilentlyContinue | Select-Object TaskName, State
    & $Bun run .dev/scripts/health-check.ts 'http://127.0.0.1:5173/api/health'
  }
  default {
    [Console]::Error.WriteLine("unknown command: $Command")
    [Console]::Error.WriteLine('usage: dockflow-host.ps1 <install|start|stop|restart|status|update|watchdog|supervise|autostart|no-autostart|seed-e2e> [branch] [-Apply] [-ConfirmLiveHost]')
    exit 2
  }
}
