param(
  [switch]$SkipGitPush,
  [switch]$InteractiveInstaller,
  [switch]$SkipAndroidApk
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $RepoRoot

Write-Host "=== Apna Khata Automated Build, Release & Auto-Reinstall Pipeline ===" -ForegroundColor Cyan

# 1. Read & bump patch version across pc-app/package.json, android-app/package.json, updateService.ts, build.gradle
$pcPkgPath = Join-Path $RepoRoot "pc-app/package.json"
$androidPkgPath = Join-Path $RepoRoot "android-app/package.json"
$updateServicePath = Join-Path $RepoRoot "android-app/src/services/updateService.ts"
$gradlePath = Join-Path $RepoRoot "android-app/android/app/build.gradle"

$pcPkg = Get-Content $pcPkgPath -Raw | ConvertFrom-Json
$parts = $pcPkg.version.Split(".")
if ($parts.Length -lt 3) { $parts = @("1", "0", "0") }
$newPatch = ([int]$parts[2]) + 1
$newVersion = "$($parts[0]).$($parts[1]).$newPatch"

Write-Host "Bumping version: $($pcPkg.version) -> $newVersion" -ForegroundColor Yellow

# Update pc-app/package.json
$pcPkgRaw = Get-Content $pcPkgPath -Raw
$pcPkgRaw = $pcPkgRaw -replace '"version":\s*"[^"]+"', "`"version`": `"$newVersion`""
Set-Content -Path $pcPkgPath -Value $pcPkgRaw -NoNewline

# Update android-app/package.json
$androidPkgRaw = Get-Content $androidPkgPath -Raw
$androidPkgRaw = $androidPkgRaw -replace '"version":\s*"[^"]+"', "`"version`": `"$newVersion`""
Set-Content -Path $androidPkgPath -Value $androidPkgRaw -NoNewline

# Update android-app/src/services/updateService.ts
if (Test-Path $updateServicePath) {
  $updateRaw = Get-Content $updateServicePath -Raw
  $updateRaw = $updateRaw -replace "APP_VERSION\s*=\s*'[^']+'", "APP_VERSION = '$newVersion'"
  Set-Content -Path $updateServicePath -Value $updateRaw -NoNewline
}

# Update android-app/android/app/build.gradle versionCode & versionName
if (Test-Path $gradlePath) {
  $gradleRaw = Get-Content $gradlePath -Raw
  if ($gradleRaw -match "versionCode\s+(\d+)") {
    $nextCode = ([int]$Matches[1]) + 1
    $gradleRaw = $gradleRaw -replace "versionCode\s+\d+", "versionCode $nextCode"
  }
  $gradleRaw = $gradleRaw -replace 'versionName\s+"[^"]+"', "versionName `"$newVersion`""
  Set-Content -Path $gradlePath -Value $gradleRaw -NoNewline
}

# 2. Verify TypeScript & Vite builds
Write-Host "Running TypeScript checks..." -ForegroundColor Cyan
npm run lint:pc
if ($LASTEXITCODE -ne 0) { throw "lint:pc failed" }
npm run lint:android
if ($LASTEXITCODE -ne 0) { throw "lint:android failed" }

# 3. Build Windows NSIS Installer
Write-Host "Building Windows NSIS Installer (pc-app)..." -ForegroundColor Cyan
$releaseDir = Join-Path $RepoRoot "pc-app/release"
if (Test-Path $releaseDir) {
  Get-ChildItem -Path $releaseDir -Filter "*.exe" | Remove-Item -Force -ErrorAction SilentlyContinue
}
npm --prefix pc-app run dist:win
if ($LASTEXITCODE -ne 0) { throw "pc-app dist:win failed" }

$latestExe = Get-ChildItem -Path $releaseDir -Filter "*Setup*.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $latestExe) {
  $latestExe = Get-ChildItem -Path $releaseDir -Filter "*.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
}

# 4. Build Android Web Bundle, Sync Capacitor & Assemble Release APK
Write-Host "Building Android bundle & syncing Capacitor..." -ForegroundColor Cyan
npm --prefix android-app run build
if ($LASTEXITCODE -ne 0) { throw "android-app build failed" }

Push-Location (Join-Path $RepoRoot "android-app")
try {
  npx cap sync android
  if ($LASTEXITCODE -ne 0) { throw "npx cap sync android failed" }
} finally {
  Pop-Location
}

$latestApk = $null
if (-not $SkipAndroidApk) {
  Write-Host "Assembling Android Release APK..." -ForegroundColor Cyan
  Push-Location (Join-Path $RepoRoot "android-app/android")
  try {
    & .\gradlew.bat assembleRelease
    if ($LASTEXITCODE -ne 0) { throw "gradlew assembleRelease failed" }
  } finally {
    Pop-Location
  }

  $apkDir = Join-Path $RepoRoot "android-app/android/app/build/outputs/apk/release"
  $latestApk = Get-ChildItem -Path $apkDir -Filter "*.apk" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
}

# 5. Local PC Auto-Reinstall (Data preserved in %APPDATA%\ApnaKhataPC)
if ($latestExe) {
  Write-Host "Closing any running Apna Khata PC instance..." -ForegroundColor Yellow
  Get-Process -Name "Apna Khata" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Milliseconds 800

  Write-Host "Installing updated PC app: $($latestExe.Name)" -ForegroundColor Green
  if ($InteractiveInstaller) {
    Start-Process -FilePath $latestExe.FullName -Wait
  } else {
    Start-Process -FilePath $latestExe.FullName -ArgumentList "/S" -Wait
  }
} else {
  Write-Warning "No NSIS Setup .exe found in $releaseDir."
}

# 6. Local Android Auto-Reinstall via ADB (if device connected)
if ($latestApk -and (Get-Command adb -ErrorAction SilentlyContinue)) {
  $adbOutput = adb devices | Select-String "\tdevice$"
  if ($adbOutput) {
    Write-Host "ADB device detected. Installing $($latestApk.Name)..." -ForegroundColor Green
    adb install -r $latestApk.FullName
  } else {
    Write-Host "No ADB device connected; skipping USB Android install." -ForegroundColor DarkGray
  }
}

# 7. Git Tag & Push for Cloud Release Pipeline
if (-not $SkipGitPush -and (Test-Path (Join-Path $RepoRoot ".git"))) {
  Write-Host "Tagging and pushing v$newVersion to GitHub..." -ForegroundColor Cyan
  git add pc-app/package.json android-app/package.json android-app/src/services/updateService.ts android-app/android/app/build.gradle
  git commit -m "chore(release): v$newVersion"
  git tag "v$newVersion"
  git push origin main --tags
} else {
  Write-Host "Skipping Git push (either -SkipGitPush specified or .git not initialized)." -ForegroundColor DarkGray
}

Write-Host "=== Release v$newVersion Complete ===" -ForegroundColor Green
