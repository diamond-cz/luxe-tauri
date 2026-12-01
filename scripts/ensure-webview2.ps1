[CmdletBinding()]
param([switch]$InstallIfMissing)
$ErrorActionPreference = 'Stop'

function Get-Webview2RuntimeVersion {
    $client = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    $keys = @("HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$client",
        "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$client",
        "HKCU:\Software\Microsoft\EdgeUpdate\Clients\$client")
    foreach ($key in $keys) {
        $value = (Get-ItemProperty -LiteralPath $key -Name pv -ErrorAction SilentlyContinue).pv
        $parsed = $null
        if ([version]::TryParse([string]$value, [ref]$parsed) -and $parsed -gt [version]'0.0.0.0') {
            return $parsed.ToString()
        }
    }
}

if ($MyInvocation.InvocationName -eq '.') { return }
$runtime = Get-Webview2RuntimeVersion
if ($runtime) { Write-Output "WebView2 Runtime detected: $runtime"; return }
if (-not $InstallIfMissing) { throw 'WebView2 Runtime is missing. Microsoft Edge alone does not satisfy the native UI lifecycle test.' }
if ($env:GITHUB_ACTIONS -ne 'true') { throw 'Automatic runtime installation is restricted to GitHub Actions runners.' }
$installer = Join-Path $env:RUNNER_TEMP 'MicrosoftEdgeWebview2Setup.exe'
Invoke-WebRequest -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $installer -TimeoutSec 120
$signature = Get-AuthenticodeSignature -LiteralPath $installer
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation(?:,|$)') {
    throw 'WebView2 bootstrapper has no valid Microsoft signature'
}
$setup = Start-Process -FilePath $installer -ArgumentList @('/silent', '/install') -PassThru -WindowStyle Hidden
try {
    if (-not $setup.WaitForExit(180000)) { throw 'WebView2 Runtime installation exceeded 180 seconds' }
    if ($setup.ExitCode -ne 0) { throw "WebView2 Runtime installer failed: $($setup.ExitCode)" }
} finally { $setup.Dispose() }
$runtime = Get-Webview2RuntimeVersion
if (-not $runtime) { throw 'WebView2 installer completed but runtime registration is still missing' }
Write-Output "WebView2 Runtime installed: $runtime"
