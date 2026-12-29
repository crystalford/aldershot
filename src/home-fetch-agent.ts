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
 * NOTHING IT WAITS FOR MAY BE WAITED FOR FOR EVER (version 4, decision 158).
 * On 29 Dec 2026 one download froze as the computer woke, and the program sat
 * behind it with 45 clips waiting. So every program it starts goes through
 * Run-Tool, which stops it when nothing more is being written, when it has had
 * long enough, or when the computer has been asleep (its connection is gone:
 * the clip is begun again, and that isn't held against it). While it waits it
 * tells the site every half minute that it is still there. Every request has a
 * time limit, no failure to write its log can end it, and a new version of
 * itself is read whole before it takes the old one's place. All of this is
 * tried on a real Windows machine by scripts/check-downloader.cjs.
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
param(
  [string]$Dir = (Join-Path $env:LOCALAPPDATA 'AldershotFetcher'),
  # In seconds: nothing new written for this long is stuck; the most a stretch, a whole video and a look may take; how often it says it is there.
  [int]$StuckSecs = 300, [int]$MostSecs = 900, [int]$WholeSecs = 4800, [int]$LookSecs = 180, [int]$BeatSecs = 30,
  # Asleep: a second's wait that took this long. The waits between asking, and after a clip.
  [int]$SleptSecs = 90, [int]$IdleSecs = 60, [int]$RestSecs = 10, [int]$RestMost = 20
)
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
# Nothing is asked for without a time limit; the slow ones say their own.
$PSDefaultParameterValues = @{ 'Invoke-RestMethod:TimeoutSec' = 60; 'Invoke-WebRequest:TimeoutSec' = 60 }

# One copy at a time. An update starts the new copy while the old one is still closing, so it waits a moment for the lock before it decides it is a second one.
$mutex = New-Object System.Threading.Mutex($false, 'Global\\AldershotFetcher')
$held = $false
try { $held = $mutex.WaitOne(20000) } catch [System.Threading.AbandonedMutexException] { $held = $true }
if (-not $held) { exit 0 }

# The log is for reading later: not being able to write it never stops the work.
function Log([string]$m) {
  try {
    Add-Content -Path $Log -Encoding UTF8 -Value ("{0} {1}" -f (Get-Date -Format s), $m)
    if ((Get-Item $Log).Length -gt 2MB) { Move-Item -Force $Log "$Log.old" }
  } catch {}
}

# A file from the web, under its own name only once all of it is here: half a program left by a dropped connection would be taken for a whole one from then on.
function Get-Whole([string]$url, [string]$to) {
  $part = "$to.part"
  Remove-Item -Force -ErrorAction SilentlyContinue $part
  Invoke-WebRequest -UseBasicParsing $url -OutFile $part -TimeoutSec 900
  Move-Item -Force $part $to
}

function Ensure-Tools {
  $deno = Join-Path $Bin 'deno.exe'
  if (-not (Test-Path $deno)) {
    Log 'Fetching deno'
    $dz = Join-Path $Tmp 'deno.zip'
    Get-Whole 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip' $dz
    Expand-Archive -Path $dz -DestinationPath $Bin -Force
    Remove-Item -Force $dz
  }
  $yt = Join-Path $Bin 'yt-dlp.exe'
  if (-not (Test-Path $yt)) {
    Log 'Fetching yt-dlp'
    Get-Whole 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe' $yt
  }
  $ff = Join-Path $Bin 'ffmpeg.exe'
  if (-not (Test-Path $ff) -or -not (Test-Path (Join-Path $Bin 'ffprobe.exe'))) {
    Log 'Fetching ffmpeg'
    $zip = Join-Path $Tmp 'ffmpeg.zip'
    $out = Join-Path $Tmp 'ff'
    Get-Whole 'https://github.com/yt-dlp/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip' $zip
    Expand-Archive -Path $zip -DestinationPath $out -Force
    Get-ChildItem -Path $out -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1 | Copy-Item -Destination $ff
    Get-ChildItem -Path $out -Recurse -Filter 'ffprobe.exe' | Select-Object -First 1 | Copy-Item -Destination (Join-Path $Bin 'ffprobe.exe')
    Remove-Item -Recurse -Force $out, $zip
  }
}

function Post([string]$path, $body) {
  $json = if ($body) { $body | ConvertTo-Json -Compress } else { '{}' }
  # As UTF-8 bytes: sent as text, Windows PowerShell turns every letter it has no old code for into a question mark.
  Invoke-RestMethod -Method Post -Uri "$Site$path" -Headers $Headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($json))
}

# Still here, and still at the job it names. Not being able to say so is no reason to stop.
function Beat([string]$id) {
  try {
    $json = if ($id) { '{"id":"' + $id + '"}' } else { '{}' }
    Invoke-RestMethod -Method Post -Uri "$Site/fetcher/alive" -Headers $Headers -ContentType 'application/json' -Body $json -TimeoutSec 15 | Out-Null
  } catch {}
}

# One argument as Windows programs read a command line.
function Quote-Arg([string]$a) {
  if ($a -ne '' -and $a -notmatch '[\\s"]') { return $a }
  $a = $a -replace '(\\\\*)"', '$1$1\\"'
  $a = $a -replace '(\\\\+)$', '$1$1'
  return '"' + $a + '"'
}

# How much has been written under a name, asked of each open file itself: a folder's own list says 0 for a file until it is closed.
function Written([string]$like) {
  $sum = [long]0
  foreach ($f in @(Get-ChildItem -Path $like -ErrorAction SilentlyContinue)) {
    try {
      $h = [IO.File]::Open($f.FullName, [IO.FileMode]::Open, [IO.FileAccess]::Read, ([IO.FileShare]::ReadWrite -bor [IO.FileShare]::Delete))
      try { $sum += $h.Length } finally { $h.Close() }
    } catch {}
  }
  return $sum
}

# Run a program and wait for it, but never for ever. $most: the longest it may take. $grows: files that get bigger while it is getting anywhere. $id: the job to say it is still at.
# Gives back what it said, or throws SLEPT (the computer was asleep meanwhile) or why it was stopped.
function Run-Tool([string]$exe, [string[]]$with, [int]$most, [string]$grows, [string]$id) {
  $o = Join-Path $Tmp 'said.txt'
  $e = Join-Path $Tmp 'said-err.txt'
  Remove-Item -Force -ErrorAction SilentlyContinue $o, $e
  $line = (@($with | ForEach-Object { Quote-Arg $_ }) -join ' ')
  Beat $id
  $p = Start-Process -FilePath $exe -ArgumentList $line -NoNewWindow -PassThru -RedirectStandardOutput $o -RedirectStandardError $e
  $began = [DateTime]::UtcNow; $last = $began; $moved = $began; $said = $began; $size = [long]-1
  $why = $null
  while (-not $p.WaitForExit(1000)) {
    $now = [DateTime]::UtcNow
    if (($now - $last).TotalSeconds -gt $SleptSecs) { $why = 'SLEPT' }
    elseif (($now - $began).TotalSeconds -gt $most) { $why = 'It was taking too long and was stopped' }
    elseif ($grows) {
      $n = Written $grows
      if ($n -ne $size) { $size = $n; $moved = $now }
      elseif (($now - $moved).TotalSeconds -gt $StuckSecs) { $why = 'The download got stuck and was stopped' }
    }
    if ($why) { break }
    if (($now - $said).TotalSeconds -ge $BeatSecs) { Beat $id; $said = $now }
    $last = [DateTime]::UtcNow
  }
  if ($why) {
    # The programs it started go with it: yt-dlp stopped alone leaves ffmpeg running.
    $ErrorActionPreference = 'Continue'
    & taskkill.exe /PID $p.Id /T /F 2>&1 | Out-Null
    $ErrorActionPreference = 'Stop'
    $p.WaitForExit(10000) | Out-Null
    throw $why
  }
  $p.WaitForExit()
  return @{ out = @(Get-Content -Path $o -Encoding UTF8 -ErrorAction SilentlyContinue); err = @(Get-Content -Path $e -Encoding UTF8 -ErrorAction SilentlyContinue) }
}

# yt-dlp, its words as UTF-8, and not waiting long on a dead connection.
function Run-Yt([string[]]$with, [int]$most, [string]$grows, [string]$id) {
  return Run-Tool (Join-Path $Bin 'yt-dlp.exe') (@('--encoding', 'utf-8', '--socket-timeout', '30') + $with) $most $grows $id
}

# Begun again when the computer was asleep, once it is back on the network.
function Awake([scriptblock]$what) {
  for ($t = 0; ; $t++) {
    try { & $what; return } catch {
      if ($_.Exception.Message -ne 'SLEPT') { throw }
      if ($t -ge 3) { throw 'The computer kept going to sleep while it was downloading' }
      Log 'The computer was asleep: starting that one again'
      for ($k = 0; $k -lt 20; $k++) {
        try { Invoke-RestMethod -Method Post -Uri "$Site/fetcher/alive" -Headers $Headers -ContentType 'application/json' -Body '{}' -TimeoutSec 15 | Out-Null; break } catch { Start-Sleep -Seconds 3 }
      }
    }
  }
}

# The one a program that stopped gave as its reason: its last ERROR, or else the last thing it said.
function Reason($said) {
  $why = ($said.err | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1)
  if (-not $why) { $why = (@($said.out) + @($said.err) | Where-Object { "$_".Trim() } | Select-Object -Last 1) }
  return "$why"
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

# One file, uploaded in parts, and the job it is for finished.
function Send-File([string]$id, [string]$file, [double]$seconds) {
  Post ("/fetcher/{0}/begin" -f $id) $null | Out-Null
  $fs = [IO.File]::OpenRead($file)
  $n = 0
  try {
    while ($fs.Position -lt $fs.Length) {
      $bytes = Read-Full $fs $PartBytes
      $n++
      for ($t = 0; $t -lt 4; $t++) {
        try {
          Invoke-RestMethod -Method Put -Uri ("{0}/fetcher/{1}/part/{2}" -f $Site, $id, $n) -Headers $Headers -ContentType 'application/octet-stream' -Body $bytes -TimeoutSec 540 | Out-Null
          break
        } catch {
          if ($t -eq 3) { throw }
          Start-Sleep -Seconds (10 * ($t + 1))
        }
      }
    }
  } finally { $fs.Close() }
  $r = Post ("/fetcher/{0}/finish" -f $id) @{ seconds = $seconds; parts = $n }
  Log ("Uploaded {0}: {1}" -f $id, $r.line)
}

# Everything wanted of one video, in one run: the video is asked about once, however many stretches of it there are.
# Each stretch is a job of its own. One that fails is said to have failed, and the others are kept.
function Send-About([string]$id, [string]$file) {
  try {
    if (-not (Test-Path $file)) { return }
    $line = [IO.File]::ReadAllLines($file, [Text.Encoding]::UTF8) | Where-Object { $_.StartsWith('{') } | Select-Object -Last 1
    if ($line) { Invoke-RestMethod -Method Post -Uri ("{0}/fetcher/{1}/about" -f $Site, $id) -Headers $Headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($line)) | Out-Null }
  } catch { Log ("About {0}: {1}" -f $id, $_.Exception.Message) }
}

function Run-Job($job) {
  $all = Join-Path $Tmp ("{0}*" -f $job.id)
  Remove-Item -Force -ErrorAction SilentlyContinue $all
  # Begun again after the computer was asleep: what is up already isn't fetched twice.
  $todo = @(@($job) + @($job.more) | Where-Object { $_ -and -not $script:sent.ContainsKey([string]$_.id) })
  $fmt = 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b'
  # A second between one thing it asks the site and the next, as yt-dlp's own manual suggests.
  $ytArgs = @('--no-playlist', '--no-progress', '--no-part', '--sleep-requests', '1', '-f', $fmt, '--merge-output-format', 'mp4', '--ffmpeg-location', $Bin)
  # Only the stretches the jobs name, cut on their own frames so each starts where it was asked to.
  $ranges = @()
  $most = $WholeSecs
  if ($null -ne $job.from -and $null -ne $job.to) {
    foreach ($s in $todo) {
      $ranges += '*{0}-{1}' -f ([string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:0.0}', [double]$s.from)), ([string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:0.0}', [double]$s.to))
    }
    foreach ($r in $ranges) { $ytArgs += @('--download-sections', $r) }
    # Each file is named by the second it starts at: yt-dlp numbers chapters and not these. One that fails doesn't stop the rest.
    $ytArgs += @('--force-keyframes-at-cuts', '--ignore-errors', '-o', (Join-Path $Tmp ("{0}.%(section_start)s.mp4" -f $job.id)))
    $most = [Math]::Min($WholeSecs, $MostSecs + ($todo.Count - 1) * [Math]::Ceiling($MostSecs / 3))
  } else { $ytArgs += @('-o', (Join-Path $Tmp ("{0}.all.mp4" -f $job.id))) }
  # Whose it is and when it was put up, which the page it reads says already: kept beside the clips, and never a reason for one not to come (src/video-about.ts).
  $about = Join-Path $Tmp ("{0}.about.txt" -f $job.id)
  $ytArgs += @('--print-to-file', 'video:%(.{title,channel,uploader,channel_url,upload_date,duration})j', $about)
  Log ("Fetching {0} {1}" -f $job.url, ($ranges -join ' '))
  $why = $null
  $said = @{ out = @(); err = @() }
  try { $said = Run-Yt ($ytArgs + @('--', $job.url)) $most $all $job.id } catch { $why = $_.Exception.Message }
  foreach ($l in @($said.out) + @($said.err)) { Log $l }
  Send-About $job.id $about
  $missing = @()
  foreach ($s in $todo) {
    $id = [string]$s.id
    $name = 'all'
    if ($ranges.Count -gt 0) { $name = [string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0:0.###}', [double]$s.from) }
    $out = Join-Path $Tmp ("{0}.{1}.mp4" -f $job.id, $name)
    if (-not (Test-Path $out)) { $missing += $id; continue }
    # Its length, for the shot's page. One with none is a file that was begun and has nothing in it that plays: yt-dlp doesn't always say so.
    $seconds = 0.0
    $secs = (Run-Tool (Join-Path $Bin 'ffprobe.exe') @('-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', $out) 60 '' $job.id).out | Select-Object -First 1
    [void][double]::TryParse("$secs".Trim(), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$seconds)
    if ($seconds -le 0) { $missing += $id; continue }
    # One that can't be sent is that one's failure and not the next one's.
    try { Send-File $id $out $seconds; $script:sent[$id] = 1 } catch {
      if ($_.Exception.Message -eq 'SLEPT') { throw }
      Log ("Sending {0}: {1}" -f $id, $_.Exception.Message)
      try { Post ("/fetcher/{0}/fail" -f $id) @{ error = "$($_.Exception.Message)" } | Out-Null } catch {}
      $script:sent[$id] = 1
    }
    Remove-Item -Force -ErrorAction SilentlyContinue $out
  }
  Remove-Item -Force -ErrorAction SilentlyContinue $all
  if ($missing.Count -lt 1) { return }
  if ($why -eq 'SLEPT') { throw 'SLEPT' }
  # Its own reason, where it gave one. With others of the same video here and no ERROR, the last thing it said is about one that worked.
  if (-not $why -and ($missing.Count -eq $todo.Count -or @($said.err | Where-Object { $_ -cmatch '^ERROR' }).Count -gt 0)) { $why = Reason $said }
  if (-not $why) { $why = 'yt-dlp made no file that plays' }
  $script:stale = $true
  foreach ($id in $missing) { Post ("/fetcher/{0}/fail" -f $id) @{ error = "$why" } | Out-Null; $script:sent[$id] = 1 }
}

# The small pictures YouTube keeps of a video, for looking at it before any of
# it is fetched: the sheets that hold the moments asked for, and nothing else.
function Run-Frames($look) {
  Log ("Looking at {0}" -f $look.ask)
  $said = Run-Yt @('--no-playlist', '--no-warnings', '--simulate', '-f', 'sb0/sb1/sb2', '--print', '%(.{title,channel,duration,upload_date,rows,columns,fps,width,height,fragments})j', '--', $look.ask) $LookSecs '' ''
  $json = ($said.out | Where-Object { $_.StartsWith('{') } | Select-Object -Last 1)
  if (-not $json) {
    $why = ($said.err | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1)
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
  $body = @{ title = "$($v.title)"; channel = "$($v.channel)"; secs = $secs; date = "$($v.upload_date)"; w = [int]$v.width; h = [int]$v.height; rows = [int]$v.rows; cols = [int]$v.columns; every = $every; sheets = @($got) } | ConvertTo-Json -Compress
  Invoke-RestMethod -Method Post -Uri ("{0}/fetcher/look/{1}" -f $Site, $look.look) -Headers $Headers -ContentType 'application/json' -Body ([Text.Encoding]::UTF8.GetBytes($body)) | Out-Null
}

# Look something up for Scout: a YouTube search, or what is said in a video.
# Only words come back: nothing is downloaded but the caption file.
function Run-Look($look) {
  if ($look.kind -eq 'frames') { Run-Frames $look; return }
  $base = Join-Path $Tmp ("look-{0}" -f $look.look)
  Remove-Item -Force -ErrorAction SilentlyContinue "$base*"
  Log ("Looking up {0}: {1}" -f $look.kind, $look.ask)
  $file = $null
  if ($look.kind -eq 'search') {
    $said = Run-Yt @('--flat-playlist', '-J', '--no-warnings', '--', $look.ask) $LookSecs '' ''
    $json = ($said.out -join '')
    if ($json.StartsWith('{')) {
      $file = "$base.json"
      [IO.File]::WriteAllText($file, $json, (New-Object Text.UTF8Encoding($false)))
    }
  } else {
    $about = "$base.about.txt"
    $said = Run-Yt @('--skip-download', '--no-playlist', '--print-to-file', 'video:%(.{title,channel,uploader,channel_url,upload_date,duration})j', $about, '--write-subs', '--write-auto-subs', '--sub-langs', 'en,en-orig,en-US,en-GB,en-CA', '--sub-format', 'json3', '--sleep-requests', '1', '-o', "$base.%(ext)s", '--', $look.ask) $LookSecs '' ''
    Send-About ("look/{0}" -f $look.look) $about
    foreach ($lang in 'en', 'en-US', 'en-GB', 'en-CA', 'en-orig') {
      $try = "$base.$lang.json3"
      if (-not $file -and (Test-Path $try)) { $file = $try }
    }
  }
  if (-not $file) {
    $why = ($said.err | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1)
    if (-not $why -and $look.kind -ne 'search') { $why = 'NO WORDS' }
    if (-not $why) { $why = 'yt-dlp gave no answer' }
    Log ("Nothing for {0}: {1}" -f $look.look, $why)
    Post ("/fetcher/look/{0}/fail" -f $look.look) @{ error = "$why" } | Out-Null
  } else {
    Invoke-RestMethod -Method Post -Uri ("{0}/fetcher/look/{1}" -f $Site, $look.look) -Headers $Headers -ContentType 'application/json' -InFile $file | Out-Null
  }
  Remove-Item -Force -ErrorAction SilentlyContinue "$base*"
}

# A new version of this program, read whole before it takes this one's place: half of one, or a page saying sorry, would leave nothing running to fetch it again.
function Get-Newer([string]$version) {
  $to = Join-Path $Dir 'agent.ps1'
  $new = Join-Path $Dir 'agent.new.ps1'
  Invoke-WebRequest -UseBasicParsing "$Site/fetcher/agent.ps1" -OutFile $new
  $text = Get-Content -Raw $new
  $wrong = $null
  [System.Management.Automation.Language.Parser]::ParseInput($text, [ref]$null, [ref]$wrong) | Out-Null
  if (@($wrong).Count -gt 0 -or -not $text.Contains(('$Version = ' + "'" + $version + "'")) -or -not $text.TrimEnd().EndsWith('# The end.')) { throw 'The new version did not arrive whole' }
  Move-Item -Force $new $to
}

# A breath between one thing asked of YouTube and the next, look-ups included: a computer that asks back to back is asked to stop. How many an hour is the site's to say (src/home-pace.ts).
function Rest { Start-Sleep -Seconds (Get-Random -Minimum $RestSecs -Maximum ([Math]::Max($RestSecs, $RestMost) + 1)) }

Log ("Started, version {0}" -f $Version)
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue (Join-Path $Tmp '*')
# After a look, Scout has the next question within seconds: ask again sooner for a while.
$soon = 0
$new = 1
$updated = [DateTime]::MinValue
# A download that failed may be an old yt-dlp: YouTube changes, and yt-dlp with it. It is brought up to date then, at most every few hours.
$script:stale = $false
# The jobs of the one in hand that are done with, sent or failed.
$script:sent = @{}
while ($true) {
  try {
    Ensure-Tools
    $age = ([DateTime]::UtcNow - $updated).TotalHours
    if ($age -ge 24 -or ($script:stale -and $age -ge 3)) {
      $updated = [DateTime]::UtcNow
      $script:stale = $false
      try { $said = Run-Yt @('-U') 300 '' ''; foreach ($l in @($said.out) + @($said.err)) { Log $l } } catch { Log ("Updating yt-dlp: {0}" -f $_.Exception.Message) }
    }
    $next = Invoke-RestMethod -Uri ("{0}/fetcher/next?v={1}&new={2}" -f $Site, $Version, $new) -Headers $Headers
    $new = 0
    if ($next.agent -and $next.agent -ne $Version) {
      Log ("Updating to version {0}" -f $next.agent)
      Get-Newer $next.agent
      $mutex.ReleaseMutex()
      Start-Process -WindowStyle Hidden powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Quote-Arg (Join-Path $Dir 'agent.ps1')))
      exit 0
    }
    if ($next.look) {
      try { Awake { Run-Look $next } } catch {
        $why = $_.Exception.Message
        Log ("Look {0} failed: {1}" -f $next.look, $why)
        try { Post ("/fetcher/look/{0}/fail" -f $next.look) @{ error = $why } | Out-Null } catch {}
      }
      $soon = 12
      Rest
    } elseif ($next.id) {
      $script:sent = @{}
      try { Awake { Run-Job $next } } catch {
        $why = $_.Exception.Message
        Log ("Job {0} failed: {1}" -f $next.id, $why)
        # Whatever of it hasn't been said to have come, or not to.
        foreach ($s in @($next) + @($next.more)) { if ($s -and -not $script:sent.ContainsKey([string]$s.id)) { try { Post ("/fetcher/{0}/fail" -f $s.id) @{ error = $why } | Out-Null } catch {} } }
      }
      Rest
    } elseif ($soon -gt 0) { $soon--; Start-Sleep -Seconds 5 } else { Start-Sleep -Seconds $IdleSecs }
  } catch {
    Log ("Error: {0}" -f $_.Exception.Message)
    Start-Sleep -Seconds ([Math]::Min(30, $IdleSecs))
  }
}
# The end.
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
