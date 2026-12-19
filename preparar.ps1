$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$taskTools = Join-Path $PSScriptRoot '.tools'
$taskUv = Join-Path $taskTools 'uv.exe'
New-Item -ItemType Directory -Path $taskTools -Force | Out-Null
if (-not (Test-Path -LiteralPath $taskUv)) {
    Write-Host 'Baixando uv para preparar o Python do projeto...'
    $taskArchive = Join-Path $taskTools 'uv.zip'
    Invoke-WebRequest -Uri 'https://github.com/astral-sh/uv/releases/download/0.13.13/uv-x86_64-pc-windows-msvc.zip' -OutFile $taskArchive
    Expand-Archive -LiteralPath $taskArchive -DestinationPath $taskTools -Force
}
$env:UV_PYTHON_INSTALL_DIR = Join-Path $PSScriptRoot '.python'
$env:UV_CACHE_DIR = Join-Path $taskTools 'cache'
$taskPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $taskPython)) {
    & $taskUv venv --python 3.12 (Join-Path $PSScriptRoot '.venv')
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao preparar o ambiente Python.' }
}
& $taskUv pip install --python $taskPython -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências Python.' }
npm --prefix frontend ci
if ($LASTEXITCODE -ne 0) { throw 'Falha ao instalar dependências React. Verifique o Node.js.' }
npm --prefix frontend run build
if ($LASTEXITCODE -ne 0) { throw 'Falha no build do frontend.' }
& $taskPython -m pytest -q --junitxml=reports/test-results.xml
$taskTestsExitCode = $LASTEXITCODE
& $taskPython backend/test_report.py reports/test-results.xml reports/test-report.json
if ($LASTEXITCODE -ne 0) { throw 'Falha ao gerar o relatório de testes.' }
if ($taskTestsExitCode -ne 0) { throw 'Os testes reprovaram esta versão.' }
Write-Host 'Preparação concluída. Execute .\iniciar.ps1 para abrir a aplicação.'
