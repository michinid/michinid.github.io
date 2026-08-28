<#
  우꼼게임즈 서버 배포 (Windows).

  GitHub Actions 가 게임 파일을 zip 으로 올린 뒤 이 스크립트를 실행한다.
  손으로 돌릴 때도 같은 인자를 쓴다.

      .\windows-deploy.ps1 -Game coding-surfing -Payload C:\wooggomgames\_deploy\coding-surfing\payload.zip

  -Game 은 서버 폴더 이름이자 URL 경로다. 저장소 폴더(codesurfing)와 다르다.
  손으로 돌릴 때 여기를 틀리면 엉뚱한 폴더에 배포된다.

  게임마다 이 스크립트를 그대로 재사용한다. -Game 만 바꾸면 된다.

  ── 이 스크립트가 건드리는 곳 ──────────────────────────
      C:\wooggomgames\_deploy\<게임>\stage\   (작업 폴더, 매번 새로 만듦)
      C:\wooggomgames\web\<게임>\             (서비스 폴더)

  그 밖의 경로는 손대지 않는다. 특히 Caddy 설정과 다른 게임 폴더는
  건드리지 않는다. 게임이 여러 개라서, 한 게임의 배포가 공용 설정을
  덮어쓰면 서로 충돌하기 때문이다.
  Caddy 설정은 최초에 한 번만 손으로 배치한다 (docs/SERVER_SETUP.md).

  이 파일은 UTF-8 BOM 으로 저장해야 한다.
  서버의 PowerShell 5.1 은 BOM 이 없으면 UTF-8 을 시스템 코드페이지(CP949)로
  읽어서 한글 문구가 전부 깨진다. (coteum 배포에서 실제로 확인된 동작)
#>
param(
    [string]$Root = 'C:\wooggomgames',
    [Parameter(Mandatory = $true)][string]$Game,
    [Parameter(Mandatory = $true)][string]$Payload
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

# 게임 이름이 경로를 벗어나지 못하게 막는다.
# 이 값은 워크플로우에서 오지만, 손으로 돌릴 때 오타 하나로
# 엉뚱한 폴더를 /MIR 로 밀어버리는 일이 없어야 한다.
if ($Game -notmatch '^[a-z0-9][a-z0-9-]*$') {
    throw "게임 이름이 올바르지 않습니다: '$Game' (영소문자, 숫자, 하이픈만)"
}

$stage = Join-Path (Join-Path $Root "_deploy\$Game") 'stage'
$webDir = Join-Path (Join-Path $Root 'web') $Game

function Say([string]$text) {
    Write-Host ''
    Write-Host "== $text" -ForegroundColor Cyan
}

# robocopy 는 0~7 이 정상이다. 1=복사함, 2=여분 삭제, 3=둘 다.
# 8 이상만 실패로 본다. 이걸 모르면 정상 배포가 실패로 잡힌다.
function Invoke-Robocopy([string]$from, [string]$to, [string[]]$extra) {
    $rcArgs = @($from, $to) + $extra + @('/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:2', '/W:2')
    & robocopy.exe @rcArgs | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "robocopy 실패 (종료 코드 $LASTEXITCODE): $from -> $to" }
}

# ── 압축 해제 ─────────────────────────────────
Say "배포 파일 펼치기 ($Game)"
if (-not (Test-Path $Payload)) { throw "배포 파일이 없습니다: $Payload" }
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $stage | Out-Null
Expand-Archive -Path $Payload -DestinationPath $stage -Force
Write-Host "   $stage"

# ── 검사 ──────────────────────────────────────
# /MIR 은 대상 폴더를 소스와 똑같이 맞춘다. 소스가 비어 있으면
# 서비스 중인 파일을 전부 지운다. 그런 일이 없도록 먼저 확인한다.
$webSrc = Join-Path $stage 'web'
if (-not (Test-Path $webSrc)) { throw "꾸러미에 web 폴더가 없습니다: $webSrc" }
if (-not (Test-Path (Join-Path $webSrc 'index.html'))) { throw 'index.html 이 없습니다' }

$fileCount = (Get-ChildItem $webSrc -Recurse -File).Count
if ($fileCount -lt 2) { throw "배포 파일이 $fileCount 개뿐입니다. 꾸러미가 잘못 만들어졌습니다" }
Write-Host "   파일 $fileCount 개"

# ── 배치 ──────────────────────────────────────
Say '게임 배치'
New-Item -ItemType Directory -Force -Path $webDir | Out-Null
# /MIR 로 지운다. 저장소에서 삭제된 파일이 서버에 남으면 안 된다.
# 대상이 이 게임 폴더 하나뿐이라 다른 게임에는 영향이 없다.
Invoke-Robocopy $webSrc $webDir @('/MIR')
Write-Host "   $webDir"

Write-Host ''
Write-Host "$Game 배포 완료" -ForegroundColor Green
