# Build the signed Android APK -> dist\Fitnie-<version>.apk
#   powershell -ExecutionPolicy Bypass -File tools\build-apk.ps1 [-Install]
#   -Install : also install it on the phone connected with adb (USB or Wi-Fi)
param([switch]$Install)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $env:JAVA_HOME) {
  $jdk = Get-ChildItem 'C:\Program Files\Eclipse Adoptium' -Directory -Filter 'jdk-21*' -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($jdk) { $env:JAVA_HOME = $jdk.FullName }
}
if (-not $env:JAVA_HOME) { throw 'JDK 21 not found: install Temurin 21 or set JAVA_HOME' }
# Thai Windows locale makes Java use the Buddhist calendar (year 2569) -> zip date errors in Gradle
$env:JAVA_TOOL_OPTIONS = '-Duser.language=en -Duser.country=US'
if (-not (Test-Path 'android\keystore.properties')) { Write-Warning 'android\keystore.properties missing: the APK will not be signed' }

$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
Write-Host "== web build (v$version)"
node tools/build.mjs
if ($LASTEXITCODE -ne 0) { throw 'web build failed' }
Write-Host '== capacitor sync'
npx cap sync android
if ($LASTEXITCODE -ne 0) { throw 'cap sync failed' }

Write-Host '== gradle assembleRelease'
Push-Location android
try {
  .\gradlew.bat assembleRelease
  if ($LASTEXITCODE -ne 0) { throw 'gradle build failed' }
} finally { Pop-Location }

$apk = 'android\app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $apk)) { throw "no APK at $apk" }
New-Item -ItemType Directory -Force dist | Out-Null
$out = "dist\Fitnie-$version.apk"
Copy-Item $apk $out -Force
$mb = [math]::Round((Get-Item $out).Length / 1MB, 1)
Write-Host "== done: $out ($mb MB)"

if ($Install) {
  $adb = Join-Path (Split-Path $root -Parent) '3D model\PhoneScan3D\tools\platform-tools\adb.exe'
  if (-not (Test-Path $adb)) { $adb = 'adb' }
  & $adb install -r $out
}
