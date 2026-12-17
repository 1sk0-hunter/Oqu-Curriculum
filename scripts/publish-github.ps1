param(
    [string]$RepoName = "oqupulse-curriculum",
    [string]$Visibility = "public"
)

$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "=== Публикация репозитория $RepoName в GitHub (аккаунт 1sk0-hunter) ===" -ForegroundColor Cyan

if (Get-Command gh -ErrorAction SilentlyContinue) {
    Write-Host "Найден GitHub CLI (gh). Создаём репозиторий и пушим ветку main..." -ForegroundColor Green
    gh repo create $RepoName --$Visibility --source=. --remote=origin --push --description "OquPulse: Data-Driven Curriculum Copilot (EdTech Hackathon KZ Case 02)"
} else {
    $remoteUrl = "https://github.com/1sk0-hunter/$RepoName.git"
    $existing = git remote
    if ($existing -notcontains "origin") {
        git remote add origin $remoteUrl
        Write-Host "Добавлен remote origin -> $remoteUrl" -ForegroundColor Yellow
    }
    Write-Host "Открываю страницу создания репозитория в браузере..." -ForegroundColor Yellow
    Start-Process "https://github.com/new?name=$RepoName&description=OquPulse+-+Data-Driven+Curriculum+Copilot+(EdTech+Hackathon+KZ+Case+02)"
    Write-Host ""
    Write-Host "Нажми 'Create repository' в открывшемся окне GitHub (БЕЗ галочки Add README), затем выполни:" -ForegroundColor Green
    Write-Host "git push -u origin main" -ForegroundColor White
}
