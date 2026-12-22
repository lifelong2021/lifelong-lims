$ErrorActionPreference="Stop"
Set-Location (Split-Path $PSScriptRoot)
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$stage=Join-Path $env:TEMP ("lifelong-"+[guid]::NewGuid())
node desktop\pack.mjs $stage
if($LASTEXITCODE){throw "Packaging failed"}
& $compiler /nologo /target:winexe /platform:x64 "/out:$stage\Lifelong LIMS.exe" desktop\Launch.cs
if($LASTEXITCODE){throw "Launcher compilation failed"}
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage,"$stage.zip")
& $compiler /nologo /target:winexe /platform:x64 /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll "/resource:$stage.zip,payload" "/out:Lifelong LIMS Setup.exe" desktop\Setup.cs
if($LASTEXITCODE){throw "Setup compilation failed"}
Write-Output $stage