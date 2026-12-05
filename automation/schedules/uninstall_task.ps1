<#
.SYNOPSIS
  Removes the AI-JobHunter scheduled task (jobs, logs and data are kept).
#>
param([string]$TaskName = "AI-JobHunter Daily Digest")

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  Write-Host "Removed '$TaskName'."
} else {
  Write-Host "No task named '$TaskName' found."
}
