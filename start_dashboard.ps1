<#
Starts the AI-JobHunter dashboard in one step:
  - the API (FastAPI, port 8001) in its own window
  - the website (Next.js, port 3000) in its own window
then opens http://localhost:3000/dashboard in your browser.

Usage (from anywhere):   D:\PROJECT\AI-JobHunter\start_dashboard.ps1
Stop:                    close the two "AI-JobHunter" windows (or Ctrl+C in each).

The API is started from the repo root so it reads the main .env (DATABASE_URL).
#>

$repo = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $repo "backend\.venv\Scripts\python.exe"
$frontend = Join-Path $repo "frontend"

function Test-Port([int]$Port) {
    [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

if (-not (Test-Path $python)) {
    Write-Host "Backend environment missing: $python" -ForegroundColor Red
    Write-Host "Create it once:  cd backend; python -m venv .venv; .venv\Scripts\pip install -r requirements.txt"
    exit 1
}

if (Test-Port 8001) {
    Write-Host "API already running on port 8001."
} else {
    $apiCommand = "`$host.UI.RawUI.WindowTitle = 'AI-JobHunter API - close this window to stop'; " +
                  "& '$python' -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8001"
    Start-Process powershell -WorkingDirectory $repo -ArgumentList "-NoExit", "-Command", $apiCommand
    Write-Host "Started the API window (port 8001)."
}

if (Test-Port 3000) {
    Write-Host "Website already running on port 3000."
} else {
    $webCommand = "`$host.UI.RawUI.WindowTitle = 'AI-JobHunter Website - close this window to stop'; npm run dev"
    Start-Process powershell -WorkingDirectory $frontend -ArgumentList "-NoExit", "-Command", $webCommand
    Write-Host "Started the website window (port 3000)."
}

Write-Host "Waiting for the website to come up (the first start takes about 30 seconds)..."
for ($i = 0; $i -lt 120 -and -not (Test-Port 3000); $i++) { Start-Sleep -Seconds 1 }
if (-not (Test-Port 3000)) {
    Write-Host "The website did not start - look at the 'AI-JobHunter Website' window for the error." -ForegroundColor Red
    exit 1
}
Start-Process "http://localhost:3000/dashboard"
Write-Host "Opened http://localhost:3000/dashboard - the first page load compiles for ~10 seconds."
