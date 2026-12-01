$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'recover-webview-processes.ps1')
$now = [datetime]'2026-12-01T10:00:00Z'
$old = $now.AddMinutes(-10).ToFileTimeUtc()
$profile = 'C:\Users\test\AppData\Local\io.luxe.tauri\EBWebView'
function Entry($id, $parent, $created=$old, $sid='current', $role='crashpad-handler', $path=$profile) {
    [pscustomobject]@{ ProcessId=$id; ParentProcessId=$parent; Name='msedgewebview2.exe'
        CreatedFileTime=$created; OwnerSid=$sid; CommandLine="msedgewebview2.exe --type=$role --user-data-dir=`"$path`"" }
}
$safe = @(Entry 1 100)
if (@(Select-WebviewOrphans $safe @($profile) 'current' $now).Count -ne 1) { throw 'missing parent should qualify' }
$reused = $safe + (Entry 100 0 ($old + 100))
if (@(Select-WebviewOrphans $reused @($profile) 'current' $now | Where-Object ProcessId -eq 1).Count -ne 1) { throw 'newer parent PID must be treated as reused' }
foreach ($parentTime in @($old, ($old - 100), 0)) {
    $active = $safe + (Entry 100 0 $parentTime)
    if (@(Select-WebviewOrphans $active @($profile) 'current' $now | Where-Object ProcessId -eq 1).Count) { throw 'live or ambiguous parent cannot qualify' }
}
foreach ($unsafe in @(
    (Entry 2 100 $old 'another-user'),
    (Entry 3 100 $old 'current' 'renderer'),
    (Entry 4 100 $old 'current' 'gpu-process'),
    (Entry 5 100 $old 'current' 'crashpad-handler' ($profile + '-other')),
    (Entry 6 100 ($now.AddSeconds(-60).ToFileTimeUtc()))
)) {
    if (@(Select-WebviewOrphans @($unsafe) @($profile) 'current' $now).Count) { throw 'unsafe candidate accepted' }
}
$unquoted = Entry 7 100
$unquoted.CommandLine = "msedgewebview2.exe --type=crashpad-handler --user-data-dir=$profile"
if (@(Select-WebviewOrphans @($unquoted) @($profile) 'current' $now).Count -ne 1) { throw 'unquoted exact profile must work' }
$malformed = Entry 8 100
$malformed.CommandLine = "msedgewebview2.exe --type=crashpad-handler-other --user-data-dir=$profile"
if (@(Select-WebviewOrphans @($malformed) @($profile) 'current' $now).Count) { throw 'partial process type accepted' }
Write-Output 'WebView process recovery policy assertions passed'
