# Development only: link this checkout into the CEP extensions folder (a junction, nothing is copied).
#   powershell -ExecutionPolicy Bypass -File scripts\dev-link.ps1           link
#   powershell -ExecutionPolicy Bypass -File scripts\dev-link.ps1 -Remove   unlink
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$src  = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $env:APPDATA 'Adobe\CEP\extensions\MotionAgentDev'
if (Test-Path -LiteralPath $dest) {
    $item = Get-Item -LiteralPath $dest -Force
    if (-not ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw "$dest is a real folder, not a development link. Leaving it alone." }
    [IO.Directory]::Delete($dest)
}
if ($Remove) { Write-Host 'Development link removed.'; return }
New-Item -ItemType Junction -Path $dest -Target $src | Out-Null
Write-Host "Linked $dest -> $src"
