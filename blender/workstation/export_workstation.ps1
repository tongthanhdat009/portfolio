<#
.SYNOPSIS
  Build Quant Command Desk 3D workstation in Blender 4.5 LTS and export Draco GLB.
#>

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$blenderExe = "D:\Blender 4.5\blender.exe"
if (-not (Test-Path $blenderExe)) {
  $cmd = Get-Command blender -ErrorAction SilentlyContinue
  if ($cmd) { $blenderExe = $cmd.Source } else { throw "Blender 4.5 not found at $blenderExe" }
}

$scriptPath = Join-Path $PSScriptRoot "build_workstation.py"
$glbOut = Join-Path $repoRoot "public\models\workstation.glb"
$blendOut = Join-Path $PSScriptRoot "workstation.blend"

Write-Host "=== Building Quant Command Desk in Blender 4.5 LTS ===" -ForegroundColor Cyan
& $blenderExe --background --python $scriptPath -- `
  --glb-out $glbOut `
  --blend-out $blendOut

if ($LASTEXITCODE -ne 0) {
  throw "Blender exited with code $LASTEXITCODE"
}

$glbKB = [math]::Round((Get-Item $glbOut).Length / 1KB, 1)
Write-Host "=== DONE! GLB size: ${glbKB} KB ===" -ForegroundColor Green
