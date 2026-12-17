# Chạy 1 bấm: bật web (port 3500) + tạo link công khai Cloudflare. Đóng cửa sổ này = tắt link.
Set-Location $PSScriptRoot
$cf = (Get-Command cloudflared -ErrorAction SilentlyContinue).Source
if (-not $cf) { $cf = "C:\Program Files (x86)\cloudflared\cloudflared.exe" }
if (-not (Test-Path $cf)) { Write-Host "Chưa cài cloudflared. Tải tại https://github.com/cloudflare/cloudflared/releases rồi chạy lại." -ForegroundColor Red; pause; exit 1 }
if (-not (Test-Path "node_modules")) { Write-Host "Cài thư viện lần đầu..."; npm install }

if (-not (Get-NetTCPConnection -LocalPort 3500 -State Listen -ErrorAction SilentlyContinue)) {
  Write-Host "Đang bật web..."
  Start-Process cmd -ArgumentList '/c','title WEB-3500 (dong cua so nay = tat web) && npm run dev' -WorkingDirectory $PSScriptRoot
}
for ($i = 0; $i -lt 90 -and -not (Get-NetTCPConnection -LocalPort 3500 -State Listen -ErrorAction SilentlyContinue); $i++) { Start-Sleep 1 }
Write-Host "Web chạy tại http://localhost:3500" -ForegroundColor Green

$log = Join-Path $env:TEMP "cf-tunnel-web3500.log"
for ($lan = 1; $lan -le 3; $lan++) {
  Remove-Item $log -ErrorAction SilentlyContinue
  $p = Start-Process $cf -ArgumentList 'tunnel','--url','http://localhost:3500','--no-autoupdate','--protocol','http2','--logfile',$log -WindowStyle Minimized -PassThru
  $url = $null
  for ($i = 0; $i -lt 30 -and -not $url; $i++) { Start-Sleep 1; if (Test-Path $log) { $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1; if ($m) { $url = $m.Matches[0].Value } } }
  if (-not $url) { Write-Host "Chưa tạo được link (lần $lan)..." -ForegroundColor Yellow; Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue; continue }
  Write-Host "Đã tạo link, đang chờ Cloudflare mở link (tối đa 2 phút)..."
  $ok = $false
  for ($i = 0; $i -lt 24 -and -not $ok; $i++) { Start-Sleep 5; $ok = [bool](Resolve-DnsName ($url -replace 'https://','') -Server 1.1.1.1 -ErrorAction SilentlyContinue) }
  if ($ok) {
    Write-Host ""; Write-Host "LINK CÔNG KHAI (gửi cho mọi người):" -ForegroundColor Green; Write-Host $url -ForegroundColor Cyan
    Set-Clipboard $url; Write-Host "(đã chép link vào clipboard)"; Start-Process $url
    Write-Host ""; Write-Host "Giữ cửa sổ này mở. Đóng cửa sổ = tắt link. Đăng nhập bằng tài khoản trong TAI-KHOAN-THU.txt"
    Wait-Process -Id $p.Id; exit
  }
  Write-Host "Cloudflare chưa mở link này, thử tạo link mới (lần $lan/3)..." -ForegroundColor Yellow
  Stop-Process -Id $p.Id -Force -ErrorAction SilentlyContinue
}
Write-Host "Cloudflare chưa cấp được link công khai lúc này. Thử lại sau vài phút." -ForegroundColor Red
pause
