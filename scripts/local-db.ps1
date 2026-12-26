# Runs PostgreSQL 16 from .local\pg without Docker, on 127.0.0.1:5440. Usage: scripts\local-db.ps1 start|stop
param([ValidateSet('start','stop')][string]$Action = 'start')
$root = Split-Path $PSScriptRoot; $bin = "$root\.local\pg\package\native\bin"; $data = "$root\.local\pgdata"
if ($Action -eq 'stop') { & "$bin\pg_ctl.exe" -D $data stop -m fast; exit }
if (-not (Test-Path "$data\PG_VERSION")) {
  $pw = ((Get-Content "$root\.env") -match '^POSTGRES_PASSWORD=') -replace '^POSTGRES_PASSWORD=',''
  $f = New-TemporaryFile; [IO.File]::WriteAllText($f, $pw)
  & "$bin\initdb.exe" -D $data -U postgres --pwfile=$f -A scram-sha-256 -E UTF8 --locale=C; Remove-Item $f
}
& "$bin\postgres.exe" -D $data -p 5440 -c listen_addresses=127.0.0.1
