# Registers Dockflow autostart (logon) + watchdog (every 5 min) scheduled tasks, then starts supervisor.
$ErrorActionPreference = 'Continue'
$Ops = 'C:\Users\patrik\dockflow-ops'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Ops\supervisor.ps1`""
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Hours 0)
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
Register-ScheduledTask -TaskName 'Dockflow' -Action $action -Trigger $logon -Settings $settings -Description 'Dockflow dev stack supervisor (db+api+dev, auto-update origin/dev)' -Force | Out-Null
$watchTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
Register-ScheduledTask -TaskName 'DockflowWatchdog' -Action $action -Trigger $watchTrigger -Settings $settings -Description 'Dockflow supervisor watchdog (single-instance mutex makes duplicates no-op)' -Force | Out-Null
Get-ScheduledTask -TaskName 'Dockflow','DockflowWatchdog' | Select-Object TaskName, State
Start-ScheduledTask -TaskName 'Dockflow'
Write-Output 'started Dockflow task'
