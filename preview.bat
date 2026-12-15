@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

set PORT=8000
echo ====================================================
echo   Legends of Your Past Life - Local Preview Server
echo   URL: http://localhost:%PORT%
echo   Press Ctrl+C to stop the server.
echo ====================================================

where python >nul 2>nul
if %ERRORLEVEL%==0 (
    start "" "http://localhost:%PORT%"
    python -m http.server %PORT%
    goto :eof
)

where py >nul 2>nul
if %ERRORLEVEL%==0 (
    start "" "http://localhost:%PORT%"
    py -3 -m http.server %PORT%
    goto :eof
)

if exist ".venv\Scripts\python.exe" (
    start "" "http://localhost:%PORT%"
    ".venv\Scripts\python.exe" -m http.server %PORT%
    goto :eof
)

echo [Info] Python not found, starting PowerShell built-in HTTP server...
start "" "http://localhost:%PORT%"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$listener = New-Object System.Net.HttpListener; $listener.Prefixes.Add('http://localhost:%PORT%/'); $listener.Start(); Write-Host 'Serving on http://localhost:%PORT%/'; $mime = @{'.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='application/javascript; charset=utf-8'; '.json'='application/json; charset=utf-8'; '.md'='text/markdown; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'; '.webp'='image/webp'; '.wav'='audio/wav'; '.mp3'='audio/mpeg'}; while ($listener.IsListening) { $ctx = $listener.GetContext(); $rel = $ctx.Request.Url.AbsolutePath.TrimStart('/'); if ([string]::IsNullOrEmpty($rel)) { $rel = 'index.html' }; $file = Join-Path (Get-Location) ($rel -replace '/', '\'); if (Test-Path $file -PathType Leaf) { $ext = [System.IO.Path]::GetExtension($file).ToLower(); $ctx.Response.ContentType = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }; $bytes = [System.IO.File]::ReadAllBytes($file); $ctx.Response.ContentLength64 = $bytes.Length; $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length) } else { $ctx.Response.StatusCode = 404 }; $ctx.Response.OutputStream.Close() }"
