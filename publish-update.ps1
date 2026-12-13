param(
    [Parameter(Mandatory=$true)]
    [string]$Version
)

$ErrorActionPreference = "Stop"
$Root = "E:\MyApps\apna-khata"
$PcFolder = Join-Path $Root "PC App"
$MobileFolder = Join-Path $Root "Mobile App"

New-Item -ItemType Directory -Force -Path $PcFolder | Out-Null
New-Item -ItemType Directory -Force -Path $MobileFolder | Out-Null

Write-Host "=== 1. Updating version to $Version ===" -ForegroundColor Cyan
foreach ($pkg in @("$Root\pc-app\package.json", "$Root\android-app\package.json")) {
    if (Test-Path $pkg) {
        $json = Get-Content $pkg -Raw | ConvertFrom-Json
        $json.version = $Version
        $json | ConvertTo-Json -Depth 20 | Set-Content $pkg -Encoding UTF8
    }
}

$updateSvc = "$Root\android-app\src\services\updateService.ts"
if (Test-Path $updateSvc) {
    (Get-Content $updateSvc -Raw) -replace 'APP_VERSION\s*=\s*[''"][^''"]+[''"]', "APP_VERSION = '$Version'" | Set-Content $updateSvc -Encoding UTF8
}

Write-Host "=== 2. Building Windows PC Installer ===" -ForegroundColor Cyan
Set-Location "$Root\pc-app"
npm run build
npx electron-builder --win --publish never

$latestExe = Get-ChildItem "$Root\pc-app\release\*.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($latestExe) {
    Copy-Item $latestExe.FullName "$PcFolder\Apna-Khata-PC-Setup.exe" -Force
    Write-Host "Saved PC Installer -> $PcFolder\Apna-Khata-PC-Setup.exe" -ForegroundColor Green
}

Write-Host "=== 3. Building Android APK ===" -ForegroundColor Cyan
Set-Location "$Root\android-app"
npm run build
npx cap sync android
Set-Location "$Root\android-app\android"
.\gradlew assembleRelease

$apkPath = "$Root\android-app\android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apkPath)) {
    $apkPath = "$Root\android-app\android\app\build\outputs\apk\release\app-release-unsigned.apk"
}
if (Test-Path $apkPath) {
    Copy-Item $apkPath "$MobileFolder\Apna-Khata-Android.apk" -Force
    Write-Host "Saved Android APK -> $MobileFolder\Apna-Khata-Android.apk" -ForegroundColor Green
}

Write-Host "=== 4. Pushing Code & Publishing GitHub Release v$Version ===" -ForegroundColor Cyan
Set-Location $Root
git add .
git commit -m "Release v$Version" -q
git push origin main

$assets = @()
if (Test-Path "$PcFolder\Apna-Khata-PC-Setup.exe") { $assets += "$PcFolder\Apna-Khata-PC-Setup.exe" }
if (Test-Path "$MobileFolder\Apna-Khata-Android.apk") { $assets += "$MobileFolder\Apna-Khata-Android.apk" }
Get-ChildItem "$Root\pc-app\release\latest.yml", "$Root\pc-app\release\*.blockmap" -ErrorAction SilentlyContinue | ForEach-Object {
    $assets += $_.FullName
}

if (Get-Command gh -ErrorAction SilentlyContinue) {
    gh release create "v$Version" $assets --repo Clerisys-Solution/apna-khata-release --title "Apna Khata v$Version" --notes "Release v$Version for Windows PC and Android"
    Write-Host "Published v$Version to Clerisys-Solution/apna-khata-release!" -ForegroundColor Green
} else {
    Write-Host "Installers ready in 'PC App' and 'Mobile App'. Upload them manually to https://github.com/Clerisys-Solution/apna-khata-release/releases/new (Tag: v$Version)." -ForegroundColor Yellow
}
