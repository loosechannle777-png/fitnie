# Fitnie: put the web app online with GitHub Pages (free) -> https://<your-name>.github.io/fitnie/
# and (with -Release) attach the Android APK from dist\ to a GitHub Release so phones can download it.
# Needs the GitHub CLI logged in ("gh auth login"). Run:
#   powershell -ExecutionPolicy Bypass -File publish.ps1            (web app only)
#   powershell -ExecutionPolicy Bypass -File publish.ps1 -Release   (web app + APK release)
# Run it again after any change to publish the new version.
param([switch]$Release)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$repo = 'fitnie'

function Invoke-Cmd([string]$line, [switch]$Quiet) {
  $t = cmd /c "$line 2>&1" | Out-String
  if ($LASTEXITCODE -ne 0 -and -not $Quiet) { Write-Host $t; throw "failed: $line" }
  return @{ ok = ($LASTEXITCODE -eq 0); text = $t.Trim() }
}

Write-Host '== GitHub account'
$login = (Invoke-Cmd 'gh api user --jq .login').text
$uid = (Invoke-Cmd 'gh api user --jq .id').text
Write-Host $login

Write-Host '== App links (share button + APK download) in src\js\config.js'
$cfgPath = Join-Path $PSScriptRoot 'src\js\config.js'
$cfg = [IO.File]::ReadAllText($cfgPath)
$appUrl = 'https://' + $login.ToLower() + '.github.io/' + $repo + '/'
$apkUrl = 'https://github.com/' + $login + '/' + $repo + '/releases/latest/download/Fitnie.apk'
$cfgNew = [regex]::Replace($cfg, "export const APP_URL = '[^']*';", "export const APP_URL = '$appUrl';")
$cfgNew = [regex]::Replace($cfgNew, "export const APK_URL = '[^']*';", "export const APK_URL = '$apkUrl';")
if ($cfgNew -ne $cfg) {
  [IO.File]::WriteAllText($cfgPath, $cfgNew, (New-Object Text.UTF8Encoding $false))
  Write-Host 'updated - rebuild the APK (tools\build-apk.ps1) so it shares the right link' -ForegroundColor Yellow
} else { Write-Host 'ok' }

Write-Host '== Local git repository'
if (-not (Test-Path .git)) { Invoke-Cmd 'git init -q -b main' | Out-Null }
Invoke-Cmd "git config user.name `"$login`"" | Out-Null
Invoke-Cmd "git config user.email `"$uid+$login@users.noreply.github.com`"" | Out-Null
Invoke-Cmd 'git add -A' | Out-Null
$staged = (Invoke-Cmd 'git diff --cached --name-only').text
if ($staged -match '\.cf-token|\.anthropic-key|\.dev\.vars|keystore\.properties|\.jks|\.secrets') { throw 'A secret file is staged - aborting (check .gitignore)' }
if ((Invoke-Cmd 'git status --porcelain').text) {
  Invoke-Cmd 'git commit -q -m "Update Fitnie" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"' | Out-Null
  Write-Host 'committed'
} else { Write-Host 'nothing new to commit' }

Write-Host '== GitHub repository'
$hasRemote = (Invoke-Cmd 'git remote get-url origin' -Quiet).ok
if (-not $hasRemote) {
  if ((Invoke-Cmd "gh repo view $login/$repo --json name" -Quiet).ok) {
    Invoke-Cmd "git remote add origin https://github.com/$login/$repo.git" | Out-Null
  } else {
    Invoke-Cmd "gh repo create $repo --public --description `"Fitnie - run tracker + calorie diary (PWA + Android)`" --source . --remote origin" | Out-Null
    Write-Host "created github.com/$login/$repo"
  }
}

Write-Host '== GitHub Pages (built by GitHub Actions)'
$pages = Invoke-Cmd "gh api repos/$login/$repo/pages" -Quiet
if (-not $pages.ok) {
  $en = Invoke-Cmd "gh api -X POST repos/$login/$repo/pages -f build_type=workflow" -Quiet
  if (-not $en.ok) { Write-Host '(will retry after the first push)' }
} elseif ($pages.text -notmatch '"build_type":\s*"workflow"') {
  Invoke-Cmd "gh api -X PUT repos/$login/$repo/pages -f build_type=workflow" | Out-Null
}

Write-Host '== Upload'
Invoke-Cmd 'git push -q -u origin main' | Out-Null
if (-not (Invoke-Cmd "gh api repos/$login/$repo/pages" -Quiet).ok) {
  Invoke-Cmd "gh api -X POST repos/$login/$repo/pages -f build_type=workflow" | Out-Null
  Invoke-Cmd "gh workflow run pages.yml --repo $login/$repo" | Out-Null
}

if ($Release) {
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  $apk = "dist\Fitnie-$version.apk"
  if (-not (Test-Path $apk)) { throw "build the APK first: tools\build-apk.ps1 ($apk not found)" }
  Write-Host "== GitHub Release v$version"
  # always upload under the same name, so .../releases/latest/download/Fitnie.apk is a link that never changes
  $up = 'dist\Fitnie.apk'
  Copy-Item -LiteralPath $apk -Destination $up -Force
  $notes = 'Android: open ' + $apkUrl + ' on the phone, then open the file (allow installing from this source). iPhone: open ' + $appUrl + ' in Safari -> Share -> Add to Home Screen.'
  if ((Invoke-Cmd "gh release view v$version --repo $login/$repo" -Quiet).ok) {
    Invoke-Cmd "gh release upload v$version $up --clobber --repo $login/$repo" | Out-Null
  } else {
    Invoke-Cmd "gh release create v$version $up --repo $login/$repo --title `"Fitnie $version`" --notes `"$notes`"" | Out-Null
  }
  Write-Host "APK for friends: $apkUrl"
}
Write-Host ''
Write-Host "Done. In 1-2 minutes the app is at: $appUrl" -ForegroundColor Green
Write-Host "Progress: https://github.com/$login/$repo/actions"
