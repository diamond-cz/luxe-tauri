# Run only against a CI-built executable, never build Rust on the local machine.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Executable, [int]$Cycles=20, [string]$DiagnosticsDirectory)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'plugin-lifecycle-helpers.ps1')
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class LuxeStatusWindowProbe {
    delegate bool Callback(IntPtr window, IntPtr unused);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr unused);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint msg, IntPtr w, IntPtr l);
    public static IntPtr[] Visible(int pid) {
        var found=new List<IntPtr>();
        EnumWindows((window, unused)=> { uint owner; GetWindowThreadProcessId(window, out owner);
            if(owner==pid && IsWindowVisible(window)) found.Add(window); return true; }, IntPtr.Zero);
        return found.ToArray();
    }
}
'@
function Wait-Until([scriptblock]$Condition, [string]$Description, [int]$Seconds=30) {
    Write-Host "[$stage] Waiting: $Description"
    Wait-LifecycleCondition -Condition $Condition -Description "$stage / $Description" -Seconds $Seconds -CheckHealth { Assert-PluginHealthy }
}
function Assert-PluginHealthy {
    if ($running -and -not $expectExit -and $process.HasExited) {
        throw "Plugin exited during $stage with code $($process.ExitCode). Stderr: $($errors.Text)"
    }
    if ($errors -and $errors.Text -match 'could not open image-sync status window:|panicked at') {
        throw "Native failure during ${stage}: $($errors.Text)"
    }
}
function Set-Stage([string]$Name) {
    $script:stage=$Name
    Write-Host "[$([datetime]::UtcNow.ToString('o'))] $Name"
}
function Write-LifecycleDiagnostics([string]$Reason) {
    [IO.Directory]::CreateDirectory($DiagnosticsDirectory) | Out-Null
    $tail=if ($errors) { $errors.Text } else { '' }
    Set-Content -LiteralPath (Join-Path $DiagnosticsDirectory 'stderr.txt') -Value $tail -Encoding utf8
    $owned=@(Profile-Processes)
    $native=if ($running) { @{ id=$process.Id; exited=$process.HasExited
        exitCode=if ($process.HasExited) { $process.ExitCode } else { $null }
        visibleWindows=@([LuxeStatusWindowProbe]::Visible($process.Id) | ForEach-Object { $_.ToInt64() }) } } else { $null }
    @{ stage=$stage; reason=$Reason; profile=$testRoot; native=$native
        webviews=@($owned | Select-Object ProcessId,ParentProcessId,CreationDate,CommandLine) } |
        ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $DiagnosticsDirectory 'snapshot.json') -Encoding utf8
    Write-Host "Lifecycle diagnostics: stage=$stage; profile processes=$($owned.Count); directory=$DiagnosticsDirectory"
    if ($tail) { Write-Host "Native stderr: $tail" }
}
function Read-Line($Reader) {
    $read=$Reader.ReadLineAsync()
    $deadline=[Diagnostics.Stopwatch]::StartNew()
    while (-not $read.Wait(100)) {
        Assert-PluginHealthy
        if ($deadline.Elapsed.TotalSeconds -ge 15) { throw "Native protocol read timed out during $stage" }
    }
    if ($null -eq $read.Result) { throw 'native protocol ended unexpectedly' }
    $read.Result
}
function Send-Host($Process, [int]$Id, [string]$Method, $Parameters) {
    $Process.StandardInput.WriteLine((@{ jsonrpc='2.0'; id=$Id; method=$Method; params=$Parameters } | ConvertTo-Json -Depth 8 -Compress))
    $Process.StandardInput.Flush()
    for ($index=0; $index -lt 100; $index++) {
        $response=(Read-Line $Process.StandardOutput) | ConvertFrom-Json
        Add-Content -LiteralPath (Join-Path $DiagnosticsDirectory 'protocol.jsonl') -Value ($response | ConvertTo-Json -Compress -Depth 8) -Encoding utf8
        if ($response.id -eq $Id) {
            if ($response.error) { throw ($response.error | ConvertTo-Json -Compress) }
            return $response.result
        }
    }
    throw 'native response was lost among events'
}
$testRoot=Join-Path ([IO.Path]::GetTempPath()) ('luxe-lifecycle-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($testRoot) | Out-Null
if (-not $DiagnosticsDirectory) { $DiagnosticsDirectory=Join-Path $testRoot 'diagnostics' }
[IO.Directory]::CreateDirectory($DiagnosticsDirectory) | Out-Null
function Profile-Processes {
    $inventory=@(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'")
    Select-LifecycleProfileProcess -Inventory $inventory -Profile $testRoot
}
$start=New-Object Diagnostics.ProcessStartInfo
$start.FileName=(Resolve-Path -LiteralPath $Executable).Path
$start.UseShellExecute=$false; $start.CreateNoWindow=$true
$start.RedirectStandardInput=$true; $start.RedirectStandardOutput=$true; $start.RedirectStandardError=$true
$start.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER']=$testRoot
$start.EnvironmentVariables['LUXE_PLUGIN_LIFECYCLE_TRACE']='1'
$process=New-Object Diagnostics.Process
$process.StartInfo=$start
$pipe=$null; $reader=$null; $writer=$null
$running=$false
$expectExit=$false
$failure=$null
$errors=$null
$stage='initialization'
try {
    Set-Stage 'headless-start'
    # The real Named Pipe bridge must keep working before any WebView exists.
    $pipe=New-Object IO.Pipes.NamedPipeServerStream('luxe-image-sync-v1', [IO.Pipes.PipeDirection]::InOut, 1,
        [IO.Pipes.PipeTransmissionMode]::Byte, [IO.Pipes.PipeOptions]::Asynchronous)
    $connected=$pipe.WaitForConnectionAsync()
    if (-not $process.Start()) { throw 'could not start plugin' }
    $running=$true
    $errors=New-Object LuxeLifecycleStderr($process.StandardError)
    $initialized=Send-Host $process 1 'plugin/initialize' @{ permissions=@(); host=@{capabilities=@()} }
    if ($initialized.protocolVersion -ne 1) { throw 'invalid native handshake' }
    $snapshot=@{source='ci'; sequence=1; files=@('C:/ci/a.jpg'); currentPath='C:/ci/a.jpg'}
    $started=Send-Host $process 2 'viewer/start' @{viewer=$snapshot}
    if (-not $started.accepted) { throw 'background snapshot rejected' }
    if (-not $connected.Wait(10000)) { throw 'background bridge did not connect' }
    $reader=New-Object IO.StreamReader($pipe)
    $writer=New-Object IO.StreamWriter($pipe, (New-Object Text.UTF8Encoding($false)))
    $writer.AutoFlush=$true
    $selection=(Read-Line $reader) | ConvertFrom-Json
    if ($selection.imagePath -ne 'C:/ci/a.jpg') { throw 'headless bridge lost selection' }
    $writer.WriteLine((@{protocolVersion=1; kind='ack'; sourceInstance='luxe-ci'; sequence=$selection.sequence; accepted=$true} | ConvertTo-Json -Compress))
    Start-Sleep -Milliseconds 300
    if ((Profile-Processes).Count -ne 0) { throw 'background startup created WebView2' }
    for ($cycle=0; $cycle -lt $Cycles; $cycle++) {
        Set-Stage "cycle-$cycle-open"
        $readyCount=([regex]::Matches($errors.Text, '\[luxe-status-window\] ready')).Count
        $snapshot.currentPath=$null
        $snapshot.sequence++
        $null=Send-Host $process (10+$cycle) 'view/open' @{viewer=$snapshot}
        $null=Send-Host $process (300+$cycle) 'view/open' @{viewer=$snapshot}
        Wait-Until { ([regex]::Matches($errors.Text, '\[luxe-status-window\] ready')).Count -gt $readyCount } 'WebView construction completed'
        Wait-Until { @( [LuxeStatusWindowProbe]::Visible($process.Id) ).Count -eq 1 } 'one status window'
        $windows=@([LuxeStatusWindowProbe]::Visible($process.Id))
        Set-Stage "cycle-$cycle-close"
        if (-not [LuxeStatusWindowProbe]::PostMessage($windows[0], 0x10, [IntPtr]::Zero, [IntPtr]::Zero)) {
            throw 'Could not post WM_CLOSE to the status window'
        }
        Wait-Until { @( [LuxeStatusWindowProbe]::Visible($process.Id) ).Count -eq 0 } 'status window destroyed'
        Wait-Until { (Profile-Processes).Count -eq 0 } 'WebView2 group released after window close'
        if ($process.HasExited) { throw 'closing UI terminated background bridge' }
        Set-Stage "cycle-$cycle-background-selection"
        $snapshot.currentPath='C:/ci/a.jpg'; $snapshot.sequence++
        $result=Send-Host $process (100+$cycle) 'viewer/update' @{viewer=$snapshot}
        if (-not $result.accepted) { throw 'headless update after UI close rejected' }
        $selection=(Read-Line $reader) | ConvertFrom-Json
        if ($selection.imagePath -ne 'C:/ci/a.jpg') { throw 'UI close stopped background selection delivery' }
        $writer.WriteLine((@{protocolVersion=1; kind='ack'; sourceInstance='luxe-ci'; sequence=$selection.sequence; accepted=$true} | ConvertTo-Json -Compress))
    }
    # EOF is a separate shutdown path, including when a window is still open.
    Set-Stage 'EOF-open-window'
    $readyCount=([regex]::Matches($errors.Text, '\[luxe-status-window\] ready')).Count
    $snapshot.sequence++
    $null=Send-Host $process 1000 'view/open' @{viewer=$snapshot}
    Wait-Until { ([regex]::Matches($errors.Text, '\[luxe-status-window\] ready')).Count -gt $readyCount } 'WebView construction before EOF completed'
    Wait-Until { @( [LuxeStatusWindowProbe]::Visible($process.Id) ).Count -eq 1 } 'window before EOF'
    $expectExit=$true
    $process.StandardInput.Close()
    if (-not $process.WaitForExit(15000)) { throw 'host EOF did not stop plugin' }
    if ($process.ExitCode -ne 0) { throw "unexpected plugin exit code $($process.ExitCode)" }
    Wait-Until { (Profile-Processes).Count -eq 0 } 'WebView2 group released after host EOF'
    Set-Content -LiteralPath (Join-Path $DiagnosticsDirectory 'first-instance-stderr.txt') -Value $errors.Text -Encoding utf8
    # Explicit shutdown also exits a completely headless instance.
    Set-Stage 'explicit-shutdown'
    if (-not $process.Start()) { throw 'could not restart plugin fixture' }
    $expectExit=$false
    $errors=New-Object LuxeLifecycleStderr($process.StandardError)
    $null=Send-Host $process 2000 'plugin/initialize' @{ permissions=@(); host=@{capabilities=@()} }
    $process.StandardInput.WriteLine('{"jsonrpc":"2.0","method":"plugin/shutdown","params":{}}')
    $process.StandardInput.Flush()
    $expectExit=$true
    if (-not $process.WaitForExit(15000)) { throw 'explicit shutdown did not stop headless plugin' }
    if ($process.ExitCode -ne 0) { throw "unexpected headless exit code $($process.ExitCode)" }
    Wait-Until { (Profile-Processes).Count -eq 0 } 'headless shutdown left WebView processes'
    Set-Stage 'complete'
    Write-LifecycleDiagnostics 'passed'
    Write-Output "Native plugin lifecycle passed: headless Named Pipe selection/ACK, $Cycles UI cycles, EOF with an open UI, explicit headless shutdown"
} catch {
    $failure=$_
    try { Write-LifecycleDiagnostics $failure.ToString() }
    catch { Write-Warning "Could not collect diagnostics: $_" }
} finally {
    # Cleanup must not replace the primary validation error.
    try {
        if ($running -and -not $process.HasExited) {
            $process.StandardInput.Close()
            if (-not $process.WaitForExit(5000)) { $process.Kill(); $null=$process.WaitForExit(5000) }
        }
    } catch { Write-Warning "Fixture cleanup failed: $_" }
    foreach ($resource in @($writer,$reader,$pipe)) {
        if ($resource) { try { $resource.Dispose() } catch { Write-Warning "Stream cleanup failed: $_" } }
    }
    if ($errors) {
        try { $null=$errors.Completion.Wait(2000) } catch { Write-Warning "Stderr drain failed: $_" }
        Set-Content -LiteralPath (Join-Path $DiagnosticsDirectory 'stderr.txt') -Value $errors.Text -Encoding utf8
    }
    $process.Dispose()
    # Unique profile left for CI inspection; runner cleanup owns its temp files.
}
if ($failure) { throw $failure }
