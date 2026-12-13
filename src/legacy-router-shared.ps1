# Staged replacement for the existing R9 entry; preserve all original flags.
# The active launcher is NOT changed by this file. Deployment needs a separately
# approved local session and an exact byte-for-byte backup of the pinned original.
param([Parameter(Mandatory=$true)][string]$TaskFile,[switch]$ScopeConfirmed,[switch]$IsolatedQa,[switch]$Stop,[switch]$PlanOnly)
$ErrorActionPreference='Stop'
$base=Join-Path $env:LOCALAPPDATA 'BrowserControl'
$state=Join-Path $env:USERPROFILE '.webactueel-browserengine'
$lock=Join-Path $state 'shared-browser-task.lock'
$stage=Join-Path $base 'general-r9-content-qa-20bfae954905'
$runs=Join-Path $stage 'runs'
$pin='79D3494154EAA519A82A921309B495743DC6770A8B8EEC5CF12C17D34342B7EF'
$canonical=Join-Path $base 'start-browser-task.ps1'
$backup=Join-Path $base 'start-browser-task-r9-pinned.ps1'
$utf8=New-Object System.Text.UTF8Encoding($false)
$claimed=$false;$safe=$false;$childStarted=$false;$owner=$null;$output=@();$ec=1;$problem=$null
function RandomHex([int]$n){
 $bytes=New-Object byte[] $n;$rng=[Security.Cryptography.RandomNumberGenerator]::Create()
 try{$rng.GetBytes($bytes);return ([BitConverter]::ToString($bytes)).Replace('-','').ToLowerInvariant()}finally{$rng.Dispose()}
}
function StopActive {return $Stop -or (Test-Path -LiteralPath (Join-Path $base 'STOP')) -or (Test-Path -LiteralPath (Join-Path $state 'STOP'))}
function ExactFile([string]$p){
 $f=Get-Item -LiteralPath $p
 if($f.PSIsContainer -or ($f.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'UNSAFE_FILE'}
 return $f
}
function ReadReceipt([string]$line){
 $p=$line.Substring(16);$f=ExactFile $p
 if($f.Name -cne 'result.json' -or $f.Directory.Name -notmatch '^[a-f0-9]{32}$' -or $f.Directory.Parent.FullName -ine $runs -or ($f.Directory.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $f.Length -gt 65536){throw 'LEGACY_RECEIPT_SCOPE'}
 return (Get-Content -LiteralPath $f.FullName -Raw|ConvertFrom-Json)
}
function BlockReceipt([string]$reason,[bool]$uncertain){
 $r=[ordered]@{status='BLOCKED';route=$null;reason=$reason;dispatchAttempted=$uncertain;retryAllowed=$false;mayFallback=$false;authorityGranted=$false;underlyingEvidence=$null;planOnly=[bool]$PlanOnly;sharedGate=$true}
 # Match the existing router evidence contract without copying the task.
 $dir=Get-Item -LiteralPath $runs
 if(!$dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'RUNS_UNSAFE'}
 $work=Join-Path $runs ([Guid]::NewGuid().ToString('N'));New-Item -ItemType Directory -Path $work|Out-Null
 $p=Join-Path $work 'result.json';[IO.File]::WriteAllText($p,($r|ConvertTo-Json -Depth 4 -Compress),$utf8)
 Write-Output ($r|ConvertTo-Json -Compress);Write-Output ('ROUTER_EVIDENCE '+$p)
}
try{
 if(StopActive){throw 'STOP_ACTIVE'}
 $dir=Get-Item -LiteralPath $state
 if(!$dir.PSIsContainer -or ($dir.Attributes -band [IO.FileAttributes]::ReparsePoint)){throw 'PRIVATE_SHARED_STATE_REQUIRED'}
 if(Test-Path -LiteralPath (Join-Path $state 'shared-browser-recovery.lock')){throw 'SHARED_RECOVERY_BUSY'}
 if(![IO.Path]::IsPathRooted($TaskFile)){throw 'TASK_FILE_INVALID'}
 $task=ExactFile $TaskFile;if($task.Length -lt 2 -or $task.Length -gt 24000){throw 'TASK_FILE_INVALID'}
 $launcher=ExactFile $canonical
 if((Get-FileHash -LiteralPath $launcher.FullName -Algorithm SHA256).Hash -cne $pin){
  if([IO.Path]::GetFullPath($PSCommandPath) -ine [IO.Path]::GetFullPath($canonical)){throw 'LEGACY_LAUNCHER_CHANGED'}
  $launcher=ExactFile $backup
  if((Get-FileHash -LiteralPath $launcher.FullName -Algorithm SHA256).Hash -cne $pin){throw 'LEGACY_BACKUP_CHANGED'}
 }
 $owner=[ordered]@{route='legacy';sessionId=('wa-'+(RandomHex 12));pid=$PID;nonce=(RandomHex 16)}
 $data=$utf8.GetBytes(($owner|ConvertTo-Json -Compress))
 try{$stream=[IO.File]::Open($lock,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)}
 catch [IO.IOException]{if(Test-Path -LiteralPath $lock){throw 'SHARED_BROWSER_BUSY'};throw}
 $claimed=$true
 try{$stream.Write($data,0,$data.Length);$stream.Flush($true)}finally{$stream.Dispose()}
 $safe=$true
 if(StopActive){throw 'STOP_ACTIVE'}
 foreach($n in @('pending.json','daily-read.lock','daily-pair.lock','shared-browser-recovery.lock')){if(Test-Path -LiteralPath (Join-Path $state $n)){throw 'BROWSE_TASK_OR_RECOVERY_PRESENT'}}
 # No additional permission is manufactured: pass only the caller's original flags.
 $argv=@('-NoProfile','-NonInteractive','-File',$launcher.FullName,'-TaskFile',$task.FullName)
 if($ScopeConfirmed){$argv+='-ScopeConfirmed'};if($IsolatedQa){$argv+='-IsolatedQa'};if($PlanOnly){$argv+='-PlanOnly'}
 if(StopActive){throw 'STOP_ACTIVE'}
 $safe=$false;$childStarted=$true
 $output=@(& 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe' @argv 2>&1);$ec=$LASTEXITCODE
 $marks=@($output|ForEach-Object {"$_"}|Where-Object {$_ -like 'ROUTER_EVIDENCE *'})
 if($marks.Count -ne 1){throw 'LEGACY_RECEIPT_MISSING'}
 $v=ReadReceipt $marks[0]
 if($v.retryAllowed -ne $false -or $v.mayFallback -ne $false -or $v.authorityGranted -ne $false -or $v.planOnly -ne [bool]$PlanOnly -or $v.dispatchAttempted -isnot [bool]){throw 'LEGACY_RECEIPT_UNVERIFIED'}
 if($PlanOnly -and $v.dispatchAttempted){throw 'PLAN_DISPATCHED'}
 if($ec -eq 0 -and (($PlanOnly -and $v.status -ceq 'PLAN_READY') -or (!$PlanOnly -and $v.status -ceq 'PASS'))){$safe=$true}
 elseif($ec -ne 0 -and $v.status -ceq 'BLOCKED' -and !$v.dispatchAttempted){$safe=$true}
 else{throw 'LEGACY_OUTCOME_PRESERVED'}
}catch{
 $problem=$_.Exception.Message
 if($problem -notmatch '^[A-Z0-9_:-]{1,100}$'){$problem='LEGACY_SHARED_GATE_FAILED'}
 $ec=1
}finally{
 if($claimed -and $safe){
  try{
   $f=ExactFile $lock;if($f.Length -gt 4096){throw 'SHARED_LEASE_CHANGED'}
   $held=Get-Content -LiteralPath $lock -Raw|ConvertFrom-Json
   if($held.route -cne $owner.route -or $held.sessionId -cne $owner.sessionId -or $held.pid -ne $owner.pid -or $held.nonce -cne $owner.nonce){throw 'SHARED_LEASE_CHANGED'}
   [IO.File]::Delete($lock)
  }catch{$problem='SHARED_LEASE_RELEASE_UNVERIFIED';$ec=1;$safe=$false}
 }
}
if($problem){BlockReceipt $problem ([bool]($childStarted -and !$safe -and !$PlanOnly));exit 1}
$output|ForEach-Object {Write-Output "$_"}
exit $ec
