param(
    [switch]$NoBrowser
)

$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$serverScript = Join-Path $projectRoot '本地预览服务器.mjs'
$blueprintModule = Join-Path $projectRoot '云端任务/任务快照/蓝图目录.mjs'
$previewPath = '/%E6%B5%8B%E8%AF%95/%E9%A1%B9%E7%9B%AE%E9%A2%84%E8%A7%88%E4%B8%8E%E8%87%AA%E6%B5%8B.html'

function Test-ProjectPreview([int]$Port) {
    try {
        $baseUrl = "http://127.0.0.1:$Port"
        $health = Invoke-RestMethod -Uri "$baseUrl/__preview-health" -TimeoutSec 2
        if ($health.version -ne 10) { return $false }
        $fingerprint = (@($serverScript, $blueprintModule) | ForEach-Object {
            (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash.ToLowerInvariant()
        }) -join ':'
        if ($health.codeFingerprint -ne $fingerprint) { return $false }
        $response = Invoke-WebRequest -Uri ($baseUrl + $previewPath) -UseBasicParsing -TimeoutSec 2
        return ($response.StatusCode -eq 200 -and $response.Content.Contains('id="project-preview"'))
    }
    catch { return $false }
}

function Test-LocalPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $connection = $client.ConnectAsync('127.0.0.1', $Port)
        return ($connection.Wait(250) -and $client.Connected)
    }
    catch { return $false }
    finally { $client.Dispose() }
}

try {
    $port = $null
    foreach ($candidate in 3000..3010) {
        if ((Test-LocalPort $candidate) -and (Test-ProjectPreview $candidate)) {
            $port = $candidate
            break
        }
    }

    if ($null -eq $port) {
        foreach ($candidate in 3000..3010) {
            if (-not (Test-LocalPort $candidate)) {
                $port = $candidate
                break
            }
        }
        if ($null -eq $port) { throw 'Ports 3000-3010 are occupied.' }

        $node = Get-Command node.exe -ErrorAction Stop
        $serverErrorLog = Join-Path $env:TEMP ('995911-preview-' + [guid]::NewGuid().ToString('N') + '.log')
        $oldPort = $env:TREE_LOCAL_PREVIEW_PORT
        try {
            $env:TREE_LOCAL_PREVIEW_PORT = [string]$port
            $serverProcess = Start-Process -FilePath $node.Source -ArgumentList ('"{0}"' -f $serverScript) -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardError $serverErrorLog
        }
        finally { $env:TREE_LOCAL_PREVIEW_PORT = $oldPort }

        $ready = $false
        for ($attempt = 0; $attempt -lt 40 -and -not $ready; $attempt++) {
            Start-Sleep -Milliseconds 250
            $ready = Test-ProjectPreview $port
            if ($serverProcess.HasExited) { break }
        }
        if (-not $ready) {
            if (Test-Path -LiteralPath $serverErrorLog) {
                $serverError = Get-Content -LiteralPath $serverErrorLog -Raw
                if ($serverError) { throw ('Preview startup failed: ' + $serverError.Trim()) }
            }
            throw 'Preview server did not become ready.'
        }
    }

    $previewUrl = "http://127.0.0.1:$port$previewPath"
    Write-Output $previewUrl
    if (-not $NoBrowser) { Start-Process -FilePath $previewUrl }
    exit 0
}
catch {
    Write-Host ('Preview launch failed: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
