# Fitnie: deploy the server to Cloudflare Workers + D1 (free plan).
# Login: put a Cloudflare API token alone in server/.cf-token (gitignored), or run "npx wrangler login" once.
# Claude API key (for food photos): put it alone in server/.anthropic-key (gitignored). Optional - without it the
# app works, only the AI buttons say "not set up yet".
#   powershell -ExecutionPolicy Bypass -File deploy.ps1
# Safe to run again; it only does what is still missing and then redeploys the code.
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$root = Split-Path -Parent $PSScriptRoot
$env:CI = '1'
if (Test-Path .cf-token) { $env:CLOUDFLARE_API_TOKEN = ([IO.File]::ReadAllText("$PSScriptRoot\.cf-token")).Trim() }

function Invoke-Wrangler([string]$cmdArgs) {
  $text = cmd /c "npx wrangler $cmdArgs 2>&1" | Out-String
  return @{ ok = ($LASTEXITCODE -eq 0); text = $text }
}
function Step([string]$msg) { Write-Host ''; Write-Host "== $msg" -ForegroundColor Magenta }

Step 'Checking tools'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js is not installed (https://nodejs.org)' }
if (-not (Test-Path node_modules)) { cmd /c "npm install 2>&1" | Out-Host }

Step 'Cloudflare login'
$who = Invoke-Wrangler 'whoami'
if (-not $who.ok -or $who.text -match 'not authenticated') {
  Write-Host 'Not logged in. Put an API token in server/.cf-token or run:  npx wrangler login' -ForegroundColor Yellow
  exit 1
}
Write-Host 'ok'

Step 'Database (D1)'
$tomlPath = "$PSScriptRoot\wrangler.toml"
$toml = [IO.File]::ReadAllText($tomlPath)
$placeholder = 'database_id = "00000000-0000-0000-0000-000000000000"'
if ($toml.Contains($placeholder)) {
  $uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
  $made = Invoke-Wrangler 'd1 create fitnie'
  $m = [regex]::Match($made.text, "database_id[`"']?\s*[:=]\s*[`"']($uuid)")
  $id = if ($m.Success) { $m.Groups[1].Value } else { '' }
  if (-not $id) {
    $list = Invoke-Wrangler 'd1 list --json'
    $j = [regex]::Match($list.text, '\[[\s\S]*\]')
    if ($j.Success) {
      $db = ($j.Value | ConvertFrom-Json) | Where-Object { $_.name -eq 'fitnie' } | Select-Object -First 1
      if ($db) { $id = $db.uuid }
    }
  }
  if (-not $id) { Write-Host $made.text; throw 'Could not create or find the D1 database "fitnie"' }
  $toml = $toml.Replace($placeholder, "database_id = `"$id`"")
  [IO.File]::WriteAllText($tomlPath, $toml)
  Write-Host "database id $id saved in wrangler.toml"
} else { Write-Host 'already set up' }

Step 'Database tables'
$mig = Invoke-Wrangler 'd1 migrations apply fitnie --remote'
Write-Host ($mig.text.Trim() -split "`n" | Select-Object -Last 6 | Out-String)
if (-not $mig.ok) { throw 'Migration failed' }

Step 'Uploading the server'
$dep = Invoke-Wrangler 'deploy'
Write-Host ($dep.text.Trim() -split "`n" | Select-Object -Last 8 | Out-String)
$u = [regex]::Match($dep.text, 'https://[A-Za-z0-9.-]+\.workers\.dev')
if (-not $dep.ok -or -not $u.Success) { throw 'Deploy failed' }
$api = $u.Value

Step 'Claude API key'
if (Test-Path .anthropic-key) {
  $key = ([IO.File]::ReadAllText("$PSScriptRoot\.anthropic-key")).Trim()
  if ($key.Length -lt 20) { Write-Host 'server/.anthropic-key looks empty - skipped' -ForegroundColor Yellow }
  else {
    $tmp = Join-Path $env:TEMP ('fitnie-secret-' + [guid]::NewGuid().ToString('N') + '.json')
    try {
      [IO.File]::WriteAllText($tmp, (@{ ANTHROPIC_API_KEY = $key } | ConvertTo-Json -Compress))
      $sec = Invoke-Wrangler "secret bulk `"$tmp`""
      if (-not $sec.ok) { Write-Host $sec.text; throw 'Could not store the secret' }
      Write-Host 'stored (AI is on)'
    } finally { Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue }
  }
} else { Write-Host 'no server/.anthropic-key yet - AI buttons stay off until you add it and run this again' -ForegroundColor Yellow }

Step 'Connecting the app to the server'
$cfgPath = "$root\src\js\config.js"
$cfg = [IO.File]::ReadAllText($cfgPath)
$cfg = [regex]::Replace($cfg, "export const API_URL = '[^']*';", "export const API_URL = '$api';")
[IO.File]::WriteAllText($cfgPath, $cfg)

Step 'Health check'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ok = $false
for ($i = 0; $i -lt 30 -and -not $ok; $i++) {
  try { $h = Invoke-RestMethod -Uri "$api/api/config" -TimeoutSec 20; $ok = $true } catch { Start-Sleep -Seconds 10 }
}
if (-not $ok) { throw 'Server does not answer yet (a new workers.dev address can take a few minutes)' }
Write-Host "Server is live: $api  (AI ready: $($h.ai))" -ForegroundColor Green
Write-Host 'Next: build the app again (npm run build) and publish (publish.ps1).'
