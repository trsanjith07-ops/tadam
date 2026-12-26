# Runs a project command without Docker, for example: scripts\local-python.ps1 -m backend.main
# psycopg's compiled driver can be blocked by Windows application control, so this uses its Python driver with PostgreSQL's own libpq.
$root = Split-Path $PSScriptRoot
$env:PATH = "$root\.local\pg\package\native\bin;$env:PATH"; $env:PSYCOPG_IMPL = 'python'
Set-Location $root
& "$root\.venv\Scripts\python.exe" @args
