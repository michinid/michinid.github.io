<#
  코드서핑 서버 배포 (Windows).

  GitHub Actions 가 게임 파일을 zip 으로 올린 뒤 이 스크립트를 실행한다.
  손으로 돌릴 때도 같은 인자를 쓴다.

      .\windows-deploy.ps1 -Root C:\codesurfing -Payload C:\codesurfing\_deploy\payload.zip

  게임은 빌드가 없는 정적 사이트라 배치와 Caddy 리로드만 한다.
  서버에는 git 도 소스도 두지 않는다.

  이 파일은 UTF-8 BOM 으로 저장해야 한다.
  서버의 PowerShell 5.1 은 BOM 이 없으면 UTF-8 을 시스템 코드페이지(CP949)로
  읽어서 한글 문구가 전부 깨진다. (coteum 배포에서 실제로 확인된 동작)
#>
param(
    [string]$Root = 'C:\codesurfing',
    [Parameter(Mandatory = $true)][string]$Payload
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$deployRoot = Join-Path $Root '_deploy'
$stage = Join-Path $deployRoot 'stage'
$webDir = Join-Path $Root 'web'

function Say([string]$text) {
    Write-Host ''
    Write-Host "== $text" -ForegroundColor Cyan
}

# 네이티브 명령은 PowerShell 의 오류 처리와 맞물리지 않는다.
# stderr 한 줄만 나와도 $ErrorActionPreference='Stop' 이 걸리므로
# cmd 로 감싸 출력만 받고 종료 코드로 성공을 판정한다.
function Invoke-Native([string]$command, [string]$workDir = $null) {
    $prev = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        if ($workDir) { Push-Location $workDir }
        $output = & cmd.exe /c "$command 2>&1"
        $code = $LASTEXITCODE
        if ($workDir) { Pop-Location }
    }
    finally { $ErrorActionPreference = $prev }

    $output | ForEach-Object { Write-Host "   $_" }
    if ($code -ne 0) { throw "명령 실패 (종료 코드 $code): $command" }
    return $output
}

# robocopy 는 0~7 이 정상이다. 1=복사함, 2=여분 삭제, 3=둘 다.
# 8 이상만 실패로 본다. 이걸 모르면 정상 배포가 실패로 잡힌다.
function Invoke-Robocopy([string]$from, [string]$to, [string[]]$extra) {
    $rcArgs = @($from, $to) + $extra + @('/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:2', '/W:2')
    & robocopy.exe @rcArgs | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy 실패 (종료 코드 $LASTEXITCODE): $from -> $to" }
}

# ── 압축 해제 ─────────────────────────────────
Say '배포 파일 펼치기'
if (-not (Test-Path $Payload)) { throw "배포 파일이 없습니다: $Payload" }
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stage | Out-Null
Expand-Archive -Path $Payload -DestinationPath $stage -Force
Write-Host "   $stage"

# ── Caddy 설정 ────────────────────────────────
# 설정이 실제로 바뀌었을 때만 리로드한다. 매번 리로드하면
# 다른 도메인(coteum, krpatcharchive 등)까지 같이 흔든다.
$caddySrc = Join-Path $stage 'caddy\codesurfing.caddy'
if (Test-Path $caddySrc) {
    $caddyDst = 'C:\caddy\codesurfing.caddy'
    $changed = -not (Test-Path $caddyDst) -or
               (Get-FileHash $caddySrc).Hash -ne (Get-FileHash $caddyDst).Hash
    if ($changed) {
        Say 'Caddy 설정 갱신'
        Copy-Item $caddySrc $caddyDst -Force
        Invoke-Native 'caddy.exe validate --config C:\caddy\Caddyfile --adapter caddyfile' 'C:\caddy'
        Invoke-Native 'caddy.exe reload --config C:\caddy\Caddyfile --adapter caddyfile' 'C:\caddy'
    }
    else {
        Write-Host '   변경 없음'
    }
}

# ── 게임 배치 ─────────────────────────────────
Say '게임 배치'
$webSrc = Join-Path $stage 'web'
if (-not (Test-Path (Join-Path $webSrc 'index.html')))    { throw 'index.html 이 없습니다' }
if (-not (Test-Path (Join-Path $webSrc 'js\stages.js')))  { throw 'stages.js 가 없습니다' }

New-Item -ItemType Directory -Force -Path $webDir | Out-Null
# /MIR 로 지운다. 저장소에서 삭제된 파일이 서버에 남으면 안 된다.
Invoke-Robocopy $webSrc $webDir @('/MIR')
Write-Host "   $webDir"

Write-Host ''
Write-Host '배포 완료' -ForegroundColor Green
