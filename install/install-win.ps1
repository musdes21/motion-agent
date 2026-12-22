# Motion Agent installer for Windows.
# Copies the panel into the user's CEP extensions folder and lets After Effects load unsigned panels
# (PlayerDebugMode = 1 for CSXS 9 to 12). Run it from PowerShell:  powershell -ExecutionPolicy Bypass -File install\install-win.ps1
$ErrorActionPreference = 'Stop'

$src  = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $env:APPDATA 'Adobe\CEP\extensions\MotionAgent'

Write-Host "Installing Motion Agent to $dest"
if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
New-Item -ItemType Directory -Force $dest | Out-Null

foreach ($item in @('CSXS', 'css', 'js', 'jsx', 'node', 'prompts', 'skills', 'index.html', '.debug')) {
    $from = Join-Path $src $item
    if (Test-Path $from) { Copy-Item -Recurse -Force $from $dest }
}

# Unsigned panels need PlayerDebugMode. Create a key only when it is missing, so existing values are kept.
foreach ($v in 9..12) {
    $key = "HKCU:\Software\Adobe\CSXS.$v"
    if (-not (Test-Path $key)) { New-Item -Path $key | Out-Null }
    Set-ItemProperty -Path $key -Name 'PlayerDebugMode' -Value '1' -Type String
}

Write-Host ''
Write-Host 'Done. Restart After Effects, then open Window > Extensions > Motion Agent.'
Write-Host 'The panel uses Claude Code: if you have not signed in yet, run "claude" once in a terminal and type /login.'
