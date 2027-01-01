# Canonical desktop install (see config.json): dynamic ephemeral pool,
# supervised by Scheduled Task at boot AND logon (S4U principal:
# runs whether logged on or not, no stored password), restart on
# failure, IgnoreNew so boot+logon triggers never double-start.
# Run elevated once; derives everything from this directory. No secrets:
# registration tokens are fetched at spawn time via gh CLI auth.
$ErrorActionPreference = 'Stop'
$Dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Cfg = Get-Content "$Dir\config.json" -Raw | ConvertFrom-Json
$HostCfg = $Cfg.hosts.'windows-desktop'
$InstallDir = 'C:\dockflow-ci-autoscaler'
New-Item -ItemType Directory -Force $InstallDir | Out-Null
# Copy-Item onto itself errors when run from the install dir.
if ($Dir -ne $InstallDir) { Copy-Item "$Dir\autoscaler.py","$Dir\config.json" $InstallDir -Force }
$Python = (Get-Command python).Source
$Action = New-ScheduledTaskAction -Execute $Python -Argument "$InstallDir\autoscaler.py" -WorkingDirectory $InstallDir
$Triggers = @((New-ScheduledTaskTrigger -AtStartup), (New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME))
$Settings = New-ScheduledTaskSettingsSet -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit (New-TimeSpan -Hours 0) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -StartWhenAvailable
$Env = @{ DOCKFLOW_AUTOSCALER_HOST = $HostCfg.namePrefix; DOCKFLOW_AUTOSCALER_HOST_CLASS = 'windows-desktop'; DOCKFLOW_AUTOSCALER_POLL = "$($HostCfg.pollSeconds)"; DOCKFLOW_RUNNER_TEMPLATE = $HostCfg.template }
# Persist env for the task via a launcher so the task itself stays canonical.
$Launcher = "$InstallDir\launch.ps1"
$Env.GetEnumerator() | ForEach-Object { "`$env:$($_.Key) = '$($_.Value)'" } | Set-Content $Launcher
Add-Content $Launcher "& '$Python' -u '$InstallDir\autoscaler.py' *>> '$InstallDir\autoscaler.log'"
$Action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File $Launcher" -WorkingDirectory $InstallDir
# Defender exclusions (measured 2027-01-01: zero exclusions,
# MsMpEng top CPU, disk queue 50-53 at ~64MB/s on NVMe while
# 25-30 ephemeral runners hardlink node_modules; exclusions
# raised throughput to 76-107MB/s immediately). Canonical here
# so a reinstall cannot silently lose them. Instance dir is
# sibling of the template (autoscaler instances_dir()).
$InstancesDir = Join-Path (Split-Path -Parent $HostCfg.template) 'runner-instances'
foreach ($Path in @($InstancesDir, $HostCfg.template, $InstallDir, "$env:USERPROFILE\.bun")) {
  Add-MpPreference -ExclusionPath $Path -ErrorAction SilentlyContinue
}
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType S4U -RunLevel Highest
Register-ScheduledTask -TaskName 'DockFlow-CI-Autoscaler' -Action $Action -Trigger $Triggers -Settings $Settings -Principal $Principal -Force | Out-Null
Start-ScheduledTask -TaskName 'DockFlow-CI-Autoscaler'
Get-ScheduledTask -TaskName 'DockFlow-CI-Autoscaler' | Select-Object TaskName, State
