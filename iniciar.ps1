$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$taskPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $taskPython)) {
    throw 'Crie o ambiente e instale as dependências seguindo o README antes de iniciar.'
}
if (-not (Test-Path -LiteralPath 'frontend\dist\index.html')) {
    throw 'Execute npm install e npm run build na pasta frontend antes de iniciar.'
}
Write-Host 'Aluno em Foco em http://127.0.0.1:8002. Use Ctrl+C para encerrar.'
& $taskPython -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8002
