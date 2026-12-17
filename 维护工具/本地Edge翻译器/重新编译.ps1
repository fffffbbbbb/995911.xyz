$ErrorActionPreference = 'Stop'

$sourceFolder = $PSScriptRoot
$buildFolder = Join-Path $env:TEMP 'SC_Local_Translator_Build'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $csc)) {
    $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (-not (Test-Path -LiteralPath $csc)) {
    throw '找不到 .NET Framework C# 编译器。'
}

New-Item -ItemType Directory -Force -Path $buildFolder | Out-Null
$utf8Bom = New-Object System.Text.UTF8Encoding($true)
$sourceText = [System.IO.File]::ReadAllText((Join-Path $sourceFolder '本地Edge翻译器.cs'))
[System.IO.File]::WriteAllText((Join-Path $buildFolder 'Main.cs'), $sourceText, $utf8Bom)
Copy-Item -LiteralPath (Join-Path $sourceFolder '翻译器.html') -Destination (Join-Path $buildFolder 'ui.html') -Force

$outputExe = Join-Path $buildFolder 'LocalTranslator.exe'
$compilerArgs = @(
    '/nologo', '/target:winexe', '/optimize+', '/nowarn:4014',
    "/out:$outputExe",
    '/reference:System.Windows.Forms.dll',
    '/reference:System.Drawing.dll',
    '/reference:System.Core.dll',
    '/reference:System.Web.Extensions.dll',
    "/resource:$(Join-Path $buildFolder 'ui.html'),TranslatorPage.html",
    (Join-Path $buildFolder 'Main.cs')
)
& $csc @compilerArgs
if ($LASTEXITCODE -ne 0) {
    throw 'C# 编译失败。'
}

$destination = Join-Path $sourceFolder '本地Edge翻译器.exe'
Copy-Item -LiteralPath $outputExe -Destination $destination -Force
Write-Host "已生成：$destination"
