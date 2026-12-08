param(
    [int]$Port = 5173,
    [string]$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$mimeTypes = @{
    '.html' = 'text/html; charset=utf-8'
    '.htm'  = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.mjs'  = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.jpeg' = 'image/jpeg'
    '.gif'  = 'image/gif'
    '.webp' = 'image/webp'
    '.ico'  = 'image/x-icon'
    '.mp3'  = 'audio/mpeg'
    '.wav'  = 'audio/wav'
    '.ogg'  = 'audio/ogg'
    '.woff' = 'font/woff'
    '.woff2'= 'font/woff2'
    '.ttf'  = 'font/ttf'
}

function Get-LatestVersionStamp {
    param([string]$BaseDir)
    $maxTicks = 0L
    $targets = @(
        (Join-Path $BaseDir 'index.html'),
        (Join-Path $BaseDir 'css'),
        (Join-Path $BaseDir 'js')
    )
    foreach ($t in $targets) {
        if (Test-Path -LiteralPath $t -PathType Leaf) {
            $ticks = (Get-Item -LiteralPath $t).LastWriteTimeUtc.Ticks
            if ($ticks -gt $maxTicks) { $maxTicks = $ticks }
        } elseif (Test-Path -LiteralPath $t -PathType Container) {
            foreach ($f in Get-ChildItem -LiteralPath $t -File -Recurse -ErrorAction SilentlyContinue) {
                if ($f.LastWriteTimeUtc.Ticks -gt $maxTicks) { $maxTicks = $f.LastWriteTimeUtc.Ticks }
            }
        }
    }
    return $maxTicks.ToString()
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Output "Preview server listening on http://localhost:$Port/ (root: $Root)"

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response
        try {
            $rawPath = $request.Url.AbsolutePath
            if ($rawPath -eq '/__version') {
                $ver = Get-LatestVersionStamp -BaseDir $Root
                $bytes = [System.Text.Encoding]::UTF8.GetBytes($ver)
                $response.ContentType = 'text/plain; charset=utf-8'
                $response.Headers.Add('Cache-Control', 'no-store')
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
                continue
            }

            $relPath = [System.Uri]::UnescapeDataString($rawPath.TrimStart('/'))
            if ([string]::IsNullOrEmpty($relPath)) { $relPath = 'index.html' }
            $fullPath = Join-Path $Root ($relPath -replace '/', '\')
            if (Test-Path -LiteralPath $fullPath -PathType Container) {
                $fullPath = Join-Path $fullPath 'index.html'
            }
            if (Test-Path -LiteralPath $fullPath -PathType Leaf) {
                $ext = [System.IO.Path]::GetExtension($fullPath).ToLowerInvariant()
                $response.ContentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }
                $response.Headers.Add('Cache-Control', 'no-store')
                $bytes = [System.IO.File]::ReadAllBytes($fullPath)
                $response.ContentLength64 = $bytes.Length
                $response.OutputStream.Write($bytes, 0, $bytes.Length)
            } else {
                $response.StatusCode = 404
                $msg = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $relPath")
                $response.ContentLength64 = $msg.Length
                $response.OutputStream.Write($msg, 0, $msg.Length)
            }
        } catch {
            $response.StatusCode = 500
        } finally {
            $response.OutputStream.Close()
        }
    }
} finally {
    $listener.Stop()
}
