param(
    [Parameter(Mandatory = $true)]
    [string]$BackendUrl,
    [Parameter(Mandatory = $true)]
    [string]$FrontendUrl,
    [string]$AdminToken = "",
    [string]$QuestionBankSeason = ""
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "_common.ps1")

function Normalize-Url {
    param([string]$Url)
    return $Url.Trim().TrimEnd("/")
}

$backend = Normalize-Url $BackendUrl
$frontend = Normalize-Url $FrontendUrl

Write-Host "Checking Examiner Victoria deployment..." -ForegroundColor Cyan
Write-Host "Backend:  $backend"
Write-Host "Frontend: $frontend"

$health = Invoke-RestMethod -Uri "$backend/api/health" -TimeoutSec 20
if ($health.status -ne "ok") {
    throw "Backend health check returned unexpected status: $($health | ConvertTo-Json -Compress)"
}
Write-Host "Backend health: ok" -ForegroundColor Green
$diagnostics = Invoke-RestMethod -Uri "$backend/api/diagnostics/runtime" -TimeoutSec 20
if ($diagnostics.status -ne "ok" -or -not $diagnostics.frontend_available) {
    throw "The deployed backend cannot serve the frontend build."
}

$corsHeaders = @{
    Origin = $frontend
    "Access-Control-Request-Method" = "POST"
}
$corsResponse = Invoke-WebRequest `
    -UseBasicParsing `
    -Method Options `
    -Uri "$backend/api/sessions" `
    -Headers $corsHeaders `
    -TimeoutSec 20
$allowedOrigin = $corsResponse.Headers["Access-Control-Allow-Origin"]
if (-not $allowedOrigin) {
    throw "Backend CORS preflight did not return Access-Control-Allow-Origin."
}
if (($allowedOrigin -ne "*") -and ($allowedOrigin -ne $frontend)) {
    throw "Backend CORS allows '$allowedOrigin', expected '$frontend' or '*'."
}
if ($allowedOrigin -eq "*") {
    Write-Host "CORS preflight: wildcard '*' (acceptable for smoke test, restrict before public launch)" -ForegroundColor Yellow
} else {
    Write-Host "CORS preflight: $allowedOrigin" -ForegroundColor Green
}

$season = Get-CheckQuestionBankSeason -BackendUrl $backend -QuestionBankSeason $QuestionBankSeason

Invoke-RestMethod `
    -Method Post `
    -Uri "$backend/api/telemetry" `
    -ContentType "application/json" `
    -Body '{"event":"deployment-check","details":{"durationMs":1,"text":"must not be stored"}}' `
    -TimeoutSec 20 | Out-Null

$blockedTelemetryStatus = $null
try {
    Invoke-WebRequest -UseBasicParsing -Uri "$backend/api/telemetry/summary" -TimeoutSec 20 | Out-Null
    throw "Telemetry summary unexpectedly allowed access without ADMIN_TOKEN."
} catch {
    if ($_.Exception.Response) {
        $blockedTelemetryStatus = [int]$_.Exception.Response.StatusCode
    } else {
        throw
    }
}
if ($blockedTelemetryStatus -ne 403) {
    throw "Telemetry summary should return 403 without token, got HTTP $blockedTelemetryStatus."
}
Write-Host "Telemetry summary: protected without token" -ForegroundColor Green

if ($AdminToken) {
    $telemetrySummary = Invoke-RestMethod `
        -Uri "$backend/api/telemetry/summary" `
        -Headers @{ "X-Admin-Token" = $AdminToken } `
        -TimeoutSec 20
    if ($telemetrySummary.total_events -lt 1) {
        throw "Telemetry summary did not include the deployment-check event."
    }
    Write-Host "Telemetry summary: accessible with admin token, total events $($telemetrySummary.total_events)" -ForegroundColor Green
} else {
    Write-Host "Telemetry summary token check skipped. Pass -AdminToken to verify the protected summary payload." -ForegroundColor Yellow
}

Test-CheckSessionFlow -BackendUrl $backend -Season $season

$frontendResponse = Invoke-WebRequest -UseBasicParsing -Uri $frontend -TimeoutSec 20
if ($frontendResponse.StatusCode -lt 200 -or $frontendResponse.StatusCode -ge 400) {
    throw "Frontend returned HTTP $($frontendResponse.StatusCode)"
}
if ($frontendResponse.Content -notmatch "<title>Say It Again[^<]*</title>") {
    throw "Frontend HTML is missing the Say It Again title."
}
Write-Host "Frontend status: HTTP $($frontendResponse.StatusCode)" -ForegroundColor Green

Write-Host "Deployment smoke check passed." -ForegroundColor Green
