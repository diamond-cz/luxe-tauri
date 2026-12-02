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

if (-not ('LuxeStatusWindowProbe' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class LuxeStatusWindowProbe {
    public sealed class WindowInfo {
        public long Handle;
        public uint ProcessId;
        public string Title;
        public string ClassName;
        public bool Visible;
    }
    delegate bool Callback(IntPtr window, IntPtr unused);
    [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr unused);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint pid);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window, StringBuilder text, int length);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int length);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr window, uint msg, IntPtr w, IntPtr l);
    public static bool IsStatusWindow(uint owner, int expected, string className, bool visible) {
        // Tao's message-only helper can carry WS_VISIBLE. It is not user UI
        // and WM_CLOSE must never be sent to it.
        return owner==(uint)expected && visible && className=="Tauri Window";
    }
    public static WindowInfo[] Snapshot(int pid) {
        var found=new List<WindowInfo>();
        EnumWindows((window, unused)=> {
            uint owner; GetWindowThreadProcessId(window, out owner);
            if(owner==(uint)pid) {
                var title=new StringBuilder(512); var name=new StringBuilder(256);
                GetWindowText(window, title, title.Capacity); GetClassName(window, name, name.Capacity);
                found.Add(new WindowInfo { Handle=window.ToInt64(), ProcessId=owner,
                    Title=title.ToString(), ClassName=name.ToString(), Visible=IsWindowVisible(window) });
            }
            return true;
        }, IntPtr.Zero);
        return found.ToArray();
    }
    public static IntPtr[] Visible(int pid) {
        var found=new List<IntPtr>();
        foreach(var window in Snapshot(pid)) {
            if(IsStatusWindow(window.ProcessId, pid, window.ClassName, window.Visible)) found.Add(new IntPtr(window.Handle));
        }
        return found.ToArray();
    }
}
'@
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
