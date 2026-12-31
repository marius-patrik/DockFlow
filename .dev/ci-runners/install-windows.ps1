# Canonical desktop install (see config.json): dynamic ephemeral pool,
# supervised by Scheduled Task at startup, restart on failure.
# Run elevated once; derives everything from this directory. No secrets:
# registration tokens are fetched at spawn time via gh CLI auth.
$ErrorActionPreference = 'Stop'
$Dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Cfg = Get-Content "$Dir\config.json" -Raw | ConvertFrom-Json
$HostCfg = $Cfg.hosts.'windows-desktop'
$InstallDir = 'C:\dockflow-ci-autoscaler'
New-Item -ItemType Directory -Force $InstallDir | Out-Null
Copy-Item "$Dir\autoscaler.py","$Dir\config.json" $InstallDir -Force
$Python = (Get-Command python).Source
$Action = New-ScheduledTaskAction -Execute $Python -Argument "$InstallDir\autoscaler.py" -WorkingDirectory $InstallDir
$Trigger = New-ScheduledTaskTrigger -AtStartup
$Settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Hours 0) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$Env = @{ DOCKFLOW_AUTOSCALER_HOST = $HostCfg.namePrefix; DOCKFLOW_AUTOSCALER_CAPACITY = "$($HostCfg.capacity)"; DOCKFLOW_AUTOSCALER_POLL = "$($HostCfg.pollSeconds)"; DOCKFLOW_RUNNER_TEMPLATE = $HostCfg.template }
# Persist env for the task via a launcher so the task itself stays canonical.
$Launcher = "$InstallDir\launch.ps1"
$Env.GetEnumerator() | ForEach-Object { "`$env:$($_.Key) = '$($_.Value)'" } | Set-Content $Launcher
Add-Content $Launcher "& '$Python' '$InstallDir\autoscaler.py'"
$Action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File $Launcher" -WorkingDirectory $InstallDir
Register-ScheduledTask -TaskName 'DockFlow-CI-Autoscaler' -Action $Action -Trigger $Trigger -Settings $Settings -User $env:USERNAME -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName 'DockFlow-CI-Autoscaler'
Get-ScheduledTask -TaskName 'DockFlow-CI-Autoscaler' | Select-Object TaskName, State
