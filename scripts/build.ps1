param(
  [string]$Version = ''
)

$ErrorActionPreference = 'Stop'

$root = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$manifestPath = Join-Path $root 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $Version) { $Version = [string]$manifest.version }
if ($Version -notmatch '^\d+\.\d+\.\d+$') {
  throw "Version must contain only digits and dots, for example 1.2.0. Got: $Version"
}

$dist = [System.IO.Path]::GetFullPath((Join-Path $root 'dist'))
if (-not (Test-Path -LiteralPath $dist)) {
  New-Item -ItemType Directory -Path $dist -Force | Out-Null
}
$zipPath = Join-Path $dist ("sound-speed-control-for-youtube-v{0}.zip" -f $Version)

# Stage the extension in a temporary directory outside the repository. Only the
# final ZIP is kept in dist/, so the project never contains a second unpacked
# copy of itself. The root folder already is the unpacked extension.
$stagingRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("sound-speed-control-for-youtube-build-" + [guid]::NewGuid().ToString('N'))
$appDir = Join-Path $stagingRoot 'sound-speed-control-for-youtube'
try {
  New-Item -ItemType Directory -Path $appDir -Force | Out-Null

  $files = @('manifest.json', 'background.js', 'bridge.js', 'README.md', 'README.ru.md', 'INSTALL.md', 'INSTALL.ru.md', 'PRIVACY.md', 'PRIVACY.ru.md', 'THIRD_PARTY_NOTICES.md')
  foreach ($file in $files) {
    $source = Join-Path $root $file
    if (-not (Test-Path -LiteralPath $source)) { throw "Missing file: $source" }
    Copy-Item -LiteralPath $source -Destination (Join-Path $appDir $file)
  }

  $directories = @('shared', 'page', 'popup', 'icons', 'docs')
  foreach ($directory in $directories) {
    $source = Join-Path $root $directory
    if (-not (Test-Path -LiteralPath $source)) { throw "Missing directory: $source" }
    Copy-Item -LiteralPath $source -Destination (Join-Path $appDir $directory) -Recurse
  }

  if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
  Compress-Archive -LiteralPath $appDir -DestinationPath $zipPath -CompressionLevel Optimal
  Write-Host ("Built release archive: {0}" -f $zipPath)
  Write-Host "The source repository itself is already a loadable unpacked extension; dist/ contains only this ZIP."
} finally {
  if (Test-Path -LiteralPath $stagingRoot) {
    Remove-Item -LiteralPath $stagingRoot -Recurse -Force
  }
}
