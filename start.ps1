$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot

function Wait-Endpoint {
    param([string]$Name, [string]$Url, [int]$TimeoutSeconds = 180)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
            if ($response.StatusCode -eq 200) {
                Write-Host "[ok] $Name" -ForegroundColor Green
                return
            }
        } catch {
            Start-Sleep -Seconds 2
        }
    }
    throw "$Name nao respondeu em $TimeoutSeconds segundos ($Url)"
}

Write-Host 'Iniciando Orvalho...' -ForegroundColor Cyan

Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$root\catalog-service'; `$host.UI.RawUI.WindowTitle = 'Orvalho - catalog-service (Java)'; .\mvnw.cmd spring-boot:run"
Wait-Endpoint -Name 'catalog-service (Java) :8081' -Url 'http://localhost:8081/actuator/health'

Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$root\scheduling-service'; `$host.UI.RawUI.WindowTitle = 'Orvalho - scheduling-service (Go)'; go run ./cmd/api"
Wait-Endpoint -Name 'scheduling-service (Go) :8082' -Url 'http://localhost:8082/health'

Start-Process powershell -ArgumentList '-NoExit', '-Command', "Set-Location '$root\web'; `$host.UI.RawUI.WindowTitle = 'Orvalho - web (Node)'; node server.js"
Wait-Endpoint -Name 'web (Node) :5173' -Url 'http://localhost:5173/api/health'

$firefox = @(
    "$env:ProgramFiles\Mozilla Firefox\firefox.exe",
    "${env:ProgramFiles(x86)}\Mozilla Firefox\firefox.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($firefox) {
    Start-Process $firefox 'http://localhost:5173'
} else {
    Start-Process 'http://localhost:5173'
}

Write-Host 'Orvalho disponivel em http://localhost:5173' -ForegroundColor Cyan
