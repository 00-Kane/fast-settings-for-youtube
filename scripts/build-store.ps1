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
$zipPath = Join-Path $dist ("fast-settings-for-youtube-v{0}-store.zip" -f $Version)

# Chrome Web Store expects manifest.json at the root of the uploaded ZIP. The
# regular release archive keeps everything inside a fast-settings-for-youtube/ folder
# for manual unpacked installation; this archive is deliberately flat.
$stagingRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("fast-settings-for-youtube-store-" + [guid]::NewGuid().ToString('N'))
try {
  New-Item -ItemType Directory -Path $stagingRoot -Force | Out-Null

  $files = @('manifest.json', 'background.js', 'bridge.js', 'THIRD_PARTY_NOTICES.md')
  foreach ($file in $files) {
    $source = Join-Path $root $file
    if (-not (Test-Path -LiteralPath $source)) { throw "Missing file: $source" }
    Copy-Item -LiteralPath $source -Destination (Join-Path $stagingRoot $file)
  }

  $directories = @('_locales', 'shared', 'page', 'popup', 'icons')
  foreach ($directory in $directories) {
    $source = Join-Path $root $directory
    if (-not (Test-Path -LiteralPath $source)) { throw "Missing directory: $source" }
    Copy-Item -LiteralPath $source -Destination (Join-Path $stagingRoot $directory) -Recurse
  }

  if (Test-Path -LiteralPath $zipPath) { Remove-Item -LiteralPath $zipPath -Force }
  Compress-Archive -Path (Join-Path $stagingRoot '*') -DestinationPath $zipPath -CompressionLevel Optimal

  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $archive = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
  try {
    $entries = @($archive.Entries | ForEach-Object { $_.FullName })
    foreach ($locale in @('en','ru','es','fr','de','zh_CN','ar')) {
      if ($entries -notcontains "_locales/$locale/messages.json") {
        throw "Missing Chrome Web Store locale: $locale"
      }
    }
    if ($entries -notcontains 'manifest.json') {
      throw "Store archive validation failed: manifest.json is not at the ZIP root."
    }
    if ($entries | Where-Object { $_ -match '^(tests/|node_modules/|store/|docs/|README|PRIVACY|INSTALL)' }) {
      throw "Store archive validation failed: development, documentation or store assets were included."
    }
  } finally {
    $archive.Dispose()
  }

  Write-Host ("Built Chrome Web Store archive: {0}" -f $zipPath)
  Write-Host "Validated: manifest.json is at the ZIP root; runtime files and third-party notice only."
} finally {
  if (Test-Path -LiteralPath $stagingRoot) {
    Remove-Item -LiteralPath $stagingRoot -Recurse -Force
  }
}
