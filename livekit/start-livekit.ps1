$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RootDir "backend\.env"
$BinDir = Join-Path $PSScriptRoot "bin"
$ExePath = Join-Path $BinDir "livekit-server.exe"
$BaseConfig = Join-Path $PSScriptRoot "livekit.yaml"
$RuntimeConfig = Join-Path $BinDir "livekit.runtime.yaml"

# Read LIVEKIT_API_KEY and LIVEKIT_API_SECRET from backend/.env if available
$ApiKey = "devkey"
$ApiSecret = "secret_dev_livekit_key_minimum_32_chars"

if (Test-Path $EnvFile) {
    foreach ($line in Get-Content $EnvFile) {
        if ($line -match '^\s*LIVEKIT_API_KEY=(.+)$') {
            $ApiKey = $Matches[1].Trim().Trim('"').Trim("'")
        }
        elseif ($line -match '^\s*LIVEKIT_API_SECRET=(.+)$') {
            $ApiSecret = $Matches[1].Trim().Trim('"').Trim("'")
        }
    }
}

# Prefer an existing livekit-server on PATH if installed globally
$GlobalExe = Get-Command livekit-server -ErrorAction SilentlyContinue
if ($GlobalExe) {
    $ExePath = $GlobalExe.Source
}
elseif (-not (Test-Path $ExePath)) {
    Write-Host "Installing open-source LiveKit Server (Apache-2.0, $0) for Windows..." -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
    $Release = Invoke-RestMethod -Uri "https://api.github.com/repos/livekit/livekit/releases/latest"
    $Asset = $Release.assets | Where-Object { $_.name -match 'windows_amd64\.zip$' } | Select-Object -First 1
    if (-not $Asset) {
        throw "Could not locate Windows amd64 release asset from livekit/livekit releases."
    }
    $ZipPath = Join-Path $BinDir "livekit-win.zip"
    Write-Host "Downloading $($Release.tag_name) -> $ZipPath"
    Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $ZipPath
    Expand-Archive -Path $ZipPath -DestinationPath $BinDir -Force
    Remove-Item -Force $ZipPath
}

if (-not (Test-Path $ExePath)) {
    throw "livekit-server.exe not found at $ExePath"
}

# Write runtime config without UTF-8 BOM (Go YAML rejects BOM) inside gitignored livekit/bin/
New-Item -ItemType Directory -Force -Path $BinDir | Out-Null
$BaseYaml = Get-Content $BaseConfig -Raw
$RuntimeYaml = "$BaseYaml`r`nkeys:`r`n  ${ApiKey}: ${ApiSecret}`r`n"
[System.IO.File]::WriteAllText($RuntimeConfig, $RuntimeYaml, (New-Object System.Text.UTF8Encoding($false)))

$env:LIVEKIT_KEYS = "${ApiKey}: ${ApiSecret}"
Write-Host "Starting Open-Source LiveKit Server on ws://localhost:7880 (key: $ApiKey)..." -ForegroundColor Green
& $ExePath --config $RuntimeConfig
