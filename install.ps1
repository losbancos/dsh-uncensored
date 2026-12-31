#!/usr/bin/env pwsh
<#
.SYNOPSIS
  One-line installer for dsh-uncensored (Windows / PowerShell).
.EXAMPLE
  irm https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.ps1 | iex
  # Or with flags:
  & ([scriptblock]::Create((irm https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.ps1))) -Only3Modes -EnglishUI -Profile desktop
#>
[CmdletBinding()]
param(
  [ValidateSet("desktop", "web")]
  [string]$Profile = "desktop",
  [switch]$Only3Modes,
  [switch]$EnglishUI,
  [switch]$WithPurge,
  [switch]$WithInject,
  [switch]$Restore,
  [string]$ReleaseUrl = "https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz"
)

$ErrorActionPreference = "Stop"

Write-Host "==> dsh-uncensored installer (profile: $Profile)" -ForegroundColor Cyan

if (-not (Get-Command dsh -ErrorAction SilentlyContinue)) {
  throw "DeepSeek Harness CLI ('dsh') not found in PATH. Install DeepSeek Harness first."
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js (>= 22.5) not found in PATH."
}

$dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME ".dsh" }
$profileDir = Join-Path (Join-Path $dshHome "profiles") $Profile
$pkgDir = Join-Path (Join-Path $profileDir "node_modules") "dsh-uncensored"

if ($Restore) {
  if (Test-Path (Join-Path $pkgDir "bin\dsh-uncensored.js")) {
    node (Join-Path $pkgDir "bin\dsh-uncensored.js") --restore --profile $Profile
  } else {
    Write-Host "dsh-uncensored is not installed in profile '$Profile'." -ForegroundColor Yellow
  }
  exit 0
}

Write-Host "==> Installing dsh-uncensored plugin into profile '$Profile'..." -ForegroundColor Green
dsh plugin --profile $Profile add $ReleaseUrl

if ($WithPurge) {
  Write-Host "==> Installing companion dsh-purge-community..." -ForegroundColor Green
  dsh plugin --profile $Profile add https://github.com/kingcharleslzy-ai/dsh-purge/releases/latest/download/dsh-purge-community.tgz
}
if ($WithInject) {
  Write-Host "==> Installing companion dsh-inject..." -ForegroundColor Green
  dsh plugin --profile $Profile add https://github.com/john-walks-slow/dsh-inject/releases/latest/download/dsh-inject.tgz
}

$cliArgs = @((Join-Path $pkgDir "bin\dsh-uncensored.js"), "--profile", $Profile)
if ($Only3Modes) { $cliArgs += "--only-3-modes" }
if ($EnglishUI)  { $cliArgs += "--english-ui" }
if (-not $Only3Modes -and -not $EnglishUI) { $cliArgs += "--status" }

node @cliArgs
Write-Host "`nDone! Restart DeepSeek Harness (Desktop tray -> Quit, or 'dsh web') to load all changes." -ForegroundColor Cyan
