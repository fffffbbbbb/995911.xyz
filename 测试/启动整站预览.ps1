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
        $client.Connect('127.0.0.1', 3000)
        return $true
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

        $node = Get-Command node.exe -ErrorAction SilentlyContinue
        if (-not $node) {
            throw 'Node.js was not found. Install Node.js or start 本地预览服务器.mjs manually.'
        }

        Start-Process -FilePath $node.Source -ArgumentList '本地预览服务器.mjs' -WorkingDirectory $projectRoot -WindowStyle Hidden

        $ready = $false
        for ($attempt = 0; $attempt -lt 40 -and -not $ready; $attempt++) {
            Start-Sleep -Milliseconds 250
            $ready = Test-ProjectPreview
        }

        if (-not $ready) {
            throw 'The local server did not serve the preview page within 10 seconds.'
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
