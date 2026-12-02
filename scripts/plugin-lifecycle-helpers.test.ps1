$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'plugin-lifecycle-helpers.ps1')
. (Join-Path $PSScriptRoot 'ensure-webview2.ps1')

$profile='C:\temp\luxe-lifecycle-unique'
$inventory=@(
    [pscustomobject]@{ProcessId=1; Name='msedgewebview2.exe'; CommandLine="app --user-data-dir=`"$profile`" --type=renderer"},
    [pscustomobject]@{ProcessId=2; Name='msedgewebview2.exe'; CommandLine="app --user-data-dir=$profile-other --type=renderer"},
    [pscustomobject]@{ProcessId=3; Name='another.exe'; CommandLine="app --user-data-dir=$profile"},
    [pscustomobject]@{ProcessId=4; Name='msedgewebview2.exe'; CommandLine='app --type=renderer'},
    [pscustomobject]@{ProcessId=5; Name='msedgewebview2.exe'; CommandLine="app --user-data-dir=$($profile.ToUpperInvariant())\ --type=crashpad-handler"}
)
$matched=@(Select-LifecycleProfileProcess $inventory $profile)
if (($matched.ProcessId -join ',') -ne '1,5') { throw 'profile matching was not exact and case-insensitive' }

# Runtime command lines use the appended EBWebView directory, not its parent.
$actualProfile=Join-Path $profile 'EBWebView'
$runtimeInventory=@(
    [pscustomobject]@{ProcessId=6; Name='msedgewebview2.exe'; CommandLine="app --user-data-dir=`"$actualProfile`""},
    [pscustomobject]@{ProcessId=7; Name='msedgewebview2.exe'; CommandLine="app --user-data-dir=`"$actualProfile-other`""}
)
if (@(Select-LifecycleProfileProcess $runtimeInventory $profile).Count) { throw 'parent directory must not match runtime profile' }
if ((@(Select-LifecycleProfileProcess $runtimeInventory $actualProfile).ProcessId -join ',') -ne '6') { throw 'actual runtime profile not matched' }

if (-not [LuxeStatusWindowProbe]::IsStatusWindow(123,123,'Tauri Window',$true)) { throw 'visible status window excluded' }
foreach ($case in @(
    @(123,123,'Tao Thread Event Target',$true),
    @(123,123,'Chrome_WidgetWin_0',$true),
    @(123,123,'Tauri Window',$false),
    @(456,123,'Tauri Window',$true)
)) {
    if ([LuxeStatusWindowProbe]::IsStatusWindow($case[0],$case[1],$case[2],$case[3])) { throw 'auxiliary/hidden/foreign window selected' }
}

$script:attempts=0
Wait-LifecycleCondition -Condition { $script:attempts++; $script:attempts -eq 2 } -Description 'eventual ready' -Seconds 1
try {
    Wait-LifecycleCondition -Condition { $false } -Description 'stuck window' -Seconds 0
    throw 'missing timeout'
} catch { if ($_.ToString() -notmatch 'Timeout.*stuck window') { throw } }
try {
    Wait-LifecycleCondition -Condition { $true } -Description 'window' -CheckHealth { throw 'native construction failed' }
    throw 'health check did not run'
} catch { if ($_.ToString() -notmatch 'native construction failed') { throw } }

# Exercise the actual .NET async collector with stderr arriving before EOF.
$start=New-Object Diagnostics.ProcessStartInfo
$start.FileName=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
$start.Arguments='-NoLogo -NoProfile -NonInteractive -Command "[Console]::Error.Write(''early-window-error''); [Console]::In.ReadLine() | Out-Null"'
$start.UseShellExecute=$false; $start.CreateNoWindow=$true
$start.RedirectStandardError=$true; $start.RedirectStandardInput=$true
$child=New-Object Diagnostics.Process
$child.StartInfo=$start
try {
    if (-not $child.Start()) { throw 'stderr fixture did not start' }
    $capture=New-Object LuxeLifecycleStderr($child.StandardError)
    Wait-LifecycleCondition -Condition { $capture.Text -match 'early-window-error' } -Description 'stderr before EOF' -Seconds 5
    if ($child.HasExited) { throw 'fixture exited before live stderr was observed' }
    $child.StandardInput.Close()
    if (-not $child.WaitForExit(5000) -or -not $capture.Completion.Wait(5000)) { throw 'stderr fixture did not terminate' }
} finally {
    if (-not $child.HasExited) { $child.Kill(); $null=$child.WaitForExit(5000) }
    $child.Dispose()
}
$reader=New-Object IO.StreamReader([IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes(('x' * 100000))))
try {
    $capture=New-Object LuxeLifecycleStderr($reader)
    if (-not $capture.Completion.Wait(5000) -or $capture.Text.Length -ne 65536) { throw 'stderr tail is not bounded' }
} finally { $reader.Dispose() }

# Execute the production health function without starting the native fixture.
$ast=[System.Management.Automation.Language.Parser]::ParseFile((Join-Path $PSScriptRoot 'plugin-lifecycle.test.ps1'), [ref]$null, [ref]$null)
$health=$ast.Find({param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Assert-PluginHealthy'}, $true)
Invoke-Expression $health.Extent.Text
$running=$false; $expectExit=$false; $stage='test-open-window'
$reader=New-Object IO.StreamReader([IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes('could not open image-sync status window: runtime missing')))
try {
    $errors=New-Object LuxeLifecycleStderr($reader)
    $null=$errors.Completion.Wait(5000)
    $timer=[Diagnostics.Stopwatch]::StartNew()
    try {
        Wait-LifecycleCondition -Condition { $false } -Description 'window' -CheckHealth { Assert-PluginHealthy } -Seconds 5
        throw 'native error was lost until timeout'
    } catch {
        if ($_.ToString() -notmatch 'Native failure during test-open-window:.*runtime missing') { throw }
        if ($timer.Elapsed.TotalSeconds -gt 1) { throw 'native error was not reported immediately' }
    }
} finally { $reader.Dispose() }

# Mock only registry access; execute the production version validation.
function Get-ItemProperty {
    param($LiteralPath,$Name,$ErrorAction)
    if ($script:runtimeValues.ContainsKey($LiteralPath)) { [pscustomobject]@{pv=$script:runtimeValues[$LiteralPath]} }
}
$key='HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
foreach ($invalid in @('', '0.0.0.0', 'invalid', $null)) {
    $script:runtimeValues=@{ $key=$invalid }
    if (Get-Webview2RuntimeVersion) { throw 'invalid runtime version accepted' }
}
$script:runtimeValues=@{ $key='158.0.4370.45' }
if ((Get-Webview2RuntimeVersion) -ne '158.0.4370.45') { throw 'per-user runtime not detected' }
Write-Output 'Lifecycle helper assertions passed'
