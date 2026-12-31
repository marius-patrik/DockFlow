# Installs the canonical desktop supervisor into the ops dir, registers
# Dockflow autostart (logon) + watchdog (every 5 min) scheduled tasks,
# turns off Tailscale web-client serving, then starts the supervisor.
# The web client is not served on this host; API+DB stay up for the
# native app (Patrik, 2026-12-31).
$ErrorActionPreference = 'Continue'
$Ops = 'C:\Users\patrik\dockflow-ops'
New-Item -ItemType Directory -Force -Path $Ops | Out-Null
Copy-Item -Path (Join-Path $PSScriptRoot 'supervisor.ps1') -Destination (Join-Path $Ops 'supervisor.ps1') -Force
$tailscale = Get-Command tailscale.exe -ErrorAction SilentlyContinue
if ($tailscale) {
  & $tailscale.Source serve --https=8443 off 2>$null | Out-Null
  Write-Output 'tailscale serve 8443 off (web client not served)'
}
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Ops\supervisor.ps1`""
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Hours 0)
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
Register-ScheduledTask -TaskName 'Dockflow' -Action $action -Trigger $logon -Settings $settings -Description 'Dockflow desktop supervisor (db+api, web client not served, auto-update origin/dev)' -Force | Out-Null
$watchTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName 'DockflowWatchdog' -Action $action -Trigger $watchTrigger -Settings $settings -Description 'Dockflow supervisor watchdog (single-instance mutex makes duplicates no-op)' -Force | Out-Null
Get-ScheduledTask -TaskName 'Dockflow','DockflowWatchdog' | Select-Object TaskName, State
Start-ScheduledTask -TaskName 'Dockflow'
Write-Output 'started Dockflow task'
