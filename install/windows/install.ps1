<#  Motion Agent installer for Windows. Installs for the current user only; no administrator rights.
    -Quiet          no windows; fails instead of asking
    -AllowUnsigned  with -Quiet: agree to turn on Adobe's PlayerDebugMode when this copy has no signature
    -Cep            CEP versions that get the setting: 9 to 12 by default; After Effects 2026 uses 12
    -Target, -RegistryRoot, -DataRoot  other places, used by the tests  #>
param([switch]$Quiet, [switch]$AllowUnsigned, [string]$Cep = '9,10,11,12', [string]$Target = (Join-Path $env:APPDATA 'Adobe\CEP\extensions'), [string]$RegistryRoot = 'HKCU:\Software', [string]$DataRoot = (Join-Path $env:APPDATA 'Motion Agent'))
$ErrorActionPreference = 'Stop'
$id = 'com.motionagent.panel'
$payload = Join-Path $PSScriptRoot $id
$dest = Join-Path $Target $id
$ar = (Get-UICulture).TwoLetterISOLanguageName -eq 'ar'
function Text($en, $arabic) { if ($ar) { $arabic } else { $en } }
function Show-Message($text, $buttons = 'OK', $icon = 'Information') {
    if ($Quiet) { Write-Host $text; return 'None' }
    Add-Type -AssemblyName System.Windows.Forms
    $options = if ($ar) { [System.Windows.Forms.MessageBoxOptions]'RightAlign, RtlReading' } else { [System.Windows.Forms.MessageBoxOptions]0 }
    [string][System.Windows.Forms.MessageBox]::Show($text, 'Motion Agent', $buttons, $icon, 'Button1', $options)
}
# A folder counts as ours only when its manifest carries our id.
function Test-Ours($folder) { $m = Join-Path $folder 'CSXS\manifest.xml'; (Test-Path -LiteralPath $m) -and ((Get-Content -LiteralPath $m -Raw) -match [regex]::Escape("ExtensionBundleId=`"$id`"")) }
$backup = $null
try {
    if (-not (Test-Ours $payload)) { throw (Text 'The package is incomplete. Extract the whole zip file first, then run Install.' 'الحزمة ناقصة. فك ضغط الملف كاملًا أولًا، ثم شغّل Install.') }
    $signed = Test-Path -LiteralPath (Join-Path $payload 'META-INF\signatures.xml')
    if (-not $signed) {
        if ($Quiet) { if (-not $AllowUnsigned) { throw 'This copy is not signed. Run again with -AllowUnsigned to let After Effects load unsigned panels.' } }
        elseif ((Show-Message (Text "This is a test copy without a digital signature.`n`nAfter Effects opens it only when Adobe's PlayerDebugMode setting is on. The setting applies to every Adobe panel of this user, signed or not. Uninstalling puts it back.`n`nTurn it on and install?" "هذه نسخة تجريبية بلا توقيع رقمي.`n`nلا يفتحها After Effects إلا بعد تفعيل إعداد PlayerDebugMode من Adobe. ينطبق الإعداد على كل لوحات Adobe لهذا المستخدم، الموقّعة وغير الموقّعة. إزالة التثبيت تعيده كما كان.`n`nهل تريد تفعيله والمتابعة؟") 'YesNo' 'Warning') -ne 'Yes') { exit 2 }
    }
    New-Item -ItemType Directory -Force -Path $Target | Out-Null
    if (Test-Path -LiteralPath $dest) {
        if (-not (Test-Ours $dest)) { throw "$dest holds something else. Nothing was changed." }
        $backup = "$dest.previous-" + [DateTime]::Now.ToString('yyyyMMddHHmmss')
        try { Move-Item -LiteralPath $dest -Destination $backup } catch { $backup = $null; throw (Text 'The panel is in use. Close After Effects, then run Install again.' 'اللوحة قيد الاستخدام. أغلق After Effects ثم شغّل Install مرة أخرى.') }
    }
    Copy-Item -LiteralPath $payload -Destination $dest -Recurse
    Get-ChildItem -LiteralPath $dest -Recurse -File | Unblock-File
    $want = (Get-ChildItem -LiteralPath $payload -Recurse -File).Count; $got = (Get-ChildItem -LiteralPath $dest -Recurse -File).Count
    if ($want -ne $got) { throw "Only $got of $want files were copied." }
    # Version 0.1 used another folder name with the same id; two copies would clash.
    $old = Join-Path $Target 'MotionAgent'
    if ((Test-Path -LiteralPath $old) -and (Test-Ours $old) -and -not ((Get-Item -LiteralPath $old).Attributes -band [IO.FileAttributes]::ReparsePoint)) { Remove-Item -LiteralPath $old -Recurse -Force }

    # Remember which settings this installer changed, so that only those are put back later.
    $stateFile = Join-Path $DataRoot 'install.json'; $changed = @()
    if (Test-Path -LiteralPath $stateFile) { try { $changed = @((Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json).debugModeSet) } catch { $changed = @() } }
    if (-not $signed) {
        foreach ($v in ($Cep -split ',' | ForEach-Object { [int]$_ })) {
            $key = "$RegistryRoot\Adobe\CSXS.$v"
            if (-not (Test-Path $key)) { New-Item -Path $key -Force | Out-Null }
            if ((Get-ItemProperty -Path $key -ErrorAction SilentlyContinue).PlayerDebugMode -ne '1') { Set-ItemProperty -Path $key -Name PlayerDebugMode -Value '1' -Type String; $changed += $v }
        }
    }
    New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
    $version = (Get-Content -LiteralPath (Join-Path $dest 'config\product.json') -Raw | ConvertFrom-Json).version
    @{ version = $version; debugModeSet = @($changed | Where-Object { $_ } | Select-Object -Unique) } | ConvertTo-Json | Out-File -LiteralPath $stateFile -Encoding utf8
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'uninstall.ps1') -Destination (Join-Path $DataRoot 'uninstall.ps1') -Force
    $u = "$RegistryRoot\Microsoft\Windows\CurrentVersion\Uninstall\MotionAgent"
    New-Item -Path $u -Force | Out-Null
    $cmd = 'powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -WindowStyle Hidden -File "' + (Join-Path $DataRoot 'uninstall.ps1') + '"'
    foreach ($p in @{ DisplayName = 'Motion Agent for After Effects'; DisplayVersion = $version; Publisher = 'Motion Agent'; InstallLocation = $dest; UninstallString = $cmd }.GetEnumerator()) { Set-ItemProperty -Path $u -Name $p.Key -Value $p.Value }
    foreach ($n in 'NoModify', 'NoRepair') { Set-ItemProperty -Path $u -Name $n -Value 1 -Type DWord }
    if ($backup) { Remove-Item -LiteralPath $backup -Recurse -Force }
    [void](Show-Message (Text "Motion Agent $version is installed.`n`nRestart After Effects, then open Window > Extensions > Motion Agent." "تم تثبيت Motion Agent $version.`n`nأعد تشغيل After Effects، ثم افتح Window > Extensions > Motion Agent."))
} catch {
    $why = $_.Exception.Message
    # Put the previous version back.
    if ($backup -and (Test-Path -LiteralPath $backup)) { if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force }; Move-Item -LiteralPath $backup -Destination $dest }
    [void](Show-Message $why 'OK' 'Error')
    exit 1
}
