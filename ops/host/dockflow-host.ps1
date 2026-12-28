# Dockflow host supervisor/updater for Windows.
# Usage: powershell -File ops\host\dockflow-host.ps1 <install|start|stop|restart|status|update|supervise|autostart|no-autostart>
# install: deps + .env (generated secrets stay local) + db schema. Does not start.
# autostart: Scheduled Tasks Dockflow (at logon, supervise) + Dockflow-Update (every 5 min, ff-only dev).
param([string]$Command = 'status', [string]$Branch = 'dev')
$ErrorActionPreference = 'Continue'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Set-Location $Root
$LogDir = Join-Path $Root 'data\host-logs'
New-Item -ItemType Directory -Force $LogDir | Out-Null
$env:PGPORT = '55432' # 5432 often in Windows excluded port ranges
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
function Start-Stack {
  Ensure-Env
  Start-One 'db' @('run','scripts/db-embedded.ts')
  Start-Sleep 5
  Start-One 'api' @('run','src/server/index.ts')
  Start-One 'dev' @('run','dev')
}
function Stop-Stack { Stop-One 'dev'; Stop-One 'api'; Stop-One 'db' }
switch ($Command) {
  'install' {
    Ensure-Env
    & $Bun install
    Start-One 'db' @('run','scripts/db-embedded.ts'); Start-Sleep 8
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
      try { $h = Invoke-RestMethod 'http://127.0.0.1:5173/api/health' -TimeoutSec 5; if (-not $h.ok) { throw 'unhealthy' } }
      catch { Log "health failed: $_; restarting"; Stop-Stack; Start-Sleep 5 }
    }
  }
  'update' {
    $before = git rev-parse HEAD
    git fetch origin $Branch
    git checkout $Branch
    git merge --ff-only "origin/$Branch"
    $after = git rev-parse HEAD
    if ($before -ne $after) {
      Log "updated $before -> $after"
      & $Bun install
      Start-One 'db' @('run','scripts/db-embedded.ts'); Start-Sleep 5
      & $Bun run db:push
      Stop-Stack; Start-Sleep 2; Start-Stack
    } else { Log 'already at latest' }
  }
  'autostart' {
    $ps = 'powershell.exe'
    $self = Join-Path $Root 'ops\host\dockflow-host.ps1'
    $a1 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" supervise"
    $t1 = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
    Register-ScheduledTask -TaskName 'Dockflow' -Action $a1 -Trigger $t1 -Force | Out-Null
    $a2 = New-ScheduledTaskAction -Execute $ps -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$self`" update"
    $t2 = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 5)
    Register-ScheduledTask -TaskName 'Dockflow-Update' -Action $a2 -Trigger $t2 -Force | Out-Null
    Log 'autostart registered: Dockflow (logon supervise) + Dockflow-Update (5 min)'
  }
  'no-autostart' { Unregister-ScheduledTask -TaskName 'Dockflow','Dockflow-Update' -Confirm:$false -ErrorAction SilentlyContinue }
  default {
    git status -sb; git log --oneline -1
    Get-ScheduledTask -TaskName 'Dockflow*' -ErrorAction SilentlyContinue | Select-Object TaskName, State
    try { Invoke-RestMethod 'http://127.0.0.1:5173/api/health' -TimeoutSec 5 } catch { 'health: down' }
  }
}
