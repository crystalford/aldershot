/**
 * Aldershot — Workers entry point.
 *
 * Editing is reading. No timeline, no scrubbing, no NLE. See design/ for the
 * spec: design/Aldershot.dc.html is authoritative, docs/archive/handoff-v2/ explains it.
 *
 * Routing follows docs/archive/handoff-v2/10-ROUTES-AND-KEYS.md exactly. The prototype
 * switches surfaces on a single `view` string; the built app gives each one a
 * real URL so work is linkable and the back button works — the prototype's
 * biggest limitation, called out in that doc.
 */

import { askOpen } from "./open-fetch.ts";
import { askTell, canTell, exportSays, movedOn, takesSays, timeLeft, tookOf, videoIs } from "./film-exported.ts";
import { isHome, LAST_VIDEO, videoOf, withBack } from "./ui/back-bar.ts";
import { RING_WIDE } from "./film-mark.ts";
import { FINISH_DEFAULT, isFinish, setFinish } from "./film-finish.ts";
import { changeOver, overAt, takeShotOut } from "./film-over-change.ts";
import { ownLine, hasWords } from "./film-plan.ts";
import { pixabayPhoto, pixabayRow, pixabaySearch, pixabayVideo } from "./stock-pixabay.ts";
import { isService, isTestable, removeServiceKey, saveServiceKey, serviceKey, serviceKeyShown, serviceSays, testKey } from "./service-keys.ts";
import { sendCrew } from "./film-crew-send.ts";
import { canHunt, huntRead, huntSays, sendHunts } from "./film-hunt-send.ts";
import { huntFor, shotLive } from "./film-hunt-run.ts";
import { HUNT } from "./film-hunt.ts";
import { addOwnChannel, askOriginals, channelsIn, clipsIn, dropOwnChannel, isOwn, originalsOf, originalsWaiting, ownChannels, rowFor, useOriginal } from "./film-original-store.ts";
import { renderOriginals } from "./ui/pages/film-originals.ts";
import { renderShorts, shortGoing } from "./ui/pages/film-shorts.ts";
import { SHORT_KIND, saidOn, stretchAt, suggestShorts } from "./film-shorts.ts";
import { madeShorts, SHORT_PICK_S, spanOf } from "./film-short-make.ts";
import { hearTrouble, notNow } from "./home-trouble.ts";
import { aliveFor, backFor, claimFor, heard as downloaderSaid, idsIn, isSpeed, setRules, ONE_VERSION, oneRuns, workFor } from "./home-one.ts";
import { ONE_UNINSTALL_PS1, oneInstallLine, oneInstallPs1, onePs1 } from "./home-one-agent.ts";
import { readPace } from "./home-pace.ts";
import { answerLook, askLook, claimLook, failLook, LOOK_MAX_BYTES, lookForAgent, looksDone, watchUrl, WHOLE_PILE } from "./home-look.ts";
import { saidSoFar, videosOf } from "./film-said-where.ts";
import { doorOf, scriptTitle } from "./door.ts";
import { markShortsDoor, shortsDoorOnce } from "./door-run.ts";
import { addCutExchange, cutChatSystem, cutTalk, cutTurns, notFoundSays, quotesNotFound, talkOrChange } from "./cut-chat.ts";
import { filmAtWork, jobNow, stampOf, type JobNow } from "./job-steps.ts";
import { answeredOpen, OPEN_SAYS, sse, streamText } from "./talk-stream.ts";
import { chatTurns, filmChatSystem } from "./film-chat.ts";
import { KIND_LIKE, kindsOf } from "./kinds.ts";
import { threadMap } from "./thread-map.ts";
import { boardRunId, markLooked, morning, morningSays, NIGHT_HOUR_UTC, setWatch, tonight, watching } from "./scout-night.ts";
import { AGENT_MOMENTS, agentKeyOf, agentUser, dropAgentKey, momentsAnswer, newAgentKey, receiptsAnswer } from "./agent.ts";
import { claimRefusals, refuseClaim } from "./film-claim-looks.ts";
import { claimReads, doneFrom, doneParam, readClaims, spokenLines } from "./film-claim-read.ts";
import { filmsToKeep, keepsWeekly, setKeepWeekly } from "./film-keep.ts";
import { deliverWebhook, newWebhookSecret, saveWebhook, setWebhookOn, webhookOf, webhookSecret } from "./webhook.ts";
import { mailsArrivals, setMailArrivals } from "./arrival-mail.ts";
import { HEARD_FAILED, plainWhy, shownWhy, UPLOAD_FAILED, VOICE_FAILED } from "./plain-why.ts";
import { dropRecipe, NO_MOMENTS, NO_RULES, NOTHING_KEPT, recipeOf, recipesOf, saveRecipe, useRulesOn } from "./recipe.ts";
import { clearArrived, fitChoices, meantChoices } from "./film-fits.ts";
import { addFilmLayer, dropFilmLayer, layerName } from "./film-layers.ts";
import { musicSrc, addFilmMusic, dropFilmMusic, filmMusic, MUSIC_MAX_BYTES, MUSIC_MIMES } from "./film-music.ts";
import { addressOf, clearSpam, deleteMail, draftOf, getThread, listMail, MAIL_STATES, mailCounts, mailSettings, messagesOf, moveMail, ownersAddress, saveMailSettings, seenMail, sendMail, sendOn, takeMail, writerOf, type MailState } from "./mail.ts";
import { afterMail, askDraft, draftsSpent } from "./mail-draft.ts";
import { MAIL_WORDS, renderMail, renderMailNew, renderMailSettings, type MailPage } from "./ui/pages/mail.ts";
import { accountEnv, ownKey, removeOwnKey, saveOwnKey } from "./own-key.ts";
import { makerKeySays, makerKeys, pictureMakerSays, removeMakerKey, saveMakerKey } from "./maker-keys.ts";
import { isKeyed, MAKERS, MAKER_TEXT, type Maker } from "./picture-makers.ts";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { Env } from "./env.ts";
import { ensureV2Schema } from "./schema.ts";
import { clearCookie, consumeToken, mintSession, sessionCookie, startLogin } from "./auth.ts";
import { renderConfirm, renderLanding, renderSignIn } from "./ui/pages/landing.ts";
import { LEGAL, renderLegal, type LegalPage } from "./ui/pages/legal.ts";
import { renderManual } from "./ui/pages/manual.ts";
import { renderGuide } from "./ui/pages/guide.ts";
import { renderNotFound } from "./ui/pages/not-found.ts";
import { renderReceiptsAdmin } from "./ui/pages/receipts-admin.ts";
import { clearStateCookie, finishGoogle, googleConfigured, startGoogle, stateCookie, stateFrom, stateMatches } from "./oauth.ts";
import { noDevNotes, page, type View } from "./ui/shell.ts";
import { readSays, renderBoard, type BoardData } from "./ui/pages/board.ts";
import { boardFor } from "./scout-board-data.ts";
import { createRun, diligence, verifiedRows, writeBeats } from "./scout-store.ts";
import { renderHome } from "./ui/pages/home.ts";
import { renderFootageFull, type FootTab, type SearchMode, hms } from "./ui/pages/footage.ts";
import { standingFor, standingLine } from "./standing.ts";
import { listMoments, listThreads, momentsByIds, searchExact, searchMeaning, threadIdsByClip, countMoments } from "./library.ts";
import { ulid } from "./id.ts";
import { renderSource } from "./ui/pages/source.ts";
import { exportPanel, exportsStrip } from "./ui/pages/export.ts";
import { type Project, blockSources, blocksForProject, cutClips, getProject, listClipsForSource, listProjects, momentForLine, overlapFraction, saveClips, saveCuts, setKept, sourcesInCut, toggleBeatStruck, scopeOf, attachedScope, createProject, titleFromBrief, madeByRules } from "./projects.ts";
import { creditsSay } from "./ui/pages/balance.ts";
import { addMoney, balanceOf, canPay, chargeKeeping, CREDITS_PER_USD, exportCredits, MACHINE_TIMES, isAdd, lately, moneySeen, payFirst, wentOn } from "./balance.ts";
import { addMoneyUrl, applyEvent, billingReady, checkoutUrl, PLANS_ON_SALE, portalUrl, switchPlan, verifyWebhook } from "./billing.ts";
import { mayReadMedia } from "./media-auth.ts";
import { quickSearch } from "./search.ts";
import { beatId, moveBlock, parseOrder, runtimeMs, serialiseOrder, type Block } from "./blocks.ts";
import { buildSummary, LENGTH_LEAST_S, renderBlockSlice, renderCut, type CutGhost, type CutView, type ProjFootTab } from "./ui/pages/cut.ts";
import { previewFromRules, settleOneVideo } from "./assemble.ts";
import { FONT_FILES } from "./ui/fontbytes.ts";
import { checkStorage, storedBytes } from "./storage.ts";
import { LIMITS, rateLimit, reapRateLimits } from "./ratelimit.ts";
import { nameSourceCut, nameUnnamedSources } from "./naming.ts";
import { createShortRender } from "./short-render.ts";
import { cleanTitle, closeAccount, duplicateProject, listTrash, purge, rename, restore, softDelete } from "./library-ops.ts";
import { renderEditorIntake } from "./ui/pages/editor-intake.ts";
import { agentKeyPage, fetcherKeyPage, FREE_METER, hoursOf, renderSettings, renderSite } from "./ui/pages/settings.ts";
import { ACCENT, C } from "./ui/tokens.ts";

/* Named here so the cost panel's categories read as colour decisions. */
const ACCENT_CYAN = ACCENT.cyan;
const ACCENT_GOLD = ACCENT.gold;
const ACCENT_GREEN = ACCENT.green;
const ACCENT_VIOLET = ACCENT.violet;
const ACCENT_RED = ACCENT.red;
import { chooseTake, deleteBeat, getBeats, insertBeat, listTakes, moveBeat, setBeatMedia } from "./projects.ts";
import { lookInStorage, importFromBucket, listConnections, rekeyStorage, saveConnection, usableConnection } from "./connections.ts";
import { ROLES, draftPlan, findForBeats, needAdvice, type Role } from "./plan.ts";
import { readIntent } from "./intent.ts";
import { addBeat, createPlan, getPlan, listPlans, setBeatKept, setFound, setPlanProject } from "./plan-store.ts";
import { DEFAULT_LIMIT_USD, FREE_CAP_USD, isFree, setLimit, spentThisMonth, underAsk, underLimit } from "./spend.ts";
import { renderBeforePost } from "./ui/pages/beforepost.ts";
import { renderProjects, type ProjectCard } from "./ui/pages/home-projects.ts";
import { computerNow } from "./home-now.ts";
import { changedByChat, whereNow } from "./film-moved.ts";
import { lastWorked, filmPulse } from "./film-touched.ts";
import { putOnShot, againAll, askForClips, arrivingReads, arrivingStamp, clipsArriving, queueFinds, tidyList } from "./home-arriving.ts";
import { inBackground } from "./background.ts";
import { type Piece, addPieces, clipJobs, clockS, isMaterialJob, isPieceKind, jobSection, materialCounts, materialOf, namePiece, already, pieceOf, putPieceAway, queueClips, readPiece, savePiece, type NewPiece } from "./material.ts";
import { youtubeId } from "./find-embed.ts";
import { cantAsk, keptPiece, questionBeat, questionSearches, subjectOf } from "./material-scout.ts";
import { fitting, meet, usable, usePiece } from "./material-use.ts";
import { renderCollect, renderMaterial, type MaterialPageData } from "./ui/pages/material.ts";
import { isLens, renderAddPart, renderFilm, shotThumb, type Lens } from "./ui/pages/film.ts";
import { getWide, setCaps, setCount, setSign, setRoom, setWide, isWideRule } from "./film-wide.ts";
import { isToldWay, setTold, TOLD_FIRST, type ToldWay } from "./film-wide.ts";
/** The way of telling a form or the box asked for, or the first choice when it asked for none. */
const toldAsked = (v: unknown): ToldWay => (isToldWay(v) ? v : TOLD_FIRST);
import { atMoment, renderLook } from "./ui/pages/look.ts";
import { checkLink } from "./link-check.ts";
import { askSubject, inOrder, passagesOf, plainSubject, saidCents, SAID_VIDEOS, searchSaid, SHOWN_MOST, subjectsOf, type Passage } from "./said-by-year.ts";
import { ALL_OF_IT, clashCents } from "./said-clash.ts";
import { keptKey, renderSaid, saidRests, SAID_AWAY } from "./ui/pages/said-by-year.ts";
import { askSaid, saidSearch, tidy as tidySaid, SAID_MAX, SAID_PROBLEMS, WHO_MAX } from "./said-find.ts";
import { spanIn } from "./film-ramp.ts";
import { askTempo } from "./film-tempo.ts";
import { agentPs1, installLine, installPs1, UNINSTALL_PS1 } from "./home-fetch-agent.ts";
import { dayOf, aboutsFor, keepAbout, readAbout } from "./video-about.ts";
import { youtubeWords } from "./film-youtube.ts";
import { AGENT_VERSION, urlOfJob, fetchable, beginUpload, claimNext, dropFetcher, failFetch, fetchedSource, fetcherStatus, fetcherUser, finishUpload, JOB_ID, jobForAgent, jobForShot, jobsForMissions, jobsForReads, mayFetch, online, missionSays, missionsWanted, newFetcherKey, putPart, queueMissions, stillThere, queueRead, retryMission, retryShot, shotSays, wantedOf } from "./home-fetch.ts";
import { archiveItem, archiveRow, archiveSearch, archiveVideo } from "./stock-archive.ts";
import { askReel, filmReel, filmReels, judgeShots, OldMachine, REEL_MAX_BYTES, reelStart } from "./film-reels.ts";
import { renderReel } from "./ui/pages/film-reel.ts";
import { renderVoices } from "./ui/pages/film-voices.ts";
import { askSearch, askVoice, cutOf, cutVoice, filmVoice, filmVoices, nameVoice, scoutVoices, voiceCredit, voiceLines, voiceSearch, voiceSub, wouldRun, VOICE_Q_MAX } from "./film-voices.ts";
import { isLocId } from "./voices-loc.ts";
import { filmVideos, type FilmVideo } from "./film-footage.ts";
import { changeGroup, dropGroup, groupToOffer, groupWords, keepLink, library, LINKS_AT_ONCE, linksIn, makeGroup, pickInto, saidInLibrary } from "./footage-library.ts";
import { cueOf, keepPics, PIC_MAX_BYTES, PIC_TYPES, PICS_MOST, picSets, playsIn, setPicsOff, stillsOver, whereSaid, type PicSet } from "./cut-pictures.ts";
import { renderLibrary } from "./ui/pages/footage-library.ts";
import { allLeft, curveOf, dropLeft, keepLeft, lessons, slowPlaces } from "./film-left.ts";
import { renderLeft } from "./ui/pages/film-left.ts";
import { framesOf, LOOKS_FOR, titlesFrom } from "./film-thumb.ts";
import { renderThumb } from "./ui/pages/film-thumb.ts";
import { askBack, backGoing, keepBack, latestBack, remarksIn } from "./film-backtalk.ts";
import { BACK, renderBack } from "./ui/pages/film-backtalk.ts";
import { askSeen, eyesOn, findSeen, placed as placedSeen, plainAsk, seenGoing, seenLeft } from "./seen.ts";
import { renderSeen } from "./ui/pages/seen.ts";
import { tellAll } from "./film-delivery.ts";
import { curvesOf } from "./film-studio.ts";
import { turnTake, takeSpan, type FilmTake } from "./film-takes.ts";
import { clock as clockOf } from "./footage-parts.ts";
import { renderDelivery, type Told } from "./ui/pages/film-delivery.ts";
import { dropFact, keepFact, personFile, quotesScript } from "./person-file.ts";
import { dropStory, getStory, keepStory, notIt, storiesOn, storyWords, tellingsOf } from "./story.ts";
import { channelIn, channelsToWatch, lookAtChannels, markSeen, newWithFits, stopWatching, unseen, uploadsFor, watchChannel, watchedOn } from "./channel-watch.ts";
import { CHANNEL } from "./ui/pages/channel-watch.ts";
import { renderStory, STORY } from "./ui/pages/story.ts";
import { FILE, renderPersonFile } from "./ui/pages/person-file.ts";
import { ownFootage } from "./own-footage-link.ts";
import { IN_FILMS, renderUsed, type Words } from "./ui/pages/footage-films.ts";
import { partPieces, partsOf, partsScript, PICKS_MOST } from "./footage-parts.ts";
import { isLibrary, librariesOff, librariesSay, setLibrary } from "./libraries.ts";
import { tellingWords } from "./gdelt-turn.ts";
import { linesOf as reelLines, picksFor, readSeen, seeCents } from "./film-reel-see.ts";
import { commonsFetch, commonsFor, commonsRow } from "./stock-commons.ts";
import { toUse, usePicks } from "./film-reel-use.ts";
import { namedByStock, nasaFetch, nasaSearch, nasaVideo, nasaVideoSearch, STOCK_KINDS, STOCK_Q_MAX, stockEdit, stockRow } from "./stock-nasa.ts";
import { setClipBest, setClipVolume, setClipFace, setClipsBeside, setClipMark, writeOnto, depthWaiting, voiceOffShot, voiceOnShot, addFilmRule, generateMoods, generateShots, getFilmRules, getPlannedFilm, strictFor, addToFilm, createFilmFromScript, dropFilmScene, editShot, filmNow, filmReads, getFilmPlan, listFilms, markWatched, recordLinkCheck, switchWide, watchedSince, openSampleFilm, openSampleScene, pasteLink, pick, planNewSitting, sittingNow, setClaim, setFilmRule, shotBack, unbackedNow } from "./film-store.ts";
import { dayStart, doneSince, sceneView, todayCard, touchedScenes, type SceneGen } from "./film-scenes.ts";
import { renderScenes } from "./ui/pages/film-scenes.ts";
import { DESIGNS } from "./sketch.ts";
import { renderShot, stockWords } from "./ui/pages/film-shot.ts";
import { filmStamp, filmWaiting, RENDER_WAIT_MS, saidOf } from "./film-live.ts";
import { liveMarkerAt, livePage, liveScript } from "./ui/pages/film-live.ts";
import { routeFilm } from "./film-route.ts";
import { routeCut } from "./cut-route.ts";
import { claimsOf, readReceipt, receiptFromFind, receiptProblem, RECEIPT_PROBLEMS } from "./film-claims.ts";
import { voiceInFilm, filmChecks, filmPackage, slug, zip } from "./film-export.ts";
import { renderFilmExport } from "./ui/pages/film-export.ts";
import { gripsIn, PART_MAX, pullEdge } from "./film-edge-store.ts";
import { readPull } from "./film-edge.ts";
import { playTotal, shotsNow, type PlayShot } from "./film-player.ts";
import { filmRev } from "./film-rev.ts";
import { HEAR_PROBLEMS, hearLines, inOrder as linesInOrder, type HearProblem } from "./film-hear.ts";
import { renderHear } from "./ui/pages/film-hear.ts";
import { filmScript } from "./film-write.ts";
import { filmsTouched, filmVisits, projectIds } from "./film-touched.ts";
import { chooseFace, chosenFaces, faceOf, facesOf, type Face } from "./film-face.ts";
import { tintsFor } from "./project-tint.ts";
import { landedSince } from "./film-away.ts";
import { sceneFrameAt } from "./ui/pages/film-board.ts";
import { playerBig } from "./ui/film-room.ts";
import { isPageView, newPage, type PageView } from "./ui/pages/film-page.ts";
import { watchFilm } from "./film-watch.ts";
import { askEdit, editFilm } from "./film-edit-run.ts";
import { isRoom } from "./film-pace.ts";
import { takeOn } from "./film-rhythm.ts";
import { isRhythmJob, rhythmSection } from "./film-rhythm-job.ts";
import { askRhythm, keepRhythmFile, putRhythm, rhythmAgain, rhythmArrived, rhythmNow, rhythmsOf } from "./film-rhythm-store.ts";
import { renderRhythm, RHYTHM_BIG } from "./ui/pages/film-rhythm.ts";
import { becauseNow, doWatch, watchAsk } from "./film-watch-store.ts";
import { answerSet, openSet, setNow } from "./film-set.ts";
import { answerSays, answerTurn, leftIn, questionsNow, settledKeys, turnsWaiting, unanswer } from "./turn-store.ts";
import { renderRecordPage } from "./ui/pages/record-page.ts";
import { recordedScript } from "./recorded-film.ts";
import { moveScript } from "./film-move.ts";
import { readRemarks, remarksSay, takeRemarks } from "./film-remarks.ts";
import { footageLink } from "./film-own-footage.ts";
import { renderTurn, turnCount, TURN_KINDS, type TurnKind } from "./ui/pages/turn.ts";
import { dropLooks, SHEET_AT_MOST, SHEET_MOST_BYTES, sheetKey } from "./see-video.ts";
import { filmThen, goBackTo, versionsOf } from "./film-versions.ts";
import { putBack, scriptsBefore, seeSwap, setAside, swapIn, useAside } from "./film-swap-store.ts";
import { renderVersion, renderSwap, type SwapPageData } from "./ui/pages/film-swap.ts";
import { cameBack, unheardLinks } from "./scout-unheard.ts";
import { standing } from "./film-standing.ts";
import { joinSays } from "./film-joins.ts";
import { keepError, pageReport, recentErrors, routeOf } from "./site-errors.ts";
import { askCheck, checkSeen, filmIs, latestCheck, sectionChecks } from "./film-check.ts";
import { latestFilmRender, filmRenders, filmStands, SECTION_KIND, sectionRenders } from "./film-render.ts";
import { letGoParts } from "./film-long.ts";
import type { ComputedFilm, FilmPlan, Receipt } from "./film-plan.ts";
import { askFinished, letGoLooks, looksOf } from "./film-looks.ts";
import { ScriptError, SCRIPT_MAX, scriptToFilm } from "./film-script.ts";
import { askPile, finished, getPile, makePile, pileFor, pilesOf, putPileAway, saveScript, setDocs, switchDoc } from "./pile-store.ts";
import { looseIn, type PileDoc } from "./pile.ts";
import { takeDrop } from "./file-drop.ts";
import { agree, EMPTY, saveTreatment, treatments, type Treatment } from "./film-treatment.ts";
import { pressed, renderTreatment } from "./ui/pages/film-treatment.ts";
import { allow, ASK_MS, askMark, askMarked, backWith, challenge, connections, didLately, disconnect, keyUser, MCP_PATH, nextCookie, nextFrom, OAuthError, protectedResource, readAsk, registerClient, serverMetadata, token } from "./connect-auth.ts";
import { E as MCP_E, mcpAnswer } from "./connect-mcp.ts";
import { connectServer, TOOLS } from "./connect-tools.ts";
import { GUIDE, guideText } from "./guide.ts";
import { ALLOW, renderAllow, renderConnectStop } from "./ui/pages/connect.ts";
import { secretOf } from "./auth.ts";
import { pasted, readPileFile } from "./pile-read.ts";
import { renderPile, renderPiles, type PilePageData } from "./ui/pages/pile.ts";
import { HOUSE_DOCS, houseFile, isHouseDoc, mdHtml, screensFrom } from "./materials.ts";
import { renderHouse, renderHouseDoc } from "./ui/pages/materials.ts";
import { renderFilmNew } from "./ui/pages/film-new.ts";
import { renderFill } from "./ui/pages/fill.ts";
import { marksFor, showsSaid } from "./cut-marks.ts";
import { addFilmTake, filmTakes, heardIn, lineKey, readLine, setTakeLayout, takeFile, takeLayout, takeSays } from "./film-takes.ts";
import { isReal, readLink, scoutOn, saysWhereItEnds } from "./film-crew.ts";
import { pictureNeed, planFill, type BlockRef } from "./film-needs.ts";
import { MAX_SHOT_S, MIN_BLOCK_S, strictShots } from "./film-plan.ts";
import type { GenRoom } from "./film-direction.ts";
import { placed } from "./geo-places.ts";
import { designDrawing, mapsToDraw, runFilmDraw, startDrawings, isHandDesign, offerFits, pictureOffer, rewordDrawing, seedWords } from "./film-drawings.ts";
import { askDepth } from "./film-depth.ts";
import { askWords } from "./film-words.ts";
import { askTakes } from "./film-take-run.ts";
import { askRead, costToRead, everyLine, hearWord, putBackMine, leftToRead, linesToRead, namesIn, readerOf, saysOf, setReader, setSay } from "./film-voiced.ts";
import { elevenVoices, FIRST_READER, nameOf, VoiceError, type Reader, type VoiceOffered } from "./voice-makers.ts";
import { renderRead } from "./ui/pages/film-voiced.ts";
import { askStraight, keepStraight, latestStraight, straightExt, straightGoing, straightStamp, STRAIGHT_MOST_BYTES } from "./film-straight-store.ts";
import { renderStraight, STRAIGHT_BIG, STRAIGHT_ODD } from "./ui/pages/film-straight.ts";
import { linesOf as yourLines } from "./film-takes.ts";
import { AIRS, askTrims, pausesIn, readWant, toTrim, trimGoing, trimProblem, TRIM_NO, TRIM_WRONG, type ToTrim } from "./film-trim.ts";
import { askLifts, liftOn, liftsWrong } from "./film-lift.ts";
import { addName, answerNames, askNames, dropName, nameRows, namesAgain, namesToLook, namesWaiting } from "./film-names-store.ts";
import { namesWritten } from "./film-names.ts";
import { renderNames } from "./ui/pages/film-names.ts";
import { askFaces } from "./film-faces.ts";
import { ahead, readAhead, timing } from "./read-ahead.ts";
import { askLight } from "./film-light.ts";
import { askPages, setPageSay } from "./page-words.ts";
import { askFrames, copyKey, keepFrame, readFrame } from "./photo-frame.ts";
import { postsToRead, readPosts } from "./film-posts.ts";
import { fromShelf, keepShot, KEEP_SAYS, renameKept, scriptWithKept, setKeptOff, shelfOf, withKept, type KeepProblem } from "./shelf.ts";
import { watchSheet } from "./film-eyes.ts";
import { numbered, lookSheet } from "./film-see.ts";
import { getLook, isLook, setLook } from "./picture-look.ts";
import { isCapsLook } from "./film-captions.ts";
import { askPoses, cutOnMatch, matches, matchId, posesGoing, posesKept, toPose, usedClips, type Used } from "./film-same-pose.ts";
import { renderMatches, type MatchData, type MatchSide } from "./ui/pages/film-same-pose.ts";
import { askPlaces, clipsPlayed, cutThere, lookKey, placeLooks, places, placesGoing, sameStart, toLook, twice, type OnShot } from "./film-place.ts";
import { KEEPS, renderPlaces, type PlaceShot } from "./ui/pages/film-place.ts";
import { signLabel } from "./film-sign.ts";
import { lengthsFor, scriptWith, shorter, thoughts } from "./film-shorter.ts";
import type { FilmNow } from "./film-store.ts";
import { playerScript } from "./ui/pages/film-player.ts";
import { waysOf } from "./turn-ways.ts";
import { askSounds, askSoundsOf } from "./film-studio-run.ts";
import { drawnRows } from "./ui/pages/drawn.ts";
import { askPieces, drawerOn, dropPiece, piecesLeft } from "./film-pieces.ts";
import { askRants, rantsLeft, rantsOf } from "./film-rant.ts";
import { soundsLeft, studioSays } from "./film-studio.ts";
import { scoutLeave, setScoutLeave } from "./connect-reach.ts";
import { changeWords, keepIt, keepNot, readings, redoNow, saidOf as saidOfReadings } from "./film-redo.ts";
import { besideScript, renderBeside, type Side } from "./ui/pages/film-beside.ts";
import { bankScript, bankView, lineBank } from "./line-bank.ts";
import { BANK_HEAD, renderBank } from "./ui/pages/line-bank.ts";
import { renderShorter, SHORTER_WHY } from "./ui/pages/film-shorter.ts";
import { oneUndone } from "./taste.ts";
import { answerNoticed, keepOwn, offers, ownRules, sayRule, setOwn } from "./own-style.ts";
import { isOwnSaid, type OWN_SAID } from "./ui/pages/own-style.ts";
import { namesOf, styleFrom, stylePutBack } from "./film-style-from.ts";
import { getRef, getStyle, pictureKind, refGiven, refKey, refProblem, REF_BYTES, REF_PROBLEMS, REF_SAID, setRef, setStyle, type SceneRoom } from "./film-style.ts";
import { budgetView, getBudget, isBudget, recFor, setBudget, stillPrice, type RecWay } from "./film-budget.ts";
import type { BudgetCard } from "./ui/pages/film.ts";
import { talkBack, talkHref } from "./film-talk.ts";
import { askFilm } from "./film-ask.ts";
import { addExchange, answerOffer, filmNotes, filmTalk, sayToFilm } from "./film-talk-store.ts";
import { clearDirection, directionProgress, filmDirections, goDirection, settleDirections } from "./film-direction-store.ts";
import { lastVisit, settleAway } from "./film-away.ts";
import { stageJob } from "./film-direct-run.ts";
import { sceneCents, sceneJob } from "./scene-write.ts";
import { DEFAULT_BUDGET } from "./scout-stop.ts";
import { isWaiting, lookQuery, readLook, skipKey } from "./film-look.ts";
import { addCuts, fillerCuts, findPhrase, isSegmentCut, isWordCut, parseCuts, pauseCuts, phraseCuts, serialiseCuts, timeSaved, toggleSegment, toggleWord, type Cut } from "./cuts.ts";
import { ASPECTS, CAPTION_STYLES, createRender, reframeOf, edlForProject, isAspect, isFormat, listFinished, listRenders, type Aspect, type Format } from "./render-job.ts";
import { encoderFor } from "./encode.ts";
import { CLIENT_JS } from "./ui/client.ts";
import { SW_JS } from "./ui/sw.ts";
import { currentUser, getUserById, userForEmail, reconcileUser } from "./user.ts";
import { PLANS, checkCap, isPaid } from "./plans.ts";
import { abortMultipart, canPresign, completeMultipart, createMultipart, presignPart } from "./r2sign.ts";
import { consume, dispatch } from "./queue.ts";
import { reapUsedAudio } from "./audio.ts";
import { BESIDE, meOf, tieMe } from "./screen-me.ts";
import { proxyFirst, backfillProxies } from "./proxy.ts";
import { backfillClipIndex, reapClipIndex } from "./embeddings.ts";
import { rethread, staleThreadUsers } from "./threads.ts";
import { loadRules, saveRules } from "./rule-store.ts";
import { momentsOfBlocks, threadHeads, type ThreadHead } from "./cut-threads.ts";
import { placeGhosts } from "./ghost-place.ts";
import { capText, HALF_AS_LONG, honestReply, parseRules } from "./rule-parse.ts";
import { compileBrief, editShapes, shortlistDiff } from "./brief.ts";
import { UNSURE, classify } from "./classify.ts";
import { allowed, type Move, type Source as PictureSource } from "./pictures.ts";
import { cueSheetFor, cueSheetText } from "./cuesheet.ts";
import { commentary, disputeFor, disputeText, usedSeconds } from "./dispute.ts";
import { beforePost, checklistText } from "./beforepost.ts";
import { overTheLimit, sidecarWanted } from "./captions.ts";
import { captionCues } from "./edl.ts";
import { loudnessVerdict } from "./loudness.ts";
import { answerLead, ask } from "./ask.ts";
import { emptyNote, offerFor } from "./picture-supply.ts";
import { hasNoRaster, quoteCard } from "./graphics.ts";

import { saved as savedCalls } from "./call-cache.ts";
import { itemProgress } from "./jobs.ts";
import { recordCanary, runCanary } from "./canary.ts";
import { slo as sloFor } from "./slo.ts";
import {
  MAX_BYTES,
  addDocument,
  getDocument,
  isDocumentType,
  listDocuments,
  markDocument,
  removeDocument,
} from "./documents.ts";
import { buildManifest, manifestJson, type LeftOut, type ManifestSource } from "./manifest.ts";
import { cutLedger } from "./ledger.ts";
import { addFilmClip, cutsOn, CLIP_KINDS, CLIP_MAX_BYTES, CLIP_MIMES, CLIP_POOL, PHOTO_MAX_BYTES, PHOTO_MIMES, isPhoto, photoOn, clipOf, clipWhen, dropFilmClip, dropFilmClips, moveStill, piecesOn, clipStartMs, clipEndSecs, setClipStart, setQuiet, fitRefusals, fitsSeenAt, footageChoices, refuseFit, footageSince, markFitsSeen, newFits, setClipSound,  matchMoments, clipStartText, clipEndText } from "./film-clips.ts";
import { parseQuiet } from "./clip-quiet.ts";
import { setShortSkip, shortSkips } from "./short-skips.ts";
import { asCandidateModel, isEffort, isModelId } from "./eval-adversarial.ts";
import { judge } from "./judge.ts";
import { publishedReceipt, receiptsHtml } from "./receipts.ts";
import { sharedCard, sharedSound } from "./same-sound-store.ts";
import { COPY_TAG, copySays } from "./copies.ts";
import { footageSetFor } from "./footage-set.ts";
import { takesFor, whatItTakes } from "./cut-takes.ts";
import { namedBy } from "./about.ts";
import { closerRule, closerView, closerProposals } from "./closer.ts";
import { startSays, startsOf, type StartsHow } from "./context.ts";
import { confirmedIn, confirmMoment, confirmRefusal, unconfirmed, unconfirmMoment } from "./confirm.ts";
import { unmeasured } from "./moment-sound.ts";
import { standouts, standoutSays } from "./standouts.ts";
import { doubtProblem, readDoubt } from "./film-doubts.ts";
import { isWay, pitchesFor, tellEdit } from "./film-pitch.ts";
import { heldBy, markRead, readsOf } from "./film-review-store.ts";
import { heldSays } from "./film-review.ts";
import { listDoubts, saveDoubt, seedSampleDoubts, setDoubtOn } from "./film-doubts-store.ts";
import { cantSend, claimBeat, claimSearches } from "./claim-scout.ts";
import { NEEDS_YOU, NOTHING_TO_GO_ON, spaceFor, WRITER_AWAY, writeThreadLine } from "./thread-line.ts";
import { DRAFT_PROBLEMS, draftFilm, draftNote, TOPIC_MAX } from "./film-draft.ts";
import { refusalsDocument } from "./refusals.ts";
import { lengthChange, pickProposal } from "./cut-opening.ts";
import { applyRule, compute, effectLine, fmt as fmtSecs, isOrder, orderText, ruleKey, type Order, type Rule } from "./rules.ts";
import { aspectOf, clipCountsBySource, createSource, editCountsBySource, getSegments, getSource, listSources, playableKey, reapGhostSources } from "./sources.ts";
import { requeueTransientReads } from "./ingest.ts";
import { abortUpload, completeUpload, partSizeFor, startUpload, uploadPart } from "./upload.ts";
import { activeJobs, createJob, getJobs, latestJobFor, recentlyFinished, reReadRefusedBecause, reapStaleJobs } from "./jobs.ts";
import { transcribeObject, transcribeOnce } from "./transcribe.ts";
import { meter, monthUsage } from "./usage.ts";
import { forAccount } from "./call-ledger.ts";
import { TTS } from "./models.ts";
import { wavDurationMs } from "./mp3.ts";
import { begin } from "./begin.ts";
import { assembleFromLibrary, cutPool, recomputeFromRules } from "./assemble.ts";
import { momentsShown, renderRoom, type RoomTab, type Who } from "./ui/pages/room.ts";
import { readPref, resolvePress, writePref } from "./outside.ts";
import { announces, applies, readMode, resolvePress as resolveModePress, writeMode } from "./decide.ts";
import { acqOf, externalMoments, countExternal, dropMission, findsForCut, ghostRefusal, minesOwn, openGhosts, openMissions, type ExternalMoment } from "./scout-external.ts";
import { ADD_SAYS, POD, addFeed, addedSays, adoptLines, listFeeds, searchLines, type AddProblem } from "./podcast-feeds.ts";
/* Not looked for: Highlights under Mine, or another tab. Its own value, so a search knows not to look in podcasts either. */
const EMPTY_EXT: ExternalMoment[] = [];
import { shouldAlign, timingForProject } from "./align-source.ts";
import { JUDGE_VERSION } from "./judge.ts";
import { candidatesFor } from "./beat-find.ts";
import { draftAngles, OWN_TAKE, parseAngles, priceAngles, slateOrder } from "./angles.ts";
import { challenger, FLIP_ROUNDS, leadCost, leadCostSays, loopOf, loopSays, norm, saveLoop } from "./loop.ts";
import { loopJob } from "./loop-run.ts";
import { priceRevision, proposeRevision, takesByPlanBeat, unplacedLine } from "./revise.ts";
import { TAKE_AND_SEND, saveProposal, setRevisionRun, takeProposal, tookSays } from "./revise-store.ts";
import { otioJson } from "./otio.ts";
import { asRate, resolveMarkers, xmemlTimeline } from "./xmeml.ts";
import { renderPlan, type PlanData } from "./ui/pages/plan.ts";
import { renderEval, type EvalData } from "./ui/pages/eval.ts";
import { LEGACY_LABELLER, isVerdict, labellerName, setProgress, type Verdict } from "./eval-set.ts";
import { findMaterial } from "./assemble.ts";
import { claimPassUndo, passLog, recordPass } from "./passes.ts";

export { AlignContainer, DrawContainer, AudioContainer, RenderContainer } from "./render.ts";
export { JobGate, JobRunner } from "./job-objects.ts";

const app = new Hono<{ Bindings: Env }>();

/**
 * WHEN SOMETHING NOBODY CAUGHT GOES WRONG, THE PERSON IS TOLD SO.
 *
 * There was no handler, so anything thrown and not caught (a model that
 * didn't answer where a route had no catch, a database refusal, a mistake
 * of ours) went out as the framework's bare "Internal Server Error". A page
 * script that expects an answer with an `error` in it had nothing to show,
 * and a pressed button looked as though it had done nothing. Found by
 * sending every write route odd bodies (11 Dec 2026).
 *
 * The answer is ours to word and never the machine's: what was thrown is
 * written to the log, with the route, and is not sent. A thrown redirect or
 * "sign in" (requireUser) is not an error and goes out as it always did.
 */
const WENT_WRONG = "That didn’t work, and the fault is ours, not yours. Try it again; if it keeps happening, tell us what you pressed.";
app.onError((err, c) => {
  if (err instanceof HTTPException) return err.getResponse();
  const path = new URL(c.req.url).pathname;
  console.error(`[error] ${c.req.method} ${path}: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
  /* And kept, grouped by what it was (src/site-errors.ts). */
  const kept = keepError(c.env.DB, { where: `${c.req.method} ${routeOf(path)}`, message: err instanceof Error ? `${err.name}: ${err.message}` : String(err), stack: err instanceof Error ? err.stack ?? null : null, path });
  try {
    c.executionCtx.waitUntil(kept);
  } catch {
    /* No execution context (a test): the write goes on by itself. */
  }
  if (path.startsWith("/api/") || (c.req.header("accept") ?? "").includes("application/json")) return c.json({ error: WENT_WRONG }, 500);
  /* A page of its own, with nothing of the app's shell in it: if the shell is what threw, this still answers. */
  return c.html(
    noDevNotes(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Aldershot</title></head>
      <body style="margin:0;background:${C.canvas};color:${C.ink};font-family:system-ui,sans-serif"><div style="max-width:520px;margin:18vh auto 0;padding:0 24px">
      <p style="font-size:17px;line-height:1.5;margin:0 0 18px">${WENT_WRONG}</p>
      <p style="margin:0"><a href="/" style="color:${C.ink};font-size:14px">Back to the start</a></p></div></body></html>`),
    500,
  );
});

/**
 * A WRONG ADDRESS GETS A PAGE (src/ui/pages/not-found.ts), with the bar on it
 * for somebody signed in. A program asking gets JSON, as it did from every
 * route that already said so itself.
 */
app.notFound(async (c) => {
  const path = new URL(c.req.url).pathname;
  if (path.startsWith("/api/") || path.startsWith("/media/") || (c.req.header("accept") ?? "").includes("application/json") || /\.[a-z0-9]{2,5}$/i.test(path)) return c.json({ error: "not found" }, 404);
  /* Who is asking, if that can be known: a database that can't answer is no reason for this page not to. */
  let user: Awaited<ReturnType<typeof currentUser>> = null;
  try {
    await ensureV2Schema(c.env.DB);
    user = await currentUser(c.env, c.req.header("cookie"));
  } catch {
    /* Nobody, then: the page is the same, with the way in on its bar. */
  }
  return c.html(page({ title: "Not found — Aldershot", view: "projects", at: null, screenLabel: "Not found", email: user?.email ?? null }, renderNotFound(Boolean(user))), 404);
});

/** The request context, as every route in this file sees it. */
type Ctx = Context<{ Bindings: Env }>;

/**
 * Reads a JSON body, treating a malformed one as an empty object.
 *
 * `c.req.json<T>().catch(() => ({}))` widens the result to `T | {}`, which
 * then rejects every property access — this keeps the declared shape and
 * makes every field optional at the call site, where it belongs.
 */
/**
 * A field of a posted body, as the words in it: trimmed, and empty when it
 * is missing or is not a string. A body is whatever was sent, whatever type
 * the route wrote down for it; trimming a field without asking threw on a
 * number, and the answer to a body with a 5 where the sentence goes was a 500.
 */
const said = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

async function body<T extends object>(c: { req: { json<U>(): Promise<U> } }): Promise<Partial<T>> {
  return await c.req.json<Partial<T>>().catch(() => ({}) as Partial<T>);
}

/**
 * Every HTML page is per-user and live: it renders this account's footage,
 * this account's jobs, and whatever state they are in right now.
 *
 * These responses carried NO cache-control at all, which does not mean "do not
 * cache" — it means the browser applies its own heuristics, and Safari in
 * particular will happily serve a page back for a long while. Two consequences,
 * one cosmetic and one not:
 *
 *   - fixes did not reach a phone that had already loaded the site, which is
 *     how a corrected mobile layout still looked broken
 *   - far worse, a user could be shown a stale Footage list, a job that has
 *     since finished, or an upload that has since landed
 *
 * `private` keeps any shared cache from holding a signed-in page; `no-store`
 * is the honest instruction for something that is different on every request.
 * Static assets keep their own long cache — this only covers HTML.
 */
/**
 * Which of Footage's three tabs a `?tab=` means.
 *
 * Anything else is Highlights, which is what the tab showed before the other
 * two existed — so an old link, a typo and a crawler all land somewhere real
 * rather than on an empty panel.
 */
function footageTabFrom(raw: string | undefined): ProjFootTab {
  return raw === "videos" || raw === "made" ? raw : "moments";
}

app.use("*", async (c, next) => {
  await next();
  const type = c.res.headers.get("content-type") || "";
  if (type.includes("text/html")) {
    c.res.headers.set("cache-control", "private, no-store, must-revalidate");
    /* The way back to the video, on every page there is (src/ui/back-bar.ts). One whose video can't be read is sent as it is. */
    if (c.req.method === "GET" && c.res.status === 200) {
      const url = new URL(c.req.url), here = videoOf(url), cookie = c.req.header("cookie"), id = here?.id ?? (isHome(url.pathname) ? undefined : new RegExp(`(?:^|;\\s*)${LAST_VIDEO}=([A-Za-z0-9_-]+)`).exec(cookie ?? "")?.[1]);
      const keep = here ? `${LAST_VIDEO}=${here.id}; Path=/; HttpOnly; SameSite=Lax` : isHome(url.pathname) && cookie?.includes(`${LAST_VIDEO}=`) ? `${LAST_VIDEO}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` : null;
      if (id && !here?.main) {
        try {
          await ensureV2Schema(c.env.DB);
          const user = await currentUser(c.env, cookie), v = user ? await c.env.DB.prepare("SELECT id, title FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM film_plans WHERE project_id = v2_projects.id)").bind(id, user.id).first<{ id: string; title: string | null }>() : null;
          if (v) c.res = new Response(withBack(await c.res.text(), { id: v.id, title: v.title ?? "" }), c.res);
        } catch (e) { console.error("[back] the button wasn't put on", e); }
      }
      if (keep) c.res.headers.append("set-cookie", keep);
    }
  }
});

/**
 * A shot named by a page opened before the film's script was changed is looked
 * for where it is now (src/film-moved.ts, decision 105), so what is saved,
 * recorded or put on it lands on it. One whose line is out of the film is left
 * as it came: whoever asked says it isn't there. It changes which shot is
 * asked for and nothing else; each route still asks whose film it is.
 */
const whereItIs = async (c: Ctx, next: () => Promise<void>) => {
  const id = c.req.param("id") ?? "", url = new URL(c.req.url), writes = c.req.method !== "GET" && c.req.method !== "HEAD";
  /* Only what names a shot, and reading one only on its own page. */
  if (writes || c.req.path.endsWith("/film/shot")) {
    let moved = false;
    for (const k of ["at", "line"]) {
      const v = url.searchParams.get(k), to = v && /^[\w-]+:\d+$/.test(v) ? await whereNow(c.env.DB, id, v).catch(() => v) : v;
      if (v && to && to !== v) { url.searchParams.set(k, to); moved = true; }
    }
    if (moved) c.req.raw = new Request(url, c.req.raw);
    if (writes && /^(application\/x-www-form-urlencoded|multipart\/form-data)/.test(c.req.header("content-type") ?? "")) {
      const f = await c.req.formData(), v = f.get("at"), to = typeof v === "string" && /^[\w-]+:\d+$/.test(v) ? await whereNow(c.env.DB, id, v).catch(() => v) : null;
      if (to && to !== v) f.set("at", to);
    }
  }
  await next();
};
app.use("/p/:id/film/*", whereItIs);
app.use("/api/films/:id/*", whereItIs);

/** Health check — no auth, no schema work, so it stays honest when D1 is down. */
app.get("/api/health", (c) => c.json({ ok: true }));

/**
 * The upload service worker.
 *
 * Served from the root so its scope covers every surface — a worker registered
 * at a deeper path could not keep an upload alive across a navigation to a
 * different section, which is the entire reason it exists.
 */
app.get("/sw.js", (c) =>
  c.body(SW_JS, 200, {
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "no-cache",
    "service-worker-allowed": "/",
  }),
);

/** The client runtime: keyboard map, composer, toasts. Served as a module. */
/**
 * The typefaces.
 *
 * Served by us instead of fetched from fonts.googleapis.com on every page
 * load. Immutable and a year long because a font file for a given weight and
 * subset never changes — and unlike /media this is public by necessity: the
 * landing page has to render in the right type before anyone has signed in.
 */
app.get("/fonts/:name", (c) => {
  const bytes = FONT_FILES[c.req.param("name")];
  if (!bytes) return c.notFound();
  return new Response(bytes, {
    headers: {
      "content-type": "font/woff2",
      "cache-control": "public, max-age=31536000, immutable",
      "access-control-allow-origin": "*",
    },
  });
});

app.get("/app.js", (c) =>
  c.body(CLIENT_JS, 200, {
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "no-cache",
  }),
);

/**
 * Phase 0 renders every surface as its designed empty state. There is no auth
 * yet (phase 9) and no ingested footage yet (phase 1), so "fresh" is the honest
 * state for all of them — these are the prototype's own empty states, not
 * placeholders, and they ship as-is.
 */
/*
 * `email` rather than a whole user: the shell only needs an initial for the
 * avatar, which was a hardcoded "C" — the owner's — on every account.
 *
 * REQUIRED, NOT OPTIONAL, and that is the whole fix.
 *
 * It was optional with a neutral fallback, so "every authenticated route has
 * the user in hand" held only as long as everyone remembered. They did not:
 * the editor called page() directly without one and several surfaces here
 * dropped it, so the avatar showed the signed-in initial on Home and a bare
 * bullet the moment you opened a video. Half the app knew who you were.
 *
 * A default that silently produces a plausible-looking wrong answer is the
 * shape of bug that spreads, because nothing ever fails. Making it required
 * turns forgetting into a type error, and a signed-out page now says `null`
 * out loud, which is a statement rather than an omission.
 */
function surface(
  view: View,
  screenLabel: string,
  title: string,
  body: string,
  email: string | null,
) {
  return page({ title, view, screenLabel, email }, body);
}

/* ── Auth ──────────────────────────────────────────────────────────────
   Email link only. See src/auth.ts for why there are no passwords. */

/** Asks for a link. Never reveals whether the address has an account. */
app.post("/auth/start", async (c) => {
  await ensureV2Schema(c.env.DB);
  const form = await c.req.parseBody();
  const email = String(form.email ?? "").trim();

  /*
   * BACK TO THE PAGE THEY WERE ON.
   *
   * Every outcome below used to redirect to "/", which was right while the
   * only form was on the landing page. /signin has one too, and sending
   * somebody who asked to sign in to the marketing page to read "email
   * delivery isn't configured" is answering them somewhere they did not ask.
   *
   * A hidden field rather than the Referer header: Referer is absent behind
   * some privacy settings and forgeable everywhere, and this decides nothing
   * but which of two of our own pages to render. Anything unrecognised goes
   * to "/", so a crafted value cannot send anyone off-site.
   */
  const back = String(form.from ?? "") === "signin" ? "/signin" : "/";

  // Enough of a check to catch a typo, not a regex pretending to validate
  // email — the link either arrives or it does not, which is the real test.
  if (!email.includes("@") || email.length < 5) {
    return c.redirect(`${back}?error=email`, 302);
  }

  /*
   * Limited per ADDRESS, not per IP.
   *
   * The harm is someone else's inbox filling with our links and our sending
   * reputation paying for it, and that harm is keyed to the address being
   * targeted — an attacker rotating IPs would sail past an IP limit while
   * doing exactly the same damage to one person.
   */
  const gate = await rateLimit(c.env.DB, `auth:${email}`, LIMITS.authStart);
  if (!gate.ok) return c.redirect(`${back}?error=toomany`, 302);

  const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
  const { url, sent } = await startLogin(c.env, email, origin);

  if (sent) return c.redirect(`${back}?sent=${encodeURIComponent(email)}`, 302);

  /*
   * The mail provider is not configured, so the link was only logged.
   *
   * Handing it back in the response is a DEVELOPMENT convenience and nothing
   * else. In production it is an authentication bypass: type any address,
   * receive that account's login link on screen, and you are them. This
   * shipped that way for a few minutes and anyone could have signed in as the
   * owner — hence the guard, and hence it keys off the same var that already
   * marks a machine as development.
   *
   * Everywhere else, say plainly that sign-in is not available rather than
   * claiming an email was sent.
   */
  if (c.env.DEV_LOGIN_EMAIL) return c.redirect(`${back}?link=${encodeURIComponent(url)}`, 302);
  return c.redirect(`${back}?error=nomail`, 302);
});

/**
 * Following a link shows a confirm page. It does NOT sign anyone in.
 *
 * The token is spent by the POST below, never by this GET. Mail scanners —
 * Outlook Safe Links, antivirus, some clients — fetch URLs before a human
 * clicks them, and a single-use token consumed on GET is already spent by the
 * time the real click arrives. That is the most common way magic links fail in
 * practice, and it is silent: the user sees "expired" on a link they just
 * received.
 *
 * One extra click buys immunity from every automated fetcher, because none of
 * them submit forms.
 */
app.get("/auth/callback", async (c) => {
  const token = c.req.query("token");
  if (!token) return c.redirect("/?error=link", 302);
  return c.html(renderConfirm(token));
});

/** Spends the token and mints the session. */
app.post("/auth/callback", async (c) => {
  await ensureV2Schema(c.env.DB);
  const form = await c.req.parseBody();
  const token = String(form.token ?? "");
  if (!token) return c.redirect("/?error=link", 302);

  const email = await consumeToken(c.env, token);
  if (!email) return c.redirect("/?error=link", 302);

  const user = await userForEmail(c.env.DB, email, c.env.OWNER_EMAIL);
  const secure = new URL(c.req.url).protocol === "https:";
  c.header("set-cookie", sessionCookie(await mintSession(c.env, user.id), secure));
  return c.redirect(afterSignIn(c), 302);
});

/* ── Sign in with Google ───────────────────────────────────────────────
 * The primary path. See src/oauth.ts for why this exists rather than the
 * email link alone. */

app.get("/auth/google", async (c) => {
  if (!googleConfigured(c.env)) return c.redirect("/?error=nogoogle", 302);

  const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
  const { url, state } = startGoogle(c.env, origin);
  c.header("set-cookie", stateCookie(state, new URL(c.req.url).protocol === "https:"));
  return c.redirect(url, 302);
});

app.get("/auth/google/callback", async (c) => {
  await ensureV2Schema(c.env.DB);
  const secure = new URL(c.req.url).protocol === "https:";

  // The state cookie is single-use whatever happens next.
  c.header("set-cookie", clearStateCookie(secure));

  /*
   * Verify state BEFORE spending the code. Without this an attacker can run a
   * sign-in to completion in someone else's browser and silently leave them
   * inside the attacker's account, where anything they upload is visible.
   */
  if (!stateMatches(c.req.query("state"), stateFrom(c.req.header("cookie")))) {
    return c.redirect("/?error=google", 302);
  }

  const code = c.req.query("code");
  if (!code) return c.redirect("/?error=google", 302);

  const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
  const who = await finishGoogle(c.env, code, origin);
  if (!who) return c.redirect("/?error=google", 302);

  const user = await userForEmail(c.env.DB, who.email, c.env.OWNER_EMAIL, who.name);
  c.header("set-cookie", sessionCookie(await mintSession(c.env, user.id), secure));
  return c.redirect(afterSignIn(c), 302);
});

app.post("/auth/signout", async (c) => {
  c.header("set-cookie", clearCookie(new URL(c.req.url).protocol === "https:"));
  return c.redirect("/", 302);
});

/**
 * What a job was ABOUT, when it is not a source and not a project.
 *
 * `ref_id` points at a source for reading and scoring, at a project for
 * passes, and — since a render's job started pointing at its render rather
 * than at the project — at a RENDER. Home names every row it shows and drops
 * the ones it cannot name, so without this an export in flight would simply
 * disappear from the working row while it ran.
 *
 * One query for all of them rather than one per row: the feed did a clip
 * lookup inside a `.map()`, which is a round trip per item.
 *
 * A render is named after what it is a render OF — the edit's title, or for a
 * short, the video the clip came from — because "Rendered a video" tells you
 * nothing and the id itself is not a name.
 */
async function nameLooseRefs(
  db: D1Database,
  userId: string,
  refIds: string[],
): Promise<Map<string, { title: string; href: string }>> {
  const out = new Map<string, { title: string; href: string }>();
  if (!refIds.length) return out;
  const marks = refIds.map(() => "?").join(",");

  const { results: renders } = await db
    .prepare(
      `SELECT r.id AS ref, p.title AS project_title, p.id AS project_id,
              s.title AS source_title, s.id AS source_id
         FROM renders r
         LEFT JOIN v2_projects p ON p.id = r.project_id
         LEFT JOIN v2_clips cl ON cl.id = r.clip_id
         LEFT JOIN sources s ON s.id = cl.source_id
        WHERE r.user_id=? AND r.id IN (${marks})`,
    )
    .bind(userId, ...refIds)
    .all<{ ref: string; project_title: string | null; project_id: string | null; source_title: string | null; source_id: string | null }>();

  for (const r of renders ?? []) {
    const title = r.project_title ?? r.source_title;
    if (!title) continue;
    out.set(r.ref, {
      title,
      href: r.project_id ? `/p/${r.project_id}/cut` : `/sources/${r.source_id}`,
    });
  }

  /* Clips, for the short-render jobs written before the change above — those
     rows are still in the table and still have to name themselves. */
  const rest = refIds.filter((id) => !out.has(id));
  if (rest.length) {
    const { results: clips } = await db
      .prepare(
        `SELECT cl.id AS ref, s.title AS title, s.id AS source_id
           FROM v2_clips cl JOIN sources s ON s.id = cl.source_id
          WHERE cl.user_id=? AND cl.id IN (${rest.map(() => "?").join(",")})`,
      )
      .bind(userId, ...rest)
      .all<{ ref: string; title: string; source_id: string }>();
    for (const c of clips ?? []) out.set(c.ref, { title: c.title, href: `/sources/${c.source_id}` });
  }

  return out;
}

const homeHandler = async (c: Ctx) => {
  await ensureV2Schema(c.env.DB);

  /*
   * `/` is the landing site when signed out and Home when signed in
   * (10-ROUTES-AND-KEYS.md). Same URL, so a shared link works for both.
   */
  const visitor = await currentUser(c.env, c.req.header("cookie"));
  if (!visitor) {
    /*
     * "Start with Studio" has to end at Studio.
     *
     * The paid CTA pointed at the same free form as the free one, so the plan
     * this page sells could not be bought from it. Checkout needs an account
     * to attach a subscription to, so signing in comes first — the choice is
     * parked in a short-lived cookie and picked up below once there is a user.
     * Both ways in (Google and the email link) land back here, which is why
     * the cookie is read here rather than inside either of them.
     */
    const wants = c.req.query("plan");
    if (isPaid(wants)) {
      c.header(
        "set-cookie",
        `want_plan=${wants}; Path=/; Max-Age=1800; HttpOnly; SameSite=Lax; Secure`,
        { append: true },
      );
    }
    return c.html(
      renderLanding({
        sentTo: c.req.query("sent") ?? null,
        devLink: c.req.query("link") ?? null,
        error: c.req.query("error") ?? null,
        google: googleConfigured(c.env),
      }),
    );
  }

  /* A stored row today's rules would not produce is corrected on the way past
     — see reconcileUser. Home is the page everybody lands on. */
  const user = await reconcileUser(c.env.DB, visitor, c.env.OWNER_EMAIL);

  /* Signed in, and they asked for Studio on the way. Clear it first, so a
     checkout that fails does not trap them in a redirect loop. */
  const wanted = /(?:^|;\s*)want_plan=([a-z]+)/.exec(c.req.header("cookie") ?? "")?.[1];
  if (wanted) {
    c.header("set-cookie", "want_plan=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax; Secure", { append: true });
    if (isPaid(wanted) && user.plan !== wanted) return c.redirect(`/settings?checkout=${wanted}`, 302);
  }
  const [sources, jobs, finished, projects] = await Promise.all([
    listSources(c.env.DB, user.id),
    activeJobs(c.env.DB, user.id),
    recentlyFinished(c.env.DB, user.id),
    listProjects(c.env.DB, user.id),
  ]);

  /*
   * "Fresh" means the account genuinely has nothing to work with — that is
   * what earns the "How this goes" walkthrough.
   *
   * It was `sources.length === 0`, and a source row is created the instant an
   * upload STARTS, before a single byte lands. So the walkthrough vanished
   * mid-onboarding: the user clicked Begin, the page reloaded, and the
   * instructions they were following disappeared while their file was still
   * going up. Somebody whose only video is still uploading has nothing to work
   * with yet.
   */
  const isFresh = !sources.some((s) => s.transcript_state !== "pending");
  const byId = new Map(sources.map((s) => [s.id, s]));

  /* Anything neither a source nor a project — a render, or an old short's
     clip. Resolved in one query for the whole page rather than per row. */
  const loose = [...new Set(
    [...jobs, ...finished]
      .map((j) => j.ref_id)
      .filter((id): id is string => Boolean(id))
      .filter((id) => !byId.has(id) && !projects.some((p) => p.id === id)),
  )];
  const named = await nameLooseRefs(c.env.DB, user.id, loose);

  return c.html(
    surface(
      "home",
      "Home",
      "Aldershot",
      renderHome({
        name: user.name,
        isFresh,
        /*
         * "Overnight" means while you were away, and it has to be at least
         * plausibly true: this counted anything from the last 12 hours, so a
         * file uploaded sixty seconds ago was announced as having landed
         * overnight. It now needs the video to be READ — a still-uploading one
         * has not landed — and the greeting only claims "overnight" when the
         * arrival really was hours ago and you were not here for it.
         */
        landedOvernight: sources.filter(
          (s) =>
            s.transcript_state === "ready" &&
            Date.now() - s.created_at < 12 * 3600 * 1000 &&
            Date.now() - s.created_at > 60 * 60 * 1000,
        ).length,
        /* A job whose source has been deleted is not work in progress — it is
           a leftover. Showing it produced "reading a video and a video". */
        working: jobs
          .filter((j) => !j.ref_id || byId.has(j.ref_id) || projects.some((p) => p.id === j.ref_id) || named.has(j.ref_id))
          .map((j) => ({
            label:
              byId.get(j.ref_id ?? "")?.title ??
              projects.find((p) => p.id === j.ref_id)?.title ??
              named.get(j.ref_id ?? "")?.title ??
              "a video",
            type: j.type,
            stage: j.stage_label ?? "working on",
            pct: j.pct,
          })),
        /*
         * The feed reports finished JOBS, so it can only ever say what really
         * ran. A failure is included and named — coming back to a silent gap
         * where a render should be is worse than coming back to bad news.
         */
        feed: (
          await Promise.all(
            finished.map(async (j) => {
              /*
               * WHAT this was about, or nothing.
               *
               * ref_id points at a source for reading and scoring, at a
               * PROJECT for passes, and at a RENDER for an export. None of
               * the last two matched either list, so those rows read
               * "Rendered a video" and offered an Open that went nowhere. A
               * row that cannot name its subject is dropped rather than shown
               * pointing at a 404.
               *
               * nameLooseRefs did the lookup for the whole page already; this
               * used to run a query per row inside the map.
               */
              const src = byId.get(j.ref_id ?? "");
              const proj = projects.find((p) => p.id === j.ref_id);
              const other = !src && !proj ? named.get(j.ref_id ?? "") : undefined;

              const what = src?.title ?? proj?.title ?? other?.title ?? null;
              if (!what) return null;

              const href = proj ? `/p/${j.ref_id}/cut` : (other?.href ?? `/sources/${src?.id}`);

              /*
               * A DECISION where there honestly is one. The design's feed rows
               * each ask something — "Add it / Skip", "Export / Later" — and
               * this was a changelog where every row said "Open" whatever had
               * happened.
               */
              if (j.state === "failed") {
                return { text: shownWhy(j.error, `Couldn't finish ${what}.`), at: j.finished_at ?? j.created_at, state: j.state, href, link: "Retry" };
              }
              const done: Record<string, [string, string]> = {
                transcribe: [`Finished transcribing ${what}`, "Start cutting"],
                score: [`Found the moments in ${what}`, "Review the cut"],
                shorts: [`Cut shorts from ${what}`, "Open"],
                render: [`Rendered ${what}`, "Download"],
                pass: [`Ran a pass on ${what}`, "Review the cut"],
              };
              const [text, link] = done[j.type] ?? [`Finished ${what}`, "Open"];
              return { text, at: j.finished_at ?? j.created_at, state: j.state, href, link };
            }),
          )
        ).filter((f): f is NonNullable<typeof f> => f !== null),
        /*
         * WHAT YOU HAVE ON THE GO — computed, not stored.
         *
         * This filtered on `pct > 0 && pct < 100`, and nothing anywhere writes
         * v2_projects.pct: every row is 0, so the filter was always empty and
         * this section has never once rendered. `next_action`, which its rows
         * also read, is null on every row too.
         *
         * The editor has been computing exactly this all along. buildSummary
         * gives the line ("2 voiceovers to go."), and whether anything is
         * outstanding is what decides the state — the prototype's own three.
         */
        motion: await Promise.all(
          projects
            .filter((p) => !p.archived_at)
            .slice(0, 6)
            .map(async (p) => {
              /*
               * The line has to describe THIS cut, and buildSummary only
               * knows about beats — so an unassisted cut of a 24-line
               * transcript read "nothing laid down yet." while sitting next to
               * "ready to render". A cut made by striking text has no beats
               * and is still full of content; what it has is blocks.
               */
              const { blocks, cuts, beats } = await blocksForProject(c.env.DB, p, user.id);
              const outstanding = buildSummary(beats);
              const unfilled = beats.length > 0 && outstanding !== "every beat is filled.";
              const kept = blocks.filter((b) => !b.struck).length;
              /*
               * "Ready to render" has to mean a cut EXISTS. Every state but
               * needs-you fell through to it, so a transcript nobody had
               * touched sat on Home claiming it was ready — true in the sense
               * that the button works, and misleading in every sense that
               * matters. What makes it an edit is that someone cut something
               * (cuts) or put something in (beats); otherwise it is the
               * source read back at you, and the honest word is "not started".
               */
              const touched = cuts.length > 0 || beats.length > 0;

              return {
                id: p.id,
                title: p.title,
                poster_r2_key: p.poster_r2_key ?? (p.source_id ? (byId.get(p.source_id)?.poster_r2_key ?? null) : null),
                /* What still wants you, what is already there, or where to start. */
                needs: unfilled
                  ? outstanding
                  : touched
                    ? `${kept} kept · ${hms(runtimeMs(blocks, cuts) / 1000)}`
                    : `${blocks.length} lines · nothing cut yet`,
                state: unfilled
                  ? ("needsyou" as const)
                  : touched && kept > 0
                    ? ("ready" as const)
                    : ("idle" as const),
              };
            }),
        ),
        /* Recent videos, so a cut can be started from Home. listSources is
           already loaded above for the feed's title lookups. */
        footage: sources.slice(0, 8).map((sv) => ({
          id: sv.id,
          title: sv.cut_title || sv.title,
          poster_r2_key: sv.poster_r2_key,
          duration_s: sv.duration_s,
        })),
      }),
      user.email,
    ),
  );
};

/*
 * THE ROOM IS THE FRONT DOOR. The old Home keeps a URL.
 *
 * `/` was Home — a composer and a feed — while /footage and /projects were
 * two more pages over the same library. One Take is one room, so / serves it
 * and the nav's Home link already points here.
 *
 * Home is not deleted. It carries a finished-while-you-were-away feed and a
 * "what is part-made" section the room does not cover yet, and removing a
 * surface before its replacement covers it is how a product loses features
 * quietly. It goes when the room covers it, not before — and until then it is
 * at /home, reachable and unadvertised.
 *
 * Signed out, / is still the landing site, which is Home's own branch: a
 * shared link has to work for someone with no account.
 */
/* /home was a second Home ("What are we making today?") that nothing linked to once the bar had Projects on it. Signed in, it leads to the one there is; signed out it is still the landing page, as a link shared from there expects. */
app.get("/home", async (c) => {
  await ensureV2Schema(c.env.DB);
  return (await currentUser(c.env, c.req.header("cookie"))) ? c.redirect("/", 303) : homeHandler(c);
});
app.get("/", async (c) => {
  /*
   * THE SCHEMA FIRST, BECAUSE THIS ROUTE ASKS A QUESTION BEFORE DELEGATING.
   *
   * Both handlers below ensure the schema as their first statement. This one
   * has to read the database to decide WHICH of them to call — and so it was
   * the only route in the product that queried before anything had created
   * the tables. On a database with no schema, every page answered 200 and
   * `/` answered 500: the front door, and the first URL anybody visits,
   * including on a fresh deployment.
   *
   * Found by CI on a clean runner, where the D1 is created empty. It cannot
   * be found on a machine that has ever run the app once, which is every
   * machine this was written on.
   *
   * It is free to call twice — ensureV2Schema returns on a memo after the
   * first — so the handlers keep their own calls and do not depend on this.
   */
  await ensureV2Schema(c.env.DB);
  const visitor = await currentUser(c.env, c.req.header("cookie"));
  if (!visitor) return homeHandler(c);
  /* Home is your projects (src/ui/pages/projects.ts). The room's own links still say which of its tabs, search or attached footage they mean, and get the room. */
  if (c.req.query("tab") === "projects") return c.redirect("/", 303);
  return ["tab", "q", "attach", "ext", "who", "mode", "podcast"].some((k) => c.req.query(k) !== undefined) ? roomHandler(c) : projectsHandler(c, visitor.id, visitor.email);
});
/* NEW: the room, with your footage and the box to say what to make of it. */
app.get("/make", (c) => roomHandler(c));

/** Home: what you were making, as pictures. A film's length and parts come from the film as it stands; a cut's as its card always had them. */
async function projectsHandler(c: Ctx, userId: string, email: string) {
  const t0 = Date.now(), db = readAhead(c.env.DB);
  /* Every film on the page is read whole, twelve questions each: at once, as one list (src/read-ahead.ts). */
  const [worked, edits, known, jobs] = await Promise.all([filmsTouched(db, userId), editRows(db, userId), listFilms(db, userId), activeJobs(db, userId)]);
  /* A film is as new as the last thing done to it, and the last one worked on is first. */
  const rows = edits.map((p) => ({ ...p, updated_at: Math.max(p.updated_at, worked.get(p.id) ?? 0) })).sort((a, b) => b.updated_at - a.updated_at), films = new Set(known.map((f) => f.id));
  ahead(...rows.slice(0, 24).filter((p) => films.has(p.id)).flatMap((p) => filmReads(db, p.id)));
  const [chosen, seenAt, material] = await Promise.all([chosenFaces(db, userId), filmVisits(db, userId), materialCounts(db, userId)]);
  const turns = await turnsWaiting(db, userId);
  const cards = await Promise.all(rows.map(async (p, i): Promise<ProjectCard & { faces?: Face[] }> => {
    const base = { id: p.id, title: p.title || "Untitled", updatedAt: p.updated_at, madeAt: p.created_at, poster: p.poster_r2_key ? `/media/${p.poster_r2_key}` : null, ...(films.has(p.id) && !seenAt.has(p.id) ? { unopened: true } : {}) };
    if (!films.has(p.id) && p.kind === "collection") {
      const m = material.get(p.id), yt = m?.clip ? youtubeId(m.clip) : null;
      return { ...base, kind: "Collecting", secs: null, parts: null, pieces: m?.n ?? 0, poster: m?.photo ? `/media/${m.photo}` : yt ? `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` : null };
    }
    if (!films.has(p.id)) return { ...base, kind: "Cut", secs: p.runtime_s, parts: null };
    /* The newest few are worked out; past those, a card says less rather than the page taking longer. */
    const plan = i < 24 ? await getFilmPlan(db, p.id).catch(() => null) : null, now = plan ? await filmNow(db, p.id, plan) : null;
    if (!now) return { ...base, kind: "Video", secs: null, parts: null };
    /* Where it stands, what has come back for it since it was last open, and every shot of it that could be its picture. */
    const shots = shotsNow(now), st = standing(now.film, shots, now.abouts), was = seenAt.get(p.id);
    return { ...base, kind: "Video", secs: now.film.totalS, parts: now.film.sections.length, faces: filmFaces(shots), landed: was ? landedSince(was, now.film, now.finds, now.drawings, []).length : 0, stands: { level: st.level, why: st.why, done: st.counts.pictured + st.counts.recorded, of: st.counts.shots + st.counts.lines }, unread: Math.max(0, st.counts.lines - st.counts.recorded), turn: turns.has(p.id) };
  }));
  /* A frame of its own for each, from the top: the one the person chose, or the first that no project above it is showing. */
  const taken = new Set<string>();
  for (const x of cards) {
    const pick = chosen.has(x.id) || !x.poster ? faceOf(x.faces ?? [], chosen.get(x.id) ?? null, taken) : null;
    if (!pick) continue;
    taken.add(pick.key);
    x.poster = pick.img ?? null;
    if (!pick.img) x.frame = shotThumb(pick.shot);
  }
  const names = new Map(rows.map((p) => [p.id, p.title])), working = [...new Set(jobs.filter((j) => j.state !== "failed" && j.ref_id && names.has(j.ref_id)).map((j) => `“${names.get(j.ref_id!)}”`))];
  c.header("server-timing", timing([`all;dur=${Date.now() - t0}`], db));
  return c.html(page({ title: "Projects — Aldershot", view: "projects", screenLabel: "Projects", email }, renderProjects({ projects: cards, working, all: c.req.query("all") === "1" })));
}


/**
 * The edits, shaped for a card.
 *
 * Two surfaces need exactly this — /projects and Footage's Edits tab — so it
 * is one function. Writing it twice is how Footage and Clipping came to
 * disagree about a count before.
 */
async function editRows(db: D1Database, userId: string) {
  const projects = (await listProjects(db, userId)).filter((p) => !p.archived_at);

  /*
   * A project's state pill is derived from its beats, not stored: "needs you"
   * means a voice or reaction beat has no recording yet. Stored, it would go
   * stale the moment a beat was recorded from any other surface.
   */
  const rows = await Promise.all(
    projects.map(async (p) => {
      const beats = await getBeats(db, p.id);

      /*
       * A project has no poster of its own until it is rendered, so it borrows
       * the frame of its first clip — a real frame from the footage, which is
       * what the design requires. Left empty, every card on this surface was a
       * black rectangle and the page stopped reading as a video tool.
       */
      let posterKey = p.poster_r2_key;
      if (!posterKey) {
        const firstClipId = beats.find((b) => b.clip_id)?.clip_id;
        if (firstClipId) {
          const clip = await db
            .prepare(`SELECT frame_r2_key FROM v2_clips WHERE id=?`)
            .bind(firstClipId)
            .first<{ frame_r2_key: string }>();
          posterKey = clip?.frame_r2_key ?? null;
        }
      }

      /* Runtime is the sum of the beats, for the same reason. */
      const runtime = beats.reduce((n, b) => n + (b.dur_ms ?? 0), 0);

      return {
        id: p.id, title: p.title, kind: p.kind, pct: p.pct, created_at: p.created_at,
        runtime_s: p.runtime_s ?? (runtime ? Math.round(runtime / 1000) : null),
        next_action: p.next_action,
        poster_r2_key: posterKey, updated_at: p.updated_at,
        beats: beats.length,
        needs: beats.filter((b) => (b.kind === "vo" || b.kind === "react") && !b.media_r2_key).length,
      };
    }),
  );

  return rows;
}

/*
 * PROJECTS IS A TAB OF THE ROOM, so this is where the old page goes.
 *
 * 02-SCREENS.md: "Home, Footage and Projects were three pages describing one
 * library." The room folded all three in and has carried a `projects` tab
 * since; this page was left mounted and linked to from nowhere — no href in
 * src/ui/ pointed at it, so it was a surface with no door, rendering a second
 * answer to a question the room already answers.
 *
 * A redirect rather than a deletion: the URL is three years of nobody's
 * bookmarks and one of somebody's, it costs a line, and it lands on the same
 * list. 303 and not 302 — this is "that page is now over here", permanently.
 */
app.get("/projects", (c) => c.redirect("/", 303));

/**
 * THE ROOM — One Take's front door, with no project open.
 *
 * Home, Footage and Projects were three pages describing one library. This is
 * the one surface they fold into (docs/handoff/02-SCREENS.md). It is mounted
 * at /room while the old pages are still linked to from the nav and from the
 * editor's back links; /room becomes / once nothing points at them.
 *
 * Every count is read, never estimated. The tab lists are loaded ALL of them
 * rather than only the active one, for the same reason the Footage page does:
 * the tab bar shows each count, and a count that disagrees with its list is a
 * bug this product has already had twice.
 */
const roomHandler = async (c: Ctx) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const t = c.req.query("tab");
  const tab: RoomTab = t === "highlights" ? "highlights" : t === "projects" ? "projects" : "videos";
  const q = (c.req.query("q") || "").trim();
  /*
   * MINE · EXTERNAL · ALL.
   *
   * "all" is the default, as it is in the prototype — a person who has never
   * run Scout should not have to find a filter to see their own footage, and
   * a person who has should not have to go looking for what it found. An
   * unknown value falls back to all rather than refusing: it is a view, and
   * a bookmarked link with a typo in it should show the library.
   */
  const w = c.req.query("who");
  const who: Who = w === "mine" ? "mine" : w === "external" ? "external" : "all";

  /*
   * WHAT IS ATTACHED, from the URL.
   *
   * Server-rendered, so the selection has to survive a page load and the URL
   * is the only place that cannot get out of step with what is on screen.
   * Filtered against the user's own sources on render as well as on submit:
   * a stale id in a bookmarked link should quietly drop out rather than show
   * a video that is not there.
   */
  const attachParam = (c.req.query("attach") || "").split(",").filter(Boolean);
  /* The ghost list, kept apart from the source list for the reason RoomData
     says: a ledger id is not a source id and must not be scoped against. */
  const extParam = (c.req.query("ext") || "").split(",").filter(Boolean);
  /* Which retriever the person asked for. Both still run and fuse — this
     says which one they chose to see first, and whether to say the index is
     off. "exact" means they asked for the words, so the notice is not news. */
  const mode: "meaning" | "exact" = c.req.query("mode") === "exact" ? "exact" : "meaning";

  const [sources, projects, threads, clipsPer, momentCount, jobs, externalCount, outsidePref, askMode, recent] =
    await Promise.all([
      listSources(c.env.DB, user.id, "newest"),
      listProjects(c.env.DB, user.id),
      listThreads(c.env.DB, user.id),
      clipCountsBySource(c.env.DB, user.id),
      countMoments(c.env.DB, user.id),
      activeJobs(c.env.DB, user.id),
      countExternal(c.env.DB, user.id),
      readPref(c.env.DB, user.id),
      readMode(c.env.DB, user.id),
      recentlyFinished(c.env.DB, user.id),
    ]);

  /*
   * A JOB WITH NOTHING TO NAME IS NOT SHOWN.
   *
   * The same rule Home follows: a job whose ref_id matches no source and no
   * project would render as "a video", which is a progress bar for something
   * the person cannot find. Better to say nothing about it than to say that.
   */
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  /*
   * PER-ITEM PROGRESS WHERE THE JOB HAS ITEMS, and the job's own pct where
   * it does not.
   *
   * `pct` is written by whatever stage is running, so a stage that reported
   * ninety per cent and then died leaves a job claiming nine tenths of work
   * that never happened. A count of item rows cannot say that. This moved
   * here from the bell, which was the only thing reading it.
   */
  const working = await Promise.all(
    jobs
      .filter((j) => !j.ref_id || sourceById.has(j.ref_id) || projects.some((p) => p.id === j.ref_id))
      .map(async (j) => ({
        label:
          sourceById.get(j.ref_id ?? "")?.title ??
          projects.find((p) => p.id === j.ref_id)?.title ??
          "a video",
        type: j.type,
        stage: j.stage_label ?? "working on",
        pct: j.pct,
        says: (await itemProgress(c.env.DB, j.id))?.says ?? null,
      })),
  );

  /*
   * AND WHAT FINISHED, which only the bell used to show.
   *
   * Named by the same rule the running list follows: a job whose ref_id
   * matches no source and no project would read as "a video", which is news
   * about something the person cannot find.
   */
  const finished = recent
    .filter((j) => !j.ref_id || sourceById.has(j.ref_id) || projects.some((p) => p.id === j.ref_id))
    .map((j) => ({
      label:
        sourceById.get(j.ref_id ?? "")?.title ??
        projects.find((p) => p.id === j.ref_id)?.title ??
        "a video",
      failed: j.state === "failed",
    }));

  /*
   * SEARCH IS THE SAME RETRIEVAL THE ASSEMBLY PATH USES.
   *
   * findMaterial runs meaning and exact words as peers and fuses them by
   * rank. Calling it here rather than writing a second search means the room
   * and the cut can never disagree about what the library contains — and when
   * somebody types a sentence into the box and then asks for a cut of it, the
   * same moments come back.
   *
   * `how` tells us whether the index took part, which is the only thing the
   * notice on screen claims.
   */
  let moments: Awaited<ReturnType<typeof listMoments>>;
  let meaningUnavailable = false;
  if (q) {
    const found = await findMaterial(c.env, user.id, q, 60);
    /*
     * A SEARCH THAT MATCHED NOTHING RETURNS NOTHING.
     *
     * findMaterial falls back to the most recent moments when neither
     * retriever matches, which is right for a BRIEF — "eight minutes on
     * whatever you have" is a request for material — and wrong for a search
     * box, where it answered "turpentine" with the whole library. Caught by
     * searching for a word that is not in the seeded footage and getting
     * nine moments back.
     *
     * `how === "recent"` is findMaterial saying so itself, which is why it
     * reports it.
     */
    moments = found.how === "recent" ? [] : found.moments;
    meaningUnavailable = found.how !== "meaning";
  } else {
    moments = await listMoments(c.env.DB, user.id, 60);
  }

  const mine = new Set(sources.map((s) => s.id));
  const attached = attachParam.filter((id) => mine.has(id));

  /*
   * ONE LIST, TWO PROVENANCES.
   *
   * Doc 18: an external moment "uses the same table and engine as the user's
   * own moments". It does not literally share v2_clips — nothing was
   * downloaded, so there is no clip — but it shares the LIST, and the filter
   * is how a person stops it being lost among six hundred of their own.
   *
   * Only read when it could be shown. Under Mine the query is not run at
   * all, which keeps the common case at the cost it was before this landed.
   */
  const externals =
    who === "mine" || tab !== "highlights" ? EMPTY_EXT : await externalMoments(c.env.DB, user.id, 60);
  const extAttached = extParam.filter((id) => externals.some((e) => e.id === id) || (id.startsWith(POD) && extParam.length <= 50));

  /*
   * A SEARCH FILTERS THE EXTERNAL ROWS TOO, on their words.
   *
   * findMaterial searches v2_clips, which these are not in, so a search with
   * externals showing would otherwise have returned every find regardless of
   * the query — the Highlights list claiming nine matches and showing forty.
   * Matching the quote is the honest version of the same thing until the
   * ledger is indexed.
   */
  const extTerms = q.toLowerCase().split(/\s+/).filter((x) => x.length > 1);
  /* The podcasts the person added (src/podcast-feeds.ts), searchable by what was said: their lines are outside moments too, found only by a search — an hour of an episode is hundreds of lines. */
  const pods = extTerms.length && externals !== EMPTY_EXT ? await searchLines(c.env.DB, user.id, extTerms) : [];
  const podCards = pods.map((p) => ({ id: p.id, quote: p.quote, frame_r2_key: "", source_title: p.title, host: "podcast", t_start_s: p.tStartS, url: p.url, acq: acqOf(null) }));
  const extHits = [
    ...(extTerms.length
      ? externals.filter((e) => {
          const hay = `${e.quote} ${e.source_title}`.toLowerCase();
          return extTerms.every((term) => hay.includes(term));
        })
      : externals),
    ...podCards,
  ];

  const mineCards = moments.map((m) => ({
    id: m.id,
    quote: m.quote,
    frame_r2_key: m.frame_r2_key,
    media_key: m.source_key,
    source_title: m.source_title,
    thread_name: m.thread_name,
    provenance: "mine" as const,
    at_s: m.start_ms / 1000,
    dur_s: (m.end_ms - m.start_ms) / 1000,
    attached: attached.includes(m.id),
  }));
  const extCards0 = extHits.map((e) => ({
    id: e.id,
    quote: e.quote,
    frame_r2_key: e.frame_r2_key,
    source_title: e.source_title,
    thread_name: null,
    provenance: "external" as const,
    acq: e.acq,
    host: e.host,
    at_s: e.t_start_s,
    attached: extAttached.includes(e.id),
  }));
  /*
   * THE TAB'S COUNT IS THE LENGTH OF THE LIST UNDER IT.
   *
   * This file already says it twice: "a count that disagrees with its list is
   * a bug this product has already had twice". It had it a third time — the
   * Highlights tab read the user's own moments while the list showed three
   * finds beside them, so a library with nothing of its own said 0 over
   * three cards. The count is what is shown, and `who` decides what that is.
   */
  const shown =
    who === "external" ? extCards0 : who === "mine" ? mineCards : [...mineCards, ...extCards0];
  const shownCount = momentsShown(who, momentCount, externalCount);

  return c.html(
    page(
      { title: "New — Aldershot", view: "room", at: "new", screenLabel: "The room", email: user.email },
      renderRoom({
        recipes: (await recipesOf(c.env.DB, user.id)).map((r) => ({ id: r.id, name: r.name, rules: r.rules.length })),
        recipeSaid: RECIPE_SAID[c.req.query("recipe") ?? ""] ?? null,
        ...(tab === "videos" ? await podcastsFor(c.env.DB, user.id, c.req.query("podcast") ?? "") : {}),
        tab,
        outsidePref,
        askMode,
        attached,
        q,
        mode,
        meaningUnavailable: mode === "exact" ? false : meaningUnavailable,
        threads: threads.map((t) => ({ name: t.name, moments: t.clip_count })),
        /* Each thread in four moments, under the archive sentence (src/thread-map.ts). */
        threadMap: await threadMap(c.env.DB, user.id),
        working,
        finished,
        sources: sources.map((s) => ({
          id: s.id,
          title: s.title,
          poster_r2_key: s.poster_r2_key,
          media_key: s.proxy_r2_key || s.r2_key || null,
          transcript_state: s.transcript_state,
          duration_s: s.duration_s,
          clips: clipsPer.get(s.id) ?? 0,
        })),
        who,
        ext: extAttached,
        moments: shown,
        projects: projects.map((p) => ({
          id: p.id,
          title: p.title,
          kind: p.kind,
          updated_at: p.updated_at,
        })),
        switch: projects.map((p) => ({
          id: p.id,
          title: p.title,
          runtime_s: p.runtime_s,
          poster_r2_key: p.poster_r2_key,
          updated_at: p.updated_at,
          next_action: p.next_action,
        })),
        counts: {
          /*
           * READ, NOT UPLOADED.
           *
           * This was sources.length, and the title row says "N videos read"
           * over it. On the only account where the two differ — a new one
           * whose first upload failed — it read "1 video read · 0 moments"
           * above a line saying that video didn't finish, which is the page
           * contradicting itself about the one thing that had happened.
           *
           * Found by driving the first run as somebody who had just signed
           * up (scripts/walk.cjs --fresh). Every check before it ran on an
           * account where every source had already been read, so the two
           * numbers were always the same number.
           */
          sources: sources.filter((s) => s.transcript_state === "ready").length,
          moments: shownCount,
          external: externalCount,
        },
      }),
    ),
  );
};

/*
 * THE ROOM IS THE FRONT DOOR NOW.
 *
 * `/` was Home — a composer and a feed — and /footage and /projects were two
 * more pages over the same library. One Take is one room, so / serves it, and
 * the nav's Home link already points here.
 *
 * The old Home stays at /home rather than being deleted. It carries a feed
 * and a "what is part-made" section the room does not have yet, and deleting
 * a surface before its replacement covers it is how a product loses features
 * quietly. It goes when the room covers it, not before.
 *
 * /ROOM IS GONE, 28 Oct 2026. The line here used to read "/room stays as an
 * alias so anything already linking to it keeps working", and named its own
 * condition two paragraphs up: "/room becomes / once nothing points at them".
 * Nothing does — no href in src/ui/ contains it — so it was a second URL for
 * one surface that no crawl reached and no person could arrive at.
 */

/** What is known of what is said in one video, as passages. Only the home downloader reads them, so nobody without it is told of any. */
async function wordsOf(c: Ctx, user: { id: string; is_owner?: number | boolean | null }, v: { url: string | null }): Promise<Words> {
  const id = v.url ? youtubeId(v.url) : null;
  if (!id || !mayFetch(user)) return { state: "never", passages: [] };
  let passages: Passage[] = [];
  const at = await saidSoFar(c.env.DB, user.id, [id], (video, lines) => { passages = passagesOf(lines, video); });
  return { state: at.read.length ? "read" : at.silent.length ? "silent" : at.waiting.length ? "waiting" : at.failed.length ? "failed" : "not", passages };
}
/** Their library, whole, and one video of it whether or not a film uses it yet (src/footage-library.ts, decision 197). */
const libraryOf = async (db: D1Database, userId: string, videos?: Awaited<ReturnType<typeof filmVideos>>) => library(db, userId, await listSources(db, userId), videos);
async function videoIn(db: D1Database, userId: string, id: string): Promise<FilmVideo | null> {
  const used = await filmVideos(db, userId), v = used.find((x) => x.id === id);
  if (v) return v;
  const i = (await libraryOf(db, userId, used)).items.find((x) => x.id === id && x.kind === "web");
  return i ? { id: i.id, title: i.title, who: i.who, up: i.dated ? i.day : null, url: i.url, picture: i.picture, photo: false, at: i.added, films: [] } : null;
}
/** One video of theirs: it plays, where it is used is listed, and what is said in it can be read and clipped from (src/ui/pages/footage-films.ts, decisions 188 and 189). */
app.get("/footage/used", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), v = await videoIn(c.env.DB, user.id, c.req.query("v") ?? "");
  if (!v) return c.redirect("/footage", 302);
  const [plans, words, projects] = await Promise.all([Promise.all(v.films.slice(0, 12).map(async (f) => [f.projectId, await getFilmPlan(c.env.DB, f.projectId).catch(() => null)] as const)).then((x) => new Map(x)), wordsOf(c, user, v), listProjects(c.env.DB, user.id)]);
  /* The films it is in already come first: the likeliest place for more of it. */
  const has = new Set(v.films.map((f) => f.projectId)), films = projects.filter((p) => !p.archived_at && (p.kind === "essay" || p.kind === "collection")).map((p) => ({ id: p.id, title: p.title ?? "" })).sort((a, b) => Number(has.has(b.id)) - Number(has.has(a.id)));
  return c.html(surface("archive", "Footage", `${v.title} — Aldershot`, renderUsed(v, (pid, at) => {
    const r = shotRef(at), s = r ? plans.get(pid)?.sections.find((x) => x.id === r.section) : null, b = r && s?.blocks[r.i];
    return s ? { section: s.title, words: (b && b.sound.text) || "" } : null;
  }, { words, films, says: c.req.query("kept") === "1" ? IN_FILMS.kept : "", atS: Math.max(0, Math.floor(Number(c.req.query("t")) || 0)) }), user.email));
});
/** Their best lines (src/line-bank.ts, decision 234), and a video started from the ones picked. */
app.get("/footage/lines", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), why = c.req.query("why");
  return c.html(surface("archive", "Footage", `${BANK_HEAD} — Aldershot`, renderBank((await lineBank(c.env.DB, user.id)).lines, bankView(c.req.query("show"), c.req.query("about")), why === "none" || why === "lost" ? why : null), user.email));
});
app.post("/footage/lines", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), f = await c.req.parseBody({ all: true }), want = new Set([f.line ?? []].flat().filter((x): x is string => typeof x === "string")), db = c.env.DB;
  const picked = (await lineBank(db, user.id)).lines.filter((l) => want.has(l.id));
  if (!picked.length) return c.redirect("/footage/lines?why=none", 303);
  const { script } = await bankScript(db, user.id, picked, siteOf(c));
  if (!script) return c.redirect("/footage/lines?why=lost", 303);
  const id = await createFilmFromScript(db, user.id, { title: "My lines", claim: "", script });
  await setTold(db, id, TOLD_FIRST);
  return c.redirect(`/p/${id}/film`, 303);
});
/** Where something is said, in all of it. */
app.get("/footage/said", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json(await saidInLibrary(c.env.DB, user.id, (await libraryOf(c.env.DB, user.id)).items, c.req.query("q") ?? ""), 200, { "cache-control": "no-store" });
});
/** The file on one person: a group of their footage, and everything there is about them (src/person-file.ts, decision 260). */
app.get("/footage/file", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, f = await personFile(db, user.id, c.req.query("g") ?? "", (await libraryOf(db, user.id)).items), said = c.req.query("says");
  if (!f) return c.redirect("/footage", 302);
  const [watched, uploads] = await Promise.all([watchedOn(db, user.id, f.group.id), uploadsFor(db, user.id, f.group.id)]), [could, fresh] = await Promise.all([channelsToWatch(db, user.id, f.videos, watched), newWithFits(db, user.id, uploads, f.films, [f.group.name, ...f.group.words])]);
  if (uploads.some((u) => !u.seen)) await markSeen(db, user.id, f.group.id);
  const has = new Set(f.films.map((x) => x.id)), films = (await listProjects(db, user.id)).filter((p) => !p.archived_at && (p.kind === "essay" || p.kind === "collection")).map((p) => ({ id: p.id, title: p.title ?? "" })).sort((a, b) => Number(has.has(b.id)) - Number(has.has(a.id)));
  return c.html(surface("archive", "Footage", `${f.group.name} — Aldershot`, renderPersonFile(f, { films, watched, could, fresh, stories: await storiesOn(db, user.id, f.group.id), says: said === "kept" ? FILE.kept : said === "lost" ? FILE.lost : said === "saved" ? CHANNEL.kept : said === "channel" ? CHANNEL.bad : "" }), user.email));
});
/** What they said, anywhere in their own videos that have been read. */
app.get("/footage/file/said", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), items = (await personFile(c.env.DB, user.id, c.req.query("g") ?? "", (await libraryOf(c.env.DB, user.id)).items))?.videos ?? [], by = new Map(items.map((i) => [i.id, i])), got = await saidInLibrary(c.env.DB, user.id, items, c.req.query("q") ?? "");
  const hits = got.hits.flatMap((h) => { const i = by.get(h.item); return i ? [{ href: i.id.startsWith("s:") ? `/sources/${i.id.slice(2)}?t=${h.atS}` : `/footage/used?v=${encodeURIComponent(i.id)}&t=${h.atS}`, line: h.line, more: h.more, day: i.dated ? i.day ?? "" : "", by: [i.dated ? dayOf(i.day) : "", i.title].filter(Boolean).join(", ") }] : []; }).sort((a, b) => (a.day || "9999").localeCompare(b.day || "9999"));
  return c.json({ hits }, 200, { "cache-control": "no-store" });
});
app.post("/footage/file", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, f = await c.req.parseBody({ all: true }), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), g = text("g"), back = (says = ""): Response => c.redirect(`/footage/file?g=${encodeURIComponent(g)}${says ? `&says=${says}` : ""}`, 303);
  if (text("do") === "fact") { await keepFact(db, user.id, g, { words: text("words"), day: text("day"), url: text("url") }); return back(); }
  if (text("do") === "drop") { await dropFact(db, user.id, text("fact")); return back(); }
  const want = new Set([f.quote ?? []].flat().filter((x): x is string => typeof x === "string").slice(0, 200)), file = await personFile(db, user.id, g, (await libraryOf(db, user.id)).items), some = (file?.quotes ?? []).filter((q) => want.has(q.id) && q.url);
  if (!file || !some.length) return back(want.size ? "lost" : "");
  if (text("do") === "start") {
    const id = await createFilmFromScript(db, user.id, { title: file.group.name, claim: "", script: quotesScript(file.group.name, some) });
    await setTold(db, id, TOLD_FIRST);
    return c.redirect(`/p/${id}/film`, 303);
  }
  const project = await getProject(db, text("film"), user.id);
  if (!project) return back();
  const have = await materialOf(db, project.id), fresh = some.map((q) => ({ kind: "clip" as const, url: q.url, title: q.what, who: q.who, from_s: q.from, to_s: q.till, note: q.words })).filter((p) => !already(p, have));
  if (fresh.length) await addPieces(db, project.id, user.id, fresh);
  return back("kept");
});
/** Their channels, watched or not, and a new video saved to the project it might fit (src/channel-watch.ts, decision 269). */
app.post("/footage/channel", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), g = text("g"), back = (says = ""): Response => c.redirect(`/footage/file?g=${encodeURIComponent(g)}${says ? `&says=${says}` : ""}`, 303);
  if (text("do") === "save") {
    const u = (await uploadsFor(db, user.id, g)).find((x) => x.video === text("v")), project = u ? await getProject(db, text("film"), user.id) : null;
    if (!u || !project) return back();
    const piece = { kind: "link" as const, url: watchUrl(u.video), title: u.title };
    if (!already(piece, await materialOf(db, project.id))) await addPieces(db, project.id, user.id, [piece]);
    return back("saved");
  }
  const channel = channelIn(text("channel"));
  if (!channel) return back("channel");
  if (text("do") === "stop") { await stopWatching(db, user.id, g, channel); return back(); }
  if (await watchChannel(db, user.id, g, channel, text("name"))) await lookAtChannels(db, { only: channel });
  return back();
});
/** One story somebody tells, and every telling of it (src/story.ts, decision 268). */
app.get("/footage/story", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, story = await getStory(db, user.id, c.req.query("id") ?? ""), file = story ? await personFile(db, user.id, story.groupId, (await libraryOf(db, user.id)).items) : null;
  if (!story || !file) return c.redirect("/footage", 302);
  const told = await tellingsOf(db, user.id, story, file.videos);
  return c.html(surface("archive", "Footage", `${story.name} — Aldershot`, renderStory(story, file.group, told, c.req.query("says") === "lost" ? STORY.lost : ""), user.email));
});
app.post("/footage/story", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, f = await c.req.parseBody({ all: true }), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), story = await getStory(db, user.id, text("id")), to = (id: string, says = ""): Response => c.redirect(`/footage/story?id=${encodeURIComponent(id)}${says ? `&says=${says}` : ""}`, 303);
  if (!story) { const g = text("g"), id = text("do") === "keep" ? await keepStory(db, user.id, g, { name: text("name"), words: storyWords(text("words")) }) : null; return id ? to(id) : c.redirect(g ? `/footage/file?g=${encodeURIComponent(g)}` : "/footage", 303); }
  if (text("not")) { await notIt(db, user.id, story, text("not").slice(0, 300)); return to(story.id); }
  if (text("do") === "back") { await notIt(db, user.id, story, null); return to(story.id); }
  if (text("do") === "drop") { await dropStory(db, user.id, story.id); return c.redirect(`/footage/file?g=${encodeURIComponent(story.groupId)}`, 303); }
  if (text("do") !== "start") { await keepStory(db, user.id, story.groupId, { id: story.id, name: story.name, words: storyWords(text("words")) }); return to(story.id); }
  const want = new Set([f.telling ?? []].flat().filter((x): x is string => typeof x === "string").slice(0, 80)), items = (await personFile(db, user.id, story.groupId, (await libraryOf(db, user.id)).items))?.videos ?? [], by = new Map(items.map((i) => [i.id, i]));
  const script = quotesScript(story.name, (await tellingsOf(db, user.id, story, items)).told.filter((t) => want.has(t.key)).map((t) => ({ words: t.text, what: t.title, who: by.get(t.item)?.who ?? null, url: t.url, from: t.from, till: t.to, terms: null })));
  if (!script) return to(story.id, want.size ? "lost" : "");
  const id = await createFilmFromScript(db, user.id, { title: story.name, claim: "", script });
  await setTold(db, id, TOLD_FIRST);
  return c.redirect(`/p/${id}/film`, 303);
});
/** Find it by what's seen (src/seen.ts, decision 262). The first search is what has everything looked at; after that, only what is new. */
app.get("/footage/seen", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, q = plainAsk(c.req.query("q") ?? ""), at = await seenLeft(db, user.id);
  if (q && at.left.length) await askSeen(db, (m) => dispatch(c.env, c.executionCtx, m), user.id);
  let problem = false;
  const finds = q.length > 1 && at.done ? await findSeen(db, user.id, q, eyesOn(c.env, user.id)).catch((e) => { console.error("[seen] couldn't be looked for", e); problem = true; return []; }) : [], going = Boolean(await seenGoing(db, user.id));
  return c.html(surface("archive", "Footage", "Find it by what’s seen — Aldershot", `${liveMarkerAt("/footage/seen/stamp", String(at.done), going)}${renderSeen({ q, finds: finds.length ? await placedSeen(db, user.id, finds, await filmVideos(db, user.id)) : [], done: at.done, of: at.of, going, problem })}`, user.email));
});
app.get("/footage/seen/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), at = await seenLeft(c.env.DB, user.id);
  return c.json({ stamp: String(at.done), waiting: Boolean(await seenGoing(c.env.DB, user.id)) }, 200, { "cache-control": "no-store" });
});
/** A group: made, changed, or taken away with everything in it left where it is. */
app.post("/footage/group", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), id = text("id"), words = groupWords(text("words").slice(0, 2000));
  if (text("do") === "drop") { await dropGroup(c.env.DB, user.id, id); return c.redirect("/footage", 303); }
  if (text("do") === "change") { await changeGroup(c.env.DB, user.id, id, text("name"), words); return c.redirect(`/footage?g=${encodeURIComponent(id)}`, 303); }
  const made = await makeGroup(c.env.DB, user.id, text("name"), words);
  return c.redirect(made ? `/footage?g=${encodeURIComponent(made)}` : "/footage", 303);
});
/** Links kept, each asked once what it is called and whose it is. Nothing is downloaded. */
app.post("/footage/link", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), f = await c.req.parseBody(), links = linksIn(typeof f.links === "string" ? f.links.slice(0, 20_000) : ""), some = links.filter((u) => !ownFootage(u)).slice(0, LINKS_AT_ONCE), at = Date.now();
  const seen = await Promise.all(some.map(async (url) => ({ url, is: await checkLink(url, null) }))), good = seen.filter((x) => x.is.state !== "gone");
  for (const [k, x] of good.entries()) await keepLink(c.env.DB, user.id, x.url, { title: x.is.title, who: x.is.who }, at - k);
  return c.redirect(`/footage?kept=${good.length}${seen.length > good.length ? `&gone=${seen.length - good.length}` : ""}${links.length > some.length ? "&over=1" : ""}`, 303);
});
/** What was ticked, into a group or out of one, or saved to a film's own footage. */
app.post("/footage/picked", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, b = (await c.req.json().catch(() => ({}))) as { items?: unknown; group?: unknown; name?: unknown; film?: unknown; out?: unknown };
  const asked = new Set(Array.isArray(b.items) ? b.items.filter((x): x is string => typeof x === "string").slice(0, 2000) : []), items = (await libraryOf(db, user.id)).items.filter((i) => asked.has(i.id));
  if (!items.length) return c.json({ says: "Those aren’t in your footage any more." }, 400);
  const group = typeof b.group === "string" ? b.group : typeof b.name === "string" ? await makeGroup(db, user.id, b.name, []) : null;
  if (group) {
    const n = await pickInto(db, user.id, group, items.map((i) => i.id), b.out !== true);
    return n === null ? c.json({ says: "That group isn’t there any more." }, 404) : c.json({ says: b.out === true ? `${n} taken out` : `${n} put in`, group });
  }
  const project = typeof b.film === "string" ? await getProject(db, b.film, user.id) : null;
  if (!project) return c.json({ says: "That video isn’t there any more." }, 404);
  /* A link and not a clip: a clip is asked of his computer whole, and nobody has said which part. */
  const have = await materialOf(db, project.id), from = new URL(c.req.url).origin, all = items.map((i) => ({ kind: "link" as const, url: i.url ?? (i.id.startsWith("s:") ? `${from}/sources/${i.id.slice(2)}` : null), title: i.title, who: i.who })), fresh = all.filter((p) => p.url && !already(p, have));
  if (fresh.length && !(await addPieces(db, project.id, user.id, fresh))) return c.json({ says: "That video is holding as much as it can." }, 400);
  const lost = all.filter((p) => !p.url).length;
  return c.json({ says: `${fresh.length} saved in ${project.title || "Untitled"}${all.length - lost - fresh.length ? `, ${all.length - lost - fresh.length} already there` : ""}${lost ? `. ${lost} can’t be: ${lost === 1 ? "it has" : "they have"} no link` : ""}` });
});
app.post("/footage/used", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), f = await c.req.parseBody({ all: true }), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : "").slice(0, 400), v = await videoIn(c.env.DB, user.id, text("v"));
  if (!v?.url) return c.redirect("/footage", 303);
  const db = c.env.DB, id = youtubeId(v.url), back = (more = ""): Response => c.redirect(`/footage/used?v=${encodeURIComponent(v.id)}${more}#said`, 303);
  if (!id || !mayFetch(user)) return back();
  if (text("do") === "read") {
    if ((await fetcherStatus(db, user.id)).on && ["not", "failed"].includes((await wordsOf(c, user, v)).state)) await askLook(db, user.id, `${WHOLE_PILE}${v.films[0]?.projectId ?? "footage"}`, "words", id);
    return back();
  }
  const parts = partsOf((await wordsOf(c, user, v)).passages, ([] as unknown[]).concat(f.part ?? []).slice(0, PICKS_MOST).map(Number));
  if (!parts.length) return back();
  if (text("do") === "film") {
    const film = await createFilmFromScript(db, user.id, { title: v.title.slice(0, 140), claim: "", script: partsScript(v, watchUrl(id), parts) });
    await setTold(db, film, TOLD_FIRST);
    return c.redirect(`/p/${film}/film`, 303);
  }
  const project = await getProject(db, text("film"), user.id);
  if (!project) return back();
  const have = await materialOf(db, project.id), fresh = partPieces(v, watchUrl(id), parts).filter((p) => !already(p, have));
  if (fresh.length) await addPieces(db, project.id, user.id, fresh);
  return back("&kept=1");
});

app.get("/footage", async (c) => {
  await ensureV2Schema(c.env.DB);
  c.env = { ...c.env, DB: readAhead(c.env.DB) };
  const user = await requireUser(c);
  /* What the page asks for further down, on its way already (src/read-ahead.ts). */
  ahead(() => listThreads(c.env.DB, user.id), () => countMoments(c.env.DB, user.id), () => listFinished(c.env.DB, user.id, ["cut", "short"]), () => sharedSound(c.env.DB, user.id), () => listDocuments(c.env.DB, user.id), () => filmVideos(c.env.DB, user.id), () => shelfOf(c.env.DB, user.id));
  const t = c.req.query("tab");
  /* Two pages that were walls of one kind each: the library, narrowed to it. */
  if (t === "films" || t === "sources") return c.redirect(t === "sources" ? "/footage?k=mine" : c.req.query("film") ? `/footage?f=${encodeURIComponent(c.req.query("film")!)}` : "/footage?k=web", 302);
  /* Everything there is (decision 88). It opened on Videos, at the owner's word when his footage was videos; then he made films, and it opened on nothing. */
  const tab: FootTab =
    t === "threads" ? "threads"
    : t === "moments" ? "moments"
    : t === "edits" ? "edits"
    : t === "exports" ? "exports"
    : t === "find" ? "find"
    : t === "documents" ? "documents"
    : t === "kept" ? "kept"
    : "all";
  /*
   * Default to what actually works.
   *
   * "By meaning" was preselected, and meaning search needs a VECTORIZE index
   * that is deliberately unbound until it is created (wrangler.jsonc). So the
   * default control was one that could only ever fall back and then apologise
   * — the apology is honest, but making the broken mode the default is not.
   */
  const canMean = Boolean(c.env.VECTORIZE);
  const asked = c.req.query("mode");
  const mode: SearchMode = asked === "exact" || (!asked && !canMean) ? "exact" : "meaning";
  const query = (c.req.query("q") || "").trim();
  const thread = c.req.query("thread") || null;

  /*
   * Every tab carries its count, so all three lists are needed on every tab,
   * not just the one being shown. They are small — threads and sources are
   * tens of rows — and loading only the active tab left the other two reading
   * "Threads" with no number, which looks like zero.
   */
  const sources = await listSources(c.env.DB, user.id);
  const threads = await listThreads(c.env.DB, user.id);

  /* What each video has yielded, and what is being made from it. Two grouped
     queries rather than two per row — the same shape Clipping's picker and the
     editor's intake already use. */
  const [clipsPer, editsPer] = await Promise.all([
    clipCountsBySource(c.env.DB, user.id),
    editCountsBySource(c.env.DB, user.id),
  ]);

  /* Live read progress per source, so a row that is being read shows a moving
     bar instead of a static word. The jobs are already being loaded for the
     nav; this just joins them up. */
  const reading = await activeJobs(c.env.DB, user.id);
  const pctFor = new Map(reading.filter((j) => j.type === "transcribe").map((j) => [j.ref_id, j.pct]));

  /* The count on every tab, the LIST only where it is shown. A count is one
     cheap query; sixteen rows of quotes and frames are not. */
  const momentCount = await countMoments(c.env.DB, user.id);

  let moments: Awaited<ReturnType<typeof listMoments>> = [];
  let meaningUnavailable = false;

  if (tab === "moments" || tab === "all") {
    if (!query) {
      moments = await listMoments(c.env.DB, user.id);
      if (thread) {
        const inThread = await threadIdsByClip(c.env.DB, user.id);
        moments = moments.filter((m) => (inThread.get(m.id) ?? []).includes(thread));
      }
    } else if (mode === "meaning") {
      const byMeaning = await searchMeaning(c.env, user.id, query);
      if (byMeaning === null) {
        // The index isn't there. Fall back to exact and SAY so — returning
        // nothing would read as "your library has nothing like that".
        meaningUnavailable = true;
        moments = await searchExact(c.env.DB, user.id, query);
      } else {
        moments = byMeaning;
      }
    } else {
      moments = await searchExact(c.env.DB, user.id, query);
    }
  }

  /* Finished exports — cuts AND shorts. Loaded whatever tab you are on,
     because the tab bar shows the count and a count that disagrees with its
     list is worse than none.
     Both kinds, because Clipping was the only surface that listed a finished
     short: scrapping it while this asked for 'cut' alone would have left every
     short you had rendered unreachable and still paying for its storage. */
  const finished = await listFinished(c.env.DB, user.id, ["cut", "short"]);
  /* Same rule as the counts above: loaded whatever tab you are on, because
     the tab bar shows the number and a count that disagrees with its list is
     worse than no count. */
  const edits = await editRows(c.env.DB, user.id);
  /* Which videos share sound with another, for their cards. */
  const sharedBy = await sharedSound(c.env.DB, user.id);
  /* Same rule again: the count on whatever tab you are on, the list only
     where it is shown. */
  const docs = await listDocuments(c.env.DB, user.id);
  const films = tab === "all" ? await filmVideos(c.env.DB, user.id) : [];
  /* A page of a kind there is none of is a dead end: the first page says what there is, and with nothing, what to do. A search that found nothing keeps its page, and Documents is where one is added. */
  const counts: Partial<Record<FootTab, number>> = { moments: momentCount, threads: threads.length, edits: edits.length, exports: finished.length };
  if (counts[tab] === 0 && !query) return c.redirect("/footage", 302);
  const cards = sources.map((s) => ({ ...s, pct: pctFor.get(s.id), clip_count: clipsPer.get(s.id) ?? 0, edit_count: editsPer.get(s.id) ?? 0, shared: sharedCard(sharedBy.get(s.id)) }));
  if (tab === "all") {
    const { items, groups } = await library(c.env.DB, user.id, cards, films), kept = await shelfOf(c.env.DB, user.id), n = (k: string): number => Math.max(0, Math.floor(Number(c.req.query(k)) || 0));
    const also = [{ name: "Clips found in them", n: momentCount, href: "/footage?tab=moments" }, { name: "Threads", n: threads.length, href: "/footage?tab=threads" }, { name: "Kept to use again", n: kept.length, href: "/footage?tab=kept" }, { name: "Documents", n: docs.length, href: "/footage?tab=documents" }, { name: "Finished videos", n: finished.length, href: "/footage?tab=exports" }].filter((a) => a.n);
    if (items.length || also.length) {
      const theirs = (await listProjects(c.env.DB, user.id)).filter((p) => !p.archived_at && (p.kind === "essay" || p.kind === "collection")).map((p) => ({ id: p.id, title: p.title ?? "" }));
      const says = c.req.query("kept") !== undefined ? [n("kept") ? `${n("kept")} ${n("kept") === 1 ? "video" : "videos"} kept.` : "No links were kept.", n("gone") ? `${n("gone")} ${n("gone") === 1 ? "isn’t" : "aren’t"} there any more.` : "", c.req.query("over") ? `Only ${LINKS_AT_ONCE} go in at once. Paste the rest again.` : ""].filter(Boolean).join(" ") : "";
      return c.html(surface("archive", "Footage", "Footage — Aldershot", renderLibrary({ items, groups, sources: new Map(cards.map((s) => [s.id, s])), films: theirs, offer: groupToOffer(items, groups), also, says, fresh: await unseen(c.env.DB, user.id) }), user.email));
    }
  }

  return c.html(
    surface(
      "archive",
      "Footage",
      "Footage — Aldershot",
      renderFootageFull({
        tab,
        ...(tab === "kept" ? { shelf: await shelfOf(c.env.DB, user.id), shelfSays: keepSays(c.req.query("shelf")) } : {}),
        documentCount: docs.length,
        /* What the library can back, on the tab that is about the library.
           A read over plan beats and one query for which moments survive —
           no retrieval and no model call, see src/standing.ts. */
        ...(tab === "moments" ? { standing: standingLine(await standingFor(c.env.DB, user.id)) } : {}),
        ...(tab === "documents"
          ? {
              documents: docs.map((d) => ({
                id: d.id,
                title: d.title,
                note: d.note,
                mediaType: d.mediaType,
                bytes: d.bytes,
              })),
            }
          : {}),
        exports: finished.map((r) => ({
          id: r.id, r2_key: r.r2_key, duration_s: r.duration_s, bytes: r.bytes,
          format: r.format, aspect: r.aspect, created_at: r.created_at,
          title: r.title, href: r.href, kind: r.kind, tz: r.tz,
        })),
        edits,
        editsCount: edits.length,
        exportCount: finished.length,

        moments, momentCount, threads, mode, q: query, meaningUnavailable, canMean, thread,
      }),
      user.email,
    ),
  );
});

/**
 * The acting user, or a redirect out.
 *
 * A page sends a signed-out visitor to the landing site at `/`; an API call
 * gets a 401 it can act on rather than a login page it cannot parse. Throwing
 * rather than returning null keeps every route one line, which is what stopped
 * the null check being forgotten somewhere.
 */
async function requireUser(c: Ctx) {
  /* Every caller does this first by convention, and `/` is what a convention
     costs when somebody writes the one route that does not follow it. Here it
     is the function's job instead, and it is a memo hit for all of them. */
  await ensureV2Schema(c.env.DB);
  const user = await currentUser(c.env, c.req.header("cookie"));
  if (user) {
    /*
     * THIS REQUEST'S ENVIRONMENT, WITH THIS ACCOUNT'S KEY ON IT (src/own-key.ts).
     * Every route calls requireUser before it does any work, so everything
     * after it — the judge, the direction — runs on the account's own key
     * when it has one. `c.env` is replaced, never written to: the object
     * behind it is shared by every request this isolate serves.
     */
    c.env = await accountEnv(c.env, user.id);
    return user;
  }

  if (new URL(c.req.url).pathname.startsWith("/api/")) {
    throw new HTTPException(401, { message: "sign in" });
  }
  throw new HTTPException(302, {
    res: new Response(null, { status: 302, headers: { location: "/" } }),
  });
}

/*
 * `cameFrom` was here, and is gone with the back link it fed.
 *
 * It read the Referer to work out what "← " should say, because the
 * prototype keeps that as state and the server has none. One Take has no
 * back link in the editor: the WORDMARK closes the project, and its title
 * says so. A link that guesses where you came from, beside a mark that
 * knows where you are going, is two answers to one question.
 */

/**
 * Opening a video.
 *
 * This used to be a read-only transcript with three buttons on top, and the
 * owner's verdict was exact: "when i click the video it just takes me to the
 * transcript page. that's not what should happen." They were right, and the
 * reason is worse than a design slip — THERE IS NO SUCH PAGE IN THE DESIGN.
 * The reference captures go Footage → editor. I invented a reading surface,
 * put it between the user and the work, and it did nothing but display text.
 *
 * So opening a video opens the editor on it. begin() with no brief is
 * idempotent — it reuses the existing edit rather than making another — so
 * this resolves to the same workspace every time rather than breeding
 * "Untitled cut" rows, and it runs no scoring pass, because the user asked to
 * open their video, not to be told what a model thinks of it.
 *
 * A redirect adds no history entry, so Back from the editor goes to Footage
 * rather than bouncing through here again.
 *
 * The page still renders for a video that is not readable yet — while it is
 * being read, and when the read failed and there is a retry to offer. There is
 * genuinely nothing to edit in either case.
 */
/**
 * Opening the edit — a VERB, so it redirects.
 *
 * Footage cards point here: "when i click the video it just takes me to the
 * transcript page.. that's not what should happen", so a click still lands
 * you in the editor. What changed is that /sources/:id no longer does this,
 * because a noun that redirects is a page you can never reach.
 */
app.get("/sources/:id/edit", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("id"), user.id);
  if (!src) return c.notFound();
  /* Not readable yet: the source page is where the reading, and any failure
     with its reason and a Retry, actually live. */
  if (src.transcript_state !== "ready") return c.redirect(`/sources/${src.id}`, 302);

  /*
   * Name it NOW if nobody has. Once per source, on the way in — the sweep
   * that catches older footage runs hourly and does not help the person
   * standing here.
   */
  let cutTitle = src.cut_title;
  if (!cutTitle) {
    const segs = await getSegments(c.env.DB, src.id);
    cutTitle = await nameSourceCut(c.env, src, segs.slice(0, 40).map((sg) => sg.text).join(" "));
  }

  const { href } = await begin(
    c.env,
    {
      userId: user.id,
      sourceId: src.id,
      brief: (c.req.query("brief") || "").trim(),
      sourceTitle: src.title,
      cutTitle,
      fresh: c.req.query("fresh") === "1",
    },
    c.executionCtx,
  );
  return c.redirect(href, 302);
});

/**
 * The footage itself — a NOUN, so it is a page.
 *
 * This used to 302 straight into the editor the moment a transcript was
 * ready, which meant the source page only ever rendered while a video was
 * still being read or had failed. Your own footage became unreachable the
 * instant it became useful, and an edit looked like it had consumed it.
 *
 * Nothing about editing touches what is here: cuts live on the project, the
 * transcript is written once, and a render writes a new file rather than
 * overwriting the original. The page just has to say so by existing.
 */
/** A start time from the address: whole seconds, or nothing. A link from an answer carries one. */
const startAt = (t: string | undefined): number | undefined => {
  const n = Number(t);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Recording yourself or your screen (src/ui/pages/record-page.ts). */
app.get("/footage/record", async (c) => {
  const user = await requireUser(c);
  return c.html(surface("archive", "Footage", "Record — Aldershot", renderRecordPage(), user.email));
});
/** One recorded here, made into a video by what was said in it (src/recorded-film.ts): as it was recorded, with nothing laid over it and no room added between one sentence and the next. */
app.post("/sources/:id/video", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = c.env.DB, src = await getSource(db, c.req.param("id"), user.id);
  if (!src) return c.notFound();
  const kind = (await db.prepare("SELECT recorded FROM sources WHERE id = ?").bind(src.id).first<{ recorded: string | null }>())?.recorded;
  if ((kind !== "screen" && kind !== "camera") || src.transcript_state !== "ready") return c.redirect(`/sources/${src.id}`, 303);
  const heard = (await getSegments(db, src.id)).map((s) => ({ from: s.start_ms / 1000, to: s.end_ms / 1000, text: s.text }));
  const id = await createFilmFromScript(db, user.id, { title: src.title.slice(0, 140), claim: "", script: recordedScript({ title: src.title, url: footageLink(new URL(c.req.url).origin, src.id), kind, secs: src.duration_s ?? heard.at(-1)?.to ?? 1, heard }) });
  await setTold(db, id, "voice");
  for (const rule of ["pace", "touches", "score", "house", "sections", "credits"] as const) await setWide(db, id, rule, false);
  return c.redirect(`/p/${id}/film`, 303);
});
app.get("/sources/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("id"), user.id);
  if (src) await proxyFirst(c.env, c.executionCtx, src);
  if (!src) return c.notFound();
  /* And the person filmed beside it, if their copy never came. */
  const me = await meOf(c.env.DB, user.id, src.id);
  if (me) await proxyFirst(c.env, c.executionCtx, me);
  /* Came in by the shorts door and read: its shorts, once (src/door-run.ts). */
  const toShorts = await shortsDoorOnce(c.env.DB, src.id);
  if (toShorts) return c.redirect(toShorts, 302);

  /* The LATEST job, not the active one: this page renders the failed state and
     needs the reason that failure recorded, which activeJobs can never
     return. */
  const [segments, job, edits] = await Promise.all([
    getSegments(c.env.DB, src.id),
    latestJobFor(c.env.DB, src.id, user.id, ["transcribe"]),
    /* Every edit made from this footage. The point of the page: one source,
       as many cuts as you like, none of them consuming it. */
    c.env.DB
      .prepare(
        `SELECT id, title, brief, cuts, updated_at FROM v2_projects
          WHERE source_id=? AND user_id=? AND deleted_at IS NULL AND archived_at IS NULL
          ORDER BY updated_at DESC`,
      )
      .bind(src.id, user.id)
      .all<{ id: string; title: string; brief: string | null; cuts: string | null; updated_at: number }>()
      .then((r) => r.results ?? []),
  ]);

  return c.html(
    surface("archive", "Footage", `${src.title} — Aldershot`, renderSource({ source: src, segments, job, edits, atS: startAt(c.req.query("t")) }), user.email),
  );
});

/**
 * The poster frame, extracted in the browser from the file the user just
 * picked. A real frame of the real video — the design allows nothing else.
 */
app.post("/api/sources/:id/poster", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("id"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  const body = await c.req.arrayBuffer();
  if (!body.byteLength) return c.json({ error: "empty" }, 400);

  const key = `u/${user.id}/sources/${src.id}/poster.jpg`;
  await c.env.MEDIA.put(key, body, { httpMetadata: { contentType: "image/jpeg" } });
  await c.env.DB.prepare(`UPDATE sources SET poster_r2_key=? WHERE id=?`).bind(key, src.id).run();
  return c.json({ ok: true });
});

/** Media out of R2. Posters and, later, frames and renders. */
/**
 * Serves media out of R2.
 *
 * RANGE REQUESTS MATTER HERE. The design routes preview playback through
 * Cloudflare Stream; we serve from R2 instead, because Stream bills per minute
 * both stored and delivered and the design's own costs page warns that putting
 * originals there is "the single easiest way to make this product
 * unprofitable". That is the right call — but Stream was also doing something
 * for us, and this is it: a `<video>` element cannot seek without ranges, and
 * Safari will not begin playback at all without a 206. Serving the whole
 * object every time was fine for posters and quietly broke video.
 */
/**
 * Media, for the person it belongs to and nobody else.
 *
 * This route used to serve any object to any caller with the URL. See
 * src/media-auth.ts for why that is worse than it sounds.
 *
 * 404 rather than 401 or 403, for both "not signed in" and "not yours": a 403
 * confirms the object exists, which is a small oracle over unguessable keys,
 * and there is nothing a caller can usefully do with the distinction. It also
 * keeps <img> and <video> failing quietly instead of following a redirect to
 * the landing page and rendering it as a broken image.
 *
 * No requireUser() here for the same reason — it redirects, and a redirect is
 * the wrong answer to a subresource fetch.
 */
/**
 * THE PUBLIC PAGES' CLIPS, in parts: the front page's (said) and the manual's
 * (moves). They are static files, and static files here answer a request for a
 * part with the whole, which Safari will not play (checked live, 23 Dec: 200
 * and no content-range).
 */
app.get("/sample/:set{said|moves|dust-bowl}/:file{[a-z-]+\\.mp4}", async (c) => {
  const type = "video/mp4", got = await c.env.ASSETS?.fetch(new URL(`/assets/${c.req.param("set")}/${c.req.param("file")}`, c.req.url));
  /* A file that isn't there can be answered with a page. */
  if (!got?.ok || !(got.headers.get("content-type") ?? "").startsWith("video/")) return c.notFound();
  const all = await got.arrayBuffer(), total = all.byteLength;
  const headers = { "content-type": type, "accept-ranges": "bytes", "cache-control": "public, max-age=86400" };
  const m = /^bytes=(\d*)-(\d*)$/.exec((c.req.header("range") ?? "").trim());
  if (!m || (!m[1] && !m[2])) return new Response(all, { headers: { ...headers, "content-length": String(total) } });
  /* "bytes=-500" is the last five hundred. */
  const from = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
  const to = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
  if (from >= total || to < from) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
  return new Response(all.slice(from, to + 1), { status: 206, headers: { ...headers, "content-range": `bytes ${from}-${to}/${total}`, "content-length": String(to - from + 1) } });
});

app.get("/media/*", async (c) => {
  const key = c.req.path.replace(/^\/media\//, "");

  /* The same cold-database hole as `/`: this reads the user directly rather
     than through requireUser, because a redirect is the wrong answer to a
     subresource fetch. A 500 is a worse one. */
  await ensureV2Schema(c.env.DB);
  const user = await currentUser(c.env, c.req.header("cookie"));
  if (!user || !(await mayReadMedia(c.env.DB, user.id, key))) return c.notFound();

  const range = c.req.header("range");

  if (range) {
    // Only `bytes=start-` and `bytes=start-end` occur in practice; anything
    // else falls through to a normal 200, which is a legal answer to a range
    // request and better than guessing.
    const m = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
    if (m) {
      const offset = Number(m[1]);
      const end = m[2] ? Number(m[2]) : undefined;
      const object = await c.env.MEDIA.get(key, {
        range: end === undefined ? { offset } : { offset, length: end - offset + 1 },
      });
      if (!object) return c.notFound();

      const total = object.size;
      const last = end === undefined ? total - 1 : Math.min(end, total - 1);
      return new Response(object.body, {
        status: 206,
        headers: {
          "content-type": object.httpMetadata?.contentType || "application/octet-stream",
          "content-range": `bytes ${offset}-${last}/${total}`,
          "content-length": String(last - offset + 1),
          "accept-ranges": "bytes",
          "cache-control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  const object = await c.env.MEDIA.get(key);
  if (!object) return c.notFound();
  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType || "application/octet-stream",
      "content-length": String(object.size),
      /* ?download=1 saves the file instead of playing it in the tab. The name
         is the last path segment, which for a render is its id plus extension
         — not pretty, but it is the file you asked for and it is honest. */
      ...(c.req.query("download")
        ? { "content-disposition": `attachment; filename="${(key.split("/").pop() || "video.mp4").replace(/[^\w.\-]/g, "_")}"` }
        : {}),
      // Advertised even on a full response: without it a browser will not
      // attempt a range request, so seeking never starts.
      "accept-ranges": "bytes",
      // Immutable: a poster for a given source never changes.
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
});

/**
 * Re-read a source that failed, keeping everything the user already gave us.
 *
 * AND ONLY ONE THAT FAILED. Invariant 5 is "footage is read and charged once;
 * editing is free", and a read is the expensive thing in this product — the
 * cost panel prices it per source minute. This route checked that the source
 * existed and nothing else, so a POST against a video that had already been
 * read read it again and charged for it again, and two presses ran two reads
 * at once.
 *
 * It was safe in practice only because src/ui/pages/source.ts renders the
 * Retry form when `transcript_state === "failed"` and never otherwise. That is
 * the UI being the guard, which is the same mistake as the proxy storm — where
 * `failed` was missing from a queued/running check and 9,695 jobs came of it —
 * and it is the thing docs/decisions/claude-skill.md warns about in so many
 * words: invariants "enforced partly by the fact that the only caller is this
 * product's own pages".
 *
 * Both refusals redirect rather than erroring, because this is a form post and
 * the page it lands on says what the state is: a finished transcript, or a
 * read already in progress. There is nothing to report because nothing failed
 * — there was simply nothing to do.
 */
app.post("/api/sources/:id/retry", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("id"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  /* Read once, charged once. The guard is in src/jobs.ts so that it can be
     tested — see reReadRefusedBecause. */
  if (await reReadRefusedBecause(c.env.DB, src, user.id)) {
    return c.redirect(`/sources/${src.id}`, 303);
  }

  const job = await createJob(c.env.DB, { user_id: user.id, type: "transcribe", ref_id: src.id });
  await dispatch(c.env, c.executionCtx, {
    type: "transcribe", jobId: job.id, userId: user.id, sourceId: src.id, plan: user.plan,
  });
  return c.redirect(`/sources/${src.id}`, 303);
});

/* ──────────────────────────────────────────────────────────────────────────
 * SCOUT, AS THREE ROUTES.
 *
 * Doc 18 section 1 draws them: POST a run, GET a run, GET the board. The
 * modules behind them have been built and tested for a week and none of them
 * has been reachable by a person, which is the difference between a library
 * and a feature.
 *
 * THE RUN IS A JOB, not a request. Minutes of frontier calls and adapter
 * fetches do not belong inside a POST — see src/scout-job.ts for why one
 * phase per message rather than one run per invocation.
 * ────────────────────────────────────────────────────────────────────────── */

app.post("/api/projects/:id/scout/runs", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  /*
   * A FORM SENDS A FORM. The button in the cut's direction column is a plain
   * form, and this read only JSON: a form's sentence was never seen. A cut
   * with a sentence of its own didn't notice; a cut of one video has none,
   * and pressing Send Scout there landed on a blank page reading
   * {"error":"Scout needs a sentence about what the video argues."}. Found
   * by pressing every button on a one-video cut (11 Dec 2026). The panel
   * asks for the sentence when the cut has none (scoutPanel), and it is read
   * here from whichever was sent.
   */
  const asksJson = (c.req.header("accept") ?? "").includes("application/json");
  const b: { brief?: unknown; subject?: unknown } = (c.req.header("content-type") ?? "").includes("application/json")
    ? await body<{ brief?: string; subject?: string }>(c)
    : await c.req.parseBody().catch(() => ({}));
  const brief = said(b.brief) || said(project.brief);
  if (!brief) {
    /* A person is sent back to the cut, where the panel asks for it; a script is told. */
    return asksJson ? c.json({ error: "Scout needs a sentence about what the video argues." }, 400) : c.redirect(`/p/${project.id}/cut`, 303);
  }
  /* The subject is who it is about, which the crowd and seed families hang
     off. Without one those two families produce queries about nobody. */
  const subject = said(b.subject) || brief.split(/\s+/).slice(0, 4).join(" ");

  const runId = await createRun(c.env.DB, { projectId: project.id, trigger: "plan", brief });
  const job = await createJob(c.env.DB, { user_id: user.id, type: "scout", ref_id: runId });
  await dispatch(c.env, c.executionCtx, {
    type: "scout",
    jobId: job.id,
    userId: user.id,
    runId,
    projectId: project.id,
    subject,
    brief,
  });

  /*
   * A FORM POST LANDS ON THE BOARD, not on JSON. The control in the cut's
   * direction column is a plain form — the client is one String.raw template
   * and a stray backtick breaks the product — so the response has to be a
   * page. An XHR caller asks for JSON and gets it.
   */
  if (asksJson) {
    return c.json({ runId, jobId: job.id });
  }
  return c.redirect(`/api/projects/${project.id}/scout/board`, 303);
});

app.get("/api/projects/:id/scout/runs/:rid", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const run = await c.env.DB.prepare("SELECT * FROM scout_runs WHERE id = ? AND project_id = ?")
    .bind(c.req.param("rid"), project.id)
    .first<Record<string, unknown>>();
  if (!run) return c.json({ error: "not found" }, 404);

  /*
   * THE DILIGENCE LOG RIDES ALONG. What was tried is not a separate screen
   * somebody has to think to open — the thing that makes a gap mean "we
   * looked" rather than "there is nothing" travels with the run.
   */
  return c.json({ run, diligence: await diligence(c.env.DB, String(run.id)) });
});

/**
 * THE SCOUT BOARD, at a URL a person can be at.
 *
 * It lived at /api/projects/:id/scout/board and returned a full HTML document,
 * which is why nothing ever looked at it: 510 lines of surface, tested as a
 * function, never once rendered in a browser by any check. Every crawl in this
 * repo skips /api/ — correctly, because everything else under it answers with
 * JSON — so putting a page there put it outside the only thing that would have
 * noticed. Not a cosmetic problem: a page at a machine URL is a page with no
 * checks, which is exactly the condition every defect found this month shared.
 *
 * scripts/check-fidelity.cjs has a `page-url` rule now so this cannot recur.
 */
/** Scout at work on the board's run, and what the board compares to know he has moved on: his step and what is on the board. */
async function boardLive(db: D1Database, projectId: string, data: BoardData): Promise<{ scoutNow: JobNow; live: { stamp: string; waiting: boolean } }> {
  const runId = await boardRunId(db, projectId);
  const scoutNow = runId ? await jobNow(db, "scout", runId) : await jobNow(db, "scout", "-");
  const stamp = `${stampOf(scoutNow)}|${data.verifiedMoments}:${data.crowdRows}:${data.sourcesRead}:${data.candidatesScanned}:${data.beats.length}:${data.stopped ? 1 : 0}`;
  return { scoutNow, live: { stamp, waiting: scoutNow.running } };
}

app.get("/p/:id/scout/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const { live } = await boardLive(c.env.DB, project.id, await boardFor(c.env.DB, project.id));
  return c.json(live, 200, { "cache-control": "no-store" });
});

const scoutBoard = async (c: Ctx) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  /* A standalone handler is not typed to its own path, so the param is
     string | undefined here where an inline one would be string. */
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();

  const data = await boardFor(c.env.DB, project.id);
  /* Scout at work on the run shown, and the board's stamp: it moves on with each of his steps (src/job-steps.ts). */
  const board = await boardLive(c.env.DB, project.id, data);
  /* Whether this cut's search runs again each night, and what last night's look found (src/scout-night.ts). */
  const night = { on: await watching(c.env.DB, project.id), says: morningSays(await morning(c.env.DB, project.id)), canBrief: Boolean((project.brief ?? "").trim()), film: Boolean(await getFilmPlan(c.env.DB, project.id)) };
  /* Where each read the person asked for is (decision 54), and what pressing one did. */
  const reads = Object.fromEntries([...(await jobsForReads(c.env.DB, project.id)).entries()].map(([k, j]) => [k, j.status]));
  /* What taking a proposed claim did, said once at the top (src/revise-store.ts). */
  return c.html(page({ title: "Scout", view: "room", screenLabel: "Scout", email: user.email }, renderBoard({ ...data, ...board, now: Date.now(), took: tookSays(c.req.query("took")), reads, readSaid: readSays(c.req.query("read")), night })));
};

/** The night shift's switch on the board (src/scout-night.ts). A cut with no sentence has nothing to search for, and goes back to the cut that asks for one. */
app.post("/p/:id/scout/night", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const on = f.on === "1";
  if (on && !(project.brief ?? "").trim()) return c.redirect(`/p/${project.id}/cut`, 303);
  await setWatch(c.env.DB, user.id, project.id, on);
  return c.redirect(`/p/${project.id}/scout`, 303);
});

/**
 * "MAKE IT A MISSION" ON A ROW SCOUT HASN'T READ: read it first (decision 54;
 * src/home-fetch.ts, queueRead). The person's computer fetches the stretch
 * the crowd points at; once it is read, the find's words are checked against
 * it and the row is verified or said not to be there. Without the home
 * downloader there is no way to read it here, and the board says so.
 */
app.post("/p/:id/scout/:lid/read", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const back = (said: string) => c.redirect(`/p/${project.id}/scout?read=${said}`, 303);
  const row = await c.env.DB
    .prepare(
      `SELECT l.id AS id, l.t_start_s AS at_s, s.url AS url, s.channel AS channel, s.title AS title
         FROM scout_ledger l JOIN scout_runs r ON r.id = l.run_id JOIN scout_sources s ON s.id = l.source_id
        WHERE l.id = ? AND r.project_id = ? AND l.verified_at IS NULL`,
    )
    .bind(c.req.param("lid") ?? "", project.id)
    .first<{ id: string; at_s: number | null; url: string; channel: string | null; title: string | null }>();
  if (!row) return back("gone");
  if (!mayFetch(user)) return back("cant");
  if (!(await fetcherStatus(c.env.DB, user.id)).on) return back("off");
  const queued = await queueRead(c.env.DB, user.id, project.id, { ledgerId: row.id, url: row.url, atS: Number(row.at_s) || 0, channel: row.channel, title: row.title });
  return back(queued ? "fetching" : "already");
});

/**
 * DOES WHAT SCOUT FOUND CHANGE WHAT THE VIDEO IS ABOUT?
 *
 * The loop PASS-4-BRIEF says the architecture cannot run: "Scout fills a
 * plan's gaps; it cannot change the plan's mind." A verified find can make
 * a better claim visible than any that existed when the plan was written,
 * and until now the run reported coverage against the beats it was given
 * and stopped. See src/revise.ts.
 *
 * PROPOSES ONLY. Accepting is a second, separate act — and it makes a NEW
 * plan rather than editing this one, so changing your mind costs nothing
 * you had already decided (invariant 6).
 *
 * WHAT IT COSTS. The cost of a revision is the recorded takes hanging off
 * beats the new claim does not want, because a performance is the one thing
 * the engine cannot re-make. Which takes those are is read off the cut each
 * time (`takesByPlanBeat`, src/revise.ts): a moment belongs to the plan
 * beat that found it, and a line of the person's own goes with the moment
 * before it. Takes on lines the plan never asked for are said separately:
 * a change of claim doesn't decide them.
 */
app.post("/api/projects/:id/revise", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const run = await c.env.DB
    .prepare("SELECT id FROM scout_runs WHERE project_id = ? ORDER BY created_at DESC LIMIT 1")
    .bind(project.id)
    .first<{ id: string }>();
  if (!run) return c.json({ error: "Scout hasn't looked for anything yet." }, 422);

  const plan = await c.env.DB
    .prepare("SELECT id FROM plans WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1")
    .bind(project.id, user.id)
    .first<{ id: string }>();
  if (!plan) return c.json({ error: "This cut wasn't made from a plan, so there is no claim to revise." }, 422);

  const full = await getPlan(c.env.DB, plan.id, user.id);
  if (!full) return c.json({ error: "not found" }, 404);

  /* Verified only. A paraphrase may not have been said and a rejection is a
     fabrication; neither is a reason to change what a video argues. */
  const rows = await verifiedRows(c.env.DB, run.id);
  if (!rows.length) return c.json({ error: "Nothing has been verified yet." }, 422);

  /* SHORT IDS, for the reason essay.ts measured and scout-reduce.ts keeps:
     asked to copy a 26-character ULID, a model describes the right row and
     mistypes the reference. The quotes go out and never come back. */
  const evidence = rows.slice(0, 40).map((r, i) => ({
    ref: `r${i + 1}`,
    quote: r.quoteExact,
    source: r.sourceTitle ?? null,
  }));
  const beatRefs = full.beats.map((b, i) => ({ ref: `b${i + 1}`, id: b.id, name: b.name, need: b.need, found: b.found }));

  const { revision } = await proposeRevision(c.env, {
    claim: full.claim,
    evidence,
    beats: beatRefs,
  });
  if (!revision) {
    return c.json({ revision: null, says: "What Scout found still argues the claim you have." });
  }

  /* Which takes hang off which plan beat, read off the cut as it stands (takesByPlanBeat, src/revise.ts). */
  const [{ results: cutBeats }, { results: takeRows }] = await Promise.all([
    c.env.DB.prepare("SELECT id, idx, clip_id FROM beats WHERE project_id = ? ORDER BY idx").bind(project.id).all<{ id: string; idx: number; clip_id: string | null }>(),
    c.env.DB.prepare("SELECT t.beat_id, COUNT(*) AS n FROM takes t JOIN beats b ON b.id = t.beat_id WHERE b.project_id = ? GROUP BY t.beat_id").bind(project.id).all<{ beat_id: string; n: number }>(),
  ]);
  const placed = takesByPlanBeat(beatRefs, cutBeats ?? [], new Map((takeRows ?? []).map((t) => [t.beat_id, t.n])));
  const recorded = (takeRows ?? []).reduce((n, t) => n + t.n, 0);

  const keeps = new Set(revision.keeps);
  const cost = priceRevision(
    beatRefs.map((b) => ({ id: b.ref, need: b.need })),
    (need) => keeps.has(beatRefs.find((b) => b.need === need)?.ref ?? ""),
    (ref) => placed.by.get(ref) ?? 0,
  );

  /* Kept, so it can be taken (src/revise-store.ts): the claim, and which of the plan's beats it keeps, by their own ids. */
  const proposalId = await saveProposal(c.env.DB, {
    projectId: project.id,
    planId: full.id,
    claim: revision.claim,
    why: revision.why,
    keeps: beatRefs.filter((b) => keeps.has(b.ref)).map((b) => b.id),
  });

  return c.json({
    revision: {
      id: proposalId,
      /* The button's words, from here: the client is one template and cannot read the budget. */
      take: TAKE_AND_SEND,
      claim: revision.claim,
      why: revision.why,
      /* Resolved OUR side, from the rows we sent. The model named ids; the
         words come from the verified ledger. */
      drivenBy: revision.drivenBy
        .map((ref) => evidence.find((e) => e.ref === ref))
        .filter(Boolean)
        .map((e) => ({ quote: e!.quote, source: e!.source })),
    },
    cost: cost.says,
    recorded,
    /* Takes on lines the plan didn't ask for, said beside the cost: a change of claim doesn't decide them. */
    unplaced: unplacedLine(placed.unplaced),
  });
});

/*
 * TAKE THE CLAIM SCOUT'S FINDS PROPOSED, AND SEND HIM AGAIN (src/revise-store.ts).
 * A new plan with the claim and the beats it keeps; the moments only the
 * dropped beats found leave the cut, as a pass that can be undone; and a
 * Scout run briefed with the new claim. A form post, landing on the board.
 */
app.post("/api/projects/:id/revise/:rid/accept", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.notFound();
  const board = `/p/${project.id}/scout`;

  const before = await loadRules(c.env.DB, project.id);
  const taken = await takeProposal(c.env.DB, user.id, project.id, c.req.param("rid"), before);
  if (!taken.ok) return c.redirect(`${board}?took=${taken.why}`, 303);

  /* The cut follows, when the plan's own rule is still what keeps its moments. A cut with nothing left is not made: the rule stays as it was and the board says so. */
  let cut = "kept";
  if (taken.rules) {
    const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: taken.rules, scope: scopeOf(project) });
    if (out) {
      await saveRules(c.env.DB, project.id, taken.rules);
      await recordPass(c.env.DB, {
        projectId: project.id,
        sourceId: null,
        instruction: `Took the claim the finds argued: ${taken.claim}`,
        result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
        undo: { cuts: null, order: null, rules: JSON.stringify(before) },
        firstChange: null,
      }).catch(() => {});
      cut = "changed";
    } else cut = "empty";
  }

  /* And Scout looks again, briefed with the claim as it now stands. */
  const runId = await createRun(c.env.DB, { projectId: project.id, trigger: "revision", brief: taken.claim });
  const job = await createJob(c.env.DB, { user_id: user.id, type: "scout", ref_id: runId });
  await setRevisionRun(c.env.DB, c.req.param("rid"), runId);
  await dispatch(c.env, c.executionCtx, { type: "scout", jobId: job.id, userId: user.id, runId, projectId: project.id, subject: taken.claim.split(/\s+/).slice(0, 4).join(" "), brief: taken.claim });
  return c.redirect(`${board}?took=${cut}`, 303);
});

app.get("/p/:id/scout", scoutBoard);

/* The old address, which cut.ts linked to and anybody's history may hold. 303
   rather than serving both: two URLs for one page is how the crawl missed it. */
app.get("/api/projects/:id/scout/board", (c) => c.redirect(`/p/${c.req.param("id") ?? ""}/scout`, 303));

/*
 * CLIPPING IS GONE.
 *
 * It was a second, worse door to something the editor already does: every
 * block carries "Make a short", and docs/decisions/blocks.md settled it long
 * before this — "Shorts are an export, not a surface." The page outlived the
 * decision and spent several rounds half-finished, ending as two black boxes
 * with Download buttons under a heading that told you to pick a video.
 *
 * The redirect stays rather than a 404: links to it exist in the wild, and
 * every short it used to list now lives in Footage's Exports tab.
 */
app.get("/clipping", (c) => c.redirect("/footage?tab=exports", 302));


/* ── The editor ────────────────────────────────────────────────────────
 * One surface, four stages, real URLs per 10-ROUTES-AND-KEYS.md.
 */
/*
 * ONE EDITOR.
 *
 * There were four stages and they were the same thing badly divided: Pick and
 * Script both strike the same cuts, one by line and one by word, and Build
 * held the reorder and insert gestures behind a screen that is empty until a
 * scoring pass runs. See docs/decisions/blocks.md.
 *
 * The old paths still resolve — links, history and anything the owner has
 * open — and land on the one surface rather than 404ing.
 */
/**
 * The URLs the editor answers on.
 *
 * `cut` is the real one and everything links to it. The other four are the
 * old stage tabs, kept because they are in people's history and in links
 * already sent — a bookmark landing on a 404 is a worse outcome than a URL
 * with a legacy name. They are not redirects: a redirect would rewrite the
 * address bar under someone mid-edit for no benefit they asked for.
 *
 * This list had `cut` MISSING, so the canonical URL 404ed while all four
 * legacy aliases worked. The walk caught it.
 */
const EDITOR_PATHS = new Set(["cut", "pick", "build", "script", "shorts", "footage", "rules"]);

/**
 * The editor. One route, one surface.
 *
 * Everything the old four stages did happens here: strike a line or a word,
 * move a block, insert one, judge, export. The sequence comes from
 * src/blocks.ts, which is the single place that says what a cut IS — so this
 * and the renderer cannot disagree about it.
 */
/*
 * BEFORE THE CATCH-ALL, and that ordering is the whole route.
 *
 * /p/:id/:stagePath matches /p/<id>/receipts too, and `receipts` is not in
 * EDITOR_PATHS, so it answered c.notFound(). Registered after it, this page
 * 404'd on every request — found by scripts/walk.cjs the first time it walked
 * the surface list it now derives, which is exactly the class of defect a
 * walk catches and a unit test does not. /p/:id/scout escaped it only because
 * it happened to be registered further up the file.
 *
 * The handler itself is receiptsAdmin, defined with the receipts endpoints
 * further down; this is only where it is mounted.
 */
app.get("/p/:id/receipts", (c) => receiptsAdmin(c));

/**
 * THE SHEET, AS A PAGE.
 *
 * It answered only as a .txt download — `content-disposition: attachment` —
 * so the most important safety surface in the product was the one surface
 * with no surface. Nobody about to post something opens a text file first.
 *
 * The text file stays at the /api/ path below, because a checklist you can
 * hand to somebody else is worth having. It is no longer the only way to read
 * it.
 */
app.get("/p/:id/before-post", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const lines = await beforePostFor(c as Ctx, project, user.id);
  return c.html(
    page(
      { title: `Before you post — ${project.title}`, view: "room", screenLabel: "Before you post", email: user.email },
      renderBeforePost({ projectId: project.id, title: project.title, lines }),
    ),
  );
});


/**
 * MATERIAL (src/material.ts, decision 89): what a project is made from, in no
 * order. A project can start as this and nothing else, and a film with a
 * script has one too. Registered before /p/:id/:stagePath, as the film is.
 */
app.get("/collect", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.html(page({ title: "Start collecting", view: "projects", screenLabel: "Start collecting", email: user.email }, renderCollect()));
});
app.post("/collect", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), f = await c.req.parseBody(), title = (typeof f.title === "string" ? f.title : "").trim().slice(0, 140);
  if (!title) return c.html(page({ title: "Start collecting", view: "projects", screenLabel: "Start collecting", email: user.email }, renderCollect({ problem: "Give it a name to start with. You can change it later." })), 422);
  const p = await createProject(c.env.DB, { user_id: user.id, title, kind: "collection" });
  return c.redirect(`/p/${p.id}/material`, 303);
});

/** Whether this account has the Claude key Scout runs on. */
const scoutKeyed = async (c: Ctx, userId: string): Promise<boolean> => { const k = await ownKey(c.env, userId); return Boolean(k && !k.unreadable); };

/**
 * WHAT THEY SAID, BY YEAR (src/said-by-year.ts, decision 169). Its own words
 * are looked for as the page is drawn, and that costs nothing. Having videos
 * read, and Claude going through them, are presses.
 */
const saidVideos = async (db: D1Database, projectId: string) => {
  const plan = await getFilmPlan(db, projectId), now = plan ? await filmNow(db, projectId, plan) : null, pieces = await materialOf(db, projectId);
  return { pieces, videos: videosOf(now, pieces.filter((p) => !p.off_at)).slice(0, SAID_VIDEOS) };
};
app.get("/p/:id/said", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const db = c.env.DB, subject = plainSubject(c.req.query("q") ?? ""), may = mayFetch(user);
  const [{ pieces, videos }, abouts, st, rows, key] = await Promise.all([saidVideos(db, project.id), aboutsFor(db, project.id), may ? fetcherStatus(db, user.id) : null, subjectsOf(db, project.id), scoutKeyed(c, user.id)]);
  const one = subject ? rows.find((r) => r.subject.toLowerCase() === subject.toLowerCase()) ?? null : null;
  const got = await searchSaid(db, user.id, videos.map((v) => v.id), subject), found = inOrder(got.found.slice(0, SHOWN_MOST), (v) => abouts.get(v)?.up ?? null);
  return c.html(page({ title: project.title, view: "room", screenLabel: "What they said", email: user.email }, renderSaid({
    projectId: project.id, subject, videos, read: got.read.length, silent: got.silent.length, waiting: got.waiting.length, failed: got.failed.length, not: got.not.length,
    rests: !got.waiting.length ? null : !st?.on || !online(st.seenAt) ? SAID_AWAY : got.until ? saidRests(got.until) : null, computer: Boolean(st?.on), abouts, found, more: got.found.length - found.length, one,
    others: rows.filter((r) => r.rows && r.id !== one?.id && r.subject !== ALL_OF_IT).map((r) => r.subject).slice(0, 12), all: rows.find((r) => r.subject === ALL_OF_IT) ?? null, clash: clashCents(got.read.length), key, cents: saidCents(got.read.length * 8),
    kept: new Set(pieces.flatMap((p) => { const id = p.url && !p.off_at && p.from_s !== null ? youtubeId(p.url) : null; return id ? [keptKey({ video: id, from: p.from_s! })] : []; })),
  })));
});
app.post("/p/:id/said", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const db = c.env.DB, f = await c.req.parseBody(), text = (k: string, max: number): string => (typeof f[k] === "string" ? (f[k] as string) : "").trim().slice(0, max), subject = plainSubject(text("q", 400)), back = () => c.redirect(`/p/${project.id}/said${subject ? `?q=${encodeURIComponent(subject)}` : ""}`, 303);
  switch (text("do", 20)) {
    case "videos": {
      /* Links only, each once: a page of notes pasted here is Material's to read. */
      const had = new Set((await saidVideos(db, project.id)).videos.map((v) => v.id)), links = [...new Set((text("links", 20_000).match(/https?:\/\/[^\s|)\]>"]+/g) ?? []).flatMap((u) => { const id = youtubeId(u); return id && !had.has(id) ? [id] : []; }))].slice(0, SAID_VIDEOS);
      if (links.length) await addPieces(db, project.id, user.id, links.map((id) => ({ kind: "link" as const, url: watchUrl(id) })));
      return back();
    }
    case "read": {
      if (!mayFetch(user) || !(await fetcherStatus(db, user.id)).on) return back();
      const { videos } = await saidVideos(db, project.id), at = await saidSoFar(db, user.id, videos.map((v) => v.id), () => undefined);
      for (const id of [...at.not, ...at.failed]) await askLook(db, user.id, `${WHOLE_PILE}${project.id}`, "words", id);
      return back();
    }
    case "clash":
    case "meaning": {
      /* What clashes in all of it is kept as a subject of its own, which nobody can type (src/said-clash.ts). */
      const all = f.do === "clash";
      if ((!subject && !all) || !(await scoutKeyed(c, user.id))) return back();
      const videos = (await saidVideos(db, project.id)).videos.map((v) => v.id), read = (await saidSoFar(db, user.id, videos, () => undefined)).read;
      if (!read.length) return back();
      const ask = await askSubject(db, user.id, project.id, all ? ALL_OF_IT : subject, read.length);
      if (ask.send) {
        const job = await createJob(db, { user_id: user.id, type: "said-subject", ref_id: ask.id });
        await dispatch(c.env, c.executionCtx, { type: "said-subject", jobId: job.id, userId: user.id, projectId: project.id, id: ask.id, videos: read });
      }
      return back();
    }
    case "keep": {
      /* The part as the captions have it, looked up again by its video and where it starts: never words or a time the page sent. */
      const id = youtubeId(watchUrl(text("video", 20))), from = Number(text("from", 20)), known = id && (await saidVideos(db, project.id)).videos.some((v) => v.id === id);
      let part: Passage | null = null;
      if (id && known) await saidSoFar(db, user.id, [id], (v, lines) => { part = passagesOf(lines, v).find((p) => Math.abs(p.from - from) < 0.06) ?? null; });
      const p = part as Passage | null, js = (c.req.header("accept") ?? "").includes("application/json");
      if (!p) return js ? c.json({ ok: false }, 404) : back();
      const about = (await aboutsFor(db, project.id)).get(p.video), piece: NewPiece = { kind: "clip", url: watchUrl(p.video), title: about?.title ?? null, who: about?.channel ?? null, from_s: Math.max(0, Math.floor(p.from) - 1), to_s: Math.ceil(p.to) + 1, note: p.text, ...(subject ? { part_of: subject } : {}) };
      if (!already(piece, await materialOf(db, project.id))) await addPieces(db, project.id, user.id, [piece]);
      return js ? c.json({ ok: true }) : back();
    }
  }
  return back();
});

/** The page, as things stand. Every clip nobody has fetched yet goes on the home downloader's list as it is drawn, once. */
async function materialPage(c: Ctx, user: { id: string; email: string; is_owner?: number | boolean | null }, project: { id: string; title: string }, more: Pick<MaterialPageData, "open" | "problem" | "kept"> = {}, status: 200 | 422 = 200) {
  const db = c.env.DB, may = mayFetch(user);
  const [pieces, plan, st] = await Promise.all([materialOf(db, project.id), getFilmPlan(db, project.id), may ? fetcherStatus(db, user.id) : null]);
  let jobs = await clipJobs(db, project.id);
  if (st?.on && (await queueClips(db, user.id, pieces, jobs))) jobs = await clipJobs(db, project.id);
  const now = plan ? await filmNow(db, project.id, plan) : null, met = now ? meet(now, pieces, jobs) : null;
  const script = now && met ? { totalS: now.film.totalS, parts: now.film.sections.length, lines: met.lines } : null;
  const title = project.title || "Untitled";
  return c.html(page({ title: `Material — ${title}`, view: "room", screenLabel: "Material", email: user.email }, renderMaterial({ projectId: project.id, title, pieces, jobs, fetcher: { may, on: !!st?.on, seenAt: st?.seenAt ?? null }, script, used: met?.used, asked: await questionSearches(db, project.id, pieces), scoutKey: await scoutKeyed(c, user.id), ...more })), status);
}
app.get("/p/:id/material", async (c) => {
  await ensureV2Schema(c.env.DB);
  readFilmAhead(c);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  return materialPage(c, user, project, { open: c.req.query("piece") ?? null });
});
app.post("/p/:id/material", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const db = c.env.DB, f = await c.req.parseBody(), text = (k: string, max = 600): string => (typeof f[k] === "string" ? (f[k] as string) : "").trim().slice(0, max), back = (piece = "") => c.redirect(`/p/${project.id}/material${piece ? `?piece=${encodeURIComponent(piece)}` : ""}`, 303);
  /* A link is asked what its page calls it. A few are waited for, so they arrive named; the rest are named after. */
  const name = async (id: string, url: string) => namePiece(db, id, url, await checkLink(url, null, fetch, 3500)).catch(() => undefined);
  switch (text("do")) {
    case "add": {
      const said = typeof f.add === "string" ? f.add : "", pieces: NewPiece[] = readPiece(said).map((p) => ({ ...p, part_of: text("part_of") }));
      if (!pieces.length) return back();
      const ids = await addPieces(db, project.id, user.id, pieces);
      if (!ids) return materialPage(c, user, project, { problem: "This project is as full as it gets, at 2,000 pieces.", kept: { add: said } }, 422);
      const links = pieces.flatMap((p, i) => (p.url && fetchable(p.url) && (p.kind === "clip" || p.kind === "link") ? [name(ids[i], p.url)] : [])), asked = Promise.all(links.slice(0, 25));
      if (links.length > 4) c.executionCtx.waitUntil(asked);
      else await asked;
      return back();
    }
    case "save": {
      const p = await pieceOf(db, project.id, text("piece"));
      if (!p) return back();
      const kind = isPieceKind(f.kind) && !p.r2_key && f.kind !== "photo" ? f.kind : p.kind, url = "url" in f ? text("url") || null : p.url, clip = p.kind === "clip";
      const from = clip && "from" in f ? (text("from") ? clockS(text("from")) : null) : p.from_s, to = clip && "to" in f ? (text("to") ? clockS(text("to")) : null) : p.to_s;
      const wrong = url && !/^https?:\/\/\S+$/i.test(url) ? "A link needs its web address, starting with http." : clip && ((text("from") && from === null) || (text("to") && to === null)) ? "Say the times as minutes and seconds, like 2:14." : to !== null && from === null ? "Say where it starts too." : to !== null && from !== null && to <= from ? "It has to end after it starts." : null;
      if (wrong) return materialPage(c, user, project, { open: p.id, problem: wrong }, 422);
      /* Words a clip has none of are its note when it becomes one, and its note is its words when it becomes a note: changing what a piece is never loses what was written on it. */
      const worded = (k: string) => k !== "clip" && k !== "link" && k !== "photo", words = "words" in f ? text("words", 12_000) : p.words, note = "note" in f ? text("note", 4000) || null : p.note;
      const moved = !worded(kind) && words && worded(p.kind) ? { words: "", note: [words, note].filter(Boolean).join("\n") } : worded(kind) && !words && note ? { words: note, note: null } : { words, note };
      await savePiece(db, project.id, p.id, { kind, ...moved, who: "who" in f ? text("who", 300) || null : p.who, url, from_s: from, to_s: to, part_of: text("part_of", 60) || null });
      if (url && url !== p.url && fetchable(url)) await name(p.id, url);
      return back(p.id);
    }
    case "away":
    case "back":
      await putPieceAway(db, project.id, text("piece"), text("do") === "away");
      return back();
    case "scout": {
      const p = await pieceOf(db, project.id, text("piece")), s = p ? (await questionSearches(db, project.id, [p])).get(p.id) : undefined, why = cantAsk(p, s, await scoutKeyed(c, user.id));
      if (why || !p) return materialPage(c, user, project, { open: p?.id ?? null, problem: why }, 422);
      const runId = await createRun(db, { projectId: project.id, trigger: "question", brief: p.words });
      await writeBeats(db, { runId, projectId: project.id, beats: [questionBeat(p)] });
      const job = await createJob(db, { user_id: user.id, type: "scout", ref_id: runId });
      await dispatch(c.env, c.executionCtx, { type: "scout", jobId: job.id, userId: user.id, runId, projectId: project.id, subject: subjectOf(p.words), brief: [p.words, p.note].filter(Boolean).join("\n") });
      return back(p.id);
    }
    case "keep": {
      /* Only what he brought back for this question, by its own id: never an address the page sent. */
      const p = await pieceOf(db, project.id, text("piece")), s = p ? (await questionSearches(db, project.id, [p])).get(p.id) : undefined, kept = p && s ? keptPiece(s, text("find"), p) : null;
      if (kept && !already(kept, await materialOf(db, project.id))) await addPieces(db, project.id, user.id, [kept]);
      return back(text("piece"));
    }
    case "use": {
      const ref = shotRef(text("at")), p = await pieceOf(db, project.id, text("piece")), shot = `/p/${project.id}/film/shot?at=${encodeURIComponent(text("at"))}`;
      const went = ref && p ? await usePiece(db, project.id, ref, p, (await clipJobs(db, project.id)).get(p.id)) : null;
      /* Dropped on the strip of the video's page (src/ui/pages/film-page.ts). */
      if (f.from === "strip") return went ? c.json({ ok: true }) : c.json({ error: "That couldn’t go on that block. Open the block and look at its picture." }, 422);
      if (f.from === "shot") return c.redirect(`${shot}${went === "file" || went === "linked" ? "#clip" : ""}`, 303);
      return went ? back() : materialPage(c, user, project, { open: p?.id ?? null, problem: "That couldn’t go on that line. Open the line and look at its picture." }, 422);
    }
    case "again":
      if (mayFetch(user)) await retryShot(db, user.id, project.id, { section: jobSection(text("piece")), i: 0 });
      return back(text("piece"));
    case "script": {
      const given = typeof f.script === "string" ? f.script.slice(0, SCRIPT_MAX + 1) : "";
      try {
        const said = await withKept(db, user.id, given);
        if (await getFilmPlan(db, project.id)) await addToFilm(db, project.id, said);
        else {
          await writeOnto(db, project, said);
          await setTold(db, project.id, TOLD_FIRST);
        }
      } catch (e) {
        if (!(e instanceof ScriptError)) throw e;
        return materialPage(c, user, project, { problem: e.message, kept: { script: given } }, 422);
      }
      return back();
    }
  }
  return back();
});
/** A file of the person's own, as a piece: a photo, or a clip. The body is the file. */
app.post("/api/material/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase(), photo = PHOTO_MIMES.includes(mime);
  if (!photo && !CLIP_MIMES.includes(mime)) return c.json({ error: "That isn’t a photo or a video this can keep. It takes a JPEG, a PNG or a WebP, and an MP4, a MOV or a WebM." }, 415);
  const cap = photo ? PHOTO_MAX_BYTES : CLIP_MAX_BYTES, over = photo ? "That photo is over 3 MB. Save a smaller copy and add that." : "That video is over 95 MB. Add it under Footage, which takes long ones.";
  if (Number(c.req.header("content-length")) > cap) return c.json({ error: over }, 413);
  const bytes = await c.req.arrayBuffer();
  if (!bytes.byteLength) return c.json({ error: "That file is empty." }, 400);
  if (bytes.byteLength > cap) return c.json({ error: over }, 413);
  const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "video/quicktime": "mov", "video/webm": "webm" }[mime] ?? "mp4", key = `u/${user.id}/films/${project.id}/material/${crypto.randomUUID()}.${ext}`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  const called = (c.req.query("name") ?? "").replace(/\.[a-z0-9]{2,5}$/i, "").slice(0, 200) || null;
  const ids = await addPieces(c.env.DB, project.id, user.id, [{ kind: photo ? "photo" : "clip", note: called, part_of: c.req.query("part_of") ?? null, r2_key: key, mime }]);
  if (!ids) return c.json({ error: "This project is as full as it gets, at 2,000 pieces." }, 422);
  return c.json({ ok: true, id: ids[0] });
});

/**
 * THE FILM, a project led by a script (doc 22, row 9b).
 *
 * Registered before /p/:id/:stagePath so "film" is never taken for a stage.
 * A project with no film plan has nothing to draw here, so it goes to its
 * cut rather than to an empty page.
 */
app.get("/p/:id/film", async (c) => {
  await ensureV2Schema(c.env.DB);
  c.env = { ...c.env, DB: readAhead(c.env.DB) };
  /* How long each part of it took, in the header a browser's own tools read: three seconds were guessed at twice before anybody measured them. */
  const t0 = Date.now(), took: string[] = [], lap = (name: string): void => { took.push(`${name};dur=${Date.now() - t0}`); };
  const id0 = c.req.param("id") ?? "";
  ahead(...filmReads(c.env.DB, id0));
  const user = await requireUser(c);
  /* What the page asks for further down, on its way already (src/read-ahead.ts). */
  ahead(() => getProject(c.env.DB, id0, user.id), () => filmTalk(c.env.DB, id0), () => filmNotes(c.env.DB, id0), () => filmDirections(c.env.DB, id0), () => latestFilmRender(c.env.DB, id0), () => stageJob(c.env.DB, id0), () => filmAtWork(c.env.DB, id0), () => sceneJob(c.env.DB, id0), () => ownKey(c.env, user.id), () => fitsSeenAt(c.env.DB, id0), () => canHunt(c.env, user), () => changedByChat(c.env.DB, user.id, id0, 0), () => filmMusic(c.env.DB, id0), () => projectIds(c.env.DB, user.id), () => shelfOf(c.env.DB, user.id), () => lastVisit(c.env.DB, id0), () => latestCheck(c.env.DB, id0), () => sectionRenders(c.env.DB, id0), () => sectionChecks(c.env.DB, id0), ...arrivingReads(c.env.DB, user, id0));
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/${project.kind === "collection" ? "material" : "cut"}`, 302);
  let now = await filmNow(c.env.DB, project.id, plan);
  /* Every find on a shot with no footage goes on the home downloader's list, once (src/home-fetch.ts). A stretch already here goes straight on its shot, so the film is read again with it in. */
  if (await fromShelf(c.env.DB, user.id, project.id, now)) now = await filmNow(c.env.DB, project.id, plan);
  const fetchOn = await queueFinds(c.env.DB, user, project.id, now);
  /* And what is linked in an open library is brought in by us (src/open-fetch.ts). */
  if (fetchOn) await askOpen(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id).catch((e) => { console.error("[open] it wasn't asked for", e); return 0; });
  if (fetchOn?.put) now = await filmNow(c.env.DB, project.id, plan);
  /* And a clip whose words haven't been found in its sound yet has them looked for (src/film-words.ts). */
  await askWords(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  /* And a line said in one of their videos has its voice taken out of it (src/film-lift.ts). */
  if ((await askLifts(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch((e) => { console.error("[film] the voices weren't asked for", e); return { put: 0 }; })).put) now = await filmNow(c.env.DB, project.id, plan);
  /* And a recording nobody lined up with its line, which its shot is as long as (src/film-take-run.ts). */
  await askTakes(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, now.takes).catch(() => 0);
  /* And anything recorded or brought in that hasn't been cleaned up or brought to its level (src/film-studio.ts). */
  await askSounds(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, soundsLeft(now, shotsNow(now))).catch(() => 0);
  /* And the music out of what somebody says, where the script asks for one. */
  if (shotsNow(now).some((s) => s.rant && !s.rant.src)) await askRants(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, rantsLeft(shotsNow(now), await rantsOf(c.env.DB, project.id))).catch(() => 0);
  /* And whatever was made for it from scratch that isn't drawn as the shot is now (src/film-pieces.ts). */
  await askPieces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, piecesLeft(shotsNow(now), now.pieces)).catch(() => 0);
  await askFaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  await askLight(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  await askFrames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  await askPages(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  /* And one that hasn't been gone through for a name the film keeps out is (src/film-names-store.ts). */
  await askNames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  /* And a post its script names is read from where it was posted (src/film-posts.ts): on the film as the page opens, or a moment after when X is slow. */
  if (postsToRead(now.film, now.drawings).length) {
    const reading = readPosts(c.env.DB, project.id, now.film, now.drawings).catch(() => 0);
    c.executionCtx.waitUntil(reading);
    await Promise.race([reading, new Promise((r) => setTimeout(r, 1500))]);
    now = await filmNow(c.env.DB, project.id, plan);
  }
  /* And a map its script says outright, which needs nobody asked and costs nothing (src/geo-places.ts): on the film as the page opens, or a moment after when a place is slow to be found. */
  const maps = mapsToDraw(now.film, now.drawings);
  if (maps.length) {
    const drawing = startDrawings(c.env.DB, project.id, maps).then((ids) => runFilmDraw(c.env, user.id, project.id, ids, now.film)).catch((e) => console.error("[film] the maps weren't drawn", e));
    c.executionCtx.waitUntil(drawing);
    await Promise.race([drawing, new Promise((r) => setTimeout(r, 2500))]);
    now = await filmNow(c.env.DB, project.id, plan);
  }
  lap("film");
  /* The scene the conversation is about: the one in the address, if the film has it. */
  /* A reel is asked for of the whole film (src/film-player.ts): the line that carries its button is said to the film, and a conversation narrowed to one scene doesn't list it. So a reel in the address opens the film unscoped, whatever scene came with it. */
  const reelAsked = Boolean(c.req.query("reel"));
  const asked = reelAsked ? null : (c.req.query("scene") ?? null);
  const scope = asked && now.film.sections.some((s) => s.id === asked) ? asked : null;
  /* A direction whose steps have all finished says so before the conversation is read. */
  await settleDirections(c.env.DB, project.id, { runs: now.runs, finds: now.finds, drawings: now.drawings });
  /* And what landed while the person was away — the night shift's finds above all — said once, with its reel (src/film-away.ts). */
  await settleAway(c.env.DB, project.id, { film: now.film, finds: now.finds, drawings: now.drawings, directions: await filmDirections(c.env.DB, project.id) }, Date.now(), (p) => c.executionCtx.waitUntil(p));
  const [talk, notes, directions] = await Promise.all([filmTalk(c.env.DB, project.id), filmNotes(c.env.DB, project.id), filmDirections(c.env.DB, project.id)]);
  const shown = directions.find((d) => !d.cleared);
  const direction = shown ? { id: shown.id, text: shown.text, done: !!shown.doneAt, progress: directionProgress(shown, now.runs, now.finds, now.drawings) } : null;
  /* The director at work counts as something under way: the page keeps asking until his line arrives (src/film-direct-run.ts). */
  const staging = await stageJob(c.env.DB, project.id);
  /* Who is at work, and the step each is on: the page moves on with each step (src/job-steps.ts). */
  const atWork = await filmAtWork(c.env.DB, project.id);
  const making = await sceneJob(c.env.DB, project.id), claude = await ownKey(c.env, user.id);
  const arriving = await clipsArriving(c.env.DB, user, project.id, now);
  /* The one stamp, from the one place the open page asks (liveOf): worked out here as well, it left out the film's check and its parts exported by themselves, so a film with either was never the film it was told of, and loaded itself again every five seconds for as long as anything was coming (30 Dec 2026). */
  const live = { ...(await liveOf(c.env.DB, project.id, now)), way: arrivingStamp(arriving) };
  const lens = isLens(c.req.query("lens")) ? (c.req.query("lens") as Lens) : "film";
  lap("work");
  /* Today's sitting: planned the first time To do is opened, then kept, so it can be ticked off (src/film-sitting.ts). */
  const sitting = lens === "todo" && !newPage(c.req.header("cookie")) ? ((await sittingNow(c.env.DB, project.id, now)) ?? (await planNewSitting(c.env.DB, project.id, now))) : null;
  /* And what the library already has for the film's empty shots (src/film-clips.ts). To do always looks; any
     other lens looks only when footage has been laid down since To do was last opened — or since the film was
     made — so it can say that footage arrived. Opening To do is what moves that mark. */
  const seen = (await fitsSeenAt(c.env.DB, project.id)) ?? project.created_at;
  const looks = lens === "todo" || c.req.query("lens") === "fix" || (await footageSince(c.env.DB, user.id, seen));
  /* By shared words, and by meaning where the library's index answers (src/film-fits.ts): the nearer one wins the shot. */
  const no = looks ? await fitRefusals(c.env.DB, project.id) : new Map();
  /* Up to three for a shot, the nearest first: To do names the first and says how many more there are; the shot's page lists them. */
  const choices = looks ? fitChoices(await meantChoices(c.env, user.id, project.id, now.film, now.clips), footageChoices(now.film, now.clips, await listMoments(c.env.DB, user.id, CLIP_POOL), no), no) : undefined;
  const fits = choices ? new Map([...choices].map(([at, list]) => [at, { ...list[0], more: list.length - 1 }])) : undefined;
  const fresh = fits ? newFits(fits, seen) : undefined;
  if (lens === "todo" || c.req.query("lens") === "fix") {
    await markFitsSeen(c.env.DB, project.id);
    await clearArrived(c.env.DB, project.id);
  }
  lap("fits");
  /* The sample's Argument arrives with the canvas's eight doubts, once (src/film-doubts-store.ts). */
  if (lens === "argument") await seedSampleDoubts(c.env.DB, project.id);
  /* The film's page, or the one before it, as this browser last asked (src/ui/pages/film-page.ts); and for its library, what was collected and isn't in the film. */
  const isNew = newPage(c.req.header("cookie")), view = isNew && lens === "todo" && !now.wide.facts ? "fix" : isNew && isPageView(c.req.query("lens")) ? c.req.query("lens") as PageView : null;
  const lib: { pieces?: Piece[]; used?: ReadonlySet<string>; pieceFiles?: ReadonlyMap<string, string> } = {};
  if (view === "library") {
    const pieces = await materialOf(c.env.DB, project.id), jobs = await clipJobs(c.env.DB, project.id);
    Object.assign(lib, { pieces, used: meet(now, pieces, jobs).used, pieceFiles: new Map(pieces.flatMap((p) => (p.r2_key ? [[p.id, `/media/${p.r2_key}`] as const] : []))) });
  }
  /* What waits for the person (src/turn.ts): the page's bar says how many. */
  const turn = isNew ? await turnOf(c.env.DB, project.id, now) : null;
  const youtube = await canHunt(c.env, user), chatAt = (await changedByChat(c.env.DB, user.id, project.id, 0))?.at ?? 0;
  lap("asked");
  c.header("server-timing", timing(took, c.env.DB));
  return c.html(
    page(
      { title: project.title, view: "room", screenLabel: "Film", email: user.email },
      renderFilm({ big: playerBig(c.req.header("cookie")), page: isNew, view, ...lib, rev: filmRev(now), playing: shotsNow(now), projectId: project.id, abouts: now.abouts, ...(lens === "rules" ? { drawn: drawnRows(now.pieces, shotsNow(now)), cleaned: studioSays(now, shotsNow(now)), own: { offers: await offers(c.env.DB, user.id), said: ownSaidOf(c.req.query("own")) }, styleFrom: await styleFromData(c.env.DB, user.id, project.id, c.req.query("took"), c.req.query("was")) } : {}), ...(lens === "timeline" ? { grips: gripsIn(now, shotsNow(now)) } : {}), watch: watchFilm(now, await becauseNow(c.env.DB, project.id)), chatAt, set: turn?.set ?? null, left: turn?.left, turn: turn ? turnCount(turn) : 0, again: turn?.again.items.length ?? 0, setMoved: c.req.query("set") === "moved", gone: c.req.query("gone") === "1", youtube, title: project.title, plan, stage: staging, atWork, arriving, sceneMaking: { can: Boolean(claude && !claude.unreadable), job: making }, at: Date.now(), rules: now.rules, finds: now.finds, busy: now.busy, failed: now.failed, missed: now.missed, takes: now.takes, drawings: now.drawings, clips: now.clips, scenes: now.scenes, drawFailed: now.drawFailed, talk, notes, scope, direction, live, wide: now.wide, look: lens === "rules" ? await getLook(c.env.DB, project.id) : undefined, style: lens === "rules" && (now.scenes.length > 0 || Boolean(claude && !claude.unreadable)) ? await getStyle(c.env.DB, project.id) : null, styleRef: lens === "rules" ? await getRef(c.env.DB, project.id).then((k) => (k ? `/media/${k}` : "")) : "", refWhy: refWhyOf(c.req.query("lookwhy")), takesLook: now.scenes.length > 0 || Boolean(claude && !claude.unreadable), money: lens === "rules" ? await moneyOf(c.env, user, project.id, now) : undefined, lens, sitting, fits, fresh, notClaims: lens === "todo" ? await claimRefusals(c.env.DB, project.id) : undefined, claimReads: lens === "todo" && now.wide.facts ? await claimReads(c.env.DB, project.id) : undefined, claimReadDone: lens === "todo" ? doneFrom(c.req.query("claimsread")) : undefined, searches: lens === "argument" || (lens === "todo" && now.wide.facts) ? await claimSearches(c.env.DB, project.id) : undefined, doubts: lens === "argument" ? await listDoubts(c.env.DB, project.id) : undefined, doubtWhy: doubtProblem(c.req.query("why")), reads: lens === "script" ? await readsOf(c.env.DB, project.id) : undefined, reading: c.req.query("read") === "1", music: await filmMusic(c.env.DB, project.id), layers: now.layers, watched: now.watched, tint: tintsFor(await projectIds(c.env.DB, user.id)).get(project.id)?.lit }),
    ),
  );
});


/**
 * The film's stamp (src/film-live.ts): what the open page asks for while
 * something is under way, to know when to load again. Reads, and writes
 * nothing — a direction that has finished is said done by the page's own
 * load, not by this.
 */
/**
 * THE FILM'S STAMP, AND WHETHER ANYTHING IS UNDER WAY (src/film-live.ts) —
 * for the film page, the stamp it asks for, and the three pages work comes
 * back to while you are on them: the walk-through, Fill and the booth.
 */
async function liveOf(db: D1Database, projectId: string, now: Awaited<ReturnType<typeof filmNow>>): Promise<{ stamp: string; waiting: boolean }> {
  const [talk, directions, render, check] = await Promise.all([filmTalk(db, projectId), filmDirections(db, projectId), latestFilmRender(db, projectId), latestCheck(db, projectId)]);
  const apart = [...(await sectionRenders(db, projectId)), ...(await sectionChecks(db, projectId)).map((x) => ({ id: x.id, state: x.state === "making" ? "running" : x.state, pct: x.pct, createdAt: x.at }))];
  const parts = { now, talk, directions: directions.map((d) => ({ id: d.id, done: !!d.doneAt, cleared: d.cleared, progress: directionProgress(d, now.runs, now.finds, now.drawings) })), render, check, apart, said: saidOf(now.film) };
  const atWork = await filmAtWork(db, projectId);
  /* Music being made out of what somebody says (src/film-rant.ts), and which there are. */
  const rant = now.clips.some((x) => x.look?.rant) || now.finds.some((f) => f.look?.rant) ? await db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE ref_id = ? AND type = 'rant' AND state IN ('queued', 'running') AND created_at > ?").bind(projectId, Date.now() - 600_000).first<{ n: number }>() : null;
  return { stamp: `${filmStamp(parts)}|${[...(now.rants?.keys() ?? [])].join(",")}|${atWork.map((w) => stampOf(w.job)).join(",")}`, waiting: filmWaiting(parts) || (await stageJob(db, projectId)).running || atWork.length > 0 || Boolean(rant?.n) };
}

app.get("/p/:id/film/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  readFilmAhead(c);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.json({ stamp: "", waiting: false });
  const now = await filmNow(c.env.DB, project.id, plan);
  /* A shot's own page asks only after its own clip: when it starts, when it lands, when it doesn't. */
  const one = shotRef(c.req.query("at"));
  if (one) return c.json(shotLive(await huntFor(c.env.DB, project.id, `${one.section}:${one.i}`), (await clipsArriving(c.env.DB, user, project.id, now))?.shots.get(`${one.section}:${one.i}`)), 200, { "cache-control": "no-store" });
  const [live, way] = [await liveOf(c.env.DB, project.id, now), arrivingStamp(await clipsArriving(c.env.DB, user, project.id, now))];
  return c.json({ ...live, waiting: live.waiting || Boolean(way), way }, 200, { "cache-control": "no-store" });
});

/** Whether anything at all has been done to the film, asked every few seconds by a page at rest: one statement, where the stamp above is the whole film read (src/film-touched.ts). And what a connected chat last did to it, for the page to say. */
app.get("/p/:id/film/pulse", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const now = Date.now(), [pulse, by] = await Promise.all([filmPulse(c.env.DB, project.id), changedByChat(c.env.DB, user.id, project.id, now - 60_000)]);
  return c.json({ pulse, by: by?.says ?? null }, 200, { "cache-control": "no-store" });
});

/** The shots a browser can only play roughly, and which of them have a finished copy for the player (src/film-looks.ts); and one asked for. */
app.get("/p/:id/film/looks", async (c) => {
  await ensureV2Schema(c.env.DB);
  readFilmAhead(c);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  if (!project || !plan) return c.notFound();
  return c.json({ looks: await looksOf(c.env.DB, { userId: user.id, projectId: project.id }, await filmNow(c.env.DB, project.id, plan)) }, 200, { "cache-control": "no-store" });
});
app.post("/p/:id/film/looks", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null, one = shotRef(c.req.query("at"));
  if (!project || !plan || !one) return c.notFound();
  const state = await askFinished(c.env, { userId: user.id, projectId: project.id }, await filmNow(c.env.DB, project.id, plan), `${one.section}:${one.i}`, (m) => dispatch(c.env, c.executionCtx, m), { again: c.req.query("again") === "1" });
  return c.json({ state }, 200, { "cache-control": "no-store" });
});

/** One of the things that were done to the film undone, or done again, or all of it put back (src/film-watch-store.ts). */
app.post("/p/:id/film/watch", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const ask = watchAsk(await c.req.json().catch(() => null));
  if (!ask) return c.json({ did: "gone" }, 400);
  const db = c.env.DB, film = async () => { const p = await getFilmPlan(db, project.id); return p ? watchFilm(await filmNow(db, project.id, p)) : null; }, before = "one" in ask ? await film() : null, did = await doWatch(db, project, ask);
  /* One thing undone is him saying what he doesn't want (src/taste.ts). */
  if (before && did === "done") { const after = await film(); if (after) await oneUndone(db, user.id, project.id, before, after); }
  return c.json({ did }, 200, { "cache-control": "no-store" });
});

/** What waits for a person on a film (src/turn.ts): what Claude changed, pictures nobody has looked at, and what there is to decide. */
async function turnOf(db: D1Database, projectId: string, now: Awaited<ReturnType<typeof filmNow>>) {
  const { asked, left: keys } = await settledKeys(db, projectId), left = leftIn(now, keys), st = standing(now.film, shotsNow(now), now.abouts, left);
  return { left, again: redoNow(now, shotsNow(now), await saidOfReadings(db, projectId)), set: await setNow(db, projectId, now), waiting: st.counts.waiting, questions: await questionsNow(db, projectId, now, st.findings, asked) };
}
app.get("/p/:id/turn", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}`, 302);
  const now = await filmNow(c.env.DB, project.id, plan), t = await turnOf(c.env.DB, project.id, now), arriving = await clipsArriving(c.env.DB, user, project.id, now);
  const on = c.req.query("on") as TurnKind, note = c.req.query("note"), id = c.req.query("answer"), said = id ? await answerSays(c.env.DB, project.id, id) : null, left = arriving ? arriving.of - arriving.in : 0;
  /* Only when it is the question that is shown: each choice is the whole video laid out again. */
  const first = on === "decide" || (on !== "record" && !t.set && !t.waiting) ? t.questions[0] : undefined, of = first ? await waysOf(c.env.DB, project, now, first.options) : null;
  return c.html(surface("room", "Your turn", `Your turn — ${project.title}`, renderTurn({
    ways: of ? { of, look: (await sideOf(c.env.DB, project.id, now)).look } : null,
    projectId: project.id, title: project.title || "Untitled", film: now.film, shots: new Map(shotsNow(now).filter((s) => s.look !== "credits").map((s) => [`${s.section}:${s.shot - 1}`, s])), ...t,
    did: ((w) => (w === "kept" || w === "worded" || w === "gone" ? { what: w, ...(w === "kept" && c.req.query("key") ? { key: c.req.query("key")! } : {}) } : null))(c.req.query("did")),
    on: TURN_KINDS.includes(on) ? on : null, note: note === "moved" || note === "late" ? note : null, said,
    working: left ? `Coming in by itself: ${left === 1 ? "1 clip" : `${left} clips`}${arriving!.left ? `, ${arriving!.left}` : ""}. ${arriving!.stalled ?? ""}`.trim() : "",
  }), user.email));
});
/** What he says about a recording on the list (src/film-redo.ts): it's fine, that it isn't after all, or that the line should be what he said in it. */
app.post("/p/:id/turn/again", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), key = text("key"), db = c.env.DB, back = (q: string): Response => c.redirect(`/p/${project.id}/turn?on=again${q}`, 303);
  if (![...readings(await filmNow(db, project.id, plan)).values()].some((t) => t.at(-1)!.r2Key === key)) return back("&did=gone");
  if (text("do") === "undo") { await keepNot(db, project.id, key); return back(""); }
  if (text("do") === "fine") { await keepIt(db, project.id, key); return back(`&did=kept&key=${encodeURIComponent(key)}`); }
  const ref = shotRef(text("line")), take = text("do") === "words" && ref ? await changeWords(db, project.id, ref, key, text("words").slice(0, 2000)) : null;
  if (!take) return back("&did=gone");
  /* Lined up against the words as they are now. */
  const job = await createJob(db, { user_id: user.id, type: "take", ref_id: take });
  await dispatch(c.env, c.executionCtx, { type: "film-take", jobId: job.id, userId: user.id, takeId: take }).catch(() => {});
  return back("&did=worded");
});
/** What is heard in one of them, for him to put right. */
app.post("/p/:id/turn/again/hear", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "not found" }, 404);
  const f = await c.req.parseBody(), key = typeof f.key === "string" ? f.key : "", t = [...readings(await filmNow(c.env.DB, project.id, plan)).values()].map((x) => x.at(-1)!).find((x) => x.r2Key === key);
  if (!t) return c.json({ error: "That recording isn't in the video any more." }, 409);
  try {
    const got = await transcribeObject(c.env, c.env.MEDIA, key);
    await meter(c.env.DB, { user_id: user.id, job_type: "take", source_minutes: got.duration / 60, outcome: "found" }).catch(() => undefined);
    return c.json({ said: got.segments.map((s) => s.text.trim()).join(" ").trim() });
  } catch (e) { console.error("[again] it couldn't be listened to", e); return c.json({ said: "" }); }
});
app.post("/p/:id/turn", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  if (!project || !plan) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), back = (q = ""): Response => c.redirect(`/p/${project.id}/turn${q}`, 303);
  if (text("undo")) { const did = await unanswer(c.env.DB, project.id, text("undo")); return back(did === "moved" ? "?note=moved" : ""); }
  const t = await turnOf(c.env.DB, project.id, await filmNow(c.env.DB, project.id, plan)), pick = text("pick");
  const done = await answerTurn(c.env.DB, project, t.questions.find((q) => q.id === text("id")), { pick: pick === "decide" ? "decide" : /^\d$/.test(pick) ? Number(pick) : null, say: text("say") });
  if (!done) return back("?on=decide");
  if (done.href) return c.redirect(done.href, 303);
  /* A clip it put on the film is asked for now, and not when the film is next opened. */
  if (done.did) c.executionCtx.waitUntil(askForClips(c.env.DB, user, project.id).then(async (s) => { await askOpen(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id); return s; }).catch((e) => { console.error("[turn] the clips weren't asked for", e); return ""; }));
  return back(`?${new URLSearchParams({ answer: done.id })}`);
});

/** What a connected chat has changed and nobody has answered (src/film-set.ts): the film as it was before the first of it, for the page to play it from; and the answer. */
app.get("/p/:id/film/set", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  return c.json((await openSet(c.env.DB, project.id)) ?? {}, 200, { "cache-control": "no-store" });
});
app.post("/p/:id/film/set", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), how = f.do === "back" ? "back" : f.do === "keep" ? "keep" : null;
  const did = how ? await answerSet(c.env.DB, project, String(f.id ?? ""), String(f.mark ?? ""), how, Date.now(), user.id) : "gone";
  if ((c.req.header("accept") ?? "").includes("application/json")) return c.json({ did }, 200, { "cache-control": "no-store" });
  if (f.back === "turn") return c.redirect(`/p/${project.id}/turn${did === "done" ? "" : "?note=late"}`, 303);
  return c.redirect(`/p/${project.id}/film${did === "done" ? "" : "?set=moved"}`, 303);
});

/** What is going on in the background, for the top bar of every page (src/background.ts). */
app.get("/working", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), db = readAhead(c.env.DB), now = Date.now();
  /* Every page asks this every few seconds: both halves of it at once. */
  ahead(() => (mayFetch(user) ? computerNow(db, user.id, now) : Promise.resolve()), () => inBackground(db, user.id, now));
  /* The home downloader has a place of its own in the bar, for a person who has it (src/home-now.ts). */
  const computer = mayFetch(user) ? await computerNow(db, user.id, now) : null;
  return c.json({ doing: await inBackground(db, user.id, now, Boolean(computer)), computer }, 200, { "cache-control": "no-store" });
});

/** The film's clips that didn't come, all asked for again. */
app.post("/p/:id/film/clips/again", async (c) => {
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  if (mayFetch(user)) await againAll(c.env.DB, user.id, project.id);
  return c.redirect(`/p/${project.id}/film`, 303);
});

/**
 * THE CONVERSATION (doc 22, row 9d). What was said and the answer are kept
 * together; an answer that opens a page (Fill, the walk-through, the booth)
 * opens it, as the canvas does, and anything else comes back to the film with
 * the conversation where it was. src/film-talk.ts decides the answer, from
 * the film as it stands and nothing else.
 */
/**
 * DIRECT THE FILM (src/film-director.ts): the director decides what is on
 * screen for every shot nobody has touched, as a job, and says what he did
 * in the conversation. One at a time: a press while one runs is that one.
 */
app.post("/p/:id/film/direct", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  if (!(await getFilmPlan(c.env.DB, project.id))) return c.redirect(`/p/${project.id}/film`, 303);
  if (!(await stageJob(c.env.DB, project.id)).running) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "stage", ref_id: project.id });
    await dispatch(c.env, c.executionCtx, { type: "stage", jobId: job.id, userId: user.id, projectId: project.id });
  }
  return c.redirect(`/p/${project.id}/film#direct`, 303);
});

/** The next part of a film, pasted into it (src/film-script.ts, `addToPlan`): laid out after what is there. Words that can't be laid out come back in the box with why. */
app.post("/p/:id/film/add", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), script = typeof f.script === "string" ? f.script : "";
  try {
    const added = await addToFilm(c.env.DB, project.id, await withKept(c.env.DB, user.id, script));
    return c.redirect(`/p/${project.id}/film${added[0] ? `?scene=${encodeURIComponent(added[0])}#${encodeURIComponent(added[0])}` : ""}`, 303);
  } catch (e) {
    if (!(e instanceof ScriptError)) throw e;
    return c.html(page({ title: project.title, view: "room", screenLabel: "Film", email: user.email }, renderAddPart({ projectId: project.id, title: project.title, script: script.slice(0, SCRIPT_MAX), problem: e.message })), 422);
  }
});

/** Whether a shot has something to show for the project's picture, or is the one chosen. */
async function faceOn(db: D1Database, userId: string, projectId: string, now: Awaited<ReturnType<typeof filmNow>>, ref: { section: string; i: number }): Promise<"can" | "is" | null> {
  const at = `${ref.section}:${ref.i}`;
  if (!filmFaces(shotsNow(now)).some((f) => f.at === at)) return null;
  return (await chosenFaces(db, userId)).get(projectId) === at ? "is" : "can";
}
/** Every shot of a film with something to show, a scene's by what is on screen while it plays. */
const filmFaces = (shots: PlayShot[]): Face[] => { const stage = new Map(shots.filter((x) => x.stage).map((x) => [x.section, x.stage])); return facesOf(shots, (x) => sceneFrameAt(stage.get(x.section), x)); };
/** A shot chosen as the picture the project is known by (src/film-face.ts). */
app.post("/p/:id/film/face", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), on = shotRef(typeof f.at === "string" ? f.at : ""), plan = await getFilmPlan(c.env.DB, project.id);
  if (!on || !plan?.sections.find((s) => s.id === on.section)?.blocks[on.i]) return c.redirect(`/p/${project.id}/film`, 303);
  await chooseFace(c.env.DB, project.id, on);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${on.section}:${on.i}`)}`, 303);
});

/**
 * THE WHOLE SCRIPT, CHANGED (src/film-swap.ts). The box holds the script as it
 * is; what is sent is shown as what it would do, with nothing written; one
 * press puts it in, and one puts the one before back.
 */
const scriptPage = async (c: Ctx, project: Project, email: string, more: Partial<SwapPageData>, status: 200 | 422 = 200) => {
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect("/", 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  return c.html(page({ title: project.title, view: "room", screenLabel: "Script", email }, renderSwap({ projectId: project.id, title: project.title, on: saidOf(now.film), script: filmScript(now), film: now.film, before: (await scriptsBefore(c.env.DB, project.id))[0] ?? null, versions: await versionsOf(c.env.DB, project.id), aside: await setAside(c.env.DB, project.id), seen: null, ...more })), status);
};
/** A version of the script, to be read (src/film-versions.ts). */
app.get("/p/:id/film/script/:version", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id), v = project ? (await versionsOf(c.env.DB, project.id)).find((x) => x.id === c.req.param("version")) : null, then = v ? await filmThen(c.env.DB, project!.id, v.id) : null;
  if (!project || !v || !then) return c.notFound();
  const then_ = await sideOf(c.env.DB, project.id, then), now_ = await sideOf(c.env.DB, project.id, await filmNow(c.env.DB, project.id, (await getFilmPlan(c.env.DB, project.id))!));
  return c.html(page({ title: project.title, view: "room", screenLabel: "Script", email: user.email }, renderVersion({ projectId: project.id, title: project.title, version: v, newest: (await scriptsBefore(c.env.DB, project.id))[0].id, script: filmScript(then), beside: renderBeside(project.id, then_, now_) }) + playerScript() + besideScript()));
});
/** One version of a film, to be played beside another (src/ui/pages/film-beside.ts). */
async function sideOf(db: D1Database, projectId: string, now: FilmNow): Promise<Side> {
  const music = await filmMusic(db, projectId), w = now.wide;
  return { film: watchFilm(now), shots: shotsNow(now), secs: now.film.totalS, look: { music: music ? musicSrc(music) : null, house: w.house, sections: w.sections, finish: w.finish, sign: w.house ? w.sign : undefined, caps: w.caps, loop: w.loop, score: w.score && !music, touches: w.touches } };
}
/** The film as voice and pauses, its lines moved and taken out before there is anything to look at (src/film-hear.ts). */
/** The page for listening to a film's words, with what can be trimmed of them (src/film-hear.ts, src/film-trim.ts). */
async function hearPage(c: Ctx, userId: string, email: string, project: { id: string; title: string }, plan: FilmPlan, more: { problem?: HearProblem; says?: string; saved?: boolean } = {}): Promise<string> {
  const db = c.env.DB, now = await filmNow(db, project.id, plan), job = await trimGoing(db, userId, project.id), lines = hearLines(now, shotsNow(now));
  return page({ title: project.title, view: "room", screenLabel: "Words", email }, `${liveMarkerAt(`/p/${project.id}/film/hear/stamp`, trimStamp(job), Boolean(job?.going))}${renderHear({
    projectId: project.id, title: project.title || "Untitled", rev: filmRev(now), lines, ...more,
    trims: { going: Boolean(job?.going), error: job?.error, pauses: [null, ...AIRS.map(([v]) => Number(v))].map((air) => { const p = pausesIn(now, air); return { air: air === null ? "" : String(air), lines: p.lines.length, saves: p.saves }; }) },
  })}${liveScript()}`);
}
const trimStamp = (j: { id: string; state: string } | null): string => (j ? `${j.id}:${j.state}` : "");
app.get("/p/:id/film/hear", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const why = c.req.query("why");
  return c.html(await hearPage(c, user.id, user.email, project, plan, { ...(why && why in HEAR_PROBLEMS ? { problem: why as HearProblem } : {}), saved: c.req.query("saved") === "1" }));
});
app.get("/p/:id/film/hear/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.json({ error: "not found" }, 404);
  const j = await trimGoing(c.env.DB, user.id, project.id);
  return c.json({ stamp: trimStamp(j), waiting: Boolean(j?.going) });
});
/** One recorded line, word by word, to be trimmed: or why it can't be. */
app.get("/p/:id/film/trim", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "not found" }, 404);
  const l = toTrim(await filmNow(c.env.DB, project.id, plan), c.req.query("at") ?? "");
  return c.json(typeof l === "string" ? { no: TRIM_NO[l] } : { said: l.said, out: l.base.out, air: l.base.air, span: l.span, src: `/media/${l.base.key}` });
});
app.post("/p/:id/film/trim", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const db = c.env.DB, f = await c.req.parseBody(), now = await filmNow(db, project.id, plan), wrong = async (says: string) => c.html(await hearPage(c, user.id, user.email, project, plan, { says }), 422);
  const w = readWant(f.do === "pauses" ? "s:0" : f.at, f.out, f.air);
  if (!w) return wrong(TRIM_WRONG.odd);
  let wants = [w];
  if (f.do === "pauses") wants = pausesIn(now, w.air).lines.map((at) => ({ at, out: (toTrim(now, at) as ToTrim).base.out, air: w.air }));
  else { const why = await trimProblem(db, project.id, project.title || "Untitled", now, w); if (why) return wrong(why); }
  if (wants.length && !(await askTrims(db, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, wants))) return wrong(TRIM_WRONG.going);
  return c.redirect(`/p/${project.id}/film/hear`, 303);
});
app.post("/p/:id/film/hear", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  if (!project) return c.notFound();
  const at = `/p/${project.id}/film/hear`, f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  if (text("rev") !== filmRev(now)) return c.redirect(`${at}?why=stale`, 303);
  const script = linesInOrder(now, text("order").split(" ").filter(Boolean));
  if (script === "stale" || script === "empty" || script === "odd") return c.redirect(`${at}?why=${script}`, 303);
  try {
    await swapIn(c.env.DB, project.id, script!, project.title || "Untitled", Date.now(), true);
  } catch (e) {
    /* A stopped frame or something run back, moved away from the clip it is of: said, with nothing changed. */
    if (!(e instanceof ScriptError)) throw e;
    return c.html(await hearPage(c, user.id, user.email, project, plan, { says: e.message }), 422);
  }
  return c.redirect(`${at}?saved=1`, 303);
});
/** A voice that isn't theirs, reading the lines (src/film-voiced.ts, decision 199). */
const readerFrom = (v: unknown, name: unknown): Reader | null => { const m = /^(aldershot|elevenlabs)\|([\w-]{2,60})$/.exec(typeof v === "string" ? v : ""); return m ? { maker: m[1] as Reader["maker"], voice: m[2], name: typeof name === "string" && name ? name : nameOf(m[2]) } : null; };
const filmFor = async (c: Ctx, id: string) => { const user = await requireUser(c), project = await getProject(c.env.DB, id, user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null; return { user, project, plan }; };
async function readPage(c: Ctx, id: string, problem?: string) {
  const { user, project, plan } = await filmFor(c, id);
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const db = c.env.DB, [now, reader, says, last, key] = await Promise.all([filmNow(db, project.id, plan), readerOf(db, project.id), saysOf(db, project.id), latestJobFor(db, project.id, user.id, ["read"]), serviceKey(c.env, user.id, "elevenlabs")]);
  let voices: VoiceOffered[] = [], voicesWhy: string | undefined;
  if (key) try { voices = await elevenVoices(key); } catch (e) { voicesWhy = e instanceof VoiceError ? e.message : undefined; }
  const lines = linesToRead(now.film, now.takes, reader, says), left = leftToRead(lines), going = last && (last.state === "queued" || last.state === "running"), usd = costToRead(lines);
  const live = { stamp: `${last?.id ?? ""}:${last?.state ?? ""}:${everyLine(lines).length}`, waiting: Boolean(going) };
  const priced = (n: number): string | null => (reader.maker === "elevenlabs" ? "charged to your ElevenLabs account" : user.plan === "balance" ? `about ${creditsSay(n * MACHINE_TIMES)}` : null);
  return c.html(page({ title: project.title, view: "room", screenLabel: "Voice", email: user.email }, `${liveMarkerAt(`/p/${project.id}/film/voiced/stamp`, live.stamp, live.waiting)}${renderRead({
    projectId: project.id, reader, voices, hasKey: Boolean(key), voicesWhy, names: namesIn(lines.map((l) => l.text)), says, lines, left: left.length, problem,
    price: priced(usd), every: lines.some((l) => l.is === "yours" && !l.filmed) ? { n: everyLine(lines).length, price: priced(costToRead(lines, everyLine)) } : null,
    going: going ? "It’s being read now. The lines come in below as they’re done." : null, failed: last?.state === "failed" ? last.error : null,
  })}${liveScript()}`), problem ? 422 : 200);
}
app.get("/p/:id/film/voiced", async (c) => { await ensureV2Schema(c.env.DB); return readPage(c, c.req.param("id") ?? ""); });
app.get("/p/:id/film/voiced/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "not found" }, 404);
  const db = c.env.DB, [now, reader, says, last] = await Promise.all([filmNow(db, project.id, plan), readerOf(db, project.id), saysOf(db, project.id), latestJobFor(db, project.id, user.id, ["read"])]);
  return c.json({ stamp: `${last?.id ?? ""}:${last?.state ?? ""}:${everyLine(linesToRead(now.film, now.takes, reader, says)).length}`, waiting: last?.state === "queued" || last?.state === "running" });
});
app.post("/p/:id/film/voiced", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const at = `/p/${project.id}/film/voiced`, f = await c.req.parseBody({ all: true }), many = (k: string): string[] => (Array.isArray(f[k]) ? (f[k] as unknown[]) : [f[k]]).map((x) => (typeof x === "string" ? x : ""));
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  /* The voice and the names go with whichever button was pressed, so a name written and not saved is still said right. */
  const how = many("how");
  for (const [i, w] of many("word").slice(0, 200).entries()) await setSay(c.env.DB, project.id, w, how[i] ?? "");
  const r = readerFrom(f.voice, null), was = await readerOf(c.env.DB, project.id);
  if (r && (r.maker !== was.maker || r.voice !== was.voice)) {
    /* Its name is what their account calls it, never what the form says. */
    const key = r.maker === "elevenlabs" ? await serviceKey(c.env, user.id, "elevenlabs") : null;
    if (key) r.name = (await elevenVoices(key).catch(() => [])).find((v) => v.id === r.voice)?.name ?? "Your voice";
    await setReader(c.env.DB, project.id, r);
  }
  const line = typeof f.line === "string" && f.line ? f.line : undefined;
  if (f.do === "back" || (typeof f.back === "string" && f.back)) await putBackMine(c.env.DB, project.id, await filmNow(c.env.DB, project.id, plan), typeof f.back === "string" && f.back ? f.back : undefined);
  else if (line || f.do === "read" || f.do === "every") {
    const out = await askRead(c.env, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, await filmNow(c.env.DB, project.id, plan), line, f.do === "every");
    if ("problem" in out) return readPage(c, project.id, out.says);
  }
  return c.redirect(at, 303);
});
app.post("/p/:id/film/voiced/hear", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.json({ error: "not found" }, 404);
  const b = await c.req.json<{ text?: unknown; voice?: unknown; name?: unknown }>().catch(() => null), text = typeof b?.text === "string" ? b.text.trim() : "";
  if (!text) return c.json({ error: "There’s nothing to say." }, 400);
  try { return c.json({ src: `/media/${await hearWord(c.env, user.id, project.id, text, readerFrom(b?.voice, b?.name) ?? FIRST_READER)}` }); }
  catch (e) { if (!(e instanceof VoiceError)) throw e; return c.json({ error: e.message }, 422); }
});
app.get("/p/:id/film/script", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.notFound();
  return scriptPage(c, project, user.email, { put: c.req.query("put") === "1" });
});
app.post("/p/:id/film/script", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), at = `/p/${project.id}/film`;
  if (f.do === "back") {
    await putBack(c.env.DB, project.id, text("id"));
    return c.redirect(at, 303);
  }
  /* Any version of it, the film again; or a film of its own (src/film-versions.ts). */
  if (f.do === "version") {
    await goBackTo(c.env.DB, project.id, text("id"), text("newest"));
    return c.redirect(at, 303);
  }
  if (f.do === "copy") {
    const copy = await duplicateProject(c.env.DB, project.id, user.id, { version: text("id") || null });
    return c.redirect(copy ? `/p/${copy.id}/film` : `${at}/script`, 303);
  }
  if (f.do === "clip") {
    const on = shotRef(text("at")), used = on ? await useAside(c.env.DB, project.id, text("clip"), on) : false;
    return c.redirect(used ? `${at}/shot?at=${encodeURIComponent(text("at"))}` : `${at}/script#aside`, 303);
  }
  const script = text("script");
  let whole = script;
  /* The box was filled from the film as it was, and the film has been changed since: said before anything is used, since using it takes that change out too (decision 105). */
  const plan0 = text("on") ? await getFilmPlan(c.env.DB, project.id) : null, since = plan0 && saidOf((await filmNow(c.env.DB, project.id, plan0)).film) !== text("on") ? { by: await changedByChat(c.env.DB, user.id, project.id, Date.now() - 86_400_000) } : undefined;
  const notYet = f.do || text("asis") === "1" ? 0 : looseIn(script);
  if (notYet) return scriptPage(c, project, user.email, { script: script.slice(0, SCRIPT_MAX), loose: notYet }, 422);
  try {
    /* Anything it asks for from the shelf, written out (src/shelf.ts). */
    whole = await withKept(c.env.DB, user.id, script);
    if (f.do === "use" && !since) {
      await swapIn(c.env.DB, project.id, whole, project.title || "Untitled");
      return c.redirect(`${at}?lens=script`, 303);
    }
    return await scriptPage(c, project, user.email, { script: script.slice(0, SCRIPT_MAX), since, ...(f.do === "edit" ? {} : { seen: await seeSwap(c.env.DB, project.id, whole, project.title || "Untitled") }) });
  } catch (e) {
    if (!(e instanceof ScriptError)) throw e;
    return scriptPage(c, project, user.email, { script: script.slice(0, SCRIPT_MAX), problem: e.message }, 422);
  }
});

/** A section made a scene, or made again with what the person wants different (src/scene-write.ts). On their own Claude key, so not without one. */
app.post("/p/:id/film/scene", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), section = typeof f.section === "string" ? f.section : "", plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan || !plan.sections.some((s) => s.id === section)) return c.redirect(`/p/${project.id}/film`, 303);
  if (f.do === "off") await dropFilmScene(c.env.DB, project.id, section);
  else if ((await ownKey(c.env, user.id)) && !(await sceneJob(c.env.DB, project.id)).running) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "scene", ref_id: project.id });
    await dispatch(c.env, c.executionCtx, { type: "scene", jobId: job.id, userId: user.id, projectId: project.id, section, note: (typeof f.note === "string" ? f.note : "").trim().slice(0, 600) });
  }
  return c.redirect(`/p/${project.id}/film?scene=${encodeURIComponent(section)}`, 303);
});

/** What a direction could do to this film's scenes (src/film-style.ts): which parts are told as one, whether this account can have one made, and what one costs. */
async function sceneRoom(env: Env, userId: string, scenes: Array<{ section: string }>): Promise<SceneRoom> {
  const key = scenes.length ? await ownKey(env, userId) : null;
  return { told: new Set(scenes.map((x) => x.section)), can: Boolean(key && !key.unreadable), cents: sceneCents() };
}

/** Parts made again as scenes, one after another in one job: by the conversation's offer, on the person's own key. Nothing while one is being made, or without the key. */
async function remakeScenes(c: Ctx, userId: string, projectId: string, sections: string[], note: string): Promise<void> {
  const plan = await getFilmPlan(c.env.DB, projectId), todo = sections.filter((id) => plan?.sections.some((s) => s.id === id));
  const key = await ownKey(c.env, userId);
  if (!todo.length || !key || key.unreadable || (await sceneJob(c.env.DB, projectId)).running) return;
  const job = await createJob(c.env.DB, { user_id: userId, type: "scene", ref_id: projectId });
  await dispatch(c.env, c.executionCtx, { type: "scene", jobId: job.id, userId, projectId, section: todo[0], note: note.slice(0, 600), ...(todo.length > 1 ? { more: todo.slice(1) } : {}) });
}

const refWhyOf = (v: string | undefined): keyof typeof REF_PROBLEMS | null => (v === "kind" || v === "big" || v === "empty" ? v : null);

/**
 * The film's style, kept or cleared from the Rules lens (src/film-style.ts).
 * Free: it changes what the next scene is made to, and makes nothing.
 */
app.post("/p/:id/film/style", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  await setStyle(c.env.DB, project.id, f.do === "clear" ? "" : typeof f.style === "string" ? f.style : "");
  return c.redirect(`/p/${project.id}/film?lens=rules#style-rule`, 303);
});

/**
 * A picture to go by, given or taken away (src/film-style.ts). Free: it
 * changes what the next scene is made to, and makes nothing. The page's
 * script sends the picture as the body; a form without one sends it as a
 * file. From the conversation it is said there too, with the offer to make
 * the scenes again with it in view.
 */
app.post("/p/:id/film/style/picture", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const type = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const scripted = !/^(multipart\/form-data|application\/x-www-form-urlencoded)$/.test(type), talk = c.req.query("from") === "talk";
  const rules = `/p/${project.id}/film?lens=rules`;
  const no = (why: keyof typeof REF_PROBLEMS) => (scripted ? c.json({ error: REF_PROBLEMS[why] }, why === "big" ? 413 : 415) : c.redirect(`${rules}&lookwhy=${why}#style-rule`, 303));
  let bytes: ArrayBuffer | null = null;
  if (scripted) {
    /* Said before the body is read when the browser says how big it is, and checked again on what arrived. */
    if (Number(c.req.header("content-length")) > REF_BYTES) return no("big");
    bytes = await c.req.arrayBuffer();
  } else {
    const form = await c.req.formData().catch(() => null);
    if (form?.get("do") === "clear") {
      await setRef(c.env.DB, project.id, "");
      return c.redirect(`${rules}#style-rule`, 303);
    }
    const file = form?.get("picture") as unknown;
    if (file instanceof Blob) bytes = file.size > REF_BYTES ? new ArrayBuffer(REF_BYTES + 1) : await file.arrayBuffer();
  }
  const why = refProblem(bytes);
  if (why || !bytes) return no(why ?? "kind");
  const mime = pictureKind(bytes)!, key = refKey(user.id, project.id, ulid(), mime);
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  await setRef(c.env.DB, project.id, key);
  let go = `${rules}#style-rule`;
  const plan = talk ? await getFilmPlan(c.env.DB, project.id) : null;
  if (plan) {
    const now = await filmNow(c.env.DB, project.id, plan), a = refGiven(now.film, await sceneRoom(c.env, user.id, now.scenes));
    await addExchange(c.env.DB, project.id, { text: REF_SAID, scene: null, pinned: false }, { text: a.says, scene: null, offer: a.offer });
    go = talkBack(project.id, null);
  }
  return scripted ? c.json({ ok: true, go }) : c.redirect(go, 303);
});

/** An edit said under the film, done (src/film-edit-run.ts). `at` is the shot the player was on when it was said. */
const editSay = (c: Ctx, userId: string, project: { id: string; title: string | null }, at: unknown) => async (said: string, how: "rule" | "read") =>
  editFilm(c.env.DB, { userId, project, said, at: typeof at === "string" ? at : null, ...(how === "rule" ? { quick: true } : { ask: askEdit(await accountEnv(c.env, userId), userId), measured: (now) => standing(now.film, shotsNow(now), now.abouts).findings.map((f) => `${f.name}: ${f.text} ${f.items.slice(0, 6).map((i) => i.label).join("; ")}`), before: (await filmTalk(c.env.DB, project.id)).slice(-4).map((x) => `${x.who === "you" ? "They" : "You"}: ${x.text.slice(0, 300)}`) }) });

app.post("/p/:id/film/talk", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody();
  const now = await filmNow(c.env.DB, project.id, plan);
  const out = await sayToFilm(
    c.env.DB,
    project.id,
    { film: now.film, stills: (sec) => photoOn(now.clips, sec), targetS: plan.targetS, ceilingUsd: DEFAULT_BUDGET.maxSpendUsd, busy: now.busy, wide: now.wide, gen: await genRoom(c.env, user, project.id, now), ask: (q) => askFilm(c.env, user.id, now.film, now.finds, q), route: (t, sc) => routeFilm(c.env, user.id, now.film, t, sc), scenes: await sceneRoom(c.env, user.id, now.scenes), edit: editSay(c, user.id, project, f.at) },
    typeof f.text === "string" ? f.text : "",
    typeof f.scope === "string" && f.scope ? f.scope : null,
  );
  return c.redirect(out.go ? talkHref(project.id, out.go) : talkBack(project.id, out.scope), 303);
});

/**
 * An offer answered: yes opens what it offered, Not now leaves the film as
 * it was. Either way the offer settles to the canvas's line and is never
 * offered again (src/film-talk-store.ts, settleOffer).
 */
/**
 * THE FILM'S CONVERSATION, ANSWERED AS IT'S WRITTEN (src/talk-stream.ts).
 * The page's script posts here instead of /film/talk. What the conversation
 * catches — a rule, a direction, a question about the footage — goes the way
 * it always has, and the page is told where to go. What it doesn't catch is
 * answered in words, streamed as the model writes them, then kept in the
 * conversation with what was said (a remark kept as a note, as before).
 */
app.post("/p/:id/film/chat", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.json({ go: `/p/${project.id}/film` });
  const f = await c.req.parseBody();
  const now = await filmNow(c.env.DB, project.id, plan);
  const out = await sayToFilm(
    c.env.DB,
    project.id,
    { film: now.film, stills: (sec) => photoOn(now.clips, sec), targetS: plan.targetS, ceilingUsd: DEFAULT_BUDGET.maxSpendUsd, busy: now.busy, wide: now.wide, gen: await genRoom(c.env, user, project.id, now), ask: (q) => askFilm(c.env, user.id, now.film, now.finds, q), route: (t, sc) => routeFilm(c.env, user.id, now.film, t, sc), scenes: await sceneRoom(c.env, user.id, now.scenes), edit: editSay(c, user.id, project, f.at), defer: true },
    typeof f.text === "string" ? f.text : "",
    typeof f.scope === "string" && f.scope ? f.scope : null,
  );
  if (!out.chat) return c.json({ go: out.go ? talkHref(project.id, out.go) : talkBack(project.id, out.scope) });
  const chat = out.chat;
  const stood = filmStands(now.film);
  const system = filmChatSystem({ title: project.title, claim: plan.claim, film: now.film, made: stood.made, shots: stood.shots });
  const turns = chatTurns(await filmTalk(c.env.DB, project.id), chat.text);
  const env = await accountEnv(c.env, user.id);
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const w = writable.getWriter();
  const enc = new TextEncoder();
  const run = (async () => {
    let said = "";
    try {
      const { pieces } = await streamText(env, system, turns);
      for await (const t of pieces) {
        said += t;
        await w.write(enc.encode(sse({ t })));
      }
    } catch (e) {
      console.log(`[chat] ${project.id}: ${e instanceof Error ? e.message : String(e)}`);
      if (!said) await w.write(enc.encode(sse({ error: "The conversation couldn’t answer just now. Say it again in a moment." })));
    }
    /* Kept as the conversation is kept: what was said, and the reply as far as it got. Nothing kept when nothing came. */
    if (said.trim()) await addExchange(c.env.DB, project.id, { text: chat.text, scene: chat.about, pinned: chat.pin }, { text: said.trim(), scene: chat.about, offer: null });
    /* Which model answered, when it wasn't Claude: shown under the reply, not kept with it. */
    if (said.trim() && answeredOpen(env)) await w.write(enc.encode(sse({ note: OPEN_SAYS })));
    await w.write(enc.encode(sse({ done: true })));
    await w.close();
  })();
  c.executionCtx.waitUntil(run);
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" } });
});

app.post("/p/:id/film/talk/:mid/:answer", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const out = await answerOffer(c.env.DB, project.id, c.req.param("mid") ?? "", c.req.param("answer") === "yes");
  if (!out) return c.redirect(talkBack(project.id, null), 303);
  if (out.scene) {
    await remakeScenes(c, user.id, project.id, out.scene.sections, out.scene.note);
    return c.redirect(`/p/${project.id}/film${out.scene.sections.length === 1 ? `?scene=${encodeURIComponent(out.scene.sections[0])}` : ""}`, 303);
  }
  if (out.direction) {
    /* GO: send the crew for what in the plan is still waiting, and keep the
       direction with the ids of what it sent, so its list can say where it's
       up to (src/film-direction-store.ts). */
    const plan = await getFilmPlan(c.env.DB, project.id);
    if (plan) {
      const now = await filmNow(c.env.DB, project.id, plan);
      /* The shots it asked to have generated become generated shots by their own rules first, then go with the drawings. */
      await goDirection(c.env.DB, project.id, out.direction.talkId, out.direction.plan, now.film, now.busy, async (scout, draw, gen, genLook) =>
        sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, scout, [...draw, ...(gen.length ? await generateShots(c.env.DB, project.id, plan, gen, Date.now(), genLook) : [])]),
      );
    }
    return c.redirect(talkBack(project.id, out.scope), 303);
  }
  return c.redirect(out.go ? talkHref(project.id, out.go) : talkBack(project.id, out.scope), 303);
});

/**
 * A film-wide rule switched from the Rules lens (src/film-wide.ts). The form
 * says where the rule should stand; a rule the film doesn't have is no rule.
 */
app.post("/p/:id/film/style/from", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  if (typeof f.was === "string") { await stylePutBack(c.env.DB, project.id, f.was); return c.redirect(`/p/${project.id}/film?lens=rules`, 303); }
  const from = typeof f.from === "string" && f.from !== project.id ? await getProject(c.env.DB, f.from, user.id) : null;
  if (!from) return c.notFound();
  const was = await styleFrom(c.env.DB, project.id, from.id);
  return c.redirect(`/p/${project.id}/film?lens=rules&took=${from.id}${was ? `&was=${encodeURIComponent(was)}` : ""}#style-from`, 303);
});
/** The videos whose style this one can take, and what it has just taken (src/film-style-from.ts). */
async function styleFromData(db: D1Database, userId: string, projectId: string, took?: string, was?: string): Promise<{ films: Array<{ id: string; title: string }>; took?: { title: string; names: string[]; was: string } }> {
  const films = (await listFilms(db, userId)).filter((x) => x.id !== projectId && !x.sample).map((x) => ({ id: x.id, title: x.title || "Untitled video" })), from = films.find((x) => x.id === took);
  return { films, ...(from ? { took: { title: from.title, names: namesOf(was ?? ""), was: was ?? "" } } : {}) };
}

app.post("/p/:id/film/wide/:rule", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const rule = c.req.param("rule");
  if (!isWideRule(rule)) return c.notFound();
  const f = await c.req.parseBody();
  await switchWide(c.env.DB, project.id, rule, f.on === "1");
  return c.redirect(`/p/${project.id}/film?lens=rules`, 303);
});

/**
 * What Aldershot recommends for one shot at the film's budget, and why
 * (src/film-budget.ts, `recFor`): from the shot as the plan first had it,
 * whether its line is marked as a claim, and — only where it bears on the
 * answer, a moment made to be felt in a film with a little to spend — what
 * a generated picture would take for this account right now.
 */
async function recOf(env: Env, user: { id: string; plan?: string | null }, projectId: string, now: Awaited<ReturnType<typeof filmNow>>, ref: BlockRef): Promise<{ way: RecWay; why: string } | undefined> {
  const planned = await getPlannedFilm(env.DB, projectId);
  const was = planned?.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!was) return undefined;
  const budget = await getBudget(env.DB, projectId);
  const mood = was.picture.kind === "sketch" && (was.sound.mode === "breathe" || was.sound.mode === "silence");
  const offer = budget === "little" && mood ? await pictureOffer(env, user.id, user.plan) : null;
  return recFor(was, budget, offer, claimsOf(now.film, now.rules).some((x) => x.ref.section === ref.section && x.ref.i === ref.i));
}

/** The card at the top of Rules (src/film-budget.ts): where the budget stands, the sum under it, and what one still costs here. */
async function moneyOf(env: Env, user: { id: string; plan?: string | null }, projectId: string, now: Awaited<ReturnType<typeof filmNow>>): Promise<BudgetCard | undefined> {
  const planned = await getPlannedFilm(env.DB, projectId);
  if (!planned) return undefined;
  const budget = await getBudget(env.DB, projectId), offer = await pictureOffer(env, user.id, user.plan);
  const claimed = new Set(claimsOf(now.film, now.rules).map((x) => `${x.ref.section}:${x.ref.i}`));
  return { budget, view: budgetView(now.film, planned, budget, offer, now.wide.strict, claimed), price: offer.can ? stillPrice(offer) : null };
}

/** What the pictures can cost, chosen on the card at the top of Rules. Anything that isn't one of the choices is no choice. */
app.post("/p/:id/film/budget", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  if (isBudget(f.budget)) await setBudget(c.env.DB, project.id, f.budget);
  return c.redirect(`/p/${project.id}/film?lens=rules#budget`, 303);
});

/**
 * How anything generated looks, chosen in the Rules lens (src/picture-look.ts):
 * one of the five, for pictures made from now on. Anything else is no look.
 */
app.post("/p/:id/film/look-rule", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  if (isLook(f.look)) await setLook(c.env.DB, project.id, f.look);
  return c.redirect(`/p/${project.id}/film?lens=rules#look-rule`, 303);
});

/** What the running count counts, or none (src/film-count.ts, decision 171). */
app.post("/p/:id/film/count", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), clear = f.do === "clear";
  if (clear || (typeof f.count === "string" && f.count.trim())) await setCount(c.env.DB, project.id, clear ? "" : String(f.count));
  return c.redirect(`/p/${project.id}/film?lens=rules#count`, 303);
});

/** The name in the corner (src/film-sign.ts, decision 228), here and, when it is asked for, on every new one (src/own-style.ts). */
app.post("/p/:id/film/sign", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), label = f.do === "clear" || typeof f.sign !== "string" ? "" : signLabel(f.sign);
  if (f.do === "clear" || label) await setSign(c.env.DB, project.id, label);
  if (label && f.all === "1") await keepOwn(c.env.DB, user.id, "sign", label, project.title || "Untitled video");
  return c.redirect(`/p/${project.id}/film?lens=rules#sign`, 303);
});

/** Which finish is over the film (src/film-finish.ts, decision 126). */
app.post("/p/:id/film/finish", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), wide = await getWide(c.env.DB, project.id);
  if (isFinish(f.finish)) {
    await setFinish(c.env.DB, project.id, f.finish, wide.finish ?? FINISH_DEFAULT);
    /* A finish is the house look's: choosing one with that off is asking for it. */
    if (!wide.house) await setWide(c.env.DB, project.id, "house", true);
  }
  return c.redirect(`/p/${project.id}/film?lens=rules#finish`, 303);
});

/** Hide a direction's list. It keeps working; nothing is deleted. */
app.post("/p/:id/film/direction/:did/clear", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  await clearDirection(c.env.DB, project.id, c.req.param("did") ?? "");
  const scene = c.req.query("scene") ?? null;
  return c.redirect(talkBack(project.id, scene), 303);
});

/**
 * LOOKING THROUGH WHAT CAME BACK (doc 22, row 9c). One shot at a time; the
 * walk-through's state is the address (src/film-look.ts). A project with no
 * film has nothing to look through and goes to its film page, which sends it
 * on to its cut.
 */
app.get("/p/:id/film/look", async (c) => {
  await ensureV2Schema(c.env.DB);
  readFilmAhead(c);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 302);
  const now = await filmNow(c.env.DB, project.id, plan);
  const rules = now.rules;
  /* Each field read by name, so what the links carry is visibly what this reads. */
  const state = readLook({ scene: c.req.query("scene"), skip: c.req.query("skip"), kept: c.req.query("kept"), again: c.req.query("again"), last: c.req.query("last") });
  /* Undo is offered for the last decision while it is still on. Switching it
     off puts the shot back in the queue, so the count goes back one too. */
  const last = state.last ? rules.find((r) => r.id === state.last && r.on && r.kind === "picture") : undefined;
  const undo = last
    ? { ruleId: String(last.id), state: { ...state, last: null, kept: state.kept - (last.status === "approved" ? 1 : 0), again: state.again - (last.status === "wanted" ? 1 : 0) } }
    : null;
  return c.html(
    page(
      { title: `Looking through — ${project.title}`, view: "room", screenLabel: "Look through", email: user.email },
      livePage(project.id, await liveOf(c.env.DB, project.id, now), renderLook({ projectId: project.id, film: now.film, state, undo, finds: now.finds, drawings: now.drawings, claimed: new Set(claimsOf(now.film, now.rules).map((x) => `${x.ref.section}:${x.ref.i}`)) })),
    ),
  );
});

/**
 * An answer: keep it, another, or skip. Keep and another are rules on the
 * film, so they can be switched off; skip only moves the walk-through on.
 * The shot must be one the walk-through would show right now, so a form left
 * open in another tab can't change a shot somebody has already decided.
 */
/**
 * SCENE BY SCENE (src/film-scenes.ts; doc 22, row 10): one scene at a time,
 * the strip of every scene, a card per shot with the one next thing, the
 * five steps. `?scene=` is the scene; without it, the first not finished.
 */
app.get("/p/:id/film/scenes", async (c) => {
  await ensureV2Schema(c.env.DB);
  readFilmAhead(c);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/cut`, 302);
  const now = await filmNow(c.env.DB, project.id, plan);
  const v = sceneView(now.film, c.req.query("scene") ?? null, { touched: touchedScenes(now), watched: now.watched, busy: now.busy, unbacked: unbackedNow(now), facts: now.wide.facts, gen: await sceneGen(c.env, user, project.id, now) });
  if (!v) return c.redirect(`/p/${project.id}/film`, 303);
  return c.html(
    page(
      { title: project.title, view: "room", screenLabel: "Scene by scene", email: user.email },
      livePage(project.id, await liveOf(c.env.DB, project.id, now), renderScenes({ projectId: project.id, title: project.title, v, ways: ((sec) => (sec ? pitchesFor(sec, photoOn(now.clips, sec)) : []))(now.film.sections.find((x) => x.id === v.scene.id)), today: await (async () => {
        /* Today, in the person's own day (Cloudflare's time zone for the request): what they did to the film. */
        const since = dayStart(Date.now(), (c.req.raw as { cf?: { timezone?: string } }).cf?.timezone);
        return todayCard(doneSince(now, await watchedSince(c.env.DB, project.id, since), since));
      })(), shots: shotsNow(now) })),
    ),
  );
});

/**
 * A card's Use it, and Find another or Draw it again: the walk-through's
 * keep and another (picture rules, approved or wanted), pressed from the
 * scene, and back to it. Only for a shot that is waiting for your eye.
 */
app.post("/p/:id/film/scenes", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody();
  const field = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = { section: field("section"), i: Number(field("block")) };
  const act = field("do");
  const now = await filmNow(c.env.DB, project.id, plan);
  const { film } = now;
  const sec = film.sections.find((s) => s.id === ref.section);
  const b = sec && Number.isInteger(ref.i) ? sec.blocks[ref.i] : undefined;
  /* GENERATE A DEPICTION: the drawing becomes a generated shot by its own rule and is sent, as a direction's Go sends one. Asked again of everything the card was shown under: still a drawing with nothing made and nobody out for it, a picture can be had for this account, and the film doesn't keep one off this shot. */
  if (sec && b && act === "generate" && b.picture.kind === "sketch" && pictureNeed(b) === "empty" && !now.busy.has(`${ref.section}:${ref.i}`)) {
    const room = await genRoom(c.env, user, project.id, now);
    if (room.offer.can && offerFits(room.offer, 1) && !room.off.has(`${ref.section}:${ref.i}`)) {
      const refs = await generateShots(c.env.DB, project.id, plan, [ref]);
      if (refs.length) await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, film, [], refs);
    }
  }
  if (sec && b && ["waiting", "coming"].includes(pictureNeed(b)) && (act === "use" || act === "another")) {
    const keep = act === "use";
    await addFilmRule(c.env.DB, project.id, { kind: "picture", section: ref.section, block: ref.i, status: keep ? "approved" : "wanted", text: `${keep ? "Keep the picture" : "Find another picture"} for shot ${ref.i + 1} of “${sec.title}”.` }, plan.acts.length);
    if (!keep) await drawAgain(c, user.id, project.id, plan, film, ref);
  }
  return c.redirect(`/p/${project.id}/film/scenes?scene=${encodeURIComponent(field("scene") || ref.section)}`, 303);
});

/**
 * DRAW ANOTHER, DRAWN (decision 194): Sketch is sent for it as it is pressed.
 * It used to leave the shot empty until somebody pressed Fill as well, and the
 * page said "not made yet" of something that had just been asked for. Only a
 * drawing: a find is Scout's to look for and a generated picture has a price,
 * and both are sent from Fill, which says what they take.
 */
async function drawAgain(c: Context<{ Bindings: Env }>, userId: string, projectId: string, plan: FilmPlan, film: ComputedFilm, ref: BlockRef): Promise<void> {
  if (film.sections.find((s) => s.id === ref.section)?.blocks[ref.i]?.picture.kind === "sketch") await sendCrew(c.env, c.executionCtx, userId, projectId, plan, film, [], [ref]);
}

/** What Scene by scene needs to offer a generated picture on a drawing (src/film-scenes.ts, `SceneGen`): the same room a direction is planned in, said the card's way. */
async function sceneGen(env: Env, user: { id: string; plan?: string | null }, projectId: string, now: Awaited<ReturnType<typeof filmNow>>): Promise<SceneGen> {
  const room = await genRoom(env, user, projectId, now);
  return { price: room.offer.can && offerFits(room.offer, 1) ? stillPrice(room.offer) : null, off: room.off, look: room.look ?? "drawn" };
}

/** Watch it through: the fifth step, kept, and the scene played from its start in the film's own player. */
app.post("/p/:id/film/scenes/watched", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody();
  const sid = typeof f.scene === "string" ? f.scene : "";
  const { film } = await filmNow(c.env.DB, project.id, plan);
  const sec = film.sections.find((s) => s.id === sid);
  if (!sec) return c.redirect(`/p/${project.id}/film/scenes`, 303);
  for (const s of f.all === "1" ? film.sections : [sec]) await markWatched(c.env.DB, project.id, s.id);
  return c.redirect(`/p/${project.id}/film?scene=${encodeURIComponent(sec.id)}&play=${sec.startS}#now`, 303);
});

app.post("/p/:id/film/look", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody();
  const field = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : undefined);
  const state = readLook({ scene: field("scene"), skip: field("skip"), kept: field("kept"), again: field("again") });
  const ref = { section: field("section") ?? "", i: Number(field("block")) };
  const act = field("do");
  const { film } = await filmNow(c.env.DB, project.id, plan);
  if (Number.isInteger(ref.i) && isWaiting(film, state, ref) && (act === "keep" || act === "again" || act === "skip")) {
    if (act === "skip") {
      state.skip = [...state.skip, skipKey(ref)];
      state.last = null;
    } else {
      const sec = film.sections.find((s) => s.id === ref.section)!;
      const keep = act === "keep";
      state.last = await addFilmRule(
        c.env.DB,
        project.id,
        {
          kind: "picture",
          section: ref.section,
          block: ref.i,
          status: keep ? "approved" : "wanted",
          text: `${keep ? "Keep the picture" : "Find another picture"} for shot ${ref.i + 1} of “${sec.title}”.`,
        },
        plan.acts.length,
      );
      if (keep) state.kept += 1;
      else {
        state.again += 1;
        await drawAgain(c, user.id, project.id, plan, film, ref);
      }
    }
  }
  return c.redirect(`/p/${project.id}/film/look${lookQuery(state)}`, 303);
});

/**
 * FILL: the plan and its price, then the press (doc 22, row 9c). Nothing is
 * spent by looking at this page.
 */
app.get("/p/:id/film/fill", async (c) => {
  await ensureV2Schema(c.env.DB);
  readFilmAhead(c);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 302);
  const now = await filmNow(c.env.DB, project.id, plan);
  const sceneId = c.req.query("scene") ?? null;
  const sec = sceneId ? now.film.sections.find((s) => s.id === sceneId) : undefined;
  const inScope = now.film.sections.filter((s) => !sec || s.id === sec.id);
  const busy = inScope.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).filter((x) => now.busy.has(`${x.s.id}:${x.i}`) && pictureNeed(x.b) === "empty").length;
  const fillPlan = planFill(now.film, sec?.id ?? null, now.busy);
  return c.html(
    page(
      { title: `Fill — ${project.title}`, view: "room", screenLabel: "Fill", email: user.email },
      livePage(project.id, await liveOf(c.env.DB, project.id, now), renderFill({
        projectId: project.id,
        scene: sec ? { id: sec.id, title: sec.title } : null,
        plan: fillPlan,
        busy,
        total: inScope.reduce((n, s) => n + s.blocks.length, 0),
        ceilingUsd: DEFAULT_BUDGET.maxSpendUsd,
        youtube: fillPlan.scout.length > 0 && (await canHunt(c.env, user)),
        /* The shots chosen to be generated: who would make them and the price, said before the press. */
        gen: fillPlan.gen.length || fillPlan.moods.length ? await pictureOffer(c.env, user.id, user.plan) : null,
        /* What the film's pictures may cost: which way for the moments made to be felt is the one recommended. */
        budget: await getBudget(c.env.DB, project.id),
      })),
    ),
  );
});

/**
 * What a direction needs to plan generated pictures (src/film-direction.ts,
 * `GenRoom`): what one would take for this account right now, the shots a
 * strict film keeps them off, and the lines marked as claims.
 */
async function genRoom(env: Env, user: { id: string; plan?: string | null }, projectId: string, now: Awaited<ReturnType<typeof filmNow>>): Promise<GenRoom> {
  const planned = now.wide.strict ? await getPlannedFilm(env.DB, projectId) : null;
  return {
    offer: await pictureOffer(env, user.id, user.plan),
    off: new Set(planned ? strictShots(planned, now.rules).keys() : []),
    claimed: new Set(claimsOf(now.film, now.rules).map((x) => `${x.ref.section}:${x.ref.i}`)),
    look: await getLook(env.DB, projectId),
    budget: await getBudget(env.DB, projectId),
  };
}


/**
 * The press. One Scout run for every real thing the plan says is still
 * empty and not already being looked for, with the shots written as his
 * beats so he looks for exactly those (src/film-crew.ts); and one drawing
 * job for every shot that is Sketch's, its rows written first so the shots
 * read as being drawn before the job has started (src/film-drawings.ts).
 */
app.post("/p/:id/film/fill", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const sceneId = c.req.query("scene") ?? null;
  const scene = sceneId && now.film.sections.some((s) => s.id === sceneId) ? sceneId : null;
  const fill = planFill(now.film, scene, now.busy);
  /* A shot the person chose to generate is sent when a picture can be made
     for this account right now — the page said who makes it and the price;
     when none can, it said why, and the shot is left as it is.
     The moments made to be felt are drawn, the canvas's free default,
     unless the sheet's one choice was "Generated stills" and that many
     pictures can be had — then each becomes a generated shot by its own
     rule, and is sent to be made (src/ui/pages/fill.ts). */
  const f = await c.req.parseBody().catch(() => ({}) as Record<string, unknown>);
  const offer = fill.gen.length || fill.moods.length ? await pictureOffer(c.env, user.id, user.plan) : null;
  const chosen = offer?.can ? fill.gen : [];
  const stills = f.moods === "still" && offer !== null && offerFits(offer, fill.moods.length + chosen.length) ? await generateMoods(c.env.DB, project.id, plan, fill.moods) : [];
  const isStill = new Set(stills.map((r) => `${r.section}:${r.i}`));
  const drawn = [...fill.draw, ...fill.moods.filter((r) => !isStill.has(`${r.section}:${r.i}`))];
  /* What he can look for with the person's own computer he does (src/film-hunt-send.ts); otherwise the archives and the news. */
  const his = (await canHunt(c.env, user)) ? await sendHunts(c.env, c.executionCtx, user.id, project.id, fill.scout).then(() => []) : fill.scout;
  await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, his, [...drawn, ...chosen, ...stills]);
  return c.redirect(`/p/${project.id}/film`, 303);
});

/**
 * SEND SCOUT FOR ONE SHOT, from the shot itself (decision 84). The press is
 * the whole of it: the most a run can cost is on the button (doc 18: shown
 * before Run), so there is no second page to press again on, and he goes for
 * this shot and no other. Refused, by going back with nothing started, for a
 * shot that isn't his to find or that he is already out for: the same plan
 * Fill's page draws decides it (src/film-needs.ts, planFill).
 */
app.post("/p/:id/film/shot/scout", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : "");
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const his = planFill(now.film, ref.section, now.busy).scout.filter((r) => r.section === ref.section && r.i === ref.i);
  if (his.length && f.where !== "wider" && (await canHunt(c.env, user))) await sendHunts(c.env, c.executionCtx, user.id, project.id, his);
  else if (his.length) await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, his, []);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#job`, 303);
});

/*
 * SEND SCOUT TO SOURCE A CLAIM (src/claim-scout.ts). One run for one line,
 * of its own kind, so what he finds is evidence for the claim box and never
 * the shot's picture. Refused, by going back with nothing started, for a
 * line that isn't an unbacked claim or that he is already out for.
 */
app.post("/p/:id/film/claim/scout", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const back = c.redirect(`/p/${project.id}/film?lens=argument`, 303);
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : "");
  if (!plan || !ref) return back;
  const now = await filmNow(c.env.DB, project.id, plan);
  const claim = claimsOf(now.film, now.rules).find((x) => x.ref.section === ref.section && x.ref.i === ref.i);
  const search = (await claimSearches(c.env.DB, project.id)).get(`${ref.section}:${ref.i}`);
  if (cantSend({ facts: now.wide.facts, isClaim: !!claim, backed: !!claim?.receipt, search })) return back;

  const runId = await createRun(c.env.DB, { projectId: project.id, trigger: "claim", brief: claim!.line });
  await writeBeats(c.env.DB, { runId, projectId: project.id, beats: [claimBeat(now.film, ref, claim!.line)] });
  const job = await createJob(c.env.DB, { user_id: user.id, type: "scout", ref_id: runId });
  await dispatch(c.env, c.executionCtx, { type: "scout", jobId: job.id, userId: user.id, runId, projectId: project.id, subject: plan.claim.split(/\s+/).slice(0, 4).join(" "), brief: claim!.line });
  return back;
});

/**
 * RECORD A LINE, from anywhere that isn't the film's own page: the film page,
 * with the recorder open on that line (src/ui/pages/film-record.ts). It was a
 * page of its own until decision 103, and every link to it still works.
 */
app.get("/p/:id/film/booth", (c) => {
  const line = c.req.query("line") ?? "", turn = ["1", "again"].includes(c.req.query("turn") ?? "") ? `&turn=${c.req.query("turn")}` : "";
  return c.redirect(`/p/${encodeURIComponent(c.req.param("id") ?? "")}/film?record=${encodeURIComponent(line)}${turn}`, 302);
});

/**
 * "HOW IT SITS IN THE CUT" in the booth, pressed on a line that has a filmed
 * take: the newest take of that line sits that way from now on, in the
 * player and the render. Nothing is recorded again.
 */
/** The words of a line, changed from the recorder. Only over the words that were on it: what another page has since made of it isn't written over. */
app.post("/p/:id/film/booth/words", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ ok: false }, 404);
  const f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), flat = (t: string): string => t.replace(/\s+/g, " ").trim(), ref = shotRef(text("line"));
  const here = ref ? plan.sections.find((s) => s.id === ref.section)?.blocks[ref.i] : undefined;
  if (!ref || !here || flat(here.sound.text) !== flat(text("was"))) return c.json({ ok: false, why: "This line was changed somewhere else since you opened this. Close it and press Record again." }, 409);
  return c.json({ ok: (await editShot(c.env.DB, project.id, plan, ref, { line: text("words") })) > 0 });
});
app.post("/p/:id/film/booth/layout", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody();
  const now = await filmNow(c.env.DB, project.id, plan);
  const ref = readLine(now.film, typeof f.line === "string" ? f.line : undefined);
  const layout = takeLayout(f.layout);
  if (ref && layout) await setTakeLayout(c.env.DB, project.id, ref, layout);
  return c.redirect(`/p/${project.id}/film/booth${ref ? `?line=${encodeURIComponent(`${ref.section}:${ref.i}`)}` : ""}`, 303);
});

/**
 * A CLIP OF THE PERSON'S OWN, PUT ON A SHOT (src/film-clips.ts): the file as
 * the browser sent it, stored, then its row. Only on a shot a clip can be
 * the picture of — one of you, or one from your archive — and only a video
 * of a size one request can carry. It isn't read and isn't charged as
 * footage: it is a picture that moves.
 */
app.post("/api/films/:id/clips", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.json({ error: "this project has no video" }, 404);
  const ref = shotRef(c.req.query("at"));
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = ref ? now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i] : undefined;
  if (!ref || !b) return c.json({ error: "that isn't one of this video's shots" }, 422);
  if (!CLIP_KINDS.includes(b.picture.kind)) return c.json({ error: "a clip goes on a shot of you, one from your archive, or one of footage from somewhere else" }, 422);
  const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  /* A photo is a clip that doesn't move (src/film-clips.ts): the same shots and the same rows, a much smaller file. */
  const photo = PHOTO_MIMES.includes(mime);
  if (!photo && !CLIP_MIMES.includes(mime)) return c.json({ error: "that isn't a video or a photo this can play: an MP4, a MOV or a WebM, or a JPEG, a PNG or a WebP" }, 415);
  const cap = photo ? PHOTO_MAX_BYTES : CLIP_MAX_BYTES;
  const over = photo ? "that photo is over 3 MB. Save a smaller copy of it and upload that." : "that file is over 95 MB. A longer video is footage to read: add it from the front door.";
  /* Said before the body is read when the browser says how big it is, and checked again on what arrived. */
  if (Number(c.req.header("content-length")) > cap) return c.json({ error: over }, 413);
  const bytes = await c.req.arrayBuffer();
  if (!bytes.byteLength) return c.json({ error: "the file was empty" }, 400);
  if (bytes.byteLength > cap) return c.json({ error: over }, 413);

  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "video/quicktime" ? "mov" : mime === "video/webm" ? "webm" : "mp4";
  const key = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.${ext}`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  const ms = Number(c.req.header("x-duration-ms"));
  const clipId = await addFilmClip(c.env.DB, { projectId: project.id, ref, key, mime, durMs: !photo && Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null });
  /* A shot told in somebody's own words is their footage talking: it is heard, as one the person's computer fetched is (src/home-fetch.ts). Silent, it would be a mouth moving over nothing. */
  if (!photo && b.sound.mode === "sync") await c.env.DB.prepare("UPDATE film_clips SET own_sound = 1 WHERE id = ?").bind(clipId).run();
  if (photo) await askFrames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, await filmNow(c.env.DB, project.id, plan)).catch(() => false);
  return c.json({ ok: true });
});

/**
 * A MOMENT FROM THE LIBRARY, PUT ON A SHOT (src/film-clips.ts). The moment
 * has to be the person's own and its video still there. The row names the
 * video and where the moment starts; the file it plays is the video's
 * editing copy when it has one, and the original when it hasn't. Nothing is
 * copied and nothing is read again.
 */
app.post("/p/:id/film/shot/clip/moment", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const back = `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`;
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!b || !CLIP_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const m = await c.env.DB
    .prepare("SELECT id, source_id, start_ms FROM v2_clips WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
    .bind(typeof f.moment === "string" ? f.moment : "", user.id)
    .first<{ id: string; source_id: string; start_ms: number }>();
  const src = m ? await getSource(c.env.DB, m.source_id, user.id) : null;
  if (!m || !src) return c.redirect(back, 303);
  const key = src.proxy_r2_key || src.r2_key;
  /* How much of the video is left from where the moment starts: the shot holds on the last frame past that. */
  const left = src.duration_s ? Math.max(0, Math.round(src.duration_s * 1000) - m.start_ms) : null;
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key, mime: "video/mp4", durMs: left, from: { sourceId: src.id, startMs: m.start_ms, note: `${src.title} · ${clipWhen(m.start_ms)}` } });
  return c.redirect(back, 303);
});

/** Take a shot's clip off it. The file and its row stay (invariant 6); the shot is what it was without one. */
app.post("/p/:id/film/shot/clip/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!ref) return c.redirect(`/p/${project.id}/film`, 303);
  /* One still of several, by its row (the strip on the shot's page), or everything on the shot. */
  if (typeof f.clip === "string" && f.clip) await dropFilmClip(c.env.DB, project.id, ref, f.clip);
  else await dropFilmClips(c.env.DB, project.id, ref);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});

/** "Find the face" on a photo (src/photo-frame.ts): looked at again, whatever part of it was shown. */
app.post("/p/:id/film/shot/clip/frame", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan), clip = now.clips.find((x) => x.id === f.clip && isPhoto(x));
  if (clip) await askFrames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now, clip.key);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});
/** Words to be found on a photo of a page, typed on its shot (src/page-words.ts). None takes them off. */
app.post("/p/:id/film/shot/clip/page", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const clip = (await filmNow(c.env.DB, project.id, plan)).clips.find((x) => x.id === f.clip && isPhoto(x));
  if (clip) {
    await setPageSay(c.env.DB, project.id, clip.key, f.do === "off" || typeof f.say !== "string" ? "" : f.say);
    await askPages(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, await filmNow(c.env.DB, project.id, plan), true);
  }
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});
/** The part of a photo somebody dragged into the frame, as their browser cut it out, and where it is in the photo. */
app.post("/api/films/:id/frame", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "not found" }, 404);
  const clip = (await filmNow(c.env.DB, project.id, plan)).clips.find((x) => x.id === c.req.query("clip") && isPhoto(x)), box = readFrame((c.req.query("box") ?? "").split(","));
  if (!clip || !box) return c.json({ error: "That photo isn’t on this shot any more." }, 422);
  if (Number(c.req.header("content-length")) > PHOTO_MAX_BYTES) return c.json({ error: "That part of the photo is too big to keep." }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength > PHOTO_MAX_BYTES) return c.json({ error: "That part of the photo is too big to keep." }, 413);
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return c.json({ error: "That didn’t come through as a picture. Try again." }, 415);
  const copy = copyKey(user.id, project.id);
  await c.env.MEDIA.put(copy, bytes, { httpMetadata: { contentType: "image/jpeg" } });
  await keepFrame(c.env.DB, project.id, clip.key, { copy, box, hand: true });
  return c.json({ ok: true });
});

/** "Earlier" and "Later" on one of a shot's stills (src/film-clips.ts, `moveStill`): the order a montage cuts through them, and which one is last, the picture the shot holds on. */
app.post("/p/:id/film/shot/clip/move", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!ref) return c.redirect(`/p/${project.id}/film`, 303);
  if (typeof f.clip === "string" && (f.to === "earlier" || f.to === "later")) await moveStill(c.env.DB, project.id, ref, f.clip, f.to);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#stills`, 303);
});

/** "Not a claim": a line To do said looks like a claim isn't one. Kept with the line's words, so a rewritten line is looked at again (src/film-claim-looks.ts). */
app.post("/p/:id/film/claim/no", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  /* The words are the film's, read here: the page isn't trusted to say what the line was. */
  const line = ref && plan ? (await filmNow(c.env.DB, project.id, plan)).film.sections.find((s) => s.id === ref.section)?.blocks[ref.i]?.sound.text : undefined;
  if (ref && line) await refuseClaim(c.env.DB, project.id, `${ref.section}:${ref.i}`, line);
  return c.redirect(`/p/${project.id}/film?lens=todo#maybe`, 303);
});

/**
 * "Use this picture" on a shot's search of NASA's library (src/stock-nasa.ts).
 * The item is asked for again by its id, so what is kept is what the library
 * says it is; its still is copied into the film's storage and put on the
 * shot as a photo, with its credit, where it was copied from and its terms
 * on the same row. A drawn or generated shot becomes a shot of something
 * real, which is what it now is. Anything that stops it is said on the page.
 */
app.post("/p/:id/film/shot/stock", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const b = (await filmNow(c.env.DB, project.id, plan)).film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const back = `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`;
  if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const got = await nasaFetch((u, init) => fetch(u, init), text("id"));
  if ("problem" in got) return c.redirect(`${back}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${got.problem}#stock`, 303);
  const key = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.${got.mime === "image/png" ? "png" : "jpg"}`;
  await c.env.MEDIA.put(key, got.bytes, { httpMetadata: { contentType: got.mime } });
  /* A drawing or a generated picture gives way to the real thing: the shot becomes one a file can be the picture of. */
  if (!CLIP_KINDS.includes(b.picture.kind)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.picture));
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key, mime: got.mime, durMs: null, stock: stockRow(got.picture) });
  return c.redirect(`${back}#clip`, 303);
});

/**
 * "Use this picture" under Wikimedia Commons (src/stock-commons.ts): asked for
 * again by its name, its terms read as they are now, and copied onto the shot
 * as a photo with who made it, its page and its licence beside it. Whose
 * picture it is and whether to use it are the person's press.
 */
app.post("/p/:id/film/shot/commons", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const b = (await filmNow(c.env.DB, project.id, plan)).film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const back = `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`;
  if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const got = await commonsFetch((u, init) => fetch(u, init), text("name"), PHOTO_MAX_BYTES);
  if ("problem" in got) return c.redirect(`${back}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${got.problem}#commons`, 303);
  const key = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.${got.mime === "image/png" ? "png" : "jpg"}`;
  await c.env.MEDIA.put(key, got.bytes, { httpMetadata: { contentType: got.mime } });
  if (!CLIP_KINDS.includes(b.picture.kind)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.picture));
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key, mime: got.mime, durMs: null, stock: commonsRow(got.picture) });
  return c.redirect(`${back}#clip`, 303);
});

/**
 * "Use this clip" (src/stock-nasa.ts): a video from NASA's library is copied
 * into the film and put on the shot as its clip. The largest MP4 the
 * library keeps for it that a shot's clip may be is passed to storage as it
 * arrives, at the length the library said it has; a copy that stops short
 * is not kept. From there it is a clip like one the person uploaded: it
 * isn't read, it plays from a start the person can move, and its own sound
 * is off until they say.
 */
app.post("/p/:id/film/shot/stock/video", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const back = `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`;
  if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const why = (problem: string) => c.redirect(`${back}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${problem}#stock`, 303);
  const got = await nasaVideo((u, init) => fetch(u, init), text("vid"));
  if ("problem" in got) return why(got.problem);
  const key = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.mp4`;
  try {
    /* Storage is told the length before the first byte, so a copy that stops short fails whole instead of being kept as a file that ends early. */
    const exact = new FixedLengthStream(got.size);
    const piped = got.body.pipeTo(exact.writable);
    await Promise.all([c.env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType: "video/mp4" } }), piped]);
  } catch {
    return why("away");
  }
  /* A drawn shot becomes one a file can be the picture of, called what the clip is called. A shot an earlier clip from the library named is renamed for this one; one the plan or the person described keeps its words. */
  const onIt = now.clips.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i).map((x) => x.note);
  if (!CLIP_KINDS.includes(b.picture.kind) || namedByStock(b.picture.what, onIt)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.picture));
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key, mime: "video/mp4", durMs: null, stock: stockRow(got.picture) });
  return c.redirect(`${back}&settle=1#clip`, 303);
});

/**
 * "Use this clip" under Film from the Internet Archive (src/stock-archive.ts):
 * the item is read again by its id, licence and all, and its largest MP4 a
 * shot's clip may be is copied into the film as it arrives, at the length the
 * Archive said, as NASA's video is. Then it is the shot's clip, with its
 * credit, page and licence beside it.
 */
/**
 * "Use this" under Pixabay (src/stock-pixabay.ts), on the person's own key:
 * read again by its id, then a photo is copied as NASA's still is and a
 * video as the Archive's clip is, with the credit, page and licence beside it.
 */
app.post("/p/:id/film/shot/pixabay", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const back = `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`;
  if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const why = (problem: string) => c.redirect(`${back}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${problem}#pixabay`, 303);
  const key = await serviceKey(c.env, user.id, "pixabay");
  if (!key) return why("pkey");
  const onIt = now.clips.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i).map((x) => x.note);
  if (text("pkind") === "video") {
    const got = await pixabayVideo((u, init) => fetch(u, init), key, text("pid"));
    if ("problem" in got) return why(got.problem);
    const file = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.mp4`;
    try {
      /* Storage is told the length before the first byte, so a copy that stops short fails whole. */
      const exact = new FixedLengthStream(got.size);
      const piped = got.body.pipeTo(exact.writable);
      await Promise.all([c.env.MEDIA.put(file, exact.readable, { httpMetadata: { contentType: "video/mp4" } }), piped]);
    } catch {
      return why("paway");
    }
    if (!CLIP_KINDS.includes(b.picture.kind) || namedByStock(b.picture.what, onIt)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.item));
    await addFilmClip(c.env.DB, { projectId: project.id, ref, key: file, mime: "video/mp4", durMs: null, stock: pixabayRow(got.item) });
    return c.redirect(`${back}#clip`, 303);
  }
  const got = await pixabayPhoto((u, init) => fetch(u, init), key, text("pid"));
  if ("problem" in got) return why(got.problem);
  const file = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.${got.mime === "image/png" ? "png" : "jpg"}`;
  await c.env.MEDIA.put(file, got.bytes, { httpMetadata: { contentType: got.mime } });
  if (!CLIP_KINDS.includes(b.picture.kind)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.item));
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key: file, mime: got.mime, durMs: null, stock: pixabayRow(got.item) });
  return c.redirect(`${back}#clip`, 303);
});

/**
 * "Find its shots" (src/film-reels.ts): the whole film copied in and gone
 * through, for the shot it was asked from. The item is read again by its id
 * here, licence and all, so a film that can't be used says so at once; the
 * copying and the going through are the job's.
 */
const goThroughRhythm = async (c: Ctx, userId: string, projectId: string, id: string): Promise<void> => {
  const job = await createJob(c.env.DB, { user_id: userId, type: "rhythm", ref_id: id });
  await dispatch(c.env, c.executionCtx, { type: "film-rhythm", jobId: job.id, userId, projectId, id });
};
/**
 * A NAME KEPT OUT OF A FILM (src/film-names-store.ts, decision 166): the page,
 * a name given to it, and a yes or a no to each place it is found.
 */
/** Its clips by the place each looks to be (src/film-place.ts, decision 235). Looking is asked for and never done by opening the page. */
const placesStamp = (j: { id: string; state: string } | null, left: number): string => (j ? `${j.id}:${j.state}:${left}` : "");
/** The whole script read in one go (src/film-straight.ts, decision 241): the page, whether it has moved on, and the recording as it is sent. */
app.get("/p/:id/film/straight", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan), mine = yourLines(now.film), [job, last] = await Promise.all([straightGoing(c.env.DB, user.id, project.id), latestStraight(c.env.DB, user.id, project.id)]);
  return c.html(page({ title: project.title, view: "room", screenLabel: "Read it in one go", email: user.email }, `${liveMarkerAt(`/p/${project.id}/film/straight/stamp`, straightStamp(job, last), Boolean(job?.going))}${renderStraight({
    projectId: project.id, sections: now.film.sections.map((s) => ({ title: s.title, lines: mine.filter((l) => l.ref.section === s.id).map((l) => l.block.sound.text.trim()).filter(Boolean) })),
    going: job?.going ? { pct: job.pct, says: job.says } : null, failed: job?.error ?? null, done: last?.done ?? null,
  })}${liveScript()}`));
});
app.get("/p/:id/film/straight/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const [job, last] = await Promise.all([straightGoing(c.env.DB, user.id, project.id), latestStraight(c.env.DB, user.id, project.id)]);
  return c.json({ stamp: straightStamp(job, last), waiting: Boolean(job?.going) }, 200, { "cache-control": "no-store" });
});
app.put("/p/:id/film/straight", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "That video isn’t here any more." }, 404);
  const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase(), ext = straightExt(mime, c.req.query("name") ?? "");
  if (!ext) return c.json({ error: STRAIGHT_ODD }, 415);
  if (Number(c.req.header("content-length")) > STRAIGHT_MOST_BYTES) return c.json({ error: STRAIGHT_BIG }, 413);
  if ((await straightGoing(c.env.DB, user.id, project.id))?.going) return c.json({ error: "One is being listened to now. Wait for it, then send this one." }, 409);
  const id = ulid(), key = `u/${user.id}/films/${project.id}/straight-${id.toLowerCase()}.${ext}`;
  const bytes = await c.req.arrayBuffer();
  if (!bytes.byteLength) return c.json({ error: "The file was empty." }, 400);
  if (bytes.byteLength > STRAIGHT_MOST_BYTES) return c.json({ error: STRAIGHT_BIG }, 413);
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime || "application/octet-stream" } });
  await keepStraight(c.env.DB, { id, userId: user.id, projectId: project.id, key });
  await askStraight(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, id);
  return c.json({ go: `/p/${project.id}/film/straight` });
});

app.get("/p/:id/film/places", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan), on = clipsPlayed(now), have = await placeLooks(c.env.DB, user.id, on), looks = on.map((x) => have.get(lookKey(x))), all = places(looks), left = toLook(on, have).length, job = await placesGoing(c.env.DB, user.id, project.id), keep = Number(c.req.query("keep"));
  const shots = new Map(numbered(now).map((x) => [`${x.section}:${x.i}`, x])), nOf = (r: BlockRef): number => shots.get(`${r.section}:${r.i}`)?.n ?? 0;
  const tile = (x: OnShot): PlaceShot => { const at = `${x.ref.section}:${x.ref.i}`, s = shots.get(at); return { at, n: s?.n ?? 0, startS: s?.play?.startS ?? 0, src: `/media/${x.clip.key}`, fromS: x.clip.fromMs / 1000, photo: isPhoto(x.clip) }; };
  const still = sameStart(now, on, all);
  return c.html(page({ title: project.title, view: "room", screenLabel: "Places", email: user.email }, `${liveMarkerAt(`/p/${project.id}/film/places/stamp`, placesStamp(job, left), Boolean(job?.going))}${renderPlaces({
    projectId: project.id, of: new Set(on.map(lookKey)).size, left, going: Boolean(job?.going), failed: job?.state === "failed", places: all.map((p) => p.at.map((i) => tile(on[i]))), alike: twice(on, looks, nOf).slice(0, 12).map((g) => g.map((i) => tile(on[i]))),
    still: still.flatMap((r) => { const x = on.find((y) => y.ref.section === r.section && y.ref.i === 0); return x ? [tile(x)] : []; }), keep: (KEEPS as readonly number[]).includes(keep) ? keep : null, cut: c.req.query("cut") === "1",
  })}${liveScript()}`));
});
app.get("/p/:id/film/places/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.notFound();
  const job = await placesGoing(c.env.DB, user.id, project.id), on = clipsPlayed(await filmNow(c.env.DB, project.id, plan));
  return c.json({ stamp: placesStamp(job, toLook(on, await placeLooks(c.env.DB, user.id, on)).length), waiting: Boolean(job?.going) }, 200, { "cache-control": "no-store" });
});
app.post("/p/:id/film/places", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const here = `/p/${project.id}/film/places`, f = await c.req.parseBody();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  if (f.do === "cut") {
    const now = await filmNow(c.env.DB, project.id, plan), on = clipsPlayed(now), have = await placeLooks(c.env.DB, user.id, on);
    const n = await cutThere(c.env.DB, project.id, sameStart(now, on, places(on.map((x) => have.get(lookKey(x))))));
    return c.redirect(n ? `${here}?cut=1` : here, 303);
  }
  await askPlaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id);
  return c.redirect(here, 303);
});
/** How each of their lines was read, against how they usually read (src/film-delivery.ts, decision 261). */
async function deliveryFor(db: D1Database, projectId: string, now: FilmNow): Promise<{ told: Told[]; enough: boolean; left: number }> {
  const all = readings(now), shots = shotsNow(now), at = new Map(shots.map((s, k) => [`${s.section}:${s.shot - 1}`, { n: k + 1, startS: s.startS }]));
  const lines = now.film.sections.flatMap((s) => s.blocks.flatMap((b, i) => { const takes = all.get(`${s.id}:${i}`); return takes?.length && b.sound.mode === "vo" ? [{ at: `${s.id}:${i}`, line: b.sound.text, takes }] : []; }));
  const { told, enough } = tellAll(lines, await curvesOf(db, projectId)), play = (t: FilmTake): { src: string; from: number; to: number | null } => { const x = takeSpan(t); return { src: `/media/${t.r2Key}`, from: x?.from ?? 0, to: x?.to ?? null }; };
  return { enough, left: lines.reduce((n, l) => n + l.takes.slice(-3).filter((t) => !now.hows?.has(t.r2Key) || t.verdict === null).length, 0), told: told.map((t) => ({ at: t.at, line: t.line, notes: t.notes, n: at.get(t.at)?.n ?? 0, where: clockOf(at.get(t.at)?.startS ?? 0), ...play(t.take), takes: t.takes.map((x) => ({ n: x.n, says: x.says, ...play(x.take) })) })) };
}
app.get("/p/:id/film/delivery", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan), d = await deliveryFor(c.env.DB, project.id, now);
  if (d.left) await askSounds(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, soundsLeft(now, shotsNow(now))).catch(() => 0);
  return c.html(page({ title: project.title, view: "room", screenLabel: "How you read it", email: user.email }, `${liveMarkerAt(`/p/${project.id}/film/delivery/stamp`, String(d.left), d.left > 0)}${renderDelivery({ projectId: project.id, ...d })}`));
});
app.get("/p/:id/film/delivery/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ stamp: "gone", waiting: false }, 404);
  const d = await deliveryFor(c.env.DB, project.id, await filmNow(c.env.DB, project.id, plan));
  return c.json({ stamp: String(d.left), waiting: d.left > 0 }, 200, { "cache-control": "no-store" });
});
/** Talk back to a clip: it plays, they stop it and say something, and each is a line of theirs in it (src/film-backtalk.ts, decision 266). */
app.get("/p/:id/film/back", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const now = plan ? await filmNow(c.env.DB, project.id, plan) : null, job = await backGoing(c.env.DB, user.id, project.id), last = await latestBack(c.env.DB, user.id, project.id), asked = c.req.query("at") ?? "", shots = now ? shotsNow(now) : [];
  /* Put in, the clip is its first half, in the place it had. */
  const s = shots.find((x) => `${x.section}:${x.shot - 1}` === asked), b = now?.film.sections.find((x) => x.id === s?.section)?.blocks[(s?.shot ?? 1) - 1];
  if (!s?.clip?.sound || !b) return c.redirect(asked ? `/p/${project.id}/film/shot?at=${encodeURIComponent(asked)}` : `/p/${project.id}/film`, 303);
  const words = clipOf(now!.clips, { section: s.section, i: s.shot - 1 })?.words, mine = last?.at === asked;
  return c.html(page({ title: project.title, view: "room", screenLabel: BACK.head, email: user.email }, `${liveMarkerAt(`/p/${project.id}/film/back/stamp`, String(job?.going ?? false), Boolean(job?.going))}${renderBack({ projectId: project.id, at: asked, clip: { src: s.clip.src.split("#")[0]!, from: s.clip.fromS, to: s.clip.fromS + (s.heard?.to ?? s.dur), box: s.clip.view?.hold ? null : s.clip.view?.box ?? null }, quote: b.sound.mode === "sync" ? b.sound.under ?? b.sound.text : "", found: Boolean(words?.heard && !words.guess), going: Boolean(job?.going), failed: mine && !last?.done ? job?.error ?? null : null, done: mine && c.req.query("done") === "1" ? last?.done ?? null : null })}`));
});
app.get("/p/:id/film/back/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.json({ stamp: "gone", waiting: false }, 404);
  const job = await backGoing(c.env.DB, user.id, project.id);
  return c.json({ stamp: String(job?.going ?? false), waiting: Boolean(job?.going) }, 200, { "cache-control": "no-store" });
});
app.put("/p/:id/film/back", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "That video isn’t here any more." }, 404);
  const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase(), ext = straightExt(mime, ""), at = c.req.query("at") ?? "";
  let said: ReturnType<typeof remarksIn> = [];
  try { said = remarksIn(JSON.parse(c.req.header("x-said") ?? "[]")); } catch { /* nothing that can be read is nothing said */ }
  if (!ext) return c.json({ error: STRAIGHT_ODD }, 415);
  if (!said.length || !/^[\w-]+:\d+$/.test(at)) return c.json({ error: BACK.none }, 400);
  if (Number(c.req.header("content-length")) > STRAIGHT_MOST_BYTES) return c.json({ error: STRAIGHT_BIG }, 413);
  if ((await backGoing(c.env.DB, user.id, project.id))?.going) return c.json({ error: "One is being put in now. Wait for it, then send this one." }, 409);
  const bytes = await c.req.arrayBuffer(), id = ulid(), key = `u/${user.id}/films/${project.id}/back-${id.toLowerCase()}.${ext}`;
  if (!bytes.byteLength) return c.json({ error: BACK.none }, 400);
  if (bytes.byteLength > STRAIGHT_MOST_BYTES) return c.json({ error: STRAIGHT_BIG }, 413);
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  await keepBack(c.env.DB, { id, userId: user.id, projectId: project.id, at, key, said });
  await askBack(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, id);
  return c.json({ go: `/p/${project.id}/film/back?at=${encodeURIComponent(at)}&done=1` });
});
/** The thumbnail and the title, out of real frames of it (src/film-thumb.ts, decision 265). */
app.get("/p/:id/film/thumbnail", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const db = c.env.DB, shots = shotsNow(await filmNow(db, project.id, plan)), at = await seenLeft(db, user.id), here = new Set(shots.flatMap((s) => (s.clip ? [s.clip.src.replace(/^\/media\//, "").split("#")[0]!] : []))), eyes = eyesOn(c.env, user.id);
  /* Looked for only where there is something looked at: the words are read by the machine once, ever. */
  const found = at.done && here.size ? await Promise.all(LOOKS_FOR.map(async ([what, why]) => ({ why, finds: await findSeen(db, user.id, what, eyes, Date.now(), here).catch(() => []) }))) : [];
  return c.html(page({ title: project.title, view: "room", screenLabel: "Thumbnail and title", email: user.email }, renderThumb({ projectId: project.id, title: project.title || "", frames: framesOf(shots, found), titles: titlesFrom(shots), unseen: at.left.some((f) => here.has(f.key)), going: Boolean(await seenGoing(db, user.id)) })));
});
app.post("/p/:id/film/thumbnail", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  await askSeen(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id);
  return c.redirect(`/p/${project.id}/film/thumbnail`, 303);
});
/** Where people leave: its slow places before it is posted, and YouTube's own numbers after (src/film-left.ts, decision 264). */
async function leftPage(c: Ctx, bad = false): Promise<Response> {
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const all = await allLeft(c.env.DB, user.id), shots = shotsNow(await filmNow(c.env.DB, project.id, plan));
  return c.html(page({ title: project.title, view: "room", screenLabel: "Where people leave", email: user.email }, renderLeft({ projectId: project.id, slow: slowPlaces(shots), left: all.find((l) => l.projectId === project.id) ?? null, lessons: lessons(all), bad })), bad ? 400 : 200);
}
app.get("/p/:id/film/left", async (c) => { await ensureV2Schema(c.env.DB); return leftPage(c); });
app.post("/p/:id/film/left", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  if (!project || !plan) return c.notFound();
  const f = await c.req.parseBody(), file = f.file instanceof File && f.file.size && f.file.size < 2_000_000 ? await f.file.text() : "", here = `/p/${project.id}/film/left`;
  if (f.do === "drop") { await dropLeft(c.env.DB, project.id); return c.redirect(here, 303); }
  const curve = curveOf(file || (typeof f.text === "string" ? f.text.slice(0, 500_000) : ""));
  if (!curve || !(await keepLeft(c.env.DB, project.id, curve, shotsNow(await filmNow(c.env.DB, project.id, plan))))) return leftPage(c, true);
  return c.redirect(here, 303);
});
app.get("/p/:id/film/match", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan), used = usedClips(now), have = await posesKept(c.env.DB, user.id, used), left = toPose(used, have).length, job = await posesGoing(c.env.DB, user.id, project.id);
  const shots = new Map(numbered(now).map((x) => [`${x.section}:${x.i}`, x])), side = (u: Used, at: number, box: MatchSide["box"]): MatchSide => { const s = shots.get(`${u.ref.section}:${u.ref.i}`); return { n: s?.n ?? 0, src: `/media/${u.clip.key}`, at, box }; };
  const is = c.req.query("did"), did: MatchData["did"] = is === "cut" && c.req.query("back") ? { is, at: Number(c.req.query("at")) || 0, back: c.req.query("back")! } : is === "back" || is === "stale" ? { is } : null;
  return c.html(page({ title: project.title, view: "room", screenLabel: "Match cuts", email: user.email }, `${liveMarkerAt(`/p/${project.id}/film/match/stamp`, placesStamp(job, left), Boolean(job?.going))}${renderMatches({
    projectId: project.id, of: new Set(used.map((u) => u.clip.key)).size < 2 ? 0 : toPose(used, new Map()).length, left, going: Boolean(job?.going), failed: job?.state === "failed", did,
    matches: matches(used, have).map((m) => ({ id: matchId(m), near: m.near, a: side(m.a, m.ta, m.a.crop), b: side(m.b, m.tb, m.crop ?? m.b.crop) })),
  })}${liveScript()}`));
});
app.get("/p/:id/film/match/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.notFound();
  const job = await posesGoing(c.env.DB, user.id, project.id), used = usedClips(await filmNow(c.env.DB, project.id, plan));
  return c.json({ stamp: placesStamp(job, toPose(used, await posesKept(c.env.DB, user.id, used)).length), waiting: Boolean(job?.going) }, 200, { "cache-control": "no-store" });
});
app.post("/p/:id/film/match", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  const here = `/p/${project.id}/film/match`, f = await c.req.parseBody(), db = c.env.DB;
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  if (f.do === "cut") {
    /* Worked out again from the video as it is: what the page had may have moved since. */
    const now = await filmNow(db, project.id, plan), used = usedClips(now), m = matches(used, await posesKept(db, user.id, used)).find((x) => matchId(x) === String(f.match));
    if (!m || !(await cutOnMatch(db, project.id, project.title || "Untitled", m))) return c.redirect(`${here}?did=stale`, 303);
    const after = await filmNow(db, project.id, (await getFilmPlan(db, project.id))!), s = shotsNow(after).find((x) => x.section === m.a.ref.section && x.shot - 1 === m.a.ref.i), at = s ? s.startS + (m.near && m.a.of === 1 ? s.dur : m.a.secs * (m.near ? 1 : 0.5)) : 0;
    return c.redirect(`${here}?did=cut&at=${at.toFixed(1)}&back=${encodeURIComponent((await scriptsBefore(db, project.id))[0]?.id ?? "")}`, 303);
  }
  if (f.do === "undo") return c.redirect(`${here}?did=${(await scriptsBefore(db, project.id))[0]?.id === String(f.back) && (await putBack(db, project.id, String(f.back))) ? "back" : "stale"}`, 303);
  await askPoses(db, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id);
  return c.redirect(here, 303);
});
app.get("/p/:id/film/names", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  const plan = project && (await getFilmPlan(c.env.DB, project.id));
  if (!project || !plan) return c.notFound();
  const now = await filmNow(c.env.DB, project.id, plan), out = now.names ?? { names: [], hits: [], looks: [] }, left = namesToLook(now, out);
  if (left.length) await askNames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  return c.html(page({ title: project.title, view: "room", screenLabel: "Names", email: user.email }, renderNames({
    projectId: project.id, names: out.names, rows: nameRows(now), written: namesWritten(shotsNow(now), out.names), left: left.length, of: namesToLook(now, { names: out.names, looks: [] }).length,
    failed: new Set(out.looks.filter((l) => l.error).map((l) => l.key)).size, problem: c.req.query("why") ?? null, asked: (c.req.query("name") ?? "").slice(0, 200),
  })));
});
app.post("/p/:id/film/names", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project || !(await getFilmPlan(c.env.DB, project.id))) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), here = `/p/${project.id}/film/names`, say = text("say");
  if (text("do") === "answer") return c.json({ kept: await answerNames(c.env.DB, project.id, text("ids").split(",").filter(Boolean).slice(0, 5000), say === "yes" || say === "no" ? say : null) });
  if (text("do") === "drop") await dropName(c.env.DB, project.id, text("name"));
  else if (text("do") === "again") await namesAgain(c.env.DB, project.id);
  else {
    const got = await addName(c.env.DB, project.id, text("name"));
    if ("problem" in got) return c.redirect(`${here}?why=${got.problem}`, 303);
  }
  return c.redirect(here, 303);
});
/**
 * FIND THE ORIGINALS (src/film-original-store.ts, decision 173): whose own
 * videos the clips should come from, each clip looked for in them, and one
 * put in the film.
 */
const originalsNow = async (db: D1Database, projectId: string) => {
  const plan = await getFilmPlan(db, projectId), now = plan ? await filmNow(db, projectId, plan) : null;
  return now ? { clips: clipsIn(now, shotsNow(now)), ...(await Promise.all([originalsOf(db, projectId), ownChannels(db, projectId), aboutsFor(db, projectId)]).then(([rows, own, abouts]) => ({ rows, own, abouts }))) } : null;
};
app.get("/p/:id/film/originals", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), got = project && (await originalsNow(c.env.DB, project.id));
  if (!project || !got) return c.notFound();
  const st = mayFetch(user) ? await fetcherStatus(c.env.DB, user.id) : null;
  return c.html(page({ title: project.title, view: "room", screenLabel: "Originals", email: user.email }, renderOriginals({
    projectId: project.id, own: got.own, channels: channelsIn(got.clips, got.abouts), abouts: got.abouts, computer: !st?.on ? "none" : online(st.seenAt) ? "on" : "away", problem: c.req.query("why") ?? null,
    clips: got.clips.map((clip) => ({ clip, row: rowFor(got.rows, clip), own: isOwn(got.abouts.get(clip.video), got.own) })),
  })));
});
app.post("/p/:id/film/originals", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), db = c.env.DB, got = project && (await originalsNow(db, project.id));
  if (!project || !got) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : "").trim().slice(0, 300), here = `/p/${project.id}/film/originals`;
  switch (text("do")) {
    case "own": {
      const added = await addOwnChannel(db, project.id, text("channel"), got.abouts);
      return c.redirect("problem" in added ? `${here}?why=${added.problem}` : here, 303);
    }
    case "drop": await dropOwnChannel(db, project.id, text("page")); break;
    case "look": {
      if (!got.own.length || !mayFetch(user) || !(await fetcherStatus(db, user.id)).on) break;
      const one = text("clip"), some = got.clips.filter((x) => (one ? `${x.video}:${x.from}` === one : isOwn(got.abouts.get(x.video), got.own) !== true && [undefined, "failed"].includes(rowFor(got.rows, x)?.state)));
      /* One clip is somebody waiting for it. A film's worth goes after the clips films are waiting for. */
      await goAfterOriginals(c, user.id, project.id, await askOriginals(db, user.id, project.id, some, !one));
      break;
    }
    case "use": await useOriginal(db, project, text("id"), Math.max(0, Math.min(9, Math.floor(Number(text("k")) || 0)))); break;
  }
  return c.redirect(here, 303);
});
/** The job that takes these as far as they will go with what is here. */
async function goAfterOriginals(c: Ctx, userId: string, projectId: string, ids: string[]): Promise<void> {
  if (!ids.length) return;
  const job = await createJob(c.env.DB, { user_id: userId, type: "original", ref_id: projectId });
  await dispatch(c.env, c.executionCtx, { type: "film-original", jobId: job.id, userId, projectId, ids });
}
/**
 * CUT IT LIKE THIS ONE (src/film-rhythm-store.ts, decision 146): the page, a
 * video given to it by its link or as a file, and what of it is put on the
 * film.
 */
app.get("/p/:id/film/rhythm", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  const plan = project && (await getFilmPlan(c.env.DB, project.id));
  if (!project || !plan) return c.notFound();
  const db = c.env.DB, [now, rows, computer] = await Promise.all([filmNow(db, project.id, plan), rhythmsOf(db, project.id), mayFetch(user) ? fetcherStatus(db, user.id) : null]);
  const one = rows.find((r) => r.id === c.req.query("id")) ?? rows[0] ?? null, film = watchFilm(now);
  const fetching = one && !one.key && !one.rhythm ? await jobForShot(db, project.id, { section: rhythmSection(one.id), i: 0 }) : null, going = one ? await jobNow(db, "rhythm", one.id) : null;
  const at = one ? rhythmNow(one, fetching) : null, taken = one?.rhythm ? takeOn(film, one.rhythm, now.wide?.room ?? "usual") : null;
  return c.html(page({ title: project.title, view: "room", screenLabel: "Rhythm", email: user.email }, renderRhythm({
    projectId: project.id, computer: Boolean(computer?.on), problem: c.req.query("why") ?? null, url: (c.req.query("url") ?? "").slice(0, 500), film, one, at, step: going?.running ? going.step : null, taken,
    refs: taken ? taken.stays.map((s) => film.shots[s.n - 1].k) : [], others: rows.filter((r) => r.id !== one?.id && r.rhythm),
  })));
});
app.post("/p/:id/film/rhythm", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project || !(await getFilmPlan(c.env.DB, project.id))) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), here = `/p/${project.id}/film/rhythm`;
  if (text("use")) return c.redirect((await putRhythm(c.env.DB, project, text("use"))) ? `/p/${project.id}/film?watch=1` : `${here}?id=${encodeURIComponent(text("use"))}`, 303);
  if (text("again")) {
    if ((await rhythmAgain(c.env.DB, project.id, text("again"))) === "go") await goThroughRhythm(c, user.id, project.id, text("again"));
    return c.redirect(`${here}?id=${encodeURIComponent(text("again"))}`, 303);
  }
  const asked = await askRhythm(c.env.DB, user.id, project.id, text("url"), mayFetch(user) && (await fetcherStatus(c.env.DB, user.id)).on);
  if ("problem" in asked) return c.redirect(`${here}?why=${asked.problem}`, 303);
  if (asked.go) await goThroughRhythm(c, user.id, project.id, asked.id);
  return c.redirect(`${here}?id=${asked.id}`, 303);
});
app.put("/p/:id/film/rhythm/file", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project || !(await getFilmPlan(c.env.DB, project.id))) return c.json({ error: "that video isn't here any more" }, 404);
  const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!CLIP_MIMES.includes(mime)) return c.json({ error: "That isn’t a video this can read: an MP4, a MOV or a WebM." }, 415);
  if (Number(c.req.header("content-length")) > CLIP_MAX_BYTES) return c.json({ error: RHYTHM_BIG }, 413);
  const bytes = await c.req.arrayBuffer();
  if (!bytes.byteLength) return c.json({ error: "The file was empty." }, 400);
  if (bytes.byteLength > CLIP_MAX_BYTES) return c.json({ error: RHYTHM_BIG }, 413);
  const id = ulid(), key = `u/${user.id}/films/${project.id}/rhythm/${id}.mp4`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  await keepRhythmFile(c.env.DB, user.id, project.id, id, c.req.query("name") ?? "", key);
  await goThroughRhythm(c, user.id, project.id, id);
  return c.json({ go: `/p/${project.id}/film/rhythm?id=${id}` });
});
/** An edge pulled on the Timeline, or one put back (src/film-edge.ts, decision 147). */
app.post("/p/:id/film/edge", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const b = (await c.req.json().catch(() => null)) as { at?: unknown; pull?: unknown; find?: unknown; put?: unknown } | null, pull = readPull(b?.pull), text = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= PART_MAX;
  if (!shotRef(typeof b?.at === "string" ? b.at : undefined) || !(pull || (text(b!.find) && text(b!.put)))) return c.json({ error: "that isn't an edge of a shot" }, 400);
  return c.json(await pullEdge(c.env.DB, project, b!.at as string, pull ? { pull } : { find: b!.find as string, put: b!.put as string }, shotsNow));
});
/** How its captions look (src/film-captions.ts), from the Style page. */
app.post("/p/:id/film/caps", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  if (isCapsLook(f.caps)) await setCaps(c.env.DB, project.id, f.caps);
  return c.redirect(`/p/${project.id}/film?lens=rules#caps`, 303);
});
/** How much room the film leaves after each line (src/film-pace.ts), from Rules. */
app.post("/p/:id/film/room", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  if (isRoom(f.room)) await setRoom(c.env.DB, project.id, f.room);
  return c.redirect(`/p/${project.id}/film?lens=rules#room`, 303);
});

app.post("/p/:id/film/reel", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!ref || !(await getFilmPlan(c.env.DB, project.id))) return c.redirect(`/p/${project.id}/film`, 303);
  const at = encodeURIComponent(`${ref.section}:${ref.i}`);
  const why = (problem: string) => c.redirect(`/p/${project.id}/film/shot?at=${at}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${problem}#archive`, 303);
  const got = await archiveItem((u, init) => fetch(u, init), text("aid"), REEL_MAX_BYTES);
  if ("problem" in got) return why(got.problem === "abig" ? "ahuge" : got.problem);
  const room = await checkStorage(c.env.DB, user.id, user.plan, got.size);
  if (!room.ok) return why("aroom");
  const reel = await askReel(c.env.DB, user.id, project.id, got.item);
  if (reel.send) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "shots", ref_id: reel.id });
    await dispatch(c.env, c.executionCtx, { type: "film-reel", jobId: job.id, userId: user.id, projectId: project.id, id: reel.id });
  }
  return c.redirect(`/p/${project.id}/film/reel?id=${reel.id}&at=${at}`, 303);
});

/**
 * REAL VOICES (src/film-voices.ts): the page where a recording of somebody
 * who was there is found, listened to, and one line of it put on a shot in
 * place of the shot's own. Every press comes back to this page or the shot's.
 */
async function voicesAt(c: Context<{ Bindings: Env }>, atText: string) {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  const plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  const ref = shotRef(atText);
  if (!project || !plan || !ref) return null;
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  /* Only a shot with a line: music and silence have nothing for a voice to take the place of. */
  if (!b || !ownLine(b)) return null;
  const at = `${ref.section}:${ref.i}`;
  return { user, project, plan, ref, now, b, at, page: `/p/${project.id}/film/voices?at=${encodeURIComponent(at)}` };
}
const voiceWhy = (why: string | undefined): string | null => (why && Object.hasOwn(VOICE_USE_WHY, why) ? VOICE_USE_WHY[why]! : null);
const VOICE_USE_WHY: Record<string, string> = {
  machine: "The line couldn’t be cut from the recording, so nothing on the shot changed. Try again in a minute.",
  updating: "The render machine is being updated, so the line wasn’t cut and nothing on the shot changed. Try again in half an hour.",
  gone: "That line isn’t in the recording any more, so nothing on the shot changed.",
  room: "There isn’t room left in your storage for a recording. Delete something first.",
};

app.get("/p/:id/film/voices", async (c) => {
  const v = await voicesAt(c, c.req.query("at") ?? "");
  if (!v) return c.redirect(`/p/${c.req.param("id")}/film`, 303);
  const asked = (c.req.query("q") ?? "").trim().slice(0, VOICE_Q_MAX);
  /* With nothing asked, the box starts with what the film is about. */
  const q = asked || tellingWords(v.project.title || v.plan.claim).slice(0, 2).join(" ").toLowerCase();
  const voiced = v.now.takes.filter((t) => t.voice);
  const open = c.req.query("v") ? await filmVoice(c.env.DB, v.project.id, c.req.query("v")!) : null;
  return c.html(
    page(
      { title: v.project.title, view: "room", screenLabel: "Real voices", email: v.user.email },
      renderVoices({
        projectId: v.project.id, at: v.at, line: v.b.sound.text, shows: v.b.picture.what, q, search: asked ? await voiceSearch(c.env.DB, v.project.id, asked) : null, scout: open ? [] : await scoutVoices(c.env.DB, v.project.id), voices: await filmVoices(c.env.DB, v.project.id), open,
        step: open ? (await jobNow(c.env.DB, "voice", open.id)).step : null, why: voiceWhy(c.req.query("why")),
        runs: wouldRun(v.now.film, new Set(voiced.map((t) => `${t.ref.section}:${t.ref.i}`)), v.ref), used: new Set(voiced.map((t) => `${t.voice!.voiceId}:${t.voice!.from}`)),
      }),
    ),
  );
});

app.post("/p/:id/film/voices", async (c) => {
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const v = await voicesAt(c, text("at"));
  if (!v) return c.redirect(`/p/${c.req.param("id")}/film`, 303);
  const q = text("q").replace(/\s+/g, " ").trim().slice(0, VOICE_Q_MAX);
  if (!q) return c.redirect(v.page, 303);
  const ask = await askSearch(c.env.DB, v.project.id, q);
  if (ask.send) {
    const job = await createJob(c.env.DB, { user_id: v.user.id, type: "voice-search", ref_id: ask.id });
    await dispatch(c.env, c.executionCtx, { type: "film-voice-search", jobId: job.id, userId: v.user.id, projectId: v.project.id, id: ask.id });
  }
  return c.redirect(`${v.page}&q=${encodeURIComponent(q)}`, 303);
});

/** "Listen to it": copied in and written down, in a job. Whether it can be used is read from its record there, not from what the page sent. */
app.post("/p/:id/film/voices/listen", async (c) => {
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const v = await voicesAt(c, text("at"));
  if (!v) return c.redirect(`/p/${c.req.param("id")}/film`, 303);
  const item = text("item");
  if (!isLocId(item)) return c.redirect(v.page, 303);
  if (!(await checkStorage(c.env.DB, v.user.id, v.user.plan, 60 * 1024 * 1024)).ok) return c.redirect(`${v.page}&why=room`, 303);
  const ask = await askVoice(c.env.DB, v.user.id, v.project.id, { id: item, title: text("title").slice(0, 180) || item, url: `https://www.loc.gov/item/${item}/` });
  if (ask.send) {
    const job = await createJob(c.env.DB, { user_id: v.user.id, type: "voice", ref_id: ask.id });
    await dispatch(c.env, c.executionCtx, { type: "film-voice", jobId: job.id, userId: v.user.id, projectId: v.project.id, id: ask.id });
  }
  return c.redirect(`${v.page}&v=${ask.id}`, 303);
});

app.post("/p/:id/film/voices/name", async (c) => {
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const v = await voicesAt(c, text("at"));
  if (!v) return c.redirect(`/p/${c.req.param("id")}/film`, 303);
  await nameVoice(c.env.DB, v.project.id, text("v"), text("who"));
  return c.redirect(`${v.page}&v=${encodeURIComponent(text("v"))}`, 303);
});

/** "Use this line": cut from the recording on the render machine, kept, and put on the shot. Nothing on the shot changes unless the cut was made. */
app.post("/p/:id/film/voices/use", async (c) => {
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const v = await voicesAt(c, text("at"));
  if (!v) return c.redirect(`/p/${c.req.param("id")}/film`, 303);
  const rec = await filmVoice(c.env.DB, v.project.id, text("v"));
  if (!rec?.words) return c.redirect(v.page, 303);
  const back = (why: string) => c.redirect(`${v.page}&v=${rec.id}&why=${why}`, 303);
  if (!rec.key) return back("machine");
  const line = voiceLines(rec.words).find((l) => l.from === Number(text("from")));
  if (!line) return back("gone");
  const who = (text("who") || rec.who || "").replace(/\s+/g, " ").trim().slice(0, 80) || "Unnamed speaker";
  const says = text("says").replace(/\s+/g, " ").trim().slice(0, 600) || line.text;
  const at = cutOf(rec.words, line, rec.seconds ?? line.e + 1);
  const key = `u/${v.user.id}/films/${v.project.id}/voices/${rec.id}-${line.from}-${line.to}.m4a`;
  try {
    /* The same line used twice is the file already cut. */
    if (!(await c.env.MEDIA.head(key))) {
      const cut = await cutVoice(c.env, `voice-${rec.id}`, rec.key, at);
      await c.env.MEDIA.put(key, cut.bytes, { httpMetadata: { contentType: "audio/mp4" } });
      /* Cut, but not the way it was meant to be: said where the owner reads what went wrong, so it isn't a quiet second best. */
      if (cut.note) await keepError(c.env.DB, { where: "film voice, a line cut without its whole clean-up", message: cut.note.replace(/https?:\/\/\S+/g, "<address>"), userId: v.user.id });
    }
  } catch (e) {
    const because = e instanceof Error ? e.message : String(e);
    await keepError(c.env.DB, { where: "film voice, cutting a line", message: because.replace(/https?:\/\/\S+/g, "<address>"), userId: v.user.id });
    return back(e instanceof OldMachine ? "updating" : "machine");
  }
  await voiceOnShot(c.env.DB, v.project.id, v.plan, v.ref, { key, ms: Math.round((at.to - at.from) * 1000), voice: { voiceId: rec.id, from: line.from, to: line.to, who, sub: voiceSub(rec), credit: voiceCredit({ who, made: rec.made }), url: rec.url, licence: rec.licence, says } });
  return c.redirect(`/p/${v.project.id}/film/shot?at=${encodeURIComponent(v.at)}#voice`, 303);
});

app.post("/p/:id/film/voices/off", async (c) => {
  const f = await c.req.parseBody();
  const v = await voicesAt(c, typeof f.at === "string" ? f.at : "");
  if (!v) return c.redirect(`/p/${c.req.param("id")}/film`, 303);
  await voiceOffShot(c.env.DB, v.project.id, v.ref, v.plan.acts.length);
  return c.redirect(`/p/${v.project.id}/film/shot?at=${encodeURIComponent(v.at)}#voice`, 303);
});

/** An old film's shots, for one of the film's. */
app.get("/p/:id/film/reel", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const ref = shotRef(c.req.query("at"));
  const reel = await filmReel(c.env.DB, project.id, c.req.query("id") ?? "");
  if (!plan || !ref || !reel) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!b) return c.redirect(`/p/${project.id}/film`, 303);
  const on = now.clips.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i);
  const job = await jobNow(c.env.DB, "shots", reel.id), looking = await jobNow(c.env.DB, "see", reel.id);
  const key = await ownKey(c.env, user.id), sees = readSeen(reel.sees ?? null), all = judgeShots(reel.shots ?? []);
  const said = b.sound.text.trim(), lines = reelLines(now.film).map((l) => ({ at: l.at, said: l.said, picks: picksFor(sees, l.at, l.said)?.length ?? null }));
  return c.html(
    page(
      { title: project.title, view: "room", screenLabel: "Shots", email: user.email },
      renderReel({ projectId: project.id, at: `${ref.section}:${ref.i}`, shotS: b.dur, shotName: stockWords(b.picture.what), reel, step: job.running ? job.step : null, used: new Set(on.filter((x) => x.key === reel.key && x.tillMs).map((x) => x.tillMs as number)), onShot: CLIP_KINDS.includes(b.picture.kind) ? on.length : 0,
        see: { can: Boolean(key && !key.unreadable), running: looking.running, step: looking.step, stopped: looking.running ? null : looking.failed, cents: seeCents(all.filter((s) => s.still && !sees.seen[String(s.from)]).length, all.length), use: { line: toUse(now, reel, `${ref.section}:${ref.i}`)[0]?.from.length ?? 0, film: toUse(now, reel, null).length }, seen: sees.seen, usd: sees.usd, picks: picksFor(sees, `${ref.section}:${ref.i}`, said), lines, said } }),
    ),
  );
});

/** "Look at every shot": what each shows and which suit each line (src/film-reel-see.ts). On their own Claude key, so not without one; and once at a time. */
app.post("/p/:id/film/reel/see", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const reel = await filmReel(c.env.DB, project.id, text("reel")), ref = shotRef(text("at"));
  if (!reel?.shots || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const key = await ownKey(c.env, user.id);
  if (key && !key.unreadable && !(await jobNow(c.env.DB, "see", reel.id)).running) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "see", ref_id: reel.id });
    await dispatch(c.env, c.executionCtx, { type: "film-reel-see", jobId: job.id, userId: user.id, projectId: project.id, id: reel.id });
  }
  return c.redirect(`/p/${project.id}/film/reel?id=${reel.id}&at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`, 303);
});

/** One shot's still, out of the film's one file of them. */
app.get("/p/:id/film/reel/:reel/still", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await currentUser(c.env, c.req.header("cookie"));
  const project = user ? await getProject(c.env.DB, c.req.param("id") ?? "", user.id) : null;
  const reel = project ? await filmReel(c.env.DB, project.id, c.req.param("reel") ?? "") : null;
  const still = reel?.shots?.find((s) => s.from === Number(c.req.query("from")))?.still;
  if (!reel?.stillsKey || !still) return c.notFound();
  const got = await c.env.MEDIA.get(reel.stillsKey, { range: { offset: still[0], length: still[1] } });
  if (!got) return c.notFound();
  return new Response(got.body, { headers: { "content-type": "image/jpeg", "content-length": String(still[1]), "cache-control": "private, max-age=31536000, immutable" } });
});

/** "Use this shot": one shot of an old film, put on the film's shot as a clip that starts at the best of it and stops where it stops. The file is the one already here. */
app.post("/p/:id/film/reel/use", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  const reel = await filmReel(c.env.DB, project.id, text("reel"));
  if (!plan || !ref || !reel?.key) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const shot = judgeShots(reel.shots ?? []).find((s) => s.from === Number(text("from")));
  const back = `/p/${project.id}/film/reel?id=${reel.id}&at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`;
  if (!b || !shot || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const onIt = now.clips.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i);
  const till = Math.round(shot.to * 1000);
  /* Pressed twice, it is on the shot once. */
  if (CLIP_KINDS.includes(b.picture.kind) && onIt.some((x) => x.key === reel.key && x.tillMs === till)) return c.redirect(back, 303);
  if (!CLIP_KINDS.includes(b.picture.kind) || namedByStock(b.picture.what, onIt.map((x) => x.note))) await editShot(c.env.DB, project.id, plan, ref, stockEdit({ id: reel.itemId, title: reel.title, year: null, credit: reel.credit, thumb: "", page: reel.url }));
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key: reel.key, mime: "video/mp4", durMs: till, startMs: Math.round(reelStart(shot, b.dur) * 1000), reelId: reel.id, stock: { credit: reel.credit, url: reel.url, licence: reel.licence, note: `Internet Archive · ${reel.title}` } });
  /* Back where they were in the list, not at the top of it. */
  return c.redirect(`${back}#shot-${shot.n}`, 303);
});

/** "Use these shots", for a line, or for every line with nothing on it yet (src/film-reel-use.ts). Back on the page for a line; on the film's storyboard for all of them. */
app.post("/p/:id/film/reel/picked", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const plan = await getFilmPlan(c.env.DB, project.id), reel = await filmReel(c.env.DB, project.id, text("reel")), ref = shotRef(text("at"));
  if (!plan || !reel || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const at = `${ref.section}:${ref.i}`, all = text("all") === "1";
  await usePicks(c.env.DB, project.id, plan, await filmNow(c.env.DB, project.id, plan), reel, all ? null : at);
  return c.redirect(all ? `/p/${project.id}/film` : `/p/${project.id}/film/reel?id=${reel.id}&at=${encodeURIComponent(at)}`, 303);
});

app.post("/p/:id/film/shot/archive", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const back = `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`;
  if (!b || !STOCK_KINDS.includes(b.picture.kind)) return c.redirect(back, 303);
  const why = (problem: string) => c.redirect(`${back}&stock=${encodeURIComponent(text("stock").slice(0, STOCK_Q_MAX))}&stockwhy=${problem}#archive`, 303);
  const got = await archiveVideo((u, init) => fetch(u, init), text("aid"));
  if ("problem" in got) return why(got.problem);
  const key = `u/${user.id}/films/${project.id}/clips/${ref.section}-${ref.i}-${Date.now()}.mp4`;
  try {
    /* Storage is told the length before the first byte, so a copy that stops short fails whole. */
    const exact = new FixedLengthStream(got.size);
    const piped = got.body.pipeTo(exact.writable);
    await Promise.all([c.env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType: "video/mp4" } }), piped]);
  } catch {
    return why("aaway");
  }
  const onIt = now.clips.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i).map((x) => x.note);
  if (!CLIP_KINDS.includes(b.picture.kind) || namedByStock(b.picture.what, onIt)) await editShot(c.env.DB, project.id, plan, ref, stockEdit(got.item));
  await addFilmClip(c.env.DB, { projectId: project.id, ref, key, mime: "video/mp4", durMs: null, stock: archiveRow(got.item) });
  return c.redirect(`${back}&settle=1#clip`, 303);
});

/*
 * THE HOME DOWNLOADER'S DOORS (src/home-fetch.ts). The program on the
 * person's computer has no cookie: these routes sit outside the login, and
 * the key is the only way in. A key is a person's; what it reaches is that
 * person's jobs and nothing else. While the downloader is the owner's alone
 * (mayFetch), a key whose person isn't the owner any more is refused too.
 */
async function fetcherFor(c: Ctx, given: string | null | undefined) {
  await ensureV2Schema(c.env.DB);
  const userId = await fetcherUser(c.env.DB, given);
  if (!userId) return null;
  const user = await getUserById(c.env.DB, userId);
  return user && mayFetch(user) ? user : null;
}
const PS1 = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" };

app.get("/fetcher/agent.ps1", (c) => c.body(agentPs1(new URL(c.req.url).origin), 200, PS1));
app.get("/fetcher/uninstall.ps1", (c) => c.body(UNINSTALL_PS1, 200, PS1));
app.get("/fetcher/install.ps1", async (c) => {
  const key = c.req.query("t") ?? "";
  if (!(await fetcherFor(c, key))) return c.text("That key isn't one. Make a new one in Settings.", 403);
  return c.body(installPs1(new URL(c.req.url).origin, key), 200, PS1);
});
/**
 * THE ONE PROGRAM FOR BOTH SITES (src/home-one.ts, decision 174): what is
 * waiting, everything due for one video, not now, and still at it. Its files
 * come in by the same routes as the older program's, below.
 */
app.get("/fetcher/one/agent.ps1", (c) => c.body(onePs1(new URL(c.req.url).origin), 200, PS1));
app.get("/fetcher/one/uninstall.ps1", (c) => c.body(ONE_UNINSTALL_PS1, 200, PS1));
/* With no key in it, it uses the ones already on the computer, so there is nothing in the line to keep to oneself. */
app.get("/fetcher/one/install.ps1", async (c) => {
  const key = c.req.query("t") ?? null;
  if (key !== null && !(await fetcherFor(c, key))) return c.text("Write-Host 'That key does not work any more. Make a new one in Settings and paste its line.'", 200, PS1);
  return c.body(oneInstallPs1(new URL(c.req.url).origin, key), 200, PS1);
});
app.post("/fetcher/:ask{work|claim|back|alive}", async (c, next) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const db = c.env.DB, ask = c.req.param("ask"), b = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return c.json({ ok: false }, 400);
  switch (ask) {
    case "work": {
      const program = typeof b.program === "string" ? b.program : "", got = await workFor(db, user.id, { program, started: b.started === true, youtube: b.youtube !== false, pace: readPace(b.pace), off: b.off === true, not: notNow(b.not) });
      await hearTrouble(db, user.id, b.trouble);
      /* An older one of itself updates first, and is shown nothing to start on. */
      const rules = await downloaderSaid(db, user.id, b.now);
      /* Paused, it is shown nothing to start on, whatever it makes of being told. */
      return c.json({ ok: true, agent: ONE_VERSION, jobs: program === ONE_VERSION && !rules.paused ? got.jobs : [], pace: got.pace, rules });
    }
    case "claim": {
      const id = typeof b.id === "string" && JOB_ID.test(b.id) ? b.id : undefined, url = typeof b.url === "string" ? b.url.slice(0, 2000) : undefined;
      return id || url ? c.json({ ok: true, jobs: await claimFor(db, user.id, { ...(id ? { id } : { url }), not: notNow(b.not) }) }) : c.json({ ok: false }, 400);
    }
    case "back":
      await backFor(db, user.id, idsIn(b.ids));
      return c.json({ ok: true });
    default:
      /* The older program says it another way, with the one clip it has. */
      if (!Array.isArray(b.ids)) return next();
      await aliveFor(db, user.id, idsIn(b.ids));
      return c.json({ ok: true, rules: await downloaderSaid(db, user.id, b.now) });
  }
});
app.get("/fetcher/next", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  /* The one program is running: this one is left there and given nothing, so the two never ask YouTube at once. */
  if (await oneRuns(c.env.DB, user.id)) return c.json({ agent: AGENT_VERSION });
  const v = c.req.query("v") ?? "";
  /* An older program updates itself before it does anything else, so it is told that and given nothing: a job handed to it would sit claimed until it was taken back. */
  if (v !== AGENT_VERSION) {
    await c.env.DB.prepare("UPDATE home_fetchers SET seen_at = ?, version = ? WHERE user_id = ?").bind(Date.now(), v.slice(0, 20), user.id).run();
    return c.json({ agent: AGENT_VERSION });
  }
  /* Something to look up comes before a download: it takes seconds, and Scout is waiting on it (src/home-look.ts). */
  /* Just started: whatever the one before it had in hand is nobody's now. */
  const fresh = c.req.query("new") === "1", look = await claimLook(c.env.DB, user.id, Date.now(), fresh);
  const job = await claimNext(c.env.DB, user.id, v, Date.now(), Boolean(look), fresh);
  return c.json({ agent: AGENT_VERSION, ...(look ? lookForAgent(look, HUNT.results) : job ? jobForAgent(job) : {}) });
});
/** It is still there, and still at the clip it names: said every half minute while it downloads, when it asks for nothing (decision 158). */
app.post("/fetcher/alive", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const { id } = (await c.req.json().catch(() => ({}))) as { id?: unknown };
  if (id !== undefined && (typeof id !== "string" || !JOB_ID.test(id))) return c.json({ ok: false }, 404);
  return c.json({ ok: await stillThere(c.env.DB, user.id, id ?? null) });
});
/** What the computer found out for Scout, or that it couldn't: read, kept, and his next step started (src/film-hunt-run.ts). */
app.post("/fetcher/look/:id/:fail{fail}?", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const id = c.req.param("id");
  if (!JOB_ID.test(id)) return c.json({ ok: false, line: "No such look." }, 404);
  if (Number(c.req.header("content-length") ?? 0) > LOOK_MAX_BYTES) return c.json({ ok: await failLook(c.env.DB, user.id, id, "Too long to read") !== null });
  const body = await c.req.text();
  let why: string | null = null;
  if (c.req.param("fail")) { try { why = String((JSON.parse(body) as { error?: unknown }).error ?? ""); } catch { why = ""; } }
  const ask = (await c.env.DB.prepare("SELECT ask FROM home_looks WHERE id = ? AND user_id = ? AND kind = 'words'").bind(id, user.id).first<{ ask: string }>())?.ask ?? null;
  const hunt = why !== null ? await failLook(c.env.DB, user.id, id, why) : await answerLook(c.env.DB, user.id, id, body);
  if (hunt) {
    for (const w of await originalsWaiting(c.env.DB, user.id, hunt, ask)) await goAfterOriginals(c, user.id, w.project, w.ids);
    const h = await c.env.DB.prepare("SELECT project_id FROM film_hunts WHERE id = ? AND user_id = ?").bind(hunt, user.id).first<{ project_id: string }>();
    if (h && (await looksDone(c.env.DB, hunt))) {
      const job = await createJob(c.env.DB, { user_id: user.id, type: "hunt", ref_id: h.project_id });
      await dispatch(c.env, c.executionCtx, { type: "film-hunt", jobId: job.id, userId: user.id, projectId: h.project_id, id: hunt, starting: false });
    }
  }
  return c.json({ ok: hunt !== null });
});
/** One sheet of a video's own small pictures (src/see-video.ts), for a look this computer has in hand. */
app.put("/fetcher/look/:id/sheet/:n{[0-9]{1,4}}", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const id = c.req.param("id"), n = Number(c.req.param("n"));
  const mine = JOB_ID.test(id) && n <= SHEET_AT_MOST ? await c.env.DB.prepare("SELECT 1 AS x FROM home_looks WHERE id = ? AND user_id = ? AND kind = 'frames' AND status = 'claimed'").bind(id, user.id).first() : null;
  if (!mine || Number(c.req.header("content-length") ?? 0) > SHEET_MOST_BYTES) return c.json({ ok: false }, mine ? 413 : 404);
  const body = await c.req.arrayBuffer();
  if (!body.byteLength || body.byteLength > SHEET_MOST_BYTES) return c.json({ ok: false }, 413);
  await c.env.MEDIA.put(sheetKey(user.id, id, n), body, { httpMetadata: { contentType: "image/jpeg" } });
  return c.json({ ok: true });
});
/** The same for a video whose words were read, before the look is answered: its page was read for them too. */
app.post("/fetcher/look/:id/about", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const id = c.req.param("id"), look = JOB_ID.test(id) ? await c.env.DB.prepare("SELECT ask FROM home_looks WHERE id = ? AND user_id = ? AND kind = 'words' AND status = 'claimed'").bind(id, user.id).first<{ ask: string }>() : null, about = readAbout(await c.req.json().catch(() => null));
  if (!look || !about) return c.json({ ok: false }, look ? 400 : 404);
  await keepAbout(c.env.DB, user.id, watchUrl(look.ask), about);
  return c.json({ ok: true });
});
/** Whose the video is and when it was put up, as its page said when a clip of it was fetched (src/video-about.ts). */
app.post("/fetcher/:id/about", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const id = c.req.param("id"), url = JOB_ID.test(id) ? await urlOfJob(c.env.DB, user.id, id) : null, about = readAbout(await c.req.json().catch(() => null));
  if (!url || !about) return c.json({ ok: false }, url ? 400 : 404);
  await keepAbout(c.env.DB, user.id, url, about);
  return c.json({ ok: true });
});
app.post("/fetcher/:id/:step{begin|finish|fail}", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const id = c.req.param("id");
  if (!JOB_ID.test(id)) return c.json({ ok: false, line: "No such job." }, 404);
  const body = (await c.req.json().catch(() => ({}))) as { error?: unknown; seconds?: unknown; parts?: unknown };
  const step = c.req.param("step");
  if (step === "fail") return c.json({ ok: await failFetch(c.env.DB, user.id, id, typeof body.error === "string" ? body.error : "") });
  if (step === "begin") {
    const r = await beginUpload(c.env.DB, c.env.MEDIA, user.id, id);
    return c.json(r, r.ok ? 200 : 409);
  }
  const done = await finishUpload(c.env.DB, c.env.MEDIA, user.id, id, { seconds: Number(body.seconds), parts: Number(body.parts) });
  if (!done.ok) return c.json(done, 409);
  const j = done.job;
  /* A cut's mission: the file is footage in the library, read like an upload, and the match-back says whether the mission's words are in it (src/scout-match.ts).
     A read (decision 54) goes the same way, and its find is checked against the words once they are read (verifyReads, src/ingest.ts). */
  if (j.mission_id || j.ledger_id) {
    const sourceId = await fetchedSource(c.env.DB, j);
    if (!sourceId) return c.json({ ok: false, line: "The file was kept, and couldn't be added to your footage." }, 500);
    const job = await createJob(c.env.DB, { user_id: user.id, type: "transcribe", ref_id: sourceId });
    await dispatch(c.env, c.executionCtx, { type: "transcribe", jobId: job.id, userId: user.id, sourceId, plan: user.plan });
    return c.json({ ok: true, line: `${done.line} Added to your footage and being read.` });
  }
  /* A piece of material (src/material.ts): the piece reads its file off the job, so there is nothing to put anywhere. */
  /* A video a film is to be cut like: measured, and gone (src/film-rhythm-store.ts). */
  if (isRhythmJob(j.section)) {
    const id = await rhythmArrived(c.env.DB, j);
    if (!id) { if (j.r2_key) await c.env.MEDIA.delete(j.r2_key).catch(() => undefined); return c.json({ ok: true, line: `${done.line} Nothing was waiting for it.` }); }
    await goThroughRhythm(c, user.id, j.project_id, id);
    return c.json({ ok: true, line: `${done.line} Being measured.` });
  }
  if (isMaterialJob(j.section)) return c.json({ ok: true, line: `${done.line} In your material.` });
  const { put, plan } = await putOnShot(c.env.DB, j);
  /* The file may hold what another shot is still in line for: it goes on that one too, before the computer asks for its next (src/home-arriving.ts). */
  if (put.onShot && plan) {
    const after = await filmNow(c.env.DB, j.project_id, plan);
    await tidyList(c.env.DB, j.project_id, wantedOf(after.film, after.finds, after.clips), after.clips, (r) => saysWhereItEnds(after.rules, r));
    await askWords(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, j.project_id, after).catch(() => false);
    await askFaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, j.project_id, after).catch(() => false);
    await askLight(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, j.project_id, after).catch(() => false);
    await askNames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, j.project_id, after).catch(() => false);
  }
  return c.json({ ok: true, line: `${done.line} ${put.why}` });
});
app.put("/fetcher/:id/part/:n{[0-9]{1,5}}", async (c) => {
  const user = await fetcherFor(c, c.req.header("authorization"));
  if (!user) return c.json({ error: "Not this key." }, 401);
  const id = c.req.param("id");
  if (!JOB_ID.test(id) || !c.req.raw.body) return c.json({ ok: false, line: "No such job." }, 404);
  const r = await putPart(c.env.DB, c.env.MEDIA, user.id, id, Number(c.req.param("n")), c.req.raw.body);
  return c.json(r, r.ok ? 200 : 409);
});

/** Settings, "Your computer": make a key (shown once, with the line to paste), or take it away. The owner's alone. */
/** "Agents" in Settings (src/agent.ts): make a key, shown once on the page this answers, or remove it. */
app.post("/settings/agent", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  if (f.do === "remove") {
    await dropAgentKey(c.env.DB, user.id);
    return c.redirect("/settings?agent=removed#agents", 303);
  }
  const key = await newAgentKey(c.env.DB, user.id);
  return c.html(surface("settings", "Settings", "Agents — Aldershot", agentKeyPage(key, new URL(c.req.url).origin), user.email));
});

/*
 * THE AGENT'S DOORS (src/agent.ts). No cookie: the key is the only way in, and
 * it reaches its person's things and nothing else. Every answer is read-only
 * and kept by nobody between requests.
 */
async function agentFor(c: Ctx): Promise<{ userId: string } | Response> {
  await ensureV2Schema(c.env.DB);
  const userId = await agentUser(c.env.DB, c.req.header("authorization"));
  return userId ? { userId } : c.json({ error: "A key from Settings → Agents, as Authorization: Bearer <key>." }, 401, { "www-authenticate": "Bearer", "cache-control": "no-store" });
}
const agentJson = (c: Ctx, body: unknown, status = 200) => c.json(body, status as 200, { "cache-control": "no-store" });

app.get("/agent/v1", async (c) => {
  const who = await agentFor(c);
  if (who instanceof Response) return who;
  return agentJson(c, {
    says: "Read-only tools over your own library and cuts. Nothing here edits, downloads or publishes.",
    tools: [
      { name: "search_moments", get: "/agent/v1/moments?q=<words>", says: "Your moments for some words, found by meaning and by words, each with its quote, its video and where it is. No scores." },
      { name: "list_cuts", get: "/agent/v1/cuts", says: "Your cuts, newest first, with their ids." },
      { name: "explain_cut", get: "/agent/v1/cuts/<id>/explain", says: "A cut's rules, each with what it did to the footage, and what the cut runs." },
      { name: "get_receipts", get: "/agent/v1/cuts/<id>/receipts", says: "A cut's receipts, only as its published receipts page with its link. An unpublished page gives nothing." },
    ],
  });
});

app.get("/agent/v1/moments", async (c) => {
  const who = await agentFor(c);
  if (who instanceof Response) return who;
  const q = (c.req.query("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  return agentJson(c, momentsAnswer(q, await findMaterial(c.env, who.userId, q, AGENT_MOMENTS)));
});

app.get("/agent/v1/cuts", async (c) => {
  const who = await agentFor(c);
  if (who instanceof Response) return who;
  const { results } = await c.env.DB.prepare("SELECT id, title, created_at FROM v2_projects WHERE user_id = ? ORDER BY created_at DESC LIMIT 100").bind(who.userId).all<{ id: string; title: string | null; created_at: number }>();
  return agentJson(c, { cuts: (results ?? []).map((r) => ({ id: r.id, title: r.title || "Untitled" })) });
});

app.get("/agent/v1/cuts/:id/explain", async (c) => {
  const who = await agentFor(c);
  if (who instanceof Response) return who;
  const project = await getProject(c.env.DB, c.req.param("id"), who.userId);
  if (!project) return agentJson(c, { error: "No cut of yours by that id." }, 404);
  const stored = await loadRules(c.env.DB, project.id);
  if (!stored.length) return agentJson(c, { id: project.id, title: project.title || "Untitled", rules: [], says: "This cut is made from one video's transcript, not from rules: its lines are what it is." });
  const pool = await cutPool(c.env.DB, who.userId, scopeOf(project), namedBy(stored));
  const { set } = await footageSetFor(c.env, who.userId, pool);
  const computed = compute(stored, { set });
  return agentJson(c, {
    id: project.id,
    title: project.title || "Untitled",
    runs: fmtSecs(computed.secs),
    rules: stored.filter((r) => !r.retired).map((r) => ({ says: r.text ?? r.kind, on: r.on, byHand: Boolean(r.hand), did: effectLine(stored, r, { set }) })),
  });
});

app.get("/agent/v1/cuts/:id/receipts", async (c) => {
  const who = await agentFor(c);
  if (who instanceof Response) return who;
  const project = await getProject(c.env.DB, c.req.param("id"), who.userId);
  if (!project) return agentJson(c, { error: "No cut of yours by that id." }, 404);
  const row = await c.env.DB.prepare("SELECT token FROM receipt_pages WHERE project_id = ? AND revoked_at IS NULL").bind(project.id).first<{ token: string }>();
  const page = row ? await publishedReceipt(c.env.DB, row.token) : null;
  return agentJson(c, receiptsAnswer(new URL(c.req.url).origin, row?.token ?? null, page));
});

app.post("/settings/fetcher", async (c) => {
  const user = await requireUser(c);
  if (!mayFetch(user)) return c.redirect("/settings", 303);
  const f = await c.req.parseBody();
  if (f.do === "remove") {
    await dropFetcher(c.env.DB, user.id);
    return c.redirect("/settings?fetcher=removed#computer", 303);
  }
  /* Whichever program is there takes the new key: the one for both sites, or the older one. */
  const one = Boolean((await fetcherStatus(c.env.DB, user.id)).one), key = await newFetcherKey(c.env.DB, user.id), site = new URL(c.req.url).origin;
  /* The line is shown on the page this answers, once, and never stored: the page after a reload doesn't have it. */
  return c.html(surface("settings", "Settings", "Your computer — Aldershot", fetcherKeyPage(one ? oneInstallLine(site, key) : installLine(site, key), one), user.email));
});

/** The downloader held back, or let go: how fast it may be, and whether it may at all (src/home-one.ts, decision 179). */
app.post("/settings/computer", async (c) => {
  const user = await requireUser(c);
  if (!mayFetch(user)) return c.redirect("/settings", 303);
  const f = await c.req.parseBody();
  await setRules(c.env.DB, user.id, { ...(isSpeed(f.speed) ? { speed: f.speed } : {}), ...(f.do === "pause" || f.do === "go" ? { paused: f.do === "pause" } : {}) });
  return c.redirect("/settings#computer", 303);
});

/**
 * A cut's missions on the home downloader's list, and where it is with each,
 * by the find's ledger id. Nothing for anyone without it.
 */
async function missionFetching(db: D1Database, user: { id: string; is_owner?: number }, projectId: string): Promise<Record<string, { line: string; failed: boolean }>> {
  if (!mayFetch(user)) return {};
  const st = await fetcherStatus(db, user.id);
  if (!st.on) return {};
  await queueMissions(db, user.id, projectId, await missionsWanted(db, projectId));
  const out: Record<string, { line: string; failed: boolean }> = {};
  for (const [ledgerId, j] of await jobsForMissions(db, projectId)) {
    const says = missionSays(j, st.seenAt);
    if (says) out[ledgerId] = says;
  }
  return out;
}

/** A ghost whose fetch failed, asked for again. */
app.post("/p/:id/cut/fetch", async (c) => {
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ledgerId = typeof f.find === "string" ? f.find : "";
  if (mayFetch(user) && ledgerId) await retryMission(c.env.DB, user.id, project.id, ledgerId);
  return c.redirect(`/p/${project.id}/cut?view=footage#f-${encodeURIComponent(ledgerId)}`, 303);
});

/** A shot whose fetch failed, asked for again. */
app.post("/p/:id/film/shot/fetch", async (c) => {
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!ref) return c.redirect(`/p/${project.id}/film`, 303);
  if (mayFetch(user)) await retryShot(c.env.DB, user.id, project.id, ref);
  return c.redirect(f.back === "film" ? `/p/${project.id}/film` : `/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#fetch`, 303);
});

/**
 * "Read them for claims" under To do's "Might be claims" (src/film-claim-read.ts):
 * the film's spoken lines that no pattern points at, nobody has decided
 * about and nobody has read are read once, by the classifying model, for
 * claims said in plain words. What it points at is listed for the person
 * to mark or dismiss; nothing is marked. Only while the film checks its
 * facts, which is the only time the list is shown.
 */
app.post("/p/:id/film/claims/read", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  if (!now.wide.facts) return c.redirect(`/p/${project.id}/film?lens=todo`, 303);
  const lines = spokenLines(now.film, now.rules, await claimRefusals(c.env.DB, project.id), await claimReads(c.env.DB, project.id));
  const done = await readClaims(c.env, user.id, project.id, lines);
  return c.redirect(`/p/${project.id}/film?lens=todo&claimsread=${doneParam(done)}#maybe`, 303);
});

/** "Save the recipe" on a cut's Rules (src/recipe.ts): this cut's rules, under the name typed. A name with nothing in it, or a cut with no rule that travels, saves nothing. */
app.post("/p/:id/rules/save", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const saved = await saveRecipe(c.env.DB, user.id, typeof f.name === "string" ? f.name : "", await loadRules(c.env.DB, project.id));
  return c.redirect(`/p/${project.id}/cut?view=rules${saved ? `&saved=${encodeURIComponent(saved.id)}` : ""}#save-recipe`, 303);
});

/** What Home says for each way a recipe can make no cut. */
const RECIPE_SAID: Record<string, string> = { attach: "Attach a video below first, then press the recipe.", none: NO_MOMENTS, nothing: NOTHING_KEPT, gone: "That recipe isn’t on your list any more." };

/**
 * A RECIPE, OPENED ON WHAT IS ATTACHED (src/recipe.ts). Home sends the ids
 * it has attached; each is the person's own video or it is dropped
 * (getSource asks with their id). One video names the cut after itself;
 * several name it after the recipe.
 */
app.post("/recipes/:rid/use", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const ids = [...new Set((typeof f.attach === "string" ? f.attach : "").split(",").map((x) => x.trim()).filter(Boolean))].slice(0, 24);
  const keep = ids.length ? `&attach=${ids.map(encodeURIComponent).join(",")}` : "";
  const back = (code: string) => c.redirect(`/?recipe=${code}${keep}#recipes`, 303);
  const recipe = await recipeOf(c.env.DB, user.id, c.req.param("rid") ?? "");
  if (!recipe) return back("gone");
  const sources = (await Promise.all(ids.map((id) => getSource(c.env.DB, id, user.id)))).filter((x): x is NonNullable<typeof x> => !!x);
  if (!sources.length) return back("attach");
  const made = await useRulesOn(c.env, { userId: user.id, kind: "cut", rules: recipe.rules, source: { id: sources[0].id, title: sources.length === 1 ? sources[0].title : recipe.name }, also: sources.slice(1).map((x) => x.id) });
  if ("error" in made) return back(made.error === NO_MOMENTS ? "none" : "nothing");
  await recordPass(c.env.DB, { projectId: made.projectId, sourceId: null, instruction: `Opened from the recipe “${recipe.name}”`, result: `${made.rules} rule${made.rules === 1 ? "" : "s"} · ${made.kept} moment${made.kept === 1 ? "" : "s"}`, firstChange: null }).catch(() => {});
  return c.redirect(`/p/${made.projectId}/cut?view=rules`, 303);
});

/** The Videos tab's podcasts: the shows added, and what adding one just did, said once. */
async function podcastsFor(db: D1Database, userId: string, said: string): Promise<{ podcasts: Array<{ title: string; episodes: number }>; podcastSaid: string | null }> {
  const feeds = await listFeeds(db, userId);
  const problem = Object.hasOwn(ADD_SAYS, said) ? ADD_SAYS[said as AddProblem] : null;
  const just = feeds.find((f) => f.id === said);
  return {
    podcasts: feeds.map((f) => ({ title: f.title, episodes: f.episodes })),
    podcastSaid: problem ?? (just ? addedSays({ feedId: just.id, title: just.title, read: just.episodes, lines: just.lines, noTranscript: just.skipped }) : null),
  };
}

/**
 * ADD A PODCAST (src/podcast-feeds.ts): the show's feed, read now — its
 * newest episodes that publish a transcript — and back to Videos, where the
 * show is listed and what was read is said once.
 */
app.post("/podcasts", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const added = await addFeed(c.env.DB, user.id, typeof f.feed === "string" ? f.feed.slice(0, 2000) : "");
  return c.redirect(`/?tab=videos&podcast=${encodeURIComponent("problem" in added ? added.problem : added.feedId)}#podcasts`, 303);
});

/** Take a recipe off the list (the row stays). Back to the cut the press came from, when it is the person's own. */
app.post("/recipes/:rid/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  await dropRecipe(c.env.DB, user.id, c.req.param("rid") ?? "");
  const f = await c.req.parseBody();
  const project = typeof f.back === "string" && f.back ? await getProject(c.env.DB, f.back, user.id) : null;
  return c.redirect(project ? `/p/${project.id}/cut?view=rules#save-recipe` : "/", 303);
});

/** What the page says for each way "Use these rules on another video" can make no cut. */
const RULES_SAID: Record<string, string> = { none: NO_MOMENTS, norules: NO_RULES, nothing: NOTHING_KEPT, gone: "That video isn’t in your footage." };

/**
 * "USE THESE RULES ON ANOTHER VIDEO" (src/recipe.ts): a new cut of the
 * chosen video, produced from this cut's rules. This cut isn't touched. The
 * video is the person's own or it is nothing (getSource asks with their id).
 */
app.post("/p/:id/rules/use", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const back = (code: string) => c.redirect(`/p/${project.id}/cut?view=rules&rules=${code}#use-rules`, 303);
  const source = typeof f.source === "string" && f.source ? await getSource(c.env.DB, f.source, user.id) : null;
  if (!source) return back("gone");
  const made = await useRulesOn(c.env, { userId: user.id, kind: project.kind, rules: await loadRules(c.env.DB, project.id), source: { id: source.id, title: source.title } });
  if ("error" in made) return back(made.error === NO_MOMENTS ? "none" : made.error === NO_RULES ? "norules" : "nothing");
  await recordPass(c.env.DB, { projectId: made.projectId, sourceId: null, instruction: `Opened with the rules of “${project.title}”`, result: `${made.rules} rule${made.rules === 1 ? "" : "s"} · ${made.kept} moment${made.kept === 1 ? "" : "s"}`, firstChange: null }).catch(() => {});
  return c.redirect(`/p/${made.projectId}/cut?view=rules`, 303);
});

/** Keep a copy of the film each week, or stop (src/film-keep.ts). */
app.post("/p/:id/film/keep", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  if (!(await getFilmPlan(c.env.DB, project.id))) return c.redirect(`/p/${project.id}`, 303);
  const f = await c.req.parseBody();
  await setKeepWeekly(c.env.DB, project.id, f.on === "1");
  return c.redirect(`/p/${project.id}/film/export#keep`, 303);
});

/** "Not this": a moment To do offered for a shot isn't that shot's. It isn't offered there again (src/film-clips.ts). */
app.post("/p/:id/film/fit/no", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  const clip = typeof f.clip === "string" ? f.clip.trim() : "";
  if (ref && clip && clip.length <= 80) await refuseFit(c.env.DB, project.id, `${ref.section}:${ref.i}`, clip);
  return c.redirect(`/p/${project.id}/film?lens=todo`, 303);
});

/**
 * The film's music: one track of the person's own, under the whole film
 * (src/film-music.ts). The bytes as the request body, as a clip's are; the
 * file's name and length ride in headers, for the page.
 */
app.post("/api/films/:id/music", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "no such video" }, 404);
  if (!(await getFilmPlan(c.env.DB, project.id))) return c.json({ error: "no such video" }, 404);
  const mime = (c.req.header("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!MUSIC_MIMES.includes(mime)) return c.json({ error: "that isn't an audio file this can play: an MP3, an M4A, a WAV, an OGG or a FLAC" }, 415);
  const over = "that file is over 40 MB. An MP3 or an M4A of it will be smaller.";
  if (Number(c.req.header("content-length")) > MUSIC_MAX_BYTES) return c.json({ error: over }, 413);
  const bytes = await c.req.arrayBuffer();
  if (!bytes.byteLength) return c.json({ error: "the file was empty" }, 400);
  if (bytes.byteLength > MUSIC_MAX_BYTES) return c.json({ error: over }, 413);
  const ext = mime === "audio/mpeg" ? "mp3" : mime === "audio/wav" || mime === "audio/x-wav" ? "wav" : mime === "audio/ogg" ? "ogg" : mime === "audio/flac" ? "flac" : mime === "audio/aac" ? "aac" : "m4a";
  const key = `u/${user.id}/films/${project.id}/music/${crypto.randomUUID()}.${ext}`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  const ms = Number(c.req.header("x-duration-ms"));
  /* One layer of it, by the name the script calls it (src/film-layers.ts). */
  const layer = c.req.query("layer") ? layerName(c.req.query("layer")!) : null;
  if (layer) { await addFilmLayer(c.env.DB, { projectId: project.id, name: layer, key, mime, durMs: Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null }); return c.json({ ok: true }); }
  /* A file's name is the person's words for it: kept as text, shown as text, and never part of a path. */
  let name = "";
  try { name = decodeURIComponent(c.req.header("x-file-name") ?? ""); } catch { name = ""; }
  const musicId = await addFilmMusic(c.env.DB, { projectId: project.id, key, mime, name: name.replace(/[\u0000-\u001f]/g, " ").trim(), durMs: Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null });
  /* Its beat is listened for as it arrives (src/film-tempo.ts), so a montage can cut on it. */
  await sendTempo(c.env, c.executionCtx, user.id, project.id, musicId);
  return c.json({ ok: true });
});

/** Listen for the beat of a film's track (src/film-tempo.ts): the row says a listening was asked for before the job is sent. Asked of a track that has its answer, or is being listened to, it does nothing. */
async function sendTempo(env: Env, ctx: ExecutionContext, userId: string, projectId: string, musicId: string): Promise<boolean> {
  if (!(await askTempo(env.DB, musicId))) return false;
  const job = await createJob(env.DB, { user_id: userId, type: "tempo", ref_id: musicId });
  await dispatch(env, ctx, { type: "film-tempo", jobId: job.id, userId, projectId, id: musicId });
  return true;
}

/** "Listen again" on the film's music, after a listening that failed, or for a track put on before beats were listened for. */
app.post("/p/:id/film/music/tempo", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const music = await filmMusic(c.env.DB, project.id);
  if (music) await sendTempo(c.env, c.executionCtx, user.id, project.id, music.id);
  return c.redirect(`/p/${project.id}/film?lens=rules#music`, 303);
});

/** Take one layer of the music off. Kept, as the track is. */
app.post("/p/:id/film/music/layer/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const name = layerName(String((await c.req.parseBody()).name ?? ""));
  if (name) await dropFilmLayer(c.env.DB, project.id, name);
  return c.redirect(`/p/${project.id}/film?lens=rules#music`, 303);
});

/** Take the film's music off. Kept, like everything else (invariant 6). */
app.post("/p/:id/film/music/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  await dropFilmMusic(c.env.DB, project.id);
  return c.redirect(`/p/${project.id}/film?lens=rules#music`, 303);
});

/** Stop a shot's clip on the frame the one before it had got to (decision 108), or make one that is heard a line cut in to answer what was just said (decision 116); or neither. */
app.post("/p/:id/film/shot/clip/:mark{freeze|cutin}", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  await setClipMark(c.env.DB, project.id, plan, ref, c.req.param("mark") === "cutin" ? "cutin" : "freeze", f.on === "1");
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});

const keepSays = (v: string | undefined): string | undefined => (v && v in KEEP_SAYS ? KEEP_SAYS[v as KeepProblem] : undefined);
/** Keep what is on a shot, to use in any film (src/shelf.ts, decision 118). */
app.post("/p/:id/film/shot/keep", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined), plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  const got = await keepShot(c.env, user.id, project.id, await filmNow(c.env.DB, project.id, plan), ref, typeof f.name === "string" ? f.name : "");
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}&shelf=${"kept" in got ? "kept" : got.problem}#keep`, 303);
});
/** Something kept, on a shot: the film's script with it written in, used as any change of script is. */
app.post("/p/:id/film/shot/kept", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), at = typeof f.at === "string" ? f.at : "", ref = shotRef(at), script = ref ? await scriptWithKept(c.env.DB, user.id, project.id, ref, typeof f.id === "string" ? f.id : "") : null;
  if (script && (await swapIn(c.env.DB, project.id, script, project.title || "Untitled"))) await fromShelf(c.env.DB, user.id, project.id, await filmNow(c.env.DB, project.id, (await getFilmPlan(c.env.DB, project.id))!));
  return c.redirect(ref ? `/p/${project.id}/film/shot?at=${encodeURIComponent(at)}` : `/p/${project.id}/film`, 303);
});
/** Another name for something kept, or off the shelf and back. */
app.post("/kept/:id/:do{name|off|on}", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), id = c.req.param("id") ?? "", what = c.req.param("do");
  if (what !== "name") await setKeptOff(c.env.DB, user.id, id, what === "off");
  else {
    const f = await c.req.parseBody(), problem = await renameKept(c.env.DB, user.id, id, typeof f.name === "string" ? f.name : "");
    if (problem) return c.redirect(`/footage?tab=kept&shelf=${problem}`, 303);
  }
  return c.redirect("/footage?tab=kept", 303);
});

/** Hold the faces in a shot's clips on one point, or let them be as they were shot (decision 114). */
app.post("/p/:id/film/shot/clip/face", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  if ((await setClipFace(c.env.DB, project.id, plan, ref, f.on === "1")) && f.on === "1") await askFaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, await filmNow(c.env.DB, project.id, plan)).catch(() => false);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});

/** Start the shot's clips on the best moment of the face in them, one of them on its next best, or all where they were told to (src/face-best.ts). */
app.post("/p/:id/film/shot/clip/best", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined), plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  const next = /^(\d):(\d)$/.exec(typeof f.next === "string" ? f.next : ""), on = Boolean(next) || f.on === "1";
  if ((await setClipBest(c.env.DB, project.id, plan, ref, on, Date.now(), next ? { cut: Number(next[1]), n: Number(next[2]) } : undefined)) && on) await askFaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, await filmNow(c.env.DB, project.id, plan)).catch(() => false);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});
/** A line's clips all on at once, or one after another (decision 119). */
app.post("/p/:id/film/shot/clip/beside", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined), plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  if (await setClipsBeside(c.env.DB, project.id, plan, ref, f.on === "1", Date.now(), f.way === "swing" || f.way === "old" ? f.way : null)) await askFaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, await filmNow(c.env.DB, project.id, plan)).catch(() => false);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});

/** What is over a shot's picture: words on the screen, a jump in on a word, staying on somebody, and running them back (src/film-over.ts, decisions 120 to 123). */
/** Something made for a film from scratch, taken off it (src/film-pieces.ts). What was there before is back. */
app.post("/p/:id/film/drawn", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), at = typeof f.at === "string" && shotRef(f.at) ? f.at : "";
  await dropPiece(c.env.DB, project.id, String(f.id ?? ""));
  return c.redirect(at ? `/p/${project.id}/film/shot?at=${encodeURIComponent(at)}` : `/p/${project.id}/film?lens=rules#drawn`, 303);
});
app.post("/p/:id/film/shot/over", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string).replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim() : ""), ref = shotRef(text("at")), plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  const problem = await changeOver(c.env.DB, project, plan, ref, { does: text("as") === "lift" || text("as") === "stretch" ? text("as") : text("do"), text: text("text"), on: text("on"), k: Number(text("k")) || 0, behind: text("behind") === "1", after: Number(text("after")) || undefined, ...(text("into") ? { into: text("into").split(" ").map(Number) } : {}), place: ["x", "y", "wide"].map((k, i) => { const n = Number(text(k) || NaN); return Number.isFinite(n) ? Math.max(i === 2 ? 3 : 0, Math.min(i === 2 ? 80 : 100, n)) : [50, 50, RING_WIDE][i]; }) });
  if (text("back") === "film") return c.redirect(`/p/${project.id}/film?at=${encodeURIComponent(text("at"))}`, 303);
  if (!problem) {
    const now = await filmNow(c.env.DB, project.id, (await getFilmPlan(c.env.DB, project.id)) ?? plan);
    await askWords(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
    if (text("do") === "face" || text("do") === "label-face") await askFaces(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id, now).catch(() => false);
  }
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}${problem ? `&over=${problem}` : ""}#over`, 303);
});
/** What was said while it was watched through (src/film-remarks.ts). */
app.post("/p/:id/film/remarks", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "not found" }, 404);
  const all = readRemarks(((await c.req.json().catch(() => ({}))) as { said?: unknown }).said);
  if (!all.length) return c.json({ error: "There was nothing in it to keep." }, 400);
  const got = await takeRemarks(c.env.DB, user.id, project, all);
  return c.json({ ok: true, done: got.done, kept: got.kept, says: remarksSay(got) });
});
/** A block moved, or the move taken back (src/film-move.ts). Asked by the page, which draws itself again. */
app.post("/p/:id/film/move", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project || !plan) return c.json({ error: "not found" }, 404);
  const db = c.env.DB, f = (await c.req.json().catch(() => ({}))) as { at?: unknown; before?: unknown; end?: unknown; back?: unknown; of?: unknown }, is = (v: unknown): v is string => typeof v === "string" && v.length < 80;
  if (is(f.back)) return (await scriptsBefore(db, project.id))[0]?.id === f.back && (await putBack(db, project.id, f.back)) ? c.json({ ok: true }) : c.json({ error: "Something else has changed since, so it stays where it is." }, 409);
  const now = await filmNow(db, project.id, plan);
  /* What the page had under the pointer, by its words: another tab may have changed the order since. */
  const ref = is(f.at) ? shotRef(f.at) : null, b = ref ? now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i] : undefined;
  if (!b || (typeof f.of === "string" && f.of !== (b.sound.text || b.picture.what).slice(0, 80))) return c.json({ error: "The video was changed somewhere else, so nothing was moved. Load the page again." }, 409);
  const script = moveScript(now, f.at as string, is(f.before) ? { before: f.before } : { end: is(f.end) ? f.end : "" });
  if (!script) return c.json({ ok: true, same: true });
  if (script === "stale" || script === "empty" || script === "odd") return c.json({ error: HEAR_PROBLEMS[script] }, 409);
  try {
    await swapIn(db, project.id, script, project.title || "Untitled", Date.now(), true);
  } catch (e) {
    if (!(e instanceof ScriptError)) throw e;
    return c.json({ error: e.message }, 422);
  }
  return c.json({ ok: true, back: (await scriptsBefore(db, project.id))[0]?.id ?? null });
});
/** Take a shot out (decision 131): the script without it, put in as any changed script is, so everything on it is kept and the script before can be put back. */
app.post("/p/:id/film/shot/out", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : ""), plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  const went = await takeShotOut(c.env.DB, project, plan, ref);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(went.at)}&${"why" in went ? `out=${went.why}` : `gone=${went.id}`}`, 303);
});
/** Whose sound a shot's clip has: its own ("Use its own sound"), or the film's — your line, or silence. */
app.post("/p/:id/film/shot/clip/sound", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!ref) return c.redirect(`/p/${project.id}/film`, 303);
  await setClipSound(c.env.DB, project.id, ref, f.own === "1");
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});

/** One clip turned up or down by the person (decision 252), from the video's page or the shot's own. */
app.post("/p/:id/film/shot/clip/volume", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id), plan = project ? await getFilmPlan(c.env.DB, project.id) : null;
  if (!project || !plan) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined), by = Number(f.by);
  const ok = Boolean(ref) && await setClipVolume(c.env.DB, project.id, plan, ref!, by);
  if ((c.req.header("accept") ?? "").includes("json")) return ok ? c.json({ ok: true }) : c.json({ error: "That clip has changed since. Here it is as it is now." }, 409);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(ref ? `${ref.section}:${ref.i}` : "")}#clip`, 303);
});

/** One of his recorded lines turned up or down (decision 275). */
app.post("/p/:id/film/shot/voice/volume", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody(), ref = shotRef(typeof f.at === "string" ? f.at : undefined), ok = Boolean(ref) && await turnTake(c.env.DB, project.id, ref!, String(f.take ?? ""), Number(f.by));
  if ((c.req.header("accept") ?? "").includes("json")) return ok ? c.json({ ok: true }) : c.json({ error: "That line has been recorded again since. Here it is as it is now." }, 409);
  return c.redirect(`/p/${project.id}/film?at=${encodeURIComponent(String(f.at ?? ""))}`, 303);
});

/** Where a clip's sound goes quiet, as the browser of whoever opened the film measured it (src/clip-quiet.ts). Written once; a second answer changes nothing. */
app.post("/api/films/:id/clips/:clip/quiet", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const body = (await c.req.json().catch(() => null)) as { quiet?: unknown } | null, quiet = parseQuiet(body?.quiet);
  if (!quiet) return c.json({ error: "that isn't where a clip goes quiet" }, 400);
  return c.json({ ok: await setQuiet(c.env.DB, project.id, c.req.param("clip") ?? "", quiet) });
});

/** Where in its clip a shot starts: seconds, or minutes and seconds, as typed on the shot's page (src/film-clips.ts, clipStartMs). Something that isn't a time changes nothing. */
app.post("/p/:id/film/shot/clip/start", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!ref) return c.redirect(`/p/${project.id}/film`, 303);
  const ms = clipStartMs(typeof f.start === "string" ? f.start : "");
  if (ms !== null) {
    await setClipStart(c.env.DB, project.id, ref, ms);
    /* Set by hand, it starts there and not on the best of their face. */
    const plan = await getFilmPlan(c.env.DB, project.id), on = plan && clipOf((await filmNow(c.env.DB, project.id, plan)).clips, ref);
    if (plan && on && (on.picked || on.look?.best)) await setClipBest(c.env.DB, project.id, plan, ref, false);
  }
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
});

/** "Or draw it as" on a drawn shot (src/film-drawings.ts, HAND_DESIGNS): the shot is drawn now in the chosen design, from its own line and, for a receipt, from what backs that line now. No model is asked. */
app.post("/p/:id/film/shot/design", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  const back = (said: string) => c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}${said}#words`, 303);
  if (!isHandDesign(f.design)) return back("");
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  /* A drawn shot only: a design is how a drawing is drawn, and a shot that is footage or a generated picture has none. */
  if (!b || b.picture.kind !== "sketch") return back("");
  const claim = claimsOf(now.film, now.rules).find((x) => x.ref.section === ref.section && x.ref.i === ref.i);
  const id = await designDrawing(c.env.DB, project.id, ref, f.design, seedWords(f.design, hasWords(b) ? b.sound.text : "", b.picture.what, claim?.receipt ?? null));
  return back(id ? "&words=yes" : "&words=no");
});

/** Where a shot's clip stops, which is the shot's length (src/film-clips.ts, clipEndSecs): the same save as the Length box. An end that isn't a time, or isn't after the start, changes nothing. */
app.post("/p/:id/film/shot/clip/end", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!ref || !plan) return c.redirect(`/p/${project.id}/film`, 303);
  const back = c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#clip`, 303);
  const endMs = clipStartMs(typeof f.end === "string" ? f.end : "");
  if (endMs === null) return back;
  const now = await filmNow(c.env.DB, project.id, plan);
  const clip = clipOf(now.clips, ref);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!clip || isPhoto(clip) || !b) return back;
  /* The end it was shown, pressed again: no change. */
  if (clip.words && clip.look?.stop && clipStartText(endMs) === clipEndText(clip.fromMs, clip.look.stop)) return back;
  const secs = clipEndSecs(clip.fromMs, endMs, clip.durMs, MIN_BLOCK_S, MAX_SHOT_S);
  if (secs !== null) await editShot(c.env.DB, project.id, plan, ref, { secs, secsWas: b.dur });
  return back;
});

/**
 * A take of one line, as the browser recorded it. Stored, then its row, so a
 * row never points at nothing; every take is kept. Answers with
 * its id, which the recorder asks after (below).
 */
app.post("/api/films/:id/takes", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.json({ error: "this project has no video" }, 404);
  const before = await filmNow(c.env.DB, project.id, plan);
  const ref = readLine(before.film, c.req.query("line"));
  if (!ref) return c.json({ error: "That line isn’t in the video any more: its script was changed. Your recording is still here." }, 422);
  /* Sound only, or filmed with the camera: the browser says which it recorded (src/film-takes.ts, `takeFile`). */
  const kind = takeFile(c.req.header("content-type"));
  const audio = await c.req.arrayBuffer();
  if (!audio.byteLength) return c.json({ error: "empty recording" }, 400);
  /* Twenty minutes of speech as webm/opus is a few megabytes, and a minute
     to camera under twenty; anything near the limit is not a take of one line. */
  if (audio.byteLength > kind.most) return c.json({ error: "that take is too long to be one line" }, 413);

  const key = `u/${user.id}/films/${project.id}/${ref.section}-${ref.i}-${Date.now()}.${kind.ext}`;
  await c.env.MEDIA.put(key, audio, { httpMetadata: { contentType: kind.mime } });
  const ms = Number(c.req.header("x-duration-ms"));
  /* How a filmed take sits in its shot, as the booth was set when it was read (src/film-takes.ts, TAKE_LAYOUTS). */
  const takeId = await addFilmTake(c.env.DB, { projectId: project.id, ref, r2Key: key, durMs: Number.isFinite(ms) && ms > 0 ? Math.round(ms) : null, mime: kind.mime, layout: takeLayout(c.req.header("x-layout")), heard: heardIn(c.req.header("x-voice-in-ms"), c.req.header("x-voice-out-ms"), Number.isFinite(ms) && ms > 0 ? ms : null) });

  /* Then measure it, in the background: the take is already stored and the
     line already recorded, and nobody should wait on a container to move to
     the next line. Its shot is fitted when the measurement lands. */
  const job = await createJob(c.env.DB, { user_id: user.id, type: "take", ref_id: takeId });
  await dispatch(c.env, c.executionCtx, { type: "film-take", jobId: job.id, userId: user.id, takeId }).catch(() => {});
  /* And cleaned up, while the next one is being read (src/film-studio.ts). */
  c.executionCtx.waitUntil(askSoundsOf(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id).catch(() => 0));

  return c.json({ ok: true, id: takeId });
});

/** What each take turned out to be, once it is lined up with its words (src/film-take-run.ts): asked by the recorder while it is open. Only what is off is said. */
app.get("/api/films/:id/takes", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  return c.json({ takes: (await filmTakes(c.env.DB, project.id)).filter((t) => !t.voice).map((t) => ({ id: t.id, line: lineKey(t.ref), checked: t.verdict !== null, says: takeSays(t) })) });
});

/** Switch a film rule off — Undo. Nothing is deleted; the walk-through picks up where it was. */
app.post("/p/:id/film/rules/:rid/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  await setFilmRule(c.env.DB, project.id, c.req.param("rid") ?? "", false);
  const state = readLook({ scene: c.req.query("scene"), skip: c.req.query("skip"), kept: c.req.query("kept"), again: c.req.query("again") });
  return c.redirect(`/p/${project.id}/film/look${lookQuery(state)}`, 303);
});

/**
 * The sample film: the person's copy of it, made the first time they ask.
 * A plain form post from the room, so it lands on a page.
 */
app.get("/api/films", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ films: await listFilms(c.env.DB, user.id) });
});

/**
 * ONE SHOT, EDITED (src/ui/pages/film-shot.ts). The shot is named in the
 * address as "section:index". A shot the film doesn't have goes back to the
 * film rather than to an empty page.
 */
const shotRef = (v: string | undefined | null): BlockRef | null => {
  const m = /^(.+):(\d+)$/.exec(v ?? "");
  return m ? { section: m[1], i: Number(m[2]) } : null;
};

app.get("/p/:id/film/shot", async (c) => {
  await ensureV2Schema(c.env.DB);
  c.env = { ...c.env, DB: readAhead(c.env.DB) };
  const t0 = Date.now();
  const id0 = c.req.param("id") ?? "";
  ahead(...filmReads(c.env.DB, id0));
  const user = await requireUser(c);
  /* What the page asks for further down, on its way already (src/read-ahead.ts). */
  const at0 = shotRef(c.req.query("at"));
  ahead(() => getProject(c.env.DB, id0, user.id), () => shelfOf(c.env.DB, user.id), () => materialOf(c.env.DB, id0), () => clipJobs(c.env.DB, id0), () => librariesOff(c.env.DB, user.id), () => fitRefusals(c.env.DB, id0), () => claimSearches(c.env.DB, id0), () => filmVoices(c.env.DB, id0), () => getLook(c.env.DB, id0), () => getBudget(c.env.DB, id0), () => listMoments(c.env.DB, user.id, CLIP_POOL), () => serviceKey(c.env, user.id, "pixabay"), () => canHunt(c.env, user), ...arrivingReads(c.env.DB, user, id0), ...(at0 ? [() => huntFor(c.env.DB, id0, `${at0.section}:${at0.i}`), () => jobForShot(c.env.DB, id0, at0), () => saidSearch(c.env.DB, id0, `${at0.section}:${at0.i}`)] : []));
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}/film`, 302);
  const now = await filmNow(c.env.DB, project.id, plan);
  const ref = shotRef(c.req.query("at"));
  const section = ref ? now.film.sections.find((s) => s.id === ref.section) : undefined;
  /* Not here, and not anywhere the film's changes took it: said on the film, since whatever was being saved wasn't. */
  if (!ref || !section || !section.blocks[ref.i]) return c.redirect(`/p/${project.id}/film${ref ? "?gone=1" : ""}`, 302);
  /* Beside the film (decision 72): the film page asks for the shot in its panel, and whatever the panel is sent on to (every way back from a form on this page) is still in the panel — the browser says so of each request made for a frame. */
  const panel = c.req.query("panel") === "1" || c.req.header("sec-fetch-dest") === "iframe";
  const mine = now.rules.filter((r) => r.on && r.kind === "shot" && r.section === ref.section && r.block === ref.i);
  /* A take of this line that the film no longer counts is a take of the old words. */
  const all = await filmTakes(c.env.DB, project.id);
  const counted = new Set(now.takes.map((t) => t.id));
  const oldTake = all.some((t) => !t.voice && t.ref.section === ref.section && t.ref.i === ref.i && !counted.has(t.id));
  const saved = Number(c.req.query("saved")) || null;
  const reworded = c.req.query("words") === "yes" ? "yes" : c.req.query("words") === "no" ? "no" : null;
  /* While the film checks its facts: this line's claim, and Scout's finds in the scene that could back it. */
  const stands = now.wide.facts ? claimsOf(now.film, now.rules).find((x) => x.ref.section === ref.section && x.ref.i === ref.i) : undefined;
  const why = c.req.query("why");
  const shotB = section.blocks[ref.i];
  const shotKey = `${ref.section}:${ref.i}`;
  /* What it means, asked of the library's index: the slowest thing here, so it is asked first. */
  const meant = CLIP_KINDS.includes(shotB.picture.kind) && !c.req.query("q") ? meantChoices(c.env, user.id, project.id, now.film, now.clips).catch(() => null) : null;
  /* The home downloader (src/home-fetch.ts): this shot's find on its list, and where that is. */
  const fetchOn = await queueFinds(c.env.DB, user, project.id, now);
  /* And what is linked in an open library is brought in by us (src/open-fetch.ts). */
  if (fetchOn) await askOpen(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), user.id, project.id).catch((e) => { console.error("[open] it wasn't asked for", e); return 0; });
  /* Its clip was already here, and has just been put on it: the page is read again with it. */
  if (fetchOn?.put) return c.redirect(`${c.req.path}${new URL(c.req.url).search}`, 302);
  const its = fetchOn ? (await clipsArriving(c.env.DB, user, project.id, now))?.shots.get(shotKey) : undefined;
  const fetching = its && its.state !== "failed" ? { line: `${its.says}.`, failed: false } : fetchOn ? shotSays(await jobForShot(c.env.DB, project.id, ref), fetchOn.seenAt) : null;
  /* Scout, out for it with the person's own computer or back from it (src/film-hunt-run.ts), and what this page waits for. His newest look is the one said, whichever way he was sent. */
  const newest = now.runs.find((r) => r.refs.some((x) => x.section === ref.section && x.i === ref.i));
  const hunt = await huntFor(c.env.DB, project.id, shotKey), hunted = hunt && hunt.id === newest?.id ? hunt : null, live = shotLive(hunt, its);
  /* A generated shot with no picture yet: who would make one and its price, whether one is being made, and why the last try didn't. */
  const offer = shotB.picture.kind === "gen" && pictureNeed(shotB) === "empty" ? await pictureOffer(c.env, user.id, user.plan) : null;
  const claim = now.wide.facts
    ? {
        on: !!stands,
        receipt: stands?.receipt ?? null,
        /* Scout's, which carry the words he checked; a link of yours carries no words, so it can't back a line. */
        /* First what he was sent to find for this very line (src/claim-scout.ts), then what Fill found for the scene. */
        finds: [...((await claimSearches(c.env.DB, project.id)).get(shotKey)?.finds ?? []), ...now.finds.filter((f) => f.ref.section === ref.section && !f.yours)].map((f) => ({ id: f.ledgerId, says: f.quote, from: [f.title, f.channel].filter(Boolean).join(" · ") || f.url })),
        problem: receiptProblem(why),
      }
    : undefined;
  /* A search of NASA's library, made only when asked for: its stills and its video, asked for side by side. */
  /* ONE SEARCH, EVERY LIBRARY THAT IS ON (src/libraries.ts, decision 66). Pictures and film for a shot one can be the picture of; people talking for a shot with a line, which a sentence of theirs can take the place of. */
  const libOff = await librariesOff(c.env.DB, user.id);
  const stocky = STOCK_KINDS.includes(shotB.picture.kind), talky = ownLine(shotB) && !libOff.has("loc");
  const stockQ = stocky || talky ? (c.req.query("stock") ?? "").replace(/\s+/g, " ").trim().slice(0, STOCK_Q_MAX) : "";
  const commons = stockQ && stocky && !libOff.has("commons") ? commonsFor((u, init) => fetch(u, init), stockQ) : null;
  const stockFound = stockQ && stocky ? await Promise.all([libOff.has("nasa") ? null : nasaSearch((u, init) => fetch(u, init), stockQ), libOff.has("nasa") ? null : nasaVideoSearch((u, init) => fetch(u, init), stockQ), libOff.has("archive") ? null : archiveSearch((u, init) => fetch(u, init), stockQ)]) : null;
  /* The Library of Congress takes up to a minute, so it is asked in a job and the page looks again (src/film-voices.ts). Asked once for the same words. */
  if (stockQ && talky) {
    const ask = await askSearch(c.env.DB, project.id, stockQ);
    if (ask.send) {
      const job = await createJob(c.env.DB, { user_id: user.id, type: "voice-search", ref_id: ask.id });
      await dispatch(c.env, c.executionCtx, { type: "film-voice-search", jobId: job.id, userId: user.id, projectId: project.id, id: ask.id });
    }
  }
  const talk = talky ? { search: stockQ ? await voiceSearch(c.env.DB, project.id, stockQ) : null, voices: await filmVoices(c.env.DB, project.id) } : null;
  /* Pixabay, on the person's own key (src/stock-pixabay.ts): searched beside the others when there is one; with none, the page says where to add it. */
  const pixKey = STOCK_KINDS.includes(shotB.picture.kind) ? await serviceKey(c.env, user.id, "pixabay") : null;
  const pixabay = !stocky ? null : !pixKey ? false : stockQ ? await pixabaySearch((u, init) => fetch(u, init), pixKey, stockQ) : null;
  const read = Date.now() - t0;
  const html =
    page(
      { title: project.title, view: "room", screenLabel: "Shot", email: user.email, bare: panel },
      renderShot({
        lib: { asks: librariesSay(new Set([...libOff, ...(stocky ? [] : (["commons", "nasa", "archive"] as const)), ...(talky ? [] : (["loc"] as const))]), stocky && pixKey ? ["Pixabay"] : []), q: stockQ, nasa: !libOff.has("nasa"), talk },
        voice: ((t) => (t?.voice ? { who: t.voice.who, sub: t.voice.sub, url: t.voice.url, src: `/media/${t.r2Key}` } : null))(now.takes.filter((t) => t.ref.section === ref.section && t.ref.i === ref.i).at(-1)),
        panel, rev: filmRev(now),
        face: await faceOn(c.env.DB, user.id, project.id, now, ref), scout: scoutOn(ref, now), ...(scoutOn(ref, now) === "missed" ? { unheard: await unheardLinks(c.env.DB, project.id, ref, section.blocks[ref.i].picture.what), scoutBack: await cameBack(c.env.DB, project.id, ref) } : {}),
        projectId: project.id, film: now.film, shots: shotsNow(now), section, i: ref.i, fetching, framing: ((x) => x?.state === "queued" || x?.state === "running")(shotB.picture.kind && now.clips.some(isPhoto) ? await latestJobFor(c.env.DB, project.id, user.id, ["frame", "page"]) : null), follow: live.waiting ? `${liveMarkerAt(`/p/${project.id}/film/stamp?at=${encodeURIComponent(shotKey)}`, live.stamp, true)}${liveScript()}` : "", hunt: hunted ? { says: huntSays(hunted, fetchOn?.seenAt ?? null), read: huntRead(hunted) } : null, youtube: await canHunt(c.env, user), drawings: now.drawings, edited: mine.length > 0, oldTake, saved, reworded, rampAsk: c.req.query("ramp") === "no", commons: await commons, stock: stockFound?.[0] ?? null, stockVideo: stockFound?.[1] ?? null, archive: stockFound?.[2] ?? null, reels: STOCK_KINDS.includes(shotB.picture.kind) ? await filmReels(c.env.DB, project.id) : [], stockWhy: c.req.query("stockwhy") ?? null, claim, wide: now.wide, pixabay,
        /* What was collected for this film, the pieces that fit this line first (src/material-use.ts). */
        material: await (async () => {
          const can = (await materialOf(c.env.DB, project.id)).filter((p) => !p.off_at && usable(p)), b = section.blocks[ref.i];
          if (!can.length) return undefined;
          const fits = fitting(`${b.sound.text ?? ""} ${b.picture.what}`, can), led = new Set(fits.map((p) => p.id));
          return { list: [...fits, ...can.filter((p) => !led.has(p.id))].slice(0, 12), fits: fits.length, more: Math.max(0, can.length - 12), jobs: await clipJobs(c.env.DB, project.id) };
        })(),
        shelf: { list: await shelfOf(c.env.DB, user.id), ...(c.req.query("shelf") === "kept" ? { kept: true } : keepSays(c.req.query("shelf")) ? { problem: keepSays(c.req.query("shelf")) } : {}) },
        outs: { can: now.film.sections.reduce((n, x) => n + x.blocks.length, 0) > 1, ...(c.req.query("out") ? { why: c.req.query("out") } : {}), ...(c.req.query("gone") ? { was: c.req.query("gone") } : {}) },
        lift: liftOn(section.blocks[ref.i].own?.over?.voice, (await liftsWrong(c.env.DB, project.id, now.film)).find((w) => w.ref.section === ref.section && w.ref.i === ref.i)?.why),
        drawn: drawnRows(now.pieces, shotsNow(now), ref),
        over: ((all) => { const k = all.findIndex((x) => x.section === ref.section && x.shot === ref.i + 1); return overAt(now, ref, c.req.query("over"), all[k], all[k - 1]); })(shotsNow(now)),
        clip: clipOf(now.clips, ref), settle: c.req.query("settle") === "1",
        stills: cutsOn(now.clips, ref, now.finds.filter((f) => f.ref.section === ref.section && f.ref.i === ref.i).at(-1)) ?? piecesOn(now.clips, ref),
        beat: Boolean(now.beat),
        /* What crosses this shot's cuts as the film plays it (src/film-joins.ts). */
        joins: ((x) => (x ? joinSays(x) : []))(shotsNow(now).find((x) => x.section === ref.section && x.shot === ref.i + 1)),
        /* Moments of footage already read, offered for a shot a clip can be the picture of: the ones that say the shot's words, or what was searched for. */
        moments: CLIP_KINDS.includes(section.blocks[ref.i].picture.kind)
          ? await (async () => {
              const all = await listMoments(c.env.DB, user.id, CLIP_POOL);
              const q = (c.req.query("q") ?? "").trim().slice(0, 120);
              const b = section.blocks[ref.i];
              const worded = matchMoments(all, `${b.picture.what} ${b.sound.text ?? ""}`, q);
              if (q) return { list: worded, q, any: all.length > 0 };
              /* Nothing searched for: the shot's own choices lead (the ones To do offered, by meaning and by words), then whatever else shares a word. So "Look" lands on the moment it named. */
              const no = await fitRefusals(c.env.DB, project.id);
              const at = `${ref.section}:${ref.i}`;
              const lead = fitChoices((await meant) ?? new Map(), footageChoices(now.film, now.clips, all, no), no).get(at) ?? [];
              const led = new Set(lead.map((m) => m.id));
              return { list: [...lead, ...worded.filter((m) => !led.has(m.id))].slice(0, Math.max(6, lead.length)), q, any: all.length > 0, fits: lead.length };
            })()
          : undefined,
        claimed: claimsOf(now.film, now.rules).some((x) => x.ref.section === ref.section && x.ref.i === ref.i),
        strict: await strictFor(c.env.DB, project.id, now.wide, now.rules, ref),
        look: await getLook(c.env.DB, project.id),
        rec: await recOf(c.env, user, project.id, now, ref),
        gen: offer
          ? { can: offer.can, says: offer.says, price: offer.price.replace(/ each$/, ""), busy: now.busy.has(shotKey), why: now.drawFailed.find((x) => x.ref.section === ref.section && x.ref.i === ref.i)?.why ?? null }
          : undefined,
        /* Something real: the find it has now, and the box to paste a link of your own (the canvas's "Paste a link"). */
        link: isReal(section.blocks[ref.i].picture.kind)
          ? {
              find: now.finds.find((f) => f.ref.section === ref.section && f.ref.i === ref.i) ?? null,
              linked: c.req.query("linked") === "1", originals: mayFetch(user),
              problem: why === "url" ? "A link needs its web address, starting with http." : why === "when" ? "Say the moment as minutes and seconds, like 2:13." : null,
              /* Find it from what was said (src/said-find.ts): the newest search from this shot, and whether the account has the key it runs on. */
              said: { search: await saidSearch(c.env.DB, project.id, shotKey), key: Boolean(c.env.OWN_ANTHROPIC_KEY?.trim()), problem: why === "said" ? SAID_PROBLEMS.words : null },
            }
          : undefined,
        /* Every take of the line and every drawing of the shot that is still true of it, and the one in the film (the last, `picked`). */
        ...shotChoices(now, ref, section.blocks[ref.i].picture.kind),
        picked: c.req.query("picked") === "drawing" ? { drawing: true } : Number(c.req.query("take")) ? { take: Number(c.req.query("take")) } : null,
        now: Date.now(),
      }),
    );
  c.header("server-timing", timing([`read;dur=${read}`, `all;dur=${Date.now() - t0}`], c.env.DB));
  return c.html(html);
});

app.post("/p/:id/film/shot", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : undefined);
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const whole = (k: string) => (/^\d{1,3}$/.test(text(k) ?? "") ? Number(text(k)) : undefined);
  /* A box that isn't ticked isn't posted, so each of the shot's own choices
     comes with what the page showed: absent `_was` means it wasn't offered. */
  const ticked = (k: string) => (text(`${k}_was`) === undefined ? undefined : { to: text(k) === "1", was: text(`${k}_was`) === "1" });
  const music = text("music") && text("music_was") ? { to: text("music") as string, was: text("music_was") as string } : undefined;
  const tin = text("tin") && text("tin_was") ? { to: text("tin") as string, was: text("tin_was") as string } : undefined;
  /* In a strict film a generated picture can't be chosen over a claim or a real shot: the page disables the way, and this holds if it is posted anyway. */
  const wide = await getWide(c.env.DB, project.id);
  const noGen = text("kind") === "gen" && Boolean(await strictFor(c.env.DB, project.id, wide, wide.strict ? await getFilmRules(c.env.DB, project.id, plan.acts.length) : [], ref));
  /* The page posts every box, changed or not. One left as the page showed it is no edit: the film may have been changed since, and saving a length would have put the old words back. */
  const flat = (v: string | undefined) => (v ?? "").replace(/\s+/g, " ").trim(), left = (k: string) => text(`${k}_was`) !== undefined && flat(text(k)) === flat(text(`${k}_was`));
  const theirs = { ...(left("kind") && left("what") ? {} : { kind: text("kind"), what: text("what") }), ...(left("line") ? {} : { line: text("line") }) };
  const n = await editShot(c.env.DB, project.id, plan, ref, {
    noGen,
    ...theirs, hear: text("hear"), device: text("device"), rampSpan: text("ramp_span"), rampFrom: text("ramp_from"), montage: { does: text("montage_does"), glitch: text("montage_glitch") === "1", count: text("montage_count") === "1", music: text("montage_music") === "1", beeps: text("montage_beeps") === "1" }, secs: whole("secs"), secsWas: whole("secs_was"),
    own: { credit: ticked("credit"), captions: ticked("captions"), tin, music },
    /* The camera on a generated shot's still, or on a photo of the person's own, and the point a punch lands on when the picture was clicked. */
    move: text("move"),
    moveWas: text("move_was"),
    still: text("move") ? Boolean(((x) => x && isPhoto(x))(clipOf((await filmNow(c.env.DB, project.id, plan)).clips, ref))) : false,
    shape: text("shape"),
    /* Its own look, against the film's that the page showed. */
    look: text("look"),
    lookWas: text("look_was"),
    focus: /^(0(\.\d+)?|1(\.0+)?)$/.test(text("focus_x") ?? "") && /^(0(\.\d+)?|1(\.0+)?)$/.test(text("focus_y") ?? "") ? { x: Number(text("focus_x")), y: Number(text("focus_y")) } : undefined,
  });
  /* A camera that needs the picture's depth: read now, if the shot has a picture whose depth isn't read or being read. */
  if (n) await sendDepth(c.env, c.executionCtx, user.id, project.id, ref);
  /* The drawing's own words, when the page showed them (src/film-drawings.ts, `rewordDrawing`): only the boxes it posted. */
  let words = "";
  if (text("words_of")) {
    const typed: Record<string, string> = {};
    for (const [k, v] of Object.entries(f)) if (k.startsWith("w_") && typeof v === "string") typed[k.slice(2)] = v;
    const did = await rewordDrawing(c.env.DB, project.id, ref, text("words_of") as string, typed, Date.now(), placed);
    words = did === "same" ? "" : did ? "&words=yes" : "&words=no";
  }
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}${n ? `&saved=${n}` : ""}${words}${text("device") === "ramp" && !spanIn(text("ramp_span") ?? "") ? "&ramp=no" : ""}`, 303);
});

/**
 * READ A PICTURE'S DEPTH (src/film-depth.ts) for the shot that is waiting on
 * it — one whose camera is parallax or a rack focus, whose picture is made
 * and whose depth isn't read or being read (`depthToRead`). The row says a
 * reading was asked for before the job is sent, so the page it goes back to
 * says so. Asked for a shot with nothing to read, it does nothing.
 */
async function sendDepth(env: Env, ctx: ExecutionContext, userId: string, projectId: string, ref: BlockRef): Promise<boolean> {
  /* As the film stands now, the edit just made included (`depthWaiting` reads the plan again). */
  const id = await depthWaiting(env.DB, projectId, ref);
  if (!id || !(await askDepth(env.DB, id))) return false;
  const job = await createJob(env.DB, { user_id: userId, type: "depth", ref_id: id });
  await dispatch(env, ctx, { type: "film-depth", jobId: job.id, userId, projectId, id });
  return true;
}

/** "Read it again" on the shot's page: the same reading, asked for by hand after one that failed. */
app.post("/p/:id/film/shot/depth", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  await sendDepth(c.env, c.executionCtx, user.id, project.id, ref);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}#camera`, 303);
});

/**
 * GENERATE IT — the one shot, from its own page. The same crew as Fill
 * (`sendCrew`), sent for this shot alone: its row is written first, so the
 * page it goes back to says it is being made. Only for a shot the person
 * chose to generate that has no picture and isn't already being made, and
 * only when a picture can be made for this account right now.
 */
app.post("/p/:id/film/shot/make", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : undefined);
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan);
  const b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  const at = `${ref.section}:${ref.i}`;
  if (b && b.picture.kind === "gen" && pictureNeed(b) === "empty" && !now.busy.has(at) && (await pictureOffer(c.env, user.id, user.plan)).can) {
    await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, [], [ref]);
  }
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(at)}#gen`, 303);
});

/**
 * THE FILM, TAKEN AWAY (src/film-export.ts): the check before it goes out
 * and the package, each file by name, and all of it as one .zip. Everything
 * is computed from the film as it stands when it is asked for; nothing is
 * stored, and nothing here renders a video.
 */
async function filmExport(c: Context<{ Bindings: Env }>) {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return null;
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return null;
  const now = await filmNow(c.env.DB, project.id, plan);
  const unread = await heldBy(c.env.DB, project.id, now);
  const parts = {
    claims: now.wide.facts ? claimsOf(now.film, now.rules) : [],
    wide: now.wide,
    unread,
    ...(now.names ? { names: { waiting: namesWaiting(now), left: namesToLook(now, now.names).length, failed: new Set(now.names.looks.filter((l) => l.error).map((l) => l.key)).size } } : {}),
    shots: shotsNow(now),
    voice: voiceInFilm(now.takes),
    /* How loud the newest finished render came out: the check's Sound line. */
    sound: await latestFilmRender(c.env.DB, project.id, { ready: true }).then((r) => (r ? { lufs: r.lufs, truePeak: r.truePeak } : null)),
    music: await filmMusic(c.env.DB, project.id).then((m) => (m ? { name: m.name, durMs: m.durMs } : null)),
  };
  const youtube = youtubeWords(parts.shots, now.finds, now.clips, now.abouts ?? new Map());
  Object.assign(parts, { youtube: youtube.text });
  return { project, youtube, film: now.film, now, parts, held: unread ? heldSays(unread) : null, files: filmPackage(project.title, plan.claim, now.film, parts, new Date()) };
}

/**
 * THE FILM, ASKED FOR AT ONCE (src/read-ahead.ts), for the pages about one
 * besides its own: what every one of them is going to want is on its way
 * before the first of it is waited for. For a page, and not for a press: a
 * press writes, and reads after somebody else may have.
 */
function readFilmAhead(c: Ctx): void {
  c.env = { ...c.env, DB: readAhead(c.env.DB) };
  const db = c.env.DB, id = c.req.param("id") ?? "";
  ahead(...filmReads(db, id), () => filmTalk(db, id), () => filmDirections(db, id), () => latestFilmRender(db, id), () => stageJob(db, id));
}

app.get("/p/:id/film/export", async (c) => {
  readFilmAhead(c);
  const x = await filmExport(c);
  if (!x) return c.notFound();
  const user = await requireUser(c);
  /* The film rendered (src/film-render.ts): the newest, followed live while it runs. */
  const render = await latestFilmRender(c.env.DB, x.project.id), lastGood = render && render.state !== "ready" ? await latestFilmRender(c.env.DB, x.project.id, { ready: true }) : null;
  /* The small copy, and what was heard in it (src/film-check.ts): of the film as it is, or from before its last change. */
  const is = await filmIs(c.env.DB, x.project.id, x.now), copySeen = <T extends NonNullable<Awaited<ReturnType<typeof latestCheck>>>>(copy: T) => ({ ...copy, same: copy.of === is, wrong: copy.state === "ready" ? checkSeen(x.now, copy, 1).heard : null });
  const copy = await latestCheck(c.env.DB, x.project.id), check = copy ? copySeen(copy) : null;
  /* THE FILE THERE IS, AGAINST THE VIDEO AS IT IS (src/film-exported.ts, decision 280); how long one takes; and how long this one has left. */
  const good = render?.state === "ready" ? render : lastGood, worked = good && !good.of ? Number((await c.env.DB.prepare(`SELECT ${lastWorked(["film_rules", "film_wide_rules", "film_clips", "film_takes", "film_drawings", "film_music", "film_scenes", "film_pieces"], "?1")} AS t`).bind(x.project.id).first<{ t: number | null }>())?.t ?? 0) : 0;
  const lengthS = playTotal(x.parts.shots), before = tookOf(good), exp = { moved: good ? movedOn({ of: good.of ?? null, createdAt: good.createdAt }, await videoIs(c.env.DB, x.project.id, x.now), worked) : false, takes: takesSays(timeLeft({ elapsedS: 0, pct: 0, lengthS, before })), canTell: canTell(c.env), ...(render && render.state !== "ready" ? exportSays(render, before, render.durationS ?? lengthS) : {}) };
  /* And one section by itself: each there is, and what was last made of it. */
  const made = await sectionRenders(c.env.DB, x.project.id), checked = await sectionChecks(c.env.DB, x.project.id), pieces = x.now.film.sections.filter((s) => x.parts.shots.some((p) => p.section === s.id)).map((s) => {
    const own = checked.find((k) => k.section === s.id), render = made.find((k) => k.section === s.id);
    return { id: s.id, title: s.title, length: fmtSecs(Math.floor(x.parts.shots.filter((p) => p.section === s.id).reduce((n, p) => n + p.dur, 0))), ...(render ? { render } : {}), ...(own ? { check: copySeen(own) } : {}) };
  });
  const shown = renderFilmExport({ projectId: x.project.id, title: x.project.title, length: fmtSecs(Math.floor(x.film.totalS)), checks: filmChecks(x.film, x.parts), held: x.held, files: x.files, youtube: x.youtube, check, checkMany: c.req.query("check") === "many", zipName: `${slug(x.project.title)}.zip`, price: user.plan === "balance" ? `about ${creditsSay(exportCredits(playTotal(x.parts.shots)) / CREDITS_PER_USD)}` : null, render, lastGood, pieces, picked: c.req.query("section") ?? null, kept: await filmRenders(c.env.DB, x.project.id), keeps: await keepsWeekly(c.env.DB, x.project.id), renderLength: fmtSecs(Math.floor(playTotal(x.parts.shots))), exp });
  return c.html(
    page(
      { title: x.project.title, view: "room", screenLabel: "Export", email: user.email },
      /* While one is being made the page asks after it by itself, and nothing is loaded again under anybody; it follows the rest as every page of the video does. */
      render && render.state !== "ready" && render.state !== "failed" && check?.state !== "making" && !pieces.some((y) => y.check?.state === "making" || y.render?.state === "queued" || y.render?.state === "running") ? shown : livePage(x.project.id, await liveOf(c.env.DB, x.project.id, x.now), shown),
    ),
  );
});

/**
 * RENDER THE FILM (src/film-render.ts): a new render row every time, as a
 * cut's are, and one job on the queue. One at a time: pressed again while one
 * is under way, it goes back to the page that is following it.
 */
app.post("/p/:id/film/render", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}`, 303);
  const back = c.redirect(`/p/${project.id}/film/export#film`, 303);
  /* Held by "read every line that names someone": no render is made, and the page it goes back to says why. */
  if (await heldBy(c.env.DB, project.id, await filmNow(c.env.DB, project.id, plan))) return back;
  const last = await latestFilmRender(c.env.DB, project.id);
  if (last && (last.state === "queued" || last.state === "running") && Date.now() - (last.aliveAt ?? last.createdAt) < RENDER_WAIT_MS) return back;
  const render = await createRender(c.env.DB, { user_id: user.id, project_id: project.id, format: "mp4_1080", aspect: "16:9", kind: "film" });
  const job = await createJob(c.env.DB, { user_id: user.id, type: "render", ref_id: render.id });
  await dispatch(c.env, c.executionCtx, { type: "film-render", jobId: job.id, userId: user.id, projectId: project.id, renderId: render.id });
  return back;
});

/** One section of it by itself: exported, or a small copy of it checked. A long film's section is made once and used again when the whole of it is (src/film-long.ts). */
app.post("/p/:id/film/section", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}`, 303);
  const body = await c.req.parseBody(), now = await filmNow(c.env.DB, project.id, plan), section = now.film.sections.find((s) => s.id === String(body.section ?? ""))?.id;
  if (!section) return c.redirect(`/p/${project.id}/film/export#sections`, 303);
  const back = (many = false) => c.redirect(`/p/${project.id}/film/export?section=${encodeURIComponent(section)}${many ? "&check=many" : ""}#sections`, 303);
  if (body.do === "check") return back((await askCheck(c.env.DB, user.id, project.id, now, (m) => dispatch(c.env, c.executionCtx, m), Date.now(), section)) === "many");
  if (await heldBy(c.env.DB, project.id, now)) return back();
  const last = (await sectionRenders(c.env.DB, project.id)).find((r) => r.section === section);
  if (last && (last.state === "queued" || last.state === "running") && Date.now() - (last.aliveAt ?? last.createdAt) < RENDER_WAIT_MS) return back();
  const render = await createRender(c.env.DB, { user_id: user.id, project_id: project.id, format: "mp4_1080", aspect: "16:9", kind: SECTION_KIND });
  await c.env.DB.prepare("UPDATE renders SET section = ? WHERE id = ?").bind(section, render.id).run();
  const job = await createJob(c.env.DB, { user_id: user.id, type: "render", ref_id: render.id });
  await dispatch(c.env, c.executionCtx, { type: "film-render", jobId: job.id, userId: user.id, projectId: project.id, renderId: render.id });
  return back();
});

/** Shorts out of it (src/film-shorts.ts, decision 175): what would stand by itself, the ones made, and one asked for. */
/** A shorter one of the same video (src/film-shorter.ts, decision 229). */
app.get("/p/:id/film/shorter", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const now = await filmNow(c.env.DB, project.id, plan), all = thoughts(watchFilm(now)), total = all.reduce((n, t) => n + t.secs, 0), lengths = all.length > 2 ? lengthsFor(total) : [], why = c.req.query("why");
  const on = lengths.find((l) => l.id === c.req.query("to")) ?? lengths.find((l) => l.id === "half") ?? lengths[0], got = shorter(all, `${project.title ?? ""} ${plan.claim ?? ""}`, on?.secs ?? total);
  return c.html(page({ title: project.title, view: "room", screenLabel: "Shorter", email: user.email }, renderShorter({ projectId: project.id, total, lengths, on: on?.id ?? "", all, keep: got.keep, why: got.why, ...(why && Object.hasOwn(SHORTER_WHY, why) ? { problem: why as keyof typeof SHORTER_WHY } : {}) })));
});
app.post("/p/:id/film/shorter", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? ""), db = c.env.DB;
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody({ all: true }), ticked = new Set([f.keep ?? []].flat().filter((x): x is string => typeof x === "string")), to = typeof f.to === "string" ? f.to.slice(0, 20) : "";
  const no = (why: keyof typeof SHORTER_WHY) => c.redirect(`/p/${project.id}/film/shorter?to=${encodeURIComponent(to)}&why=${why}`, 303);
  const film = watchFilm(await filmNow(db, project.id, plan)), all = thoughts(film), kept = all.filter((t) => ticked.has(t.at[0]));
  if (!kept.some((t) => t.said.length)) return no("none");
  if (kept.length === all.length) return no("all");
  const title = `${(project.title || "Untitled").slice(0, 120)}, ${fmtSecs(kept.reduce((n, t) => n + t.secs, 0))}`, script = scriptWith(film, new Set(kept.flatMap((t) => t.at)));
  /* Laid out once before anything is made, so a script that can't be leaves nothing behind. */
  try { scriptToFilm({ script, title }); } catch (x) { if (!(x instanceof ScriptError)) throw x; return no("bad"); }
  const copy = await duplicateProject(db, project.id, user.id, { title });
  if (!copy || !(await swapIn(db, copy.id, script, title, Date.now(), true))) return no("bad");
  return c.redirect(`/p/${copy.id}/film`, 303);
});
app.get("/p/:id/film/shorts", async (c) => {
  readFilmAhead(c);
  const x = await filmExport(c);
  if (!x) return c.notFound();
  const user = await requireUser(c), shots = x.parts.shots, words = (s: PlayShot): string => { const t = saidOn(s)?.text ?? s.sound.text ?? ""; return (t || s.title || "Nothing said").slice(0, 70); };
  return c.html(page({ title: x.project.title, view: "room", screenLabel: "Shorts", email: user.email }, renderShorts({
    projectId: x.project.id, picks: suggestShorts(shots), made: await madeShorts(c.env.DB, x.project.id), held: x.held, problem: c.req.query("why") ?? null, now: Date.now(),
    shots: shots.map((s, k) => ({ at: `${s.section}:${s.shot - 1}`, n: k + 1, scene: s.sceneTitle, text: words(s) })),
  })));
});
app.post("/p/:id/film/shorts", async (c) => {
  const x = await filmExport(c);
  if (!x) return c.notFound();
  const user = await requireUser(c), here = `/p/${x.project.id}/film/shorts`, f = await c.req.parseBody(), text = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : "").slice(0, 120), shots = x.parts.shots;
  if (x.held) return c.redirect(here, 303);
  const on = stretchAt(shots, { from: text("from"), till: text("till") });
  if (!on) return c.redirect(`${here}?why=back`, 303);
  const secs = shots.slice(on.a, on.b).reduce((n, s) => n + s.dur, 0);
  if (secs > SHORT_PICK_S || secs < 5) return c.redirect(`${here}?why=${secs < 5 ? "brief" : "long"}`, 303);
  const span = spanOf(shots, on.a, on.b), going = (await madeShorts(c.env.DB, x.project.id)).filter((m) => shortGoing(m, Date.now()));
  if (going.some((m) => m.from === span.from && m.till === span.till)) return c.redirect(here, 303);
  if (going.length >= 3) return c.redirect(`${here}?why=busy`, 303);
  const render = await createRender(c.env.DB, { user_id: user.id, project_id: x.project.id, format: "mp4_1080", aspect: "9:16", kind: SHORT_KIND });
  await c.env.DB.prepare("UPDATE renders SET span = ? WHERE id = ?").bind(JSON.stringify(span), render.id).run();
  const job = await createJob(c.env.DB, { user_id: user.id, type: "render", ref_id: render.id });
  await dispatch(c.env, c.executionCtx, { type: "film-short", jobId: job.id, userId: user.id, projectId: x.project.id, renderId: render.id });
  return c.redirect(here, 303);
});

/** A small copy of the film, to hear what is wrong with it before it is rendered (src/film-check.ts). Nobody else sees it, so a film held until its lines are read can still be checked. */
app.post("/p/:id/film/check", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (!plan) return c.redirect(`/p/${project.id}`, 303);
  const got = await askCheck(c.env.DB, user.id, project.id, await filmNow(c.env.DB, project.id, plan), (m) => dispatch(c.env, c.executionCtx, m));
  return c.redirect(`/p/${project.id}/film/export${got === "many" ? "?check=many" : ""}#sound`, 303);
});

/** How far along the one being made is: asked every few seconds by the page, which moves its bar and says what is left (src/ui/pages/film-export.ts). */
app.get("/p/:id/film/exporting", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const r = await latestFilmRender(c.env.DB, project.id), before = tookOf(await latestFilmRender(c.env.DB, project.id, { ready: true })), going = Boolean(r && (r.state === "queued" || r.state === "running"));
  return c.json({ going, state: r?.state ?? "none", pct: Math.max(0, Math.min(100, Math.round(r?.pct ?? 0))), ...(r && going ? exportSays(r, before, r.durationS ?? before?.lengthS ?? 300) : {}) }, 200, { "cache-control": "no-store" });
});
/** What the video is (src/film-treatment.ts), read, changed and agreed to. */
app.get("/p/:id/film/treatment", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { user, project, plan } = await filmFor(c, c.req.param("id") ?? "");
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const why = c.req.query("why");
  return c.html(page({ title: project.title, view: "room", screenLabel: "The plan", email: user.email }, renderTreatment({ projectId: project.id, kept: await treatments(c.env.DB, project.id), now: await filmNow(c.env.DB, project.id, plan), ...(why === "moved" || why === "bad" ? { problem: why } : {}) })));
});
app.post("/p/:id/film/treatment", async (c) => {
  await ensureV2Schema(c.env.DB);
  const { project, plan } = await filmFor(c, c.req.param("id") ?? ""), db = c.env.DB;
  if (!project) return c.notFound();
  if (!plan) return c.redirect(`/p/${project.id}/film`, 303);
  const f = await c.req.parseBody(), from = typeof f.from === "string" && f.from ? f.from : null, to = (why = "") => c.redirect(`/p/${project.id}/film/treatment${why ? `?why=${why}` : ""}`, 303);
  if (f.do === "agree") return to(from && (await agree(db, project.id, from)) ? "" : "moved");
  const kept = await treatments(db, project.id, 200), was = kept[0] ?? null;
  if ((was?.id ?? null) !== from) return to("moved");
  const next = f.do === "back" ? kept.find((k) => k.id === f.id)?.t ?? null : pressed(was?.t ?? EMPTY, f);
  if (!next) return to("bad");
  return to((await saveTreatment(db, project.id, next as Treatment, "person", f.do === "back" ? "Went back to an earlier plan" : "", from)) === "moved" ? "moved" : "");
});
/** "Email me when it's done", for the one being made. */
app.post("/p/:id/film/export/tell", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  await askTell(c.env.DB, project.id);
  return c.redirect(`/p/${project.id}/film/export#film`, 303);
});

app.get("/p/:id/film/export/:name", async (c) => {
  const x = await filmExport(c);
  if (!x) return c.notFound();
  const name = c.req.param("name") ?? "";
  /* The package is the film going out as much as a render is. */
  if (x.held) return c.text(x.held, 409);
  if (name.endsWith(".zip")) {
    return new Response(zip(x.files), { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${slug(x.project.title)}.zip"`, "cache-control": "no-store" } });
  }
  const f = x.files.find((y) => y.name === name);
  if (!f) return c.notFound();
  const type = name.endsWith(".json") ? "application/json" : name.endsWith(".srt") ? "application/x-subrip" : name.endsWith(".md") ? "text/markdown" : "text/plain";
  return new Response(f.data, { headers: { "content-type": `${type}; charset=utf-8`, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" } });
});

/**
 * A line marked as a claim, with what backs it (src/film-claims.ts): one of
 * Scout's finds in the scene, or a source of the person's own. A source
 * that is missing its link or its words comes back saying which; a claim
 * with no source at all is kept, and said to have nothing behind it.
 */
app.post("/p/:id/film/claim", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const back = (q = "") => c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}${q}#claim`, 303);
  if (text("claim") !== "1") {
    await setClaim(c.env.DB, project.id, plan, ref, { claim: false });
    return back();
  }
  const now = await filmNow(c.env.DB, project.id, plan);
  /* One of Fill's for the scene, or one Scout was sent to find for this line. */
  const find = text("find")
    ? (now.finds.find((x) => x.ledgerId === text("find") && x.ref.section === ref.section) ??
      (await claimSearches(c.env.DB, project.id)).get(`${ref.section}:${ref.i}`)?.finds.find((x) => x.ledgerId === text("find")))
    : undefined;
  let receipt: Receipt | null = null;
  if (find) receipt = receiptFromFind(find, atMoment(find.url, find.startS));
  else {
    const read = readReceipt({ url: text("url"), says: text("says"), from: text("from"), standing: text("standing") });
    if (read && "problem" in read) return back(`&why=${Object.entries(RECEIPT_PROBLEMS).find(([, says]) => says === read.problem)?.[0] ?? "words"}`);
    receipt = read ? read.receipt : null;
  }
  await setClaim(c.env.DB, project.id, plan, ref, { claim: true, receipt });
  return back();
});

/**
 * TELL A SHOT THE WAY IT WAS PITCHED, or as planned again (src/film-pitch.ts).
 * The pitches are worked out again here from the film as it is: a way is
 * taken only if it is one this scene is offered now, on the shot it is
 * offered for. It writes the shot rule the shot's own page writes.
 */
app.post("/p/:id/film/tell", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  const way = text("way");
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const back = `/p/${project.id}/film/scenes?scene=${encodeURIComponent(ref.section)}#ways`;
  const now = await filmNow(c.env.DB, project.id, plan);
  const sec = now.film.sections.find((x) => x.id === ref.section);
  const pitch = sec && isWay(way) ? pitchesFor(sec, photoOn(now.clips, sec)).find((p) => p.way === way && p.i === ref.i) : undefined;
  if (!pitch) return c.redirect(back, 303);
  const on = text("on") !== "0";
  if (on !== pitch.on) {
    await editShot(c.env.DB, project.id, plan, ref, tellEdit(pitch.way, on, sec!.blocks[ref.i].camera?.focus, sec!.blocks[ref.i], now.wide.photos && photoOn(now.clips, sec!)(ref.i) ? "table" : "in"));
  }
  return c.redirect(back, 303);
});

/**
 * A DOUBT, written or changed (src/film-doubts.ts): what someone who doesn't
 * believe the film would say, the claims the person says answer it, and how
 * they say it stands. `aside` sets one aside or brings it back; nothing is
 * deleted. A plain form, so the answer is the Argument tab again.
 */
/**
 * A line of the film is read, or that is taken back (src/film-review.ts).
 * The words that were on the page come with it and are what is kept, so a
 * line that changed between the page and the press is unread, as it should be.
 */
app.post("/p/:id/film/read", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  const plan = ref ? await getFilmPlan(c.env.DB, project.id) : null;
  /* Only a shot this film has: the mark is about a line of it. */
  if (ref && plan && text("said") && (await filmNow(c.env.DB, project.id, plan)).film.sections.some((s) => s.id === ref.section && ref.i < s.blocks.length)) await markRead(c.env.DB, project.id, ref, text("said"), text("read") !== "0");
  return c.redirect(`/p/${project.id}/film?lens=script&read=1#read`, 303);
});

app.post("/p/:id/film/doubt", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody({ all: true });
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const many = (k: string) => (Array.isArray(f[k]) ? (f[k] as unknown[]) : [f[k]]).filter((v): v is string => typeof v === "string");
  const back = (q = "") => c.redirect(`/p/${project.id}/film?lens=argument${q}#doubts`, 303);
  const id = text("id") || null;
  if (id && (text("aside") === "1" || text("aside") === "0")) {
    await setDoubtOn(c.env.DB, project.id, id, text("aside") === "0");
    return back();
  }
  const read = readDoubt({ text: text("text"), stands: text("stands"), claims: many("claim") });
  if ("why" in read) return back(`&why=${read.why}`);
  await saveDoubt(c.env.DB, project.id, read.doubt, id);
  return back();
});

const isMaker = (v: string): v is Maker => (MAKERS as readonly string[]).includes(v);

/** A shot's takes and drawings, as the shot page lists them: oldest first, numbered by when each was made, the one in the film marked. */
function shotChoices(now: Awaited<ReturnType<typeof filmNow>>, ref: { section: string; i: number }, kind: string) {
  const mine = <T extends { ref: { section: string; i: number } }>(xs: T[]) => xs.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i);
  const takes = mine(now.takes);
  const order = [...takes].sort((a, b) => a.at - b.at);
  /* What was made for the shot as it is now: pictures for a generated shot, drawings for a drawn one. */
  const drawings = mine(now.drawings).filter((d) => d.state === "done" && (kind === "gen" ? d.picture : d.drawing));
  const nameOf = (d: (typeof drawings)[number]) =>
    d.picture ? `Generated · ${isMaker(d.picture.maker) ? MAKER_TEXT[d.picture.maker].modelName : "a picture"}` : `${kind === "card" ? "Card" : "Drawn"} · ${DESIGNS[d.drawing!.design].name}`;
  return {
    takes: order.map((t) => ({ id: t.id, n: order.indexOf(t) + 1, secs: t.measuredMs ? t.measuredMs / 1000 : t.durMs ? t.durMs / 1000 : null, at: t.at, src: `/media/${t.r2Key}`, inFilm: takes.at(-1)?.id === t.id })),
    versions: [...drawings].sort((a, b) => a.at - b.at).map((d) => ({ id: d.id, name: nameOf(d), at: d.at, inFilm: drawings.at(-1)?.id === d.id })),
  };
}

/** Plan a different one / plan the next one: a new sitting from the film as it stands. The old plan is kept. */
app.post("/p/:id/film/sitting", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  if (plan) await planNewSitting(c.env.DB, project.id, await filmNow(c.env.DB, project.id, plan));
  return c.redirect(`/p/${project.id}/film?lens=todo`, 303);
});

/** Use this one / pick one to put it back (src/film-store.ts, pick). A rule; nothing is deleted. */
app.post("/p/:id/film/pick", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const back = (q: string) => c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}${q}#pick`, 303);
  if (text("take")) {
    const done = await pick(c.env.DB, project.id, plan, ref, { take: text("take") });
    if (!done) return back("");
    const order = (await filmNow(c.env.DB, project.id, plan)).takes.filter((t) => t.ref.section === ref.section && t.ref.i === ref.i).sort((a, b) => a.at - b.at);
    return back(`&take=${order.findIndex((t) => t.id === text("take")) + 1}`);
  }
  if (text("drawing")) return back((await pick(c.env.DB, project.id, plan, ref, { drawing: text("drawing") })) ? "&picked=drawing" : "");
  return back("");
});

/**
 * PASTE A LINK (src/film-store.ts, pasteLink): where a shot's real picture
 * is, said by the person. A rule, read as a find for the shot, so it waits
 * for their eye like anything that comes back. Linked, never downloaded.
 */
app.post("/p/:id/film/link", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const back = (q: string) => c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}${q}#link`, 303);
  const read = readLink({ url: text("url"), when: text("when") });
  if (!read) return back("");
  if ("problem" in read) return back(`&why=${read.problem.startsWith("A link") ? "url" : "when"}`);
  /* A shot that isn't in the film, or is drawn, takes no link (the form is only on shots that do): nothing is said to have been linked. */
  const shot = plan.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!shot) return c.redirect(`/p/${project.id}/film`, 303);
  if (!isReal(shot.picture.kind)) return back("");
  const pasted = await pasteLink(c.env.DB, project.id, plan, ref, read.link);
  /* Checked as it's pasted (src/link-check.ts): there, gone or not reached, and what it is — never its words, and nothing downloaded. A check that can't be kept doesn't lose the paste. */
  if (pasted) await recordLinkCheck(c.env.DB, project.id, read.link.url, await checkLink(read.link.url, read.link.atS ?? null)).catch((e) => console.warn(`[link] a check of a pasted link wasn't kept: ${e instanceof Error ? e.message : String(e)}`));
  return back("&linked=1");
});

/**
 * FIND IT FROM WHAT WAS SAID (src/said-find.ts, decision 67): a line as it
 * is remembered and who said it, looked for on the web by Claude on the
 * person's own key. Written down first, then asked in a job; the shot's page
 * looks again until it has an answer. With no key nothing is sent and the
 * page says where one goes.
 */
app.post("/p/:id/film/said", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const ref = shotRef(text("at"));
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  const shotKey = `${ref.section}:${ref.i}`;
  const back = (q: string) => c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(shotKey)}${q}#said`, 303);
  const shot = plan.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
  if (!shot) return c.redirect(`/p/${project.id}/film`, 303);
  if (!isReal(shot.picture.kind) || !c.env.OWN_ANTHROPIC_KEY?.trim()) return back("");
  const said = tidySaid(text("said"), SAID_MAX), who = tidySaid(text("who"), WHO_MAX);
  if (said.split(" ").filter((w) => w.length > 1).length < 3) return back("&why=said");
  const ask = await askSaid(c.env.DB, project.id, shotKey, said, who);
  if (ask.send) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "said-search", ref_id: ask.id });
    await dispatch(c.env, c.executionCtx, { type: "film-said", jobId: job.id, userId: user.id, projectId: project.id, id: ask.id });
  }
  return back("");
});

/** A shot put back as planned, or only its old words. The edits are switched off, never deleted. */
app.post("/p/:id/film/shot/back", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const plan = await getFilmPlan(c.env.DB, project.id);
  const f = await c.req.parseBody();
  const ref = shotRef(typeof f.at === "string" ? f.at : null);
  if (!plan || !ref) return c.redirect(`/p/${project.id}/film`, 303);
  await shotBack(c.env.DB, project.id, ref, f.which === "line" ? "line" : "all", plan.acts.length);
  return c.redirect(`/p/${project.id}/film/shot?at=${encodeURIComponent(`${ref.section}:${ref.i}`)}`, 303);
});

/**
 * A film from your own script (src/film-script.ts). The form posts here and
 * lands on the film; a script that can't be laid out comes back on the form,
 * with why, and with what was typed still in it.
 */
app.get("/film/new", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  /* A sentence sent here from Home (POST /api/begin, an essay with no footage to plan from) arrives in the box it would have been typed in. */
  const topic = (c.req.query("topic") ?? "").slice(0, TOPIC_MAX);
  /* From the room's essay door (src/door.ts): the draft is asked for at once, so one sentence is all it took. */
  const go = Boolean(topic) && c.req.query("go") === "1";
  return c.html(page({ title: "Start from your script", view: "room", screenLabel: "New video", email: user.email }, renderFilmNew(topic ? { topic, fromHome: !go, drafting: go, told: toldAsked(c.req.query("told")) } : { told: toldAsked(c.req.query("told")) })));
});

app.post("/film/new", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const input = { title: text("title").slice(0, 140), claim: text("claim").slice(0, 300), script: text("script") };
  /* Not a script yet: said, with the offer to have it sorted, before anything is made of it (src/pile.ts, looseIn). A pile's own script was sorted already. */
  const notYet = text("asis") === "1" || text("pile") ? 0 : looseIn(input.script);
  if (notYet) return c.html(page({ title: "Start from your script", view: "room", screenLabel: "New video", email: user.email }, renderFilmNew({ ...input, script: input.script.slice(0, SCRIPT_MAX), loose: notYet, told: toldAsked(f.told) })), 422);
  try {
    const id = await createFilmFromScript(c.env.DB, user.id, { ...input, script: await withKept(c.env.DB, user.id, input.script) });
    /* How it is told, chosen on the form: two film-wide rules, there to read and switch under Rules (decision 61). */
    await setTold(c.env.DB, id, toldAsked(f.told));
    if (text("pile")) await pileFor(c.env.DB, text("pile"), user.id, id);
    /* "Then direct it and fill it": the director decides what every shot shows, and the crew goes out for it after (src/film-crew-send.ts). */
    if (text("make") === "1") {
      const job = await createJob(c.env.DB, { user_id: user.id, type: "stage", ref_id: id });
      await dispatch(c.env, c.executionCtx, { type: "stage", jobId: job.id, userId: user.id, projectId: id, thenFill: true });
    }
    return c.redirect(`/p/${id}/film`, 303);
  } catch (e) {
    if (!(e instanceof ScriptError)) throw e;
    return c.html(page({ title: "Start from your script", view: "room", screenLabel: "New video", email: user.email }, renderFilmNew({ ...input, script: input.script.slice(0, SCRIPT_MAX), problem: e.message, told: toldAsked(f.told) })), 422);
  }
});

/*
 * A PILE, SORTED INTO A SCRIPT (src/pile.ts, decision 78). Everything done to
 * one is a post to it. Nothing is a film until the script is sent on to
 * /film/new, or to the change-script page of a film there already is.
 */
const PILE_BODY_MAX = 40 * 1024 * 1024;
/** What came in the box, read: each thing as words, and why for each that couldn't be. */
async function pileIn(c: Ctx, f: Record<string, unknown>): Promise<{ docs: PileDoc[]; problems: string[] }> {
  const env = c.env, docs: PileDoc[] = [], problems: string[] = [], whys: string[] = [], files = ([] as unknown[]).concat(f.files ?? []).filter((x): x is File => x instanceof File && Boolean(x.name));
  for (const file of files) {
    const r = await readPileFile(env.AI as never, file);
    if ("doc" in r) docs.push(r.doc);
    else { problems.push(r.problem); if (r.why) whys.push(r.why); }
  }
  /* Why the converter refused a file, in its own words, on the answer to the person whose file it was: the one way to see it from the page. */
  if (whys.length) c.header("x-pile-why", whys.join(" | ").slice(0, 400));
  const typed = pasted(typeof f.text === "string" ? f.text : "");
  if (typed) docs.push(typed);
  /* Sent on from a page a script is pasted into, as what it is called there. */
  const script = pasted(typeof f.script === "string" ? f.script : "");
  if (script) docs.push({ name: (typeof f.title === "string" && f.title.trim().slice(0, 140)) || script.name, text: script.text });
  if (!docs.length && !problems.length) problems.push("Choose a file or paste something first.");
  return { docs, problems };
}
const pileTooBig = (c: Ctx): boolean => Number(c.req.header("content-length")) > PILE_BODY_MAX;
const PILE_TOO_BIG = "That’s too much to send at once. Put in a few files at a time.";
async function pilePage(c: Ctx, user: { id: string; email: string }, id: string, more: Partial<PilePageData> = {}, status: 200 | 422 = 200) {
  const pile = await getPile(c.env.DB, id, user.id);
  if (!pile) return c.notFound();
  const v = c.req.query("v");
  return c.html(page({ title: pile.title, view: "room", screenLabel: "Pile", email: user.email }, renderPile({ pile, key: Boolean(c.env.OWN_ANTHROPIC_KEY?.trim()), films: await listFilms(c.env.DB, user.id), view: v === "sort" || v === "write" ? v : null, away: c.req.query("away") === "1", ...more })), status);
}
async function pilesPage(c: Ctx, user: { id: string; email: string }, forId: string, problems: string[] = [], status: 200 | 422 = 200) {
  const into = forId ? await getProject(c.env.DB, forId, user.id) : null;
  return c.html(page({ title: "Sort a pile into a video", view: "room", screenLabel: "Piles", email: user.email }, renderPiles({ piles: await pilesOf(c.env.DB, user.id), problems, into })), status);
}
app.get("/pile", async (c) => {
  await ensureV2Schema(c.env.DB);
  return pilesPage(c, await requireUser(c), c.req.query("for") ?? "");
});
app.post("/pile", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (pileTooBig(c)) return pilesPage(c, user, "", [PILE_TOO_BIG], 422);
  const f = await c.req.parseBody({ all: true }), { docs, problems } = await pileIn(c, f), into = typeof f.for === "string" ? f.for : "";
  if (!docs.length) return pilesPage(c, user, into, problems, 422);
  const id = await makePile(c.env.DB, user.id, docs, into && (await getProject(c.env.DB, into, user.id)) ? into : null);
  /* What couldn't be read is said on the pile it isn't in. */
  return problems.length ? pilePage(c, user, id, { problems }) : c.redirect(`/pile/${id}`, 303);
});
/** The piles there are, for the checks to find one by (scripts/surfaces.cjs), as /api/plans is. */
app.get("/api/piles", async (c) => {
  await ensureV2Schema(c.env.DB);
  return c.json({ piles: await pilesOf(c.env.DB, (await requireUser(c)).id) });
});
app.get("/pile/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  return pilePage(c, await requireUser(c), c.req.param("id"));
});
app.post("/pile/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), pile = await getPile(c.env.DB, c.req.param("id"), user.id);
  if (!pile) return c.notFound();
  if (pileTooBig(c)) return pilePage(c, user, pile.id, { problems: [PILE_TOO_BIG] }, 422);
  const f = await c.req.parseBody({ all: true }), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), back = (q = "") => c.redirect(`/pile/${pile.id}${q}`, 303);
  switch (text("do")) {
    case "add": {
      const { docs, problems } = await pileIn(c, f);
      if (docs.length && !(await setDocs(c.env.DB, pile, [...pile.docs, ...docs]))) problems.push("This pile has been sorted already. Start again with the same pile to add to it.");
      return problems.length ? pilePage(c, user, pile.id, { problems }, 422) : back();
    }
    case "off":
    case "on":
      await setDocs(c.env.DB, pile, switchDoc(pile, Number(text("i")), text("do") === "off"));
      return back();
    case "sort":
    case "write": {
      const work = text("do") as "sort" | "write";
      if (!c.env.OWN_ANTHROPIC_KEY?.trim()) return back();
      const ask = await askPile(c.env.DB, pile, work);
      if (ask.why) return pilePage(c, user, pile.id, { problems: [ask.why] }, 422);
      if (ask.send) {
        const job = await createJob(c.env.DB, { user_id: user.id, type: "pile", ref_id: pile.id });
        await dispatch(c.env, c.executionCtx, { type: "pile", jobId: job.id, userId: user.id, id: pile.id, work });
      }
      return back();
    }
    case "asis": {
      const whole = finished(pile);
      if (whole) await saveScript(c.env.DB, pile, "sort", whole.text);
      return back();
    }
    case "save":
      await saveScript(c.env.DB, pile, text("which") === "write" ? "write" : "sort", text("script").slice(0, SCRIPT_MAX));
      return c.body(null, 204);
    case "same":
      return c.redirect(`/pile/${await makePile(c.env.DB, user.id, pile.docs, pile.projectId)}`, 303);
    case "away":
    case "back":
      await putPileAway(c.env.DB, pile.id, user.id, text("do") === "away");
      return back(text("do") === "away" ? "?away=1" : "");
    case "into": {
      const project = await getProject(c.env.DB, text("into"), user.id), script = text("script").slice(0, SCRIPT_MAX);
      if (!project) return back();
      await saveScript(c.env.DB, pile, text("which") === "write" ? "write" : "sort", script);
      await pileFor(c.env.DB, pile.id, user.id, project.id);
      try {
        return await scriptPage(c, project, user.email, { script, seen: await seeSwap(c.env.DB, project.id, script, project.title || "Untitled") });
      } catch (e) {
        if (!(e instanceof ScriptError)) throw e;
        return scriptPage(c, project, user.email, { script, problem: e.message }, 422);
      }
    }
  }
  return back();
});

/*
 * CLAUDE, CONNECTED (decision 80). Three groups of doors, none of them under
 * /api and none of them reading a cookie but the page that asks:
 *
 *   /.well-known/…   where an app finds out how to sign somebody in
 *   /oauth/…         the sign-in itself (src/connect-auth.ts)
 *   /mcp             what a connected app says and hears (src/connect-mcp.ts)
 *
 * The address an app is told is the site's one public address, never the
 * request's own, so a key is for one thing whatever name the request came by.
 * On a development machine it is the machine's.
 */
function siteOf(c: Ctx): string {
  const u = new URL(c.req.url);
  return (u.hostname === "localhost" || u.hostname === "127.0.0.1" ? u.origin : c.env.APP_ORIGIN || u.origin).replace(/\/+$/, "");
}
/*
 * ANY PAGE MAY CALL THESE, and none can do anything by it: every one of them
 * is answered from what is in the request (a code, a key), never from a
 * cookie, so a page somewhere else has nothing of the person's to ride on.
 * That is why the protocol's warning about checking where a request came from
 * (it is about servers on a person's own machine) asks nothing more here.
 */
const OPEN = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id", "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-expose-headers": "www-authenticate", "cache-control": "no-store" } as const;
for (const path of ["/.well-known/oauth-protected-resource", `/.well-known/oauth-protected-resource${MCP_PATH}`, "/.well-known/oauth-authorization-server", "/oauth/register", "/oauth/token", MCP_PATH]) app.options(path, (c) => c.body(null, 204, OPEN));
for (const path of ["/.well-known/oauth-protected-resource", `/.well-known/oauth-protected-resource${MCP_PATH}`]) app.get(path, (c) => c.json(protectedResource(siteOf(c)), 200, OPEN));
app.get("/.well-known/oauth-authorization-server", (c) => c.json(serverMetadata(siteOf(c)), 200, OPEN));

const oauthNo = (c: Ctx, e: unknown) => {
  if (!(e instanceof OAuthError)) throw e;
  return c.json({ error: e.error, error_description: e.message }, e.status, { ...OPEN, ...(e.status === 401 ? { "www-authenticate": "Basic" } : {}) });
};
/** An app registering itself. A few an hour from one place is every honest use there is. */
app.post("/oauth/register", async (c) => {
  await ensureV2Schema(c.env.DB);
  const limit = await rateLimit(c.env.DB, `oauth-register:${c.req.header("cf-connecting-ip") ?? "local"}`, { max: 30, windowS: 3600 });
  if (!limit.ok) return c.json({ error: "temporarily_unavailable", error_description: "Too many registrations from here. Try again later." }, 429, { ...OPEN, "retry-after": String(limit.retryAfterS) });
  try {
    return c.json(await registerClient(c.env.DB, await c.req.json().catch(() => null)), 201, OPEN);
  } catch (e) {
    return oauthNo(c, e);
  }
});

/** Where a sign-in that has just worked goes: on to the page that was asking, when there is one, and that is forgotten. */
function afterSignIn(c: Ctx): string {
  const to = nextFrom(c.req.header("cookie"));
  if (to) c.header("set-cookie", nextCookie("", new URL(c.req.url).protocol === "https:"), { append: true });
  return to ?? "/";
}

app.get("/oauth/authorize", async (c) => {
  await ensureV2Schema(c.env.DB);
  const url = new URL(c.req.url), user = await currentUser(c.env, c.req.header("cookie"));
  if (!user) {
    c.header("set-cookie", nextCookie(`${url.pathname}${url.search}`, url.protocol === "https:"));
    return c.redirect("/signin", 302);
  }
  const site = siteOf(c), asked = await readAsk(c.env.DB, url.searchParams, site);
  /* Never in a frame: a page around it could put its own button under the person's finger. */
  const alone = { "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" };
  if ("stop" in asked) return c.html(page({ title: ALLOW.stopHead, view: "room", screenLabel: "Connect", email: user.email }, renderConnectStop(asked.stop)), 400, alone);
  if ("back" in asked) return c.redirect(asked.back, 302);
  const until = Date.now() + ASK_MS, query = url.searchParams.toString();
  return c.html(page({ title: `Connect ${asked.ok.client.name}`, view: "room", screenLabel: "Connect", email: user.email }, renderAllow({ name: asked.ok.client.name, redirect: asked.ok.redirect, query, until, mark: await askMark(secretOf(c.env), user.id, query, until) })), 200, alone);
});
app.post("/oauth/authorize", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await currentUser(c.env, c.req.header("cookie"));
  if (!user) return c.redirect("/signin", 302);
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), query = text("q"), site = siteOf(c);
  const stop = (why: string) => c.html(page({ title: ALLOW.stopHead, view: "room", screenLabel: "Connect", email: user.email }, renderConnectStop(why)), 400);
  /* The page's own mark, or it wasn't our page that was pressed. */
  if (!(await askMarked(secretOf(c.env), user.id, query, Number(text("until")), text("mark")))) return stop(ALLOW.late);
  const asked = await readAsk(c.env.DB, new URLSearchParams(query), site);
  if ("stop" in asked) return stop(asked.stop);
  if ("back" in asked) return c.redirect(asked.back, 303);
  if (text("choice") !== "allow") return c.redirect(backWith(asked.ok.redirect, site, { error: "access_denied", error_description: "The person chose not to connect." }, asked.ok.state), 303);
  return c.redirect(backWith(asked.ok.redirect, site, { code: await allow(c.env.DB, user.id, asked.ok) }, asked.ok.state), 303);
});
app.post("/oauth/token", async (c) => {
  await ensureV2Schema(c.env.DB);
  try {
    return c.json(await token(c.env.DB, new URLSearchParams(await c.req.text()), c.req.header("authorization"), siteOf(c)), 200, { ...OPEN, pragma: "no-cache" });
  } catch (e) {
    return oauthNo(c, e);
  }
});

/** A connection switched off, from Settings. */
app.post("/settings/claude", async (c) => {
  const user = await requireUser(c), f = await c.req.parseBody();
  if (f.do === "scouts") { await ensureV2Schema(c.env.DB); await setScoutLeave(c.env.DB, user.id, Number(f.n)); return c.redirect("/settings#claude", 303); }
  const went = await disconnect(c.env.DB, user.id, typeof f.id === "string" ? f.id : "");
  return c.redirect(`/settings${went ? "?claude=off" : ""}#claude`, 303);
});

app.post(MCP_PATH, async (c) => {
  await ensureV2Schema(c.env.DB);
  const site = siteOf(c), who = await keyUser(c.env.DB, c.req.header("authorization"));
  const rpcNo = (status: 400 | 401 | 429, code: number, message: string, more: Record<string, string> = {}) => c.json({ jsonrpc: "2.0", id: null, error: { code, message } }, status, { ...OPEN, ...more });
  /* No key, or one that has run out or been switched off: told where to start, in the header the protocol reads. */
  if (!who) return rpcNo(401, MCP_E.request, "Sign in to Aldershot to use this.", { "www-authenticate": challenge(site, c.req.header("authorization") ? "invalid_token" : undefined) });
  const limit = await rateLimit(c.env.DB, `mcp:${who.userId}`, { max: 300, windowS: 300 });
  if (!limit.ok) return rpcNo(429, MCP_E.request, "Too many requests. Wait a little.", { "retry-after": String(limit.retryAfterS) });
  const raw = await c.req.text();
  if (raw.length > 1_000_000) return rpcNo(400, MCP_E.request, "That message is too long.");
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return rpcNo(400, MCP_E.parse, "Not JSON."); }
  const out = await mcpAnswer(body, (name) => c.req.header(name), connectServer(c.env.DB, who.userId, who.grant, site, (id, tiles) => lookSheet(c.env, id, tiles), c.env.MEDIA, undefined, (m) => dispatch(c.env, c.executionCtx, m), (id, key, w) => watchSheet(c.env, id, key, w), { get: (u, init) => fetch(u, init), pixabay: () => serviceKey(c.env, who.userId, "pixabay"), claude: () => scoutKeyed(c, who.userId), eyes: eyesOn(c.env, who.userId), draw: drawerOn(c.env, who.userId) }));
  return out.body === undefined ? c.body(null, out.status as 202, OPEN) : c.json(out.body, out.status as 200, OPEN);
});
/* Nothing is streamed and nothing is kept between requests, so there is nothing to listen to and no session to end. */
app.on(["GET", "DELETE"], MCP_PATH, (c) => c.body(null, 405, { ...OPEN, allow: "POST" }));

/* One file from a connected chat (src/file-drop.ts). The word in the address is the whole of its leave: no cookie is read, and what it may do was settled when it was made. */
app.on(["POST", "PUT"], "/drop/:word", async (c) => {
  await ensureV2Schema(c.env.DB);
  const told = (status: 400 | 404 | 409 | 413 | 415 | 429 | 200, says: string) => c.text(`${says}\n`, status, { "cache-control": "no-store" });
  const limit = await rateLimit(c.env.DB, `drop:${c.req.header("cf-connecting-ip") ?? "local"}`, { max: 120, windowS: 3600 });
  if (!limit.ok) return told(429, "Too many files from here. Wait a little.");
  const word = c.req.param("word") ?? "";
  if (!/^[\w-]{43}$/.test(word)) return told(404, "That isn't an address to send a file to.");
  const got = await takeDrop(c.env, word, Number(c.req.header("content-length")) || 0, () => c.req.arrayBuffer());
  if (!got.ok) return told(got.status, got.says);
  /* What an upload on the page starts: the beat of a track, and the part of a photo to show. */
  if (got.musicId) await sendTempo(c.env, c.executionCtx, got.userId, got.projectId, got.musicId).catch((e) => console.error("[drop] the beat wasn't asked for", e));
  const plan = got.photo ? await getFilmPlan(c.env.DB, got.projectId) : null;
  if (plan) await askFrames(c.env.DB, (m) => dispatch(c.env, c.executionCtx, m), got.userId, got.projectId, await filmNow(c.env.DB, got.projectId, plan)).catch(() => false);
  return told(200, got.says);
});

/*
 * A FIRST DRAFT FROM A SENTENCE (src/film-draft.ts). It comes back as the
 * same page with the draft in the box: no project is made and nothing is a
 * film until the person presses "Lay it out" on words they have read.
 */
app.post("/film/draft", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const topic = (typeof f.topic === "string" ? f.topic : "").slice(0, TOPIC_MAX);
  const show = (d: Parameters<typeof renderFilmNew>[0], status: 200 | 400 | 402 | 503 = 200) =>
    c.html(page({ title: "Start from your script", view: "room", screenLabel: "New video", email: user.email }, renderFilmNew({ topic, told: toldAsked(f.told), ...d })), status);
  /* A model call the person asked for: the same brake as the others (a free account's is the brake itself, src/spend.ts). */
  const limit = await underAsk(c.env.DB, user.id, Date.now(), payFirst(c.env));
  if (!limit.allowed) return show({ topicProblem: limit.says }, 402);
  const out = await draftFilm(c.env, user.id, topic);
  if ("problem" in out) return show({ topicProblem: out.problem }, out.problem === DRAFT_PROBLEMS.away ? 503 : 400);
  return show({ title: out.title, claim: out.claim, script: out.script, drafted: draftNote(out) });
});

app.post("/api/film/scene", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.redirect(`/p/${await openSampleScene(c.env.DB, user.id)}/film`, 303);
});

app.post("/api/film/sample", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const id = await openSampleFilm(c.env.DB, user.id);
  return c.redirect(`/p/${id}/film`, 303);
});

/**
 * PUT ONE OF SCOUT'S FINDS IN THIS CUT, OR TAKE IT OUT.
 *
 * In is openMissions — the same call /api/begin makes for a find attached in
 * the room — so the find rides into the cut as a ghost until the file is
 * brought: one way in, whichever door. Out leaves the row, dropped (invariant
 * 6), and in again re-opens that same row. A file already in hand is not
 * taken out from here.
 *
 * The id is a claim until it is joined back to this user's own projects
 * (minesOwn), as every ledger id off a form is.
 */
app.post("/p/:id/footage/finds/:ledgerId/:move", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const id = c.req.param("ledgerId") ?? "";
  const move = c.req.param("move");
  if (move !== "in" && move !== "out") return c.notFound();
  if (!(await minesOwn(c.env.DB, user.id, [id])).has(id)) return c.notFound();
  if (move === "in") await openMissions(c.env.DB, project.id, [id]);
  else await dropMission(c.env.DB, project.id, id);
  /* The board's Attach comes back to the board. */
  return c.redirect(
    c.req.query("back") === "scout" ? `/p/${project.id}/scout` : c.req.query("back") === "cut" ? `/p/${project.id}/cut${move === "in" ? `#g-${encodeURIComponent(id)}` : ""}` : `/p/${project.id}/footage#f-${encodeURIComponent(id)}`,
    303,
  );
});

/**
 * A PROJECT'S OWN ADDRESS: /p/<id>, and it opens whatever the project is.
 *
 * Home's cards have linked here since they were made (22 Dec), and there was
 * no such route: every card led to "nothing at this address", so nobody
 * could open a project from the page built for opening projects. Nothing
 * pressed one. scripts/check-presses.cjs does now, and scripts/check-links.cjs
 * follows every link on every surface.
 */
app.get("/p/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.notFound();
  return c.redirect(`/p/${project.id}/${(await getFilmPlan(c.env.DB, project.id)) ? "film" : project.kind === "collection" ? "material" : "cut"}`, 302);
});

app.get("/p/:id/:stagePath", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const stage = c.req.param("stagePath");
  if (!EDITOR_PATHS.has(stage)) return c.notFound();

  /*
   * WHICH READING. /p/:id/script was one of four legacy stage aliases that all
   * rendered the same block view; it is the script view now, which is what the
   * word always meant. ?view= is honoured too, the same shape Footage's ?tab=
   * uses, so the blocks endpoint can ask for a matching slice.
   */
  const view: CutView =
    stage === "footage" || c.req.query("view") === "footage" ? "footage"
    : stage === "script" || c.req.query("view") === "script" ? "script"
    /* `shorts` was already in EDITOR_PATHS and rendered the blocks view —
       a tab the product answered and did not have. It has one now. */
    : stage === "shorts" || c.req.query("view") === "shorts" ? "shorts"
    /* The canvas's fifth lens: the rules, in the centre. */
    : stage === "rules" || c.req.query("view") === "rules" ? "rules"
    : "blocks";

  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.notFound();

  /* A film is drawn on its own page. Every list in the product links a
     project to /cut, so this is where those links find it. */
  if (await getFilmPlan(c.env.DB, project.id)) return c.redirect(`/p/${project.id}/film`, 302);
  /* And one still being collected has no cut to draw. */
  if (project.kind === "collection") return c.redirect(`/p/${project.id}/material`, 302);

  const source = project.source_id ? await getSource(c.env.DB, project.source_id, user.id) : null;

  /* The video you are about to edit goes to the front of the proxy queue.
     The hourly backfill does two at a time, so without this the copy for the
     one video you actually opened could sit hours behind ones you were never
     going to touch. */
  if (source) await proxyFirst(c.env, c.executionCtx, source);
  /* A cut of one video with rules is its moments in the engine's order (decision 53): made from them once, if they never have been. */
  await settleOneVideo(c.env, project, user.id);
  const byRules = !!project.source_id && (await madeByRules(c.env.DB, project.id));

  const [segments, beats, clips, job, passes] = await Promise.all([
    source ? getSegments(c.env.DB, source.id) : Promise.resolve([]),
    getBeats(c.env.DB, project.id),
    /* The model's opinion of this footage, attached to the blocks it covers
       rather than rendered as a separate list of "clips". */
    source ? listClipsForSource(c.env.DB, source.id, user.id) : Promise.resolve([]),
    latestJobFor(c.env.DB, project.id, user.id, ["score", "pass"]),
    /* What has been asked of this cut and what came of it. Written since the
       first pass ever ran; read here for the first time. */
    passLog(c.env.DB, project.id),
  ]);
  /* And what was said in words, beside the passes (src/cut-chat.ts). */
  const cutTalkLines = await cutTalk(c.env.DB, project.id);

  const cuts = parseCuts(project.cuts);
  const blocks = (
    await blocksForProject(c.env.DB, project, user.id, {
      segments,
      posterKey: source?.poster_r2_key ?? null,
      scores: clips.map((cl) => ({ start_ms: cl.start_ms, end_ms: cl.end_ms, score: cl.score, why: cl.why })),
    })
  ).blocks;

  const renders = await listRenders(c.env.DB, project.id, user.id);

  /* The ghosts in this cut — put in from Footage, the board or the
     conversation, no file yet — said in its notes on the Cut and Words
     lenses, and on the Cut lens drawn in their threads, with the headings
     that name those threads (src/cut-threads.ts, src/ghost-place.ts). */
  const openNow =
    view === "blocks" || view === "script"
      ? (await openGhosts(c.env.DB, project.id)).map((g) => ({ ledgerId: g.ledgerId, quote: g.quote, inS: g.inS, url: g.url }))
      : [];
  const byThread = view === "blocks" ? await cutThreadHeads(c.env.DB, project, user.id, blocks, openNow) : { heads: {}, ghosts: openNow };

  return c.html(
    page(
      { title: `${project.title} — Aldershot`, view: "cut", screenLabel: "Cutting room", email: user.email },
      renderCut({
        pictures: await picSets(c.env.DB, project.id),
        projectId: project.id,
        /* Whether the cut has a sentence for Scout to go by (a cut of one video has none): the panel asks for one when it hasn't. */
        hasBrief: Boolean((project.brief ?? "").trim()),
        /* What "Use these rules on another video" answered when it made no cut (src/recipe.ts): a code in the address, our sentence on the page. */
        rulesSaid: RULES_SAID[c.req.query("rules") ?? ""] ?? null,
        /* Save the recipe: the box starts with the cut's own title; the one just saved is named from its row, never from the address. */
        recipeName: project.title,
        recipes: view === "rules" ? (await recipesOf(c.env.DB, user.id)).map((r) => ({ id: r.id, name: r.name, rules: r.rules.length })) : [],
        recipeSaved: c.req.query("saved") ? ((await recipeOf(c.env.DB, user.id, c.req.query("saved") as string))?.name ?? null) : null,
        /* The videos this cut is made of, for the lettered chips beside the
           title. A cut of one recording is that recording; an assembled one
           is whatever its beats pull from, in the order it uses them. */
        sources: await sourcesInCut(c.env.DB, project.id, project.source_id),
        /* Which video each block is from, for the strip under the player —
           the same ordered list the chips colour by, so the two agree. */
        blockSource: await blockSources(c.env.DB, project.id),
        /* A heading over each thread, when the cut runs one thread at a time
           (src/cut-threads.ts). Only the Cut lens draws them. */
        threadHeads: byThread.heads,
        /* Scout's finds for this cut: Footage's "From outside your
           footage", and the conversation's second proposal on every lens. */
        finds: await findsForCut(c.env.DB, project.id),
        /* Where the home downloader is with each ghost (src/home-fetch.ts), the owner's alone. */
        fetching: await missionFetching(c.env.DB, user, project.id),
        /* What the cut takes, counted (src/cut-takes.ts): said only when something from outside is in it. */
        needs: await (async () => {
          const t = await takesFor(c.env.DB, user.id, project.id);
          const own = blocks.filter((b: Block) => !b.struck);
          return whatItTakes({ ownClips: own.length, ownSecs: own.reduce((a: number, b: Block) => a + Math.max(0, b.end_ms - b.start_ms), 0) / 1000, ...t }, Date.now()).map((x) => x.says);
        })(),
        /* The ghosts in this cut, each in its thread where the cut gives it
           one, and after the cut where it doesn't. */
        ghosts: byThread.ghosts,
        /* Every project, for the switcher beside the title — the caret the
           prototype puts there, which the build had no control for. */
        projects: (await listProjects(c.env.DB, user.id)).map((p) => ({
          id: p.id,
          title: p.title,
          runtime_s: p.runtime_s,
          poster_r2_key: p.poster_r2_key,
          updated_at: p.updated_at,
          next_action: p.next_action,
        })),
        askMode: await readMode(c.env.DB, user.id),
        /* Which short the workbench is showing. A URL rather than client
           state: the back button works, a link to one short is a link to one
           short, and the crawl can reach it. */
        shortId: c.req.query("short") ?? null,
        shortSkips: [...(await shortSkips(c.env.DB, project.id))],
        shortLen: c.req.query("len") ?? null,
        shortCount: Number(c.req.query("count")) || null,
        title: project.title,
        sourceId: source?.id ?? null,
        /* A cut of one video whose rules make it (decision 53): its moments are the cut, so the opening counts them like a library cut's. */
        byRules,
        sourceTitle: source?.title ?? null,
        /* The editing copy when there is one — see playableKey. The RENDER
           still reads r2_key; this is only what you watch. */
        sourceKey: source ? playableKey(source) : null,
        /* The video's own shape, measured by the proxy pass. Without it a
           vertical source is drawn into a landscape box — see aspectOf. */
        aspect: source ? aspectOf(source) : undefined,
        posterKey: source?.poster_r2_key ?? null,
        blocks,
        beats,
        /*
         * THE TAKES, only where there is more than one to choose between.
         *
         * A list of one is a list of nothing, and the rest of this product
         * goes absent rather than printing a count of one. Loaded per
         * recorded beat rather than in one query because a cut has a handful
         * of beats, not hundreds, and the join is per beat by design — see
         * listTakes, which checks ownership through the project on each.
         */
        takes: Object.fromEntries(
          (
            await Promise.all(
              beats
                .filter((bt) => bt.media_r2_key)
                .map(async (bt) => [bt.id, await listTakes(c.env.DB, bt.id, user.id)] as const),
            )
          )
            .filter(([, list]) => list.length > 1)
            .map(([id, list]) => [
              id,
              list.map((t) => ({ id: t.id, dur_ms: t.dur_ms, verdict: t.verdict, chosen: t.chosen })),
            ]),
        ),
        cuts,
        view,
        windowSize: BLOCK_WINDOW,
        /*
         * WHAT THE CUT IS, in the line the centre column opens with. The
         * same numbers the bottom bar carries, said where you are reading
         * rather than where you scroll to.
         */
        cutLine: (() => {
          const live = blocks.filter((b) => !b.struck);
          const runtime = live.reduce((n, b) => n + Math.max(0, b.end_ms - b.start_ms), 0);
          const videos = new Set(live.map((b) => b.mediaKey ?? "own")).size;
          return [
            hms(runtime / 1000),
            `${live.length} block${live.length === 1 ? "" : "s"}`,
            source ? source.title : `from ${videos} video${videos === 1 ? "" : "s"}`,
          ].join(" · ");
        })(),
        /*
         * What the clean-ups would actually do, counted from THIS transcript.
         *
         * "A chip whose number cannot be computed honestly yet shows its
         * descriptive text and is disabled, rather than displaying a plausible
         * fabricated count" — and these can be computed honestly, so they are.
         * fillerCuts and pauseCuts find the real words and the real gaps;
         * timeSaved runs both through the same playableRanges the render is
         * built from, so "-0:31" is what the video actually loses.
         */
        cleanups: (() => {
          /*
           * What is LEFT to find, not what exists.
           *
           * The filter was only dropping fillers inside fully-cut lines, so a
           * chip that had just removed two of them still offered to remove the
           * same two — with "−0:00" next to it, because timeSaved correctly
           * measured that there was nothing left to save. A count and its own
           * saving disagreeing is exactly the kind of number that teaches
           * people to stop reading them.
           */
          const left = (found: Cut[]) =>
            found.filter((x) => !(x.words ? isWordCut(cuts, x.seg, x.words[0]) : isSegmentCut(cuts, x.seg)));
          const fillers = left(fillerCuts(segments));
          const pauses = left(pauseCuts(segments));
          return {
            fillers: { found: fillers.length, savedMs: timeSaved(segments, cuts, fillers) },
            pauses: { found: pauses.length, savedMs: timeSaved(segments, cuts, pauses) },
          };
        })(),
        runtimeMs: runtimeMs(blocks, cuts),
        keptCount: blocks.filter((b: Block) => !b.struck).length,
        plan: user.plan,
        job,
        passes,
        talk: cutTalkLines,
        /*
         * THE RULES THAT PRODUCED THIS CUT, with what each is doing now.
         *
         * Empty for an edit that began with a video — those are the staged
         * editor's and have no rule set. An assembled cut has one, stored at
         * assembly, and its effect is recomputed here rather than stored:
         * an effect is a fact about the CURRENT footage, and a stored one goes
         * stale the moment a moment is struck.
         */
        ...(await (async () => {
          /*
           * THE RULES AND THE MOMENTS THEY JUDGED, from one computation.
           *
           * Both halves of the project state read the same cut: the pane
           * numbers the rules, the Footage tab says which rule put each
           * moment in or took it out, and they have to agree or a moment
           * points at the wrong line. Computing twice would let them.
           */
          const stored = await loadRules(c.env.DB, project.id);
          if (!stored.length) return { rules: [], moments: [], addable: [], blockRule: {}, blockContested: {} };

          /* Attached footage only. Without this the Footage tab lists every
             moment in the library against a cut that can only ever draw on
             two videos, and every one of them reads "out · no rule keeps it"
             — which is true and useless. */
          const pool = await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(stored));
          const { set, copies: copyWhy, shared, sounds } = await footageSetFor(c.env, user.id, pool);
          const computed = compute(stored, { set });
          const judged = computed.st;
          /* The moment the cut ends on, and the ones it could (src/closer.ts): the cut's own, in the order it runs. */
          const cutMoments = computed.rows.filter((r) => r.kind === "clip" && r.moment && !r.isInsert).map((r) => r.moment!);
          const closer = closerView(
            stored,
            cutMoments.map((m) => ({ id: String(m.id), quote: m.text })),
            (id) => judged.find((m) => String(m.id) === id)?.text,
          );
          /* And what it proposes to end on (src/closer.ts): the one unlike the rest of the footage, and the latest recorded. */
          if (closer && closer.state !== "gone" && cutMoments.length >= 2) {
            const kinds = kindsOf(pool.map((m) => ({ id: String(m.id), quote: m.quote })));
            const srcIds = [...new Set(cutMoments.map((m) => String(m.src)))].slice(0, 90);
            const { results: dated } = await c.env.DB
              .prepare(`SELECT id, recorded_at FROM sources WHERE user_id = ? AND id IN (${srcIds.map(() => "?").join(",")})`)
              .bind(user.id, ...srcIds)
              .all<{ id: string; recorded_at: number | null }>();
            const when = new Map((dated ?? []).map((r) => [r.id, r.recorded_at]));
            const endsOn = closer.state === "chosen" ? String(stored.find((r) => r.kind === "close" && r.on)?.cid ?? "") : String(cutMoments.at(-1)!.id);
            closer.proposals = closerProposals(
              cutMoments.map((m) => {
                const k = kinds.of.get(String(m.id));
                return { id: String(m.id), quote: m.text, nearest: kinds.nearest.get(String(m.id)) ?? null, kind: k === undefined ? null : kinds.names[k] || null, recordedAt: when.get(String(m.src)) ?? null };
              }),
              KIND_LIKE,
              endsOn,
            );
          }
          /* The standouts of this cut's footage (src/standouts.ts), by moment: said on the row, and counted when the cut left one out. */
          const standout = new Map(standouts(pool.map((m) => ({ id: m.id, sound: sounds.get(m.id) })), shared, new Set(copyWhy.keys())).map((x) => [x.id, standoutSays(x)]));
          const copyRules = new Set(stored.filter((r) => r.tag === COPY_TAG).map((r) => String(r.id)));
          const confirmOn = stored.some((r) => r.on && r.kind === "confirm");
          const confirmLeft = confirmOn
            ? new Set(unconfirmed(judged.filter((m) => m.in).map((m) => pool.find((p) => String(p.id) === String(m.id))).filter((m): m is (typeof pool)[number] => !!m), await confirmedIn(c.env.DB, project.id)).map((m) => String(m.id)))
            : new Set<string>();
          /* And how each one still to confirm starts: cleanly, or part-way through a sentence (src/context.ts). */
          const starts = confirmLeft.size ? await startsOf(c.env.DB, pool.filter((p) => confirmLeft.has(String(p.id))).map((p) => ({ id: String(p.id), source_id: p.source_id, start_ms: p.start_ms }))) : new Map<string, StartsHow>();
          const titleOfSource = new Map(pool.map((m) => [m.source_id, m.source_title]));

          /* The pane numbers only the rules proper; a hand decision is the
             escape hatch from them. Same rule, same order, same numbers. */
          const main = stored.filter((r) => !r.hand);
          const numberOf = (id: unknown) => {
            const i = main.findIndex((r) => String(r.id) === String(id));
            return i < 0 ? "—" : String(i + 1).padStart(2, "0");
          };
          const isHand = (id: unknown) =>
            Boolean(stored.find((r) => String(r.id) === String(id))?.hand);
          const titles = new Map(pool.map((m) => [m.id, m.source_title]));

          /*
           * The videos this cut is NOT drawing on. Only when it has a scope:
           * a cut without one already draws on everything, so there is
           * nothing to add and a control offering to would do nothing.
           */
          /* attachedScope: a cut narrowed to one video has not stopped
             being made of the others, so they must not be offered as
             things to attach. */
          const scope = attachedScope(project);
          /*
           * One listing, two answers: what this cut is made of, and what it
           * is not. Footage's Videos tab needs the first — including a video
           * attached and contributing nothing, which is the row that tab
           * exists for — and `addable` is the second.
           *
           * A cut with no scope is made of the whole library, so that is
           * what it lists. Read sources only: an unread one has no moments
           * to count and a row saying "0 of 0" would read as a video the
           * rules rejected rather than one nothing has looked at yet.
           */
          const library = await listSources(c.env.DB, user.id, "newest");
          const addable = scope
            ? library.filter((x) => !scope.includes(x.id)).map((x) => ({ id: x.id, title: x.title }))
            : [];
          const cutSources = (scope ? library.filter((x) => scope.includes(x.id)) : library)
            .filter((x) => x.transcript_state === "ready")
            .map((x) => ({ id: x.id, title: x.title, duration_s: x.duration_s ?? null }));

          /*
           * WHICH RULE PUT EACH BLOCK HERE, keyed by block id.
           *
           * A block from a beat has the id b:<beatId>, and the beat carries
           * the clip — so the attribution the Footage tab already computes
           * can be attached to the block the person is reading. Same
           * compute(), same numbering, so the chip on a block and the number
           * in the pane cannot disagree.
           */
          const ruleOf = new Map(
            judged.map((m) => [
              String(m.id),
              m.in
                ? m.byId === null || isHand(m.byId)
                  ? "by hand"
                  : `rule ${numberOf(m.byId)}`
                : "",
            ]),
          );
          const blockRule: Record<string, string> = {};
          /*
           * AND WHICH BLOCKS THE NOTE IS TALKING ABOUT.
           *
           * The cut's own line says "2 judgement calls — marked in the
           * blocks", so the blocks have to carry the mark or the sentence
           * sends somebody looking for something that is not there. A beat's
           * clip_id IS the moment's id, which is the same join blockRule
           * above already makes.
           */
          const contested = new Set(judged.filter((m) => m.contest).map((m) => String(m.id)));
          const blockContested: Record<string, true> = {};
          /*
           * AND WHAT THE DISAGREEMENT WAS, for the block to say it.
           *
           * The gold edge marks a judgement call and names nothing. The
           * rules pane settles the two rules IN GENERAL — "whenever these
           * two disagree, this one is right" — and this is the other half:
           * one moment, in front of you, with the two rules named and both
           * answers a press away. A hand decision overrides every rule above
           * it, which is why the second control can exist at all.
           */
          const judgeOf = new Map<string, { k: string; d: string; kept: boolean; byHand: boolean }>();
          for (const m of judged) {
            if (!m.contest) continue;
            /*
             * AND WHETHER A HAND IS HOLDING IT, which is not the same as a
             * rule winning.
             *
             * A hand decision overrides every rule above it, so once you
             * have answered this call the rules are no longer deciding —
             * and the panel was still naming one of them as the winner.
             * Caught by driving it: pressing Keep it moved the moment to
             * "in · kept by hand" and the panel went on saying rule 01 was
             * winning.
             */
            const held = m.in ? m.byId : m.dropId;
            judgeOf.set(String(m.id), {
              k: numberOf(m.contest.k),
              d: numberOf(m.contest.d),
              kept: m.in,
              byHand: held !== null && isHand(held),
            });
          }
          const blockJudgement: Record<
            string,
            { k: string; d: string; kept: boolean; byHand: boolean; momentId: string }
          > = {};
          const judgeBlock = (blockId: string, momentId: string) => {
            const j = judgeOf.get(momentId);
            if (j) blockJudgement[blockId] = { ...j, momentId };
          };
          for (const bt of beats) {
            if (bt.clip_id && ruleOf.get(bt.clip_id)) blockRule[`b:${bt.id}`] = ruleOf.get(bt.clip_id)!;
            if (bt.clip_id && contested.has(String(bt.clip_id))) blockContested[`b:${bt.id}`] = true;
            if (bt.clip_id) judgeBlock(`b:${bt.id}`, String(bt.clip_id));
          }

          /*
           * AND THE SAME JOIN FOR A CUT OF ONE VIDEO, which is most of them.
           *
           * The loop above walks BEATS, and a beat carries the moment's id in
           * clip_id. A cut with a source of its own has no beats at all — its
           * blocks come straight from the transcript's segments and are
           * identified `s:<idx>`. So on the commonest shape of cut in the
           * product, neither the rule chip nor the gold judgement mark could
           * ever appear: blockRule and blockContested were both empty, always,
           * and the cut's own note went on promising "marked in the blocks".
           *
           * Found the first time a fixture had rules that disagreed AND a
           * single source — the note rendered, the mark did not.
           *
           * Matched on the moment's MIDPOINT falling inside the block. A
           * moment is a range of the same recording the segments came from, so
           * one segment contains it; the midpoint is what survives the edges
           * being trimmed by a breathing rule or a struck word at either end.
           */
          /* The engine's Moment carries ts/dur, not milliseconds — the POOL
             these were built from has the range, so the join goes through it
             by id rather than converting "m:ss" back into a number. */
          const rangeOf = new Map(pool.map((x) => [String(x.id), x]));
          for (const m of judged) {
            const r = rangeOf.get(String(m.id));
            if (!r) continue;
            const mid = (r.start_ms + r.end_ms) / 2;
            const b = blocks.find(
              (x) => x.origin === "footage" && x.start_ms <= mid && mid <= x.end_ms,
            );
            if (!b) continue;
            const rule = ruleOf.get(String(m.id));
            if (rule && !blockRule[b.id]) blockRule[b.id] = rule;
            if (m.contest) blockContested[b.id] = true;
            judgeBlock(b.id, String(m.id));
          }

          /*
           * WHAT THE CONVERSATION'S PROPOSAL WOULD DO, measured before it is
           * asked (src/cut-opening.ts). The one moment the page will propose,
           * picked by the same function; the engine run again with it kept
           * by hand — the rule the yes writes — against the same footage set;
           * and the difference in the clips' length added to the cut's. Not
           * on a cut of one video, which gets no proposal. Nothing is saved.
           */
          const wouldBe = <T extends { id: string; in: boolean; free?: boolean; strong?: boolean; durMs?: number; sourceId?: string | null }>(list: T[]) => {
            const pick = pickProposal(list, byRules ? null : (project.source_id ?? null));
            if (!pick) return list;
            const hand: Rule = { id: ruleKey({ kind: "keep", cid: pick.id, hand: true, on: true }), kind: "keep", cid: pick.id, hand: true, on: true };
            const change = lengthChange(judged, compute([...stored, hand], { set }).st, (id) => {
              const r = rangeOf.get(id);
              return r ? r.end_ms - r.start_ms : undefined;
            });
            return change === null ? list : list.map((m) => (m === pick ? { ...m, wouldMs: runtimeMs(blocks, cuts) + change } : m));
          };

          return {
            blockContested,
            blockJudgement,
            addable,
            /* Copies in this cut's footage that no rule speaks about. A rule
               that is switched off still counts: the person has answered. */
            copyOffer: copyRules.size ? 0 : copyWhy.size,
            closer,
            /* Which of Footage's three tabs, and whether this cut is
               narrowed to one video. The tab is in the URL so a link to
               Videos arrives at Videos. */
            footageTab: footageTabFrom(c.req.query("tab")),
            cutSources,
            /* A video can be taken out when the cut names its videos and has more than one. */
            detachable: Boolean(scope && scope.length > 1),
            onlySourceId: project.only_source_id ?? null,
            blockRule,
            /* One control for how long (src/ui/pages/cut.ts, lengthControl): the cut with no length rule, the rule's ceiling, and what it runs. */
            length: (() => {
              const cap = stored.find((r) => r.on && r.kind === "cap");
              return {
                /* A different question from the pane's: the rules with the length rule off. */
                fullSecs: Math.round(compute([...stored.map((r) => (r.kind === "cap" ? { ...r, on: false } : r))], { set }).secs),
                capSecs: cap?.secs ?? null,
                nowSecs: Math.round(computed.secs),
              };
            })(),
            rules: stored.map((r) => ({
              id: String(r.id),
              text: r.text ?? r.kind,
              on: r.on,
              hand: Boolean(r.hand),
              ...(r.retired ? { retired: true } : {}),
              effect: effectLine(stored, r, { set }),
              /* For the one kind with alternatives — an order rule offers
                 the other two orders as chips. */
              kind: r.kind,
              order: r.order,
              /* The moment a hand fix is about, so the undo beside it has
                 something to post to. Rules proper have no cid. */
              cid: r.cid === undefined || r.cid === null ? null : String(r.cid),
            })),
            moments: wouldBe(judged.map((m) => ({
              id: String(m.id),
              quote: m.text,
              source_title: titles.get(String(m.id)) ?? "",
              in: m.in,
              /*
               * THE DISAGREEMENT, CARRIED THROUGH.
               *
               * src/rules.ts records `contest` whenever a keep rule and a drop
               * rule both matched a moment, and it had been computed and
               * thrown away here: nothing in src/ui/ had ever seen it, so a
               * cut where two of your own rules disagree looked exactly like
               * one where they do not. That is the opposite of what the rules
               * pane is for.
               */
              contest: m.contest
                ? {
                    k: numberOf(m.contest.k),
                    d: numberOf(m.contest.d),
                    /* The id as well as the number: the number is what a
                       person reads, the id is what the flip control posts. */
                    kId: String(m.contest.k),
                  }
                : null,
              /*
               * THE SAME TWO FACTS AS A COUNT CAN BE MADE FROM.
               *
               * `note` below says it in words, and the pane needs to know
               * that rule 02 took out four moments and that rule 03 took out
               * none and kept none. Reading the number back out of the
               * sentence would make the two disagree the first time the
               * sentence changed. A hand decision is not a rule, so it is
               * null here and stays visible in the sentence.
               */
              byRule: m.in && m.byId !== null && !isHand(m.byId) ? String(m.byId) : null,
              dropRule: !m.in && m.dropId !== null && !isHand(m.dropId) ? String(m.dropId) : null,
              /* For the conversation's opening (src/cut-opening.ts): one of the
                 strong ones, and out because nothing kept it rather than
                 because something took it out. */
              strong: m.tags.includes("strong"),
              free: !m.in && m.dropId === null,
              /* Where the cut's rules say each moment is confirmed first: whether this one, in the cut, has been (src/confirm.ts). */
              ...(confirmOn && m.in ? { confirm: confirmLeft.has(String(m.id)) ? ("no" as const) : ("yes" as const) } : {}),
              ...(starts.has(String(m.id)) ? { starts: startSays(starts.get(String(m.id))!), startsMid: !starts.get(String(m.id))!.clean } : {}),
              /* In a calmest-first run: why it sits where it does (src/intensity.ts). */
              place: m.in ? m.place ?? "" : "",
              standout: standout.get(String(m.id)) ?? "",
              /* Out as a copy: which video has it fuller, and by how much.
                 Only when the copy rule is what took it out; a copy that
                 a hand kept, or that another rule dropped first, is
                 explained by its note. */
              copy: (() => {
                const w = copyWhy.get(String(m.id));
                return w && !m.in && m.dropId !== null && copyRules.has(String(m.dropId)) ? copySays(titleOfSource.get(w.source) ?? "", w.moreMs) : "";
              })(),
              /* Which recording, where in it, how long, and what thread —
                 the row's identity. The engine's Moment carries ts/dur as
                 text; the POOL has the milliseconds these are formatted
                 from, which is the same source the Words gutter reads. */
              ...(() => {
                const r = rangeOf.get(String(m.id));
                return r
                  ? {
                      sourceId: r.source_id,
                      startMs: r.start_ms,
                      durMs: r.end_ms - r.start_ms,
                      thread: r.thread_name,
                    }
                  : {};
              })(),
              note: m.in
                ? m.byId === null
                  ? "in · kept by hand"
                  : isHand(m.byId)
                    ? "in · kept by hand"
                    : `in · rule ${numberOf(m.byId)}`
                : m.dropId === null
                  /* THE PROMISE WAS MISSING ON THE ONE ROW THAT MOST NEEDED
                     IT. A moment no rule keeps can still be kept by hand —
                     a hand decision overrides every rule above it — and this
                     said so for a moment a rule dropped and not for one
                     nothing claimed. The prototype offers it on both. */
                  ? "out · no rule keeps it · click to keep"
                  : isHand(m.dropId)
                    ? "out · by hand · click to keep"
                    : `out · rule ${numberOf(m.dropId)} · click to keep`,
            }))),
          };
        })()),
      }) +
        exportPanel(project.id, user.plan) +
        exportsStrip({ projectId: project.id, renders }),
    ),
  );
});

/**
 * Move a block, or insert one.
 *
 * The order is stored as block ids so rearranging never deletes anything and
 * never touches the cuts — the two are independent, which is what makes both
 * undoable on their own. See docs/decisions/blocks.md.
 */
/**
 * Put the cut back the way it was.
 *
 * Undo, as a SNAPSHOT rather than a pile of inverse operations. Every gesture
 * in the editor is some combination of cuts and order — strike a line, cut a
 * selection across three of them, move a block, take out every "um" — and
 * writing an inverse for each is how an undo stack drifts out of step with
 * the thing it is undoing. Restoring the two fields the editor actually reads
 * cannot drift, and one implementation covers gestures not written yet.
 *
 * The client sends back the state it was given BEFORE its own change, so this
 * never has to keep history server-side.
 */
app.post("/api/projects/:id/restore", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ cuts?: string | null; order?: string | null }>(c);
  /* Parsed and re-serialised rather than trusted: this writes straight into
     the columns the render is built from, and a malformed cuts blob would
     make every later read silently return "no cuts" — an edit quietly
     undone. */
  const cuts = serialiseCuts(parseCuts(b.cuts ?? null));
  const order = b.order ? serialiseOrder(parseOrder(b.order)) : null;

  await c.env.DB
    .prepare(`UPDATE v2_projects SET cuts=?, block_order=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(cuts, order, Date.now(), project.id, user.id)
    .run();
  return c.json({ ok: true });
});

/**
 * TAKE BACK ONE PASS, from the conversation.
 *
 * Undo for a pass was a toast that expired after six seconds, or a keyboard
 * shortcut. The owner does not use keyboard shortcuts, so a pass — the one
 * action that rewrites the whole cut at once — was in practice irreversible
 * the moment they looked away.
 *
 * The turn in the conversation offers it instead, for as long as the turn is
 * on screen. The snapshot is claimed rather than read, so a turn can only be
 * spent once: going back twice would restore a state from before an edit made
 * in between and throw that away silently.
 */
app.post("/api/passes/:passId/undo", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ projectId?: string }>(c);
  if (!b.projectId) return c.json({ error: "which edit?" }, 400);

  /* Ownership is checked on the PROJECT, and the pass must belong to it —
     a pass row carries no user_id of its own. */
  const project = await getProject(c.env.DB, b.projectId, user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const snap = await claimPassUndo(c.env.DB, c.req.param("passId"), project.id);
  if (!snap) return c.json({ error: "that one has already been taken back" }, 409);

  /*
   * A RULES-BACKED CUT GOES BACK BY ITS RULES.
   *
   * Restoring {cuts, order} on an assembled project would put the beats back
   * and leave the rules table describing a cut that no longer exists — the
   * pane would explain one thing and the document would be another. So the
   * rule set is restored and the cut re-produced from it, which is the same
   * path every other change to it takes.
   */
  if (snap.rules) {
    let restored: Rule[];
    let scope: string[] | null;
    /* undefined means "this pass did not touch it"; null means "it cleared
       it", and those are different instructions to the UPDATE below. */
    let restoreOnly: string | null | undefined;
    let restoreAttached: string[] | null = null;
    try {
      restored = JSON.parse(snap.rules) as Rule[];
      /*
       * A pass that did not touch the scope leaves it absent, and the
       * project's own stands. A pass that DID — attaching a video — carries
       * what it was, and that is what goes back. Restoring only the rules
       * would undo an "Added that video" pass and leave the video added.
       */
      /*
       * THE NARROWING, the same way and for the same reason.
       *
       * A pass that narrowed the cut to one video carries what the
       * narrowing WAS, and that is what goes back. Without this, undoing
       * "Only one video" would restore the rules and leave the cut looking
       * at one video — which is the attach defect again, one column over.
       */
      const only =
        snap.only == null
          ? project.only_source_id
          : (JSON.parse(snap.only) as string | null);
      const attached = snap.scope == null ? attachedScope(project) : (JSON.parse(snap.scope) as string[] | null);
      scope = scopeOf({ scope: attached?.length ? JSON.stringify(attached) : null, only_source_id: only });
      restoreOnly = snap.only == null ? undefined : only;
      restoreAttached = attached;
    } catch {
      return c.json({ error: "that one can't be taken back" }, 422);
    }
    const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: restored, scope });
    if (!out) return c.json({ error: "there is no footage left to cut from" }, 422);
    await saveRules(c.env.DB, project.id, restored);
    if (snap.scope != null) {
      await c.env.DB
        .prepare(`UPDATE v2_projects SET scope=?, updated_at=? WHERE id=? AND user_id=?`)
        .bind(restoreAttached?.length ? JSON.stringify(restoreAttached) : null, Date.now(), project.id, user.id)
        .run();
    }
    if (restoreOnly !== undefined) {
      await c.env.DB
        .prepare(`UPDATE v2_projects SET only_source_id=?, updated_at=? WHERE id=? AND user_id=?`)
        .bind(restoreOnly, Date.now(), project.id, user.id)
        .run();
    }
    return c.json({ ok: true, kept: out.kept, secs: out.secs });
  }

  /* Re-serialised rather than trusted, the same as /restore: this writes
     straight into the columns the render is built from. */
  await c.env.DB
    .prepare(`UPDATE v2_projects SET cuts=?, block_order=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(
      serialiseCuts(parseCuts(snap.cuts ?? null)),
      snap.order ? serialiseOrder(parseOrder(snap.order)) : null,
      Date.now(),
      project.id,
      user.id,
    )
    .run();
  return c.json({ ok: true });
});

app.post("/api/projects/:id/blocks/move", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ block?: string; dir?: number }>(c);
  if (!b.block) return c.json({ error: "which block?" }, 400);
  const dir = (b.dir ?? 1) < 0 ? -1 : 1;

  /* The beats were read here too and thrown away — three handlers each paid
     a round trip for a list nothing looked at. blocksForProject is what reads
     them now, and it reads them itself. */
  const segments = project.source_id ? await getSegments(c.env.DB, project.source_id) : [];
  const blocks = (await blocksForProject(c.env.DB, project, user.id, { segments })).blocks;

  const before = { cuts: project.cuts ?? null, order: project.block_order ?? null };
  const order = moveBlock(blocks, b.block, dir);
  await c.env.DB
    .prepare(`UPDATE v2_projects SET block_order=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(serialiseOrder(order), Date.now(), project.id, user.id)
    .run();

  return c.json({ ok: true, order, before });
});

/**
 * Put something of your own between two blocks.
 *
 * The gesture was stranded inside Build, on a screen that showed nothing until
 * a scoring pass had run. A new beat lands at the seam you clicked, and the
 * order records where — so the insert survives even if the transcript later
 * changes underneath it.
 */
/**
 * Make a vertical short out of one block.
 *
 * This is the whole OpusClip half of the idea, and it belongs HERE rather than
 * on a surface of its own:
 *
 * > "A 9:16 export of one strong block IS an OpusClip short. It should not
 * >  need a separate place, a separate table, or a separate word."
 * >  — docs/decisions/blocks.md
 *
 * Any block can become one — the model does not have to have picked it. That
 * is the difference from a tool that only renders what it found: you can
 * disagree with it.
 *
 * A clip row is created for the block's range so the EXISTING short renderer
 * runs unchanged. It is origin 'clipping' because that is what it is — a
 * short — and origin is exactly what keeps it out of your cut now that `kept`
 * means one thing.
 */
/**
 * How many blocks the editor renders before it starts scrolling for more.
 *
 * A three-hour podcast is 2,700 blocks and 35,100 word spans — 13.2 MB in one
 * response, with a canvas each queued for a video seek. 120 fills a tall
 * screen with room to scroll before the next slice is asked for.
 */
const BLOCK_WINDOW = 120;
/* The most a single request will send, for a jump into a long transcript. */
const BLOCK_SPAN = 600;

/**
 * The next slice of the block list.
 *
 * Rendered by the same renderCut markup the first page used, so the client
 * appends HTML rather than building a block — one definition, no drift.
 */
/**
 * THE HEADINGS OVER A CUT'S THREADS (src/cut-threads.ts), for the page and
 * for every slice of it. The order is the engine's (the first order rule
 * that is on); nothing to load when it isn't by thread.
 */
async function cutThreadHeads(
  db: D1Database,
  project: Parameters<typeof scopeOf>[0] & { id: string; source_id: string | null },
  userId: string,
  blocks: Array<{ id: string; origin: string; start_ms: number; end_ms: number; struck: boolean; text: string }>,
  /** The ghosts in the cut, each given its place among the threads where the cut has one. */
  ghosts: Array<{ ledgerId: string; quote: string; inS: number; url: string | null }> = [],
): Promise<{ heads: Record<number, ThreadHead>; ghosts: CutGhost[] }> {
  const stored = await loadRules(db, project.id);
  const ord = stored.filter((r) => r.on).find((r) => r.kind === "order")?.order ?? "time";
  if (ord !== "strand" && ord !== "open") return { heads: {}, ghosts };
  const pool = await cutPool(db, userId, scopeOf(project), namedBy(stored));
  const beatClip: Record<string, string> = {};
  for (const b of await getBeats(db, project.id)) if (b.clip_id) beatClip[`b:${b.id}`] = String(b.clip_id);
  /* One reading of which moment each block carries, for the headings and for
     where a ghost sits (src/ghost-place.ts), so the two can't disagree. */
  const momentOf = momentsOfBlocks(blocks, pool, beatClip, project.source_id);
  const place = placeGhosts(blocks, momentOf, ghosts, ord);
  return {
    heads: threadHeads(blocks, momentOf, ord),
    ghosts: ghosts.map((g) => (place[g.ledgerId] ? { ...g, place: place[g.ledgerId] } : g)),
  };
}

app.get("/api/projects/:id/blocks", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  /* Only for its poster. A library edit has no own source and each block
     carries its own frame, so null here is a working state. */
  const source = project.source_id ? await getSource(c.env.DB, project.source_id, user.id) : null;
  const segments = project.source_id ? await getSegments(c.env.DB, project.source_id) : [];
  const cuts = parseCuts(project.cuts);
  const blocks = (await blocksForProject(c.env.DB, project, user.id, { segments, posterKey: source?.poster_r2_key ?? null })).blocks;

  const from = Math.max(0, Number(c.req.query("from")) || 0);
  /*
   * Normally one window. `to` is for a jump: find a word 2,000 blocks in and
   * loading 120 at a time is seventeen round trips before you can read the
   * line. The span is capped because the reason windowing exists is that the
   * whole transcript in one response was 13.2 MB.
   */
  const asked = Number(c.req.query("to")) || 0;
  const to = Math.min(Math.max(asked, from + BLOCK_WINDOW), from + BLOCK_SPAN);
  /* The same headings and the same ghosts the page drew, so a thread that
     starts further down a long cut is named where it starts and a ghost in
     it is there when its line loads. */
  const byThread =
    c.req.query("view") === "script"
      ? { heads: {}, ghosts: [] }
      : await cutThreadHeads(
          c.env.DB, project, user.id, blocks,
          (await openGhosts(c.env.DB, project.id)).map((g) => ({ ledgerId: g.ledgerId, quote: g.quote, inS: g.inS, url: g.url })),
        );
  return c.json({
    /* The slice has to match the reading it is being appended into, or a long
       transcript turns into cards halfway down. */
    html: renderBlockSlice(project.id, blocks, cuts, from, to,
      c.req.query("view") === "script" ? "script" : "blocks",
      byThread.heads, byThread.ghosts),
    from,
    to: Math.min(to, blocks.length),
    total: blocks.length,
    more: to < blocks.length,
  });
});

/**
 * Every place a phrase is said in this cut.
 *
 * The palette (⌘K) searches the whole library and NAVIGATES — which is the
 * opposite of what you want mid-edit. Inside a 48-minute transcript there was
 * no way to reach "sponsor" but scrolling, and no way to act on all of them.
 *
 * Server-side because the editor holds a window of a long transcript and the
 * interesting matches are usually past it. Each match carries the index of the
 * block it is in, so clicking a result can load exactly that far and no
 * further, and the milliseconds, so the video can seek before it arrives.
 */
app.get("/api/projects/:id/find", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const q = (c.req.query("q") ?? "").trim();
  const segments = await (project.source_id ? getSegments(c.env.DB, project.source_id) : Promise.resolve([]));
  const matches = findPhrase(segments, q);
  if (!matches.length) return c.json({ q, matches: [], savedMs: 0 });

  /* Where each match sits in the block list, which is what the reader
     scrolls through — segment order and block order are not the same thing
     once anything has been moved or inserted. */
  const cuts = parseCuts(project.cuts);
  const blocks = (await blocksForProject(c.env.DB, project, user.id, { segments })).blocks;
  const at = new Map(blocks.map((b, i) => [b.id, i]));

  return c.json({
    q,
    /* What cutting every one of them would really take off, by the same rule
       the clean-up chips follow: counted, or not offered. */
    savedMs: timeSaved(segments, cuts, phraseCuts(matches)),
    matches: matches.map((m) => ({
      seg: m.seg,
      from: m.from,
      to: m.to,
      start_ms: m.start_ms,
      block: "s:" + m.seg,
      /* -1 when the line has been struck whole and is not in the list. */
      index: at.get("s:" + m.seg) ?? -1,
      before: m.before,
      hit: m.hit,
      after: m.after,
    })),
  });
});

/**
 * Moments from the whole library, for the seam's clip picker.
 *
 * Distinct from /api/projects/:id/clips, which is this project's own source:
 * pulling a clip in is only interesting when it comes from ANOTHER video —
 * a moment from this one is already a block you can just move.
 */
app.get("/api/moments", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const exclude = c.req.query("not") || "";
  const moments = await listMoments(c.env.DB, user.id, 60);
  return c.json({
    moments: moments
      .filter((m) => m.source_id !== exclude)
      .map((m) => ({
        id: m.id,
        quote: m.quote,
        source: m.source_title,
        ms: m.end_ms - m.start_ms,
        at: m.start_ms,
        frame: m.frame_r2_key,
      })),
  });
});

app.post("/api/projects/:id/blocks/short", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project?.source_id) return c.json({ error: "not found" }, 404);

  const b = await body<{ block?: string; aspect?: string; captionStyle?: string; reframe?: string }>(c);
  if (!b.block) return c.json({ error: "which block?" }, 400);

  const source = await getSource(c.env.DB, project.source_id, user.id);
  if (!source) return c.json({ error: "not found" }, 404);

  const segments = await getSegments(c.env.DB, source.id);
  const blocks = (await blocksForProject(c.env.DB, project, user.id, { segments, posterKey: source?.poster_r2_key ?? null })).blocks;

  const block = blocks.find((x) => x.id === b.block);
  if (!block) return c.json({ error: "that block is gone" }, 404);
  /* A recording has no range in the source to cut from, so there is nothing
     to make vertical yet. Say so rather than rendering an empty file. */
  if (block.end_ms <= block.start_ms) {
    return c.json({ error: "Record something into this block first." }, 400);
  }

  /* Unrecognised values fall back rather than reaching ffmpeg: 9:16 because a
     short is vertical, and no captions because burned-in text cannot be taken
     back out of a finished file. */
  const aspect = ASPECTS.includes(b.aspect as never) ? (b.aspect as string) : "9:16";
  /* A SHORT DEFAULTS TO CAPTIONED. The full export panel defaults to None
     because you choose there and a finished file cannot be un-burned; a short
     is the one export watched with the sound off, and the landing page has
     always promised "captions burned in". Both callers used to send "None"
     and this defaulted to it too, so no short ever got any. */
  const captionStyle = CAPTION_STYLES.includes(b.captionStyle as never) ? (b.captionStyle as string) : "Bold";

  /* Reuse a clip already covering this range rather than piling up a row per
     press — the same overlap rule saveClips uses. */
  const existing = await listClipsForSource(c.env.DB, source.id, user.id);
  const hit = existing.find((cl) => cl.origin === "clipping" && overlapFraction(block, cl) > 0.8);
  const clip =
    hit ??
    /* The library already has this footage as a moment: the short is made from that moment (src/projects.ts,
       momentForLine). Asked before saving, because saving a line over an unscored moment wrote "You picked this
       one." and a score of nothing onto the moment, and no later pass could give it its reason. */
    momentForLine(block, existing) ??
    (
      await saveClips(
        c.env.DB,
        { user_id: user.id, source_id: source.id, origin: "clipping", posterKey: source.poster_r2_key },
        [{
          start_ms: block.start_ms,
          end_ms: block.end_ms,
          quote: block.text,
          why: block.why ?? "You picked this one.",
          score: block.score ?? 0,
          heat: 0,
        }],
      )
    )[0];
  if (!clip) return c.json({ error: "That line couldn’t be made into a short. Make it from its moment, in Footage." }, 422);

  const renderId = await createShortRender(c.env.DB, {
    userId: user.id,
    clipId: clip.id,
    aspect,
    captionStyle,
    /* Follow the speaker unless the whole frame was asked for, as the canvas has it. */
    reframe: reframeOf(b.reframe),
  });
  /* The render, not the clip — see the note on the cut export's job. */
  const job = await createJob(c.env.DB, { user_id: user.id, type: "render", ref_id: renderId });
  await dispatch(c.env, c.executionCtx, {
    type: "short-render", jobId: job.id, userId: user.id, clipId: clip.id, renderId,
  });

  return c.json({ ok: true, clipId: clip.id, renderId, jobId: job.id });
});

app.post("/api/projects/:id/blocks/insert", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ at: number; kind?: string; clipId?: string }>(c);
  const kind = (["vo", "react", "clip"] as const).find((k) => k === b.kind) ?? "vo";

  /*
   * A clip has to come from somewhere. The seam offers "A clip" as a way to
   * pull a moment out of your library into this cut, so the moment is named
   * up front — an empty clip block would be a slot with no way to fill it,
   * which is what the whole seam used to be.
   */
  if (kind === "clip" && !b.clipId) return c.json({ error: "which clip?" }, 400);
  /* And it has to be a moment of this person's that is still there. The id went straight into the cut: one from a
     page that had gone stale (the moment deleted in another tab) broke the foreign key and answered 500, and one that
     was somebody else's would have been a block naming their footage. */
  if (kind === "clip" && !(await momentsByIds(c.env.DB, user.id, [said(b.clipId)])).length) return c.json({ error: "That moment isn’t in your library any more." }, 422);

  const existing = await getBeats(c.env.DB, project.id);
  const beats = await insertBeat(c.env.DB, project.id, existing.length, {
    kind,
    act: null,
    text: null,
    clip_id: kind === "clip" ? (b.clipId ?? null) : null,
  });
  const made = beats[beats.length - 1];

  const segments = await (project.source_id ? getSegments(c.env.DB, project.source_id) : Promise.resolve([]));
  const before = (await blocksForProject(c.env.DB, project, user.id, { segments })).blocks;

  /* Insert at the seam, not at the end — the position is the whole point of
     clicking a particular one. */
  const at = Math.max(0, Math.min(Number(b.at) || 0, before.length));
  const order = before.map((x) => x.id);
  order.splice(at, 0, `b:${made.id}`);

  await c.env.DB
    .prepare(`UPDATE v2_projects SET block_order=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(serialiseOrder(order), Date.now(), project.id, user.id)
    .run();

  return c.json({ ok: true, beatId: made.id });
});

/**
 * A transcript cut. Autosaved on every gesture — there is no Save button in
 * this design and adding one would be wrong (10-ROUTES-AND-KEYS.md §Autosave).
 */
app.post("/api/projects/:id/cuts", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{
    /** Block id, e.g. "s:12" or "b:<beatId>". Preferred over `seg`. */
    block?: string;
    seg?: number;
    word?: number | null;
    /**
     * A selection, as [segment, firstWord, lastWord] runs.
     *
     * Selecting a phrase and cutting it is THE text-editing gesture — the
     * reason to edit video by text at all — and a selection does not respect
     * line boundaries, so it arrives as one run per line it touches.
     */
    ranges?: Array<{ seg: number; from: number; to: number }>;
    kind: "word" | "segment" | "fillers" | "pauses" | "range";
  }>(c);
  const segments = await (project.source_id ? getSegments(c.env.DB, project.source_id) : Promise.resolve([]));
  /* What the cut looked like before this gesture. Handed back so Undo can put
     it there again without the server keeping a history. */
  const before = { cuts: project.cuts ?? null, order: project.block_order ?? null };
  let cuts = parseCuts(project.cuts);

  /*
   * Striking is a verb on a BLOCK, and blocks come in two kinds.
   *
   * A footage block is a range of the transcript, struck through `cuts`. A
   * block you inserted has no range in the source at all, so it carries its
   * own flag. The client used to send Number(id.slice(2)) for both, which for
   * a beat id is NaN — and NaN is typeof "number", so it passed the guard,
   * wrote {seg: NaN} into cuts, serialised to null, and was thrown away again
   * by parseCuts on the next read. Striking a block you added did nothing at
   * all, silently.
   */
  if (b.kind === "segment" && b.block?.startsWith("b:")) {
    /* null means no such beat. false means it is now UNSTRUCK, which is a
       success — reading it as failure is what made "Add back" do nothing. */
    const now = await toggleBeatStruck(c.env.DB, project.id, b.block.slice(2));
    if (now === null) return c.json({ error: "that block is gone" }, 404);
  } else if (b.kind === "range" && Array.isArray(b.ranges) && b.ranges.length) {
    /* Added, never toggled. A drag across ten words means "cut these", and
       toggling would put back any word inside the selection that happened to
       be struck already — which is the opposite of what the gesture says. */
    cuts = addCuts(
      cuts,
      b.ranges
        .filter((r) => Number.isInteger(r.seg) && Number.isInteger(r.from) && Number.isInteger(r.to))
        .map((r) => ({ seg: r.seg, words: [Math.min(r.from, r.to), Math.max(r.from, r.to)] as [number, number] })),
    );
    await saveCuts(c.env.DB, project.id, user.id, serialiseCuts(cuts));
  } else if (b.kind === "fillers") {
    cuts = addCuts(cuts, fillerCuts(segments));
    await saveCuts(c.env.DB, project.id, user.id, serialiseCuts(cuts));
  } else if (b.kind === "pauses") {
    cuts = addCuts(cuts, pauseCuts(segments));
    await saveCuts(c.env.DB, project.id, user.id, serialiseCuts(cuts));
  } else if (b.kind === "segment" && Number.isInteger(b.seg)) {
    cuts = toggleSegment(cuts, b.seg as number);
    await saveCuts(c.env.DB, project.id, user.id, serialiseCuts(cuts));
  } else if (b.kind === "word" && Number.isInteger(b.seg) && Number.isInteger(b.word)) {
    cuts = toggleWord(cuts, b.seg as number, b.word as number);
    await saveCuts(c.env.DB, project.id, user.id, serialiseCuts(cuts));
  } else {
    return c.json({ error: "bad cut" }, 400);
  }

  /*
   * The runtime the BLOCKS give, not the transcript's.
   *
   * runtimeAfterCuts knows only about segments, so an inserted recording added
   * nothing to the figure in the footer and striking one changed nothing —
   * even once the strike itself worked.
   */
  /* Re-read the project so the cuts just saved are the ones counted. */
  const after = (await getProject(c.env.DB, project.id, user.id)) ?? project;
  const blocks = (await blocksForProject(c.env.DB, after, user.id, { segments })).blocks;
  return c.json({
    cuts,
    before,
    afterS: runtimeMs(blocks, cuts) / 1000,
    kept: blocks.filter((x) => !x.struck).length,
  });
});

/**
 * Render the cut. Every render is a NEW row — re-rendering after an edit never
 * loses the previous version (06-BUILD-PLAN.md §Phase 3).
 */
/**
 * THE CUT CAN'T GO OUT WITH A GHOST IN IT — not as a render, and not as a
 * timeline for another editor. Every way out of the cut asks this first, so
 * none of them leaves a ghost behind without a word (invariant 7): the
 * render, the .otio, the XML and the markers EDL. The sentence is the
 * canvas's, and the same one the cut's notes say.
 */
async function ghostStop(c: Ctx, projectId: string): Promise<Response | null> {
  const says = ghostRefusal(await openGhosts(c.env.DB, projectId));
  return says ? c.json({ error: says }, 409) : null;
}

/**
 * NOR WITH A MOMENT NOBODY CONFIRMED, when the cut's rules say each one is
 * confirmed first (src/confirm.ts). Asked at the same three ways out, after
 * the ghost check. A cut without that rule, or with it switched off, is
 * never stopped here.
 */
async function confirmNow(env: Env, userId: string, project: Awaited<ReturnType<typeof getProject>> & object): Promise<{ on: boolean; kept: Array<{ id: string; start_ms: number; end_ms: number }>; left: Set<string> }> {
  const rules = await loadRules(env.DB, project.id);
  if (!rules.some((r) => r.on && r.kind === "confirm")) return { on: false, kept: [], left: new Set() };
  const pool = await cutPool(env.DB, userId, scopeOf(project), namedBy(rules));
  const byId = new Map(pool.map((m) => [String(m.id), m]));
  const kept = compute(rules, { set: (await footageSetFor(env, userId, pool)).set })
    .st.filter((m) => m.in)
    .map((m) => byId.get(String(m.id)))
    .filter((m): m is (typeof pool)[number] => !!m);
  return { on: true, kept, left: new Set(unconfirmed(kept, await confirmedIn(env.DB, project.id)).map((m) => m.id)) };
}
async function confirmStop(c: Ctx, userId: string, project: Awaited<ReturnType<typeof getProject>> & object): Promise<Response | null> {
  const now = await confirmNow(c.env, userId, project);
  const says = now.on ? confirmRefusal(now.left.size, now.kept.length) : null;
  return says ? c.json({ error: says }, 409) : null;
}

/**
 * CONFIRM A MOMENT, or take the confirmation back (src/confirm.ts). Only a
 * moment of this cut's own footage; a plain form, so the answer is the
 * Footage tab again.
 */
app.post("/p/:id/cut/confirm", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const id = typeof f.moment === "string" ? f.moment : "";
  const back = c.redirect(`/p/${project.id}/cut?view=footage#confirm`, 303);
  const m = (await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(await loadRules(c.env.DB, project.id)))).find((x) => String(x.id) === id);
  if (!m) return back;
  if (f.undo === "1") await unconfirmMoment(c.env.DB, project.id, m.id);
  else await confirmMoment(c.env.DB, project.id, m);
  return back;
});

/**
 * THE CLOSER (src/closer.ts): the moment the cut ends on is chosen, chosen
 * again, or given back to the order. A rule each time, so the cut is
 * re-produced from it (invariant 1) and the pass list can undo it.
 */
app.post("/p/:id/cut/close", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();
  const f = await c.req.parseBody();
  const back = c.redirect(`/p/${project.id}/cut?view=footage#closer`, 303);
  const rules = await loadRules(c.env.DB, project.id);
  if (!rules.length) return back;
  let next: Rule[];
  let said: string;
  if (f.off === "1") {
    if (!rules.some((r) => r.kind === "close" && r.on)) return back;
    next = rules.map((r) => (r.kind === "close" ? { ...r, on: false } : r));
    said = "Let the order decide where it ends";
  } else {
    const id = typeof f.moment === "string" ? f.moment : "";
    const m = (await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(rules))).find((x) => String(x.id) === id);
    if (!m) return back;
    const rule = closerRule({ id: m.id, quote: m.quote });
    if (rules.some((r) => r.kind === "close" && r.on && String(r.cid) === String(m.id))) return back;
    next = applyRule(rules, rule);
    said = rule.text ?? "End on it";
  }
  const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope: scopeOf(project) });
  if (!out) return back;
  await saveRules(c.env.DB, project.id, next);
  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: said,
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    undo: { cuts: null, order: null, rules: JSON.stringify(rules) },
    firstChange: null,
  }).catch(() => {});
  return back;
});

app.post("/api/renders", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ projectId: string; format: Format; aspect: Aspect; captionStyle?: string; enhance?: boolean | string }>(c);
  if (!b.projectId) return c.json({ error: "which project?" }, 400);

  const project = await getProject(c.env.DB, b.projectId, user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  /* A ghost in the cut has no file. It is said, and the render waits for it
     to be brought or taken out (src/scout-external.ts, ghostRefusal). */
  const ghost = await ghostStop(c, project.id);
  if (ghost) return ghost;
  const unread = await confirmStop(c, user.id, project);
  if (unread) return unread;

  /*
   * Validate, and enforce the plan.
   *
   * This took whatever it was handed and defaulted anything falsy, so a
   * request could name any format string at all — and 4K, which Settings
   * sells as a Studio feature, was renderable by a free account that posted
   * it directly. A gate that only exists in the interface is not a gate.
   */
  const format = isFormat(b.format) ? b.format : "mp4_1080";
  const aspect = isAspect(b.aspect) ? b.aspect : "16:9";

  if (format === "mp4_4k" && !(PLANS[user.plan] ?? PLANS.free).fourK) {
    return c.json({ error: `4K renders are on Creator and Studio. 1080p is on ${(PLANS[user.plan] ?? PLANS.free).label}.` }, 402);
  }

  /* Captions are opt-in. An unrecognised value is treated as no captions
     rather than as a style, so a bad request cannot burn text into a video. */
  const captionStyle = CAPTION_STYLES.includes(b.captionStyle as never) ? b.captionStyle : "None";

  const render = await createRender(c.env.DB, {
    user_id: user.id,
    project_id: project.id,
    format,
    aspect,
    captionStyle,
    /* Opt-in, and read as a boolean rather than trusted as one: this arrives
       from the client like everything else here. */
    enhance: b.enhance === true || b.enhance === "1",
    tz: (c.req.raw as { cf?: { timezone?: string } }).cf?.timezone ?? null,
  });
  /*
   * ref_id IS THE RENDER, and never was.
   *
   * This said `project.id`, which reads sensibly and was wrong in a way
   * nothing announced. Three pieces of code join jobs.ref_id to renders.id —
   * listRenders for the panel's live stage, secondsPerOutputSecond for the
   * estimate, and reapStaleJobs to close out the renders ROW when its job
   * dies — and all three silently matched nothing for the life of the
   * feature. The last one is why an export could say "putting it together"
   * for ever: the job was reaped, the row it belonged to was not, and the
   * panel reads the row.
   *
   * A render's job is about a render. Home learns to name one (see the feed
   * below), which is the only thing that depended on the old meaning.
   */
  const job = await createJob(c.env.DB, { user_id: user.id, type: "render", ref_id: render.id });

  await dispatch(c.env, c.executionCtx, {
    type: "render", jobId: job.id, userId: user.id, projectId: project.id, renderId: render.id,
  });
  return c.json({ render, jobId: job.id });
});

/**
 * STOP.
 *
 * There was no way to stop anything in this product. Not an export, not a
 * pass, not a read — the only "cancel" in the whole codebase was Stripe's. So
 * when an export wedged, the owner's options were to watch it or to ask me to
 * go into the database, and he had to do both.
 *
 * Whatever the work is doing elsewhere, the rows say stopped from here on.
 * The queue consumer reads the job before each step; a job already failed is
 * one it abandons rather than one it resurrects. And an encoder still holding
 * a container is told to drop it, because a machine grinding on a video
 * nobody wants is the expensive half of this.
 *
 * Deliberately a FAILURE with a reason rather than a fourth state. Every
 * surface in the product already knows how to show a failed render and offer
 * Retry, and "You stopped this." is a true, readable reason. A new state
 * would have to be taught to all of them.
 */
app.post("/api/renders/:id/stop", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const id = c.req.param("id");

  const render = await c.env.DB
    .prepare(`SELECT id, state, clip_id FROM renders WHERE id=? AND user_id=?`)
    .bind(id, user.id)
    .first<{ id: string; state: string; clip_id: string | null }>();
  if (!render) return c.json({ error: "not found" }, 404);
  /* Stopping a finished render would throw away a video the user has. */
  if (render.state === "ready") return c.json({ error: "That one already finished." }, 409);

  await c.env.DB
    .prepare(`UPDATE renders SET state='failed', error='You stopped this.' WHERE id=? AND user_id=?`)
    .bind(id, user.id)
    .run();
  await c.env.DB
    .prepare(
      `UPDATE jobs SET state='failed', finished_at=?, error='You stopped this.'
        WHERE ref_id=? AND user_id=? AND type='render' AND state IN ('queued','running')`,
    )
    .bind(Date.now(), id, user.id)
    .run();

  /* Let go of the container, if one is still working. Best effort: the render
     is stopped either way, and an encoder that has already finished or been
     recycled is not a failure to report. */
  c.executionCtx.waitUntil(
    (async () => {
      /* A short's container is addressed by its clip, a cut's by its render —
         see encoderFor's callers in short-render.ts and render-job.ts. */
      const encoder = encoderFor(c.env, render.clip_id ? `short-${render.clip_id}` : `render-${id}`);
      if (!encoder) return;
      await encoder
        .fetch("http://container/render", {
          method: "DELETE",
          signal: AbortSignal.timeout(30_000),
        })
        .catch(() => undefined);
    })(),
  );

  return c.json({ ok: true });
});

/**
 * Stop a pass, for the same reason.
 *
 * A pass has no row of its own to fail — it IS the job — so this stops the
 * job and the editor's strip reads the failure from there.
 */
app.post("/api/projects/:id/pass/stop", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const { meta } = await c.env.DB
    .prepare(
      `UPDATE jobs SET state='failed', finished_at=?, error='You stopped this.'
        WHERE ref_id=? AND user_id=? AND type IN ('pass','score') AND state IN ('queued','running')`,
    )
    .bind(Date.now(), project.id, user.id)
    .run();

  return c.json({ ok: true, stopped: meta?.changes ?? 0 });
});

/**
 * SWITCH A RULE OFF, OR BACK ON, AND RE-PRODUCE THE CUT.
 *
 * The rules pane could say what every rule was doing and could not change any
 * of it, which is a report rather than a control. This is the other half:
 * invariant 1 says a cut is re-produced from rules, so flipping one has to
 * rebuild the cut from the whole set rather than patch the beats it happens to
 * disagree with.
 *
 * Nothing is deleted — `on` is a state. Toggling off and on again returns the
 * cut exactly, because both passes run the same engine over the same rules;
 * that is Phase 2's acceptance and it is a property of recomputing rather than
 * a thing this route has to be careful about.
 *
 * It records a pass, so the conversation carries it like every other edit.
 * Deliberately NOT undoable through /api/passes/:id/undo: a toggle is its own
 * inverse and already reversible by pressing it again, and an undo snapshot
 * would be a second way to say the same thing that could disagree with the
 * first.
 */
/**
 * HOW LONG (src/ui/pages/cut.ts, lengthControl): the slider let go of. A
 * length from 15 seconds sets the cut's length rule, the one "keep it under
 * two minutes" makes; none, or the full length, switches it off. The cut is
 * made again from its rules, as any rule change makes it.
 */
app.post("/api/projects/:id/length", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const b = await body<{ secs?: number | null }>(c);
  const rules = await loadRules(c.env.DB, project.id);
  if (!rules.length) return c.json({ error: "this cut isn't made by rules" }, 422);
  const secs = b.secs === null || b.secs === undefined ? null : Number(b.secs);
  if (secs !== null && !(Number.isFinite(secs) && secs >= LENGTH_LEAST_S)) return c.json({ error: `a length is ${LENGTH_LEAST_S} seconds or more` }, 422);
  const next =
    secs === null
      ? rules.map((r) => (r.kind === "cap" ? { ...r, on: false } : r))
      : applyRule(rules, (() => {
          const cap = { kind: "cap" as const, secs: Math.round(secs), on: true, text: capText(Math.round(secs) * 1000) };
          return { ...cap, id: ruleKey(cap) };
        })());
  const done = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope: scopeOf(project) });
  if (!done) return c.json({ error: "there is no footage left to cut from" }, 422);
  await saveRules(c.env.DB, project.id, next);
  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: secs === null ? "Full length." : capText(Math.round(secs) * 1000),
    result: `${done.kept} moment${done.kept === 1 ? "" : "s"} · ${fmtSecs(done.secs)}`,
    firstChange: null,
  }).catch(() => {});
  return c.json({ ok: true, kept: done.kept, secs: done.secs });
});

app.post("/api/projects/:id/rules/:ruleId", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ on?: boolean; order?: string; wins?: boolean; retire?: boolean }>(c);
  const ruleId = c.req.param("ruleId");
  const rules = await loadRules(c.env.DB, project.id);
  const rule = rules.find((r) => String(r.id) === ruleId);
  if (!rule) return c.json({ error: "no such rule" }, 404);

  /*
   * TWO THINGS YOU CAN DO TO A RULE: switch it, or — for the one kind that
   * has alternatives — choose a different one of them.
   *
   * An order rule is a choice of three rather than a yes/no, and the pane
   * offers the other two as chips. The sentence changes with the choice,
   * because the rule IS the sentence (the comment on Rule.text says so), and
   * it comes from orderText so a rule made by pressing a chip and one made
   * by typing "run it as it happened" are the same rule.
   */
  if (b.order !== undefined) {
    if (rule.kind !== "order") return c.json({ error: "that rule has no order" }, 422);
    if (!isOrder(b.order)) return c.json({ error: "no such order" }, 422);
    if (rule.order === b.order) return c.json({ ok: true, unchanged: true });

    const reordered = rules.map((r) =>
      String(r.id) === ruleId ? { ...r, order: b.order as Order, text: orderText(b.order as Order) } : r,
    );
    const done = await recomputeFromRules(c.env, {
      userId: user.id,
      projectId: project.id,
      rules: reordered,
      scope: scopeOf(project),
    });
    if (!done) return c.json({ error: "there is no footage left to cut from" }, 422);
    await saveRules(c.env.DB, project.id, reordered);
    await recordPass(c.env.DB, {
      projectId: project.id,
      sourceId: null,
      instruction: orderText(b.order as Order),
      result: `${done.kept} moment${done.kept === 1 ? "" : "s"} · ${fmtSecs(done.secs)}`,
      firstChange: null,
    }).catch(() => {});
    return c.json({ ok: true, kept: done.kept, secs: done.secs });
  }

  /*
   * THREE THINGS NOW: switch it, reorder it, or let it WIN.
   *
   * `wins` settles a disagreement. src/rules.ts records a contest whenever a
   * keep rule and a drop rule both match a moment, and by default the drop
   * takes it — taking out beats keeping unless you say otherwise. Setting
   * `wins` on the KEEP rule reverses that, which is the "Let 01 win" control
   * in the conflicts panel.
   *
   * It is a property of the rule and not of the moment on purpose: the
   * decision is "whenever these two disagree, this one is right", which is a
   * rule about rules. Saying it per moment would be making the same judgement
   * call over and over, which is what the rules exist to stop.
   */
  if (b.wins !== undefined) {
    const wins = Boolean(b.wins);
    if (Boolean(rule.wins) === wins) return c.json({ ok: true, unchanged: true });
    const flipped = rules.map((r) => (String(r.id) === ruleId ? { ...r, wins } : r));
    const done = await recomputeFromRules(c.env, {
      userId: user.id,
      projectId: project.id,
      rules: flipped,
      scope: scopeOf(project),
    });
    if (!done) return c.json({ error: "there is no footage left to cut from" }, 422);
    await saveRules(c.env.DB, project.id, flipped);
    await recordPass(c.env.DB, {
      projectId: project.id,
      sourceId: null,
      instruction: wins ? `Keeping wins: ${rule.text ?? rule.kind}` : `Taking out wins again`,
      result: `${done.kept} moment${done.kept === 1 ? "" : "s"} · ${fmtSecs(done.secs)}`,
      firstChange: null,
    }).catch(() => {});
    return c.json({ ok: true, kept: done.kept, secs: done.secs });
  }

  /*
   * RETIRE IT, OR BRING IT BACK (src/rules.ts, Rule.retired). Retiring
   * switches the rule off and lists it under the others; bringing it back
   * puts it among them again, still off, for its own switch to turn on.
   * The cut is re-produced only when the rule was on, since that is the
   * only case in which anything could change.
   */
  if (b.retire !== undefined) {
    const retire = Boolean(b.retire);
    if (Boolean(rule.retired) === retire) return c.json({ ok: true, unchanged: true });
    const next = rules.map((r) => {
      if (String(r.id) !== ruleId) return r;
      const { retired: _was, ...rest } = r;
      return retire ? { ...rest, on: false, retired: true } : rest;
    });
    if (retire && rule.on) {
      const redone = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope: scopeOf(project) });
      if (!redone) return c.json({ error: "there is no footage left to cut from" }, 422);
    }
    await saveRules(c.env.DB, project.id, next);
    await recordPass(c.env.DB, { projectId: project.id, sourceId: null, instruction: `${retire ? "Retired" : "Brought back"}: ${rule.text ?? rule.kind}`, result: retire ? "It did nothing; the cut is as it was." : "It is off until you switch it on.", firstChange: null }).catch(() => {});
    return c.json({ ok: true });
  }

  const on = Boolean(b.on);
  if (rule.on === on) return c.json({ ok: true, unchanged: true });
  /* A retired rule comes back before it is switched on: one thing at a time, and the pane only offers the one. */
  if (on && rule.retired) return c.json({ error: "Bring that rule back first." }, 422);

  const next = rules.map((r) => (String(r.id) === ruleId ? { ...r, on } : r));
  const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope: scopeOf(project) });
  if (!out) return c.json({ error: "there is no footage left to cut from" }, 422);

  await saveRules(c.env.DB, project.id, next);
  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: `${on ? "Back on" : "Off"}: ${rule.text ?? rule.kind}`,
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    firstChange: null,
  }).catch(() => {
    /* The cut changed and is correct; a missing line in the log is not worth
       failing the edit for. */
  });

  return c.json({ ok: true, kept: out.kept, secs: out.secs });
});

/**
 * KEEP THIS ONE, OR CUT IT, WHATEVER THE RULES SAY.
 *
 * The Footage tab says "out · rule 02 · click to keep" on every moment a rule
 * dropped. Disagreeing with a rule is the point of showing which rule did it,
 * and the engine already has the mechanism: a hand rule overrides everything
 * above it (step 6). So this writes one and re-produces the cut.
 *
 * PRESSING IT AGAIN TAKES THE HAND BACK, rather than writing the opposite
 * hand rule. Those are different things and only one of them is reversible:
 * "I disagree with the rules here" should be undoable to "whatever the rules
 * say", and a second hand rule in the other direction would leave the moment
 * pinned by hand for ever with no way back to the rule's own answer.
 */
app.post("/api/projects/:id/moments/:momentId", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const momentId = c.req.param("momentId");
  const b = await body<{ keep: boolean }>(c);
  const keep = Boolean(b.keep);

  const rules = await loadRules(c.env.DB, project.id);
  if (!rules.length) return c.json({ error: "this cut was not made from rules" }, 422);

  const key = ruleKey({ kind: keep ? "keep" : "drop", cid: momentId, hand: true, on: true });
  const already = rules.find((r) => String(r.id) === key && r.on);

  /* Any hand rule on this moment goes, whichever direction it pointed —
     leaving the other one on would have two hands fighting over one moment. */
  const other = ruleKey({ kind: keep ? "drop" : "keep", cid: momentId, hand: true, on: true });
  const next = rules.filter((r) => String(r.id) !== key && String(r.id) !== other);
  if (!already) {
    next.push({
      id: key,
      kind: keep ? "keep" : "drop",
      cid: momentId,
      hand: true,
      on: true,
      text: keep ? "Kept by hand." : "Cut by hand.",
    });
  }

  const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope: scopeOf(project) });
  if (!out) return c.json({ error: "there is no footage left to cut from" }, 422);
  await saveRules(c.env.DB, project.id, next);

  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: already ? "Back to what the rules say" : keep ? "Kept by hand" : "Cut by hand",
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    undo: { cuts: null, order: null, rules: JSON.stringify(rules) },
    firstChange: null,
  }).catch(() => {});

  return c.json({ ok: true, kept: out.kept, secs: out.secs, byHand: !already });
});

/**
 * ADD A VIDEO TO AN OPEN CUT.
 *
 * Attaching happens before a project exists; this is the same gesture after
 * it does. The source joins the scope and the cut is re-produced — so its
 * moments are judged by the rules already on the board rather than appearing
 * in the cut unexamined, which is what "its moments join left out until a
 * rule or your hand keeps them" means once there are rules.
 *
 * A cut with NO scope already draws on the whole library, so there is nothing
 * to add to it and this says so rather than pretending to act.
 */
app.post("/api/projects/:id/attach", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  /* attachedScope, not scopeOf: this appends, and appending to a cut that is
     narrowed to one video would write [that one, the new one] into the
     project's record of what it is made of and lose the rest. */
  const scope = attachedScope(project);
  if (!scope) return c.json({ error: "this cut already draws on everything you have" }, 422);

  const b = await body<{ sourceId: string }>(c);
  const sourceId = said(b.sourceId);
  /* Checked against the user's own sources, for the same reason the scope is
     on the way in: it is a filter, and a filter taking arbitrary strings is a
     way to ask about somebody else's library. */
  const src = sourceId ? await getSource(c.env.DB, sourceId, user.id) : null;
  if (!src) return c.json({ error: "that video isn't here" }, 404);
  if (scope.includes(src.id)) return c.json({ ok: true, unchanged: true });

  const next = [...scope, src.id];
  const rules = await loadRules(c.env.DB, project.id);
  const out = await recomputeFromRules(c.env, {
    userId: user.id,
    projectId: project.id,
    rules,
    scope: next,
  });
  if (!out) return c.json({ error: "there is nothing in that video to cut from" }, 422);

  await c.env.DB
    .prepare(`UPDATE v2_projects SET scope=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(JSON.stringify(next), Date.now(), project.id, user.id)
    .run();

  /*
   * ATTACHING IS THE SIGNAL THAT THIS FOOTAGE WILL BE CUT.
   *
   * So it is where forced alignment starts — not at the cut, where doc 17
   * puts it and where a person who has just pressed a button would wait ten
   * minutes for word timings they never asked about. In the background, and
   * idempotent: the same video attached to four projects is aligned once.
   *
   * It does not block the attach and cannot fail it. A cut on recogniser
   * timings is a cut; a cut that would not happen because a background job
   * could not be queued is not.
   */
  if (await shouldAlign(c.env, src.id)) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "align", ref_id: src.id });
    await dispatch(c.env, c.executionCtx, {
      type: "align",
      jobId: job.id,
      userId: user.id,
      sourceId: src.id,
    }).catch(() => {});
  }

  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: `Added ${src.title}`,
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    /* BOTH, because the scope is what this pass changed and the rules are
       what re-produces the cut from it. Restoring only the rules would undo
       an "Added that video" pass and leave the video added — which is what
       the first version of this did, and driving it is how that was found. */
    undo: { cuts: null, order: null, rules: JSON.stringify(rules), scope: JSON.stringify(scope) },
    firstChange: null,
  }).catch(() => {});

  return c.json({ ok: true, kept: out.kept, secs: out.secs });
});

/**
 * TAKE A VIDEO OUT OF AN OPEN CUT.
 *
 * Attach's other half, and until 4 Dec there wasn't one: a cut's videos
 * could only be added. The video leaves the scope and the cut is re-produced
 * from the rules over what is left. If the videos left have no moments at
 * all, it is refused and the cut stays as it is. If they have moments and
 * the rules keep none of them, the cut is empty and says so: that is what
 * was asked for, and the pass that did it can be undone.
 *
 * NOTHING IS DELETED BY IT (invariant 6). The video is still in the library
 * and is offered again under Add footage. Decisions made by hand about its
 * moments are rules, and rules stay: add the video back and they apply
 * again. The pass it records puts the scope back when it is undone. What
 * `attachedScope` guards against is a scope that shrinks without anyone
 * saying so; this is someone saying so about one video, by name.
 *
 * The last video can't be taken out: a cut made of nothing isn't a cut, and
 * a cut with no scope means the whole library, which is the opposite of what
 * was asked.
 */
app.post("/api/projects/:id/detach", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  /* attachedScope, not scopeOf, as in attach: narrowed to one video, scopeOf is that one alone. */
  const scope = attachedScope(project);
  if (!scope) return c.json({ error: "this cut draws on everything you have, so there's no one video to take out" }, 422);

  const b = await body<{ sourceId: string }>(c);
  const sourceId = said(b.sourceId);
  if (!scope.includes(sourceId)) return c.json({ error: "this cut isn't made from that video" }, 422);
  if (scope.length < 2) return c.json({ error: "it's the only video in this cut. Add another first." }, 422);

  const next = scope.filter((x) => x !== sourceId);
  /* Narrowed to the video being taken out, the narrowing goes with it. */
  const only = project.only_source_id === sourceId ? null : (project.only_source_id ?? null);
  const rules = await loadRules(c.env.DB, project.id);
  const out = await recomputeFromRules(c.env, {
    userId: user.id,
    projectId: project.id,
    rules,
    scope: scopeOf({ scope: JSON.stringify(next), only_source_id: only }),
  });
  if (!out) return c.json({ error: "the videos left have nothing in them to cut from" }, 422);

  await c.env.DB
    .prepare(`UPDATE v2_projects SET scope=?, only_source_id=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(JSON.stringify(next), only, Date.now(), project.id, user.id)
    .run();

  /* Its title for the record, if it is still in the library; taken out either way. */
  const src = await getSource(c.env.DB, sourceId, user.id);
  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: `Took out ${src?.title ?? "a video"}`,
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    /* The scope and the rules both, as attach records them, so undoing it puts the video back; and the narrowing, when it went with the video. */
    undo: { cuts: null, order: null, rules: JSON.stringify(rules), scope: JSON.stringify(scope), ...(only !== (project.only_source_id ?? null) ? { only: JSON.stringify(project.only_source_id) } : {}) },
    firstChange: null,
  }).catch(() => {});

  return c.json({ ok: true, kept: out.kept, secs: out.secs });
});

/**
 * ONLY THIS VIDEO, and back again.
 *
 * The one control in the prototype's project Footage tab that the build had
 * no route for, and the engine has supported it since the scope column
 * existed: `inScope` filters the candidate pool, so a cut narrowed to one
 * video is a cut the solver can already produce. There was simply no way to
 * ask for it.
 *
 * NOTHING IS LOST BY PRESSING IT. The narrowing is its own column and the
 * project's record of what it is made of does not move, so sending null
 * brings every attached video back without re-attaching anything. That is
 * the difference between this and writing a single id into `scope`, which
 * is what the obvious version would have done and what invariant 6 forbids.
 *
 * It recomputes before it writes, like every other rule change: if the
 * narrowed cut would be empty the narrowing is refused and the cut on screen
 * is still the cut in the database.
 */
app.post("/api/projects/:id/only", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ sourceId: string | null }>(c);
  const wanted = typeof b.sourceId === "string" ? b.sourceId.trim() : null;

  /* Checked against this project's own videos, for the same reason attach
     checks: a filter that takes arbitrary strings is a way to ask about
     somebody else's library. */
  const attached = attachedScope(project);
  if (wanted) {
    const src = await getSource(c.env.DB, wanted, user.id);
    if (!src) return c.json({ error: "that video isn't here" }, 404);
    if (attached && !attached.includes(wanted)) {
      return c.json({ error: "this cut isn't made from that video" }, 422);
    }
  }

  const rules = await loadRules(c.env.DB, project.id);
  const out = await recomputeFromRules(c.env, {
    userId: user.id,
    projectId: project.id,
    rules,
    scope: scopeOf({ scope: project.scope, only_source_id: wanted }),
  });
  if (!out) {
    return c.json(
      { error: wanted ? "there is nothing in that video this cut's rules would keep" : "there is nothing to cut" },
      422,
    );
  }

  await c.env.DB
    .prepare(`UPDATE v2_projects SET only_source_id=?, updated_at=? WHERE id=? AND user_id=?`)
    .bind(wanted, Date.now(), project.id, user.id)
    .run();

  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: wanted ? "Only one video" : "Every video again",
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    /* The rules are what re-produces the cut and the OLD narrowing is what
       this pass changed. Undoing without it would restore the rules and
       leave the cut looking at one video — the same defect the attach pass
       had and the reason that one carries its scope. */
    undo: {
      cuts: null,
      order: null,
      rules: JSON.stringify(rules),
      only: JSON.stringify(project.only_source_id ?? null),
    },
    firstChange: null,
  }).catch(() => {});

  return c.json({ ok: true, only: wanted, kept: out.kept, secs: out.secs });
});

/**
 * LABELLING: what backs what.
 *
 * Phase 0's eval set, made from inside the product because the footage is.
 * A claim arrives in the query string so the page is shareable and a reload
 * comes back to the same claim — there is no state here worth losing.
 *
 * The claim row is created on FIRST SIGHT rather than on first judgement, so
 * a claim the library backs with nothing is still in the set. Those are the
 * ones that teach a threshold to answer "nothing here backs this", and a set
 * without them teaches the opposite.
 */
/*
 * EVERY JUDGEMENT IN THIS USER'S SET, FROM BOTH TABLES.
 *
 * eval_judgements carries the labeller; eval_labels predates it and cannot
 * (its key is claim and clip alone — see src/schema.ts). Rows that have no
 * successor are read under LEGACY_LABELLER rather than attributed to
 * whoever is labelling now, because an agreement figure between a person
 * and their own unnamed earlier answers would be reported as agreement
 * between two people.
 */
const EVERY_JUDGEMENT = `
  SELECT j.claim_id AS claim_id, j.clip_id AS clip_id, j.labeller AS labeller, j.verdict AS verdict
    FROM eval_judgements j JOIN eval_claims c ON c.id = j.claim_id
   WHERE c.user_id = ?
  UNION ALL
  SELECT l.claim_id, l.clip_id, '${LEGACY_LABELLER}', l.verdict
    FROM eval_labels l JOIN eval_claims c ON c.id = l.claim_id
   WHERE c.user_id = ?
     AND NOT EXISTS (SELECT 1 FROM eval_judgements j
                      WHERE j.claim_id = l.claim_id AND j.clip_id = l.clip_id)`;

app.get("/eval", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const text = (c.req.query("claim") || "").trim();
  /* Who is answering. A name rather than an account: a claim belongs to the
     user who wrote it, so two labellers is two people at one keyboard. */
  const by = labellerName(c.req.query("by"), user.email.split("@")[0] || "me");

  const [claims, every] = await Promise.all([
    c.env.DB
      .prepare(
        `SELECT c.id, c.text,
                (SELECT COUNT(DISTINCT l.clip_id) FROM eval_labels l WHERE l.claim_id = c.id)
              + (SELECT COUNT(DISTINCT j.clip_id) FROM eval_judgements j
                   WHERE j.claim_id = c.id
                     AND NOT EXISTS (SELECT 1 FROM eval_labels l2
                                      WHERE l2.claim_id = j.claim_id AND l2.clip_id = j.clip_id)) AS judged
           FROM eval_claims c WHERE c.user_id=? ORDER BY c.created_at DESC LIMIT 40`,
      )
      .bind(user.id)
      .all<{ id: string; text: string; judged: number }>(),
    c.env.DB
      .prepare(EVERY_JUDGEMENT)
      .bind(user.id, user.id)
      .all<{ claim_id: string; clip_id: string; labeller: string; verdict: string }>(),
  ]);

  const progress = setProgress(
    (every.results ?? []).map((r) => ({ claimId: r.claim_id, clipId: r.clip_id, labeller: r.labeller })),
  );

  /*
   * HOW OFTEN THE JUDGE AGREED WITH A PERSON, as two counts.
   *
   * Counted here rather than per row, and never handed to the page per
   * moment: a verdict beside something you are about to answer is an
   * anchor, and the agreement between a person and a judge they were shown
   * measures the anchor.
   *
   * "Agreed with a person" means it matched ANY labeller's answer for that
   * pair, which is the generous reading and the honest one while the set
   * has disagreements in it — holding the judge to a verdict two people
   * could not settle would be scoring it on a question with no answer.
   */
  const { results: machineRows } = await c.env.DB
    .prepare(
      `SELECT m.claim_id, m.clip_id, m.verdict FROM eval_machine m
         JOIN eval_claims c ON c.id = m.claim_id
        WHERE c.user_id = ? AND m.version = ?`,
    )
    .bind(user.id, JUDGE_VERSION)
    .all<{ claim_id: string; clip_id: string; verdict: string }>();

  const humanSaid = new Map<string, Set<string>>();
  for (const r of every.results ?? []) {
    const key = `${r.claim_id}\u0000${r.clip_id}`;
    humanSaid.set(key, (humanSaid.get(key) ?? new Set()).add(r.verdict));
  }
  const machine = (machineRows ?? []).length
    ? {
        judged: (machineRows ?? []).length,
        agreed: (machineRows ?? []).filter((m) =>
          humanSaid.get(`${m.claim_id}\u0000${m.clip_id}`)?.has(m.verdict),
        ).length,
      }
    : null;

  let claim: { id: string; text: string } | null = null;
  let candidates: EvalData["candidates"] = [];
  let foundNothing = false;

  if (text) {
    const existing = (claims.results ?? []).find((x) => x.text === text);
    if (existing) {
      claim = { id: existing.id, text: existing.text };
    } else {
      const id = ulid();
      await c.env.DB
        .prepare(`INSERT INTO eval_claims (id,user_id,text,created_at) VALUES (?,?,?,?)`)
        .bind(id, user.id, text, Date.now())
        .run();
      claim = { id, text };
    }

    /* The same retrieval the room and the cut use, so the set is about the
       thing that actually runs rather than about a second search built to
       be measured. */
    const found = await findMaterial(c.env, user.id, text, 8);
    const moments = found.how === "recent" ? [] : found.moments;
    foundNothing = moments.length === 0;

    /* THIS labeller's answers, not everyone's: the page is somebody making
       up their own mind, and showing them what the other person said is the
       one thing that would make the agreement figure meaningless. */
    const open = claim;
    const mine = (every.results ?? []).filter((r) => r.claim_id === open.id && r.labeller === by);
    const byClip = new Map(mine.map((r) => [r.clip_id, r.verdict]));
    /* How many OTHERS have answered each one, which is honest to show and
       does not say what they answered. */
    const others = new Map<string, number>();
    for (const r of every.results ?? []) {
      if (r.claim_id !== open.id || r.labeller === by) continue;
      others.set(r.clip_id, (others.get(r.clip_id) ?? 0) + 1);
    }

    candidates = moments.map((m) => ({
      id: m.id,
      quote: m.quote,
      sourceTitle: m.source_title,
      verdict: isVerdict(byClip.get(m.id)) ? (byClip.get(m.id) as Verdict) : null,
      alsoJudged: others.get(m.id) ?? 0,
    }));
  }

  return c.html(
    page(
      { title: "What backs what — Aldershot", view: "archive", at: null, screenLabel: "Labelling", email: user.email },
      renderEval({
        claim,
        candidates,
        claims: claims.results ?? [],
        labels: progress.judgements,
        labeller: by,
        labellers: progress.labellers,
        doubleJudged: progress.doubleJudged,
        machine,
        foundNothing,
      }),
    ),
  );
});

/** One judgement. Replaces any earlier answer — changing your mind is a
    correction, not a second opinion. */
/**
 * THE SET, AS A FILE.
 *
 * Phase 0's acceptance says "the set EXISTS IN THE REPO with a runner" — not
 * in a database on one machine. A set that lives only in D1 cannot be
 * reviewed in a diff, cannot be checked out beside the code it is measuring,
 * and cannot be re-run against a model six months from now to see whether a
 * number moved.
 *
 * JSONL, one claim per line: appendable, diffable, and readable without
 * this product. Every judgement carries the quote and the word span beside
 * the id, because an id is only meaningful next to the database it came
 * from and the whole point of a file is to outlive one.
 *
 * WHAT COMES OUT IS SOMEBODY'S TRANSCRIPT. It is their own footage and
 * their own words, so this hands it to them and does not decide where it
 * goes; committing it is a choice the person makes.
 */
/**
 * ASK THE JUDGE ABOUT EVERYTHING THAT HAS BEEN LABELLED.
 *
 * One model call per claim, over exactly the pairs a person has answered —
 * see src/judge-run.ts for why it is the human judgements rather than
 * today's retrieval that sets the question list.
 *
 * A JOB, because the set is meant to reach two hundred judgements and that
 * is minutes of calls. The page shows it running like any other work in
 * this product.
 */
/**
 * SCORE ONE CLAIM, SYNCHRONOUSLY, OPTIONALLY ON A NAMED MODEL.
 *
 * The eval runner walks eval/adversarial.jsonl and asks this per claim. It
 * runs the SHIPPING judge — same prompts, same schema, same structural
 * downgrade — because an eval against a reimplementation measures the
 * reimplementation. The only thing it overrides is which model answers.
 *
 * OWNER ONLY WHEN A MODEL IS NAMED. The id reaches an inference binding and
 * spends money, and "try this model" is a thing the person paying for the
 * product gets to say rather than anybody with an account. Without a model
 * it is the ordinary judge on the ordinary capability, and anybody may ask
 * for that.
 *
 * Synchronous rather than a job: the runner wants an answer per claim to
 * aggregate, and a queue would make it poll nineteen times for work that
 * takes one call each.
 */
app.post("/api/eval/score", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const body = await c.req.json<{
    claim?: string;
    candidates?: Array<{ id?: string; quote?: string; sourceTitle?: string }>;
    model?: string;
    effort?: string;
  }>().catch(() => null);

  const claim = body?.claim?.trim();
  const candidates = (body?.candidates ?? [])
    .filter((x) => x?.id && x?.quote)
    .map((x) => ({ id: String(x.id), quote: String(x.quote), sourceTitle: String(x.sourceTitle ?? "") }));
  if (!claim || !candidates.length) return c.json({ error: "a claim and at least one candidate" }, 422);

  let model: ReturnType<typeof asCandidateModel> | undefined;
  if (body?.model) {
    if (!user.is_owner) return c.json({ error: "naming a model is owner-only" }, 403);
    if (!isModelId(body.model)) return c.json({ error: "that is not a model id" }, 422);
    /* An effort without a model would be an effort on whatever the
       capability resolved to, which is a run nobody could name afterwards. */
    if (body.effort !== undefined && !isEffort(body.effort)) {
      return c.json({ error: "that is not an effort level" }, 422);
    }
    model = asCandidateModel(body.model, body.effort as Parameters<typeof asCandidateModel>[1]);
  } else if (body?.effort !== undefined) {
    return c.json({ error: "an effort needs a model to go with it" }, 422);
  }

  const out = await judge(c.env, claim, candidates, model ? { model } : {});
  return c.json({
    model: out.model,
    /* Echoed so a scored run can be labelled by what actually ran, not by
       what was asked for. */
    effort: model?.effort ?? null,
    tokensIn: out.tokensIn,
    tokensOut: out.tokensOut,
    /* A degraded answer, named. `unanswered` above zero means some of the
       verdicts below are the default rather than a judgement, and a score
       computed over them is a score of the call failing. */
    unanswered: out.unanswered,
    reasked: out.reasked,
    /* The shipping shape, including what the structural downgrade did: a
       `backs` that pointed at nothing is a different answer from a `related`
       the model chose, and an eval that flattened them would hide the one
       rule the judge applies on the way out. */
    judgements: out.judgements.map((j) => ({
      clipId: j.id,
      verdict: j.said,
      raw: j.raw,
      downgraded: j.downgraded,
      why: j.why,
      /* Whether the model said anything about this clip AT ALL. An
         unanswered clip is scored `unrelated`, which is the honest default
         and an indistinguishable one: a report that cannot tell "it is a
         different subject" from "it never looked" sends you to fix the
         wrong thing. The first measurement did exactly that. */
      answered: j.answered,
    })),
  });
});

app.post("/api/eval/judge", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const judged = await c.env.DB
    .prepare(
      `SELECT COUNT(*) AS n FROM eval_claims c
        WHERE c.user_id = ?
          AND (EXISTS (SELECT 1 FROM eval_judgements j WHERE j.claim_id = c.id)
            OR EXISTS (SELECT 1 FROM eval_labels l WHERE l.claim_id = c.id))`,
    )
    .bind(user.id)
    .first<{ n: number }>();
  /* Refused rather than queued: a job that can only report "nothing to do"
     is a thing somebody has to watch finish to learn what they could have
     been told immediately. */
  if (!judged?.n) return c.json({ error: "nothing has been labelled yet" }, 422);

  const job = await createJob(c.env.DB, { user_id: user.id, type: "judge", ref_id: null });
  await dispatch(c.env, c.executionCtx, { type: "judge", jobId: job.id, userId: user.id });
  return c.json({ ok: true, jobId: job.id, claims: judged.n });
});

app.get("/api/eval/export", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const [claims, judgements, machine] = await Promise.all([
    c.env.DB
      .prepare("SELECT id, text, created_at FROM eval_claims WHERE user_id=? ORDER BY created_at")
      .bind(user.id)
      .all<{ id: string; text: string; created_at: number }>(),
    c.env.DB
      .prepare(
        `SELECT j.claim_id, j.clip_id, j.labeller, j.verdict,
                cl.quote AS quote, cl.start_word AS start_word, cl.end_word AS end_word,
                s.title AS source_title
           FROM (${EVERY_JUDGEMENT}) j
           LEFT JOIN v2_clips cl ON cl.id = j.clip_id
           LEFT JOIN sources s ON s.id = cl.source_id`,
      )
      .bind(user.id, user.id)
      .all<{
        claim_id: string;
        clip_id: string;
        labeller: string;
        verdict: string;
        quote: string | null;
        start_word: number | null;
        end_word: number | null;
        source_title: string | null;
      }>(),
    /* What the judge said, so the file carries both answers and
       `npm run eval:set` can compute the judge's two figures without a
       database, a model or a network. */
    c.env.DB
      .prepare(
        `SELECT m.claim_id, m.clip_id, m.version, m.model, m.verdict, m.raw, m.downgraded, m.line, m.why
           FROM eval_machine m JOIN eval_claims c ON c.id = m.claim_id
          WHERE c.user_id = ?`,
      )
      .bind(user.id)
      .all<{
        claim_id: string;
        clip_id: string;
        version: string;
        model: string;
        verdict: string;
        raw: string;
        downgraded: number;
        line: string | null;
        why: string | null;
      }>(),
  ]);

  const saidBy = new Map<string, (typeof machine.results)[number]>();
  for (const m of machine.results ?? []) saidBy.set(`${m.claim_id}\u0000${m.clip_id}`, m);

  const byClaim = new Map<string, typeof judgements.results>();
  for (const j of judgements.results ?? []) {
    const list = byClaim.get(j.claim_id) ?? [];
    list.push(j);
    byClaim.set(j.claim_id, list);
  }

  const lines = (claims.results ?? []).map((cl) =>
    JSON.stringify({
      claimId: cl.id,
      claim: cl.text,
      at: cl.created_at,
      /*
       * WHAT THE JUDGE SAID, once per claim rather than once per labeller:
       * it answered the pair, not the person, and repeating it under each
       * labeller would make a set with two labellers look like two
       * judgements from the model.
       */
      machine: [...new Set((byClaim.get(cl.id) ?? []).map((j) => j.clip_id))]
        .map((clipId) => saidBy.get(`${cl.id}\u0000${clipId}`))
        .filter((m) => m)
        .map((m) => ({
          clipId: m!.clip_id,
          verdict: m!.verdict,
          raw: m!.raw,
          downgraded: Boolean(m!.downgraded),
          line: m!.line,
          why: m!.why,
          version: m!.version,
          model: m!.model,
        })),
      judgements: (byClaim.get(cl.id) ?? []).map((j) => ({
        clipId: j.clip_id,
        labeller: j.labeller,
        verdict: j.verdict,
        quote: j.quote ?? "",
        sourceTitle: j.source_title ?? "",
        /* The backing utterance as a WORD SPAN, which is what Phase 0 asks
           for and what survives a re-alignment — milliseconds do not. Null
           on a moment scored before spans were written. */
        span: j.start_word === null || j.end_word === null ? null : [j.start_word, j.end_word],
      })),
    }),
  );

  return new Response(lines.join("\n") + (lines.length ? "\n" : ""), {
    headers: {
      "content-type": "application/x-ndjson",
      "content-disposition": 'attachment; filename="eval-set.jsonl"',
    },
  });
});

app.post("/api/eval/:claimId/:clipId", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ verdict: string; by?: string }>(c);
  if (!isVerdict(b.verdict)) return c.json({ error: "no such answer" }, 400);

  /* Ownership is checked on the CLAIM, which carries the user — a label row
     has no user of its own. */
  const owns = await c.env.DB
    .prepare(`SELECT id FROM eval_claims WHERE id=? AND user_id=?`)
    .bind(c.req.param("claimId"), user.id)
    .first<{ id: string }>();
  if (!owns) return c.json({ error: "not found" }, 404);

  /* The labeller rides on the body because the page knows who is answering
     and the row's key needs it. Same cleaning as the page does, so "ann" and
     "ann " cannot become two labellers who agree perfectly. */
  const by = labellerName(b.by, user.email.split("@")[0] || "me");

  await c.env.DB
    .prepare(
      `INSERT INTO eval_judgements (claim_id,clip_id,labeller,verdict,created_at) VALUES (?,?,?,?,?)
         ON CONFLICT(claim_id,clip_id,labeller)
         DO UPDATE SET verdict=excluded.verdict, created_at=excluded.created_at`,
    )
    .bind(c.req.param("claimId"), c.req.param("clipId"), by, b.verdict, Date.now())
    .run();

  return c.json({ ok: true });
});

/** What the plan page compares to know the loop moved on: the job's step, and the round and its angles (src/job-steps.ts). */
const planStamp = (run: JobNow, looped: Awaited<ReturnType<typeof loopOf>>): string =>
  `${stampOf(run)}|${looped ? `${looped.state.round}:${looped.state.quiet}:${looped.state.stopped ? 1 : 0}:${looped.live.map((a) => `${a.claim}/${a.band}/${a.lead ? 1 : 0}`).join(";")}` : "-"}`;

/** The plan page's stamp, for its live script: whether the loop has moved on, and whether it is still under way. */
app.get("/plan/:id/stamp", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.json({ error: "not found" }, 404);
  const run = await loopJob(c.env.DB, plan.id);
  return c.json({ stamp: planStamp(run, await loopOf(c.env.DB, plan.id)), waiting: run.running });
});

/** The plan on screen: the claim, the beats, and where the flow got to. */
app.get("/plan/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.notFound();

  /* The loop, when it has been started (src/loop.ts): the live angles, where it is, and what it proposes, with the cost. */
  const looped = await loopOf(c.env.DB, plan.id);
  const loopRun = await loopJob(c.env.DB, plan.id);
  let loop: PlanData["loop"] = null;
  if (looped) {
    const recent = looped.state.left.filter((l) => looped.state.round - l.round <= FLIP_ROUNDS).map((l) => norm(l.claim));
    const next = challenger(looped.live, recent);
    const waiting = !next && !!challenger(looped.live);
    let cost: string | null = null;
    if (next) {
      let takes = new Map<string, number>();
      if (plan.projectId) {
        const [{ results: cutBeats }, { results: takeRows }] = await Promise.all([
          c.env.DB.prepare("SELECT id, idx, clip_id FROM beats WHERE project_id = ? ORDER BY idx").bind(plan.projectId).all<{ id: string; idx: number; clip_id: string | null }>(),
          c.env.DB.prepare("SELECT t.beat_id, COUNT(*) AS n FROM takes t JOIN beats b ON b.id = t.beat_id WHERE b.project_id = ? GROUP BY t.beat_id").bind(plan.projectId).all<{ beat_id: string; n: number }>(),
        ]);
        takes = takesByPlanBeat(plan.beats.map((b) => ({ ref: b.id, found: b.found })), cutBeats ?? [], new Map((takeRows ?? []).map((t) => [t.beat_id, t.n]))).by;
      }
      cost = leadCostSays(leadCost(plan.beats, next.beats, (id) => takes.get(id) ?? 0));
    }
    loop = {
      says: loopSays(looped.state.round, looped.state.quiet, looped.state.stopped, waiting),
      live: looped.live.map((a) => ({ claim: a.claim, take: a.take, why: a.why, band: a.band, lead: a.lead })),
      proposal: next ? { claim: next.claim, why: next.why, cost: cost ?? "" } : null,
      stopped: looped.state.stopped,
    };
  }

  return c.html(
    page(
      { title: `${plan.topic} — Aldershot`, view: "essay", screenLabel: "The plan", email: user.email },
      renderPlan({
        loop,
        loopRun,
        live: { stamp: planStamp(loopRun, looped), waiting: loopRun.running },
        now: Date.now(),
        id: plan.id,
        topic: plan.topic,
        claim: plan.claim,
        state: plan.state,
        projectId: plan.projectId,
        beats: plan.beats.map((b) => ({
          id: b.id,
          role: b.role,
          name: b.name,
          need: b.need,
          kept: b.kept,
          found: b.found.length,
          backed: b.backed,
          /* The same sentence findForBeats gives, recomputed rather than
             stored: it is a fact about what this product can do, not about
             this plan, and storing it would freeze today's answer into a row
             that outlives it.
             The other gap — "nothing here says it" — IS about this plan and
             is derived from the stored count, so it survives a reload the
             way the thin mark does. */
          gap:
            b.role === "outside"
              ? "a voice that isn't yours — nothing here can find that yet"
              : b.backed === 0 && b.found.length
                ? "nothing here says it — the moments are about it, not of it"
                : null,
          byUser: b.byUser,
          /*
           * COMPUTED HERE, AND SO IT PERSISTS.
           *
           * The advice is a property of the sentence, not of the moment it
           * was typed — a need that names a motive will still name one
           * tomorrow. Returning it only from the POST would have shown it
           * once and lost it on the next page load, which is the wrong
           * lifetime for something the person may want to come back and fix.
           * Recomputed rather than stored, like `gap` above and for the same
           * reason: it is a fact about the words, derivable from them.
           */
          advice: b.byUser ? needAdvice(b) : null,
        })),
      }),
    ),
  );
});

/**
 * START A PLAN. The claim and the beats, and then it stops.
 *
 * Nothing is searched and nothing is cut: this is the cheap, reversible half,
 * and the flow holds here until the beats are answered. 11-BUILD-ORDER's
 * acceptance says it stops exactly once, and this is the once.
 */
/**
 * THREE VIDEOS THAT COULD BE MADE FROM ONE SEED.
 *
 * The step in front of the plan. `POST /api/plans` takes a topic and returns
 * one claim; this takes something somebody actually starts with — a quote, a
 * paragraph, a line from a video they want to open on — and returns a slate
 * to choose between. See src/angles.ts for why the object had to exist.
 *
 * WRITES NOTHING. The plan flow's own design is that everything before the
 * one stop is cheap and reversible and everything after it costs retrieval
 * and produces a cut. A slate is firmly before: you look at three, you pick
 * one, and only then does a plan exist.
 *
 * AND THE PRICING IS DELIBERATELY THE CHEAP SIGNAL. `candidatesFor` is
 * retrieval alone — no judge, no rerank, which is what `/find` pays for
 * later on the ONE angle that was chosen. Running the full compose here
 * would be three angles by eight beats of judging to answer a question that
 * only has to be "is there anything here about this at all". It is a weaker
 * answer than `/find` gives and it is the honest one for the price: a beat
 * counted as backed here can still turn out thin later, which is exactly
 * what the one stop is for.
 */
app.post("/api/angles", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ text: string; source?: string; speaker?: string; planId?: string }>(c);
  const text = said(b.text);
  if (!text) return c.json({ error: "what does it start from?" }, 400);
  /* The plan the slate is asked from, when there is one: it goes first, priced like the others. */
  const plan = b.planId ? await getPlan(c.env.DB, String(b.planId), user.id) : null;

  const drafted = await draftAngles(c.env, {
    text,
    source: said(b.source) || null,
    speaker: said(b.speaker) || null,
  });
  if (!drafted.angles.length) {
    return c.json(
      { error: "Couldn't find an argument in that — try a line that says something." },
      422,
    );
  }

  const has = async (need: string) => (await candidatesFor(c.env, user.id, need)).length > 0;
  const priced = await priceAngles(drafted.angles, has);
  const own = plan && plan.beats.length
    ? (await priceAngles([{ claim: plan.claim || text, take: OWN_TAKE, beats: plan.beats.filter((x) => x.kept).map((x) => ({ role: x.role, name: x.name, need: x.need })) }], has))[0] ?? null
    : null;
  return c.json({ angles: slateOrder(own, priced) });
});

/**
 * THE LOOP (src/loop.ts): keep rivals alive beside the plan, price them again
 * each round, rewrite the weakest, and propose a new lead only when one
 * outranks it. The first press starts it from the slate; each press after is
 * a round. Nothing here changes the plan: taking a proposal is a new plan.
 */
app.post("/plan/:id/loop", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.notFound();
  /* One round at a time: a press while one runs is the same round. */
  if (!(await loopJob(c.env.DB, plan.id)).running) {
    const job = await createJob(c.env.DB, { user_id: user.id, type: "loop", ref_id: plan.id });
    await dispatch(c.env, c.executionCtx, { type: "loop", jobId: job.id, userId: user.id, planId: plan.id });
  }
  return c.redirect(`/plan/${plan.id}#loop`, 303);
});

/** Take the angle the loop proposes: a new plan from it, carrying the loop with the leads swapped. The plan you were on stays. */
app.post("/plan/:id/loop/lead", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.notFound();
  const was = await loopOf(c.env.DB, plan.id);
  const recent = (was?.state.left ?? []).filter((l) => (was?.state.round ?? 0) - l.round <= FLIP_ROUNDS).map((l) => norm(l.claim));
  const next = was ? challenger(was.live, recent) : null;
  const old = was?.live.find((a) => a.lead);
  if (!was || !next || !old) return c.redirect(`/plan/${plan.id}#loop`, 303);
  const planId = await createPlan(c.env.DB, { userId: user.id, topic: plan.topic, claim: next.claim, beats: next.beats });
  await saveLoop(
    c.env.DB,
    planId,
    { round: was.state.round, quiet: 0, stopped: false, left: [...was.state.left, { claim: old.claim, round: was.state.round }], challenger: null },
    was.live.map((a) => ({ ...a, id: undefined, lead: a.id === next.id })),
  );
  return c.redirect(`/plan/${planId}#loop`, 303);
});

app.post("/api/plans", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ topic: string; claim?: string; beats?: unknown }>(c);
  const topic = said(b.topic);
  if (!topic) return c.json({ error: "what is it about?" }, 400);

  /*
   * A CHOSEN ANGLE ARRIVES ALREADY DRAFTED, and re-drafting it would throw
   * away the thing the person just chose: they picked one of three claims,
   * and asking the model again would answer a different question and return
   * a fourth. The beats are re-read through the slate's own parser rather
   * than trusted, so a hand-made request cannot post a shape the rest of the
   * flow has never seen.
   */
  const chosen = b.claim ? parseAngles({ angles: [{ claim: b.claim, take: "", beats: b.beats }] })[0] : null;
  if (chosen) {
    const planId = await createPlan(c.env.DB, {
      userId: user.id,
      topic,
      claim: chosen.claim,
      beats: chosen.beats,
    });
    return c.json({ planId, claim: chosen.claim, beats: chosen.beats.length });
  }

  const draft = await draftPlan(c.env, topic);
  if (!draft.beats.length) {
    return c.json({ error: "Couldn't find an argument in that — try saying what it should argue." }, 422);
  }

  const planId = await createPlan(c.env.DB, {
    userId: user.id,
    topic,
    claim: draft.claim,
    beats: draft.beats,
  });
  return c.json({ planId, claim: draft.claim, beats: draft.beats.length });
});

/**
 * The plans this person has started.
 *
 * Added because nothing listed them: a plan you walked away from was still in
 * the database, still unfinished, and reachable only by the URL you no longer
 * had. See listPlans. It is also what lets scripts/surfaces.cjs reach
 * /plan/:id, which no crawl could before — a page the product could not list
 * is a page no check can find either.
 */
app.get("/api/plans", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ plans: await listPlans(c.env.DB, user.id) });
});

/**
 * DECLARE A SECTION, IN YOUR OWN WORDS, INTO A PLAN THAT ALREADY EXISTS.
 *
 * Until this route, a plan's beats were whatever a model drafted at the moment
 * it was made, and the only thing anybody could do to them afterwards was keep
 * or cut: `createPlan` writes every beat in one INSERT. So a plan could not
 * grow. Somebody who knew their piece needed a section on orbital mechanics
 * had no way to say so, which is the opposite of invariant 10's "the user's
 * own words win where they exist" at the one point where their words are the
 * whole contribution.
 *
 * `need` is stored exactly as typed, because it IS the retrieval query. What
 * the on-camera stoplist makes of it comes back as `advice` for the page to
 * show beside the row — never as a refusal. See needAdvice in src/plan.ts for
 * why a model's sentence is rejected there and a person's is not.
 */
app.post("/api/plans/:id/beats", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.json({ error: "not found" }, 404);

  const b = await body<{ name?: string; need?: string; role?: string }>(c);
  const name = String(b.name ?? "").trim();
  const need = String(b.need ?? "").trim();
  /* Both, because a section with no name cannot be referred to and one with
     nothing to show cannot be searched for. */
  if (!name || !need) {
    return c.json({ error: "a section needs a name and what it has to show" }, 422);
  }

  const beat = await addBeat(c.env.DB, plan.id, {
    name,
    need,
    role: (ROLES as readonly string[]).includes(String(b.role)) ? (b.role as Role) : undefined,
  });
  return c.json({ beat, advice: needAdvice(beat) });
});

/** Keep or cut one beat — the answer to the stop, beat by beat. */
app.post("/api/plans/:id/beats/:beatId", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.json({ error: "not found" }, 404);

  const beatId = c.req.param("beatId");
  if (!plan.beats.some((x) => x.id === beatId)) return c.json({ error: "no such beat" }, 404);

  const b = await body<{ kept: boolean }>(c);
  await setBeatKept(c.env.DB, plan.id, beatId, Boolean(b.kept));
  return c.json({ ok: true });
});

/**
 * PAST THE STOP: find footage for every kept beat.
 *
 * The expensive half, and it does not run until the beats have been answered
 * — which is the point of the stop. Each beat's `need` goes through the same
 * retrieval the room's search box uses, so the plan and the library can never
 * disagree about what is in it.
 */
app.post("/api/plans/:id/find", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.json({ error: "not found" }, 404);

  /*
   * ONE BEAT, OR ALL OF THEM.
   *
   * Topping up one section had to re-pay for every other one, which is the
   * difference between a plan you can come back to and a plan you run once.
   * Absent `beatId`, this is exactly what it always was.
   */
  const scope = await body<{ beatId?: string }>(c).catch(() => ({}) as { beatId?: string });
  const only = scope.beatId;
  if (only && !plan.beats.some((x) => x.id === only)) {
    return c.json({ error: "no such beat" }, 404);
  }

  const kept = plan.beats.filter((x) => x.kept && (!only || x.id === only));
  if (!kept.length) {
    return c.json(
      { error: only ? "that section is cut — keep it first" : "every beat is cut — keep at least one" },
      422,
    );
  }

  /* The compose — retrieval, the judge, the rerank — is src/beat-find.ts,
     where the degradation can be tested: a judge that throws must cost the
     ordering and the coverage, never the beat. */
  const found = await findForBeats(kept, (need) => candidatesFor(c.env, user.id, need));

  await setFound(
    c.env.DB,
    plan.id,
    new Map(found.map((f) => [f.beatId, { ids: f.clipIds, backed: f.backed }])),
  );
  return c.json({
    ok: true,
    beats: found.map((f) => ({
      beatId: f.beatId,
      found: f.clipIds.length,
      backed: f.backed,
      thin: f.thin,
      gap: f.gap,
    })),
  });
});

/**
 * CUT IT. The plan becomes a project.
 *
 * 11-BUILD-ORDER's acceptance: "Cut it saves a project the Editor restores
 * with the plan's order as rule 03". The plan's order is a RULE rather than
 * baked into the beats, so it can be switched off like any other — which is
 * invariant 1 holding even for an order somebody spent a planning flow
 * arriving at.
 */
app.post("/api/plans/:id/cut", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const plan = await getPlan(c.env.DB, c.req.param("id"), user.id);
  if (!plan) return c.json({ error: "not found" }, 404);
  if (plan.state === "beats") return c.json({ error: "find the footage first" }, 422);
  if (plan.projectId) return c.json({ ok: true, projectId: plan.projectId, already: true });

  const clipIds = plan.beats.filter((b) => b.kept).flatMap((b) => b.found);
  if (!clipIds.length) return c.json({ error: "nothing was found for any beat" }, 422);

  /* By id, wherever in the library they are: a plan's moments used to have to be among the library's newest sixty
     (they were looked for in that list), so a plan made from older footage was told its footage was gone. Newest first, as that list was. */
  const moments = (await momentsByIds(c.env.DB, user.id, clipIds)).sort((a, b) => b.created_at - a.created_at || (a.id < b.id ? -1 : 1));
  if (!moments.length) return c.json({ error: "that footage is no longer here" }, 422);

  const project = await createProject(c.env.DB, {
    user_id: user.id,
    title: titleFromBrief(plan.topic, "An essay"),
    kind: "essay",
    source_id: null,
    brief: plan.claim || plan.topic,
    /* Scoped to whatever the beats actually found, so the cut draws on the
       footage the plan was built from and not the whole library. */
    scope: [...new Set(moments.map((m) => m.source_id))],
  });

  /*
   * THE PLAN'S ORDER, AS A RULE. Beat order is not chronological and not by
   * thread — it is the argument — so it arrives as a `cids` keep rule listing
   * the moments in the order the beats put them, and an order rule saying to
   * run them as given.
   */
  const ordered = clipIds.filter((id) => moments.some((m) => m.id === id));
  const rules: Rule[] = [
    {
      id: "r-keep-plan",
      kind: "keep",
      cids: ordered,
      on: true,
      text: "Keep what the plan found.",
    },
    { id: "r-order", kind: "order", order: "given", on: true, text: orderText("given") },
  ];

  const out = await recomputeFromRules(c.env, {
    userId: user.id,
    projectId: project.id,
    rules,
    scope: [...new Set(moments.map((m) => m.source_id))],
  });
  if (!out) return c.json({ error: "that footage is no longer here" }, 422);
  await saveRules(c.env.DB, project.id, rules);
  await setPlanProject(c.env.DB, plan.id, project.id);

  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: plan.claim || plan.topic,
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)} · from the plan`,
    firstChange: null,
  }).catch(() => {});

  return c.json({ ok: true, projectId: project.id, href: `/p/${project.id}/cut`, kept: out.kept });
});

/**
 * THIS CUT, AS A TIMELINE SOMEBODY ELSE'S EDITOR CAN OPEN.
 *
 * Doc 09's escape hatch and Phase 1's last acceptance item. It is a GET that
 * downloads, because that is what an escape hatch should be: no job, no
 * queue, no waiting — the edit is already data, and this is the data.
 *
 * Built from `edlForProject`, which is the SAME function the render uses. A
 * second path to "what is in this cut" would be a second answer, and the
 * whole claim of an interchange file is that it is the film you were just
 * watching.
 */
app.get("/api/projects/:id/timeline.otio", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const ghost = await ghostStop(c, project.id);
  if (ghost) return ghost;
  const unread = await confirmStop(c, user.id, project);
  if (unread) return unread;

  const built = await edlForProject(c.env, project, user.id);
  if (!built || !built.edl.cuts.length) {
    return c.json({ error: "there is nothing in this cut to export yet" }, 422);
  }

  /*
   * WHAT EACH CLIP'S FILE IS CALLED, so an editor can relink it.
   *
   * The timeline points at filenames rather than at our storage — every URL
   * this product could write is presigned and expires, and an .otio that
   * relinks to nothing next week is worse than one that asks to be pointed
   * at a folder. So the names have to come from somewhere, and the somewhere
   * is the user's own sources.
   */
  const sources = await listSources(c.env.DB, user.id, "newest");
  const media = new Map(
    sources.map((s) => [
      s.r2_key,
      { name: s.filename || `${s.title}.mp4`, durationMs: s.duration_s ? s.duration_s * 1000 : null },
    ]),
  );

  const timing = await timingForProject(c.env, project.id);
  const body = otioJson(built.edl, { name: project.title, media, timing: timing.source });
  return new Response(body, {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="${(project.title || "timeline").replace(/[^\w.\- ]/g, "_")}.otio"`,
    },
  });
});

/**
 * THE SAME CUT FOR PREMIERE AND RESOLVE, AS FINAL CUT 7 XML — doc 22, row 2.
 *
 * Beside the .otio, not instead of it: Premiere's OTIO import is a beta that
 * has to be switched on, and XML is the format both editors import as they
 * come. Built from the same `edlForProject` as the render and the .otio, with
 * the same filenames, for the same reasons. What it adds is a marker on every
 * clip, carrying what the .otio keeps in metadata an editor never shows —
 * plus, for a picture that isn't the person's own, the cue sheet's label and
 * how it was made.
 *
 * ?fps= picks the timeline's rate (24, 25 or 30; anything else is 25). See
 * src/xmeml.ts for why the rate is a choice here and a fact nowhere.
 */
async function xmemlInputs(c: Ctx) {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return { error: c.json({ error: "not found" }, 404) } as const;
  const ghost = await ghostStop(c, project.id);
  if (ghost) return { error: ghost } as const;
  const unread = await confirmStop(c, user.id, project);
  if (unread) return { error: unread } as const;
  const built = await edlForProject(c.env, project, user.id);
  if (!built || !built.edl.cuts.length) return { error: c.json({ error: "there is nothing in this cut to export yet" }, 422) } as const;
  const sources = await listSources(c.env.DB, user.id, "newest");
  const media = new Map(
    sources.map((s) => [s.r2_key, { name: s.filename || `${s.title}.mp4`, durationMs: s.duration_s ? s.duration_s * 1000 : null }]),
  );
  const timing = await timingForProject(c.env, project.id);
  /* The cue sheet's word on each picture that isn't the person's own, keyed
     the way an EDL cut names a beat. */
  const notes = new Map(
    (await cueSheetFor(c.env.DB, project.id)).map((e) => [`b:${e.beatId}`, [`${e.how}`, `Label on screen: ${e.label}.`]]),
  );
  const opts = { name: project.title, media, timing: timing.source, fps: asRate(c.req.query("fps")), notes };
  const file = (project.title || "timeline").replace(/[^\w.\- ]/g, "_");
  return { edl: built.edl, opts, file } as const;
}

app.get("/api/projects/:id/timeline.xml", async (c) => {
  const x = await xmemlInputs(c);
  if ("error" in x) return x.error;
  return new Response(xmemlTimeline(x.edl, x.opts), {
    headers: { "content-type": "application/xml; charset=utf-8", "content-disposition": `attachment; filename="${x.file}.xml"` },
  });
});

/* Resolve leaves an XML's markers behind; this is the file it reads them from
   (Timeline › Import › Timeline Markers from EDL). Same rate as the XML. */
app.get("/api/projects/:id/markers.edl", async (c) => {
  const x = await xmemlInputs(c);
  if ("error" in x) return x.error;
  return new Response(resolveMarkers(x.edl, x.opts), {
    headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${x.file} markers.edl"` },
  });
});

/**
 * THE CUE SHEET, which ships with the file.
 *
 * Doc 09 lists it among the export formats beside the subtitle file and the
 * provenance manifest, and Phase 6 accepts on it arriving "without user
 * action" — so there is no setting and nothing to tick. A cut with no
 * generated or stock pictures gets a document that says so, rather than a
 * 404: "there are none" is an answer somebody may need to show.
 */
app.get("/api/projects/:id/cuesheet", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const entries = await cueSheetFor(c.env.DB, project.id);
  const name = (project.title || "cue-sheet").replace(/[^\w.\- ]/g, "_");
  return new Response(cueSheetText(entries, project.title || "Untitled"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "content-disposition": `attachment; filename="${name} cue sheet.txt"`,
    },
  });
});

/**
 * THE DISPUTE FILE, assembled as the video is made.
 *
 * Doc 09 is emphatic that this exists BEFORE a claim arrives, not after one:
 * a document written in answer to a complaint is written by somebody with a
 * reason to shade it, and it lands weeks late. Nothing here is computed on
 * demand except the division — the ledger, the missions and the attributions
 * were all written as the cut was built.
 *
 * The runtime comes from the same EDL the render is built from, so the ratio
 * is about the file somebody would actually publish rather than about the
 * blocks on the page. Where there is no EDL to measure, the file says the
 * runtime is not known rather than reporting nought to one.
 */
app.get("/api/projects/:id/dispute", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const entries = await disputeFor(c.env.DB, project.id);
  const built = entries.length ? await edlForProject(c.env, project, user.id) : null;
  const totalS = built ? built.edl.durationMs / 1000 : null;
  const clipS = entries.reduce((n, e) => n + usedSeconds(e), 0);

  const name = (project.title || "dispute-file").replace(/[^\w.\- ]/g, "_");
  return new Response(
    disputeText(entries, commentary(totalS, clipS), project.title || "Untitled"),
    {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "content-disposition": `attachment; filename="${name} dispute file.txt"`,
      },
    },
  );
});

/**
 * BEFORE YOU POST.
 *
 * Doc 09's checklist, assembled from everything that was written down as the
 * cut was made — the dispute file's rows, the cue sheet's, the captions the
 * EDL produces, and the loudness of the last export of this project.
 *
 * NOTHING IS COMPUTED SPECIALLY FOR IT and nothing is asked of a model. If a
 * line here could only be answered by going and looking at the video now,
 * that line would be a promise this product makes once and breaks whenever
 * the job is slow.
 *
 * THE LOUDNESS IS THE LAST RENDER'S, and is "not measured" before there is
 * one. A cut that has never been exported has no loudness — the number is a
 * property of a finished file, not of a plan — and saying so is better than
 * predicting it.
 */
/**
 * THE CHECKLIST, COMPUTED. Shared by the page and the text file.
 *
 * Two callers and one computation, so the sheet somebody reads and the file
 * they hand to a lawyer can never disagree about what was checked.
 */
async function beforePostFor(c: Ctx, project: Awaited<ReturnType<typeof getProject>> & object, userId: string) {
  const user = { id: userId };
  const external = await disputeFor(c.env.DB, project.id);
  const pictures = await cueSheetFor(c.env.DB, project.id);
  const built = await edlForProject(c.env, project, user.id);
  const cues = built ? captionCues(built.edl) : [];

  const last = await c.env.DB
    .prepare(
      `SELECT lufs, true_peak, caption_style FROM renders
        WHERE project_id=? AND user_id=? AND state='ready'
        ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(project.id, user.id)
    .first<{ lufs: number | null; true_peak: number | null; caption_style: string | null }>();

  const lines = beforePost({
    external,
    commentary: commentary(
      built ? built.edl.durationMs / 1000 : null,
      external.reduce((n, e) => n + usedSeconds(e), 0),
    ),
    pictures,
    loudness: loudnessVerdict({
      lufs: last?.lufs ?? null,
      truePeak: last?.true_peak ?? null,
      lra: null,
    }),
    tooFast: overTheLimit(cues),
    sidecar: sidecarWanted(last?.caption_style ?? null),
    cueCount: cues.length,
    everRendered: Boolean(last),
    hasClaim: Boolean(
      await c.env.DB
        .prepare(`SELECT 1 AS n FROM plans WHERE project_id=? AND user_id=? AND claim IS NOT NULL LIMIT 1`)
        .bind(project.id, user.id)
        .first<{ n: number }>(),
    ),
  });

  return lines;
}

app.get("/api/projects/:id/before-post", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const lines = await beforePostFor(c as Ctx, project, user.id);

  const name = (project.title || "before-you-post").replace(/[^\w.\- ]/g, "_");
  return new Response(checklistText(lines, project.title || "Untitled"), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "content-disposition": `attachment; filename="${name} before you post.txt"`,
    },
  });
});

/**
 * THE PROVENANCE MANIFEST.
 *
 * Doc 09's Provenance record row, which it marks "always on". Every source,
 * every edit, and what was left out and by which rule — the rules being the
 * edits, because invariant 1 says a cut IS its rules.
 *
 * The left-out list is computed from the same compute() the editor's Footage
 * tab reads, over the same scoped pool, so the manifest and the screen cannot
 * disagree about which rule removed what. Computing it any other way would
 * make this a second opinion about the cut rather than a record of it.
 */
/**
 * THE LEDGER: every moment in or out, and the rule that decided, as a page
 * of Markdown a person reads (src/ledger.ts). Judged from the same rules
 * over the same scoped pool as the Footage lens and the manifest, so the
 * three cannot disagree.
 */
app.get("/api/projects/:id/ledger", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const rules = await loadRules(c.env.DB, project.id);
  const pool = await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(rules));
  const judged = rules.length ? compute(rules, { set: (await footageSetFor(c.env, user.id, pool)).set }).st : [];
  const at = new Map(pool.map((m) => [String(m.id), `${m.source_title ?? "a video"} ${hms(m.start_ms / 1000)}`]));
  const body = cutLedger(
    project.title || "Untitled",
    rules,
    judged.map((m) => ({ in: m.in, byId: m.byId, dropId: m.dropId, contest: m.contest, text: m.text, where: at.get(String(m.id)) ?? "a video" })),
  );
  const name = (project.title || "ledger").replace(/[^\w.\- ]/g, "_");
  return new Response(body, {
    headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${name} ledger.md"` },
  });
});

app.get("/api/projects/:id/manifest", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const rules = await loadRules(c.env.DB, project.id);
  const pool = await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(rules));
  const judged = rules.length ? compute(rules, { set: (await footageSetFor(c.env, user.id, pool)).set }).st : [];

  /* What each rule says, by its own name, so leftOut reads in the person's
     words rather than in rule ids. */
  const saysOf = new Map(rules.map((r, n) => [String(r.id), r.text ?? `rule ${n + 1}`]));
  const leftOut: LeftOut[] = judged
    .filter((m) => !m.in && m.dropId !== null)
    .map((m) => ({
      momentId: String(m.id),
      text: m.text,
      rule: saysOf.get(String(m.dropId)) ?? "a rule that is no longer in the set",
    }));

  const external = await disputeFor(c.env.DB, project.id);
  const pictures = await cueSheetFor(c.env.DB, project.id);

  /* The sources this cut actually draws on: the user's own, plus whoever the
     external clips belong to. */
  const own = await listSources(c.env.DB, user.id, "newest");
  const used = new Set(pool.map((m) => m.source_id));
  const sources: ManifestSource[] = own
    .filter((srcRow) => used.has(srcRow.id) || srcRow.id === project.source_id)
    .map((srcRow) => ({ id: srcRow.id, title: srcRow.title, from: "yours" }));
  for (const e of external) {
    sources.push({
      id: e.ledgerId,
      title: e.sourceTitle ?? e.channel ?? "an external clip",
      from: e.platform ?? "elsewhere",
      ...(e.url ? { url: e.url } : {}),
    });
  }

  /* The claim and its beats, where this cut came from a plan. */
  const planRow = await c.env.DB
    .prepare(`SELECT id, claim FROM plans WHERE project_id=? AND user_id=? ORDER BY created_at DESC, id DESC LIMIT 1`)
    .bind(project.id, user.id)
    .first<{ id: string; claim: string | null }>();
  let claim: Parameters<typeof buildManifest>[0]["claim"] = null;
  if (planRow?.claim) {
    const { results } = await c.env.DB
      .prepare(`SELECT name, need, found FROM plan_beats WHERE plan_id=? AND kept=1 ORDER BY idx`)
      .bind(planRow.id)
      .all<{ name: string; need: string; found: string | null }>();
    claim = {
      text: planRow.claim,
      beats: (results ?? []).map((b) => ({
        name: b.name,
        need: b.need,
        found: b.found ? (JSON.parse(b.found) as string[]) : [],
      })),
    };
  }

  const built = await edlForProject(c.env, project, user.id);

  /*
   * AND WHAT WAS STRUCK, which for most cuts is the whole of the editing.
   *
   * `leftOut` above covers moments a rule removed, and on a cut made by
   * striking text it is empty — there are no scored moments, so the engine
   * judged nothing. buildBlocks is the one place that says what a cut IS, so
   * the struck blocks come from there, exactly as the render does.
   */
  const { blocks } = await blocksForProject(c.env.DB, project, user.id);
  const struckOut = blocks
    .filter((b) => b.struck && b.text.trim())
    .map((b) => ({ blockId: b.id, text: b.text.trim() }));

  const body = manifestJson(
    buildManifest({
      projectId: project.id,
      title: project.title || "Untitled",
      runtimeS: built ? Math.round(built.edl.durationMs / 1000) : null,
      sources,
      rules,
      leftOut,
      struckOut,
      pictures,
      external,
      claim,
      madeAt: Date.now(),
    }),
  );

  const name = (project.title || "manifest").replace(/[^\w.\- ]/g, "_");
  return new Response(body, {
    headers: {
      "content-type": "application/json",
      "content-disposition": `attachment; filename="${name} provenance.json"`,
    },
  });
});

/**
 * THE SIGN-IN PAGE.
 *
 * The header's "Sign in" jumped to #start — the signup form on the landing
 * page, under a button reading "Start free". The plumbing is the same either
 * way (the emailed link finds an account or makes one), which is why it was
 * built as a jump; but somebody who already has an account and is shown
 * "Start free" has not been answered, and the owner said so after clicking it.
 *
 * Registered here with the other auth routes, which puts it far above every
 * parameterised route in this file. Nothing could shadow a two-segment path
 * today — there is no catch-all GET — and scripts/surfaces.cjs's shadow check
 * only looks at four-segment patterns, so it would not warn if something did.
 */
app.get("/signin", async (c) => {
  await ensureV2Schema(c.env.DB);
  /* Already signed in? Then this page is not the answer; the room is. */
  const who = await currentUser(c.env, c.req.header("cookie"));
  if (who) return c.redirect("/", 302);

  return c.html(
    renderSignIn({
      google: googleConfigured(c.env),
      error: c.req.query("error") ?? null,
      sentTo: c.req.query("sent") ?? null,
      devLink: c.env.DEV_LOGIN_EMAIL ? (c.req.query("link") ?? null) : null,
    }),
  );
});

/**
 * THE RECEIPTS PAGE A VIEWER READS.
 *
 * PUBLIC, and deliberately the only thing here that is. No requireUser, no
 * cookie, no referrer check: a link in a video description has to work for
 * somebody who has never heard of this product, on a phone, in one tap.
 *
 * The token is the whole of the authorisation and it is unguessable; a
 * revoked page is gone, and an unknown token is a plain 404 rather than
 * anything that distinguishes "never existed" from "taken down". Somebody
 * guessing tokens learns nothing either way.
 *
 * It is rebuilt from the rows on every request rather than stored as HTML.
 * A receipt that could drift from the ledger behind it is not a receipt, and
 * a maker who corrects an attribution should not have to republish.
 */
/**
 * WHAT THIS PRODUCT REFUSES TO DO.
 *
 * Public, unauthenticated, and deliberately boring to fetch. Every editor can
 * list what it does, and that list is the same list everywhere and getting
 * shorter as a model with ffmpeg does more of it for nothing. The half nobody
 * publishes is what a tool will not do however nicely it is asked.
 *
 * Under /.well-known/ because that is where a machine already looks for a
 * statement about a site, and it is not called a manifest: this product
 * already has one of those at /api/projects/:id/manifest, and it is a
 * different thing — the provenance of one cut rather than the shape of the
 * product.
 *
 * src/refusals.ts carries the list and the proof behind each line; the gate
 * refuses to let a refusal exist here without something that enforces it.
 */
app.get("/.well-known/aldershot.json", (c) =>
  c.json(refusalsDocument(new URL(c.req.url).origin), 200, {
    /* It changes when the product's spine changes, which is rarely. */
    "cache-control": "public, max-age=3600",
    "access-control-allow-origin": "*",
  }),
);

/**
 * THE SAME RECEIPT, AS DATA.
 *
 * The editing layer is a commodity and the evidence is not. This route is the
 * evidence, addressable: a cut's receipts, citable by URL, readable by anything,
 * and revocable by the maker at any moment. That last property is the one that
 * matters and the reason this is a URL rather than a payload somebody can keep
 * — a receipt that can be detached from its subject is not a receipt, so the
 * only way to hold one is to hold a link the maker can switch off.
 *
 * A SEPARATE URL RATHER THAN `Accept` NEGOTIATION. The HTML below is served
 * `cache-control: public, max-age=300` with no `Vary`, so a shared cache that
 * had seen one content type would serve it to readers who asked for the other.
 * Adding `Vary: Accept` would fix that and give up most of the caching; a
 * second address costs nothing and can be pasted into a citation.
 *
 * CORS is open because the resource is public by token and this route reads no
 * cookie, so there is no credential for a browser to attach to a cross-origin
 * read. It is registered before the page route: no token contains a dot.
 */
app.get("/r/:file{[0-9a-z]+\\.json}", async (c) => {
  await ensureV2Schema(c.env.DB);
  const page = await publishedReceipt(c.env.DB, c.req.param("file").replace(/\.json$/, ""));
  if (!page) return c.json({ error: "There is no receipts page here." }, 404);
  return c.json(page, 200, {
    "cache-control": "public, max-age=300",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex",
    "access-control-allow-origin": "*",
  });
});

app.get("/r/:token", async (c) => {
  await ensureV2Schema(c.env.DB);
  const page = await publishedReceipt(c.env.DB, c.req.param("token"));
  if (!page) return c.text("There is no receipts page here.", 404);

  return new Response(receiptsHtml(page), {
    headers: {
      "content-type": "text/html; charset=utf-8",
      /* Fresh enough that a corrected credit shows up, cheap enough that a
         link in a popular description does not re-read the ledger per view. */
      "cache-control": "public, max-age=300",
      "referrer-policy": "no-referrer",
      "x-robots-tag": "noindex",
    },
  });
});

/**
 * Publish the receipts page, or take it down.
 *
 * A form post rather than a fetch, so this needs nothing in client.ts — and
 * because publishing something to the public web should feel like pressing a
 * button on a page rather than like a thing that happened while you were
 * looking elsewhere.
 */
app.post("/api/projects/:id/receipts", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const form = await c.req.formData().catch(() => null);
  const wants = String(form?.get("do") ?? "publish");

  if (wants === "revoke") {
    /* Revoked, not deleted: a page that was never published and a page
       somebody took down are different facts, and only one of them is worth
       being able to answer a question about later. */
    await c.env.DB
      .prepare(`UPDATE receipt_pages SET revoked_at=? WHERE project_id=? AND user_id=?`)
      .bind(Date.now(), project.id, user.id)
      .run();
  } else {
    /*
     * A NEW TOKEN EVERY TIME IT IS PUBLISHED.
     *
     * Republishing after a revoke has to mint a fresh one, or the old link
     * in somebody's cached description comes back to life the moment the
     * maker changes their mind twice.
     */
    const token = `${ulid()}${Math.random().toString(36).slice(2, 10)}`.toLowerCase();
    await c.env.DB
      .prepare(
        `INSERT INTO receipt_pages (project_id, user_id, token, published_at, revoked_at)
         VALUES (?,?,?,?,NULL)
         ON CONFLICT(project_id) DO UPDATE SET token=excluded.token,
           published_at=excluded.published_at, revoked_at=NULL`,
      )
      .bind(project.id, user.id, token, Date.now())
      .run();
  }
  return c.redirect(`/api/projects/${project.id}/receipts`, 303);
});

/**
 * Where the maker manages it: the state, the link, and the one press.
 *
 * A small page of its own rather than a panel in the editor, because it is
 * the only control in this product that puts something on the public web and
 * it should be somewhere a person arrives on purpose.
 */
/*
 * AT /p/:id/receipts, FOR THE REASON THE COMMENT ABOVE ALREADY GIVES.
 *
 * "A small page of its own ... somewhere a person arrives on purpose" — and it
 * answered at /api/projects/:id/receipts, which is not somewhere a person
 * arrives at all. Second one found the same day as the Scout board, by the
 * same derived inventory, for the same reason: every crawl in this repo skips
 * /api/, so a page there has no checks on it.
 *
 * The POST stays under /api/: publishing and revoking are actions, and that
 * is where actions belong. Only the page moved.
 */
const receiptsAdmin = async (c: Ctx) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  /* string | undefined on a standalone handler, string on an inline one. */
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.notFound();

  const row = await c.env.DB
    .prepare(`SELECT token, revoked_at FROM receipt_pages WHERE project_id=? AND user_id=?`)
    .bind(project.id, user.id)
    .first<{ token: string; revoked_at: number | null }>();
  const live = row && row.revoked_at === null ? row.token : null;
  const url = live ? new URL(`/r/${live}`, c.req.url).toString() : null;
  return c.html(page({ title: `Receipts for viewers — ${project.title || "Untitled"}`, view: "projects", screenLabel: "Receipts for viewers", email: user.email }, renderReceiptsAdmin({ projectId: project.id, title: project.title, url })));
};

/* The old address, which export.ts linked to. 303, like the Scout board's. */
app.get("/api/projects/:id/receipts", (c) => c.redirect(`/p/${c.req.param("id") ?? ""}/receipts`, 303));

app.get("/api/projects/:id/renders", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  return c.json({ renders: await listRenders(c.env.DB, project.id, user.id) });
});

/**
 * What the cut currently is, as ranges. The preview and the runtime figures
 * read from here so the number a user sees and the video they get come from
 * the same place.
 */
app.get("/api/projects/:id/edl", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const built = await edlForProject(c.env, project, user.id);
  if (!built) return c.json({ error: "no source" }, 400);
  /* cuts carry BOTH keys: sourceKey is the master a render is cut from,
     previewKey is the editing copy the preview plays. See src/edl.ts. */
  /* With what a Story or a Supercut puts on screen (src/cut-marks.ts), so the preview draws what the render will. */
  const marks = await marksFor(c.env.DB, user.id, project.id, built.edl.cuts, (c.req.raw as { cf?: { timezone?: string } }).cf?.timezone);
  /* And the pictures that come up on a word (src/cut-pictures.ts), from the list the render reads. */
  const stills = built.source ? stillsOver(built.edl.cuts, await picSets(c.env.DB, project.id), built.segments, built.source.r2_key) : [];
  return c.json({ cuts: built.edl.cuts.map((x, i) => ({ ...x, ...marks[i], ...(stills[i]?.length ? { stills: stills[i] } : {}) })), durationMs: built.edl.durationMs });
});

/* ── Beats ─────────────────────────────────────────────────────────────
 * The edit IS the beats table, so these are the edit operations.
 */
app.post("/api/projects/:id/beats", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ at: number; kind: string; text: string; clipId: string; act: string }>(c);
  const kind = (["clip", "vo", "react", "generated", "stock"] as const).find((k) => k === b.kind) ?? "vo";

  /* Added from the "Add a beat" panel rather than a seam, so it goes on the
     end — `at` is only sent when a specific seam was clicked. */
  const existing = await getBeats(c.env.DB, project.id);
  const at = b.at == null ? existing.length : Number(b.at);

  /*
   * INVARIANT 8, AT THE ONE PLACE IT CAN BITE TODAY.
   *
   * "Generated is labelled and never the proof; over a claim only
   * as a depiction a person chose, labelled so." This route is where a
   * person chooses, so it is the one place a depiction can be granted.
   * `generated` and `stock` are two of the five kinds this route accepts,
   * so this is where a picture that is not the user's own footage actually
   * enters a cut — and the line it lands against decides whether it may.
   *
   * CLASSIFIED HERE RATHER THAN STORED, because the answer is needed
   * exactly once, at the moment of the insert, and a stored move goes
   * stale the moment somebody edits the line it was about. The whole cut
   * goes into the call because a move is a statement about a line IN
   * CONTEXT — a turn is only a turn against what came before it.
   *
   * AND IT REFUSES WHEN IT DOES NOT KNOW. An unanswered line is `claim`
   * (src/classify.ts), which wants the speaker's own footage and nothing
   * else — so a failed or skipped classification costs a generated card,
   * never a generated card over somebody's proof. That is the direction
   * the invariant demands.
   */
  let overClaim = false;
  if (kind === "generated" || kind === "stock") {
    const source: PictureSource = kind === "generated" ? "generated" : "world";
    const lines = (await blocksForProject(c.env.DB, project, user.id)).blocks
      .filter((x) => x.text.trim())
      .map((x) => ({ id: x.id, text: x.text }));
    /* The line it lands against: the one at the seam, or the last one when
       it is going on the end. */
    const against = lines[Math.min(at, lines.length - 1)];
    if (against) {
      let move: Move = UNSURE;
      /* Whether the move is an answer or the default. Only an answer can
         grant a depiction; see AllowOpts in src/pictures.ts. */
      let known = false;
      try {
        const found = (await classify(c.env, lines)).lines.find((x) => x.id === against.id);
        if (found) { move = found.move; known = found.answered; }
      } catch {
        /* Unknown, which is `claim`, which refuses. */
      }
      /* A person asked for this picture on this line, which is what a
         depiction needs besides a line known to be a claim. */
      const r = allowed(move, { id: "new", source, kind: source === "generated" ? "synthetic" : "illustration" }, { depict: known });
      if (r.reason) return c.json({ error: r.reason }, 422);
      overClaim = !!r.depicts;
    }
  }

  const beats = await insertBeat(c.env.DB, project.id, at, {
    kind,
    act: b.act ?? null,
    text: b.text ?? null,
    clip_id: b.clipId ?? null,
    over_claim: overClaim,
  });
  return c.json({ beats });
});

/**
 * WHAT COULD GO ON THIS LINE.
 *
 * The other half of invariant 8. `allowed()` has bitten at the insert above
 * since it was written — ask for a generated card over a claim and you are
 * refused — and nothing ever OFFERED a picture, so `place()` and
 * `reasonFor()` had no candidates and lived only in their tests.
 *
 * The move comes from the same `classify` call the insert uses, over the
 * whole cut, because a move is a statement about a line IN CONTEXT. An
 * unanswered line is `claim`, which wants the speaker's own footage and
 * refuses the rest — so a failed classification costs an offer, never a
 * generated card over somebody's proof.
 *
 * GET, because it spends one model call and returns no change. The answer
 * includes everything refused with the reason each was: doc 08's premise is
 * that the picture answers "why am I seeing this", and the alternatives are
 * half of that answer.
 */
app.get("/api/projects/:id/pictures", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const blockId = c.req.query("block") || "";
  const { blocks } = await blocksForProject(c.env.DB, project, user.id);
  const lines = blocks.filter((x) => x.text.trim()).map((x) => ({ id: x.id, text: x.text }));
  const against = lines.find((x) => x.id === blockId);
  if (!against) return c.json({ error: "no such line in this cut" }, 404);

  let move: Move = UNSURE;
  try {
    move = (await classify(c.env, lines)).lines.find((x) => x.id === against.id)?.move ?? UNSURE;
  } catch {
    /* Unknown is `claim`, which is the most restrictive move. The offer
       comes back short rather than permissive. */
  }

  /*
   * WHAT THIS CUT HAS ALREADY SHOWN, so a reprise costs something.
   *
   * The FILE behind every block that renders from one, which is what the
   * novelty penalty is about and what the candidates key on. A null
   * mediaKey is this project's own source — left out, because a cut is
   * mostly its own footage and penalising that would penalise everything.
   * `place()` waives the penalty on a TURN, the one move that means "this,
   * again, differently".
   */
  const seen = new Set(
    blocks.map((b) => b.mediaKey).filter((k): k is string => !!k),
  );

  const offer = await offerFor(c.env, user.id, { line: against.text, move, seen });
  /* The card's own link, which only this route knows: the supply makes the
     candidate, the project and the block say where to fetch it from. */
  const href = `/api/projects/${encodeURIComponent(project.id)}/graphic?block=${encodeURIComponent(against.id)}`;
  const considered = offer.considered.map((c2) => (c2.source === "generated" ? { ...c2, href } : c2));
  return c.json({
    ...offer,
    considered,
    placed: offer.placed.picture?.source === "generated"
      ? { ...offer.placed, picture: { ...offer.placed.picture, href } }
      : offer.placed,
    note: emptyNote(offer.empty),
  });
});

/**
 * THE GENERATED PICTURE FOR A LINE, drawn in code.
 *
 * Invariant 8's last clause: "graphics are code, never pixels". Doc 08 is
 * blunt about why — "no diffusion model draws a word or a number (they
 * can't)" — so the generated tier is an SVG built by arithmetic from our
 * own design tokens, and "never a photograph" is structural rather than a
 * policy somebody could break.
 *
 * SVG OUT, AND CHECKED ON THE WAY. `hasNoRaster` is asserted here rather
 * than trusted: it is the one claim in this product that can be proved by
 * looking at the bytes, so it is.
 *
 * The label is drawn by src/graphics.ts' shared frame, so it cannot be left
 * off by this route or any other.
 */
app.get("/api/projects/:id/graphic", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const blockId = c.req.query("block") || "";
  const { blocks } = await blocksForProject(c.env.DB, project, user.id);
  const block = blocks.find((b) => b.id === blockId);
  if (!block || !block.text.trim()) return c.json({ error: "no such line in this cut" }, 404);

  const out = quoteCard({ quote: block.text.trim(), said: project.title });
  if (!out.svg) return c.json({ error: out.refused[0]?.reason ?? "nothing to draw" }, 422);
  if (!hasNoRaster(out.svg)) {
    /* Unreachable by construction, and the one assertion worth paying for:
       a raster here would be a picture inside a graphic, which decision
       26 forbids outright. Louder than a comment. */
    console.error("[graphic] a raster reached a generated picture");
    return c.json({ error: "that picture could not be made" }, 500);
  }

  return new Response(out.svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      /* Deterministic from the line, so it caches like a static file. */
      "cache-control": "private, max-age=3600",
    },
  });
});

/**
 * Edit what a beat says.
 *
 * The textarea on every beat was rendered, editable, and wired to nothing —
 * you could type into it and the words were gone on reload. Saved on blur
 * rather than per keystroke: this is prose being written.
 */
app.post("/api/projects/:id/beats/:beatId", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ text: string; clearMedia?: boolean; clipId?: string }>(c);
  const beatId = c.req.param("beatId");

  /*
   * "Swap clip" / "Pick from Footage" — point this beat at a different moment.
   *
   * There was no way to do this at all: a clip beat's clip was set when the
   * beat was created and could never be changed, while four buttons offering
   * exactly that rendered on every beat and did nothing.
   */
  if (b.clipId) {
    const owned = await c.env.DB
      .prepare(`SELECT id FROM v2_clips WHERE id=? AND user_id=? AND deleted_at IS NULL`)
      .bind(b.clipId, user.id)
      .first<{ id: string }>();
    if (!owned) return c.json({ error: "not found" }, 404);

    await c.env.DB
      .prepare(`UPDATE beats SET clip_id=?, kind='clip' WHERE id=? AND project_id=?`)
      .bind(b.clipId, beatId, project.id)
      .run();
    return c.json({ ok: true });
  }

  /*
   * "Redo" — put the beat back to unrecorded so Record comes back.
   *
   * IT NO LONGER DELETES THE RECORDING, and the argument that said it should
   * is worth keeping because it was right about its own world:
   *
   *   "The recording is deleted from R2 rather than merely unlinked. It is
   *    being explicitly discarded by the person who made it, and an unlinked
   *    object is invisible to every cleanup path in the product, so leaving
   *    it would mean every abandoned take billed forever with nothing able to
   *    find it again."
   *
   * The load-bearing half is "invisible to every cleanup path". That was true
   * when a beat had one media key and nothing else recorded the object's
   * existence — unlinking really did orphan it. It is not true now: the take
   * is a row in `takes`, so it is findable, countable and sweepable like
   * everything else.
   *
   * And the other half does not survive invariant 6. "Explicitly discarded by
   * the person who made it" describes striking a line and switching off a
   * rule too, and neither of those destroys anything. A performance is the
   * one thing in this product the engine cannot re-make — you have to say it
   * again — so it is the last thing that should be the only one deleted on
   * the spot.
   */
  if (b.clearMedia) {
    await c.env.DB
      .prepare(`UPDATE beats SET media_r2_key=NULL, recorded_at=NULL, dur_ms=NULL,
                       take_verdict=NULL, take_reason=NULL WHERE id=? AND project_id=?`)
      .bind(beatId, project.id)
      .run();
    return c.json({ ok: true });
  }

  await c.env.DB
    .prepare(`UPDATE beats SET text=? WHERE id=? AND project_id=?`)
    .bind(b.text ?? null, beatId, project.id)
    .run();
  return c.json({ ok: true });
});

/**
 * USE THIS TAKE INSTEAD.
 *
 * Every recording on a beat is kept (see the `takes` table), and this is how
 * you change your mind. It points the beat at a take you already made;
 * nothing is created and nothing is thrown away, so it is as reversible as
 * every other decision in the product — press the other one.
 */
app.post("/api/projects/:id/beats/:beatId/takes", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  /*
   * THE TAKE ID TRAVELS IN THE BODY, NOT THE PATH.
   *
   * It was `/takes/:takeId`, and the id is derived from the recording's R2
   * key — `t:<beat>:u/<user>/takes/<beat>/2.wav` — which has slashes in it.
   * A path parameter never matches across a slash, so the route could not be
   * hit at all: Hono's own 404, before any of this ran.
   *
   * Found by pressing the button in a browser. Nothing else would have: the
   * handler is correct, the markup is correct, the id is correct, and the
   * URL they combine into cannot exist.
   */
  const { take } = await body<{ take?: string }>(c);
  if (!take) return c.json({ error: "which take?" }, 422);

  const ok = await chooseTake(c.env.DB, c.req.param("beatId"), take, user.id);
  if (!ok) return c.json({ error: "that take isn't here any more" }, 404);
  return c.json({ ok: true });
});

app.post("/api/projects/:id/beats/:beatId/move", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const b = await body<{ dir: number }>(c);
  const beats = await moveBeat(c.env.DB, project.id, c.req.param("beatId"), b.dir === 1 ? 1 : -1);
  return c.json({ beats });
});

app.delete("/api/projects/:id/beats/:beatId", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  return c.json({ beats: await deleteBeat(c.env.DB, project.id, c.req.param("beatId")) });
});

/**
 * A recorded take. The browser records it, so this only has to store it and
 * attach it to the beat — the recording itself never touches the server until
 * the user has one they are happy with.
 */
app.post("/api/beats/:beatId/record", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const audio = await c.req.arrayBuffer();
  if (!audio.byteLength) return c.json({ error: "empty recording" }, 400);

  /*
   * Attach FIRST, store second.
   *
   * The other order let an unauthorised call write its bytes to R2 before
   * anything checked whose beat it was — free storage on someone else's
   * account, even once the attach itself started failing. setBeatMedia only
   * matches a beat inside one of this user's own projects.
   */
  const beatId = c.req.param("beatId");
  const key = `u/${user.id}/beats/${beatId}.webm`;
  const mine = await setBeatMedia(c.env.DB, beatId, user.id, key, Number(c.req.header("x-duration-ms") || 0));
  if (!mine) return c.json({ error: "not found" }, 404);

  await c.env.MEDIA.put(key, audio, { httpMetadata: { contentType: "audio/webm" } });

  /*
   * AND THEN FIND OUT WHAT IT ACTUALLY IS.
   *
   * The length above came from x-duration-ms — a number the BROWSER sent
   * about a file the server had not looked at, and a cut built on it is a
   * cut whose length is whatever the client said. Aligning the take to the
   * line measures it, and says whether it reads that line at all: a forced
   * aligner will happily place a script over a recording of something else
   * and report times for every word.
   *
   * IN THE BACKGROUND, because the take is already stored and already
   * usable. Making somebody wait for a container before their own
   * recording appears would be paying for correctness with the one thing
   * recording a line is supposed to be: quick.
   */
  const job = await createJob(c.env.DB, { user_id: user.id, type: "take", ref_id: beatId });
  await dispatch(c.env, c.executionCtx, {
    type: "take",
    jobId: job.id,
    userId: user.id,
    beatId,
  }).catch(() => {});

  return c.json({ ok: true, key });
});

/**
 * SAY IT INSTEAD OF TYPING IT.
 *
 * Nothing in this market lets you speak an edit instruction — four search
 * angles turned up only voice OUTPUT, text-to-speech and cloning and dubbing.
 * The likely reason is a real one: editing is issue-then-review, voice is good
 * at issuing and bad at reviewing, and review is where the time goes.
 *
 * So this transcribes and hands the words back. It does NOT run a pass. You
 * speak it, you read it in the composer, you change it if it heard you wrong,
 * and then you press the button. Voice is the fast way in, not a way to spend
 * minutes and money on a sentence nobody checked.
 *
 * No job, no queue: an instruction is a few seconds of audio, so it answers
 * in the request. Nothing is stored — the audio is read, transcribed and
 * dropped. It never becomes a source, so it never counts against storage.
 */
app.post("/api/dictate", async (c) => {
  const user = await requireUser(c);
  const audio = await c.req.arrayBuffer();
  if (!audio.byteLength) return c.json({ error: "nothing was recorded" }, 400);

  /* A minute of speech at the recorder's bitrate is comfortably under this.
     An instruction that long is a paragraph, and a paragraph is typed. */
  if (audio.byteLength > 4_000_000) return c.json({ error: "that was too long — try a sentence" }, 413);

  try {
    const heard = await transcribeOnce(c.env, audio, {});
    const text = (heard.text || "").trim();
    if (!text) return c.json({ error: "I didn't catch that" }, 422);

    /*
     * Metered like every other model call — with a real number this time.
     *
     * source_minutes was 0, and computeCost multiplies the neuron rate BY
     * source_minutes, so every dictation booked exactly $0.00 while making a
     * genuine Whisper call. "A job that does not meter is a bug" applies to a
     * job that meters zero just as much.
     *
     * The length is the audio's own, from the model rather than guessed: the
     * upload is capped at 4 MB above, which at the recorder's bitrate is a
     * sentence or two, so this is fractions of a cent — but fractions of a
     * cent times every press of the mic button is a line on the invoice, and
     * an unmetered one is a line nobody can see.
     */
    await meter(c.env.DB, {
      user_id: user.id,
      job_type: "transcribe",
      source_minutes: heard.duration / 60,
    }).catch(() => {});
    return c.json({ text });
  } catch (err) {
    return c.json({ error: plainWhy(err, HEARD_FAILED, "heard") }, 502);
  }
});

/** Lay out a reaction: clips interleaved with lines drafted to say after them. */
/*
 * TWO ROUTES GONE, 28 Oct 2026: /api/projects/:id/reactions and
 * /api/projects/:id/outline.
 *
 * Both were second doors to work the composer already starts. `begin()` picks
 * the intent from the sentence and dispatches `reactions` for a react brief
 * and `outline` for an essay one — and its own comment says why that moved
 * there: "there were two callers, only one dispatched anything, and the one
 * that did hardcoded score — so /sources/:id/edit could create a job that
 * nothing ever ran. One place decides the intent, the job type and the message
 * together."
 *
 * These were the other callers. Nothing in src/ asked for either one, and the
 * fidelity gate had been listing both as known-dead every run since 21 Oct.
 * The capabilities are untouched: src/reactions.ts and src/essay.ts are still
 * reached through /api/begin, which is the door a person actually goes
 * through. A list of known-dead routes earns its keep only by getting shorter.
 */

/**
 * Generate the voice for a beat.
 *
 * Backs the "Generate it" control on a beat that wants your voice. That button
 * shipped visible and wired to nothing, because the design specified
 * ElevenLabs-with-your-own-key — a reasonable upgrade and a bad default, since
 * it leaves a core control dead until the user has gone and got a third-party
 * account.
 *
 * This is Workers AI, so it works out of the box. It is not a cloned voice and
 * the UI does not claim otherwise: Record is still offered as the real answer,
 * and this fills the beat so the cut can be watched end to end.
 */
/**
 * What this inserted block says.
 *
 * There was no way to write it. You could add a block, and then it sat there
 * as the words "Your voice" with nothing to do — the "building blocks" the
 * owner remembered, added and inert. Both things that can fill one need this
 * first: recording reads it back to you, and TTS refuses without it
 * ("there's nothing written on this beat yet").
 */
/**
 * Throw a take away.
 *
 * A recording you are not happy with has to be removable, or "Another take"
 * is the only way out and the block can never go back to empty. The R2 object
 * goes too — an abandoned take is not something to keep paying to store.
 */
app.post("/api/beats/:id/unrecord", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const beat = await c.env.DB
    .prepare(
      `SELECT b.id, b.media_r2_key FROM beats b JOIN v2_projects p ON p.id = b.project_id
        WHERE b.id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(c.req.param("id"), user.id)
    .first<{ id: string; media_r2_key: string | null }>();
  if (!beat) return c.json({ error: "not found" }, 404);

  if (beat.media_r2_key) await c.env.MEDIA.delete(beat.media_r2_key);
  await c.env.DB
    .prepare(`UPDATE beats SET media_r2_key=NULL, recorded_at=NULL, dur_ms=NULL WHERE id=?`)
    .bind(beat.id)
    .run();
  return c.json({ ok: true });
});

app.post("/api/beats/:id/text", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ text?: string }>(c);

  /* Ownership through the project, the same join the other beat routes use —
     a beat id alone says nothing about who it belongs to. */
  const beat = await c.env.DB
    .prepare(
      `SELECT b.id FROM beats b JOIN v2_projects p ON p.id = b.project_id
        WHERE b.id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(c.req.param("id"), user.id)
    .first<{ id: string }>();
  if (!beat) return c.json({ error: "not found" }, 404);

  const text = (b.text ?? "").trim().slice(0, 2000);
  await c.env.DB.prepare(`UPDATE beats SET text=? WHERE id=?`).bind(text || null, beat.id).run();
  return c.json({ ok: true, text });
});

/*
 * WRITE A LINE FOR A SPACE TO CAMERA (src/thread-line.ts). The moments since
 * the last space are what it is about; five lines are written, code turns
 * down the ones that don't fit (src/line-gates.ts), and the first that
 * passes goes in the box for the person to read, change and say. Nothing is
 * recorded and nothing is placed: it is words in a box they own.
 */
app.post("/api/beats/:id/write", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const beat = await c.env.DB
    .prepare(
      `SELECT b.id, b.project_id FROM beats b JOIN v2_projects p ON p.id = b.project_id
        WHERE b.id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(c.req.param("id"), user.id)
    .first<{ id: string; project_id: string }>();
  const project = beat ? await getProject(c.env.DB, beat.project_id, user.id) : null;
  if (!beat || !project) return c.json({ error: "not found" }, 404);

  /* The cut as the page shows it: the one way to ask what comes before this space. */
  const { blocks } = await blocksForProject(c.env.DB, project, user.id);
  const space = spaceFor(blocks, beatId(beat.id));
  if (!space) return c.json({ error: "not found" }, 404);
  if (!space.moments.length) return c.json({ error: NOTHING_TO_GO_ON }, 422);

  /* A model call the person asked for: the same brake as a generated voice (a free account's is the brake itself, src/spend.ts). */
  const limit = await underAsk(c.env.DB, user.id, Date.now(), payFirst(c.env));
  if (!limit.allowed) return c.json({ error: limit.says }, 402);

  const out = await writeThreadLine(c.env, user.id, {
    about: project.brief || project.title || "",
    thread: space.thread,
    moments: space.moments,
    ctx: { slotS: space.slotS, under: space.moments, others: space.others },
  });
  if ("unreachable" in out) return c.json({ error: WRITER_AWAY }, 503);
  if ("needsYou" in out) return c.json({ error: NEEDS_YOU, failed: out.needsYou }, 422);
  await c.env.DB.prepare("UPDATE beats SET text = ? WHERE id = ?").bind(out.line, beat.id).run();
  return c.json({ ok: true, text: out.line, reason: out.reason });
});

app.post("/api/beats/:id/tts", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const beat = await c.env.DB
    .prepare(
      `SELECT b.* FROM beats b JOIN v2_projects p ON p.id = b.project_id
        WHERE b.id = ? AND p.user_id = ? AND p.deleted_at IS NULL`,
    )
    .bind(c.req.param("id"), user.id)
    .first<{ id: string; project_id: string; text: string | null }>();
  if (!beat) return c.json({ error: "not found" }, 404);

  const text = (beat.text ?? "").trim();
  if (!text) return c.json({ error: "there's nothing written on this beat yet" }, 400);

  /*
   * THE LIMIT, in front of the one thing this product generates today. This
   * route runs the model in the request and never reaches the dispatcher,
   * so the brake in queue.ts has never seen it: a generated voice was the
   * one cost nothing checked. Doc 22, row 4.
   */
  const limit = await underLimit(c.env.DB, user.id);
  if (!limit.allowed) return c.json({ error: limit.says }, 402);

  try {
    /*
     * `lang` is required by this model; without it the call fails with a bare
     * "3043: Internal server error" that names nothing. Measured, not assumed.
     *
     * Retried with backoff, because this model returns an opaque "3043:
     * Internal server error" under load. That reads like flakiness and is not:
     * measured at 3/6 when called back to back, and 3/3 when the same calls
     * are spaced twelve seconds apart. It is a rate limit wearing a 500's
     * clothing, so the backoff is in seconds — retrying fast just spends every
     * attempt inside the same closed window.
     */
    let out: unknown;
    for (let attempt = 0; ; attempt++) {
      try {
        /* Aura 2 (src/models.ts): asked for as WAV, which is what the rest of this route stores and names. */
        out = await c.env.AI.run(TTS.id as never, { text, speaker: "luna", encoding: "linear16", container: "wav" } as never);
        break;
      } catch (err) {
        if (attempt >= 3) throw err;
        // Seconds, not milliseconds — see the note above. Retrying fast
        // against a rate limit just spends the remaining attempts inside the
        // same closed window.
        await new Promise((r) => setTimeout(r, [1000, 3000, 6000][attempt]));
      }
    }

    // The model returns base64 audio on this route; tolerate a raw body too
    // rather than assuming one shape and failing opaquely if it changes.
    let bytes: Uint8Array;
    if (out instanceof ArrayBuffer) {
      bytes = new Uint8Array(out);
    } else if (out && typeof out === "object" && "audio" in out && typeof out.audio === "string") {
      const bin = atob(out.audio);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      bytes = new Uint8Array(await new Response(out as ReadableStream).arrayBuffer());
    }
    if (!bytes.byteLength) return c.json({ error: "nothing came back" }, 502);

    /*
     * This model returns WAV, not MP3. Naming it .mp3 and labelling it
     * audio/mpeg would be a lie about the bytes — the browser mostly copes,
     * but the render container is handed the file by name and building a
     * concat plan around a mislabelled stream is how a render fails at the
     * last step for no visible reason.
     */
    const key = `u/${user.id}/beats/${beat.id}/generated.wav`;
    await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: "audio/wav" } });

    /*
     * Duration comes out of the WAV header, exactly. Left at zero, Build's
     * timecodes, its runtime and every segment width in the preview scrubber
     * read wrong — the same defect that made the whole surface show "0:00"
     * when clip beats were written without it.
     */
    /* The TTS route already fetched this beat through a user join, so this
       cannot fail — but it takes the user like every other caller, so the
       check cannot be forgotten if that lookup ever changes. */
    await setBeatMedia(c.env.DB, beat.id, user.id, key, wavDurationMs(bytes));
    await meter(c.env.DB, { user_id: user.id, job_type: "tts", cpu_ms: 0 });

    return c.json({ ok: true, key });
  } catch (err) {
    return c.json({ error: plainWhy(err, VOICE_FAILED, "voice") }, 502);
  }
});

/** Keep or drop a block. Undoable — nothing here hard-deletes. */
/** The moments available to a beat — what the clip picker offers. */
app.get("/api/projects/:id/clips", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project?.source_id) return c.json({ clips: [] });

  /* Cut material only. A Clipping short is an export of a moment, not
     something you can put in a beat. */
  const clips = await cutClips(c.env.DB, project.source_id, user.id);
  return c.json({
    clips: clips.map((cl) => ({
      id: cl.id,
      quote: cl.quote,
      start_ms: cl.start_ms,
      end_ms: cl.end_ms,
      frame_r2_key: cl.frame_r2_key,
    })),
  });
});

/**
 * Make the actual video of one short.
 *
 * On demand, one at a time. Rendering everything a scoring pass found would
 * spend real money on videos nobody asked for, and the product's own rule is
 * that nothing renders until you say so.
 */
app.post("/api/clips/:id/render", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const clip = await c.env.DB
    .prepare(`SELECT id FROM v2_clips WHERE id=? AND user_id=? AND deleted_at IS NULL`)
    .bind(c.req.param("id"), user.id)
    .first<{ id: string }>();
  if (!clip) return c.json({ error: "not found" }, 404);

  const b = await body<{ aspect?: string; captionStyle?: string; reframe?: string }>(c);
  /* Unrecognised values fall back rather than reaching ffmpeg: 9:16 because a
     short is vertical, and no captions because burned-in text cannot be taken
     back out of a finished file. */
  const aspect = ASPECTS.includes(b.aspect as never) ? (b.aspect as string) : "9:16";
  /* A SHORT DEFAULTS TO CAPTIONED. The full export panel defaults to None
     because you choose there and a finished file cannot be un-burned; a short
     is the one export watched with the sound off, and the landing page has
     always promised "captions burned in". Both callers used to send "None"
     and this defaulted to it too, so no short ever got any. */
  const captionStyle = CAPTION_STYLES.includes(b.captionStyle as never) ? (b.captionStyle as string) : "Bold";

  const renderId = await createShortRender(c.env.DB, { userId: user.id, clipId: clip.id, aspect, captionStyle, reframe: reframeOf(b.reframe) });
  /* The render, not the clip — see the note on the cut export's job. */
  const job = await createJob(c.env.DB, { user_id: user.id, type: "render", ref_id: renderId });

  await dispatch(c.env, c.executionCtx, {
    type: "short-render", jobId: job.id, userId: user.id, clipId: clip.id, renderId,
  });
  return c.json({ ok: true, renderId, jobId: job.id });
});

app.post("/api/clips/:id/keep", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ kept: boolean }>(c);
  await setKept(c.env.DB, c.req.param("id"), user.id, Boolean(b.kept));
  return c.json({ ok: true });
});

/**
 * Make a short out of one transcript line.
 *
 * Script is where you are already reading the words, so turning a line you
 * just read into a clip should not mean going somewhere else and finding it
 * again. The clip is `origin: "manual"` — it was chosen by hand, so it has no
 * score, and the library shows it beside the scored ones without pretending a
 * model picked it.
 */
/**
 * SKIP A LINE AS A SHORT, or take the skip back (src/short-skips.ts). The
 * line stays in the cut and in the shortlist; this is only what the person
 * decided about posting it.
 */
app.post("/api/projects/:id/short-skip", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const b = await body<{ block: string; skipped: boolean }>(c);
  const block = typeof b.block === "string" ? b.block.trim() : "";
  if (!block || block.length > 200 || typeof b.skipped !== "boolean") return c.json({ error: "which line, and skipped or not" }, 400);
  await setShortSkip(c.env.DB, project.id, block, b.skipped);
  return c.json({ ok: true, skipped: b.skipped });
});

app.post("/api/projects/:id/shorts-from-line", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project || !project.source_id) return c.json({ error: "not found" }, 404);

  const b = await body<{ segIdx: number }>(c);
  const segments = await getSegments(c.env.DB, project.source_id);
  const seg = segments.find((x) => x.idx === b.segIdx);
  if (!seg) return c.json({ error: "no such line" }, 404);

  const source = await getSource(c.env.DB, project.source_id, user.id);
  const saved = await saveClips(
    c.env.DB,
    {
      user_id: user.id,
      source_id: project.source_id,
      origin: "manual",
      posterKey: source?.poster_r2_key ?? null,
    },
    [{ start_ms: seg.start_ms, end_ms: seg.end_ms, quote: seg.text, why: null, score: null, heat: null }],
  );

  // saveClips drops anything that overlaps a clip we already hold, so an empty
  // result means the moment is already in the library — not a failure.
  return c.json({ ok: true, made: saved.length > 0, clip: saved[0] ?? null });
});

/**
 * A PASTED BRIEF BECOMES RULES.
 *
 * Phase 5's acceptance: "hooks in 2s, 20–40s, no politics, we need 8"
 * compiles to four visible rules with a shortlist diff.
 *
 * THE DIFF IS THE RULES PANE, not a second thing built for this. Every rule
 * there already carries `effectLine` — what it is doing right now, computed
 * by diffing the cut with and without it — so a compiled brief is four rows
 * that each say what they took off the shortlist, in the place a person
 * already looks. A separate diff view would be a second answer to the same
 * question.
 *
 * What the response adds is the one thing the pane cannot say: whether the
 * number was reached. A shortlist of five when eight were asked for is the
 * thing a person most needs to be told and the thing five rows do not say.
 */
app.post("/api/projects/:id/brief", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ brief: string }>(c);
  const brief = said(b.brief);
  if (!brief) return c.json({ error: "paste a brief first" }, 400);

  const asked = compileBrief(brief);
  /* Nothing in it was a rule. Say what would be, rather than applying
     nothing and reporting success. */
  if (!asked.rules.length) return c.json({ error: honestReply([brief]) }, 422);

  const before = await loadRules(c.env.DB, project.id);
  let next = before;

  /*
   * A BRIEF IS A FILTER, AND A FILTER NEEDS SOMETHING TO FILTER.
   *
   * The engine starts with nothing in and `keep` rules mark moments in, so
   * a brief made only of length, count, subject and hook rules computes a
   * shortlist of zero — correct arithmetic and a useless answer to
   * somebody who just pasted four requirements.
   *
   * So a project with no keep rule gets one, and it is a RULE like any
   * other: visible in the pane, switchable, and saying plainly that it was
   * added rather than asked for. Found by pasting the acceptance's own
   * brief at a real project and getting nought back.
   */
  const keeps = (rs: Rule[]) => rs.some((r) => r.on && r.kind === "keep" && !r.hand);
  if (!keeps(before) && !asked.rules.some((r) => r.kind === "keep")) {
    next = applyRule(next, {
      kind: "keep",
      tag: "core",
      on: true,
      text: "Start from everything you have.",
      id: ruleKey({ kind: "keep", tag: "core", on: true }),
    });
  }

  for (const r of asked.rules) next = applyRule(next, { ...r, id: ruleKey(r) });

  const out = await recomputeFromRules(c.env, {
    userId: user.id,
    projectId: project.id,
    rules: next,
    scope: scopeOf(project),
  });
  if (!out) return c.json({ error: "there is no footage left to cut from" }, 422);
  await saveRules(c.env.DB, project.id, next);

  /* The same set the recompute just ran over, so the diff describes the cut
     that was saved rather than one computed from a different library. */
  const pool = await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(next));
  const diff = shortlistDiff(next, { set: (await footageSetFor(c.env, user.id, pool)).set });

  await recordPass(c.env.DB, {
    projectId: project.id,
    sourceId: null,
    instruction: brief,
    result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
    undo: { cuts: null, order: null, rules: JSON.stringify(before) },
    firstChange: null,
  }).catch(() => {});

  return c.json({
    ok: true,
    rules: next.filter((r) => r.on).length,
    kept: out.kept,
    short: diff.short,
    /* Per rule, for the reply — the pane shows the same thing in place. */
    diff: diff.rules.map((r) => ({ text: r.rule.text ?? r.rule.kind, removed: r.removed, added: r.added })),
  });
});

/**
 * THE CUT'S CONVERSATION, ANSWERED AS IT'S WRITTEN (src/cut-chat.ts).
 * The box posts here first. A change goes back as `{ change: true }` and the
 * page runs it as a pass, exactly as before; anything else is answered in
 * words, streamed as the model writes them, then kept beside the passes.
 * A quote in the reply that isn't in the cut is said not to be.
 */
app.post("/api/projects/:id/chat", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  const body = await c.req.json<{ text?: string }>().catch(() => null);
  const text = (body?.text ?? "").trim().slice(0, 2000);
  if (!text) return c.json({ error: "say what you want" }, 422);
  /* What the cut's patterns read as a rule is a change, as it was before the box could talk (src/rule-parse.ts, src/brief.ts, src/cut-marks.ts). */
  const understood = parseRules(text).rules.length > 0 || HALF_AS_LONG.test(text) || editShapes(text, []).length > 0 || showsSaid(text).length > 0;
  if (talkOrChange(text, understood) === "change") return c.json({ change: true });

  const source = project.source_id ? await getSource(c.env.DB, project.source_id, user.id) : null;
  const [segments, passes, talk, rules] = await Promise.all([
    source ? getSegments(c.env.DB, source.id) : Promise.resolve([]),
    passLog(c.env.DB, project.id),
    cutTalk(c.env.DB, project.id),
    loadRules(c.env.DB, project.id),
  ]);
  const blocks = (await blocksForProject(c.env.DB, project, user.id, { segments, posterKey: null, scores: [] })).blocks;
  const cuts = parseCuts(project.cuts);
  const kept = blocks.filter((b) => !b.struck && b.text.trim()).map((b) => b.text.trim());
  const system = cutChatSystem({
    title: project.title,
    brief: project.brief ?? null,
    rules: rules.filter((r) => r.on && !r.retired && r.text).map((r) => r.text!),
    kept,
    struck: blocks.length - kept.length,
    runtimeS: runtimeMs(blocks, cuts) / 1000,
  });
  const earlier = [
    ...talk,
    ...passes.flatMap((p) => [
      { who: "you" as const, text: p.instruction, at: p.created_at },
      { who: "story" as const, text: p.result, at: p.created_at + 1 },
    ]),
  ];
  const turns = cutTurns(earlier, text);
  const env = await accountEnv(c.env, user.id);
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const w = writable.getWriter();
  const enc = new TextEncoder();
  const run = (async () => {
    let said = "";
    try {
      const { pieces } = await streamText(env, system, turns);
      for await (const t of pieces) {
        said += t;
        await w.write(enc.encode(sse({ t })));
      }
    } catch (e) {
      console.log(`[cut chat] ${project.id}: ${e instanceof Error ? e.message : String(e)}`);
      if (!said) await w.write(enc.encode(sse({ error: "The conversation couldn’t answer just now. Say it again in a moment." })));
    }
    if (said.trim()) {
      /* A quote the cut doesn't have is said not to be, before it is kept. */
      const missing = quotesNotFound(said, blocks.map((b) => b.text));
      if (missing.length) {
        const note = notFoundSays(missing);
        said += note;
        await w.write(enc.encode(sse({ t: note })));
      }
      await addCutExchange(c.env.DB, project.id, text, said.trim());
      if (answeredOpen(env)) await w.write(enc.encode(sse({ note: OPEN_SAYS })));
    }
    await w.write(enc.encode(sse({ done: true })));
    await w.close();
  })();
  c.executionCtx.waitUntil(run);
  return new Response(readable, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store" } });
});

/** Pictures, and a sentence that says when: up on the word it names (src/cut-pictures.ts). */
app.post("/api/projects/:id/pictures", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  if (!project.source_id) return c.json({ error: "Pictures can come up on a word in a cut of one recording. This one is made from several." }, 400);
  const f = await c.req.parseBody({ all: true }), files = ([] as unknown[]).concat(f.file ?? []).filter((x): x is File => x instanceof File && x.size > 0), cue = cueOf(typeof f.text === "string" ? f.text.slice(0, 500) : "");
  if (!files.length || files.length > PICS_MOST) return c.json({ error: files.length ? `${PICS_MOST} pictures at a time is the most.` : "Choose the pictures first." }, 400);
  if (files.some((x) => !PIC_TYPES[x.type] || x.size > PIC_MAX_BYTES)) return c.json({ error: "Each has to be a JPEG, PNG or WebP under 12 MB." }, 400);
  if (!cue) return c.json({ error: "Say when they come up, like “when I get to the part about the wind”." }, 422);
  const built = await edlForProject(c.env, project, user.id), at = built?.source ? whereSaid(built.segments, playsIn(built.edl.cuts, built.source.r2_key), cue.words) : null;
  if (!at) return c.json({ error: `Nobody says “${cue.words}” in this cut. Try the words as they were said.` }, 422);
  const id = ulid(), kept: PicSet["files"] = [];
  for (const [n, x] of files.entries()) {
    const key = `u/${user.id}/films/${project.id}/cue/${id}/${n}.${PIC_TYPES[x.type]}`;
    await c.env.MEDIA.put(key, await x.arrayBuffer(), { httpMetadata: { contentType: x.type } });
    kept.push({ key, name: x.name.slice(0, 120) });
  }
  await keepPics(c.env.DB, project.id, { id, words: cue.words, eachS: cue.eachS, files: kept, ...at });
  return c.json({ ok: true, id, line: at.line });
});
app.post("/api/projects/:id/pictures/:set/:do{off|on}", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);
  await setPicsOff(c.env.DB, project.id, c.req.param("set"), c.req.param("do") === "off");
  return c.json({ ok: true });
});

/** An extra instruction against what the pass already found. */
app.post("/api/projects/:id/passes", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const project = await getProject(c.env.DB, c.req.param("id"), user.id);
  if (!project) return c.json({ error: "not found" }, 404);

  const b = await body<{ instruction: string; apply?: boolean }>(c);
  const instruction = said(b.instruction);
  if (!instruction) return c.json({ error: "say what you want" }, 400);

  /*
   * HOW MUCH IT DECIDES — the composer's dial (src/decide.ts).
   *
   * `apply` is not a way round the dial, it is what Ask is FOR: the proposal
   * carries the sentence back, and pressing Add it posts the same sentence
   * with apply set. A person who has just pressed Add has asked, so the
   * second half of "it proposes each rule and waits for Add" is this flag.
   */
  const mode = await readMode(c.env.DB, user.id);
  const doIt = b.apply === true || applies(mode);

  /*
   * WHAT THE ASSISTANT CAN DO TO AN EDIT WITH NO TRANSCRIPT OF ITS OWN.
   *
   * A cut assembled from the library is blocks pulled out of other videos, and
   * a selecting pass reads a transcript to decide what to keep — there is not
   * one here yet, because a pulled block does not carry its source's words
   * (src/blocks.ts, `words: []`).
   *
   * Reordering does not need words: it works on the blocks themselves. So a
   * library edit takes an arrange instruction and refuses a selecting one in
   * plain words, rather than returning "not found" about a project that is
   * plainly right there.
   */
  /*
   * ON AN ASSEMBLED CUT, A SENTENCE IS A RULE.
   *
   * This used to refuse everything but a reorder: "there is no transcript to
   * read yet — but I can put it in a different order." That was true when a
   * selecting pass meant reading a transcript, and a pulled block carries
   * none. It stopped being true when the rule engine landed. Selection on an
   * assembled cut is not a reading problem at all — the moments are already
   * chosen and tagged, and "lose the hedging", "keep it under 90 seconds",
   * "the start drags" are all rules the engine can apply with no model call
   * and no transcript.
   *
   * Deterministic, synchronous, and no job: there is nothing to wait for.
   * That is the point of rules rather than passes — the cut is re-produced
   * from them, and re-producing it is arithmetic.
   */
  /* A cut of one video with rules is made by them as a library cut is (decision 53), so a sentence to it is a rule too; its transcript isn't drawn, and a pass striking its lines would change nothing you could see. */
  if (!project.source_id || (await madeByRules(c.env.DB, project.id))) {
    /*
     * THE PATTERNS FIRST, THEN A MODEL — and only for a sentence that would
     * otherwise change nothing (src/cut-route.ts). What comes back is rules
     * the patterns made from their own words, so from here on a rule read by
     * a model goes exactly where a typed one goes: Ask shows it before it is
     * applied, Auto applies it and records the way back.
     */
    const own = parseRules(instruction);
    /* "Make it half as long": a length rule at half of what the rules make now (a short at the least), which only this route knows. */
    const halved = HALF_AS_LONG.test(instruction) && !own.rules.some((r) => r.kind === "cap")
      ? await previewFromRules(c.env, { userId: user.id, rules: await loadRules(c.env.DB, project.id), scope: scopeOf(project) }).then((now): Array<Omit<Rule, "id">> => {
          if (!now || now.secs < LENGTH_LEAST_S * 2) return [];
          const secs = Math.round(now.secs / 2);
          return [{ kind: "cap", secs, on: true, text: capText(secs * 1000) } as Omit<Rule, "id">];
        })
      : [];
    /* And the shapes the conversation itself says it understands when it understands nothing (src/brief.ts, editShapes). */
    const read = [...own.rules, ...halved, ...editShapes(instruction, [...own.rules, ...halved])];
    const parsed = { rules: read, unparsed: read.length ? [] : own.unparsed };
    const editing = parsed.rules.length ? parsed : { rules: await routeCut(c.env, user.id, instruction), unparsed: [instruction] };
    /* And what a Story or a Supercut puts on screen, read beside the editing and never instead of it (src/cut-marks.ts). */
    const shows = showsSaid(instruction);
    const asked = shows.length ? { rules: [...editing.rules, ...shows], unparsed: [] } : editing;
    if (asked.rules.length) {
      const before = await loadRules(c.env.DB, project.id);
      let next = before;
      for (const r of asked.rules) {
        /* Saying what a rule already on the board does adds nothing. */
        const same = next.some((x) => x.on && x.kind === r.kind && x.tag && x.tag === r.tag);
        if (!same) next = applyRule(next, { ...r, id: ruleKey(r) });
      }

      const scope = scopeOf(project);
      /*
       * ASK: WORK OUT WHAT IT WOULD DO, AND DO NOTHING.
       *
       * previewFromRules has no write in it, which is the point — a dry-run
       * flag on the writing function would be one mistyped call away from
       * changing a cut the person is still being asked about.
       *
       * Both sides are computed, because a proposal that said only "6
       * moments · 4:12" leaves the reader to remember what it is now. The
       * consequence is the difference, so the answer carries both ends of
       * it.
       */
      if (!doIt) {
        const [now, would] = await Promise.all([
          previewFromRules(c.env, { userId: user.id, rules: before, scope }),
          previewFromRules(c.env, { userId: user.id, rules: next, scope }),
        ]);
        if (!would) return c.json({ error: "there is no footage left to cut from" }, 422);
        return c.json({
          ok: true,
          proposal: {
            instruction,
            /* The rules it would add, in the words the rules pane uses —
               not a restatement of the sentence, because what is being
               agreed to is the rule and not the phrasing. */
            rules: asked.rules.map((r) => r.text ?? ruleKey(r)),
            from: now ? { kept: now.kept, secs: now.secs } : null,
            to: { kept: would.kept, secs: would.secs },
          },
        });
      }

      const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope });
      if (!out) return c.json({ error: "there is no footage left to cut from" }, 422);
      await saveRules(c.env.DB, project.id, next);
      /* Told to run calmest first: the cut's videos that were read before sound was measured are measured now (src/moment-sound.ts). */
      if (asked.rules.some((r) => r.kind === "order" && r.order === "calm")) {
        const pool = await cutPool(c.env.DB, user.id, scope, namedBy(next));
        const ids = await unmeasured(c.env.DB, user.id, pool.map((m) => m.source_id));
        if (ids.length) {
          const job = await createJob(c.env.DB, { user_id: user.id, type: "proxy", ref_id: project.id });
          await dispatch(c.env, c.executionCtx, { type: "sound", jobId: job.id, userId: user.id, sourceIds: ids });
        }
      }

      await recordPass(c.env.DB, {
        projectId: project.id,
        sourceId: null,
        instruction,
        result: `${out.kept} moment${out.kept === 1 ? "" : "s"} · ${fmtSecs(out.secs)}`,
        /* The RULE SET as it stood, not the cuts — on a rules-backed project
           the rules are the state and the beats are the consequence. */
        undo: { cuts: null, order: null, rules: JSON.stringify(before) },
        firstChange: null,
      }).catch(() => {});

      /* Recommend says what it did with the way back attached; Auto writes
         it into the record and leaves you alone. Undo exists either way —
         the pass is recorded in both, and a mode that could turn that off
         would break invariant 1 rather than express a preference. */
      return c.json({ ok: true, kept: out.kept, secs: out.secs, announce: announces(mode) });
    }

    /*
     * Nothing in it was a rule. Say what would be, rather than the old line
     * about transcripts — which named the wrong reason and offered the one
     * thing that is now only a special case of the right one.
     */
    return c.json({ error: honestReply([instruction]) }, 422);
  }

  const job = await createJob(c.env.DB, { user_id: user.id, type: "pass", ref_id: project.id });
  await dispatch(c.env, c.executionCtx, {
    type: "score",
    jobId: job.id,
    userId: user.id,
    sourceId: project.source_id ?? "",
    projectId: project.id,
    brief: instruction,
  });
  /* A pass CHANGES the cut now, so it needs an undo like every other edit —
     and the change lands minutes later, so the state to go back to is the one
     that exists right now. The editor holds it until the job finishes. */
  return c.json({
    jobId: job.id,
    before: { cuts: project.cuts ?? null, order: project.block_order ?? null },
    /*
     * ASK CANNOT ASK ABOUT THIS ONE, and says so rather than going quiet.
     *
     * A pass on a project with its own transcript is a READ: the model has
     * to go through the whole thing before anything knows what it would do,
     * and that reading is the work and the cost. There is no rule to propose
     * in advance, so the dial's promise — "it proposes each rule and waits
     * for Add" — has nothing to propose.
     *
     * The alternative was to let the setting quietly mean nothing here,
     * which is how a control becomes one nobody trusts. It runs, because
     * Run it was pressed, and it is undoable like every other pass; this
     * line is the product saying which of the two things it did.
     */
    note: doIt
      ? null
      : "This one reads the whole transcript before it knows what it would do, so it runs rather than proposes. Undo is on the turn.",
  });
});

/**
 * The editor with no project is not a real destination — the nav item exists
 * because the editor is a verb, but you reach a stage through a project. With
 * nothing made yet, say so plainly rather than 404ing.
 */
/**
 * The editor with nothing open — the intake state.
 *
 * See docs/reference/06-editor-intake.png. This rendered as a heading and one
 * line of grey text until the owner pointed out that Editor and Clipping look
 * like blank screens rather than tools before you have uploaded anything. They
 * were right, and so was the design: this state was drawn and I missed it.
 */
app.get("/editor", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const [sources, projects, clipCounts] = await Promise.all([
    listSources(c.env.DB, user.id),
    listProjects(c.env.DB, user.id),
    clipCountsBySource(c.env.DB, user.id),
  ]);

  /*
   * Editor means the EDITOR.
   *
   * This page was Home again: a composer, then the same footage under "Or open
   * something already here", then the same edits under "Pick up an edit" —
   * three lists in different words, with half the screen empty below them.
   * Home answers "what needs you" and owns picking one up; a nav item called
   * Editor that shows a list of things is the same failure as Clipping and
   * Footage both showing clips.
   *
   * So it opens what you were last in. listProjects is already ordered by
   * updated_at, so the first row is that. With nothing made yet it falls
   * through to intake, which is what the route was always for.
   */
  if (projects.length) return c.redirect(`/p/${projects[0].id}/cut`);

  return c.html(
    surface(
      "cut",
      "Cutting room",
      "Editor — Aldershot",
      renderEditorIntake({
        sources: sources.map((s) => ({
          id: s.id, title: s.title, duration_s: s.duration_s,
          poster_r2_key: s.poster_r2_key, transcript_state: s.transcript_state,
          clip_count: clipCounts.get(s.id) ?? 0,
        })),
      }),
      user.email,
    ),
  );
});

/*
 * Rename, delete, restore — for an edit and for a video.
 *
 * One shape for both, because they are the same three verbs and a user who
 * learns them on one should not have to learn them again on the other.
 */
const ENTITY_PATH = { projects: "project", sources: "source" } as const;

app.post("/api/:kind{projects|sources}/:id/rename", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const entity = ENTITY_PATH[c.req.param("kind") as keyof typeof ENTITY_PATH];

  const title = cleanTitle((await body<{ title: string }>(c)).title ?? "");
  /* An empty name is not a name. Refusing beats silently storing "" and
     rendering a row nobody can identify. */
  if (!title) return c.json({ error: "give it a name" }, 400);

  const ok = await rename(c.env.DB, entity, c.req.param("id"), user.id, title);
  return ok ? c.json({ ok: true, title }) : c.json({ error: "not found" }, 404);
});

app.post("/api/:kind{projects|sources}/:id/delete", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const entity = ENTITY_PATH[c.req.param("kind") as keyof typeof ENTITY_PATH];

  const { ok, label } = await softDelete(c.env.DB, entity, c.req.param("id"), user.id);
  return ok ? c.json({ ok: true, label }) : c.json({ error: "not found" }, 404);
});

/** Set your own name. The greeting has nowhere else to get one. */
app.post("/api/account/name", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const name = cleanTitle((await body<{ name: string }>(c)).name ?? "").slice(0, 60);
  await c.env.DB.prepare(`UPDATE v2_users SET name=? WHERE id=?`).bind(name || null, user.id).run();
  return c.json({ ok: true, name: name || null });
});

/**
 * WHETHER SCOUT MAY GO OUTSIDE — the front door's pill.
 *
 * THE CYCLE RUNS SERVER-SIDE. The body says nothing about what the next
 * state is; it names the state the pill was showing, and the server moves
 * from there. A client that sent `{pref:"always"}` would otherwise be able
 * to switch Scout on by asking, which is the one direction of this control
 * that should never be reachable without a person pressing it.
 *
 * `from` is a guard, not an instruction: if it disagrees with what is
 * stored, the stored value wins and the response carries it, so two tabs
 * open on the room settle rather than leapfrog.
 */
app.post("/api/account/outside", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const sent = (await body<{ from?: string }>(c)).from;
  const stored = await readPref(c.env.DB, user.id);
  const { pref, stale } = resolvePress(stored, sent);
  /* Nothing to write when the press was stale — the stored value is already
     what the answer says it is. */
  if (!stale) await writePref(c.env.DB, user.id, pref);
  return c.json({ ok: true, pref, stale });
});

/**
 * HOW MUCH IT DECIDES — the composer's dial.
 *
 * Same shape as the Scout pill above, and for the same reason: the body
 * names the mode the dial was SHOWING, the server computes the next one from
 * what is stored, and a disagreement reports the truth rather than taking a
 * second step. Here it matters slightly more — a client that could post
 * `{mode:"auto"}` could hand itself permission to stop asking.
 */
app.post("/api/account/ask-mode", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const sent = (await body<{ from?: string }>(c)).from;
  const stored = await readMode(c.env.DB, user.id);
  const { mode, stale } = resolveModePress(stored, sent);
  if (!stale) await writeMode(c.env.DB, user.id, mode);
  return c.json({ ok: true, mode, stale });
});

/**
 * Close the account. Irreversible, and total.
 *
 * You cannot sell a subscription to an account nobody can close, and the
 * right to erasure is not optional for anyone selling into the EU or UK.
 * The typed email is re-checked server-side — "the interface asked" is not a
 * safeguard an API can rely on.
 */
app.post("/api/account/close", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const { ok, error } = await closeAccount(c.env, user.id, (await body<{ email: string }>(c)).email ?? "");
  if (!ok) return c.json({ error: error ?? "couldn't close that" }, 400);

  /* Clear the cookie on the way out, or the next request is a session for a
     user that no longer exists. */
  return c.json({ ok: true }, 200, { "set-cookie": clearCookie(new URL(c.req.url).protocol === "https:") });
});

/** Try something else without losing the cut you already have. */
app.post("/api/projects/:id/duplicate", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const copy = await duplicateProject(c.env.DB, c.req.param("id"), user.id);
  return copy ? c.json({ ok: true, ...copy, href: `/p/${copy.id}/${copy.film ? "film" : "cut"}` }) : c.json({ error: "not found" }, 404);
});

/**
 * Empty one thing out of the bin for good, and free what it was holding.
 *
 * The ONLY path in this product that removes a byte from R2. Deliberately
 * reachable from one place — the deleted pile — and only for something
 * already deleted, so it takes two decisions rather than one.
 */
/**
 * Empty the bin.
 *
 * Purging was one item at a time, which is the wrong shape for the one job a
 * bin exists to do. Each item still goes through purge() rather than a bulk
 * query, because that function is where the refusals live — a second way to
 * remove things is always the one that misses a rule the first one enforces.
 */
app.post("/api/trash/empty", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  let freedBytes = 0;
  let removed = 0;
  for (const row of await listTrash(c.env.DB, user.id, 200)) {
    const out = await purge(c.env, row.entity, row.entity_id, user.id);
    if (out.ok) {
      freedBytes += out.freedBytes;
      removed += 1;
    }
  }
  return c.json({ ok: true, removed, freedBytes });
});

app.post("/api/:kind{projects|sources}/:id/purge", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const entity = ENTITY_PATH[c.req.param("kind") as keyof typeof ENTITY_PATH];

  const { ok, freedBytes } = await purge(c.env, entity, c.req.param("id"), user.id);
  return ok ? c.json({ ok: true, freedBytes }) : c.json({ error: "not in the deleted pile" }, 404);
});

app.post("/api/:kind{projects|sources}/:id/restore", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const entity = ENTITY_PATH[c.req.param("kind") as keyof typeof ENTITY_PATH];

  await restore(c.env.DB, entity, c.req.param("id"), user.id);
  return c.json({ ok: true });
});

/**
 * What the nav's "Ask for anything" asks.
 *
 * Deliberately not the meaning search: that embeds the query and costs a
 * Workers AI call, which is fine once and wrong on every keystroke. See
 * src/search.ts.
 */
app.get("/api/search", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ hits: await quickSearch(c.env.DB, user.id, c.req.query("q") || "") });
});

/**
 * ASK IT ANYTHING ABOUT YOUR FOOTAGE.
 *
 * The Manual's front-door sentence — "it answers with the lines, timed" —
 * and the handoff's "search in the conversation", which are the same
 * feature. POST rather than GET because it spends a model call, and a
 * question that runs again on every back button is a bill.
 *
 * The answer is built in src/ask.ts and no prose is generated anywhere: the
 * lines are the answer, the times come off each moment's own span, and
 * "nothing in your footage says that" is a reachable reply rather than an
 * empty list dressed as one.
 */
app.post("/api/ask", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const body = await c.req.json<{ q?: string }>().catch(() => null);
  const q = (body?.q ?? "").trim();
  if (!q) return c.json({ error: "ask a question" }, 422);
  /* A question is a sentence. Anything this long is a brief pasted into the
     wrong box, and sending it to retrieval would match everything. */
  if (q.length > 400) return c.json({ error: "that's long for a question — try a sentence" }, 422);

  const answer = await ask(c.env, user.id, q);
  return c.json({ ...answer, lead: answerLead(answer) });
});

/*
 * DOCUMENTS — invariant 8's second tier, which had no supply.
 *
 * One request through the worker rather than the multipart dance a video
 * needs: a scan of a letter is kilobytes, and a route sized for that is
 * simpler than making it pretend to be footage.
 *
 * The title and the note arrive as headers because the body is the file.
 * `x-note` is what the document SHOWS, in the maker's words, and it is what
 * makes the document proof — doc 08 wants "the document with its line
 * marked" and nothing here reads a PDF to find the line. Optional on the
 * way in: a scan you have not described yet is a normal state, and the
 * offer says why it is not being suggested as proof.
 */
app.post("/api/documents", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const mediaType = (c.req.header("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!isDocumentType(mediaType)) {
    return c.json({ error: "a PDF or an image — PNG, JPEG or WebP" }, 415);
  }

  const body = await c.req.arrayBuffer();
  if (!body.byteLength) return c.json({ error: "that file is empty" }, 400);
  if (body.byteLength > MAX_BYTES) {
    return c.json({ error: `that is over ${Math.round(MAX_BYTES / 1024 / 1024)}MB — compress it first` }, 413);
  }

  const filename = (c.req.header("x-filename") || "").slice(0, 200) || null;
  /* A title, or the filename, or something rather than an empty card. */
  const title = (c.req.header("x-title") || "").slice(0, 200).trim() || filename || "Untitled document";
  const note = (c.req.header("x-note") || "").slice(0, 600);

  const doc = await addDocument(c.env.DB, user.id, {
    title,
    note,
    filename,
    mediaType,
    bytes: body.byteLength,
  });
  await c.env.MEDIA.put(doc.r2Key, body, { httpMetadata: { contentType: mediaType } });
  return c.json({ document: doc });
});

/** What the maker has added. The picture supply reads the same list. */
app.get("/api/documents", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ documents: await listDocuments(c.env.DB, user.id) });
});

/** Say what it shows, or change what you said. The marking, after the fact. */
app.post("/api/documents/:id/mark", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const body = await c.req.json<{ note?: string }>().catch(() => null);
  const note = (body?.note ?? "").slice(0, 600);
  const ok = await markDocument(c.env.DB, c.req.param("id"), user.id, note);
  return ok ? c.json({ ok: true }) : c.json({ error: "not found" }, 404);
});

/**
 * Put one away.
 *
 * NOT a delete — invariant 6. The row stays and the file stays; it stops
 * being offered. A document removed because it was the wrong scan is one
 * somebody may want back when they find out it was the right one.
 */
app.post("/api/documents/:id/remove", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const ok = await removeDocument(c.env.DB, c.req.param("id"), user.id);
  return ok ? c.json({ ok: true }) : c.json({ error: "not found" }, 404);
});

/** The file itself, for looking at. Owner only, like all media here. */
app.get("/api/documents/:id/file", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const doc = await getDocument(c.env.DB, c.req.param("id"), user.id);
  if (!doc) return c.json({ error: "not found" }, 404);

  const obj = await c.env.MEDIA.get(doc.r2Key);
  if (!obj) return c.json({ error: "the file is gone" }, 404);
  return new Response(obj.body, {
    headers: {
      "content-type": doc.mediaType,
      /* Inline: this is a thing to look at, and a download prompt for a
         scan you are checking is a download prompt you did not ask for. */
      "content-disposition": `inline; filename="${(doc.filename ?? doc.title).replace(/[^\w. -]/g, "_")}"`,
      "cache-control": "private, max-age=3600",
    },
  });
});

/** What the bell knows: what is running, and what finished while you were away. */
/*
 * /api/notifications was here, and is gone with the bell that was the only
 * thing that ever called it.
 *
 * It answered with running jobs and recently finished ones. Both are now
 * read by the room directly — `activeJobs` for what is going and
 * `recentlyFinished` for what stopped — and rendered in its working row, so
 * the answer arrives with the page rather than a tick after it. The gate
 * found this: a route nothing asks for.
 */

/*
 * Billing.
 *
 * Three routes and no more: somewhere to start paying, somewhere to stop, and
 * the webhook that is the only thing allowed to change what an account is
 * entitled to.
 */

/** Start a subscription. Answers with a URL rather than redirecting, because
    the button is scripted like every other action on Settings. */
app.post("/api/billing/checkout", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (!PLANS_ON_SALE || !billingReady(c.env)) return c.json({ error: "there are no monthly plans to buy" }, 503);
  const want = new URL(c.req.url).searchParams.get("plan");

  try {
    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    return c.json({ url: await checkoutUrl(c.env, user, origin, isPaid(want) ? want : "creator") });
  } catch {
    /* stripe() has already logged Stripe's own message, which can name
       internal ids. The customer gets something they can act on. */
    return c.json({ error: "couldn't open checkout — try again in a moment" }, 502);
  }
});

/**
 * CHANGE PLAN — the canvas's "Switch to this". A subscriber moves in place
 * (switchPlan); someone not yet paying goes to checkout for that plan; Free,
 * for a subscriber, is cancelling, which is Stripe's portal. The plan itself
 * changes when the webhook says so, as it always has.
 */
app.post("/api/billing/plan", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (!billingReady(c.env)) return c.json({ error: "billing isn't switched on yet" }, 503);
  const want = new URL(c.req.url).searchParams.get("plan");
  const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
  try {
    if (want === "free") return c.json(user.stripe_customer_id && user.plan !== "free" ? { url: await portalUrl(c.env, user, origin) } : { ok: true });
    if (!isPaid(want)) return c.json({ error: "that isn't a plan" }, 400);
    if (!PLANS_ON_SALE) return c.json({ error: "there are no monthly plans to buy" }, 503);
    if (want === user.plan) return c.json({ ok: true });
    if (user.plan !== "free" && (await switchPlan(c.env, user, want))) return c.json({ switched: true, says: `Moving you to ${PLANS[want].label}. It shows here as soon as Stripe confirms it.` });
    return c.json({ url: await checkoutUrl(c.env, user, origin, want) });
  } catch {
    return c.json({ error: "couldn't change your plan — try again in a moment" }, 502);
  }
});

/** Money that isn't, for trying the balance on one's own machine: only where signing in is pretend as well. */
const pretends = (env: Env): boolean => env.PRETEND_MONEY === "on" && Boolean(env.DEV_LOGIN_EMAIL);

/** ADD MONEY (src/balance.ts): a plain form that leads to Stripe's page. What was paid is believed when Stripe's webhook says so. */
app.post("/api/balance/add", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), usd = Number((await c.req.parseBody()).usd);
  if (!canPay(c.env, user) || !isAdd(usd)) return c.redirect("/settings#balance", 303);
  if (pretends(c.env)) {
    await addMoney(c.env.DB, { userId: user.id, usd, ref: `pretend:${ulid()}` });
    return c.redirect("/settings#balance", 303);
  }
  if (!billingReady(c.env)) return c.redirect("/settings#balance", 303);
  /* Stripe's own reason is logged where it was asked (src/billing.ts). */
  const to = await addMoneyUrl(c.env, user, c.env.APP_ORIGIN || new URL(c.req.url).origin, usd).catch(() => "/settings?added=0#balance");
  return c.redirect(to, 303);
});

/** Manage or cancel an existing subscription, on Stripe's own portal. */
app.post("/api/billing/portal", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (!billingReady(c.env)) return c.json({ error: "billing isn't switched on yet" }, 503);

  try {
    const origin = c.env.APP_ORIGIN || new URL(c.req.url).origin;
    return c.json({ url: await portalUrl(c.env, user, origin) });
  } catch {
    return c.json({ error: "couldn't open your billing page — try again in a moment" }, 502);
  }
});

/**
 * Stripe's webhook. THE ONLY THING THAT GRANTS A PLAN.
 *
 * Unauthenticated by necessity — Stripe has no session — so the signature IS
 * the authentication. An unverified body here would let anyone on the internet
 * POST themselves a subscription, so a missing secret is a refusal rather than
 * a skipped check.
 *
 * The RAW body is read and passed through unparsed: the signature covers the
 * exact bytes Stripe sent, and re-serialising parsed JSON changes them.
 *
 * Always 200 once verified, even when the event is one we ignore. A non-2xx
 * tells Stripe to retry, and retrying an event nobody handles just fills the
 * log until Stripe disables the endpoint.
 */
app.post("/webhooks/stripe", async (c) => {
  await ensureV2Schema(c.env.DB);

  if (!c.env.STRIPE_WEBHOOK_SECRET) {
    console.log("[billing] webhook hit with no STRIPE_WEBHOOK_SECRET set — refusing");
    return c.text("billing not configured", 503);
  }

  const raw = await c.req.text();
  const ok = await verifyWebhook(c.env.STRIPE_WEBHOOK_SECRET, raw, c.req.header("stripe-signature") ?? null);
  if (!ok) {
    console.log("[billing] webhook signature did not verify");
    return c.text("bad signature", 400);
  }

  try {
    const outcome = await applyEvent(c.env, JSON.parse(raw));
    console.log(`[billing] ${outcome}`);
  } catch (err) {
    /* The event was genuinely from Stripe but we could not apply it. That is
       our bug, and it IS worth a retry. */
    console.log(`[billing] couldn't apply event: ${(err as Error).message}`);
    return c.text("could not apply", 500);
  }
  return c.text("ok");
});

/**
 * The signed-out site, while signed in.
 *
 * Settings has linked to /landing since it was built and nothing has ever
 * served it — the marketing page renders at / when there is no session, so
 * the only way to see it was to sign out. A dead link on a shipped page, and
 * found by pressing it rather than by reading it.
 *
 * No account state reaches it: it renders exactly what a stranger sees, which
 * is the whole reason to look at it.
 */
/**
 * The mark, as a tab icon.
 *
 * There was none, so every tab in every browser showed the generic globe —
 * on a product whose wordmark is three coloured bars and whose whole pitch is
 * that it was designed. It is the first thing anybody sees of it and the last
 * thing to get made.
 *
 * The bars themselves, at the wordmark's own proportions and opacities, in
 * the gold that leads on Home. SVG rather than .ico: it stays sharp at every
 * size, it is 300 bytes, and it is the same three rectangles the nav draws
 * rather than a second drawing of the same thing that can drift from it.
 */
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="${C.canvas}"/>
  <rect x="6"  y="9" width="5" height="14" rx="2" fill="${ACCENT.gold}"/>
  <rect x="13.5" y="9" width="5" height="14" rx="2" fill="${ACCENT.gold}" opacity="0.5"/>
  <rect x="21" y="9" width="5" height="14" rx="2" fill="${ACCENT.gold}" opacity="0.22"/>
</svg>`;

app.get("/favicon.svg", (c) =>
  c.body(FAVICON, 200, {
    "content-type": "image/svg+xml",
    "cache-control": "public, max-age=86400",
  }),
);

/* Browsers ask for this by name whatever the page says, and a 404 per
   navigation is noise in every log. Served the same drawing. */
app.get("/favicon.ico", (c) =>
  c.body(FAVICON, 200, {
    "content-type": "image/svg+xml",
    "cache-control": "public, max-age=86400",
  }),
);

/**
 * THE MANUAL — "How Aldershot works" (design/canvas/Manual.dc.html). Public,
 * like the landing whose "Read how it works" opens it: the bar is the app's
 * for someone signed in, and Sign in and Start a film for anyone else. The
 * cost chapter shows the person's own limit, or the default for a visitor.
 */
app.get("/manual", async (c) => {
  await ensureV2Schema(c.env.DB);
  const visitor = await currentUser(c.env, c.req.header("cookie"));
  const limitUsd = visitor ? (await underLimit(c.env.DB, visitor.id)).capUsd : DEFAULT_LIMIT_USD;
  return c.html(renderManual({ signedIn: !!visitor, email: visitor?.email ?? null, limitUsd }));
});
/** Terms, privacy, refunds and how to reach somebody (decision 181). Public, and the same for everybody. */
for (const which of Object.keys(LEGAL) as LegalPage[]) app.get(`/${which}`, (c) => c.html(renderLegal(which)));

/** Everything it can do, one thing at a time (src/guide.ts): as a page, and as the plain text a chat or anything else can read. Public, as the Manual is. */
app.get("/manual/all", async (c) => {
  await ensureV2Schema(c.env.DB);
  const visitor = await currentUser(c.env, c.req.header("cookie"));
  return c.html(renderGuide({ groups: GUIDE, tools: TOOLS, signedIn: !!visitor, email: visitor?.email ?? null }));
});
app.get("/manual/all.md", (c) => c.body(guideText(TOOLS), 200, { "content-type": "text/markdown; charset=utf-8", "cache-control": "public, max-age=3600" }));

/**
 * THE OWNER'S OWN MATERIALS — /house (src/materials.ts, decision 82): the
 * logo, the canvas, the print sheet, the decisions and the glossary, online.
 * Everything under /house comes to the Worker before the app's files do
 * (wrangler.jsonc, run_worker_first), and every route here asks `houseOwner`
 * first: anyone else is told there is no such page, which is true for them.
 */
async function houseOwner(c: Ctx) {
  const user = await requireUser(c);
  return user.is_owner ? user : null;
}
/** A file the copy step put among the app's files (scripts/house-assets.cjs), or null when it isn't there. */
async function houseAsset(c: Ctx, path: string): Promise<Response | null> {
  const got = await c.env.ASSETS?.fetch(new Request(new URL(path, c.req.url), { headers: c.req.raw.headers }));
  return got && got.status !== 404 ? got : null;
}
app.get("/house", async (c) => {
  const user = await houseOwner(c);
  if (!user) return c.notFound();
  const list = await houseAsset(c, "/house/canvas.json");
  const screens = screensFrom(list?.ok ? await list.json().catch(() => null) : null);
  return c.html(page({ title: "Our own materials", view: "settings", screenLabel: "House", email: user.email }, renderHouse({ screens })));
});
app.get("/house/read/:doc", async (c) => {
  const user = await houseOwner(c);
  if (!user) return c.notFound();
  const doc = c.req.param("doc");
  if (!isHouseDoc(doc)) return c.notFound();
  const got = await houseAsset(c, `/house/docs/${HOUSE_DOCS[doc].file}`);
  if (!got?.ok) return c.notFound();
  return c.html(page({ title: HOUSE_DOCS[doc].name, view: "settings", screenLabel: "House document", email: user.email }, renderHouseDoc({ doc, html: mdHtml(await got.text()) })));
});
app.get("/house/*", async (c) => {
  const user = await houseOwner(c);
  if (!user) return c.notFound();
  const at = houseFile(new URL(c.req.url).pathname);
  const got = at ? await houseAsset(c, at) : null;
  if (!got) return c.notFound();
  /* Yours alone, so no cache between you and it keeps a copy for anyone else. */
  const res = new Response(got.body, got);
  res.headers.set("cache-control", "private, no-store");
  return res;
});

app.get("/landing", async (c) => {
  return c.html(
    renderLanding({ sentTo: null, devLink: null, error: null, google: googleConfigured(c.env) }),
  );
});

/**
 * CONNECT A BUCKET YOU OWN.
 *
 * "Point sources at a bucket you own" has been on the landing page and in
 * Settings since both were written, and nothing implemented it.
 *
 * The key is checked by USING it — one listing — before anything is stored.
 * A connection that saves and then fails on first import is a form that lied
 * to you, and the failure arrives later, somewhere else, about something
 * else.
 *
 * Read-only, and the Worker never hands the key to the browser: it goes in
 * sealed (src/secretbox.ts) and only comes out to sign a request.
 */
/*
 * YOUR OWN MODEL KEY (src/own-key.ts). Checked by being used, once, before
 * anything is written: a key that saves is a key that works. The answer is
 * the sentence the check produced, which on success says what it carries.
 */
app.post("/api/own-key", async (c) => {
  const user = await requireUser(c);
  const b = await body<{ key?: string }>(c);
  const out = await saveOwnKey(c.env, user.id, String(b.key ?? ""));
  if (!out.ok) return c.json({ error: out.says }, 422);
  return c.json({ tail: out.tail, says: out.says });
});

/*
 * A KEY FOR A PICTURE MAKER (src/maker-keys.ts): checked with the maker
 * before anything is written, one key a maker, and taking one off leaves the
 * others. Plain forms that come back to Settings at the row, with what the
 * check said carried as a short code — never the key, and never the maker's
 * own words.
 */
/** What Settings says for each way an address can be refused. A code in the address, our sentence on the page. */
const WEBHOOK_SAID: Record<string, string> = { url: "That isn’t an address Aldershot will send to. It has to start with https:// and be a public site’s name, with no port and no password in it.", none: "Save an address first." };

/** Save the webhook's address (src/webhook.ts). A new address gets a new secret, which Settings shows on request. */
app.post("/settings/webhook", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const saved = await saveWebhook(c.env, user.id, typeof f.url === "string" ? f.url : "");
  return c.redirect(saved.ok ? (saved.secret ? "/settings?secret=show#webhook" : "/settings#webhook") : "/settings?webhook=url#webhook", 303);
});

app.post("/settings/webhook/on", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  await setWebhookOn(c.env.DB, user.id, f.on === "1");
  return c.redirect("/settings#webhook", 303);
});

/** Send a test now. What came of it is written on the row, and Settings shows that. */
app.post("/settings/webhook/test", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const out = await deliverWebhook(c.env, user.id, { event: "test" });
  return c.redirect(out === "none" ? "/settings?webhook=none#webhook" : "/settings#webhook", 303);
});

app.post("/settings/webhook/secret", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const made = await newWebhookSecret(c.env, user.id);
  return c.redirect(made ? "/settings?secret=show#webhook" : "/settings?webhook=none#webhook", 303);
});

/** The switch for the email about new footage (src/arrival-mail.ts). Off until pressed on. */
app.post("/settings/arrivals", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  await setMailArrivals(c.env.DB, user.id, f.on === "1");
  return c.redirect("/settings#arrivals", 303);
});

app.post("/settings/picture-key", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const maker = f.maker;
  if (!isKeyed(maker)) return c.redirect("/settings#pictures", 303);
  const out = await saveMakerKey(c.env, user.id, maker, typeof f.key === "string" ? f.key : "");
  return c.redirect(`/settings?pk=${maker}&said=${out.code}#pk-${maker}`, 303);
});

app.post("/settings/picture-key/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  const maker = f.maker;
  if (!isKeyed(maker)) return c.redirect("/settings#pictures", 303);
  await removeMakerKey(c.env.DB, user.id, maker);
  return c.redirect(`/settings?pk=${maker}&said=off#pk-${maker}`, 303);
});

/* Integrations (src/service-keys.ts): a library's key, checked before it is saved, and taken off. */
app.post("/settings/service-key", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  if (!isService(f.service)) return c.redirect("/settings#integrations", 303);
  const out = await saveServiceKey(c.env, user.id, f.service, typeof f.key === "string" ? f.key : "");
  return c.redirect(`/settings?sk=${f.service}&said=${out.code}#sk-${f.service}`, 303);
});

/* A library switched on or off (src/libraries.ts): off, nothing asks it. */
const ownSaidOf = (v: string | undefined): keyof typeof OWN_SAID | undefined => (isOwnSaid(v) ? v : undefined);
/** How they like their videos (src/own-style.ts): what was noticed answered, a rule written, one switched or removed. */
app.post("/settings/own-style", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), f = await c.req.parseBody(), t = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : "");
  let said = "";
  if (f.do === "answer") { if (await answerNoticed(c.env.DB, user.id, t("key"), t("value"), f.yes === "1")) said = f.yes !== "1" ? "no" : t("key").startsWith("move:") ? "move" : "yes"; }
  else if (f.do === "say") { const how = await sayRule(c.env.DB, user.id, t("text")); if (how !== "added") said = how; }
  else if (f.do === "set" && (f.to === "on" || f.to === "off" || f.to === "no")) await setOwn(c.env.DB, user.id, t("id"), f.to);
  const at = t("back") ? await getProject(c.env.DB, t("back"), user.id) : null;
  return c.redirect(at ? `/p/${at.id}/film?lens=rules${said ? `&own=${said}` : ""}#own-style` : `/settings${said ? `?own=${said}` : ""}#own-style`, 303);
});

app.post("/settings/library", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  if (isLibrary(f.library)) await setLibrary(c.env.DB, user.id, f.library, f.on === "1");
  return c.redirect("/settings#libraries", 303);
});

app.post("/settings/service-key/off", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const f = await c.req.parseBody();
  if (!isService(f.service)) return c.redirect("/settings#integrations", 303);
  await removeServiceKey(c.env.DB, user.id, f.service);
  return c.redirect(`/settings?sk=${f.service}&said=off#sk-${f.service}`, 303);
});

/* Test it: the key that is on, asked again, nothing saved or changed (src/service-keys.ts, testKey). */
app.post("/api/key-test", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await c.req.json<{ which?: string }>().catch(() => null);
  if (!isTestable(b?.which)) return c.json({ ok: false, says: "There’s nothing by that name to test." }, 400);
  const out = await testKey(c.env, user.id, b.which);
  return c.json({ ok: out.ok, says: out.says });
});

app.delete("/api/own-key", async (c) => {
  const user = await requireUser(c);
  await removeOwnKey(c.env.DB, user.id);
  return c.json({ ok: true });
});

app.post("/api/connections", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{
    endpoint?: string;
    bucket?: string;
    region?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    foreignDb?: string;
  }>(c);

  const conn = {
    endpoint: said(b.endpoint),
    bucket: said(b.bucket),
    region: said(b.region) || undefined,
    accessKeyId: said(b.accessKeyId),
    secretAccessKey: said(b.secretAccessKey),
  };
  if (!conn.endpoint || !conn.bucket || !conn.accessKeyId || !conn.secretAccessKey) {
    return c.json({ error: "that needs an endpoint, a bucket and a read-only key" }, 422);
  }

  /* Opened before it is kept, and why not when it doesn't open (src/connections.ts). */
  const check = await lookInStorage(conn);
  if (!check.ok) return c.json({ error: check.says }, 422);

  const id = await saveConnection(c.env, user.id, { ...conn, foreignDb: b.foreignDb || null });
  return c.json({ ok: true, id });
});

/**
 * Bring the footage across — instantly, and without reading any of it.
 *
 * Every video lands `unread`: visible, searchable by name, choosable, and
 * costing nothing until the first time you cut with it. Invariant 5 is that
 * footage is read once and charged once, and an import that queued two
 * hundred reads would charge for an archive before you had decided which of
 * it you wanted.
 */
app.post("/api/connections/:id/import", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const conn = await usableConnection(c.env, c.req.param("id"), user.id);
  if (!conn) return c.json({ error: "that connection needs reconnecting" }, 404);

  try {
    return c.json({ ok: true, ...(await importFromBucket(c.env, user.id, conn)) });
  } catch {
    return c.json({ error: "the bucket stopped answering part way through" }, 502);
  }
});

/** How a connected storage is now, asked of the storage. */
app.get("/api/connections/:id/check", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), id = c.req.param("id");
  if (!(await listConnections(c.env.DB, user.id)).some((x) => x.id === id)) return c.json({ error: "not found" }, 404);
  return c.json(await lookInStorage(await usableConnection(c.env, id, user.id)));
});
/** A new key for it, kept only once it opens. */
app.post("/api/connections/:id/key", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c), b = await body<{ accessKeyId?: string; secretAccessKey?: string }>(c);
  const key = { accessKeyId: said(b.accessKeyId), secretAccessKey: said(b.secretAccessKey) };
  if (!key.accessKeyId || !key.secretAccessKey) return c.json({ ok: false, says: "Paste both halves of the key." }, 422);
  const out = await rekeyStorage(c.env, user.id, c.req.param("id"), key);
  return out ? c.json(out, out.ok ? 200 : 422) : c.json({ error: "not found" }, 404);
});

app.get("/api/connections", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ connections: await listConnections(c.env.DB, user.id) });
});

/**
 * SET THE MONTHLY LIMIT, because both refusals tell people to.
 *
 * It replaced /api/spend-cap (doc 22, row 4). That route existed because the
 * cap's sentence said "until you raise it in Settings" and nothing could; the
 * cap now follows the limit, so this one control lifts both.
 */
app.post("/api/spend-limit", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ usd?: number }>(c);
  const usd = Number(b.usd);
  if (!Number.isFinite(usd)) return c.json({ error: "that isn't a number" }, 422);
  const limit = await setLimit(c.env.DB, user.id, usd);
  return c.json({ ok: true, limit });
});

/** What the site costs to run this month, for whoever runs it (src/ui/pages/settings.ts, renderSite). */
async function siteCost(c: Context<{ Bindings: Env }>, userId: string, now: Date) {
  const since = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1), roll = await monthUsage(c.env.DB, userId, since);
  /*
   * The cost panel is owner-only and reads the same rollup the API does. A job
   * type with no events this month is simply absent — showing it at $0.00
   * would imply we ran it and it was free.
   */
    const LABEL: Record<string, [string, string, string]> = {
      transcribe: ["Writing down what is said", ACCENT_CYAN, "per minute of video"],
      pass: ["Reading it for meaning", ACCENT_GOLD, "one pass per video plus your extra passes"],
      score: ["Reading it for meaning", ACCENT_GOLD, "one pass per video plus your extra passes"],
      render: ["Rendering", ACCENT_GREEN, "the machine that makes the finished file"],
      shorts: ["Rendering", ACCENT_GREEN, "the machine that makes the finished file"],
      proxy: ["Getting videos ready", ACCENT_CYAN, "making a light copy to edit with"],
      tempo: ["Finding the beat in music", ACCENT_VIOLET, "once per track"],
      storage: ["Storage", ACCENT_VIOLET, "originals kept, never auto-deleted. Grows every month."],
      delivery: ["Delivery", ACCENT_RED, "Stream minutes watched, mostly your own previews"],
      /* The model calls, by what asked (src/call-ledger.ts): each at what
         its provider said it cost, and none that an account's own key paid. */
      judge: ["Checking what backs a claim", ACCENT_GOLD, "the judge, per call"],
      draw: ["Sketch drawing shots", ACCENT_VIOLET, "one call a drawn shot"],
      route: ["The video's conversation", ACCENT_CYAN, "reading what was meant, per sentence"],
      name: ["Naming cuts", ACCENT_CYAN, "one short call a video"],
      scout: ["Scout", ACCENT_GREEN, "searches and frontier calls"],
      decompose: ["Scout", ACCENT_GREEN, "searches and frontier calls"],
      expand: ["Scout", ACCENT_GREEN, "searches and frontier calls"],
      reduce: ["Scout", ACCENT_GREEN, "searches and frontier calls"],
      scan: ["Scout", ACCENT_GREEN, "searches and frontier calls"],
    };

    // Several job types roll into one line — render and shorts are both
    // "Rendering" as far as spend is concerned.
    const merged = new Map<string, { label: string; amount: number; color: string; note: string }>();
    for (const l of roll.lines) {
      const [label, color, note] = LABEL[l.job_type] ?? [l.job_type, ACCENT_CYAN, ""];
      const at = merged.get(label);
      if (at) at.amount += l.cost;
      else merged.set(label, { label, amount: l.cost, color, note });
    }

    /* What the call cache saved, which is a count rather than a dollar
       figure: what a reused answer would have cost depends on a token count
       we never spent. See src/call-cache.ts. */
    const cacheSaved = await savedCalls(c.env.DB);

    const finished = await c.env.DB
      .prepare(`SELECT COUNT(*) AS n FROM renders WHERE user_id=? AND state='ready' AND created_at>=?`)
      .bind(userId, since)
      .first<{ n: number }>();

    return {
      lines: [...merged.values()].sort((a, b) => b.amount - a.amount),
      total: roll.total,
      finished: finished?.n ?? 0,
      dayOfMonth: now.getUTCDate(),
      cache: cacheSaved,
      /* What the month paid for and got nothing from. Decision 38 absorbs
         these rather than charging for them, so this is the figure the
         business eats and the one nothing used to show. */
      wasted: roll.wasted,
    };
}

/*
 * MAIL (src/mail.ts, decision 208). The owner's alone, as Running the site is:
 * to everybody else these pages aren't there.
 */
async function mailOwner(c: Ctx) { await ensureV2Schema(c.env.DB); const user = await requireUser(c); return user.is_owner ? user : null; }
async function sendDraft(env: Env, ctx: { waitUntil(p: Promise<unknown>): void }, ownerId: string, id: string, note?: string): Promise<void> {
  const job = await createJob(env.DB, { user_id: ownerId, type: "mail-draft", ref_id: id });
  await dispatch(env, ctx, { type: "mail-draft", jobId: job.id, userId: ownerId, id, ...(note ? { note } : {}) });
}
const MAIL_SAID: Record<string, string> = { sent: MAIL_WORDS.sent, passed: MAIL_WORDS.passed, notpassed: MAIL_WORDS.notPassed, deleted: MAIL_WORDS.deleted, saved: MAIL_WORDS.saved };
const mailSaid = (c: Ctx): string | undefined => MAIL_SAID[c.req.query("said") ?? ""];
async function mailPage(c: Ctx, user: { email: string }, state: MailState, open: MailPage["open"]) {
  const q = (c.req.query("q") ?? "").trim().slice(0, 100), [list, counts, settings] = await Promise.all([listMail(c.env.DB, { state, q }), mailCounts(c.env.DB), mailSettings(c.env.DB)]);
  return c.html(surface("settings", "Mail", `${open ? open.thread.subject : MAIL_WORDS.head} — Aldershot`, renderMail({ now: Date.now(), state, q, list, counts, open, settings, said: mailSaid(c) }), user.email));
}
app.get("/mail", async (c) => {
  const user = await mailOwner(c);
  if (!user) return c.notFound();
  const pile = c.req.query("pile") as MailState;
  return mailPage(c, user, MAIL_STATES.includes(pile) ? pile : "open", null);
});
/** The conversations there are, for the checks to find one by, as /api/piles is. */
app.get("/api/mail", async (c) => {
  if (!(await mailOwner(c))) return c.notFound();
  return c.json({ threads: (await listMail(c.env.DB, { state: "open", most: 6 })).map((t) => t.id) });
});
app.get("/mail/settings", async (c) => {
  const user = await mailOwner(c);
  if (!user) return c.notFound();
  const [settings, own, key, counts, spent] = await Promise.all([mailSettings(c.env.DB), ownersAddress(c.env), ownKey(c.env, user.id), mailCounts(c.env.DB), draftsSpent(c.env.DB)]);
  return c.html(surface("settings", "Mail settings", `${MAIL_WORDS.settings} — Aldershot`, renderMailSettings({ settings, own, hasKey: Boolean(key && !key.unreadable), lastIn: counts.lastIn, now: Date.now(), spent, said: mailSaid(c) }), user.email));
});
app.post("/mail/settings", async (c) => {
  if (!(await mailOwner(c))) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), copies = text("copies");
  await saveMailSettings(c.env.DB, { copies: copies === "needs" || copies === "none" ? copies : "all", drafts: text("drafts") === "on", name: text("name"), sign: text("sign") });
  return c.redirect("/mail/settings?said=saved", 303);
});
app.get("/mail/new", async (c) => {
  const user = await mailOwner(c);
  return user ? c.html(surface("settings", "New message", `${MAIL_WORDS.write} — Aldershot`, renderMailNew({ once: ulid() }), user.email)) : c.notFound();
});
app.post("/mail/new", async (c) => {
  const user = await mailOwner(c);
  if (!user) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : "");
  const problem = !addressOf(text("to")) ? "That isn’t an email address." : !text("text").trim() ? "There’s nothing written in it." : null;
  if (problem || !text("once")) return c.html(surface("settings", "New message", `${MAIL_WORDS.write} — Aldershot`, renderMailNew({ once: ulid(), to: text("to"), subject: text("subject"), text: text("text"), problem: problem ?? undefined }), user.email), 422);
  const r = await sendMail(c.env, { thread: null, to: text("to"), subject: text("subject"), body: text("text"), once: text("once") });
  return c.redirect(`/mail/t/${r.threadId}${r.ok ? "?said=sent" : ""}`, 303);
});
app.get("/mail/file/:id", async (c) => {
  if (!(await mailOwner(c))) return c.notFound();
  const f = await c.env.DB.prepare("SELECT name, r2_key FROM mail_files WHERE id = ?").bind(c.req.param("id")).first<{ name: string; r2_key: string }>(), got = f ? await c.env.MEDIA.get(f.r2_key) : null;
  if (!f || !got) return c.notFound();
  /* A stranger's file: only ever saved, never opened here, whatever it says it is. */
  return new Response(got.body, { headers: { "content-type": "application/octet-stream", "x-content-type-options": "nosniff", "content-security-policy": "sandbox; default-src 'none'", "cache-control": "private, no-store", "content-disposition": `attachment; filename="${f.name.replace(/[^\w. -]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(f.name).replace(/['()*]/g, (x) => `%${x.charCodeAt(0).toString(16)}`)}` } });
});
app.get("/mail/t/:id", async (c) => {
  const user = await mailOwner(c), thread = user ? await getThread(c.env.DB, c.req.param("id")) : null;
  if (!user || !thread) return c.notFound();
  const [messages, draft] = await Promise.all([messagesOf(c.env.DB, thread.id), draftOf(c.env.DB, thread.id)]);
  const writer = await writerOf(c.env.DB, thread.who_addr, Boolean(messages.filter((m) => m.way === "in").at(-1)?.proven));
  await seenMail(c.env.DB, thread.id);
  return mailPage(c, user, thread.state, { thread: { ...thread, unread: 0 }, messages, draft, writer, once: ulid(), removing: c.req.query("delete") === "1" });
});
app.get("/mail/t/:id/draft", async (c) => {
  if (!(await mailOwner(c))) return c.notFound();
  const d = await draftOf(c.env.DB, c.req.param("id"));
  return c.json(d ? { state: d.state, body: d.body, why: d.why } : { state: "none" }, 200, { "cache-control": "no-store" });
});
app.post("/mail/t/:id/:do", async (c) => {
  const user = await mailOwner(c), thread = user ? await getThread(c.env.DB, c.req.param("id")) : null;
  if (!user || !thread) return c.notFound();
  const f = await c.req.parseBody(), text = (k: string) => (typeof f[k] === "string" ? (f[k] as string) : ""), back = (q = "") => c.redirect(`/mail/t/${thread.id}${q}`, 303);
  switch (c.req.param("do")) {
    case "reply": {
      if (!text("text").trim() || !text("once")) return back();
      const last = (await messagesOf(c.env.DB, thread.id)).filter((m) => m.way === "in").at(-1), draft = await draftOf(c.env.DB, thread.id);
      const r = await sendMail(c.env, { thread, to: last?.reply_to ?? last?.from_addr ?? thread.who_addr, subject: last ? `Re: ${thread.subject}` : thread.subject, body: text("text"), once: text("once"), drafted: draft?.body || null, answers: last ?? null });
      return back(r.ok ? "?said=sent" : "");
    }
    case "state": {
      const to = text("to") as MailState;
      if (MAIL_STATES.includes(to)) await moveMail(c.env.DB, thread.id, to);
      return to === "open" ? back() : c.redirect(`/mail?pile=${thread.state}`, 303);
    }
    case "forward": return back((await sendOn(c.env, thread.id)) ? "?said=passed" : "?said=notpassed");
    case "draft": {
      const key = await ownKey(c.env, user.id);
      if (await askDraft(c.env.DB, thread.id, { hasKey: Boolean(key && !key.unreadable), pressed: true })) await sendDraft(c.env, c.executionCtx, user.id, thread.id, text("note").trim().slice(0, 600));
      return back("#reply");
    }
    case "delete": await deleteMail(c.env, thread.id); return c.redirect(`/mail?pile=${thread.state}&said=deleted`, 303);
    default: return c.notFound();
  }
});

/** A letter arriving (Cloudflare's email routing). Kept first; everything after that can fail without the sender being told to try again. */
async function email(m: ForwardableEmailMessage, env: Env, ctx: ExecutionContext): Promise<void> {
  await ensureV2Schema(env.DB).catch(() => {});
  const got = await takeMail(env, m);
  if (typeof got === "string" || !got.draft) return;
  try {
    const owner = await env.DB.prepare("SELECT id FROM v2_users WHERE is_owner = 1 ORDER BY created_at LIMIT 1").first<{ id: string }>(), key = owner ? await ownKey(env, owner.id) : null;
    await afterMail(env, got.threadId, { hasKey: Boolean(key && !key.unreadable), send: (id) => sendDraft(env, ctx, owner!.id, id) });
  } catch (e) { await keepError(env.DB, { where: "mail draft", message: e instanceof Error ? e.message : String(e), stack: null, userId: null }).catch(() => {}); }
}

/** WHAT ONLY THE OWNER NEEDS, off the page everybody has (decision 195). */
app.get("/settings/site", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (!user.is_owner) return c.notFound();
  const now = new Date(), [cost, slo, errors, mail] = await Promise.all([siteCost(c, user.id, now), sloFor(c.env.DB, now.getTime()), recentErrors(c.env.DB), mailCounts(c.env.DB)]);
  return c.html(surface("settings", "Settings", "Running the site — Aldershot", renderSite({ cost, slo, errors, mail }), user.email));
});

app.get("/settings", async (c) => {
  await ensureV2Schema(c.env.DB);
  c.env = { ...c.env, DB: readAhead(c.env.DB) };
  const t0 = Date.now(), user = await requireUser(c);
  /* What the page asks for further down, on its way already (src/read-ahead.ts). */
  const now = new Date(), since = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  ahead(
    () => monthUsage(c.env.DB, user.id, since), () => storedBytes(c.env.DB, user.id), () => underLimit(c.env.DB, user.id), () => readMode(c.env.DB, user.id), () => readPref(c.env.DB, user.id),
    () => agentKeyOf(c.env.DB, user.id), () => connections(c.env.DB, user.id), () => didLately(c.env.DB, user.id), () => listConnections(c.env.DB, user.id), () => ownKey(c.env, user.id), () => librariesOff(c.env.DB, user.id),
    () => serviceKeyShown(c.env, user.id, "pixabay"), () => webhookOf(c.env.DB, user.id), () => mailsArrivals(c.env.DB, user.id), () => pictureMakerSays(c.env, user.id, user.plan), () => makerKeys(c.env, user.id), () => listTrash(c.env.DB, user.id),
    ...(mayFetch(user) ? [() => fetcherStatus(c.env.DB, user.id, now.getTime())] : []),
  );

  const roll = await monthUsage(c.env.DB, user.id, since);

  /*
   * Processing minutes are the source minutes actually metered this month, and
   * storage is what R2 is actually holding. Both come from usage_events rather
   * than a counter kept alongside, so the meters cannot drift from the bill.
   */
  /* Storage is what is held, not what was added this month — a video uploaded
     in March still occupies a disk in April. This summed the month, so an
     account near its limit read as nearly empty every 1st. */
  const storedNow = await storedBytes(c.env.DB, user.id);

  /*
   * The caps come from PLANS, which is also what checkCap refuses on. They
   * were hardcoded here, and they disagreed with it — Settings told a free
   * account it had 300 minutes while ingest cut it off at 60. A number shown
   * to the user and the number enforced against them have to be one number.
   */
  const limits = PLANS[user.plan] ?? PLANS.free;
  /* The same verdict the dispatcher refuses on, so the figure a person reads
     and the figure enforced against them are one figure. */
  /* The limit, as generation reads it (src/spend.ts). The brake behind it is
     not shown: it is not a setting, it follows this one. */
  const limit = await underLimit(c.env.DB, user.id);
  /* The owner is metered and never blocked — checkCap and checkStorage both
     pass them — so a ceiling here would be a number nothing enforces. What
     they have used is the point, and it stays. */
  const uncapped = Boolean(user.is_owner);
  /* A free account's work on our machines stops at a dollar a month (decision 57): what it has come to is shown, so the stop isn't the first the person hears of it. */
  const free = isFree(user.plan, user.is_owner);
  const ran = free ? await spentThisMonth(c.env.DB, user.id).catch(() => 0) : 0;
  const meters = [
    {
      /* The canvas's meter (design/canvas/Settings.dc.html): "Footage read", in hours, of the plan's hours. */
      label: "Footage read",
      used: Math.round(roll.source_minutes),
      cap: limits.sourceMinutes,
      uncapped,
      unit: "",
      text: uncapped
        ? `${hoursOf(roll.source_minutes)} read`
        : `${hoursOf(roll.source_minutes)} of ${limits.footageHours} ${limits.footageHours === 1 ? "hour" : "hours"}`,
      color: ACCENT_CYAN,
      /*
       * WHAT IT SAYS IS NOW WHAT IT COUNTS.
       *
       * This promised the meter covered rendering and captions. checkCap sums
       * usage_events WHERE job_type = 'transcribe' and nothing else, so a
       * render has never once moved this number. Three surfaces said it
       * anyway: here, and twice on the landing page.
       *
       * The copy is what changes, not the charge. Whether a render SHOULD cost
       * a customer minutes is a pricing decision and not one to make by
       * quietly starting to bill for it; exports being free is also the better
       * thing to be true, so it is said out loud instead.
       */
      note: free ? "Spent reading your footage. Resets on the 1st." : "Spent reading your footage. Cutting and exporting from it are free. Resets on the 1st.",
    },
    {
      label: "Storage",
      used: Math.round((storedNow / 1e9) * 10) / 10,
      cap: limits.storageGb,
      uncapped,
      unit: "GB",
      color: ACCENT_GREEN,
      note: "Source videos are the bulk of it. Nothing expires — need more room, add storage or point sources at your own bucket below.",
    },
    ...(free
      ? [{
          label: FREE_METER.label,
          used: Math.round(ran * 100) / 100,
          cap: FREE_CAP_USD,
          uncapped: false,
          unit: "",
          text: `$${ran.toFixed(2)} of $${FREE_CAP_USD.toFixed(2)}`,
          color: ACCENT_CYAN,
          note: FREE_METER.note,
        }]
      : []),
  ];

  const html = surface(
      "settings",
      "Settings",
      "Settings — Aldershot",
      renderSettings({
        prefs: { askMode: await readMode(c.env.DB, user.id), outsidePref: await readPref(c.env.DB, user.id) },
        own: { rules: await ownRules(c.env.DB, user.id), offers: await offers(c.env.DB, user.id), said: ownSaidOf(c.req.query("own")) },
        name: user.name,
        email: user.email,
        plan: user.plan,
        isOwner: !!user.is_owner,
        ...(user.is_owner ? { mailNew: (await mailCounts(c.env.DB)).unread } : {}),
        /* The home downloader, the owner's alone for now (src/home-fetch.ts). */
        agent: { key: await agentKeyOf(c.env.DB, user.id), removed: c.req.query("agent") === "removed" },
        claude: { site: siteOf(c), connections: await connections(c.env.DB, user.id), did: await didLately(c.env.DB, user.id), wentOff: c.req.query("claude") === "off", scouts: (await scoutLeave(c.env.DB, user.id)).a_day },
        fetcher: mayFetch(user) ? { status: await fetcherStatus(c.env.DB, user.id, now.getTime()), now: await computerNow(c.env.DB, user.id, now.getTime()), site: new URL(c.req.url).origin, removed: c.req.query("fetcher") === "removed" } : undefined,
        connections: (await listConnections(c.env.DB, user.id)).map((x) => ({
          id: x.id,
          bucket: x.bucket,
          last_import_at: x.last_import_at,
        })),
        ownKey: await ownKey(c.env, user.id),
        librariesOff: await librariesOff(c.env.DB, user.id),
        pixabay: {
          key: await serviceKeyShown(c.env, user.id, "pixabay"),
          said: (() => {
            const code = c.req.query("said") ?? "";
            const says = c.req.query("sk") === "pixabay" ? serviceSays("pixabay", code) : null;
            return says ? { ok: code === "ok" || code === "off", says } : null;
          })(),
        },
        elevenlabs: {
          key: await serviceKeyShown(c.env, user.id, "elevenlabs"),
          said: ((code) => { const says = c.req.query("sk") === "elevenlabs" ? serviceSays("elevenlabs", code) : null; return says ? { ok: code === "ok" || code === "off", says } : null; })(c.req.query("said") ?? ""),
        },
        webhook: { row: await webhookOf(c.env.DB, user.id), said: WEBHOOK_SAID[c.req.query("webhook") ?? ""] ?? null, secret: c.req.query("secret") === "show" ? await webhookSecret(c.env, user.id) : null },
        arrivals: { on: await mailsArrivals(c.env.DB, user.id), canSend: Boolean(c.env.EMAIL && c.env.MAIL_FROM && c.env.APP_ORIGIN) },
        /* Who makes this account's generated pictures, by the function the job asks (src/maker-keys.ts). */
        pictures: {
          ...(await pictureMakerSays(c.env, user.id, user.plan)),
          keys: (await makerKeys(c.env, user.id)).map((k) => ({ maker: k.maker, tail: k.tail, unreadable: k.unreadable })),
          said: (() => {
            const maker = c.req.query("pk"), code = c.req.query("said") ?? "";
            const says = isKeyed(maker) ? makerKeySays(maker, code) : null;
            return isKeyed(maker) && says ? { maker, ok: code === "ok" || code === "off", says } : null;
          })(),
        },
        meters,
        limit: { usd: limit.capUsd, chargedUsd: limit.spentUsd, free },
        balance: user.plan === "balance" || (free && payFirst(c.env))
          ? { ...(await balanceOf(c.env.DB, user.id)), went: await wentOn(c.env.DB, user.id, since), lately: await lately(c.env.DB, user.id), canAdd: payFirst(c.env) && (pretends(c.env) || billingReady(c.env)), pretend: pretends(c.env), added: c.req.query("added") === "1", shut: c.req.query("added") === "0" }
          : null,
        cost: null,
        billingReady: billingReady(c.env), plansOnSale: PLANS_ON_SALE,
        /* The owner's own payment, tried before anybody else is offered one (decision 182). */
        tryPay: user.is_owner && user.plan !== "balance" && !payFirst(c.env) && billingReady(c.env)
          ? { seen: await moneySeen(c.env.DB, user.id), hears: Boolean(c.env.STRIPE_WEBHOOK_SECRET), added: c.req.query("added") === "1", shut: c.req.query("added") === "0" }
          : null,
        trash: await listTrash(c.env.DB, user.id),
      }),
      user.email,
    );
  c.header("server-timing", timing([`all;dur=${Date.now() - t0}`], c.env.DB));
  return c.html(html);
});


/* ── Ingest (Phase 1) ───────────────────────────────────────────────────
 * Upload → read. The transcript is what makes a source usable, so it is the
 * only thing on this path; probe and frames are sequenced separately so a
 * source becomes readable without waiting on thumbnails.
 */

/**
 * Creates the source row and streams the upload into R2 in one request.
 *
 * Multipart/resumable upload is still to come (06-BUILD-PLAN Phase 1 calls for
 * it) and matters for the 45–180 minute files this is really for; a single PUT
 * is enough to exercise the whole read path end to end today.
 */
app.post("/api/sources", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const filename = c.req.header("x-filename") || "upload.mp4";
  const body = await c.req.arrayBuffer();
  if (!body.byteLength) return c.json({ error: "empty upload" }, 400);

  const src = await createSource(c.env.DB, { user_id: user.id, filename, origin: "upload" });
  await c.env.MEDIA.put(src.r2_key, body);

  // Reading happens AFTER the response so the user sees staged progress
  // instead of a hung request — an hour of footage takes minutes, and the
  // design is explicit that every long operation shows its stage.
  //
  // waitUntil is the right shape but the wrong lifetime: it is still bounded
  // by the request's limits. Queues (04-API-AND-JOBS.md §Job pipeline) are the
  // real home for this, and the client contract does not change when it moves
  // there — it already polls /api/jobs for the id it gets back here.
  const durationHeader = Number(c.req.header("x-duration-s") || 0);
  const job = await createJob(c.env.DB, { user_id: user.id, type: "transcribe", ref_id: src.id });
  const opts = {
    plan: user.plan,
    diarize: c.req.header("x-diarize") === "1",
    knownDurationS: durationHeader || undefined,
    jobId: job.id,
  };
  await dispatch(c.env, c.executionCtx, { type: "transcribe", sourceId: src.id, userId: user.id, ...opts });

  return c.json({ source: src, jobId: job.id });
});

/* ── Resumable upload ──────────────────────────────────────────────────
 * A 45–180 minute source is gigabytes. These three routes let the client send
 * it in 8MB parts, retry a single failed part instead of the whole file, and
 * resume after an interruption.
 */

/** Reserves the source row and opens the multipart upload. */
app.post("/api/uploads", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{ filename: string; contentType: string; bytes: number; brief?: string; durationS?: number; door?: string; recorded?: string; /** The camera that was on beside this screen, and how long after it that began (src/screen-me.ts). */ me?: string; late?: number }>(c);
  const filename = b.filename || "upload.mp4";

  /*
   * THE CAP, BEFORE THE BYTES.
   *
   * There was no check here at all: this created the source, opened the
   * multipart upload and returned. The only refusal in the product is
   * checkCap, which counts processing MINUTES and runs at transcribe time —
   * after the file has landed. So it refused the cheap thing and permitted the
   * expensive one, and a refused upload was still billed storage for ever.
   */
  const rate = await rateLimit(c.env.DB, `upload:${user.id}`, LIMITS.upload);
  if (!rate.ok) {
    return c.json({ error: "That is a lot of uploads at once — give it a minute." }, 429, {
      "retry-after": String(rate.retryAfterS),
    });
  }

  const room = await checkStorage(c.env.DB, user.id, user.plan, Number(b.bytes) || 0);
  if (!room.ok) return c.json({ error: room.message }, 413);

  /*
   * IS IT A VIDEO, and is there room in the month for it?
   *
   * Neither was asked. The comment above this block is headed "THE CAP, BEFORE
   * THE BYTES" and only storage was checked — the MINUTES cap ran at
   * src/ingest.ts, after the whole file was up. A free user with twenty
   * minutes left could spend forty minutes uploading four gigabytes to be
   * told no. The browser has already measured the duration; it just was not
   * being sent.
   *
   * Nothing checked the type either, and both drop handlers bypass the
   * picker's accept="video/*", so a PDF uploaded in full and failed somewhere
   * downstream where the reason made no sense.
   */
  const type = String(b.contentType || "");
  if (type && !/^(video|audio)\//.test(type)) {
    return c.json({ error: "That is not a video. Add a video or an audio file." }, 415);
  }

  const mins = b.recorded !== BESIDE && Number(b.durationS) > 0 ? Number(b.durationS) / 60 : 0;
  if (mins > 0) {
    const cap = await checkCap(c.env.DB, user.id, user.plan, mins);
    if (!cap.ok) return c.json({ error: cap.message }, 413);
  }

  /* The sentence rides with the footage. It cannot be acted on until there is
     a transcript, and the page that typed it may be gone by then — see
     src/schema.ts on sources.brief. */
  const src = await createSource(c.env.DB, {
    user_id: user.id,
    filename,
    origin: "upload",
    brief: said(b.brief),
  });
  /* A video with nothing typed, in the room's box: the shorts door (src/door-run.ts). Checked here too, never taken on the page's word. */
  if (b.door === "shorts" && doorOf({ text: b.brief ?? "", video: true }) === "shorts") await markShortsDoor(c.env.DB, src.id);
  /* Recorded on this page (src/ui/pages/record-page.ts): a screen gets its zoom, and either gets a copy as good as it is. */
  if (b.recorded === "screen" || b.recorded === "camera") await c.env.DB.prepare("UPDATE sources SET recorded = ? WHERE id = ?").bind(b.recorded, src.id).run();
  /* Never read: its words are the screen's. */
  if (b.recorded === BESIDE) await c.env.DB.prepare("UPDATE sources SET recorded = ?, transcript_state = 'unread', duration_s = ? WHERE id = ?").bind(BESIDE, Number(b.durationS) > 0 ? Number(b.durationS) : null, src.id).run();
  if (b.recorded === "screen" && b.me) await tieMe(c.env.DB, user.id, src.id, String(b.me), Number(b.late));
  const partSize = partSizeFor(b.bytes);

  /*
   * Prefer sending the bytes straight to R2.
   *
   * The Worker's job is to say who may write where, which is exactly what a
   * presigned URL is — streaming gigabytes through it as well is work nobody
   * needs. Falls back to the through-Worker path when the R2 API credentials
   * are absent, so the product still uploads on a deployment that has not been
   * given them.
   */
  let uploadId: string | null = null;
  let mode: "direct" | "worker" = "worker";

  if (canPresign(c.env)) {
    uploadId = await createMultipart(c.env, src.r2_key, b.contentType);
    if (uploadId) mode = "direct";
  }
  if (!uploadId) {
    const started = await startUpload(c.env.MEDIA, src.r2_key, b.contentType, b.bytes);
    uploadId = started.uploadId;
  }

  // Remembered server-side so a browser that reloads, crashes, or comes back
  // tomorrow can ask what is already stored instead of starting over.
  await c.env.DB
    .prepare(
      `INSERT OR REPLACE INTO uploads (source_id,user_id,upload_id,part_size,total_bytes,filename,mode,created_at)
       VALUES (?,?,?,?,?,?,?,?)`,
    )
    .bind(src.id, user.id, uploadId, partSize, b.bytes ?? null, filename, mode, Date.now())
    .run();

  return c.json({ source: src, uploadId, key: src.r2_key, partSize, mode });
});

/** One part. Part numbers are 1-indexed; order does not matter. */
app.put("/api/uploads/:sourceId/parts/:n", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("sourceId"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  const uploadId = c.req.header("x-upload-id");
  if (!uploadId) return c.json({ error: "missing upload id" }, 400);

  const bytes = await c.req.arrayBuffer();
  const n = Number(c.req.param("n"));
  const part = await uploadPart(c.env.MEDIA, src.r2_key, uploadId, n, bytes);

  /* Recorded as it lands. This is what any later session reads to work out
     what is left, and what `complete` trusts instead of the client's memory. */
  await c.env.DB
    .prepare(
      `INSERT OR REPLACE INTO upload_parts (source_id,part_number,etag,bytes,created_at)
       VALUES (?,?,?,?,?)`,
    )
    .bind(src.id, n, part.etag, bytes.byteLength, Date.now())
    .run();

  return c.json(part);
});

/**
 * Assembles the object and starts reading it. This is where a source stops
 * being an upload and becomes something the product can work with.
 */
/**
 * What has already landed for an in-flight upload.
 *
 * The resume query. A client that has lost its own record — a reload, a crash,
 * a new tab, a different day — asks this and sends only the parts that are
 * missing. Without it, "resumable" only ever meant "within this page's
 * lifetime", which is not what the word promises to someone whose 2GB upload
 * stopped at 60%.
 */
app.get("/api/uploads/:sourceId/state", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);

  const up = await c.env.DB
    .prepare(`SELECT * FROM uploads WHERE source_id=? AND user_id=?`)
    .bind(c.req.param("sourceId"), user.id)
    .first<{ upload_id: string; part_size: number; total_bytes: number | null; filename: string | null; mode: string }>();
  if (!up) return c.json({ error: "not found" }, 404);

  const { results } = await c.env.DB
    .prepare(`SELECT part_number, etag FROM upload_parts WHERE source_id=? ORDER BY part_number`)
    .bind(c.req.param("sourceId"))
    .all<{ part_number: number; etag: string }>();

  return c.json({
    uploadId: up.upload_id,
    partSize: up.part_size,
    totalBytes: up.total_bytes,
    filename: up.filename,
    /* A resumed upload must keep using the transport it started on: a direct
       upload's parts belong to an S3 uploadId the binding cannot complete. */
    mode: up.mode,
    parts: (results ?? []).map((r) => ({ partNumber: r.part_number, etag: r.etag })),
  });
});

/**
 * Presigned URLs for a batch of parts.
 *
 * Handed out in batches rather than all at once: a 150-part upload does not
 * need 150 write capabilities alive from the start, and short-lived URLs mean
 * an abandoned upload stops being writable on its own.
 */
app.post("/api/uploads/:sourceId/part-urls", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("sourceId"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  const up = await c.env.DB
    .prepare(`SELECT upload_id, mode FROM uploads WHERE source_id=? AND user_id=?`)
    .bind(src.id, user.id)
    .first<{ upload_id: string; mode: string }>();
  if (!up || up.mode !== "direct") return c.json({ error: "not a direct upload" }, 409);

  const b = await body<{ parts: number[] }>(c);
  const wanted = (b.parts ?? []).filter((n) => Number.isInteger(n) && n > 0).slice(0, 64);

  const urls: Record<string, string> = {};
  for (const n of wanted) {
    const url = await presignPart(c.env, src.r2_key, up.upload_id, n);
    if (url) urls[String(n)] = url;
  }
  return c.json({ urls });
});

/**
 * The browser reports a part it PUT straight to R2.
 *
 * With a direct upload the Worker never sees the bytes, so it cannot record
 * the part itself — but the resume machinery depends on that record existing.
 * The ETag is R2's own receipt for the part, so this is the browser passing on
 * proof rather than being taken at its word: a wrong ETag fails completion.
 */
app.post("/api/uploads/:sourceId/parts/:n/done", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("sourceId"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  const b = await body<{ etag: string; bytes: number }>(c);
  if (!b.etag) return c.json({ error: "missing etag" }, 400);

  await c.env.DB
    .prepare(
      `INSERT OR REPLACE INTO upload_parts (source_id,part_number,etag,bytes,created_at)
       VALUES (?,?,?,?,?)`,
    )
    .bind(src.id, Number(c.req.param("n")), b.etag, b.bytes ?? 0, Date.now())
    .run();
  return c.json({ ok: true });
});

/** Uploads this account has started and not finished. */
app.get("/api/uploads/pending", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const { results } = await c.env.DB
    .prepare(
      /* upload_id and mode come back too: a page that adopts an interrupted
         upload has to hand the worker the SAME multipart id that issued the
         part URLs, and completion differs between direct and worker mode. */
      `SELECT u.source_id, u.filename, u.total_bytes, u.part_size, u.upload_id, u.mode,
              s.duration_s,
              (SELECT COUNT(*) FROM upload_parts p WHERE p.source_id = u.source_id) AS parts_done
         FROM uploads u
         JOIN sources s ON s.id = u.source_id
        WHERE u.user_id = ? AND s.deleted_at IS NULL
        ORDER BY u.created_at DESC LIMIT 5`,
    )
    .bind(user.id)
    .all();
  return c.json({ pending: results ?? [] });
});

app.post("/api/uploads/:sourceId/complete", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("sourceId"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  const body = await c.req.json<{
    uploadId: string;
    parts: { partNumber: number; etag: string }[];
    durationS?: number;
    diarize?: boolean;
  }>();

  /*
   * The part list comes from what the server actually stored, not from what
   * the client believes it sent. A resumed upload may have been carried by two
   * different sessions — or two different devices — and neither would hold the
   * whole list. Completing with a partial list produces a truncated file that
   * looks successful, which is the worst possible failure here.
   */
  const { results } = await c.env.DB
    .prepare(`SELECT part_number, etag FROM upload_parts WHERE source_id=? ORDER BY part_number`)
    .bind(src.id)
    .all<{ part_number: number; etag: string }>();
  const stored = (results ?? []).map((r) => ({ partNumber: r.part_number, etag: r.etag }));
  const parts = stored.length ? stored : body.parts;

  /* Part numbers must be a complete run from 1. A gap means a part is missing
     and the assembled file would be silently short. */
  const missing = parts.map((p, i) => (p.partNumber === i + 1 ? null : i + 1)).filter(Boolean);
  if (missing.length) {
    return c.json({ error: `That upload is missing part ${missing[0]} — it needs to finish sending.` }, 409);
  }

  /* A direct upload has to be completed over the same API that issued its
     part URLs — the binding does not know that uploadId. */
  const up = await c.env.DB
    .prepare(`SELECT upload_id, mode FROM uploads WHERE source_id=?`)
    .bind(src.id)
    .first<{ upload_id: string; mode: string }>();
  const uploadId = up?.upload_id ?? body.uploadId;

  if (up?.mode === "direct") {
    const done = await completeMultipart(c.env, src.r2_key, uploadId, parts);
    /* Storage's own account of it ("The specified upload does not exist", an XML tag's contents) goes to the log; the person gets a sentence. */
    if (!done.ok) return c.json({ error: plainWhy(done.error, UPLOAD_FAILED, "upload complete, direct") }, 400);
  } else {
    try {
      await completeUpload(c.env.MEDIA, src.r2_key, uploadId, parts);
    } catch (err) {
      return c.json({ error: plainWhy(err, UPLOAD_FAILED, "upload complete") }, 400);
    }
  }

  /* The real size, from R2 rather than from what the client claimed. It is
     what the storage meter counts, so it has to be the object's own. */
  const object = await c.env.MEDIA.head(src.r2_key);

  // The upload is done; its bookkeeping is no longer resumable state.
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM upload_parts WHERE source_id=?`).bind(src.id),
    c.env.DB.prepare(`DELETE FROM uploads WHERE source_id=?`).bind(src.id),
    c.env.DB.prepare(`UPDATE sources SET bytes=? WHERE id=?`).bind(object?.size ?? null, src.id),
  ]);

  /* Somebody filmed beside their screen: a copy that can be gone into at a time, and nothing else. */
  if ((await c.env.DB.prepare("SELECT recorded FROM sources WHERE id = ?").bind(src.id).first<{ recorded: string | null }>())?.recorded === BESIDE) {
    const copy = await createJob(c.env.DB, { user_id: user.id, type: "proxy", ref_id: src.id });
    await dispatch(c.env, c.executionCtx, { type: "proxy", jobId: copy.id, userId: user.id, sourceId: src.id });
    return c.json({ source: src, jobId: copy.id });
  }
  const job = await createJob(c.env.DB, { user_id: user.id, type: "transcribe", ref_id: src.id });
  await dispatch(c.env, c.executionCtx, {
    type: "transcribe",
    jobId: job.id,
    userId: user.id,
    sourceId: src.id,
    plan: user.plan,
    diarize: body.diarize,
    knownDurationS: body.durationS,
  });
  return c.json({ source: src, jobId: job.id });
});

/** Abandon an upload, releasing the parts R2 is still billing for. */
app.post("/api/uploads/:sourceId/abort", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("sourceId"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);
  /* The stored record is the authority on which API opened this upload, and on
     its id — the client may not have either after a reload. */
  const up = await c.env.DB
    .prepare(`SELECT upload_id, mode FROM uploads WHERE source_id=?`)
    .bind(src.id)
    .first<{ upload_id: string; mode: string }>();
  const uploadId = up?.upload_id ?? c.req.header("x-upload-id");

  if (uploadId) {
    if (up?.mode === "direct") await abortMultipart(c.env, src.r2_key, uploadId);
    else await abortUpload(c.env.MEDIA, src.r2_key, uploadId).catch(() => {});
  }

  /* Cleanup used to sit AFTER the return, so it never ran and every abandoned
     upload left its parts behind to be offered as resumable forever. */
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM upload_parts WHERE source_id=?`).bind(src.id),
    c.env.DB.prepare(`DELETE FROM uploads WHERE source_id=?`).bind(src.id),
    c.env.DB.prepare(`UPDATE sources SET deleted_at=? WHERE id=?`).bind(Date.now(), src.id),
  ]);
  return c.json({ ok: true });
});

app.get("/api/sources", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ sources: await listSources(c.env.DB, user.id) });
});

app.get("/api/sources/:id", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const src = await getSource(c.env.DB, c.req.param("id"), user.id);
  if (!src) return c.json({ error: "not found" }, 404);
  return c.json({ source: src, segments: await getSegments(c.env.DB, src.id) });
});

/**
 * What the app understood from a sentence, before committing to it. The regex
 * fast path is enough to answer this without an LLM call.
 */
/*
 * POST /api/intent was here: it classified a sentence and returned the label.
 *
 * Nothing called it, and it was the one route on this worker with no
 * requireUser — so the only thing it did was offer an unauthenticated model
 * classifier to anyone who found it. readIntent and intentLabel are still
 * used, by /api/begin, where the answer is actually needed.
 */

/** Begin — one sentence becomes the right kind of work. */
app.post("/api/begin", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const b = await body<{
    sourceId: string;
    sourceIds?: unknown[];
    ledgerIds?: unknown[];
    brief: string;
    upgrade: boolean;
  }>(c);

  /*
   * THE GHOSTS THAT WERE ATTACHED, checked before anything is made.
   *
   * Same check as `sourceIds` and for the same reason: an id off a form is a
   * claim. minesOwn joins each one back through its run to a project of this
   * user's, so an id from somebody else's library is simply not there.
   */
  const askedGhosts = Array.isArray(b.ledgerIds) ? b.ledgerIds.filter((x) => typeof x === "string") : [];
  const ghosts = askedGhosts.length
    ? [...(await minesOwn(c.env.DB, user.id, askedGhosts as string[]))]
    : [];
  /* Lines of a podcast the person added (src/podcast-feeds.ts): made finds on the cut once it exists, then ghosts like the rest. */
  const podLines = (askedGhosts as string[]).filter((x) => x.startsWith(POD));
  const ghostsOn = async (projectId: string) => [...ghosts, ...(await adoptLines(c.env.DB, user.id, projectId, podLines))];

  /*
   * A BRIEF WITH NO VIDEO MEANS "OUT OF EVERYTHING I HAVE".
   *
   * This used to refuse — "pick a video first" — and that refusal was the
   * whole single-source assumption in one line: an edit had to begin with one
   * file. Say what you want without choosing a video and it searches the
   * library instead, by meaning where the index exists and by words where it
   * does not, and assembles what it finds into a cut with no source of its own.
   *
   * Still refuses an empty request: no video AND no sentence is not a brief,
   * it is a stray press.
   */
  if (!b.sourceId) {
    const brief = said(b.brief);
    if (!brief) return c.json({ error: "pick a video, or say what you want" }, 400);
    /*
     * A SCRIPT, PASTED IN THE BOX: the film door (src/door.ts). The page says
     * "A script: this becomes a film" before the press, and sends door=film;
     * the server reads it again and makes the film from the words as
     * /film/new does. Never on the page's word alone.
     */
    if ((b as { door?: string }).door === "film" && doorOf({ text: b.brief ?? "", video: false }) === "film") {
      const script = String(b.brief ?? "");
      try {
        const id = await createFilmFromScript(c.env.DB, user.id, { title: scriptTitle(script), claim: "", script });
        await setTold(c.env.DB, id, toldAsked((b as { told?: unknown }).told));
        return c.json({ intent: "film", projectId: id, jobId: null, href: `/p/${id}/film` });
      } catch (e) {
        if (e instanceof ScriptError) return c.json({ error: e.message }, 422);
        throw e;
      }
    }

    /*
     * ATTACHED FOOTAGE, WHEN THEY ATTACHED SOME.
     *
     * `sourceId` is one video and takes the single-source path. This is the
     * many-video answer: say what you want with two videos attached and the
     * rules apply to those two, which is what "tighten this" means when you
     * have pointed at something. Ids are checked against the user's own
     * sources rather than trusted, because a scope is a filter and a filter
     * taking arbitrary strings is a way to ask about somebody else's library.
     */
    const asked = Array.isArray(b.sourceIds) ? b.sourceIds.filter((x) => typeof x === "string") : [];
    let scope: string[] | null = null;
    if (asked.length) {
      const mine = new Set((await listSources(c.env.DB, user.id, "newest")).map((x) => x.id));
      scope = asked.filter((id) => mine.has(id));
      if (!scope.length) return c.json({ error: "those videos aren't here any more" }, 422);
    }

    /*
     * AN ESSAY GETS THE PLAN FIRST, and that is where /plan/:id was supposed
     * to be entered from all along.
     *
     * The whole plan flow — claim, beats, the one stop, find, cut — was built,
     * tested, and REACHABLE FROM NOWHERE: no href in src/ui/ pointed at
     * /plan/:id, and POST /api/plans had no caller. A sentence asking for a
     * video that argues something went straight to assembleFromLibrary, which
     * pulls the moments that match and arranges them. That is the right answer
     * for "a supercut of X" and the wrong one for "make the case that X": it
     * cuts before anybody has agreed what the thing is saying.
     *
     * THE PROTOTYPE PUTS IT HERE. `Aldershot One Take.dc.html` tests the
     * sentence before it does anything else —
     *
     *   if (/essay|video about|argue|make the case|explain|plan it/.test(L))
     *     { this.startPlan(t); return; }
     *
     * — and its ESSAY card on the front door reads "a thesis, your footage, or
     * both · the plan first". The plan first, either way.
     *
     * ONLY WITH NO VIDEO ATTACHED, which is the branch this sits in. Point at
     * one video and say "a video essay out of this" and that is still a pass
     * over that video; the plan is for an argument assembled out of the
     * library, which is what it searches for per beat.
     *
     * AND IT FALLS THROUGH RATHER THAN DEAD-ENDING. draftPlan returning no
     * beats means it could not find an argument in the sentence — so the
     * sentence gets the assembly it would have had, instead of a refusal for
     * work the user did not ask for by name.
     */
    /*
     * WITH NO FOOTAGE AT ALL, AN ESSAY IS A FILM YOU WRITE. The plan below
     * is made of beats that each go looking in the library; in an empty
     * library every one of them comes back with nothing, after a model
     * call, and the person is left at a plan that can't be cut. The
     * canvas's Home answers an essay sentence with the film — "I'll lay
     * it out as a plan that plays from the first minute" — which is the
     * script-first Studio. So the sentence goes there, into the box that
     * drafts a script from it (src/film-draft.ts). Nothing is drafted by
     * arriving: that is a press, on a page that says what it does.
     */
    /* A SUBJECT, ON AN ACCOUNT WITH NOTHING IN IT: there is no footage to cut from, so a sentence that asks for nothing else is what a film is about (src/door.ts). The front page promises this. Checked again here, never on the page's word alone. */
    if ((b as { door?: string }).door === "essay" && !scope && doorOf({ text: brief, video: false, empty: true }) === "essay" && !(await listMoments(c.env.DB, user.id, 1)).length) {
      return c.json({ intent: "essay", projectId: null, jobId: null, href: `/film/new?topic=${encodeURIComponent(brief.slice(0, TOPIC_MAX))}&go=1&told=${toldAsked((b as { told?: unknown }).told)}` });
    }
    if (readIntent(brief) === "essay") {
      if (!scope && !(await listMoments(c.env.DB, user.id, 1)).length) {
        return c.json({ intent: "essay", projectId: null, jobId: null, href: `/film/new?topic=${encodeURIComponent(brief.slice(0, TOPIC_MAX))}&go=1&told=${toldAsked((b as { told?: unknown }).told)}` });
      }
      const draft = await draftPlan(c.env, brief);
      if (draft.beats.length) {
        const planId = await createPlan(c.env.DB, {
          userId: user.id,
          topic: brief,
          claim: draft.claim,
          beats: draft.beats,
        });
        return c.json({ intent: "essay", projectId: null, jobId: null, href: `/plan/${planId}` });
      }
    }

    const made = await assembleFromLibrary(c.env, { userId: user.id, brief, scope });
    if ("error" in made) return c.json({ error: made.error }, 422);
    /*
     * THE MISSIONS ARE OPENED AFTER THE PROJECT EXISTS, not before.
     *
     * A mission belongs to a cut. Writing one against a project that the
     * assemble might refuse to make would leave a mission for a cut that
     * does not exist, and invariant 6 means it would stay there.
     */
    if (ghosts.length || podLines.length) await openMissions(c.env.DB, made.projectId, await ghostsOn(made.projectId));
    return c.json({
      intent: "assemble",
      projectId: made.projectId,
      jobId: null,
      href: `/p/${made.projectId}/cut`,
      used: made.used,
    });
  }

  const src = await getSource(c.env.DB, b.sourceId, user.id);
  if (!src) return c.json({ error: "not found" }, 404);

  const result = await begin(
    c.env,
    {
      userId: user.id,
      sourceId: src.id,
      brief: b.brief || "",
      upgrade: b.upgrade,
      sourceTitle: src.title,
      cutTitle: src.cut_title,
    },
    c.executionCtx,
  );

  /* A sentence about ONE video can still carry ghosts — attach a find, then
     attach a video, then run it. begin() returns the project it made. */
  if ((ghosts.length || podLines.length) && "projectId" in result && typeof result.projectId === "string") {
    await openMissions(c.env.DB, result.projectId, await ghostsOn(result.projectId));
  }

  /* begin() dispatches its own work now — it is the only thing that knows
     which job the sentence asked for. Dispatching here as well ran every
     brief through a scoring pass on top of whatever it actually wanted. */
  return c.json(result);
});

/** The UI polls this for honest staged progress. */
app.get("/api/projects", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  return c.json({ projects: await listProjects(c.env.DB, user.id) });
});

app.get("/api/jobs", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const ids = (c.req.query("ids") || "").split(",").filter(Boolean);
  /* A failure is answered as the page should show it (src/plain-why.ts, shownWhy); the row keeps the machine's account. */
  const jobs = ids.length ? await getJobs(c.env.DB, ids) : await activeJobs(c.env.DB, user.id);
  return c.json({ jobs: jobs.map((j) => (j.error ? { ...j, error: shownWhy(j.error, "That didn’t finish.") } : j)) });
});

/** Owner-only real spend (05-INFRA-AND-COSTS.md; the panel itself is Phase 8). */
/**
 * WHAT IS CONFIGURED. Booleans, never values.
 *
 * scripts/preflight.cjs asks this so the answer about a deployment comes from
 * the deployment rather than from a tick in a document. It reports whether a
 * secret is PRESENT and nothing else — there is no code path here that can
 * put a key in a response, which matters because the natural shape of this
 * endpoint is the dangerous one.
 *
 * Owner-only, like the spend panel. What a deployment has configured is not a
 * customer's business and the absence of a key is a small map of where to
 * push.
 */
/**
 * A PAGE THAT THREW, in someone's browser (src/site-errors.ts): sent by the
 * page as it goes wrong (src/ui/client.ts), signed in only, a few an hour,
 * and kept with the rest. Answers nothing worth reading: the page has
 * already gone wrong, and is not waiting.
 */
app.post("/api/page-error", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  const gate = await rateLimit(c.env.DB, `page-error:${user.id}`, LIMITS.pageError);
  if (!gate.ok) return c.body(null, 204);
  let body: unknown = null;
  try {
    body = JSON.parse((await c.req.text()).slice(0, 8000));
  } catch {
    body = null;
  }
  const r = pageReport(body);
  if (r) await keepError(c.env.DB, { where: `page ${routeOf(r.path)}`, message: r.message, stack: r.stack, path: r.path, userId: user.id });
  return c.body(null, 204);
});

app.get("/api/preflight", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (!user.is_owner) return c.json({ error: "not found" }, 404);
  const has = (v: unknown) => Boolean(typeof v === "string" ? v.trim() : v);
  return c.json({
    sign_in_google: has(c.env.GOOGLE_CLIENT_ID) && has(c.env.GOOGLE_CLIENT_SECRET),
    sign_in_email: has(c.env.EMAIL) && has(c.env.MAIL_FROM),
    owner: has(c.env.OWNER_EMAIL),
    session_secret: has(c.env.SESSION_SECRET),
    app_origin: has(c.env.APP_ORIGIN),
    /* A secret key alone turns billing on: every price is inline (src/billing.ts). */
    billing: has(c.env.STRIPE_SECRET_KEY),
    billing_webhook: has(c.env.STRIPE_WEBHOOK_SECRET),
    storage_signing:
      has(c.env.R2_ACCESS_KEY_ID) && has(c.env.R2_SECRET_ACCESS_KEY) && has(c.env.R2_ACCOUNT_ID),
    frontier_model: has(c.env.ANTHROPIC_API_KEY),
  });
});

app.get("/api/usage/month", async (c) => {
  await ensureV2Schema(c.env.DB);
  const user = await requireUser(c);
  if (!user.is_owner) return c.json({ error: "not found" }, 404);
  const d = new Date();
  const since = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  return c.json(await monthUsage(c.env.DB, user.id, since));
});







/*
 * `fetch` plus `queue`, rather than exporting the Hono app directly.
 *
 * The consumer has to sit beside fetch on the same default export for
 * Cloudflare to route messages to it. Until the queue is provisioned nothing
 * ever calls it — dispatch() falls back to waitUntil — but it ships now so
 * that provisioning the queue is a config change and not a code change.
 */
/**
 * The sweep.
 *
 * Everything that reconciles state in this product runs LAZILY — reapStaleJobs
 * when active jobs are read, reapGhostSources when sources are listed, the
 * duplicate-edit reap when projects are listed. That is a good pattern with
 * one hole: it only happens on a surface someone opens. A job that dies
 * belonging to a user who does not come back is never closed out, so their
 * next visit — days later — still shows work in progress that stopped long
 * ago. There was no scheduled handler at all.
 *
 * Hourly, and it does exactly what the lazy paths do, for everyone. Nothing
 * here is new behaviour; it is the existing behaviour arriving on time.
 */
async function scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
  await ensureV2Schema(env.DB);

  const { results } = await env.DB
    .prepare(
      `SELECT DISTINCT user_id FROM jobs WHERE state IN ('queued','running')
       UNION
       SELECT DISTINCT user_id FROM sources WHERE transcript_state='pending' AND deleted_at IS NULL`,
    )
    .all<{ user_id: string }>();

  await reapRateLimits(env.DB);

  /*
   * THE CANARY, once a sweep.
   *
   * One synthetic judgement whose right answer is known, through the real
   * judge. It goes before the per-user work because a provider that is down
   * is the most useful thing to know first, and it is cheap: two short
   * moments and one call.
   *
   * Uncached on purpose — see src/canary.ts. A check whose answer may be a
   * month old is not a check.
   */
  try {
    const canary = await runCanary(env);
    await recordCanary(env.DB, canary);
    if (canary.verdict !== "ok") {
      /* Loud, because `wrong` is the failure nothing else in the product
         would notice: a judge that has started calling denials support is
         worse than one that is down. */
      console.error(`[canary] ${canary.verdict}: ${canary.says} (${canary.model || "no model"})`);
    } else {
      console.log(`[canary] ok — ${canary.says}`);
    }
  } catch (err) {
    console.error(`[canary] the check itself threw: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* Spam a month old (src/mail.ts). */
  try {
    await clearSpam(env);
  } catch (err) {
    console.log(`[sweep] spam: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* A day of keeping what an account with a balance has here (src/balance.ts). Once a day, however often this runs. */
  try {
    await chargeKeeping(env.DB);
  } catch (err) {
    console.log(`[sweep] keeping: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* A kept copy each week, for the films whose makers switched it on and that have changed since their last render (src/film-keep.ts): one film a sweep. */
  try {
    for (const f of await filmsToKeep(env.DB)) {
      /* A film held until its lines are read is not rendered by anything, this included. */
      const kp = await getFilmPlan(env.DB, f.projectId);
      if (kp && (await heldBy(env.DB, f.projectId, await filmNow(env.DB, f.projectId, kp)))) continue;
      const render = await createRender(env.DB, { user_id: f.userId, project_id: f.projectId, format: "mp4_1080", aspect: "16:9", kind: "film" });
      const job = await createJob(env.DB, { user_id: f.userId, type: "render", ref_id: render.id });
      await dispatch(env, ctx, { type: "film-render", jobId: job.id, userId: f.userId, projectId: f.projectId, renderId: render.id });
      console.log(`[sweep] keeping this week's copy of film ${f.projectId}`);
    }
  } catch (err) {
    console.log(`[sweep] weekly copies: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* Parts of long films nobody has used for three weeks (src/film-long.ts). */
  try {
    await letGoParts(env);
    await letGoLooks(env);
  } catch (err) {
    console.log(`[sweep] parts: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* The small pictures of videos somebody looked at over a week ago (src/see-video.ts). */
  try {
    await dropLooks(env);
  } catch (err) {
    console.log(`[sweep] looks: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* The channels somebody watches, twice a day each and a few a sweep (src/channel-watch.ts). */
  try {
    const found = await lookAtChannels(env.DB);
    if (found) console.log(`[sweep] ${found} new on watched channels`);
  } catch (err) {
    console.log(`[sweep] channels: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* THE NIGHT SHIFT (src/scout-night.ts): once a night, each watched cut's search runs again, a few a person. */
  if (new Date().getUTCHours() === NIGHT_HOUR_UTC) {
    try {
      for (const look of await tonight(env.DB)) {
        /* A film's look is for its shots still waiting for a find, as Fill sends Scout; one with none waits for the next night. */
        const plan = await getFilmPlan(env.DB, look.projectId);
        let runId: string | null;
        if (plan) {
          const now = await filmNow(env.DB, look.projectId, plan);
          const open = planFill(now.film, null, now.busy).scout;
          runId = open.length ? (await sendCrew(env, ctx, look.userId, look.projectId, plan, now.film, open, [], "standing")).runId : null;
        } else {
          runId = await createRun(env.DB, { projectId: look.projectId, trigger: "standing", brief: look.brief });
          const job = await createJob(env.DB, { user_id: look.userId, type: "scout", ref_id: runId });
          await dispatch(env, ctx, { type: "scout", jobId: job.id, userId: look.userId, runId, projectId: look.projectId, subject: look.brief.split(/\s+/).slice(0, 4).join(" "), brief: look.brief });
        }
        await markLooked(env.DB, look.projectId, runId ?? "");
        console.log(`[sweep] night look for ${look.projectId}${runId ? "" : ": no shot waiting"}`);
      }
    } catch (err) {
      console.log(`[sweep] night looks: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /* Footage read before naming existed still shows its filename. Bounded, and
     outside the per-user loop because it is scoped by what is unnamed rather
     than by who has work in flight. */
  try {
    await nameUnnamedSources(env);
  } catch (err) {
    console.log(`[sweep] naming: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* Extracted audio from before it was deleted at the end of a read. Bounded
     per sweep and idempotent, so it works through the backlog an hour at a
     time and costs nothing once there is none left. */
  try {
    const freed = await reapUsedAudio(env.DB, env.MEDIA);
    if (freed) console.log(`[sweep] freed ${Math.round(freed / 1e6)}MB of used audio`);
  } catch (err) {
    console.log(`[sweep] audio: ${err instanceof Error ? err.message : String(err)}`);
  }

  /* Footage read before the editing copy existed. OFF by default now — this
     was four x264 transcodes an hour on a standard-4, forever, billing about
     $40 a month to an account nobody was using. proxyFirst gives the video you
     actually open its copy on demand, which is the only moment it matters. The
     limit is a parameter, so working a backlog off deliberately is one number
     here rather than a code change. See src/proxy.ts. */
  try {
    const made = await backfillProxies(env);
    if (made) console.log(`[sweep] made ${made} editing cop${made === 1 ? "y" : "ies"}`);
  } catch (err) {
    console.log(`[sweep] proxy: ${err instanceof Error ? err.message : String(err)}`);
  }

  /*
   * THE MEANING INDEX CATCHES UP WITH THE LIBRARY.
   *
   * Deliberately here rather than at the three places clips are written. A
   * call site you have to remember is one a fourth call site will forget —
   * that is exactly how the signed-in avatar ended up missing on half the app.
   * Every clip lands with embedded_at NULL, so the sweep finds it whatever
   * wrote it, and a new way of making clips is indexed without anyone wiring
   * anything.
   *
   * Cheap and self-terminating, unlike the proxy backfill that used to live
   * here: no container, no encode, a couple of hundred short strings through
   * an embedding model, and nothing at all to do once the library is caught
   * up. It costs roughly a thousandth of a cent per clip.
   *
   * A no-op until someone creates the index — see docs/SETUP.md.
   */
  try {
    const added = await backfillClipIndex(env);
    const gone = await reapClipIndex(env);
    if (added || gone) console.log(`[sweep] meaning index: +${added} -${gone}`);
  } catch (err) {
    console.log(`[sweep] index: ${err instanceof Error ? err.message : String(err)}`);
  }

  /*
   * THE THREADS CATCH UP WITH THE LIBRARY.
   *
   * Here for the same reason the meaning index is here, one block up: clips
   * are written in three places and a fourth is coming, and a pass you have
   * to remember to call is a pass that gets forgotten.
   *
   * THREE USERS A SWEEP. Grouping is O(n²) over up to 1,500 moments, which
   * is milliseconds, but it also embeds every quote — so this is deliberately
   * a trickle rather than a job that wakes up and re-reads every library on
   * the platform. Nobody is waiting on it: threads are a reading of an
   * archive, and an archive that grew ten minutes ago can be read in an hour.
   */
  for (const userId of await staleThreadUsers(env.DB).catch(() => [] as string[])) {
    try {
      const { threads, moments, unnamed } = await rethread(forAccount(env, userId), userId);
      if (threads || unnamed) {
        console.log(`[sweep] threads: ${threads} over ${moments} moments, ${unnamed} unnamed`);
      }
    } catch (err) {
      /* One user's library must not stop the sweep for everyone else — the
         same rule the per-user block at the bottom of this function follows. */
      console.log(`[sweep] threads ${userId}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /* Videos that failed because a container slot was busy rather than because
     anything was wrong with them. The queue retries within a job now; this is
     for the ones that failed before it did. */
  try {
    const back = await requeueTransientReads(env, ctx);
    if (back) console.log(`[sweep] put ${back} video(s) back in the queue`);
  } catch (err) {
    console.log(`[sweep] requeue: ${err instanceof Error ? err.message : String(err)}`);
  }

  for (const { user_id } of results ?? []) {
    /* One user's bad row must not stop the sweep for everyone else. */
    try {
      await reapStaleJobs(env.DB, user_id);
      await reapGhostSources(env.DB, user_id);
    } catch (err) {
      console.log(`[sweep] ${user_id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

export default {
  fetch: app.fetch,
  queue: consume,
  scheduled,
  email,
};
