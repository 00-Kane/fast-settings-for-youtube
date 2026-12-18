param(
  [string]$Version = ''
)

$ErrorActionPreference = 'Stop'

$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$manifestPath = Join-Path $root 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $Version) { $Version = [string]$manifest.version }

$dist = Join-Path $root 'dist'
$appDir = Join-Path $dist 'youtube-audio-switch'
$distFull = [System.IO.Path]::GetFullPath($dist)
$appFull = [System.IO.Path]::GetFullPath($appDir)
if (-not $appFull.StartsWith($distFull, [System.StringComparison]::OrdinalIgnoreCase)) {
  throw "Refusing to use an unexpected output directory: $appFull"
}

if (Test-Path -LiteralPath $appFull) {
  Remove-Item -LiteralPath $appFull -Recurse -Force
}
New-Item -ItemType Directory -Path $appFull -Force | Out-Null

$files = @('manifest.json', 'background.js', 'bridge.js', 'README.md')
foreach ($file in $files) {
  $source = Join-Path $root $file
  if (-not (Test-Path -LiteralPath $source)) { throw "Missing file: $source" }
  Copy-Item -LiteralPath $source -Destination (Join-Path $appFull $file)
}

$directories = @('shared', 'page', 'popup', 'icons', 'docs')
foreach ($directory in $directories) {
  $source = Join-Path $root $directory
  if (-not (Test-Path -LiteralPath $source)) { throw "Missing directory: $source" }
  Copy-Item -LiteralPath $source -Destination (Join-Path $appFull $directory) -Recurse
}

$zipPath = Join-Path $dist ("youtube-audio-switch-v{0}.zip" -f $Version)
if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
Compress-Archive -LiteralPath $appFull -DestinationPath $zipPath -CompressionLevel Optimal

Write-Host ("Built folder: {0}" -f $appFull)
Write-Host ("Built archive: {0}" -f $zipPath)
