# SPDX-License-Identifier: GPL-3.0-only
# Copyright (C) 2023-2026 Oleksandr Molodchyk

param([Parameter(Mandatory)][ValidatePattern('^\d+\.\d+\.\d+(\.\d+)?$')][string]$Version)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$dist = Join-Path $root 'dist'
$release = Join-Path $root 'release'
$archive = Join-Path $release 'archive'
$target = Join-Path $release "youtube-mix-blocker-chrome-$Version.zip"

function Assert-PlainPath([string]$Path) {
    $item = Get-Item -LiteralPath $Path
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked path: $Path" }
}
Assert-PlainPath $dist
$manifest = Get-Content -LiteralPath (Join-Path $dist 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.version -cne $Version -or $manifest.name -cne '__MSG_appName__') { throw 'Unexpected build.' }
foreach ($folder in @($release, $archive)) {
    if (!(Test-Path -LiteralPath $folder)) { New-Item -Path $folder -ItemType Directory | Out-Null }
    Assert-PlainPath $folder
}

# Fix entry order, separators and modification times so a repeat build reuses its ZIP.
$files = @{}
foreach ($item in Get-ChildItem -LiteralPath $dist -Recurse -Force) {
    Assert-PlainPath $item.FullName
    if ($item.PSIsContainer) { continue }
    $key = $item.FullName.Substring($dist.Length + 1).Replace('\', '/')
    $files.Add($key, $item.FullName)
}
[string[]]$names = $files.Keys
[Array]::Sort($names, [StringComparer]::Ordinal)
$buffer = [IO.MemoryStream]::new()
$writer = [IO.Compression.ZipArchive]::new($buffer, 'Create', $true)
try {
    foreach ($key in $names) {
        $entry = $writer.CreateEntry($key, [IO.Compression.CompressionLevel]::Optimal)
        $entry.LastWriteTime = [DateTimeOffset]::new(2000, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
        $stream = $entry.Open()
        try {
            $bytes = [IO.File]::ReadAllBytes($files[$key])
            $stream.Write($bytes, 0, $bytes.Length)
        } finally { $stream.Dispose() }
    }
} finally { $writer.Dispose() }

$buffer.Position = 0
$reader = [IO.Compression.ZipArchive]::new($buffer, 'Read', $true)
try {
    if ($reader.Entries.Count -ne $files.Count) { throw 'ZIP entry count changed.' }
    foreach ($entry in $reader.Entries) {
        $stream = $entry.Open()
        try { $inside = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash }
        finally { $stream.Dispose() }
        $outside = (Get-FileHash -LiteralPath $files[$entry.FullName] -Algorithm SHA256).Hash
        if ($inside -cne $outside) { throw "ZIP mismatch: $($entry.FullName)" }
    }
} finally { $reader.Dispose() }
$buffer.Position = 0
$digest = (Get-FileHash -InputStream $buffer -Algorithm SHA256).Hash

# Rotate only recognized Chrome artifacts. Never delete or overwrite a package.
$plans = @()
foreach ($item in Get-ChildItem -LiteralPath $release -File) {
    if ($item.Name -cnotmatch '^youtube-mix-blocker-chrome-(\d+\.\d+\.\d+(?:\.\d+)?)\.zip$') { continue }
    $prior = $Matches[1]
    Assert-PlainPath $item.FullName
    $hash = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash
    if ($item.FullName -eq $target -and $hash -ceq $digest) { continue }
    $zip = [IO.Compression.ZipFile]::OpenRead($item.FullName)
    try {
        $text = [IO.StreamReader]::new($zip.GetEntry('manifest.json').Open())
        try { $old = $text.ReadToEnd() | ConvertFrom-Json } finally { $text.Dispose() }
        if ($old.name -cne $manifest.name -or $old.version -cne $prior -or
            $old.background.service_worker -cne 'background.js' -or
            $old.host_permissions -cnotcontains 'https://www.youtube.com/*') {
            throw 'Unexpected prior package.'
        }
        $catalog = [IO.StreamReader]::new($zip.GetEntry('_locales/en/messages.json').Open())
        try { $english = $catalog.ReadToEnd() | ConvertFrom-Json } finally { $catalog.Dispose() }
        if ($english.appName.message -cne 'YouTube Mix Blocker') { throw 'Unrecognized extension.' }
    } finally { $zip.Dispose() }
    $destination = Join-Path $archive $item.Name
    if ($prior -eq $Version -or (Test-Path -LiteralPath $destination)) {
        $destination = Join-Path $archive ($item.BaseName + '-' + $hash + '.zip')
    }
    if (Test-Path -LiteralPath $destination) { throw "Archive already exists: $destination" }
    $plans += [pscustomobject]@{Source=$item.FullName; Destination=$destination; Hash=$hash}
}
foreach ($plan in $plans) {
    Assert-PlainPath $plan.Source
    if ((Get-FileHash -LiteralPath $plan.Source).Hash -cne $plan.Hash) { throw 'Prior ZIP changed.' }
    Move-Item -LiteralPath $plan.Source -Destination $plan.Destination
    if ((Get-FileHash -LiteralPath $plan.Destination).Hash -cne $plan.Hash) { throw 'Archive hash changed.' }
}
if (!(Test-Path -LiteralPath $target)) {
    $file = [IO.File]::Open($target, 'CreateNew', 'Write', 'None')
    try { $buffer.Position = 0; $buffer.CopyTo($file) } finally { $file.Dispose() }
}
$buffer.Dispose()
if ((Get-FileHash -LiteralPath $target).Hash -cne $digest) { throw 'Package hash changed.' }
Write-Output "Verified $($files.Count) files in $target ($digest)"
