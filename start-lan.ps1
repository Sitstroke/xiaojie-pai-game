param([int]$Port = 3000)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Write-Host '未检测到 Node.js，请先安装 Node.js 18+ 后重试'; exit 1 }

if (-not (Test-Path (Join-Path $root 'node_modules'))) {
    $npm = Join-Path $env:ProgramFiles 'nodejs\npm.cmd'
    Write-Host '首次运行，正在安装依赖...'
    & $npm install --no-audit --no-fund | Out-Null
}

$listen = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if (-not $listen) {
    Start-Process -FilePath $node -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $root 'server.out.log') -RedirectStandardError (Join-Path $root 'server.err.log')
    Start-Sleep -Seconds 2
    $listen = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
}
if (-not $listen) { Write-Host '启动失败，查看 server.err.log'; exit 1 }

Write-Host ''
Write-Host '===== 小姐牌游戏 已启动 =====' -ForegroundColor Green
Write-Host '同一 Wi-Fi / 同一网段的电脑和手机，用浏览器打开下面任一地址：' -ForegroundColor Yellow
Get-NetAdapter | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -notmatch 'VPN|Tunnel|Virtual|Tailscale|Hyper-V|Loopback|aTrust' } | ForEach-Object {
    Get-NetIPAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
        Where-Object { $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '127.*' } |
        ForEach-Object { Write-Host ("  http://{0}:{1}    ({2})" -f $_.IPAddress, $Port, $_.InterfaceAlias) -ForegroundColor Cyan }
}
Write-Host '玩法：一人点“创建房间”得到 4 位房间码，其他人输入房间码“加入房间”。'
Write-Host ('本机浏览器也可用 http://localhost:{0}' -f $Port)

