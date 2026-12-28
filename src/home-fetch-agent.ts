/**
 * THE HOME DOWNLOADER'S PROGRAM: three PowerShell scripts, served by the site
 * (src/home-fetch.ts says what it is for).
 *
 * Canopticon's agent (crystalford/canopticon, packages/api/src/clips/
 * fetcher-agent.ts, version 3) is the model, and its lessons are kept: yt-dlp
 * needs Deno to read YouTube; a yt-dlp warning on stderr must not stop
 * PowerShell; the reason sent back is yt-dlp's last ERROR line. What is new:
 *
 *   - it fetches the stretch a job names (`from`, `to`), with
 *     --download-sections and keyframes forced at the cuts, so the stretch
 *     starts where it was asked to and the shot can start at the right word;
 *   - its own folder (AldershotFetcher) and its own lock, so it runs beside
 *     Canopticon's without either stopping the other;
 *   - the site's address is the one the script was served from, so one
 *     program works for the live site and for a local one.
 *
 * Windows PowerShell 5.1, no administrator rights. It starts at sign-in from
 * the Startup folder, hidden, one copy at a time, and fetches yt-dlp, ffmpeg
 * and Deno into its own folder on the first run.
 */

import { AGENT_VERSION, PART_BYTES } from "./home-fetch.ts";

/** A site address as the scripts write it: an origin, nothing a script could be made to run. */
export function siteOf(origin: string): string {
  const u = new URL(origin);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"))) throw new Error("not a site the program may talk to");
  return u.origin;
}

/** The program: ask for work every minute, fetch the stretch, upload it in equal parts. */
export function agentPs1(origin: string): string {
  const site = siteOf(origin);
  return `# Aldershot home downloader, version ${AGENT_VERSION}.
# Asks ${site} for a stretch of a video to fetch, downloads it with yt-dlp
# on this computer's connection, and uploads it back in parts. Installed by
# install.ps1 into %LOCALAPPDATA%\\AldershotFetcher; started at sign-in.
param([string]$Dir = (Join-Path $env:LOCALAPPDATA 'AldershotFetcher'))
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Version = '${AGENT_VERSION}'
$Site = '${site}'
$PartBytes = ${PART_BYTES}
$Bin = Join-Path $Dir 'bin'
$Tmp = Join-Path $Dir 'tmp'
$Log = Join-Path $Dir 'fetcher.log'
New-Item -ItemType Directory -Force -Path $Bin, $Tmp | Out-Null
$env:PATH = "$Bin;$env:PATH"
$Token = (Get-Content -Raw (Join-Path $Dir 'token.txt')).Trim()
$Headers = @{ Authorization = "Bearer $Token" }

# One copy at a time. An update starts the new copy while the old one is still closing, so it waits a moment for the lock before it decides it is a second one.
$mutex = New-Object System.Threading.Mutex($false, 'Global\\AldershotFetcher')
$held = $false
try { $held = $mutex.WaitOne(20000) } catch [System.Threading.AbandonedMutexException] { $held = $true }
if (-not $held) { exit 0 }

function Log([string]$m) {
  Add-Content -Path $Log -Value ("{0} {1}" -f (Get-Date -Format s), $m)
  if ((Get-Item $Log).Length -gt 2MB) { Move-Item -Force $Log "$Log.old" }
}

function Ensure-Tools {
  $deno = Join-Path $Bin 'deno.exe'
  if (-not (Test-Path $deno)) {
    Log 'Fetching deno'
    $dz = Join-Path $Tmp 'deno.zip'
    Invoke-WebRequest -UseBasicParsing 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip' -OutFile $dz
    Expand-Archive -Path $dz -DestinationPath $Bin -Force
    Remove-Item -Force $dz
  }
  $yt = Join-Path $Bin 'yt-dlp.exe'
  if (-not (Test-Path $yt)) {
    Log 'Fetching yt-dlp'
    Invoke-WebRequest -UseBasicParsing 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' -OutFile $yt
  }
  $ff = Join-Path $Bin 'ffmpeg.exe'
  if (-not (Test-Path $ff)) {
    Log 'Fetching ffmpeg'
    $zip = Join-Path $Tmp 'ffmpeg.zip'
    $out = Join-Path $Tmp 'ff'
    Invoke-WebRequest -UseBasicParsing 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' -OutFile $zip
    Expand-Archive -Path $zip -DestinationPath $out -Force
    Get-ChildItem -Path $out -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1 | Copy-Item -Destination $ff
    Get-ChildItem -Path $out -Recurse -Filter 'ffprobe.exe' | Select-Object -First 1 | Copy-Item -Destination (Join-Path $Bin 'ffprobe.exe')
    Remove-Item -Recurse -Force $out, $zip
  }
}

function Post([string]$path, $body) {
  $json = if ($body) { $body | ConvertTo-Json -Compress } else { '{}' }
  Invoke-RestMethod -Method Post -Uri "$Site$path" -Headers $Headers -ContentType 'application/json' -Body $json
}

# Read exactly $n bytes (fewer only at the end of the file).
function Read-Full($fs, [int]$n) {
  $buf = New-Object byte[] $n
  $got = 0
  while ($got -lt $n) {
    $r = $fs.Read($buf, $got, $n - $got)
    if ($r -le 0) { break }
    $got += $r
  }
  if ($got -eq $n) { return ,$buf }
  $out = New-Object byte[] $got
  [Array]::Copy($buf, $out, $got)
  return ,$out
}

function Run-Job($job) {
  $yt = Join-Path $Bin 'yt-dlp.exe'
  $out = Join-Path $Tmp ("{0}.mp4" -f $job.id)
  Remove-Item -Force -ErrorAction SilentlyContinue $out
  $fmt = 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b'
  $ytArgs = @('--no-playlist', '--no-progress', '--no-part', '-f', $fmt, '--merge-output-format', 'mp4', '--ffmpeg-location', $Bin, '-o', $out)
  # Only the stretch the job names, cut on its own frames so it starts where it was asked to.
  $range = ''
  if ($null -ne $job.from -and $null -ne $job.to) {
    $range = '*{0}-{1}' -f ([string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:0.0}', [double]$job.from)), ([string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:0.0}', [double]$job.to))
    $ytArgs += @('--download-sections', $range, '--force-keyframes-at-cuts')
  }
  Log ("Fetching {0} {1}" -f $job.url, $range)
  # yt-dlp writes warnings to stderr; with 'Stop' PowerShell would take the first as fatal.
  $ErrorActionPreference = 'Continue'
  $said = @(& $yt @ytArgs $job.url 2>&1 | ForEach-Object { $l = "$_"; Log $l; $l })
  $ErrorActionPreference = 'Stop'
  if (-not (Test-Path $out)) {
    $why = ($said | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1)
    if (-not $why) { $why = ($said | Select-Object -Last 1) }
    if (-not $why) { $why = 'yt-dlp made no file' }
    Post ("/fetcher/{0}/fail" -f $job.id) @{ error = "$why" } | Out-Null
    return
  }
  $secs = & (Join-Path $Bin 'ffprobe.exe') -v error -show_entries format=duration -of csv=p=0 $out
  # Its length, for the shot's page; 0 when ffprobe can't say (the site then doesn't claim one).
  $seconds = 0.0
  [void][double]::TryParse("$secs".Trim(), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$seconds)
  Post ("/fetcher/{0}/begin" -f $job.id) $null | Out-Null
  $fs = [IO.File]::OpenRead($out)
  $n = 0
  try {
    while ($fs.Position -lt $fs.Length) {
      $bytes = Read-Full $fs $PartBytes
      $n++
      for ($t = 0; $t -lt 4; $t++) {
        try {
          Invoke-RestMethod -Method Put -Uri ("{0}/fetcher/{1}/part/{2}" -f $Site, $job.id, $n) -Headers $Headers -ContentType 'application/octet-stream' -Body $bytes | Out-Null
          break
        } catch {
          if ($t -eq 3) { throw }
          Start-Sleep -Seconds (10 * ($t + 1))
        }
      }
    }
  } finally { $fs.Close() }
  $r = Post ("/fetcher/{0}/finish" -f $job.id) @{ seconds = $seconds; parts = $n }
  Log ("Uploaded {0}: {1}" -f $job.id, $r.line)
  Remove-Item -Force -ErrorAction SilentlyContinue $out
}

# The small pictures YouTube keeps of a video, for looking at it before any of
# it is fetched: the sheets that hold the moments asked for, and nothing else.
function Run-Frames($look) {
  $yt = Join-Path $Bin 'yt-dlp.exe'
  Log ("Looking at {0}" -f $look.ask)
  $ErrorActionPreference = 'Continue'
  $said = @(& $yt '--no-playlist' '--no-warnings' '--simulate' '-f' 'sb0/sb1/sb2' '--print' '%(.{title,channel,duration,upload_date,rows,columns,fps,width,height,fragments})j' '--' $look.ask 2>&1)
  $ErrorActionPreference = 'Stop'
  $json = ($said | Where-Object { $_ -is [string] -and $_.StartsWith('{') } | Select-Object -Last 1)
  if (-not $json) {
    $why = ($said | ForEach-Object { "$_" } | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1)
    if (-not $why) { $why = 'YouTube has no pictures of it' }
    throw $why
  }
  $v = $json | ConvertFrom-Json
  $frags = @($v.fragments)
  if ($frags.Count -lt 1 -or -not $v.fps) { throw 'YouTube has no pictures of it' }
  $every = 1.0 / [double]$v.fps
  $each = [int]$v.rows * [int]$v.columns
  $secs = [double]$v.duration
  $from = 0.0; if ($null -ne $look.from) { $from = [Math]::Min([double]$look.from, $secs) }
  $to = $secs; if ($null -ne $look.to) { $to = [Math]::Max($from, [Math]::Min([double]$look.to, $secs)) }
  $want = @()
  for ($k = 0; $k -lt [int]$look.frames; $k++) {
    $f = [Math]::Floor(($from + ($to - $from) * ($k + 0.5) / [int]$look.frames) / $every + 0.5)
    $n = [int][Math]::Min($frags.Count - 1, [Math]::Floor($f / $each))
    if ($want -notcontains $n) { $want += $n }
  }
  $got = @()
  foreach ($n in $want) {
    $pic = Join-Path $Tmp ("look-{0}-{1}.jpg" -f $look.look, $n)
    try {
      Invoke-WebRequest -UseBasicParsing -Uri $frags[$n].url -OutFile $pic
      Invoke-RestMethod -Method Put -Uri ("{0}/fetcher/look/{1}/sheet/{2}" -f $Site, $look.look, $n) -Headers $Headers -ContentType 'image/jpeg' -InFile $pic | Out-Null
      $got += $n
    } catch { Log ("Sheet {0}: {1}" -f $n, $_.Exception.Message) }
    Remove-Item -Force -ErrorAction SilentlyContinue $pic
  }
  if ($got.Count -lt 1) { throw 'None of its pictures could be fetched' }
  # As UTF-8 bytes: sent as text, Windows PowerShell turns every letter it has no old code for into a question mark.
  $body = @{ title = "$($v.title)"; channel = "$($v.channel)"; secs = $secs; date = "$($v.upload_date)"; w = [int]$v.width; h = [int]$v.height; rows = [int]$v.rows; cols = [int]$v.columns; every = $every; sheets = @($got) } | ConvertTo-Json -Compress
  Invoke-RestMethod -Method Post -Uri ("{0}/fetcher/look/{1}" -f $Site, $look.look) -Headers $Headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body)) | Out-Null
}

# Look something up for Scout: a YouTube search, or what is said in a video.
# Only words come back: nothing is downloaded but the caption file.
function Run-Look($look) {
  if ($look.kind -eq 'frames') { Run-Frames $look; return }
  $yt = Join-Path $Bin 'yt-dlp.exe'
  $base = Join-Path $Tmp ("look-{0}" -f $look.look)
  Remove-Item -Force -ErrorAction SilentlyContinue "$base*"
  Log ("Looking up {0}: {1}" -f $look.kind, $look.ask)
  $file = $null
  $ErrorActionPreference = 'Continue'
  if ($look.kind -eq 'search') {
    $said = @(& $yt '--flat-playlist' '-J' '--no-warnings' '--' $look.ask 2>&1)
    # What yt-dlp writes out is text; what it complains of arrives as error records.
    $json = (@($said | Where-Object { $_ -is [string] }) -join '')
    if ($json.StartsWith('{')) {
      $file = "$base.json"
      [IO.File]::WriteAllText($file, $json, (New-Object Text.UTF8Encoding($false)))
    }
  } else {
    $said = @(& $yt '--skip-download' '--no-playlist' '--write-subs' '--write-auto-subs' '--sub-langs' 'en,en-orig,en-US,en-GB,en-CA' '--sub-format' 'json3' '--sleep-requests' '1' '-o' "$base.%(ext)s" '--' $look.ask 2>&1)
    foreach ($lang in 'en', 'en-US', 'en-GB', 'en-CA', 'en-orig') {
      $try = "$base.$lang.json3"
      if (-not $file -and (Test-Path $try)) { $file = $try }
    }
  }
  $ErrorActionPreference = 'Stop'
  if (-not $file) {
    $why = ($said | ForEach-Object { "$_" } | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1)
    if (-not $why -and $look.kind -ne 'search') { $why = 'NO WORDS' }
    if (-not $why) { $why = 'yt-dlp gave no answer' }
    Log ("Nothing for {0}: {1}" -f $look.look, $why)
    Post ("/fetcher/look/{0}/fail" -f $look.look) @{ error = "$why" } | Out-Null
  } else {
    Invoke-RestMethod -Method Post -Uri ("{0}/fetcher/look/{1}" -f $Site, $look.look) -Headers $Headers -ContentType 'application/json' -InFile $file | Out-Null
  }
  Remove-Item -Force -ErrorAction SilentlyContinue "$base*"
}

Log ("Started, version {0}" -f $Version)
# After a look, Scout has the next question within seconds: ask again sooner for a while.
$soon = 0
$updated = Get-Date '2000-01-01'
while ($true) {
  try {
    Ensure-Tools
    if (((Get-Date) - $updated).TotalHours -ge 24) {
      & { $ErrorActionPreference = 'Continue'; & (Join-Path $Bin 'yt-dlp.exe') -U 2>&1 | ForEach-Object { Log "$_" } }
      $updated = Get-Date
    }
    $next = Invoke-RestMethod -Uri ("{0}/fetcher/next?v={1}" -f $Site, $Version) -Headers $Headers
    if ($next.agent -and $next.agent -ne $Version) {
      Log ("Updating to version {0}" -f $next.agent)
      Invoke-WebRequest -UseBasicParsing "$Site/fetcher/agent.ps1" -OutFile (Join-Path $Dir 'agent.ps1')
      $mutex.ReleaseMutex()
      Start-Process -WindowStyle Hidden powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Dir 'agent.ps1'))
      exit 0
    }
    if ($next.look) {
      try { Run-Look $next } catch {
        Log ("Look {0} failed: {1}" -f $next.look, $_.Exception.Message)
        try { Post ("/fetcher/look/{0}/fail" -f $next.look) @{ error = $_.Exception.Message } | Out-Null } catch {}
      }
      $soon = 12
    } elseif ($next.id) {
      try { Run-Job $next } catch {
        Log ("Job {0} failed: {1}" -f $next.id, $_.Exception.Message)
        try { Post ("/fetcher/{0}/fail" -f $next.id) @{ error = $_.Exception.Message } | Out-Null } catch {}
      }
    } elseif ($soon -gt 0) { $soon--; Start-Sleep -Seconds 5 } else { Start-Sleep -Seconds 60 }
  } catch {
    Log ("Error: {0}" -f $_.Exception.Message)
    Start-Sleep -Seconds 120
  }
}
`;
}

/** The installer, with the key written in. Run once in PowerShell. Served only to the key. */
export function installPs1(origin: string, key: string): string {
  const site = siteOf(origin);
  /* Only a key reaches the script: anything else is refused, not filtered into one. */
  if (!/^[a-f0-9]{48}$/.test(key)) throw new Error("not a key");
  return `# Aldershot home downloader: installer. Run once.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Dir = Join-Path $env:LOCALAPPDATA 'AldershotFetcher'
New-Item -ItemType Directory -Force -Path $Dir | Out-Null
Set-Content -Path (Join-Path $Dir 'token.txt') -Value '${key}'
Invoke-WebRequest -UseBasicParsing '${site}/fetcher/agent.ps1' -OutFile (Join-Path $Dir 'agent.ps1')
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*AldershotFetcher*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
$startup = [Environment]::GetFolderPath('Startup')
$vbs = Join-Path $startup 'Aldershot Fetcher.vbs'
$cmd = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""' + (Join-Path $Dir 'agent.ps1') + '""'
Set-Content -Path $vbs -Value ('CreateObject("WScript.Shell").Run "' + $cmd + '", 0, False')
Start-Process -WindowStyle Hidden powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Dir 'agent.ps1'))
Write-Host ''
Write-Host 'The Aldershot home downloader is installed and running.'
Write-Host 'It starts by itself when you sign in to Windows. Its log is in' $Dir
Write-Host 'The first run downloads yt-dlp, ffmpeg and Deno into that folder (about 200 MB).'
`;
}

/** Removes it: the Startup entry, the running program, its folder. */
export const UNINSTALL_PS1 = `# Aldershot home downloader: remove it.
$Dir = Join-Path $env:LOCALAPPDATA 'AldershotFetcher'
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path ([Environment]::GetFolderPath('Startup')) 'Aldershot Fetcher.vbs')
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*AldershotFetcher*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 2
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $Dir
Write-Host 'The Aldershot home downloader is removed.'
`;

/** The one line a person pastes into PowerShell. */
export const installLine = (origin: string, key: string): string => {
  if (!/^[a-f0-9]{48}$/.test(key)) throw new Error("not a key");
  return `irm '${siteOf(origin)}/fetcher/install.ps1?t=${key}' | iex`;
};
