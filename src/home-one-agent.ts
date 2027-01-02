/**
 * THE ONE HOME DOWNLOADER'S PROGRAM (src/home-one.ts says why there is one,
 * decision 174): PowerShell, served by this site, asking both.
 *
 * It began as Aldershot's own (src/home-fetch-agent.ts), and everything that
 * one learnt is kept: nothing is waited for for ever, a computer that was
 * asleep isn't a failure, a new version is read whole before it replaces this
 * one. From Canopticon's (crystalford/canopticon, packages/api/src/clips/
 * fetcher-agent.ts, version 6) come a channel's list, a video's sound only,
 * and Kick.
 *
 *   - Two sites, each with its own key. A file, a list or a reason goes to the
 *     site that asked for it and to nobody else.
 *   - One pace and one rest for YouTube, kept here and worked out as
 *     src/home-pace.ts does. A site is told what it is, never asked.
 *   - A video is opened once (`Do-Video`): its page is read and kept as
 *     yt-dlp's own notes, and every stretch, the sound, the captions and the
 *     small pictures are had from the notes. yt-dlp opens a page again by
 *     itself when a download from its notes fails; --ignore-errors stops that.
 *   - Turns: the site that didn't have the last one is looked at first.
 *   - A site that doesn't answer is left out of it. A file that was for it is
 *     kept, and sent when it is back, so its video isn't opened again.
 *   - The two older programs are stopped, and left where they are, once a file
 *     has reached both sites (`Stop-Old`). Never before.
 *
 *   - It leaves room for everybody else (decision 179): what it gets and what
 *     it sends are each held to a speed, both sites' alike, and it stops when
 *     it is told to pause. Aldershot says which, whenever it is asked for work
 *     or told it is still here, and is told what it is doing and how much.
 *
 *   - What YouTube refused is written down with the step it was at and the exact
 *     words (decision 183). Its page or the video refused is about this
 *     connection, and rests everything. The captions or the small pictures
 *     refused rests only those, and the clips keep coming.
 *
 * All of it is tried on a real Windows machine by scripts/check-one.cjs.
 */
import { siteOf } from "./home-fetch-agent.ts";
import { PART_BYTES } from "./home-fetch.ts";
import { PACES } from "./home-pace.ts";
import { GENTLE, ONE_VERSION } from "./home-one.ts";

export const OTHER_SITE = "https://canopticon.com";

export function onePs1(origin: string): string {
  return String.raw`# One home downloader for Aldershot and Canopticon, version __VERSION__.
# Asks both sites what they want fetched, gets it with yt-dlp on this
# computer's connection, and sends each file to the site that asked for it.
# Installed into %LOCALAPPDATA%\HomeDownloader; started at sign-in.
param(
  [string]$Dir = (Join-Path $env:LOCALAPPDATA 'HomeDownloader'),
  [string]$Other = '__OTHER__',
  # In seconds: nothing new written for this long is stuck; the most a stretch, a whole video and opening a page may take; how often it says it is there.
  [int]$StuckSecs = 300, [int]$MostSecs = 900, [int]$WholeSecs = 21600, [int]$LookSecs = 180, [int]$BeatSecs = 10,
  # Asleep: a second's wait that took this long. The waits between asking, and after each one.
  [int]$SleptSecs = 90, [int]$IdleSecs = 60, [int]$RestSecs = 10, [int]$RestMost = 20,
  # How long an hour is, for the pace, and how many of them a file is kept for a site that is down. A check makes it short.
  [int]$HourSecs = 3600, [int]$HeldHours = 72
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Version = '__VERSION__'
$PartBytes = __PART__
$Bin = Join-Path $Dir 'bin'
$Tmp = Join-Path $Dir 'tmp'
$Keys = Join-Path $Dir 'keys'
$Held = Join-Path $Dir 'held'
$Log = Join-Path $Dir 'downloader.log'
$StateFile = Join-Path $Dir 'state.json'
New-Item -ItemType Directory -Force -Path $Bin, $Tmp, $Keys, $Held | Out-Null
$env:PATH = "$Bin;$env:PATH"
$PSDefaultParameterValues = @{ 'Invoke-RestMethod:TimeoutSec' = 60; 'Invoke-WebRequest:TimeoutSec' = 60 }
$Hour = [long]$HourSecs * 1000
$Paces = @(__PACES__)
# YouTube asking this computer to slow down, or to prove a person is there.
$Refusal = "\b429\b|too many requests|not a (ro)?bot\b|rate-limited by youtube|content isn.t available, try again later"
# What is only ffmpeg telling how it is going: hundreds of lines a video, and the log is for finding out what went wrong.
$Chatter = '^\s|^frame=|^(Input|Output) #|^Stream mapping|^Press \[q|Resumed reading|^\[(libx264|aac|libdav1d|out#|[av]ist)|^\[[^\]]+\] Opening '

# The two sites. 'old' is the folder of the program each had to itself.
$Sites = @(
  @{ name = 'aldershot'; url = '__SITE__'; old = 'AldershotFetcher'; key = ''; jobs = @(); up = $false; said = $false; fresh = $true; beats = $true },
  @{ name = 'canopticon'; url = $Other; old = 'CanopticonFetcher'; key = ''; jobs = @(); up = $false; said = $false; fresh = $true; beats = $true }
)

# One copy at a time. An update starts the new copy while the old one is still closing, so it waits a moment for the lock.
$mutex = New-Object System.Threading.Mutex($false, 'Global\HomeDownloader')
$mine = $false
try { $mine = $mutex.WaitOne(20000) } catch [System.Threading.AbandonedMutexException] { $mine = $true }
if (-not $mine) { exit 0 }

# The log is for reading later: not being able to write it never stops the work.
function Log([string]$m) {
  try {
    # The address of a video's own file has this connection's address in it.
    $m = $m -replace 'https?://\S*googlevideo\S*', '(the video)'
    Add-Content -Path $Log -Encoding UTF8 -Value ("{0} {1}" -f (Get-Date -Format s), $m)
    if ((Get-Item $Log).Length -gt 2MB) { Move-Item -Force $Log "$Log.old" }
  } catch {}
}
function Clear-Files([string]$like) { Get-ChildItem -Path $like -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue }
function Now-Ms { return [long]([DateTime]::UtcNow - [DateTime]'1970-01-01').TotalMilliseconds }
function Num([double]$n, [string]$how) { return $n.ToString($how, [Globalization.CultureInfo]::InvariantCulture) }

# ---- the pace: one for YouTube, whichever site wants it ----

$script:State = @{ pause = [long]0; asked = @(); told = @(); last = ''; heard = @(); worked = @(); off = $false; did = @{ step = ''; at = [long]0 }; refused = @(); less = @{ words = [long]0; frames = [long]0 }; row = 0; sorted = $false }
# yt-dlp's version, as it says it.
$script:Yt = ''
function Pace-Json {
  $asked = (@($script:State.asked | ForEach-Object { [string][long]$_ }) -join ',')
  $told = (@($script:State.told | ForEach-Object { '{"at":' + [long]$_.at + ',"hour":' + [int]$_.hour + '}' }) -join ',')
  return '"pause_until":' + [long]$script:State.pause + ',"asked":[' + $asked + '],"told":[' + $told + ']'
}
function Names-Json($all) { return '[' + (@($all | Where-Object { $_ } | ForEach-Object { '"' + $_ + '"' }) -join ',') + ']' }
function Text-Json([string]$t) { return ($t | ConvertTo-Json -Compress) }
# What YouTube refused lately, what else is being left alone, and which yt-dlp this is: told to Aldershot, which has the page that shows it.
function Trouble-Json {
  $all = (@($script:State.refused | ForEach-Object { '{"at":' + [long]$_.at + ',"step":"' + $_.step + '","says":' + (Text-Json $_.says) + ',"after":"' + $_.after + '","after_at":' + [long]$_.after_at + ',"video":' + (Text-Json $_.video) + '}' }) -join ',')
  return '"refused":[' + $all + '],"less":{"words":' + [long]$script:State.less.words + ',"frames":' + [long]$script:State.less.frames + '}'
}
function Save-State {
  $json = '{' + (Pace-Json) + ',"last":"' + $script:State.last + '","heard":' + (Names-Json $script:State.heard) + ',"worked":' + (Names-Json $script:State.worked) + ',"off":' + ([string]$script:State.off).ToLower() + ',"did":{"step":"' + $script:State.did.step + '","at":' + [long]$script:State.did.at + '},"row":' + [int]$script:State.row + ',"sorted":' + ([string]$script:State.sorted).ToLower() + ',' + (Trouble-Json) + '}'
  [IO.File]::WriteAllText("$StateFile.new", $json)
  Move-Item -Force "$StateFile.new" $StateFile
}
# Missing or broken, it is begun again, and what each site last heard fills it in (Hear-Pace).
function Load-State {
  if (-not (Test-Path $StateFile)) { return }
  try {
    $s = [IO.File]::ReadAllText($StateFile) | ConvertFrom-Json
    if ($null -eq $s -or $null -eq $s.pause_until -or $null -eq $s.asked -or $null -eq $s.told) { throw 'not whole' }
    $new = @{ pause = [long]$s.pause_until; asked = @($s.asked | Where-Object { $null -ne $_ } | ForEach-Object { [long]$_ }); told = @(); last = [string]$s.last; heard = @($s.heard | Where-Object { $_ }); worked = @($s.worked | Where-Object { $_ }); off = [bool]$s.off; did = @{ step = [string]$s.did.step; at = [long]$s.did.at }; refused = @(); less = @{ words = [long]$s.less.words; frames = [long]$s.less.frames }; row = [int]$s.row; sorted = [bool]$s.sorted }
    foreach ($t in @($s.refused)) { if ($null -ne $t) { $new.refused += @{ at = [long]$t.at; step = [string]$t.step; says = [string]$t.says; after = [string]$t.after; after_at = [long]$t.after_at; video = [string]$t.video } } }
    foreach ($t in @($s.told)) { if ($null -ne $t) { $new.told += @{ at = [long]$t.at; hour = [int]$t.hour } } }
    # A clock that has been put back: nothing rests longer than the longest rest.
    if ($new.pause -gt (Now-Ms) + 5 * $Hour) { $new.pause = [long]0 }
    foreach ($k in 'words', 'frames') { if ($new.less[$k] -gt (Now-Ms) + 5 * $Hour) { $new.less[$k] = [long]0 } }
    $script:State = $new
  } catch { Log ("Its notes couldn't be read, so they are begun again: {0}" -f $_.Exception.Message) }
}
# ---- leaving room for everybody else on this connection ----

# Thousands of bytes a second, each way; 0 is no limit. Aldershot says what they are, and until it has, the gentle ones.
$script:Rules = @{ down = __DOWN__; up = __UP__; paused = $false }
function Hear-Rules($r) {
  if ($null -eq $r) { return }
  $was = $script:Rules.paused
  $script:Rules = @{ down = [int]$r.down; up = [int]$r.up; paused = [bool]$r.paused }
  if ($was -ne $script:Rules.paused) { Log $(if ($script:Rules.paused) { 'Paused from the site' } else { 'Carrying on' }) }
}
# What it is at, for the page that shows it: getting, sending, working here, or nothing. The bytes are of this file.
$script:Doing = @{ what = 'nothing'; site = ''; id = ''; bytes = [long]0; of = [long]0; at = [DateTime]::UtcNow; rate = [long]0; was = [long]0 }
$script:Sum = @{ day = ''; down = [long]0; up = [long]0 }
function Today {
  $day = Get-Date -Format 'yyyy-MM-dd'
  if ($script:Sum.day -ne $day) { $script:Sum = @{ day = $day; down = [long]0; up = [long]0 } }
}
function Set-Doing([string]$what, $w, [long]$of = 0) {
  $script:Doing = @{ what = $what; site = $(if ($w) { $w.site.name } else { '' }); id = $(if ($w -and $w.site.name -eq 'aldershot') { [string]$w.id } else { '' }); bytes = [long]0; of = $of; at = [DateTime]::UtcNow; rate = [long]0; was = [long]0 }
}
# So many bytes have moved so far. The speed is over the time since this was last said to a site.
function Moved([long]$bytes, [string]$way) {
  Today
  $new = $bytes - $script:Doing.bytes
  if ($new -gt 0) { $script:Sum[$way] = [long]$script:Sum[$way] + $new }
  $script:Doing.bytes = $bytes
}
function Doing-Json {
  Today
  $d = $script:Doing
  $secs = ([DateTime]::UtcNow - $d.at).TotalSeconds
  if ($secs -ge 1) { $d.rate = [long][Math]::Max(0, ($d.bytes - $d.was) / $secs); $d.was = $d.bytes; $d.at = [DateTime]::UtcNow }
  $what = if ($script:Rules.paused) { 'paused' } else { $d.what }
  return '{"what":"' + $what + '","for":"' + $d.site + '","id":"' + $d.id + '","bytes":' + $d.bytes + ',"of":' + $d.of + ',"rate":' + $d.rate + ',"day":"' + $script:Sum.day + '","down":' + $script:Sum.down + ',"up":' + $script:Sum.up + '}'
}
# What yt-dlp and its ffmpeg are told, so that neither takes all there is. ffmpeg has no speed of its own: it reads the video at so many times the pace it plays at.
function Held-To {
  if ($script:Rules.down -le 0) { return @() }
  return @('--limit-rate', ('{0}K' -f $script:Rules.down), '--downloader-args', ('ffmpeg_i:-readrate {0}' -f [Math]::Max(1, [Math]::Round($script:Rules.down / 250))))
}
function Lately { $now = Now-Ms; return @($script:State.asked | Where-Object { $_ -gt ($now - $Hour) -and $_ -le $now } | Sort-Object) }
function Most-Now {
  $now = Now-Ms; $step = 0; $was = [long]0
  foreach ($t in @($script:State.told | Sort-Object { $_.at })) {
    if ($t.at -gt $now) { continue }
    $step = [Math]::Min($Paces.Count - 1, [Math]::Max(0, $step - [Math]::Floor(($t.at - $was) / (72 * $Hour))) + 1)
    $was = $t.at
  }
  $step = [Math]::Max(0, $step - [Math]::Floor(($now - $was) / (72 * $Hour)))
  return [int]$Paces[[int]$step]
}
# When YouTube may next be asked for something, 0 when it may now. Never two close together, after a rest or any other time.
function Turn-At {
  $now = Now-Ms
  if ($script:State.pause -gt $now) { return [long]$script:State.pause }
  $most = Most-Now
  $lately = @(Lately)
  if ($lately.Count -lt 1) { return [long]0 }
  $at = [long]($lately[-1] + $Hour / $most)
  if ($lately.Count -ge $most) { $at = [Math]::Max($at, [long]($lately[$lately.Count - $most] + $Hour)) }
  if ($at -le $now) { return [long]0 }
  return $at
}
function Take-Turn { $script:State.asked = @(@(Lately) + @(Now-Ms)); Save-State }
# YouTube refused: nothing of either site's is asked of it until this is up. Refused again while it is resting is the same once.
# Refused once and then let through is how it is on most days, and half an hour is enough. Refused again at the next thing asked is YouTube meaning it: longer each time in a row.
function Rest-Now {
  $now = Now-Ms
  if ($script:State.pause -gt $now) { return }
  $script:State.pause = [long]($now + @(0.5, 1, 2, 4)[[Math]::Min(3, $script:State.row)] * $Hour)
  $script:State.row = $script:State.row + 1
  $script:State.told = @(@($script:State.told) + @(@{ at = $now; hour = @(Lately).Count }) | Select-Object -Last 20)
  Save-State
  Log ("YouTube asked for a rest. Next is after {0} minutes, at up to {1} an hour" -f [Math]::Round(($script:State.pause - $now) / 60000, 1), (Most-Now))
}
# The last thing YouTube gave: what a refusal came just after.
function Did([string]$step) {
  $script:State.did = @{ step = $step; at = Now-Ms }
  if (-not $script:State.less.ContainsKey($step)) { $script:State.row = 0 }
}
function Video-Of([string]$url) { if ($url -match '(?:v=|youtu\.be/|/shorts/)([\w-]{11})') { return $Matches[1] } else { return '' } }
# This video's page was refused a little while ago. YouTube often refuses the same one again and lets others through, so the others go first.
function Lately-Refused([string]$url) {
  $v = Video-Of $url; $now = Now-Ms
  return $v -ne '' -and @($script:State.refused | Where-Object { $_.video -ceq $v -and $_.step -ne 'words' -and $_.step -ne 'frames' -and $_.at -gt ($now - 3 * $Hour) }).Count -gt 0
}
# Its captions, or its small pictures, are being left alone.
function Is-Less([string]$mode) { return $script:State.less.ContainsKey($mode) -and $script:State.less[$mode] -gt (Now-Ms) }
function Less-Now { return @('words', 'frames' | Where-Object { Is-Less $_ }) }
$Steps = @{ page = "opening a video's page"; list = 'a list or a search'; video = 'getting a video'; words = 'getting captions'; frames = 'getting the small pictures' }
# Without yt-dlp's directions to its manual.
function Said-Only([string]$why) {
  $t = (($why -replace '^.*?(ERROR|WARNING):\s*', '') -split '\s+(?:Use --|Also see|See\s+https?:)', 2)[0].Trim()
  if ($t.Length -gt 300) { return $t.Substring(0, 300) }
  return $t
}
# Whether this is YouTube refusing. The step it was at and what it said are written down, and what rests is what it refused.
function Refused([string]$why, [string]$step, [string]$url = '') {
  if ($why -notmatch $Refusal) { return $false }
  $now = Now-Ms
  $says = Said-Only $why
  Log ("YouTube refused at {0}: {1}. The last thing it gave was {2}" -f $Steps[$step], $says.TrimEnd('.'), $(if ($script:State.did.step) { '{0}, {1} minutes before' -f $Steps[$script:State.did.step], [Math]::Round(($now - $script:State.did.at) / 60000, 1) } else { 'before this program began' }))
  $today = @($script:State.refused | Where-Object { $_.step -eq $step -and $_.at -gt ($now - 24 * $Hour) }).Count
  $script:State.refused = @(@($script:State.refused) + @(@{ at = $now; step = $step; says = $says; after = $script:State.did.step; after_at = [long]$script:State.did.at; video = (Video-Of $url) }) | Select-Object -Last 20)
  if ($script:State.less.ContainsKey($step)) {
    $script:State.less[$step] = [long]($now + @(1, 2, 4)[[Math]::Min(2, $today)] * $Hour)
    Save-State
    Log ("Only that waits, for {0} minutes. The clips carry on" -f [Math]::Round(($script:State.less[$step] - $now) / 60000, 1))
  } else { Save-State; Rest-Now }
  return $true
}
# Once, for the rests written down before this program knew which step was refused (version 2 and the two older programs): their own logs say. The ones that were only captions go from the record, because the clips did nothing to earn them.
function Sort-Past {
  if ($script:State.sorted) { return }
  try {
    $lines = @()
    foreach ($name in 'HomeDownloader\downloader.log', 'AldershotFetcher\fetcher.log', 'CanopticonFetcher\fetcher.log') {
      foreach ($file in $name, "$name.old") {
        $file = Join-Path $env:LOCALAPPDATA $file
        if (-not (Test-Path $file)) { continue }
        foreach ($l in @(Select-String -Path $file -Pattern 'ERROR:|WARNING: Unable to download' | ForEach-Object { $_.Line })) {
          $when = [regex]::Match($l, '^\W*(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d) ')
          if (-not $when.Success -or $l -notmatch $Refusal) { continue }
          $lines += @{ at = [long]([DateTime]::ParseExact($when.Groups[1].Value, 's', [Globalization.CultureInfo]::InvariantCulture).ToUniversalTime() - [DateTime]'1970-01-01').TotalMilliseconds; words = ($l -match 'Unable to download video subtitles'); says = (Said-Only $l) }
        }
      }
    }
    $keep = @(); $past = @(); $gone = 0
    foreach ($t in @($script:State.told)) {
      $near = @($lines | Where-Object { [Math]::Abs($_.at - $t.at) -le 60000 })
      $page = @($near | Where-Object { -not $_.words })
      if ($near.Count -gt 0) {
        $one = if ($page.Count -gt 0) { $page[0] } else { $near[0] }
        $past += @{ at = [long]$t.at; step = $(if ($one.words) { 'words' } else { 'page' }); says = $one.says; after = ''; after_at = [long]0; video = '' }
      }
      if ($near.Count -gt 0 -and $page.Count -lt 1) {
        $gone++
        # The rest it began, if that is still on.
        if ($script:State.pause -gt $t.at -and $script:State.pause -le $t.at + 4 * $Hour + 60000 -and $t.at -eq @($script:State.told)[-1].at) { $script:State.pause = [long]0 }
      } else { $keep += $t }
    }
    $script:State.told = $keep
    $script:State.refused = @(@($past) + @($script:State.refused) | Select-Object -Last 20)
    Log ("Rests written down before now: {0}. Only for captions, and taken off the record: {1}" -f ($keep.Count + $gone), $gone)
  } catch { Log ("Its past rests couldn't be sorted, and stay as they are: {0}" -f $_.Exception.Message) }
  $script:State.sorted = $true
  Save-State
}
# What a site had written down before this program was here, or before it lost its notes: taken in once, so a rest that is still on is kept.
function Hear-Pace($s, $p) {
  if ($script:State.heard -contains $s.name) { return }
  if ($null -ne $p) {
    $now = Now-Ms
    if ([long]$p.pause_until -gt $script:State.pause -and [long]$p.pause_until -lt $now + 5 * $Hour) { $script:State.pause = [long]$p.pause_until }
    $script:State.asked = @(@($script:State.asked) + @($p.asked | Where-Object { $null -ne $_ } | ForEach-Object { [long]$_ }) | Sort-Object -Unique)
    $all = @($script:State.told) + @($p.told | Where-Object { $null -ne $_ } | ForEach-Object { @{ at = [long]$_.at; hour = [int]$_.hour } })
    # Both sites' programs were on one connection: told within the hour is told once.
    $told = @()
    foreach ($t in @($all | Sort-Object { $_.at })) { if ($told.Count -lt 1 -or $t.at - $told[-1].at -ge $Hour) { $told += $t } }
    $script:State.told = @($told | Select-Object -Last 20)
  }
  $script:State.heard = @(@($script:State.heard) + $s.name)
  Save-State
}

# ---- the sites ----

function Head($s) { return @{ Authorization = "Bearer $($s.key)" } }
# Its key, from this program's own folder, or from the folder of the program that site had: the same key does.
function Read-Keys {
  foreach ($s in $Sites) {
    $own = Join-Path $Keys ("{0}.txt" -f $s.name)
    $was = Join-Path $env:LOCALAPPDATA ("{0}\token.txt" -f $s.old)
    try {
      if (-not (Test-Path $own) -and (Test-Path $was)) { Copy-Item $was $own }
      $s.key = if (Test-Path $own) { (Get-Content -Raw $own).Trim() } else { '' }
    } catch { $s.key = '' }
  }
}
function Call($s, [string]$path, [string]$json, [int]$secs = 60) {
  # As UTF-8 bytes: sent as text, Windows PowerShell turns every letter it has no old code for into a question mark.
  return Invoke-RestMethod -Method Post -Uri ($s.url + $path) -Headers (Head $s) -ContentType 'application/json; charset=utf-8' -Body ([Text.Encoding]::UTF8.GetBytes($json)) -TimeoutSec $secs
}
# Not answering, or answering that it is in trouble: about the site and not about what was sent.
function Is-Down($e) {
  $x = $e.Exception
  if ($x -isnot [Net.WebException]) { return $false }
  if ($null -eq $x.Response) { return $true }
  return [int]$x.Response.StatusCode -ge 500
}
function Ids-Json($all) { return '{"ids":' + (Names-Json @($all | ForEach-Object { $_.id })) + '}' }
function Ask-Site($s, [bool]$youtube) {
  $s.jobs = @()
  if (-not $s.key) { $s.up = $false; return $null }
  $body = '{"program":"' + $Version + '","started":' + ([string]$s.fresh).ToLower() + ',"youtube":' + ([string]$youtube).ToLower() + ',"off":' + ([string]$script:State.off).ToLower()
  if ($script:State.heard -contains $s.name) { $body += ',"pace":{' + (Pace-Json) + '}' }
  # Only Aldershot has the page that shows it. What is for the other site is said to be for it, and nothing more.
  if ($s.name -eq 'aldershot') { $body += ',"now":' + (Doing-Json) + ',"not":' + (Names-Json (Less-Now)) + ',"trouble":{' + (Trouble-Json) + ',"ytdlp":' + (Text-Json $script:Yt) + '}' }
  try {
    $r = Call $s '/fetcher/work' ($body + '}') 30
    if (-not $s.up) { Log ("{0} answers" -f $s.name) }
    $s.up = $true; $s.fresh = $false; $s.beats = $true
    $s.jobs = @($r.jobs | Where-Object { $_ })
    Hear-Pace $s $r.pace
    if ($s.name -eq 'aldershot') { Hear-Rules $r.rules }
    return $r
  } catch {
    # Once, and not every minute it is away.
    if ($s.up -or -not $s.said) { Log ("{0} can't be asked for work: {1}" -f $s.name, $_.Exception.Message) }
    $s.up = $false; $s.said = $true
    return $null
  }
}
function Claim($s, [string]$json) {
  if ($s.name -eq 'aldershot') { $json = $json.Substring(0, $json.Length - 1) + ',"not":' + (Names-Json (Less-Now)) + '}' }
  $r = Call $s '/fetcher/claim' $json 30
  $out = @()
  foreach ($j in @($r.jobs | Where-Object { $_ })) { $out += @{ id = [string]$j.id; url = [string]$j.url; mode = [string]$j.mode; from = $j.from; to = $j.to; frames = $j.frames; most = $j.most; site = $s; done = $false } }
  return $out
}
# Still here, and still at these. Not being able to say so is no reason to stop.
$script:Hand = @()
function Beat {
  foreach ($s in $Sites) {
    if (-not $s.key -or -not $s.up -or -not $s.beats) { continue }
    $ids = @($script:Hand | Where-Object { -not $_.done -and $_.site.name -eq $s.name })
    $said = Ids-Json $ids
    if ($s.name -eq 'aldershot') { $said = $said.Substring(0, $said.Length - 1) + ',"now":' + (Doing-Json) + '}' }
    try {
      $r = Call $s '/fetcher/alive' $said 15
      if ($s.name -eq 'aldershot') { Hear-Rules $r.rules }
    } catch { $s.beats = $false }
  }
}
function Path-Of($w) { if (@('words', 'frames', 'search') -contains $w.mode) { return "/fetcher/look/$($w.id)" } else { return "/fetcher/$($w.id)" } }
function Fail-Want($w, [string]$why) {
  if ($w.done) { return }
  $w.done = $true
  Log ("{0} {1} {2}: {3}" -f $w.site.name, $w.mode, $w.id, $why)
  try { Call $w.site ((Path-Of $w) + '/fail') (@{ error = $why } | ConvertTo-Json -Compress) | Out-Null } catch { Log ("{0} couldn't be told: {1}" -f $w.site.name, $_.Exception.Message) }
}
# Not now: on their lists again as they were, and no try used.
function Give-Back($wants) {
  foreach ($s in $Sites) {
    $some = @($wants | Where-Object { -not $_.done -and $_.site.name -eq $s.name })
    if ($some.Count -lt 1) { continue }
    try { Call $s '/fetcher/back' (Ids-Json $some) | Out-Null } catch { Log ("{0} couldn't be given back {1}: {2}" -f $s.name, $some.Count, $_.Exception.Message) }
    foreach ($w in $some) { $w.done = $true }
  }
}

# ---- programs ----

# A file from the web, under its own name only once all of it is here.
function Get-Whole([string]$url, [string]$to) {
  $part = "$to.part"
  Remove-Item -Force -ErrorAction SilentlyContinue $part
  Invoke-WebRequest -UseBasicParsing $url -OutFile $part -TimeoutSec 900
  Move-Item -Force $part $to
}
# Not Expand-Archive: started from a newer PowerShell, this one finds the newer one's, which it can't run.
function Unzip([string]$zip, [string]$to) {
  Clear-Files $to
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $to)
}
function Ensure-Tools {
  # The older programs have them already: copied, not fetched again.
  foreach ($f in 'deno.exe', 'yt-dlp.exe', 'ffmpeg.exe', 'ffprobe.exe') {
    foreach ($s in $Sites) {
      $was = Join-Path $env:LOCALAPPDATA ("{0}\bin\{1}" -f $s.old, $f)
      if (-not (Test-Path (Join-Path $Bin $f)) -and (Test-Path $was)) { try { Copy-Item $was (Join-Path $Bin $f) } catch {} }
    }
  }
  if (-not (Test-Path (Join-Path $Bin 'deno.exe'))) {
    Log 'Fetching deno'
    $dz = Join-Path $Tmp 'deno.zip'
    Get-Whole 'https://github.com/denoland/deno/releases/latest/download/deno-x86_64-pc-windows-msvc.zip' $dz
    $out = Join-Path $Tmp 'deno'
    Unzip $dz $out
    Get-ChildItem -Path $out -Recurse -Filter 'deno.exe' | Select-Object -First 1 | Copy-Item -Destination (Join-Path $Bin 'deno.exe')
    Clear-Files $out
    Clear-Files $dz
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
    Unzip $zip $out
    Get-ChildItem -Path $out -Recurse -Filter 'ffmpeg.exe' | Select-Object -First 1 | Copy-Item -Destination $ff
    Get-ChildItem -Path $out -Recurse -Filter 'ffprobe.exe' | Select-Object -First 1 | Copy-Item -Destination (Join-Path $Bin 'ffprobe.exe')
    Clear-Files $out
    Clear-Files $zip
  }
}
# One argument as Windows programs read a command line.
function Quote-Arg([string]$a) {
  if ($a -ne '' -and $a -notmatch '[\s"]') { return $a }
  $a = $a -replace '(\\*)"', '$1$1\"'
  $a = $a -replace '(\\+)$', '$1$1'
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
# Run a program and wait for it, but never for ever. $most: the longest it may take. $grows: files that get bigger while it is getting anywhere.
# Gives back what it said, or throws SLEPT (the computer was asleep meanwhile) or why it was stopped.
function Run-Tool([string]$exe, [string[]]$with, [int]$most, [string]$grows) {
  $o = Join-Path $Tmp 'said.txt'
  $e = Join-Path $Tmp 'said-err.txt'
  Remove-Item -Force -ErrorAction SilentlyContinue $o, $e
  $line = (@($with | ForEach-Object { Quote-Arg $_ }) -join ' ')
  # From its own folder: Windows starts this program in System32, and yt-dlp tries a format by writing a scratch file where it was started, which nobody may do there.
  $p = Start-Process -FilePath $exe -ArgumentList $line -WorkingDirectory $Tmp -NoNewWindow -PassThru -RedirectStandardOutput $o -RedirectStandardError $e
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
    if (($now - $said).TotalSeconds -ge $BeatSecs) {
      if ($grows -and $script:Doing.what -eq 'getting') { Moved ([Math]::Max($script:Doing.bytes, (Written $grows))) 'down' }
      Beat; $said = $now
      if ($script:Rules.paused) { $why = 'PAUSED'; break }
    }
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
  if ($grows -and $script:Doing.what -eq 'getting') { Moved ([Math]::Max($script:Doing.bytes, (Written $grows))) 'down' }
  return @{ out = @(Get-Content -Path $o -Encoding UTF8 -ErrorAction SilentlyContinue); err = @(Get-Content -Path $e -Encoding UTF8 -ErrorAction SilentlyContinue) }
}
# yt-dlp, its words as UTF-8, and not waiting long on a dead connection.
function Run-Yt([string[]]$with, [int]$most, [string]$grows) {
  $said = Run-Tool (Join-Path $Bin 'yt-dlp.exe') (@('--encoding', 'utf-8', '--socket-timeout', '30', '--no-progress') + $with) $most $grows
  foreach ($l in @($said.err)) { if ($l -and $l -notmatch $Chatter) { Log $l } }
  return $said
}
# From what has been opened already, so a computer that fell asleep can carry on without opening it again.
function Awake([scriptblock]$what) {
  for ($t = 0; ; $t++) {
    try { return (& $what) } catch {
      if ($_.Exception.Message -ne 'SLEPT') { throw }
      if ($t -ge 3) { throw 'The computer kept going to sleep while it was downloading' }
      Log 'The computer was asleep: starting that one again'
      for ($k = 0; $k -lt 20; $k++) {
        try { Call $Sites[0] '/fetcher/alive' '{"ids":[]}' 15 | Out-Null; break } catch { if (-not (Is-Down $_)) { break }; Start-Sleep -Seconds 3 }
      }
    }
  }
}
# The reason a program gave: one it set aside itself, its last ERROR, or else the last thing it said.
function Reason($said, [string]$else) {
  $all = @($said.out) + @($said.err)
  $why = ($all | Where-Object { $_ -match 'does not pass filter' } | Select-Object -Last 1)
  if (-not $why) { $why = ($said.err | Where-Object { $_ -cmatch '^ERROR' } | Select-Object -Last 1) }
  if (-not $why) { $why = $else }
  if (-not $why) { $why = ($all | Where-Object { "$_".Trim() } | Select-Object -Last 1) }
  return "$why"
}

# ---- sending ----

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
# A part, no faster than it may go: a little at a time, waiting between. Told to pause, it stops where it is.
function Put-Part($s, [string]$url, [byte[]]$bytes, [long]$before) {
  $q = [Net.HttpWebRequest]::Create($url)
  $q.Method = 'PUT'; $q.ContentType = 'application/octet-stream'; $q.ContentLength = $bytes.Length
  $q.AllowWriteStreamBuffering = $false; $q.Timeout = 540000; $q.ReadWriteTimeout = 120000
  $q.Headers.Add('Authorization', "Bearer $($s.key)")
  try {
    $to = $q.GetRequestStream()
    $began = [DateTime]::UtcNow; $beat = $began; $n = 0
    while ($n -lt $bytes.Length) {
      $k = [Math]::Min(16384, $bytes.Length - $n)
      $to.Write($bytes, $n, $k); $n += $k
      Moved ($before + $n) 'up'
      if ($script:Rules.up -gt 0) {
        $early = $n / ($script:Rules.up * 1000.0) - ([DateTime]::UtcNow - $began).TotalSeconds
        if ($early -gt 0.01) { Start-Sleep -Milliseconds ([int]($early * 1000)) }
      }
      if (([DateTime]::UtcNow - $beat).TotalSeconds -ge $BeatSecs) { Beat; $beat = [DateTime]::UtcNow; if ($script:Rules.paused) { $q.Abort(); throw 'PAUSED' } }
    }
    $to.Close()
    $q.GetResponse().Close()
  } catch {
    # The reason as the web gave it, and not wrapped in PowerShell's own.
    for ($x = $_.Exception; $null -ne $x; $x = $x.InnerException) { if ($x -is [Net.WebException]) { throw $x } }
    # The connection dropped partway. That is about the connection and not the file: said the way a site that doesn't answer is, so the part is sent again and the file is kept (decision 183).
    for ($x = $_.Exception; $null -ne $x; $x = $x.InnerException) {
      if ($x -is [IO.IOException] -or $x -is [Net.Sockets.SocketException]) { throw (New-Object Net.WebException(("The connection dropped while it was being sent: {0}" -f $x.Message), [Net.WebExceptionStatus]::ConnectionClosed)) }
    }
    throw
  }
}
# One file, in parts, to the site it is for.
function Send-File($s, [string]$id, [string]$file, [double]$seconds) {
  $b = Call $s "/fetcher/$id/begin" '{}'
  if ($b.ok -eq $false) { throw ("NOT WAITING: {0}" -f $b.line) }
  $fs = [IO.File]::OpenRead($file)
  $n = 0
  Set-Doing 'sending' @{ site = $s; id = $id } $fs.Length
  try {
    while ($fs.Position -lt $fs.Length) {
      $before = $fs.Position
      $bytes = Read-Full $fs $PartBytes
      $n++
      for ($t = 0; $t -lt 4; $t++) {
        try {
          Put-Part $s ("{0}/fetcher/{1}/part/{2}" -f $s.url, $id, $n) $bytes $before
          break
        } catch {
          if ($t -eq 3 -or -not (Is-Down $_)) { throw }
          Start-Sleep -Seconds ([Math]::Min($IdleSecs, 10 * ($t + 1)))
        }
      }
    }
  } finally { $fs.Close() }
  $r = Call $s "/fetcher/$id/finish" ('{"seconds":' + (Num $seconds '0.###') + ',"parts":' + $n + '}')
  if ($r.ok -eq $false) { throw ("The site didn't keep it: {0}" -f $r.line) }
  Log ("Sent {0} {1}: {2}" -f $s.name, $id, $r.line)
  if ($script:State.worked -notcontains $s.name) { $script:State.worked = @(@($script:State.worked) + $s.name); Save-State }
}
function Seconds-Of([string]$file) {
  $secs = 0.0
  try { $said = (Run-Tool (Join-Path $Bin 'ffprobe.exe') @('-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', $file) 60 '').out | Select-Object -First 1 } catch { if (@('SLEPT', 'PAUSED') -contains $_.Exception.Message) { throw }; return 0.0 }
  [void][double]::TryParse("$said".Trim(), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$secs)
  return $secs
}
# A file for one of them. One with nothing in it that plays is a failure, and yt-dlp doesn't always say so. One its site can't take now is kept for it.
function Send-Want($w, [string]$file) {
  if ($w.done) { return }
  $secs = Seconds-Of $file
  if ($secs -le 0) { Fail-Want $w 'yt-dlp made no file that plays'; return }
  try { Send-File $w.site $w.id $file $secs; $w.done = $true } catch {
    if (Is-Down $_) {
      Copy-Item -Force $file (Join-Path $Held ("{0}~{1}.mp4" -f $w.site.name, $w.id))
      [IO.File]::WriteAllText((Join-Path $Held ("{0}~{1}.txt" -f $w.site.name, $w.id)), (Num $secs '0.###'))
      Log ("{0} is down, so {1} is kept for it" -f $w.site.name, $w.id)
      $w.site.up = $false; $w.done = $true
    } elseif ($_.Exception.Message -eq 'PAUSED') { throw } else { Fail-Want $w ("{0}" -f $_.Exception.Message) }
  }
}
function Is-Held($s, [string]$id) { return Test-Path (Join-Path $Held ("{0}~{1}.mp4" -f $s.name, $id)) }
# What was kept for a site that was down.
function Send-Held {
  foreach ($f in @(Get-ChildItem -Path (Join-Path $Held '*.mp4') -ErrorAction SilentlyContinue)) {
    $name, $id = $f.BaseName -split '~', 2
    $s = $Sites | Where-Object { $_.name -eq $name } | Select-Object -First 1
    $txt = Join-Path $Held ($f.BaseName + '.txt')
    if (-not $s -or ([DateTime]::UtcNow - $f.LastWriteTimeUtc).TotalSeconds -gt [double]$HeldHours * $HourSecs) { Clear-Files $f.FullName; Clear-Files $txt; continue }
    if (-not $s.up) { continue }
    # Tried and not taken, it waits longer each time: five minutes, ten, twenty, and then an hour. Sending is what a home connection has least of.
    $had = @(Get-Content $txt -ErrorAction SilentlyContinue)
    $tries = 0; if ($had.Count -gt 1) { $tries = [int]$had[1] }
    if ($tries -gt 0 -and ([DateTime]::UtcNow - (Get-Item $txt).LastWriteTimeUtc).TotalSeconds -lt [Math]::Min(1.0, 5 * [Math]::Pow(2, $tries - 1) / 60) * $HourSecs) { continue }
    try {
      $secs = [double]::Parse([string]$had[0], [Globalization.CultureInfo]::InvariantCulture)
      try { Send-File $s $id $f.FullName $secs } catch {
        if ($_.Exception.Message -notlike 'NOT WAITING*') { throw }
        # It went back on the list while the site was away. Taken again, without what else is wanted of that video.
        $again = Claim $s ('{"id":"' + $id + '"}')
        $rest = @($again | Where-Object { $_.id -ne $id })
        if ($rest.Count -gt 0) { Give-Back $rest }
        if (@($again | Where-Object { $_.id -eq $id }).Count -gt 0) { Send-File $s $id $f.FullName $secs }
      }
      Clear-Files $f.FullName; Clear-Files $txt
    } catch {
      if (Is-Down $_) { $s.up = $false; [IO.File]::WriteAllText($txt, ([string]$had[0] + [Environment]::NewLine + ($tries + 1))); Log ("{0} still couldn't take {1}, which is kept: {2}" -f $name, $id, $_.Exception.Message) } elseif ($_.Exception.Message -eq 'PAUSED') { return } else { Log ("Kept {0}: {1}" -f $id, $_.Exception.Message); Clear-Files $f.FullName; Clear-Files $txt }
    }
  }
}

# ---- one video ----

function Is-Tube([string]$url) { return $url -match '^ytsearch|^https?://([\w-]+\.)*(youtube\.com|youtu\.be|youtube-nocookie\.com)/' }
# A search, or a channel's list: names and lengths, nothing downloaded.
function Do-List($w) {
  $with = @('--flat-playlist', '-J', '--no-warnings')
  # A channel's own search goes on for as long as it is let.
  if ($w.most) { $with += @('--playlist-end', [string][int]$w.most) }
  $said = Run-Yt ($with + @('--', $w.url)) $LookSecs ''
  $json = ($said.out -join '')
  if (-not $json.StartsWith('{')) {
    $why = Reason $said 'yt-dlp read no list'
    if (Is-Tube $w.url) { Refused $why 'list' $w.url | Out-Null }
    Fail-Want $w $why
    return
  }
  if (Is-Tube $w.url) { Did 'list' }
  $path = if ($w.mode -eq 'search') { Path-Of $w } else { "/fetcher/$($w.id)/result" }
  Call $w.site $path $json 120 | Out-Null
  $w.done = $true
}
function Send-About($wants, [string]$file) {
  try {
    if (-not (Test-Path $file)) { return }
    $line = [IO.File]::ReadAllLines($file, [Text.Encoding]::UTF8) | Where-Object { $_.StartsWith('{') } | Select-Object -Last 1
    # Aldershot keeps whose a video is and when it was put up; Canopticon has its own way of knowing.
    $w = $wants | Where-Object { $_.site.name -eq 'aldershot' -and $_.mode -ne 'frames' } | Select-Object -First 1
    if ($line -and $w) { Call $w.site ((Path-Of $w) + '/about') $line | Out-Null }
  } catch { Log ("About: {0}" -f $_.Exception.Message) }
}
# The small pictures YouTube keeps of a video: the sheets that hold the moments asked for, and nothing else.
function Do-Frames($w, [string[]]$load) {
  $said = Awake { Run-Yt (@($load) + @('--no-warnings', '--simulate', '-f', 'sb0/sb1/sb2', '--print', '%(.{title,channel,duration,upload_date,rows,columns,fps,width,height,fragments})j')) $LookSecs '' }
  $json = ($said.out | Where-Object { $_.StartsWith('{') } | Select-Object -Last 1)
  if (-not $json) { throw (Reason $said 'YouTube has no pictures of it') }
  $v = $json | ConvertFrom-Json
  $frags = @($v.fragments)
  if ($frags.Count -lt 1 -or -not $v.fps) { throw 'YouTube has no pictures of it' }
  $every = 1.0 / [double]$v.fps
  $each = [int]$v.rows * [int]$v.columns
  $secs = [double]$v.duration
  $from = 0.0; if ($null -ne $w.from) { $from = [Math]::Min([double]$w.from, $secs) }
  $to = $secs; if ($null -ne $w.to) { $to = [Math]::Max($from, [Math]::Min([double]$w.to, $secs)) }
  $want = @()
  for ($k = 0; $k -lt [int]$w.frames; $k++) {
    $f = [Math]::Floor(($from + ($to - $from) * ($k + 0.5) / [int]$w.frames) / $every + 0.5)
    $n = [int][Math]::Min($frags.Count - 1, [Math]::Floor($f / $each))
    if ($want -notcontains $n) { $want += $n }
  }
  $got = @(); $no = ''
  foreach ($n in $want) {
    $pic = Join-Path $Tmp ("look-{0}-{1}.jpg" -f $w.id, $n)
    try { Invoke-WebRequest -UseBasicParsing -Uri $frags[$n].url -OutFile $pic } catch {
      $no = $_.Exception.Message
      Log ("Sheet {0}: {1}" -f $n, $no)
      # Refused one, it isn't asked for the others.
      if ($no -match $Refusal) { break } else { continue }
    }
    try {
      Invoke-RestMethod -Method Put -Uri ("{0}/fetcher/look/{1}/sheet/{2}" -f $w.site.url, $w.id, $n) -Headers (Head $w.site) -ContentType 'image/jpeg' -InFile $pic | Out-Null
      $got += $n
    } catch { Log ("Sheet {0}: {1}" -f $n, $_.Exception.Message) }
    Remove-Item -Force -ErrorAction SilentlyContinue $pic
  }
  if ($got.Count -lt 1) { throw ("None of its pictures could be fetched. {0}" -f $no).Trim() }
  if (-not (Refused $no 'frames')) { Did 'frames' }
  Call $w.site (Path-Of $w) (@{ title = "$($v.title)"; channel = "$($v.channel)"; secs = $secs; date = "$($v.upload_date)"; w = [int]$v.width; h = [int]$v.height; rows = [int]$v.rows; cols = [int]$v.columns; every = $every; sheets = @($got) } | ConvertTo-Json -Compress) | Out-Null
  $w.done = $true
}
# The English tracks that are the video's own, best first: somebody's captions, and then what YouTube heard. One with tlang in its address is YouTube's translation, which it refuses however slowly it is asked.
function English-Tracks([string]$info) {
  Add-Type -AssemblyName System.Web.Extensions
  $read = New-Object System.Web.Script.Serialization.JavaScriptSerializer
  $read.MaxJsonLength = [int]::MaxValue
  $v = $read.DeserializeObject([IO.File]::ReadAllText($info, [Text.Encoding]::UTF8))
  $out = @()
  foreach ($kind in 'subtitles', 'automatic_captions') {
    if (-not $v.ContainsKey($kind) -or $null -eq $v[$kind]) { continue }
    $has = @($v[$kind].Keys | Where-Object { $_ -match '^en(-|$)' })
    foreach ($name in @(@('en-orig', 'en', 'en-US', 'en-GB', 'en-CA' | Where-Object { $has -ccontains $_ }) + $has)) {
      if (@($out | Where-Object { $_.name -ceq $name }).Count -gt 0) { continue }
      if (@($v[$kind][$name] | Where-Object { $_.ContainsKey('ext') -and $_.ContainsKey('url') -and $_['ext'] -eq 'json3' -and $_['url'] -notmatch '[?&]tlang=' }).Count -gt 0) { $out += @{ name = $name; own = ($kind -eq 'subtitles') } }
    }
  }
  return $out
}
# What is said in it: one track, asked for once for everybody who wants it. Only if that one is refused is the video's other English track asked for, and then no more.
function Do-Words($wants, [string[]]$load, [string]$base) {
  $tracks = @(English-Tracks "$base.info.json")
  if ($tracks.Count -lt 1) { foreach ($w in $wants) { Fail-Want $w 'NO WORDS' }; return }
  $file = ''; $why = ''
  foreach ($track in @($tracks | Select-Object -First 2)) {
    $said = Awake { Run-Yt (@($load) + @('--skip-download', $(if ($track.own) { '--write-subs' } else { '--write-auto-subs' }), '--sub-langs', $track.name, '--sub-format', 'json3', '-o', "$base.%(ext)s")) $LookSecs '' }
    if (Test-Path "$base.$($track.name).json3") { $file = "$base.$($track.name).json3"; $from = $track.name; break }
    # Going on past what fails, yt-dlp only warns of this.
    $why = "$($said.err | Where-Object { $_ -cmatch '^ERROR|^WARNING: Unable to download' } | Select-Object -Last 1)"
    Log ("Its captions track {0} didn't come: {1}" -f $track.name, (Said-Only $why))
  }
  if (-not $file) {
    if (-not $why) { $why = 'yt-dlp made no captions file' }
    throw $why
  }
  Did 'words'
  foreach ($w in $wants) {
    Invoke-RestMethod -Method Post -Uri ($w.site.url + (Path-Of $w)) -Headers (Head $w.site) -ContentType 'application/json' -InFile $file | Out-Null
    $w.done = $true
  }
  Log ("Sent the captions of {0}, from its track {1}" -f (@($wants | ForEach-Object { $_.id }) -join ' and '), $from)
}
function Cut([string]$in, [string]$out, [double]$from, [double]$len) {
  Set-Doing 'working' $null
  Run-Tool (Join-Path $Bin 'ffmpeg.exe') @('-v', 'error', '-y', '-ss', (Num $from '0.###'), '-i', $in, '-t', (Num $len '0.###'), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', $out) $MostSecs $out | Out-Null
}
# Everything both sites want of one video. Its page is opened once, here, and nowhere below.
function Do-Video($wants, [string]$url) {
  $base = Join-Path $Tmp ("v-{0}" -f $wants[0].id)
  Clear-Files "$base*"
  $tube = Is-Tube $url
  $about = "$base.about.txt"
  Log ("Opening {0} for {1}" -f $url, (@($wants | ForEach-Object { "{0} {1}" -f $_.site.name, $_.mode }) -join ', '))
  $said = Run-Yt @('--no-playlist', '--skip-download', '--write-info-json', '--match-filter', '!is_live', '--sleep-requests', '1', '--print-to-file', 'video:%(.{title,channel,uploader,channel_url,upload_date,duration})j', $about, '-o', "$base.%(ext)s", '--', $url) $LookSecs ''
  $info = "$base.info.json"
  if (-not (Test-Path $info)) {
    $why = Reason $said ''
    if (-not $why) { $why = 'yt-dlp could not open it' }
    if ($tube) { Refused $why 'page' $url | Out-Null }
    foreach ($w in $wants) { Fail-Want $w $why }
    return
  }
  if ($tube) { Did 'page' }
  Send-About $wants $about
  $load = @('--load-info-json', $info, '--ignore-errors', '--ffmpeg-location', $Bin)
  $fast = @(Held-To)
  if ($tube) { $fast += @('--sleep-requests', '1') } elseif ($script:Rules.down -le 0) { $fast += @('-N', '8') }
  $fmt = 'bv*[height<=720][ext=mp4]+ba[ext=m4a]/b[height<=720][ext=mp4]/bv*[height<=720]+ba/b[height<=720]/b'

  # Whole, if anybody wants it whole: every stretch and the sound are then cut from it here.
  $whole = $null
  $all = @($wants | Where-Object { $_.mode -eq 'video' })
  if ($all.Count -gt 0) {
    $to = "$base.whole.mp4"
    Set-Doing 'getting' $wants[0]
    $r = Awake { Run-Yt (@($load) + $fast + @('--no-part', '-f', $fmt, '--merge-output-format', 'mp4', '-o', $to)) $WholeSecs "$base*" }
    if (Test-Path $to) { $whole = $to; if ($tube) { Did 'video' } } else {
      $why = Reason $r 'yt-dlp made no file'
      foreach ($w in $all) { Fail-Want $w $why }
      if ($tube -and (Refused $why 'video' $url)) { Give-Back $wants; return }
    }
    if ($whole) { foreach ($w in $all) { Send-Want $w $whole } }
  }

  # The stretches: one run for all of them, whoever they are for. Two that start together are one, as long as the longer, and the shorter is cut from it.
  $parts = @($wants | Where-Object { $_.mode -eq 'section' })
  if ($parts.Count -gt 0) {
    $by = [ordered]@{}
    foreach ($w in $parts) {
      $k = Num ([Math]::Round([double]$w.from, 1)) '0.0'
      if (-not $by.Contains($k)) { $by[$k] = @{ from = [Math]::Round([double]$w.from, 1); to = [double]$w.to; wants = @() } }
      $by[$k].to = [Math]::Max($by[$k].to, [double]$w.to)
      $by[$k].wants += $w
    }
    $r = $null
    if (-not $whole) {
      $ranges = @()
      foreach ($k in $by.Keys) { $ranges += @('--download-sections', ('*{0}-{1}' -f $k, (Num $by[$k].to '0.0'))) }
      $most = [Math]::Min($WholeSecs, $MostSecs + ($by.Count - 1) * [Math]::Ceiling($MostSecs / 3))
      # Each file is named by the second it starts at: yt-dlp numbers chapters and not these.
      Set-Doing 'getting' $wants[0]
      $r = Awake { Run-Yt (@($load) + $fast + @('--no-part', '-f', $fmt) + $ranges + @('--force-keyframes-at-cuts', '--merge-output-format', 'mp4', '-o', "$base.%(section_start)s.mp4")) $most "$base*" }
    }
    foreach ($k in $by.Keys) {
      $g = $by[$k]
      $file = "$base." + (Num $g.from '0.###') + '.mp4'
      if ($whole) { try { Cut $whole $file $g.from ($g.to - $g.from) } catch { if (@('SLEPT', 'PAUSED') -contains $_.Exception.Message) { throw } } }
      foreach ($w in $g.wants) {
        if (-not (Test-Path $file)) {
          $why = if ($r) { Reason $r 'yt-dlp made no file' } else { 'It could not be cut out of the video' }
          Fail-Want $w $why
          if ($tube -and (Refused $why 'video' $url)) { Give-Back $wants; return }
          continue
        }
        if ($tube) { Did 'video' }
        if ([double]$w.to -lt $g.to - 0.05) {
          $short = "$base." + $w.id + '.short.mp4'
          try { Cut $file $short 0 ([double]$w.to - $g.from) } catch { if (@('SLEPT', 'PAUSED') -contains $_.Exception.Message) { throw } }
          if (Test-Path $short) { Send-Want $w $short } else { Fail-Want $w 'It could not be cut to its length' }
        } else { Send-Want $w $file }
      }
      Clear-Files $file
    }
  }

  # The sound only, as Canopticon has it: mono MP3 at 32 kb/s, about 15 MB an hour, which can be entered anywhere.
  $sound = @($wants | Where-Object { $_.mode -eq 'audio' })
  if ($sound.Count -gt 0) {
    $raw = $whole
    $why = 'ffmpeg could not take the sound out'
    if (-not $raw) {
      $to = "$base.raw.mp4"
      Set-Doing 'getting' $wants[0]
      $r = Awake { Run-Yt (@($load) + $fast + @('--no-part', '-f', 'ba/worst', '-o', $to)) $WholeSecs "$base*" }
      if (Test-Path $to) { $raw = $to; if ($tube) { Did 'video' } } else { $why = Reason $r 'yt-dlp made no file' }
    }
    $mp3 = "$base.sound.mp3"
    Set-Doing 'working' $null
    if ($raw) { Awake { Run-Tool (Join-Path $Bin 'ffmpeg.exe') @('-v', 'error', '-y', '-i', $raw, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '32k', '-f', 'mp3', $mp3) $WholeSecs $mp3 } | Out-Null }
    foreach ($w in $sound) { if (Test-Path $mp3) { Send-Want $w $mp3 } else { Fail-Want $w $why } }
    if (-not $raw -and $tube -and (Refused $why 'video' $url)) { Give-Back $wants; return }
  }

  # Its small pictures and what is said in it: last, so that being refused one costs nothing that was open already. Refused, only that kind waits.
  foreach ($w in @($wants | Where-Object { $_.mode -eq 'frames' })) {
    if (Is-Less 'frames') { Give-Back @($w); continue }
    try { Do-Frames $w $load } catch {
      if (@('SLEPT', 'PAUSED') -contains $_.Exception.Message) { throw }
      $why = $_.Exception.Message
      if ($tube) { Refused $why 'frames' | Out-Null }
      Fail-Want $w $why
    }
  }
  $words = @($wants | Where-Object { $_.mode -eq 'words' })
  if ($words.Count -gt 0) {
    if (Is-Less 'words') { Give-Back $words } else {
      try { Do-Words $words $load $base } catch {
        if (@('SLEPT', 'PAUSED') -contains $_.Exception.Message) { throw }
        $why = $_.Exception.Message
        if ($tube) { Refused $why 'words' | Out-Null }
        foreach ($w in $words) { Fail-Want $w $why }
      }
    }
  }
  foreach ($w in $wants) { Fail-Want $w ("This program doesn't know how to do that: {0}" -f $w.mode) }
  Clear-Files "$base*"
}

# ---- looking after itself ----

# A new version of this program, read whole before it takes this one's place.
function Get-Newer([string]$version) {
  $to = Join-Path $Dir 'agent.ps1'
  $new = Join-Path $Dir 'agent.new.ps1'
  Invoke-WebRequest -UseBasicParsing ($Sites[0].url + '/fetcher/one/agent.ps1') -OutFile $new
  $text = Get-Content -Raw $new
  $wrong = $null
  [System.Management.Automation.Language.Parser]::ParseInput($text, [ref]$null, [ref]$wrong) | Out-Null
  if (@($wrong).Count -gt 0 -or -not $text.Contains(('$Version = ' + "'" + $version + "'")) -or -not $text.TrimEnd().EndsWith('# The end.')) { throw 'The new version did not arrive whole' }
  Move-Item -Force $new $to
}
# The two older programs, once this one has got a file to both sites. Each is let finish what it has in hand. Its folder, its key and its log stay; only its place in Startup goes, and into that folder.
function Stop-Old {
  if ($script:State.off) { return }
  foreach ($s in $Sites) { if (-not $s.key -or $script:State.worked -notcontains $s.name) { return } }
  foreach ($s in $Sites) {
    $home0 = Join-Path $env:LOCALAPPDATA $s.old
    if (@(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($home0 + '\', [StringComparison]::OrdinalIgnoreCase) }).Count -gt 0) { return }
  }
  $names = @{ aldershot = 'Aldershot Fetcher.vbs'; canopticon = 'Canopticon Fetcher.vbs' }
  foreach ($s in $Sites) {
    $script1 = Join-Path $env:LOCALAPPDATA ("{0}\agent.ps1" -f $s.old)
    foreach ($p in @(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf($script1, [StringComparison]::OrdinalIgnoreCase) -ge 0 })) {
      if ($p.ProcessId -ne $PID) { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue }
    }
    $vbs = Join-Path ([Environment]::GetFolderPath('Startup')) $names[$s.name]
    if (Test-Path $vbs) { Move-Item -Force $vbs (Join-Path $env:LOCALAPPDATA ("{0}\{1}" -f $s.old, $names[$s.name])) }
  }
  $script:State.off = $true
  Save-State
  Log 'Both sites have had a file from this program, so the two older ones are turned off'
}
function Rest { Start-Sleep -Seconds (Get-Random -Minimum $RestSecs -Maximum ([Math]::Max($RestSecs, $RestMost) + 1)) }

Log ("Started, version {0}" -f $Version)
Clear-Files (Join-Path $Tmp '*')
Load-State
$updated = [DateTime]::MinValue
# A download that failed may be an old yt-dlp: YouTube changes, and yt-dlp with it. It is brought up to date then, at most every few hours.
$script:stale = $false
while ($true) {
  $script:Hand = @()
  try {
    Read-Keys
    Ensure-Tools
    $age = ([DateTime]::UtcNow - $updated).TotalHours
    if ($age -ge 24 -or ($script:stale -and $age -ge 3)) {
      $updated = [DateTime]::UtcNow
      $script:stale = $false
      try { $said = Run-Yt @('-U') 300 ''; foreach ($l in @($said.out)) { Log $l } } catch { Log ("Updating yt-dlp: {0}" -f $_.Exception.Message) }
      try { $script:Yt = "$((Run-Yt @('--version') 60 '').out | Where-Object { $_ -match '^\d{4}\.' } | Select-Object -First 1)".Trim(); Log ("yt-dlp is {0}" -f $script:Yt) } catch { Log ("yt-dlp didn't say which it is: {0}" -f $_.Exception.Message) }
    }
    $may = (Turn-At) -eq 0
    foreach ($s in $Sites) {
      $r = Ask-Site $s $may
      if ($s.name -eq 'aldershot' -and $r -and $r.agent -and $r.agent -ne $Version) {
        Log ("Updating to version {0}" -f $r.agent)
        Get-Newer $r.agent
        $mutex.ReleaseMutex()
        Start-Process -WindowStyle Hidden powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Quote-Arg (Join-Path $Dir 'agent.ps1')))
        exit 0
      }
    }
    if ($script:Rules.paused) { Start-Sleep -Seconds ([Math]::Min(20, $IdleSecs)); continue }
    Send-Held
    Stop-Old
    # Once both have said what they had written down.
    if (@($Sites | Where-Object { $_.key -and $script:State.heard -notcontains $_.name }).Count -lt 1) { Sort-Past }
    # Whoever didn't have the last one is looked at first. What a site had written down may have changed whether YouTube can be asked.
    $may = (Turn-At) -eq 0
    $pick = $null
    # One whose page was refused a little while ago only when there is nothing else.
    foreach ($even in $false, $true) {
      foreach ($s in @(@($Sites | Where-Object { $_.name -ne $script:State.last }) + @($Sites | Where-Object { $_.name -eq $script:State.last }))) {
        foreach ($j in $s.jobs) {
          if ($pick -or ((Is-Tube $j.url) -and -not $may) -or (Is-Less $j.mode) -or (Is-Held $s $j.id) -or (-not $even -and (Lately-Refused $j.url))) { continue }
          $pick = @{ site = $s; job = $j }
        }
      }
    }
    if ($pick) {
      $wants = @(Claim $pick.site ('{"id":"' + $pick.job.id + '"}'))
      if ($wants.Count -gt 0) {
        $script:Hand = $wants
        $alone = @('list', 'search') -contains $pick.job.mode
        if (-not $alone) {
          foreach ($s in @($Sites | Where-Object { $_.name -ne $pick.site.name -and $_.up })) {
            try { $wants = @($wants) + @(Claim $s ('{"url":' + ([string]$pick.job.url | ConvertTo-Json -Compress) + '}')) } catch { Log ("{0} couldn't be asked about it: {1}" -f $s.name, $_.Exception.Message) }
          }
          $script:Hand = $wants
        }
        $script:State.last = $pick.site.name
        if (Is-Tube $pick.job.url) { Take-Turn } else { Save-State }
        try { if ($alone) { Do-List $wants[0] } else { Do-Video $wants $pick.job.url } } catch {
          $why = $_.Exception.Message
          if ($why -eq 'SLEPT') { Log 'The computer was asleep: it goes back on the list'; Give-Back $wants }
          elseif ($why -eq 'PAUSED') { Log 'Paused: it goes back on the list'; Give-Back $wants }
          else { $script:stale = $true; foreach ($w in $wants) { Fail-Want $w $why } }
        }
        Clear-Files (Join-Path $Tmp 'v-*')
        Set-Doing 'nothing' $null
        Beat
        Rest
      } else { Start-Sleep -Seconds ([Math]::Min(5, $IdleSecs)) }
    } else {
      # Until there may be something: a minute, or the moment YouTube may be asked again if that is sooner.
      $till = Turn-At
      $wait = [double]$IdleSecs
      if ($till -gt 0) { $wait = [Math]::Max(1, [Math]::Min($wait, ($till - (Now-Ms)) / 1000 + 0.2)) }
      Start-Sleep -Milliseconds ([int]($wait * 1000))
    }
  } catch {
    Log ("Error: {0}" -f $_.Exception.Message)
    Set-Doing 'nothing' $null
    Give-Back $script:Hand
    Start-Sleep -Seconds ([Math]::Min(30, $IdleSecs))
  }
}
# The end.
`.replaceAll("__VERSION__", ONE_VERSION).replaceAll("__OTHER__", OTHER_SITE).replaceAll("__SITE__", siteOf(origin)).replaceAll("__PART__", String(PART_BYTES)).replaceAll("__PACES__", PACES.join(", ")).replaceAll("__DOWN__", String(GENTLE.down)).replaceAll("__UP__", String(GENTLE.up));
}

/** The installer. With no key it uses the ones the two older programs keep on the computer; a key made in Settings is written in when there is one. */
export function oneInstallPs1(origin: string, key: string | null): string {
  if (key !== null && !/^[a-f0-9]{48}$/.test(key)) throw new Error("not a key");
  return String.raw`# One home downloader for Aldershot and Canopticon: installer. Run once.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Dir = Join-Path $env:LOCALAPPDATA 'HomeDownloader'
$Keys = Join-Path $Dir 'keys'
New-Item -ItemType Directory -Force -Path $Keys | Out-Null
$given = '__KEY__'
if ($given) { Set-Content -Path (Join-Path $Keys 'aldershot.txt') -Value $given }
foreach ($s in @(@('aldershot', 'AldershotFetcher'), @('canopticon', 'CanopticonFetcher'))) {
  $own = Join-Path $Keys ($s[0] + '.txt')
  $was = Join-Path $env:LOCALAPPDATA ($s[1] + '\token.txt')
  if (-not (Test-Path $own) -and (Test-Path $was)) { Copy-Item $was $own }
}
if (-not (Test-Path (Join-Path $Keys 'aldershot.txt'))) {
  Write-Host 'Nothing was installed: there is no Aldershot key on this computer yet.'
  Write-Host 'Open Settings in Aldershot, find Your computer, make a new key, and paste the line it shows.'
  return
}
Invoke-WebRequest -UseBasicParsing '__SITE__/fetcher/one/agent.ps1' -OutFile (Join-Path $Dir 'agent.ps1')
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*HomeDownloader\agent.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
$vbs = Join-Path ([Environment]::GetFolderPath('Startup')) 'Home Downloader.vbs'
$cmd = 'powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File ""' + (Join-Path $Dir 'agent.ps1') + '""'
Set-Content -Path $vbs -Value ('CreateObject("WScript.Shell").Run "' + $cmd + '", 0, False')
Start-Process -WindowStyle Hidden powershell.exe -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $Dir 'agent.ps1') + '"'))
Write-Host ''
Write-Host 'The home downloader is installed and running.'
if (Test-Path (Join-Path $Keys 'canopticon.txt')) { Write-Host 'It has the keys for Aldershot and Canopticon.' } else { Write-Host 'It has the key for Aldershot. No Canopticon key was found on this computer.' }
Write-Host 'The two older downloaders stay until this one has sent a file to both sites. Then it turns them off.'
Write-Host 'It starts by itself when you sign in to Windows. Its log is in' $Dir
`.replaceAll("__KEY__", key ?? "").replaceAll("__SITE__", siteOf(origin));
}

/** Removes it: the Startup entry, the running program, its folder. */
export const ONE_UNINSTALL_PS1 = String.raw`# One home downloader: remove it.
$Dir = Join-Path $env:LOCALAPPDATA 'HomeDownloader'
Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path ([Environment]::GetFolderPath('Startup')) 'Home Downloader.vbs')
Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*HomeDownloader\agent.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Start-Sleep -Seconds 2
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $Dir
Write-Host 'The home downloader is removed.'
`;

/** The one line a person pastes into PowerShell. */
export const oneInstallLine = (origin: string, key: string | null = null): string => {
  if (key !== null && !/^[a-f0-9]{48}$/.test(key)) throw new Error("not a key");
  return `irm '${siteOf(origin)}/fetcher/one/install.ps1${key ? `?t=${key}` : ""}' | iex`;
};
