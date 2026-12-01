# Pure profile selection is also exercised against synthetic CIM records.
function Select-LifecycleProfileProcess {
    param($Inventory, [string]$Profile)
    $expected = [IO.Path]::GetFullPath($Profile).TrimEnd('\', '/')
    foreach ($item in $Inventory) {
        if ($item.Name -ne 'msedgewebview2.exe') { continue }
        if ($item.CommandLine -notmatch '(?:^|\s)--user-data-dir=(?:"([^"]+)"|([^\s]+))') { continue }
        try { $actual = [IO.Path]::GetFullPath($Matches[1] + $Matches[2]).TrimEnd('\', '/') }
        catch { continue }
        if ([string]::Equals($expected, $actual, [StringComparison]::OrdinalIgnoreCase)) { $item }
    }
}

function Wait-LifecycleCondition {
    param([scriptblock]$Condition, [string]$Description, [scriptblock]$CheckHealth = {}, [int]$Seconds = 30)
    $timer = [Diagnostics.Stopwatch]::StartNew()
    do {
        & $CheckHealth
        if (& $Condition) { return }
        Start-Sleep -Milliseconds 150
    } while ($timer.Elapsed.TotalSeconds -lt $Seconds)
    throw "Timeout after $Seconds seconds: $Description"
}

# A C# reader avoids PowerShell callbacks on worker threads and keeps stderr
# available while the child is alive. Its bounded tail cannot grow indefinitely.
if (-not ('LuxeLifecycleStderr' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
public sealed class LuxeLifecycleStderr {
    readonly object gate = new object();
    readonly StringBuilder tail = new StringBuilder();
    public Task Completion { get; private set; }
    public string Text { get { lock(gate) { return tail.ToString(); } } }
    public LuxeLifecycleStderr(StreamReader reader) { Completion = Read(reader); }
    async Task Read(StreamReader reader) {
        var buffer = new char[2048];
        int length;
        while ((length = await reader.ReadAsync(buffer, 0, buffer.Length).ConfigureAwait(false)) > 0) {
            lock(gate) {
                tail.Append(buffer, 0, length);
                if(tail.Length > 65536) tail.Remove(0, tail.Length - 65536);
            }
        }
    }
}
'@
}
