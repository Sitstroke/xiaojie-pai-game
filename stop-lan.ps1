param([int]$Port = 3000)
$pids = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { $_.OwningProcess } | Select-Object -Unique
if (-not $pids) { Write-Host "端口 $Port 没有运行中的游戏服务"; exit 0 }
foreach ($p in $pids) { Stop-Process -Id $p -Force; Write-Host "已停止游戏服务 PID $p" }
