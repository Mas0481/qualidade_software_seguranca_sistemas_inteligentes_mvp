$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Instale e abra o Docker Desktop com containers Linux. Depois execute este script novamente.'
}
docker info | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'O Docker não está pronto. Abra o Docker Desktop e aguarde a inicialização.' }
docker compose up --build -d --wait --wait-timeout 180
if ($LASTEXITCODE -ne 0) { throw 'Não foi possível iniciar. Consulte: docker compose logs app' }
docker compose ps
Write-Host 'Aplicação pronta. Porta padrão: http://127.0.0.1:8003 (ou ALUNO_PORT configurada).'
