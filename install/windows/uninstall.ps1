<#  Removes Motion Agent for the current user. Conversations and presets stay unless you choose to delete them.
    -Quiet  no windows     -RemoveData  also delete conversations, presets, settings files and the saved API key  #>
param([switch]$Quiet, [switch]$RemoveData, [string]$Target = (Join-Path $env:APPDATA 'Adobe\CEP\extensions'), [string]$RegistryRoot = 'HKCU:\Software', [string]$DataRoot = (Join-Path $env:APPDATA 'Motion Agent'))
$ErrorActionPreference = 'Stop'
$id = 'com.motionagent.panel'; $dest = Join-Path $Target $id
$ar = (Get-UICulture).TwoLetterISOLanguageName -eq 'ar'
function Text($en, $arabic) { if ($ar) { $arabic } else { $en } }
function Show-Message($text, $buttons = 'OK', $icon = 'Information') {
    if ($Quiet) { Write-Host $text; return 'None' }
    Add-Type -AssemblyName System.Windows.Forms
    $options = if ($ar) { [System.Windows.Forms.MessageBoxOptions]'RightAlign, RtlReading' } else { [System.Windows.Forms.MessageBoxOptions]0 }
    [string][System.Windows.Forms.MessageBox]::Show($text, 'Motion Agent', $buttons, $icon, 'Button2', $options)
}
try {
    if (-not $Quiet) {
        $a = Show-Message (Text "Remove Motion Agent?`n`nYour After Effects projects are not touched." "هل تريد إزالة Motion Agent؟`n`nلن تُمس مشاريع After Effects.") 'OKCancel' 'Question'
        if ($a -ne 'OK') { exit 2 }
        $RemoveData = (Show-Message (Text 'Also delete your saved chats, presets and API key from this computer? This cannot be undone.' 'هل تريد أيضًا حذف محادثاتك وإعداداتك المحفوظة ومفتاح API من هذا الجهاز؟ لا يمكن التراجع عن ذلك.') 'YesNo' 'Warning') -eq 'Yes'
    }
    if (Test-Path -LiteralPath $dest) {
        $m = Join-Path $dest 'CSXS\manifest.xml'
        if (-not ((Test-Path -LiteralPath $m) -and ((Get-Content -LiteralPath $m -Raw) -match [regex]::Escape($id)))) { throw "$dest is not Motion Agent. Nothing was removed." }
        try { Remove-Item -LiteralPath $dest -Recurse -Force } catch { throw (Text 'The panel is in use. Close After Effects and try again.' 'اللوحة قيد الاستخدام. أغلق After Effects ثم حاول مرة أخرى.') }
    }
    $stateFile = Join-Path $DataRoot 'install.json'
    if (Test-Path -LiteralPath $stateFile) {
        $state = Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json
        foreach ($v in @($state.debugModeSet)) { if ($v) { $key = "$RegistryRoot\Adobe\CSXS.$v"; if (Test-Path $key) { Remove-ItemProperty -Path $key -Name PlayerDebugMode -ErrorAction SilentlyContinue } } }
        Remove-Item -LiteralPath $stateFile -Force
    }
    $u = "$RegistryRoot\Microsoft\Windows\CurrentVersion\Uninstall\MotionAgent"; if (Test-Path $u) { Remove-Item -Path $u -Recurse -Force }
    # Only the files and folders the panel itself creates; anything else in the folder stays.
    $own = @('uninstall.ps1'); if ($RemoveData) { $own += 'conversations', 'secrets.json', 'favorites.json', 'recents.json', 'presets.json', 'prompts.json', 'license.json', 'errors.log', 'errors.log.old' }
    foreach ($n in $own) { $p = Join-Path $DataRoot $n; if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force } }
    if ((Test-Path -LiteralPath $DataRoot) -and -not (Get-ChildItem -LiteralPath $DataRoot -Force)) { Remove-Item -LiteralPath $DataRoot }
    [void](Show-Message (Text 'Motion Agent was removed.' 'تمت إزالة Motion Agent.'))
} catch { [void](Show-Message $_.Exception.Message 'OK' 'Error'); exit 1 }
