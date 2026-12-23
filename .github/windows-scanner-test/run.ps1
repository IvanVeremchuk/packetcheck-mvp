<#
  Only a test, never for main.
  Runs packetcheck-scan.ps1 in the ways that people use it, first as administrator, then as a normal user.
  Only for a throwaway machine of GitHub: it adds a user, removes it again, and sets the script rule of the account.
  It switches no protection off. The rule for scripts is made stricter, like on a new home PC.
#>
param([string]$As = 'admin')

$ErrorActionPreference = 'Stop'
$work = 'C:\Users\Public\packetcheck-test'
$source = Join-Path $PSScriptRoot 'packetcheck-scan.ps1'

# A process of another user can get the folders of the first one. Take its own ones.
$profileDir = [Environment]::GetFolderPath('UserProfile')
if ($As -ne 'admin') {
  $env:USERPROFILE = $profileDir
  $env:APPDATA = [Environment]::GetFolderPath('ApplicationData', 'Create')
  $env:LOCALAPPDATA = [Environment]::GetFolderPath('LocalApplicationData', 'Create')
  $env:TEMP = Join-Path $env:LOCALAPPDATA 'Temp'
  $env:TMP = $env:TEMP
  New-Item -ItemType Directory -Force $env:TEMP | Out-Null
}
$desktop = [Environment]::GetFolderPath('Desktop', 'Create')
$downloads = Join-Path $profileDir 'Downloads'
$reports = Join-Path $desktop 'packetcheck-report*.txt'
$scanner = Join-Path $downloads 'packetcheck-scan.ps1'

# $held: names of old reports that this process holds open during the run, so that nobody else can write to them.
function Scan([string]$name, [string]$program, [string]$arguments, [string[]]$held = @()) {
  $base = Join-Path $work "$As-$name"
  Write-Host "  $As, $name"
  $handles = @()
  try {
    # Notepad can still hold a report of the run before. That one stays, and is too old to pass for a new one.
    Remove-Item $reports -Force -ErrorAction SilentlyContinue
    $old = [System.Text.Encoding]::ASCII.GetBytes('OLD REPORT')
    foreach ($one in $held) {
      $handle = [System.IO.File]::Open((Join-Path $desktop $one), 'Create', 'ReadWrite', 'Read')
      $handles += $handle
      $handle.Write($old, 0, $old.Length)
      $handle.Flush()
    }
    $begin = Get-Date
    $p = Start-Process $program -ArgumentList $arguments -NoNewWindow -PassThru -RedirectStandardInput "$work\empty.txt" -RedirectStandardOutput "$base.console.txt" -RedirectStandardError "$base.errors.txt"
    # Not -Wait: that would also wait for Notepad, which the scanner opens.
    if (-not $p.WaitForExit(180000)) {
      $p.Kill()
      throw 'no end after 3 minutes'
    }
    $new = Get-ChildItem $reports | Where-Object { $_.LastWriteTime -ge $begin -and $held -notcontains $_.Name } | Sort-Object LastWriteTime | Select-Object -Last 1
    if ($new) {
      Copy-Item $new.FullName "$base.txt"
      Set-Content "$base.name.txt" $new.Name
    }
  }
  catch { Set-Content "$base.problem.txt" "$_" }
  finally { foreach ($handle in $handles) { $handle.Close() } }
  if ($held) {
    $changed = @($held | Where-Object { (Get-Content (Join-Path $desktop $_) -Raw -ErrorAction SilentlyContinue) -ne 'OLD REPORT' })
    Set-Content "$base.held.txt" "$($held.Count) held, $($changed.Count) changed"
  }
}

function ScanAll {
  New-Item -ItemType Directory -Force $downloads | Out-Null
  Copy-Item $source $scanner -Force
  # The mark that a browser puts on a file from the internet.
  Set-Content -LiteralPath $scanner -Stream Zone.Identifier -Value '[ZoneTransfer]', 'ZoneId=3'
  # A new home PC runs no script files. This command reports an error, because the rule of this process is stronger,
  # but it does set the rule of the account. The runs below must not get the rule of this process.
  try { Set-ExecutionPolicy Restricted -Scope CurrentUser -Force } catch { }
  $rule = $env:PSExecutionPolicyPreference
  $env:PSExecutionPolicyPreference = $null
  try {
    Set-Content "$work\$As-rule.txt" (powershell -NoProfile -Command 'Get-ExecutionPolicy')

    # The report of an earlier scan is still open somewhere. These two come first, before a Notepad can disturb them:
    # when all names are blocked, the scanner has nothing to open.
    $names = @('packetcheck-report.txt') + (2..9 | ForEach-Object { "packetcheck-report-$_.txt" })
    Scan 'blocked' 'powershell' "-ExecutionPolicy Bypass -File `"$scanner`"" $names
    Scan 'held' 'powershell' "-ExecutionPolicy Bypass -File `"$scanner`"" $names[0]

    # As on the site: the downloaded file, and the short line for an open window (here from the file, not from the site).
    Scan 'file' 'powershell' "-ExecutionPolicy Bypass -File `"$scanner`""
    Scan 'line' 'powershell' "-Command `"Get-Content -Raw '$scanner' | Invoke-Expression`""
    # The parts that only old PCs use: these two commands give nothing there.
    Scan 'old-way' 'powershell' "-ExecutionPolicy Bypass -Command `"function Get-NetTCPConnection {}; function Get-LocalGroupMember {}; & '$scanner'`""
    # A step that brings no data. The window must name it, and must not say that nothing was found.
    Scan 'no-tasks' 'powershell' "-ExecutionPolicy Bypass -Command `"function Get-ScheduledTask {}; & '$scanner'`""
    Scan 'no-conns' 'powershell' "-ExecutionPolicy Bypass -Command `"function Get-NetTCPConnection {}; function netstat {}; & '$scanner'`""
    Scan 'ps7' 'pwsh' "-ExecutionPolicy Bypass -File `"$scanner`""
  }
  finally {
    $env:PSExecutionPolicyPreference = $rule
    try { Set-ExecutionPolicy Undefined -Scope CurrentUser -Force } catch { }
  }
}

if ($As -ne 'admin') {
  try { ScanAll } catch { Set-Content "$work\user-error.txt" "$_" }
  Set-Content "$work\user-done.txt" 'done'
  exit 0
}

New-Item -ItemType Directory -Force $work | Out-Null
icacls $work /grant '*S-1-5-32-545:(OI)(CI)M' | Out-Null
New-Item -ItemType Directory -Force "$work\temp" | Out-Null
New-Item -ItemType File -Force "$work\empty.txt" | Out-Null
Set-Content "$work\sha256.txt" (Get-FileHash $source -Algorithm SHA256).Hash

$account = 'pc-test-user'
$server = New-Object System.Net.Sockets.TcpListener -ArgumentList ([System.Net.IPAddress]::Loopback), 0
$live = $null
$liveServer = $null
$closing = $null
try {
  # An open port of our own, only for this computer, with one live connection and one that is closing:
  # the server has hung up, the client has not, so it waits in CLOSE_WAIT.
  $server.Start()
  $port = $server.LocalEndpoint.Port
  $live = New-Object System.Net.Sockets.TcpClient -ArgumentList '127.0.0.1', $port
  $liveServer = $server.AcceptTcpClient()
  $closing = New-Object System.Net.Sockets.TcpClient -ArgumentList '127.0.0.1', $port
  $server.AcceptTcpClient().Close()
  Start-Sleep -Seconds 1
  $closingPort = $closing.Client.LocalEndPoint.Port
  $own = @{ port = $port; live = $live.Client.LocalEndPoint.Port; closing = $closingPort }
  $own.before = [string](Get-NetTCPConnection -LocalPort $closingPort -RemotePort $port -ErrorAction SilentlyContinue).State

  Write-Host 'As administrator'
  ScanAll

  # Now the same as a normal user, who exists only on this machine and only for this run.
  Write-Host 'As a normal user'
  $temp = $env:TEMP
  $tmp = $env:TMP
  try {
    # Nobody needs to know this password, and it is not printed.
    $letters = [char[]]'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    $random = -join (1..24 | ForEach-Object { Get-Random -InputObject $letters })
    $password = ConvertTo-SecureString -String "aA1!$random" -AsPlainText -Force
    New-LocalUser -Name $account -Password $password | Out-Null
    Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $account
    Copy-Item $PSCommandPath, $source -Destination $work -Force
    # The new process starts with our variables, and it cannot write to our temporary folder.
    $env:TEMP = "$work\temp"
    $env:TMP = "$work\temp"
    $credential = New-Object System.Management.Automation.PSCredential -ArgumentList "$env:COMPUTERNAME\$account", $password
    $p = Start-Process powershell -Credential $credential -LoadUserProfile -WorkingDirectory $work -PassThru -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File $work\run.ps1 -As user"
    $end = (Get-Date).AddMinutes(8)
    while (-not (Test-Path "$work\user-done.txt") -and -not $p.HasExited -and (Get-Date) -lt $end) { Start-Sleep -Seconds 2 }
    if (-not (Test-Path "$work\user-done.txt")) { throw 'the process of the normal user did not finish' }
  }
  catch { Set-Content "$work\user-error.txt" "$_" }
  finally {
    $env:TEMP = $temp
    $env:TMP = $tmp
  }

  $own.after = [string](Get-NetTCPConnection -LocalPort $closingPort -RemotePort $port -ErrorAction SilentlyContinue).State
}
finally {
  foreach ($one in $closing, $live, $liveServer) { if ($one) { $one.Close() } }
  $server.Stop()
  # Notepad of the normal user can still be open.
  taskkill /F /FI "USERNAME eq $account" | Out-Null
  Remove-LocalUser -Name $account -ErrorAction SilentlyContinue
}
$own.stillOpen = [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue)
$own.accountGone = -not (Get-LocalUser -Name $account -ErrorAction SilentlyContinue)
Set-Content "$work\own.json" ($own | ConvertTo-Json)
Write-Host 'Done. Our own port is closed and the account is removed.'
exit 0
