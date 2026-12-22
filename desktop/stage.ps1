$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$release='lab-'+[guid]::NewGuid()
$stage=Join-Path (Get-Location) "versions\$release"
npm.cmd run build -- --configLoader native
if($LASTEXITCODE){throw 'Build failed'}
node --test
if($LASTEXITCODE){throw 'Unit checks failed'}
node desktop\pack.mjs $stage
if($LASTEXITCODE){throw 'Packaging failed'}
node desktop\check-local.mjs $stage
if($LASTEXITCODE){throw 'Isolated checks failed'}
node desktop\activate.mjs stage $release
if($LASTEXITCODE){throw 'Update staging failed'}