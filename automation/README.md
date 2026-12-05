# Automation — morning + evening digest on Windows

The daily run lives in the worker (`python -m worker.main --daily`); this
folder only schedules it.

| File | What it does |
|---|---|
| `schedules/run_daily.ps1` | Runs one live digest and writes `logs/daily_<date>_<time>.log` (newest 60 kept). `-DryRun` previews without saving or emailing. |
| `schedules/install_task.ps1` | Registers the Windows Task Scheduler task (default 08:00 and 19:00). Missed runs start when the laptop is back on. No admin needed. |
| `schedules/uninstall_task.ps1` | Removes the task. |
| `logs/` | Run logs and `digest-latest.html` (the last email, viewable in a browser). Git-ignored. |

## Setup

```powershell
# 1. Fill the keys in .env (SERPAPI_API_KEY, ADZUNA_APP_ID/KEY, SMTP_* / EMAIL_TO)
# 2. Check email works
python -m worker.main --test-email
# 3. Preview a run (no writes, no Gemini, no email) — open automation\logs\digest-latest.html
.\automation\schedules\run_daily.ps1 -DryRun
# 4. Schedule it
.\automation\schedules\install_task.ps1                      # 08:00 + 19:00
.\automation\schedules\install_task.ps1 -Times "07:30","20:00" # custom times
Start-ScheduledTask -TaskName "AI-JobHunter Daily Digest"     # run once now
```

The `notifications/` and `schedules/daily.py` placeholders are superseded by
`worker/notifications/` and `worker/pipelines/daily.py`.
