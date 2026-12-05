<#
.SYNOPSIS
  Registers the morning + evening AI-JobHunter run in Windows Task Scheduler.

.DESCRIPTION
  Creates (or replaces) a task for the current user that runs
  automation\schedules\run_daily.ps1 at the given times every day.
  - Missed runs (laptop off or asleep) start as soon as the laptop is back.
  - Runs only with a network connection, also on battery.
  - At most one run at a time, stopped after 30 minutes.
  No admin rights needed. Remove it with uninstall_task.ps1.

.EXAMPLE
  .\automation\schedules\install_task.ps1
  .\automation\schedules\install_task.ps1 -Times "07:30","20:00"
#>
param(
  [string[]]$Times = @("08:00", "19:00"),
  [string]$TaskName = "AI-JobHunter Daily Digest",
  [string]$Python = ""
)

$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$runner = Join-Path $PSScriptRoot "run_daily.ps1"

if (-not $Python) {
  # Pin the interpreter now: scheduled tasks do not always see the same PATH.
  $Python = (Get-Command python).Source
}
Write-Host "Python:  $Python"
Write-Host "Repo:    $repo"
Write-Host "Times:   $($Times -join ', ')"

$argument = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`" -Python `"$Python`""
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument $argument -WorkingDirectory $repo
$triggers = foreach ($time in $Times) { New-ScheduledTaskTrigger -Daily -At $time }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable `
  -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $triggers -Settings $settings `
  -Description "Finds new internships/fresher jobs + hiring news and emails a digest (AI-JobHunter)." `
  -Force | Out-Null

Write-Host ""
Write-Host "Scheduled '$TaskName'. Run it once now with:"
Write-Host "  Start-ScheduledTask -TaskName '$TaskName'"
Write-Host "Logs: $(Join-Path $repo 'automation\logs')"
