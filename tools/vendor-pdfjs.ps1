$ErrorActionPreference = "Stop"

# Official Mozilla PDF.js generic distribution.
$Version = "6.5.438"
$Url = "https://github.com/mozilla/pdf.js/releases/download/v$Version/pdfjs-$Version-dist.zip"
$Root = Split-Path -Parent $PSScriptRoot
$Vendor = Join-Path $Root "vendor\pdfjs"
$TempZip = Join-Path $env:TEMP "pdfjs-$Version-dist.zip"
$TempDir = Join-Path $env:TEMP "pdfjs-$Version-dist"

Write-Host "Downloading official PDF.js v$Version distribution..."
Invoke-WebRequest -Uri $Url -OutFile $TempZip

if (Test-Path $TempDir) { Remove-Item $TempDir -Recurse -Force }
New-Item -ItemType Directory -Path $TempDir | Out-Null
Expand-Archive -Path $TempZip -DestinationPath $TempDir -Force

$Build = Get-ChildItem -Path $TempDir -Directory -Recurse |
    Where-Object { (Test-Path (Join-Path $_.FullName "pdf.mjs")) -and (Test-Path (Join-Path $_.FullName "pdf.worker.mjs")) } |
    Select-Object -First 1

if (-not $Build) {
    throw "The archive did not contain build/pdf.mjs and build/pdf.worker.mjs. No files were installed."
}

if (Test-Path $Vendor) { Remove-Item $Vendor -Recurse -Force }
New-Item -ItemType Directory -Path $Vendor | Out-Null
Copy-Item (Join-Path $Build.FullName "*") $Vendor -Recurse -Force

$License = Get-ChildItem -Path $TempDir -File -Filter "LICENSE" -Recurse | Select-Object -First 1
if ($License) { Copy-Item $License.FullName (Join-Path $Vendor "LICENSE") -Force }

$Required = @("pdf.mjs", "pdf.worker.mjs")
foreach ($File in $Required) {
    if (-not (Test-Path (Join-Path $Vendor $File))) {
        throw "Missing required file: $File"
    }
}

Write-Host "PDF.js v$Version installed locally at vendor\pdfjs."
Write-Host "The deployed PWA can now load PDF.js without a CDN, once the Poetry integration is enabled."
Write-Host "Review Mozilla's license and retain it in the distributed package."
