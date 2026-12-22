$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
if(Test-Path "lab-data\laboratory.sqlite"){throw "Local database already exists. Stop the app and back up before upgrading."}
$stage=Join-Path (Get-Location) ('versions\lab-'+[guid]::NewGuid())
node desktop\pack.mjs $stage
if($LASTEXITCODE){throw "Stage failed"}
node desktop\check-local.mjs $stage
if($LASTEXITCODE){throw "Local lab checks failed"}
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compiler /nologo /target:winexe /platform:x64 "/out:Lifelong Local Lab.exe" desktop\Local.cs
if($LASTEXITCODE){throw "Launcher compilation failed"}
Set-Content -Path 'lab-current.txt' -Value (Split-Path $stage -Leaf) -Encoding ascii
Write-Output $stage