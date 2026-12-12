param(
    [int]$Port = 5174,
    [string]$TunnelUrl = "",
    [switch]$UseSavedTunnel,
    [switch]$CoreApiFlow,
    [string]$QuestionBankSeason = ""
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "_common.ps1")

function Resolve-RealPath {
    param([Parameter(Mandatory = $true)][string]$Path)
    $item = Get-Item -LiteralPath $Path -Force
    if ($item.LinkType -eq "Junction" -and $item.Target) {
        return [string]$item.Target[0]
    }
    return $item.FullName
}

function Normalize-Url {
    param([string]$Url)
    return $Url.Trim().TrimEnd("/")
}

function Check-Frontend {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$BaseUrl
    )

    $response = Invoke-WebRequest -UseBasicParsing -Uri $BaseUrl -TimeoutSec 20
    if ($response.StatusCode -lt 200 -or $response.StatusCode -ge 400) {
        throw "$Name frontend returned HTTP $($response.StatusCode)"
    }
    if ($response.Content -notmatch '<div id="root"></div>') {
        throw "$Name frontend HTML does not contain the React root."
    }
    if ($response.Content -notmatch "/assets/index-.*\.js") {
        throw "$Name frontend HTML does not reference the production JS bundle."
    }
    Write-Host "$Name frontend: HTTP $($response.StatusCode)" -ForegroundColor Green
}

function Check-Api {
    param(
        [Parameter(Mandatory = $true)][string]$Name,
        [Parameter(Mandatory = $true)][string]$BaseUrl
    )

    $health = Invoke-RestMethod -Uri "$BaseUrl/api/health" -TimeoutSec 20
    if ($health.status -ne "ok") {
        throw "$Name API health returned unexpected status: $($health | ConvertTo-Json -Compress)"
    }
    Write-Host "$Name API health: ok" -ForegroundColor Green
    Get-CheckQuestionBankSeason -BackendUrl $BaseUrl -QuestionBankSeason $QuestionBankSeason
}

$repoRoot = Resolve-RealPath (Join-Path $PSScriptRoot "..")
$tmpRoot = Join-Path $repoRoot "tmp"
$savedTunnelFile = Join-Path $tmpRoot "tunnel_url.txt"
$legacySavedTunnelFile = Join-Path $tmpRoot ("v2_" + "tunnel_url.txt")

$localUrl = Normalize-Url "http://127.0.0.1:$Port"
$targets = @(
    [pscustomobject]@{ Name = "Local"; Url = $localUrl }
)

if ($UseSavedTunnel) {
    if ((-not (Test-Path -LiteralPath $savedTunnelFile)) -and (Test-Path -LiteralPath $legacySavedTunnelFile)) {
        $savedTunnelFile = $legacySavedTunnelFile
    }
    if (-not (Test-Path -LiteralPath $savedTunnelFile)) {
        throw "No saved tunnel URL found at $savedTunnelFile. Run start_https_tunnel.ps1 first."
    }
    $TunnelUrl = Get-Content -LiteralPath $savedTunnelFile -Raw
}

if ($TunnelUrl) {
    $targets += [pscustomobject]@{ Name = "HTTPS tunnel"; Url = Normalize-Url $TunnelUrl }
}

Write-Host "Checking Examiner Victoria local preview..." -ForegroundColor Cyan
foreach ($target in $targets) {
    Write-Host ""
    Write-Host "$($target.Name): $($target.Url)" -ForegroundColor Cyan
    Check-Frontend -Name $target.Name -BaseUrl $target.Url
    $season = Check-Api -Name $target.Name -BaseUrl $target.Url
    if ($CoreApiFlow) {
        Test-CheckSessionFlow -BackendUrl $target.Url -Season $season
    }
}

Write-Host ""
Write-Host "Local preview check passed." -ForegroundColor Green

