<#
.SYNOPSIS
  Runs one AI-JobHunter daily digest (what the scheduled task executes).

.DESCRIPTION
  Runs `python -m worker.main --daily --live` from the repo root and writes a
  timestamped log to automation\logs\ (the newest 60 logs are kept). The
  worker reads the repo-root .env itself, so no environment setup is needed.

.EXAMPLE
  .\automation\schedules\run_daily.ps1            # live run: saves jobs + sends the email
  .\automation\schedules\run_daily.ps1 -DryRun    # preview only: no writes, no email
#>
param(
  [string]$Python = $(if ($env:JOBHUNTER_PYTHON) { $env:JOBHUNTER_PYTHON } else { "python" }),
  [switch]$DryRun
)

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$logDir = Join-Path $repo "automation\logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$log = Join-Path $logDir "daily_$stamp.log"
$errLog = "$log.stderr"

$pyArgs = @("-m", "worker.main", "--daily")
if (-not $DryRun) { $pyArgs += "--live" }

# Python writes UTF-8 (the summary uses characters outside the Windows code page).
$env:PYTHONIOENCODING = "utf-8"
$env:PYTHONUTF8 = "1"

"AI-JobHunter daily run started $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" | Out-File -FilePath "$log.head" -Encoding utf8
$process = Start-Process -FilePath $Python -ArgumentList $pyArgs -WorkingDirectory $repo `
  -NoNewWindow -Wait -PassThru -RedirectStandardOutput $log -RedirectStandardError $errLog

# Final log = header + summary + worker log lines.
$parts = @(Get-Content "$log.head" -Encoding utf8) + @(Get-Content $log -Encoding utf8)
if ((Test-Path $errLog) -and (Get-Item $errLog).Length -gt 0) {
  $parts += ""
  $parts += "--- worker log ---"
  $parts += @(Get-Content $errLog -Encoding utf8)
}
$parts += "exit code: $($process.ExitCode)"
$parts | Out-File -FilePath $log -Encoding utf8
Remove-Item "$log.head", $errLog -ErrorAction SilentlyContinue

Get-ChildItem $logDir -Filter "daily_*.log" | Sort-Object LastWriteTime -Descending |
  Select-Object -Skip 60 | Remove-Item -Force -ErrorAction SilentlyContinue

exit $process.ExitCode
