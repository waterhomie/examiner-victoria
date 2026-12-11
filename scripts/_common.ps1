$ErrorActionPreference = "Stop"

function Resolve-ProjectPython {
    if ($env:PYTHON) {
        return $env:PYTHON
    }

    $bundledPython = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
    if (Test-Path -LiteralPath $bundledPython) {
        return $bundledPython
    }

    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if ($pythonCommand) {
        return $pythonCommand.Source
    }

    throw "Python was not found. Install Python 3.12+ or set `$env:PYTHON to python.exe."
}

function Resolve-ProjectPnpm {
    if ($env:PNPM) {
        return $env:PNPM
    }

    $pnpmCommand = Get-Command pnpm -ErrorAction SilentlyContinue
    if ($pnpmCommand) {
        $bundledNodeBin = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
        if ((Test-Path -LiteralPath $bundledNodeBin) -and ($pnpmCommand.Source -like "*codex-runtimes*")) {
            if (-not ($env:PATH -split ';' | Where-Object { $_ -eq $bundledNodeBin })) {
                $env:PATH = "$bundledNodeBin;$env:PATH"
            }
        }
        return $pnpmCommand.Source
    }

    $bundledNodeBin = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin"
    $bundledPnpm = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\bin\pnpm.cmd"
    if ((Test-Path -LiteralPath $bundledPnpm) -and (Test-Path -LiteralPath $bundledNodeBin)) {
        if (-not ($env:PATH -split ';' | Where-Object { $_ -eq $bundledNodeBin })) {
            $env:PATH = "$bundledNodeBin;$env:PATH"
        }
        return $bundledPnpm
    }

    throw "pnpm was not found. Install Node.js + pnpm, or set `$env:PNPM to pnpm.cmd."
}

function Add-ProjectPythonPath {
    param(
        [Parameter(Mandatory = $true)]
        [string]$RepoRoot
    )

    $parts = @()
    $localDeps = Join-Path $RepoRoot "tmp\backend_deps"
    $legacyLocalDeps = Join-Path $RepoRoot ("tmp\" + "v2_backend_deps")
    if (Test-Path -LiteralPath $localDeps) {
        $parts += $localDeps
    } elseif (Test-Path -LiteralPath $legacyLocalDeps) {
        $parts += $legacyLocalDeps
    }
    $parts += $RepoRoot

    if ($env:PYTHONPATH) {
        $existingParts = $env:PYTHONPATH -split ';' | Where-Object { $_ }
        foreach ($existingPart in $existingParts) {
            if (-not ($parts -contains $existingPart)) {
                $parts += $existingPart
            }
        }
    }

    $env:PYTHONPATH = $parts -join ';'
}

function Invoke-ProjectNative {
    param(
        [Parameter(Mandatory = $true)]
        [string]$FilePath,
        [Parameter(ValueFromRemainingArguments = $true)]
        [string[]]$Arguments
    )

    & $FilePath @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed with exit code ${LASTEXITCODE}: $FilePath $($Arguments -join ' ')"
    }
}

function Get-CheckQuestionBankSeason([string]$BackendUrl, [string]$QuestionBankSeason) {
    $options = Invoke-RestMethod -Uri "$BackendUrl/api/practice-options" -TimeoutSec 20
    $default = @($options.seasons | Where-Object { $_.id -eq $options.default_season })
    if (-not $options.default_season -or $default.Count -ne 1) {
        throw "Practice options must identify exactly one default season."
    }
    $season = $default[0]
    if ($QuestionBankSeason) {
        $selected = @($options.seasons | Where-Object { $_.id -eq $QuestionBankSeason })
        if ($selected.Count -ne 1) { throw "Unknown or ambiguous season: $QuestionBankSeason" }
        $season = $selected[0]
    }
    if (-not $season.part1_topics -or -not $season.cue_cards -or
        -not $season.part1_topics[0].name -or -not $season.cue_cards[0].title) {
        throw "Season '$($season.id)' has no selectable topic or cue card."
    }
    # The published collections can grow. Catch a partial import of either baseline.
    $minimums = @{ "2026-sep-dec" = @(30, 21); "may-aug" = @(30, 73) }
    $minimum = $minimums[$season.id]
    if ($minimum -and ($season.part1_topics.Count -lt $minimum[0] -or $season.cue_cards.Count -lt $minimum[1])) {
        throw "Season '$($season.id)' is missing published topics or cue cards."
    }
    $archive = @($options.seasons | Where-Object { $_.id -eq "may-aug" })
    $legacy = Invoke-RestMethod -Uri "$BackendUrl/api/question-bank" -TimeoutSec 20
    if ($archive.Count -ne 1 -or $legacy.part2_total_cards -ne $archive[0].cue_cards.Count -or $legacy.part3_reference_questions -lt 300) {
        throw "Archived question-bank metadata is incomplete or inconsistent."
    }
    Write-Host "Season $($season.id): $($season.part1_topics.Count) Part 1 topics and $($season.cue_cards.Count) cue cards" -ForegroundColor Green
    return $season
}

function New-CheckSession($BackendUrl, $Season, [bool]$Practice, [string]$Type) {
    $settings = @{
        question_bank_season = $Season.id
        practice_mode = $Practice
        practice_type = $Type
        answer_expansion_mode = $Practice
        voice_playback_enabled = $false
        part1_topic = $Season.part1_topics[0].name
        cue_card_title = $Season.cue_cards[0].title
    }
    $result = Invoke-RestMethod -Method Post -Uri "$BackendUrl/api/sessions" -ContentType "application/json; charset=utf-8" `
        -Body ([Text.Encoding]::UTF8.GetBytes(($settings | ConvertTo-Json -Compress))) -TimeoutSec 20
    if ($result.session.question_bank_season -ne $Season.id -or
        $result.session.part1_topic -ne $settings.part1_topic -or $result.session.cue_card.title -ne $settings.cue_card_title) {
        throw "Session did not use the selected season, topic and cue card."
    }
    return $result.session
}

function Test-CheckSessionFlow([string]$BackendUrl, $Season) {
    $practice = New-CheckSession $BackendUrl $Season $true "part1"
    if ($practice.phase -ne "part1") { throw "Part 1 Practice must start with its first question." }
    $mock = New-CheckSession $BackendUrl $Season $false "full"
    if ($mock.phase -ne "identity") { throw "A full Mock must start with the identity check." }
    $answerBody = @{
        session = $mock
        answer = "You can call me Alex."
        source = "text"
        duration = $null
    } | ConvertTo-Json -Depth 30 -Compress
    $answerResponse = Invoke-RestMethod `
        -Method Post `
        -Uri "$BackendUrl/api/answer" `
        -ContentType "application/json" `
        -Body $answerBody `
        -TimeoutSec 20
    if ($answerResponse.session.phase -ne "part1") {
        throw "Answer smoke test did not advance to Part 1."
    }
    Write-Host "Verified Part 1 Practice and full Mock (identity -> Part 1)" -ForegroundColor Green
}
