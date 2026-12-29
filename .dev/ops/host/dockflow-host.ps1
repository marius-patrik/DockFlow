# Dockflow host supervisor/updater for Windows.
# Usage: powershell -File .dev\ops\host\dockflow-host.ps1 <install|start|stop|restart|status|update|supervise|autostart|no-autostart>
# install: deps + .env (generated secrets stay local) + db schema. Does not start.
# autostart: Scheduled Tasks Dockflow (at logon, supervise) + Dockflow-Update (every 5 min, ff-only dev).
# Fail closed at parameter binding, before any side effect: an unknown
# command (or extra argument) must never fall through to status.
[CmdletBinding()]
param(
  [ValidateSet('install', 'start', 'stop', 'restart', 'status', 'update', 'supervise', 'autostart', 'no-autostart')]
  [string]$Command = 'status',
  [ValidateNotNullOrEmpty()]
  [string]$Branch = 'dev'
)
if ([string]::IsNullOrWhiteSpace($Branch)) {
  [Console]::Error.WriteLine('empty branch argument')
  [Console]::Error.WriteLine('usage: dockflow-host.ps1 <install|start|stop|restart|status|update|supervise|autostart|no-autostart> [branch]')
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
  $pidFile = Join-Path $LogDir "$name.pid"
  if (Test-Path $pidFile) { Stop-Process -Id (Get-Content $pidFile) -Force -ErrorAction SilentlyContinue; Remove-Item $pidFile -Force }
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
  'restart' { Stop-Stack; Start-Sleep 2; Start-Stack }
  'supervise' {
    while ($true) {
      Start-Stack
      Start-Sleep 20
      # health-check.ts requires 2xx + ok:true + database connected, so a
      # rolled-back server (200/ok:true, database unreachable) restarts too;
      # the current server's 503/ok:false fails the same probe.
      $health = & $Bun run .dev/scripts/health-check.ts 'http://127.0.0.1:5173/api/health'
      if ($LASTEXITCODE -ne 0) { Log "health failed: $health; restarting"; Stop-Stack; Start-Sleep 5 }
    }
  }
  'update' {
    # Restart only what changed (.dev/scripts/classify-update.ts): client-only
    # merges ff under the running Rsbuild dev server and apply via HMR —
    # page and session untouched. API restarts only for server/db/deps,
    # batched to at most one per 10 min; db:push only for schema.
    $before = git rev-parse HEAD
    git fetch origin $Branch
    $after = git rev-parse "origin/$Branch"
    if ($before -eq $after) { Log 'already at latest'; break }
    $changed = git diff --name-only "$before..$after"
    $class = ($changed | & $Bun run .dev/scripts/classify-update.ts) | ConvertFrom-Json
    $stamp = Join-Path $LogDir 'last-api-restart'
    if ($class.apiRestart -and (Test-Path $stamp) -and ((Get-Date) - (Get-Item $stamp).LastWriteTime).TotalMinutes -lt 10) {
      Log "update pending (api restart batched, <10m since last): $before -> $after"; break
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
  'autostart' {
    $ps = 'powershell.exe'
    $self = Join-Path $Root '.dev\ops\host\dockflow-host.ps1'
    $a1 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" supervise"
    $t1 = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    Register-ScheduledTask -TaskName 'Dockflow' -Action $a1 -Trigger $t1 -Force | Out-Null
    $a2 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" update"
    $t2 = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
    Register-ScheduledTask -TaskName 'Dockflow-Update' -Action $a2 -Trigger $t2 -Force | Out-Null
    Log 'autostart registered: Dockflow (logon supervise) + Dockflow-Update (5 min)'
  }
  'no-autostart' { Unregister-ScheduledTask -TaskName 'Dockflow','Dockflow-Update' -Confirm:$false -ErrorAction SilentlyContinue }
  'status' {
    git status -sb; git log --oneline -1
    Get-ScheduledTask -TaskName 'Dockflow*' -ErrorAction SilentlyContinue | Select-Object TaskName, State
    & $Bun run .dev/scripts/health-check.ts 'http://127.0.0.1:5173/api/health'
  }
  default {
    [Console]::Error.WriteLine("unknown command: $Command")
    [Console]::Error.WriteLine('usage: dockflow-host.ps1 <install|start|stop|restart|status|update|supervise|autostart|no-autostart> [branch]')
    exit 2
  }
}
