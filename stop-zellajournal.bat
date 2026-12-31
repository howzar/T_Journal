@echo off
title ZellaJournal Stopper
cd /d "%~dp0"

echo Stopping ZellaJournal services (ports 5173 and 8787)...
powershell -NoProfile -Command "foreach ($p in 5173,8787) { $conns = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue; foreach ($c in $conns) { if ($c.OwningProcess -gt 0) { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue; Write-Host ('Stopped PID ' + $c.OwningProcess + ' on port ' + $p) } } }"
echo Done.
timeout /t 3 >nul
