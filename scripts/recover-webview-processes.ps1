[CmdletBinding()]
param(
    [switch]$Apply,
    [string]$ReportPath
)
$ErrorActionPreference = 'Stop'

function Select-WebviewOrphans {
    param($Inventory, [string[]]$Profiles, [string]$UserSid, [datetime]$Now = (Get-Date))
    $byId = @{}
    foreach ($entry in $Inventory) { $byId[[int]$entry.ProcessId] = $entry }
    foreach ($entry in $Inventory) {
        if ($entry.Name -ne 'msedgewebview2.exe' -or $entry.OwnerSid -ne $UserSid) { continue }
        if ($entry.CommandLine -notmatch '(?:^|\s)--type=crashpad-handler(?:\s|$)') { continue }
        if ($entry.CommandLine -notmatch '(?:^|\s)--user-data-dir=(?:"([^"]+)"|([^\s]+))') { continue }
        try { $profile = [IO.Path]::GetFullPath(($Matches[1] + $Matches[2])).TrimEnd('\', '/') }
        catch { continue }
        if (-not ($Profiles | Where-Object { [string]::Equals($_.TrimEnd('\', '/'), $profile, [StringComparison]::OrdinalIgnoreCase) })) { continue }
        $started = [datetime]::FromFileTimeUtc([long]$entry.CreatedFileTime)
        if (($Now.ToUniversalTime() - $started).TotalSeconds -lt 120) { continue }
        $parent = $byId[[int]$entry.ParentProcessId]
        # Missing creation data is ambiguous: never treat it as an orphan.
        if ($parent -and (-not $parent.CreatedFileTime -or [long]$parent.CreatedFileTime -le [long]$entry.CreatedFileTime)) { continue }
        [pscustomobject]@{
            ProcessId=[int]$entry.ProcessId; ParentProcessId=[int]$entry.ParentProcessId
            CreatedFileTime=[long]$entry.CreatedFileTime; Profile=$profile
        }
    }
}

# Dot-sourcing exposes the pure selector to fixture tests without process access.
if ($MyInvocation.InvocationName -eq '.') { return }

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using Microsoft.Win32.SafeHandles;
public static class LuxeWebviewRecovery {
    [DllImport("kernel32.dll", SetLastError=true)] static extern SafeProcessHandle OpenProcess(uint access, bool inherit, int pid);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool GetProcessTimes(SafeProcessHandle h, out long creation, out long exit, out long kernel, out long user);
    [DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] static extern bool QueryFullProcessImageName(SafeProcessHandle h, int flags, StringBuilder name, ref int size);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(SafeProcessHandle h, uint timeout);
    [DllImport("kernel32.dll", SetLastError=true)] static extern bool TerminateProcess(SafeProcessHandle h, uint code);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool OpenProcessToken(SafeProcessHandle h, uint access, out IntPtr token);
    [DllImport("advapi32.dll", SetLastError=true)] static extern bool GetTokenInformation(IntPtr token, int type, IntPtr data, int size, out int required);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
    public class Identity { public long CreatedFileTime; public string OwnerSid; public string Image; }
    static Identity Read(SafeProcessHandle h) {
        if (h.IsInvalid || WaitForSingleObject(h, 0) != 258) return null;
        long created, exit, kernel, user;
        if (!GetProcessTimes(h, out created, out exit, out kernel, out user)) return null;
        int size=32768; var image=new StringBuilder(size);
        if (!QueryFullProcessImageName(h, 0, image, ref size)) return null;
        IntPtr token;
        if (!OpenProcessToken(h, 8, out token)) return null;
        try {
            int required; GetTokenInformation(token, 1, IntPtr.Zero, 0, out required);
            var data=Marshal.AllocHGlobal(required);
            try {
                if (!GetTokenInformation(token, 1, data, required, out required)) return null;
                return new Identity { CreatedFileTime=created, Image=image.ToString(), OwnerSid=new SecurityIdentifier(Marshal.ReadIntPtr(data)).Value };
            } finally { Marshal.FreeHGlobal(data); }
        } finally { CloseHandle(token); }
    }
    public static Identity Probe(int pid) {
        using (var h=OpenProcess(0x101000, false, pid)) return Read(h);
    }
    public static string Retire(int pid, long expectedCreated, int parentPid, string sid) {
        // Pin the process object before validation: PID reuse cannot redirect termination.
        using (var h=OpenProcess(0x101001, false, pid)) {
            var identity=Read(h);
            if (identity==null || identity.CreatedFileTime!=expectedCreated || identity.OwnerSid!=sid ||
                !String.Equals(System.IO.Path.GetFileName(identity.Image), "msedgewebview2.exe", StringComparison.OrdinalIgnoreCase)) return "identity-changed-or-inaccessible";
            using (var parent=OpenProcess(0x101000, false, parentPid)) {
                if (!parent.IsInvalid && WaitForSingleObject(parent, 0)==258) {
                    long created, exit, kernel, user;
                    if (!GetProcessTimes(parent, out created, out exit, out kernel, out user) || created<=expectedCreated) return "parent-active-or-ambiguous";
                } else if (parent.IsInvalid && Marshal.GetLastWin32Error()!=87) {
                    // Access denied is not proof of a missing parent.
                    return "parent-inaccessible";
                }
            }
            if (!TerminateProcess(h, 0)) return "termination-failed";
            return WaitForSingleObject(h, 5000)==0 ? "retired" : "termination-pending";
        }
    }
}
'@
$sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$localData = [Environment]::GetFolderPath('LocalApplicationData')
$profiles = @('io.luxe.tauri', 'luxe.image.sync', 'com.barrychen.hiviewer') | ForEach-Object {
    [IO.Path]::GetFullPath((Join-Path $localData "$_/EBWebView"))
}
$inventory = @(Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,CommandLine,CreationDate | ForEach-Object {
    $probe = if ($_.Name -eq 'msedgewebview2.exe') { [LuxeWebviewRecovery]::Probe($_.ProcessId) } else { $null }
    [pscustomobject]@{
        ProcessId=$_.ProcessId; ParentProcessId=$_.ParentProcessId; Name=$_.Name; CommandLine=$_.CommandLine
        CreatedFileTime=if ($probe) { $probe.CreatedFileTime } elseif ($_.CreationDate) { $_.CreationDate.ToUniversalTime().ToFileTimeUtc() } else { 0 }
        OwnerSid=if ($probe) { $probe.OwnerSid } else { '' }
    }
})
$candidates = @(Select-WebviewOrphans -Inventory $inventory -Profiles $profiles -UserSid $sid)
$results = @($candidates | ForEach-Object {
    [pscustomobject]@{
        ProcessId=$_.ProcessId; ParentProcessId=$_.ParentProcessId; CreatedFileTime=$_.CreatedFileTime; Profile=$_.Profile
        Result=if ($Apply) { [LuxeWebviewRecovery]::Retire($_.ProcessId, $_.CreatedFileTime, $_.ParentProcessId, $sid) } else { 'audit-only' }
    }
})
$report = [pscustomobject]@{ Timestamp=(Get-Date).ToString('o'); Applied=[bool]$Apply; Candidates=$candidates.Count; Processes=$results }
if ($ReportPath) { $report | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $ReportPath -Encoding utf8 }
$results | Group-Object Profile,Result | Select-Object Name,Count | Format-Table -AutoSize
Write-Output "Candidates: $($candidates.Count); Apply: $([bool]$Apply)"
