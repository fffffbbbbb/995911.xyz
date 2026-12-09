$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $PSScriptRoot
$previewUrl = 'http://127.0.0.1:3000/%E6%B5%8B%E8%AF%95/%E9%A1%B9%E7%9B%AE%E9%A2%84%E8%A7%88%E4%B8%8E%E8%87%AA%E6%B5%8B.html'

function Test-ProjectPreview {
    try {
        $response = Invoke-WebRequest -Uri $previewUrl -UseBasicParsing -TimeoutSec 2
        return ($response.StatusCode -eq 200 -and $response.Content.Contains('id="project-preview"'))
    }
    catch {
        return $false
    }
}

function Test-LocalPort {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $connection = $client.ConnectAsync('127.0.0.1', 3000)
        return ($connection.Wait(250) -and $client.Connected)
    }
    catch {
        return $false
    }
    finally {
        $client.Dispose()
    }
}

try {
    if (-not (Test-ProjectPreview)) {
        if (Test-LocalPort) {
            throw 'Port 3000 is occupied, but it is not serving this project preview.'
        }

        $node = Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $node) {
            throw 'Node.js was not found. Install Node.js or start 本地预览服务器.mjs manually.'
        }

        $serverScript = Join-Path $projectRoot '本地预览服务器.mjs'
        if (-not (Test-Path -LiteralPath $serverScript)) {
            throw '本地预览服务器.mjs was not found beside the project.'
        }

        $serverErrorLog = Join-Path $env:TEMP '995911-preview-server-error.log'
        $serverArguments = '"{0}"' -f $serverScript
        $serverProcess = Start-Process -FilePath $node.Source -ArgumentList $serverArguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardError $serverErrorLog

        $ready = $false
        for ($attempt = 0; $attempt -lt 40 -and -not $ready; $attempt++) {
            Start-Sleep -Milliseconds 250
            $ready = Test-LocalPort
        }

        if (-not $ready) {
            if ($serverProcess.HasExited -and (Test-Path -LiteralPath $serverErrorLog)) {
                $serverError = Get-Content -LiteralPath $serverErrorLog -Raw
                if ($serverError) { throw ('本地预览服务器启动失败：' + $serverError.Trim()) }
            }
            throw 'The local server did not open port 3000 within 10 seconds.'
        }

        if (-not (Test-ProjectPreview)) {
            throw 'Port 3000 opened, but the preview page did not respond correctly.'
        }
    }

    Start-Process -FilePath $previewUrl
    exit 0
}
catch {
    Write-Host ''
    Write-Host ('Preview launcher error: ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
