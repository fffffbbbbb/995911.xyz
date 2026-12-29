param(
    [Parameter(Mandatory = $true)]
    [string]$ArchivePath,
    [string]$OutputPath = '..\脚本\数据\错误码问题库.json'
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (-not (Test-Path -LiteralPath $ArchivePath -PathType Leaf)) {
    throw "找不到问题库压缩包：$ArchivePath"
}

$archive = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $ArchivePath).Path)
try {
    $prefix = '星际公民问题库_分享版/'
    $cardsEntry = $archive.GetEntry($prefix + '知识库/cards_cn.jsonl')
    $indexEntry = $archive.GetEntry($prefix + '问题库/00_总索引.md')
    if (-not $cardsEntry -or -not $indexEntry) {
        throw '压缩包缺少 cards_cn.jsonl 或问题库总索引。'
    }

    $indexReader = [System.IO.StreamReader]::new($indexEntry.Open(), [System.Text.Encoding]::UTF8)
    try { $indexText = $indexReader.ReadToEnd() } finally { $indexReader.Dispose() }
    $snapshotMatch = [regex]::Match($indexText, '生成时间：(?<date>\d{4}-\d{2}-\d{2})')
    if (-not $snapshotMatch.Success) { throw '无法从问题库索引读取快照日期。' }
    $snapshotDate = $snapshotMatch.Groups['date'].Value

    $selectionPattern = [regex]::new(
        '(?i)(?:\berror(?:\s*code)?\s*[:#-]?\s*\d{3,10}\b|\bcode\s*[:#-]?\s*\d{3,10}\b|错误(?:码|代码)?\s*[:：#-]?\s*\d{3,10})'
    )
    $codePatterns = @(
        [regex]::new('(?i)\b(?:error(?:\s*code)?|code)\s*[:#-]?\s*(?<code>\d{3,10}|0x[0-9a-f]{4,10})\b'),
        [regex]::new('(?i)错误(?:码|代码)?\s*[:：#-]?\s*(?<code>\d{3,10})'),
        [regex]::new('(?i)\b(?<code>0x[0-9a-f]{6,10})\b')
    )

    $records = [System.Collections.Generic.List[object]]::new()
    $seen = [System.Collections.Generic.HashSet[string]]::new([System.StringComparer]::OrdinalIgnoreCase)
    $reader = [System.IO.StreamReader]::new($cardsEntry.Open(), [System.Text.Encoding]::UTF8)
    $sourceCount = 0
    try {
        while (-not $reader.EndOfStream) {
            $line = $reader.ReadLine()
            if ([string]::IsNullOrWhiteSpace($line)) { continue }
            $sourceCount++
            $card = $line | ConvertFrom-Json
            $cn = $card.cn
            $titleOriginal = [string]$card.title
            $symptomOriginal = [string]$card.phenom
            $title = [string]$cn.title
            $symptom = [string]$cn.phenom
            $searchSource = @($titleOriginal, $symptomOriginal, $title, $symptom) -join ' '
            $isCrashErrorCategory = [string]$card.topic -eq '崩溃闪退与报错'
            if (-not $isCrashErrorCategory -and -not $selectionPattern.IsMatch($searchSource)) { continue }

            $recordId = [string]$card.uid
            $url = [string]$card.url
            $dedupeKey = if (-not [string]::IsNullOrWhiteSpace($url)) { $url.TrimEnd('/') } else { $recordId }
            if (-not $seen.Add($dedupeKey)) { continue }

            $codes = [System.Collections.Generic.List[string]]::new()
            foreach ($pattern in $codePatterns) {
                foreach ($match in $pattern.Matches($searchSource)) {
                    $value = $match.Groups['code'].Value
                    if ($value -match '^0x') { $value = $value.ToUpperInvariant() }
                    if (-not [string]::IsNullOrWhiteSpace($value) -and -not $codes.Contains($value)) {
                        $codes.Add($value)
                    }
                }
            }

            $meta = $card.meta
            $priority = 9
            if ($null -ne $card.p) { $priority = [int]$card.p }
            $sourceLabel = [string]$meta.source
            if ([string]::IsNullOrWhiteSpace($sourceLabel)) { $sourceLabel = [string]$card.kind }
            $date = [string]$meta.date
            $dateLabel = if ($date) { $date } else { '日期未标注' }

            $records.Add([pscustomobject][ordered]@{
                id = $recordId
                codes = @($codes)
                kind = [string]$card.kind
                source = $sourceLabel
                topic = [string]$card.topic
                priority = $priority
                status = [string]$card.status_cn
                version = [string]$meta.env
                reportedAt = $date
                dateLabel = $dateLabel
                votes = if ($null -ne $meta.votes) { [int]$meta.votes } else { $null }
                reproduced = if ($null -ne $meta.rep) { [int]$meta.rep } else { $null }
                notReproduced = if ($null -ne $meta.nonrep) { [int]$meta.nonrep } else { $null }
                title = if ($title) { $title } else { $titleOriginal }
                titleOriginal = $titleOriginal
                symptom = $symptom
                cause = [string]$cn.cause
                resolution = [string]$cn.sol
                url = $url
            })
        }
    } finally { $reader.Dispose() }

    $payload = [ordered]@{
        snapshotDate = $snapshotDate
        sourceTotal = $sourceCount
        recordCount = $records.Count
        selection = '完整收录“崩溃闪退与报错”分类，并从其他分类纳入标题或现象中明确出现错误码的记录。'
        translationNote = '中文字段来自分享版问题库的机器翻译整理。根因未公布或未记录时保持空白，不自行推断。请以原帖和当前游戏版本为准。'
        records = @($records)
    }

    $resolvedOutput = if ([System.IO.Path]::IsPathRooted($OutputPath)) {
        [System.IO.Path]::GetFullPath($OutputPath)
    } else {
        [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot $OutputPath))
    }
    $outputDirectory = [System.IO.Path]::GetDirectoryName($resolvedOutput)
    [System.IO.Directory]::CreateDirectory($outputDirectory) | Out-Null
    $json = ConvertTo-Json -InputObject $payload -Depth 8 -Compress
    [System.IO.File]::WriteAllText($resolvedOutput, $json, [System.Text.UTF8Encoding]::new($false))
    Write-Output "快照日期：$snapshotDate"
    Write-Output "源卡片：$sourceCount"
    Write-Output "错误相关记录：$($records.Count)"
    Write-Output "输出文件：$resolvedOutput"
} finally {
    $archive.Dispose()
}
