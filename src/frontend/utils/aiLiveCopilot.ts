import type { Show } from "../../types/Show"

export interface LyricsMatchResult {
    slideIndex: number
    slideId: string
    slideGroup: string
    confidence: number // 0..100
    matchedSnippet: string
    shouldAdvance: boolean
}

export interface LiveCopilotSettings {
    lyricsFollowEnabled: boolean
    autoAdvance: boolean
    confidenceThreshold: number // 0..100, default 65
    cooldownMs: number // minimum ms between auto-advances, default 1800
    liveCaptionEnabled: boolean
    captionMaxCharsPerLine: number // default 52
    captionMaxLines: number // default 2
    captionPosition: "top" | "bottom" | "center"
}

export const DEFAULT_LIVE_COPILOT_SETTINGS: LiveCopilotSettings = {
    lyricsFollowEnabled: false,
    autoAdvance: false,
    confidenceThreshold: 65,
    cooldownMs: 1800,
    liveCaptionEnabled: false,
    captionMaxCharsPerLine: 52,
    captionMaxLines: 2,
    captionPosition: "bottom"
}

function normalizeWords(input: string): string[] {
    return (input || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter((w) => w.length > 0)
}

function extractSlidePlainText(show: Show, slideId: string): string {
    const slide = show.slides?.[slideId]
    if (!slide) return ""
    const lines: string[] = []
    ;(slide.items || []).forEach((item) => {
        ;(item.lines || []).forEach((line) => {
            const text = (line.text || []).map((t) => t.value || "").join("").trim()
            if (text) lines.push(text)
        })
    })
    return lines.join(" ")
}

/**
 * Match a live STT transcript snippet against all slides in a Show's active layout.
 * Uses token overlap + sequential bigram bonus + forward-progression bias so
 * repeating choruses cleanly advance to the upcoming slide rather than jumping backward.
 */
export function matchLyricsToSlide(
    transcriptSnippet: string,
    show: Show | null | undefined,
    currentSlideIndex = -1,
    confidenceThreshold = 65
): LyricsMatchResult | null {
    if (!show || !transcriptSnippet?.trim()) return null

    const spokenWords = normalizeWords(transcriptSnippet)
    if (spokenWords.length < 2) return null

    // Focus on the most recent 14 spoken words so older lyrics don't pollute matching
    const recentWords = spokenWords.slice(-14)
    const recentBigrams = new Set<string>()
    for (let i = 0; i < recentWords.length - 1; i++) {
        recentBigrams.add(`${recentWords[i]} ${recentWords[i + 1]}`)
    }

    const activeLayoutId = show.settings?.activeLayout || Object.keys(show.layouts || {})[0] || ""
    const layoutSlides = show.layouts?.[activeLayoutId]?.slides || []
    if (!layoutSlides.length) return null

    let best: LyricsMatchResult | null = null
    let bestRawScore = -1

    layoutSlides.forEach((entry, idx) => {
        const plain = extractSlidePlainText(show, entry.id)
        const slideWords = normalizeWords(plain)
        if (!slideWords.length) return

        const slideSet = new Set(slideWords)
        let wordHits = 0
        recentWords.forEach((w) => {
            if (slideSet.has(w)) wordHits++
        })

        // Sequential bigram matching (strong signal of actual phrase order)
        let bigramHits = 0
        for (let i = 0; i < slideWords.length - 1; i++) {
            const bg = `${slideWords[i]} ${slideWords[i + 1]}`
            if (recentBigrams.has(bg)) bigramHits++
        }

        const denom = Math.min(recentWords.length, Math.max(3, slideWords.length))
        const wordRatio = Math.min(1, wordHits / denom)
        const bigramRatio = recentBigrams.size > 0 ? Math.min(1, bigramHits / Math.min(recentBigrams.size, Math.max(1, slideWords.length - 1))) : 0

        // Slight progression bias toward the next 1-2 slides in arrangement
        let progressionBonus = 0
        if (currentSlideIndex >= 0) {
            if (idx === currentSlideIndex + 1) progressionBonus = 0.12
            else if (idx === currentSlideIndex + 2) progressionBonus = 0.06
            else if (idx === currentSlideIndex) progressionBonus = 0.02
        }

        const rawScore = (wordRatio * 0.55 + bigramRatio * 0.45 + progressionBonus) * 100
        const confidence = Math.max(0, Math.min(100, Math.round(rawScore)))

        if (!best || rawScore > bestRawScore) {
            bestRawScore = rawScore
            best = {
                slideIndex: idx,
                slideId: entry.id,
                slideGroup: show.slides?.[entry.id]?.group || `Slide ${idx + 1}`,
                confidence,
                matchedSnippet: plain.slice(0, 90),
                shouldAdvance: confidence >= confidenceThreshold && idx !== currentSlideIndex
            }
        }
    })

    return best
}

/**
 * Format rolling live speech transcript into broadcast-safe 1-2 line closed captions
 * suitable for the Messages Layer or lower-third subtitle output.
 */
export function formatLiveCaption(transcriptText: string, maxCharsPerLine = 52, maxLines = 2): string {
    const cleaned = (transcriptText || "").replace(/\s+/g, " ").trim()
    if (!cleaned) return ""

    const words = cleaned.split(" ")
    const lines: string[] = []
    let current = ""

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word
        if (candidate.length <= maxCharsPerLine) {
            current = candidate
        } else {
            if (current) lines.push(current)
            current = word
        }
    }
    if (current) lines.push(current)

    return lines.slice(-Math.max(1, maxLines)).join("\n")
}

// ============================================================================
// LIGHTWEIGHT OFFLINE BILINGUAL (EN + ID) AI SCRIPTURE DETECTOR / LISTENER
// Zero cloud/LLM dependencies, pre-compiled single-pass regex (< 0.1ms parse).
// ============================================================================

export interface DetectedScriptureRef {
    bookNumber: number // 1..66 canonical book number
    bookName: string // Canonical English name (e.g. "John", "1 Corinthians")
    bookNameId: string // Canonical Indonesian TB name (e.g. "Yohanes", "1 Korintus")
    matchedBook: string // Raw matched book token from transcript
    chapter: number
    startVerse: number
    endVerse?: number
    referenceKey: string // Canonical dedup key e.g. "43:3:16" or "46:13:4-7"
    referenceLabel: string // Language-matched label e.g. "John 3:16" or "Yohanes 3:16"
    language: "en" | "id"
    rawMatch: string
    confidence: number // 0..100
}

export interface ResolvedScriptureVerse {
    bibleId: string
    bibleName: string
    referenceLabel: string
    text: string
    bookNumber: number
    chapter: number
    startVerse: number
    endVerse?: number
}

export type ScriptureListenerMode = "suggest" | "auto_message"

export interface ScriptureListenerState {
    enabled: boolean
    mode: ScriptureListenerMode
    cooldownMs: number
    lastRefKey: string
    lastTriggeredAt: number
    preferredBibleId: string
}

export const DEFAULT_SCRIPTURE_LISTENER_STATE: ScriptureListenerState = {
    enabled: false,
    mode: "suggest",
    cooldownMs: 4000,
    lastRefKey: "",
    lastTriggeredAt: 0,
    preferredBibleId: ""
}

interface CanonicalBibleBookDef {
    number: number
    nameEn: string
    nameId: string
    aliasesEn: string[]
    aliasesId: string[]
}

/**
 * All 66 canonical Protestant Bible books (1..66) with English + Indonesian TB names
 * and false-positive-safe abbreviations (omitting ambiguous common words like "is", "am", "dan", "pro").
 */
export const CANONICAL_BIBLE_BOOKS: readonly CanonicalBibleBookDef[] = [
    { number: 1, nameEn: "Genesis", nameId: "Kejadian", aliasesEn: ["genesis", "gen", "gn"], aliasesId: ["kejadian", "kej"] },
    { number: 2, nameEn: "Exodus", nameId: "Keluaran", aliasesEn: ["exodus", "exod", "exo"], aliasesId: ["keluaran", "kel"] },
    { number: 3, nameEn: "Leviticus", nameId: "Imamat", aliasesEn: ["leviticus", "lev", "lv"], aliasesId: ["imamat", "ima"] },
    { number: 4, nameEn: "Numbers", nameId: "Bilangan", aliasesEn: ["numbers", "num"], aliasesId: ["bilangan", "bil"] },
    { number: 5, nameEn: "Deuteronomy", nameId: "Ulangan", aliasesEn: ["deuteronomy", "deut", "deu", "dt"], aliasesId: ["ulangan", "ula", "ul"] },
    { number: 6, nameEn: "Joshua", nameId: "Yosua", aliasesEn: ["joshua", "josh", "jos", "jsh"], aliasesId: ["yosua", "yos"] },
    { number: 7, nameEn: "Judges", nameId: "Hakim-hakim", aliasesEn: ["judges", "judg", "jdg", "jgs"], aliasesId: ["hakim-hakim", "hakim hakim", "hakim", "hak"] },
    { number: 8, nameEn: "Ruth", nameId: "Rut", aliasesEn: ["ruth", "rth"], aliasesId: ["rut"] },
    { number: 9, nameEn: "1 Samuel", nameId: "1 Samuel", aliasesEn: ["1 samuel", "1 sam", "1 sa", "1sm", "first samuel", "1st samuel", "i samuel"], aliasesId: ["1 samuel", "1 sam", "satu samuel"] },
    { number: 10, nameEn: "2 Samuel", nameId: "2 Samuel", aliasesEn: ["2 samuel", "2 sam", "2 sa", "2sm", "second samuel", "2nd samuel", "ii samuel"], aliasesId: ["2 samuel", "2 sam", "dua samuel"] },
    { number: 11, nameEn: "1 Kings", nameId: "1 Raja-raja", aliasesEn: ["1 kings", "1 king", "1 kgs", "1 ki", "first kings", "1st kings", "i kings"], aliasesId: ["1 raja-raja", "1 raja raja", "1 raja", "1 raj", "satu raja-raja", "satu raja raja", "satu raja"] },
    { number: 12, nameEn: "2 Kings", nameId: "2 Raja-raja", aliasesEn: ["2 kings", "2 king", "2 kgs", "2 ki", "second kings", "2nd kings", "ii kings"], aliasesId: ["2 raja-raja", "2 raja raja", "2 raja", "2 raj", "dua raja-raja", "dua raja raja", "dua raja"] },
    { number: 13, nameEn: "1 Chronicles", nameId: "1 Tawarikh", aliasesEn: ["1 chronicles", "1 chronicle", "1 chron", "1 chr", "1 ch", "first chronicles", "1st chronicles", "i chronicles"], aliasesId: ["1 tawarikh", "1 taw", "satu tawarikh"] },
    { number: 14, nameEn: "2 Chronicles", nameId: "2 Tawarikh", aliasesEn: ["2 chronicles", "2 chronicle", "2 chron", "2 chr", "2 ch", "second chronicles", "2nd chronicles", "ii chronicles"], aliasesId: ["2 tawarikh", "2 taw", "dua tawarikh"] },
    { number: 15, nameEn: "Ezra", nameId: "Ezra", aliasesEn: ["ezra", "ezr"], aliasesId: ["ezra", "ezr"] },
    { number: 16, nameEn: "Nehemiah", nameId: "Nehemia", aliasesEn: ["nehemiah", "neh"], aliasesId: ["nehemia", "neh"] },
    { number: 17, nameEn: "Esther", nameId: "Ester", aliasesEn: ["esther", "esth", "est"], aliasesId: ["ester", "est"] },
    { number: 18, nameEn: "Job", nameId: "Ayub", aliasesEn: ["job"], aliasesId: ["ayub", "ayb"] },
    { number: 19, nameEn: "Psalms", nameId: "Mazmur", aliasesEn: ["psalms", "psalm", "psa", "psm", "pss", "ps"], aliasesId: ["mazmur", "mzm", "maz", "mzr"] },
    { number: 20, nameEn: "Proverbs", nameId: "Amsal", aliasesEn: ["proverbs", "proverb", "prov", "prv"], aliasesId: ["amsal", "ams"] },
    { number: 21, nameEn: "Ecclesiastes", nameId: "Pengkhotbah", aliasesEn: ["ecclesiastes", "eccl", "ecc", "qoh"], aliasesId: ["pengkhotbah", "pengkotbah", "pkh"] },
    { number: 22, nameEn: "Song of Solomon", nameId: "Kidung Agung", aliasesEn: ["song of solomon", "song of songs", "canticles", "cant", "sos", "sng"], aliasesId: ["kidung agung", "kidung", "kid"] },
    { number: 23, nameEn: "Isaiah", nameId: "Yesaya", aliasesEn: ["isaiah", "isa"], aliasesId: ["yesaya", "yes"] },
    { number: 24, nameEn: "Jeremiah", nameId: "Yeremia", aliasesEn: ["jeremiah", "jer"], aliasesId: ["yeremia", "yer"] },
    { number: 25, nameEn: "Lamentations", nameId: "Ratapan", aliasesEn: ["lamentations", "lamentation", "lam"], aliasesId: ["ratapan", "rat"] },
    { number: 26, nameEn: "Ezekiel", nameId: "Yehezkiel", aliasesEn: ["ezekiel", "ezek", "eze", "ezk"], aliasesId: ["yehezkiel", "yeh"] },
    { number: 27, nameEn: "Daniel", nameId: "Daniel", aliasesEn: ["daniel"], aliasesId: ["daniel"] },
    { number: 28, nameEn: "Hosea", nameId: "Hosea", aliasesEn: ["hosea", "hos"], aliasesId: ["hosea", "hos"] },
    { number: 29, nameEn: "Joel", nameId: "Yoel", aliasesEn: ["joel", "joe"], aliasesId: ["yoel", "yoe"] },
    { number: 30, nameEn: "Amos", nameId: "Amos", aliasesEn: ["amos", "amo"], aliasesId: ["amos", "amo"] },
    { number: 31, nameEn: "Obadiah", nameId: "Obaja", aliasesEn: ["obadiah", "obad", "oba"], aliasesId: ["obaja", "oba"] },
    { number: 32, nameEn: "Jonah", nameId: "Yunus", aliasesEn: ["jonah", "jon", "jnh"], aliasesId: ["yunus", "yun"] },
    { number: 33, nameEn: "Micah", nameId: "Mikha", aliasesEn: ["micah", "mic"], aliasesId: ["mikha", "mik"] },
    { number: 34, nameEn: "Nahum", nameId: "Nahum", aliasesEn: ["nahum", "nah"], aliasesId: ["nahum", "nah"] },
    { number: 35, nameEn: "Habakkuk", nameId: "Habakuk", aliasesEn: ["habakkuk", "hab"], aliasesId: ["habakuk", "hab"] },
    { number: 36, nameEn: "Zephaniah", nameId: "Zefanya", aliasesEn: ["zephaniah", "zeph", "zep"], aliasesId: ["zefanya", "zef"] },
    { number: 37, nameEn: "Haggai", nameId: "Hagai", aliasesEn: ["haggai", "hag"], aliasesId: ["hagai", "hag"] },
    { number: 38, nameEn: "Zechariah", nameId: "Zakharia", aliasesEn: ["zechariah", "zech", "zec"], aliasesId: ["zakharia", "zak"] },
    { number: 39, nameEn: "Malachi", nameId: "Maleakhi", aliasesEn: ["malachi", "mal"], aliasesId: ["maleakhi", "mal"] },
    { number: 40, nameEn: "Matthew", nameId: "Matius", aliasesEn: ["matthew", "matt", "mat", "mt"], aliasesId: ["matius", "mat"] },
    { number: 41, nameEn: "Mark", nameId: "Markus", aliasesEn: ["mark", "mrk", "mk"], aliasesId: ["markus", "mrk"] },
    { number: 42, nameEn: "Luke", nameId: "Lukas", aliasesEn: ["luke", "luk", "lk"], aliasesId: ["lukas", "luk"] },
    { number: 43, nameEn: "John", nameId: "Yohanes", aliasesEn: ["john", "jhn", "jn"], aliasesId: ["yohanes", "yoh"] },
    { number: 44, nameEn: "Acts", nameId: "Kisah Para Rasul", aliasesEn: ["acts of the apostles", "acts"], aliasesId: ["kisah para rasul", "kisah rasul", "kisah", "kis"] },
    { number: 45, nameEn: "Romans", nameId: "Roma", aliasesEn: ["romans", "roman", "rom", "rm"], aliasesId: ["roma", "rom", "rm"] },
    { number: 46, nameEn: "1 Corinthians", nameId: "1 Korintus", aliasesEn: ["1 corinthians", "1 corinthian", "1 cor", "1 co", "first corinthians", "1st corinthians", "i corinthians"], aliasesId: ["1 korintus", "1 kor", "satu korintus"] },
    { number: 47, nameEn: "2 Corinthians", nameId: "2 Korintus", aliasesEn: ["2 corinthians", "2 corinthian", "2 cor", "2 co", "second corinthians", "2nd corinthians", "ii corinthians"], aliasesId: ["2 korintus", "2 kor", "dua korintus"] },
    { number: 48, nameEn: "Galatians", nameId: "Galatia", aliasesEn: ["galatians", "galatian", "gal"], aliasesId: ["galatia", "gal"] },
    { number: 49, nameEn: "Ephesians", nameId: "Efesus", aliasesEn: ["ephesians", "ephesian", "eph"], aliasesId: ["efesus", "efe", "ef"] },
    { number: 50, nameEn: "Philippians", nameId: "Filipi", aliasesEn: ["philippians", "philippian", "phil", "php"], aliasesId: ["filipi", "flp", "fil"] },
    { number: 51, nameEn: "Colossians", nameId: "Kolose", aliasesEn: ["colossians", "colossian", "col"], aliasesId: ["kolose", "kol"] },
    { number: 52, nameEn: "1 Thessalonians", nameId: "1 Tesalonika", aliasesEn: ["1 thessalonians", "1 thessalonian", "1 thess", "1 thes", "1 th", "first thessalonians", "1st thessalonians", "i thessalonians"], aliasesId: ["1 tesalonika", "1 tes", "satu tesalonika"] },
    { number: 53, nameEn: "2 Thessalonians", nameId: "2 Tesalonika", aliasesEn: ["2 thessalonians", "2 thessalonian", "2 thess", "2 thes", "2 th", "second thessalonians", "2nd thessalonians", "ii thessalonians"], aliasesId: ["2 tesalonika", "2 tes", "dua tesalonika"] },
    { number: 54, nameEn: "1 Timothy", nameId: "1 Timotius", aliasesEn: ["1 timothy", "1 tim", "1 ti", "first timothy", "1st timothy", "i timothy"], aliasesId: ["1 timotius", "1 tim", "satu timotius"] },
    { number: 55, nameEn: "2 Timothy", nameId: "2 Timotius", aliasesEn: ["2 timothy", "2 tim", "2 ti", "second timothy", "2nd timothy", "ii timothy"], aliasesId: ["2 timotius", "2 tim", "dua timotius"] },
    { number: 56, nameEn: "Titus", nameId: "Titus", aliasesEn: ["titus", "tit"], aliasesId: ["titus", "tit"] },
    { number: 57, nameEn: "Philemon", nameId: "Filemon", aliasesEn: ["philemon", "philem", "phm"], aliasesId: ["filemon", "flm"] },
    { number: 58, nameEn: "Hebrews", nameId: "Ibrani", aliasesEn: ["hebrews", "hebrew", "heb"], aliasesId: ["ibrani", "ibr"] },
    { number: 59, nameEn: "James", nameId: "Yakobus", aliasesEn: ["james", "jas"], aliasesId: ["yakobus", "yak"] },
    { number: 60, nameEn: "1 Peter", nameId: "1 Petrus", aliasesEn: ["1 peter", "1 pet", "1 pe", "1 pt", "first peter", "1st peter", "i peter"], aliasesId: ["1 petrus", "1 pet", "1 ptr", "satu petrus"] },
    { number: 61, nameEn: "2 Peter", nameId: "2 Petrus", aliasesEn: ["2 peter", "2 pet", "2 pe", "2 pt", "second peter", "2nd peter", "ii peter"], aliasesId: ["2 petrus", "2 pet", "2 ptr", "dua petrus"] },
    { number: 62, nameEn: "1 John", nameId: "1 Yohanes", aliasesEn: ["1 john", "1 jhn", "1 jn", "first john", "1st john", "i john"], aliasesId: ["1 yohanes", "1 yoh", "satu yohanes"] },
    { number: 63, nameEn: "2 John", nameId: "2 Yohanes", aliasesEn: ["2 john", "2 jhn", "2 jn", "second john", "2nd john", "ii john"], aliasesId: ["2 yohanes", "2 yoh", "dua yohanes"] },
    { number: 64, nameEn: "3 John", nameId: "3 Yohanes", aliasesEn: ["3 john", "3 jhn", "3 jn", "third john", "3rd john", "iii john"], aliasesId: ["3 yohanes", "3 yoh", "tiga yohanes"] },
    { number: 65, nameEn: "Jude", nameId: "Yudas", aliasesEn: ["jude", "jud"], aliasesId: ["yudas", "yud"] },
    { number: 66, nameEn: "Revelation", nameId: "Wahyu", aliasesEn: ["revelation", "revelations", "rev"], aliasesId: ["wahyu", "why", "wah"] }
]

interface BookAliasLookupEntry {
    book: CanonicalBibleBookDef
    isEn: boolean
    isId: boolean
}

function normalizeBookToken(raw: string): string {
    return raw
        .toLowerCase()
        .replace(/\./g, "")
        .replace(/[-–—]+/g, " ")
        .replace(/^([123])(?=[a-z])/i, "$1 ")
        .replace(/\s+/g, " ")
        .trim()
}

function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

interface CompiledScriptureMatcher {
    aliasMap: Map<string, BookAliasLookupEntry>
    regexSource: string
}

let compiledScriptureMatcher: CompiledScriptureMatcher | null = null

function getCompiledScriptureMatcher(): CompiledScriptureMatcher {
    if (compiledScriptureMatcher) return compiledScriptureMatcher

    const aliasMap = new Map<string, BookAliasLookupEntry>()
    const rawAliases = new Set<string>()

    for (const book of CANONICAL_BIBLE_BOOKS) {
        for (const alias of book.aliasesEn) {
            const key = normalizeBookToken(alias)
            rawAliases.add(alias)
            const prev = aliasMap.get(key)
            if (prev) prev.isEn = true
            else aliasMap.set(key, { book, isEn: true, isId: false })
        }
        for (const alias of book.aliasesId) {
            const key = normalizeBookToken(alias)
            rawAliases.add(alias)
            const prev = aliasMap.get(key)
            if (prev) prev.isId = true
            else aliasMap.set(key, { book, isEn: false, isId: true })
        }
    }

    // Longest-first ordering ensures "1 John", "1 Korintus", "Song of Solomon", "Kisah Para Rasul" match before shorter substrings
    const sortedPatterns = Array.from(rawAliases)
        .sort((a, b) => b.length - a.length)
        .map((alias) => {
            const escaped = escapeRegExp(alias)
            // Allow optional space between leading book number ("1", "2", "3") and book name, and flexible spaces/hyphens
            return escaped
                .replace(/^([123])\\ /, "$1\\s*")
                .replace(/^([123]) /, "$1\\s*")
                .replace(/\\-/g, "[-\\s]+")
                .replace(/-/g, "[-\\s]+")
                .replace(/\s+/g, "\\s+")
        })

    const bookAlternation = sortedPatterns.join("|")
    const rangeConnector = "(?:[-–—]|to|through|thru|sampai(?:\\s+dengan)?|hingga|s\\/d|sd)"
    const chapterKw = "(?:chapter|chap|ch|pasal|psl|bab)\\.?\\s+"
    const ordinalPrefix = "(?:(?:yang\\s+)?ke[-\\s]?)?"
    const verseKw = "(?:verses?|ayat)\\.?\\s*"

    // Branch 1: numeric colon form e.g. "John 3:16", "1 Korintus 13:4-7", "Yohanes pasal 3:16"
    const numericBranch = `(?:${chapterKw})?${ordinalPrefix}(\\d{1,3})\\s*:\\s*(\\d{1,3})(?:\\s*${rangeConnector}\\s*(?:${verseKw})?(\\d{1,3}))?`
    // Branch 2: natural spoken form requiring verse/ayat keyword e.g. "John chapter 3 verse 16", "Mazmur 23 ayat 1 sampai 4"
    const spokenBranch = `(?:${chapterKw})?${ordinalPrefix}(\\d{1,3})\\s*,?\\s*${verseKw}${ordinalPrefix}(\\d{1,3})(?:\\s*${rangeConnector}\\s*(?:${verseKw}${ordinalPrefix})?(\\d{1,3}))?`

    const regexSource = `(?<![\\p{L}\\p{N}])(${bookAlternation})\\.?\\s+(?:${numericBranch}|${spokenBranch})(?![\\p{L}\\p{N}])`

    compiledScriptureMatcher = { aliasMap, regexSource }
    return compiledScriptureMatcher
}

const INDONESIAN_CITATION_HINT = /\b(?:pasal|psl|bab|ayat|sampai|hingga|satu|dua|tiga)\b/i

/**
 * Detect English and Indonesian Bible scripture citations in spoken or written text.
 * Supports numeric ("John 3:16", "1 Korintus 13:4-7") and spoken STT forms
 * ("Yohanes pasal 3 ayat 16", "Mazmur 23 ayat 1 sampai 4", "John chapter 3 verse 16").
 * Runs 100% offline in sub-millisecond time with zero cloud/LLM dependency.
 */
export function detectScriptureReferences(transcript: string): DetectedScriptureRef[] {
    if (!transcript || transcript.length < 4) return []
    // Fast-path exit: no digits means no numeric chapter/verse reference can exist
    if (!/\d/.test(transcript)) return []

    const { aliasMap, regexSource } = getCompiledScriptureMatcher()
    const regex = new RegExp(regexSource, "giu")

    const results: DetectedScriptureRef[] = []
    const seenKeys = new Set<string>()

    let match: RegExpExecArray | null
    while ((match = regex.exec(transcript)) !== null) {
        const rawMatch = match[0].trim()
        const matchedBook = (match[1] || "").trim()
        const normalizedBook = normalizeBookToken(matchedBook)
        const entry = aliasMap.get(normalizedBook)
        if (!entry) continue

        const isColonForm = match[2] !== undefined
        const chapter = parseInt(isColonForm ? match[2] : match[5], 10)
        const startVerse = parseInt(isColonForm ? match[3] : match[6], 10)
        const rawEndVerse = isColonForm ? match[4] : match[7]

        // Validate canonical Bible bounds (max 150 chapters in Psalms, max 176 verses in Psalm 119)
        if (!Number.isFinite(chapter) || chapter < 1 || chapter > 150) continue
        if (!Number.isFinite(startVerse) || startVerse < 1 || startVerse > 176) continue

        let endVerse: number | undefined
        if (rawEndVerse) {
            const parsedEnd = parseInt(rawEndVerse, 10)
            if (Number.isFinite(parsedEnd) && parsedEnd > startVerse && parsedEnd <= 176) {
                endVerse = parsedEnd
            }
        }

        const referenceKey = endVerse
            ? `${entry.book.number}:${chapter}:${startVerse}-${endVerse}`
            : `${entry.book.number}:${chapter}:${startVerse}`

        if (seenKeys.has(referenceKey)) continue
        seenKeys.add(referenceKey)

        const hasIndonesianCue = INDONESIAN_CITATION_HINT.test(rawMatch)
        const language: "en" | "id" = hasIndonesianCue || (entry.isId && !entry.isEn) ? "id" : "en"
        const displayBook = language === "id" ? entry.book.nameId : entry.book.nameEn
        const referenceLabel = endVerse
            ? `${displayBook} ${chapter}:${startVerse}-${endVerse}`
            : `${displayBook} ${chapter}:${startVerse}`

        results.push({
            bookNumber: entry.book.number,
            bookName: entry.book.nameEn,
            bookNameId: entry.book.nameId,
            matchedBook,
            chapter,
            startVerse,
            endVerse,
            referenceKey,
            referenceLabel,
            language,
            rawMatch,
            confidence: isColonForm ? 98 : 94
        })
    }

    return results
}

function cleanVerseText(raw: string): string {
    return (raw || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
}

/**
 * Resolve a detected scripture reference against FreeShow's loaded `$scripturesCache`.
 * Handles both numeric `book.number` (1..66) and name fallbacks without ever throwing
 * on missing, empty, or malformed Bible entries.
 */
export function resolveVerseFromScripturesCache(
    ref: DetectedScriptureRef | null | undefined,
    scripturesCache: Record<string, any> | null | undefined,
    preferredBibleId?: string
): ResolvedScriptureVerse | null {
    if (!ref || !scripturesCache || typeof scripturesCache !== "object") return null

    const allBibleIds = Object.keys(scripturesCache)
    if (!allBibleIds.length) return null

    const orderedIds = preferredBibleId && scripturesCache[preferredBibleId]
        ? [preferredBibleId, ...allBibleIds.filter((id) => id !== preferredBibleId)]
        : allBibleIds

    const targetEn = normalizeBookToken(ref.bookName)
    const targetId = normalizeBookToken(ref.bookNameId)

    for (const bibleId of orderedIds) {
        const bible = scripturesCache[bibleId]
        if (!bible || !Array.isArray(bible.books)) continue

        const book =
            bible.books.find((b: any) => b && Number(b.number) === ref.bookNumber) ||
            bible.books.find((b: any) => {
                if (!b) return false
                const candidate = normalizeBookToken(String(b.customName || b.name || ""))
                return candidate === targetEn || candidate === targetId
            })
        if (!book || !Array.isArray(book.chapters)) continue

        const chapter = book.chapters.find((c: any) => c && Number(c.number) === ref.chapter)
        if (!chapter || !Array.isArray(chapter.verses)) continue

        const endVerse = ref.endVerse && ref.endVerse > ref.startVerse ? ref.endVerse : ref.startVerse
        const matchingVerses = chapter.verses
            .filter((v: any) => {
                if (!v) return false
                const num = Number(v.number)
                return Number.isFinite(num) && num >= ref.startVerse && num <= endVerse
            })
            .sort((a: any, b: any) => Number(a.number) - Number(b.number))

        if (!matchingVerses.length) continue

        const formattedText =
            matchingVerses.length === 1
                ? cleanVerseText(String(matchingVerses[0].text ?? matchingVerses[0].value ?? ""))
                : matchingVerses
                      .map((v: any) => {
                          const txt = cleanVerseText(String(v.text ?? v.value ?? ""))
                          return txt ? `${Number(v.number)} ${txt}` : ""
                      })
                      .filter(Boolean)
                      .join(" ")

        if (!formattedText) continue

        const displayBook = String(book.customName || book.name || (ref.language === "id" ? ref.bookNameId : ref.bookName)).trim()
        const resolvedEnd = ref.endVerse && matchingVerses.length > 1 ? Number(matchingVerses[matchingVerses.length - 1].number) : ref.endVerse
        const referenceLabel = resolvedEnd && resolvedEnd > ref.startVerse
            ? `${displayBook} ${ref.chapter}:${ref.startVerse}-${resolvedEnd}`
            : `${displayBook} ${ref.chapter}:${ref.startVerse}`

        return {
            bibleId,
            bibleName: String(bible.name || bibleId),
            referenceLabel,
            text: formattedText,
            bookNumber: ref.bookNumber,
            chapter: ref.chapter,
            startVerse: ref.startVerse,
            endVerse: resolvedEnd
        }
    }

    return null
}

/**
 * Deduplication & cooldown guard for rolling STT transcripts so a live sermon stream
 * never spams duplicate scripture triggers.
 * - Different scripture reference -> triggers immediately.
 * - Same scripture reference -> suppressed until `cooldownMs` has elapsed.
 */
export function shouldTriggerScriptureDetection(
    refKey: string,
    lastKey: string,
    lastTriggeredAt: number,
    now = Date.now(),
    cooldownMs = 4000
): boolean {
    if (!refKey) return false
    if (!lastKey || refKey !== lastKey) return true
    const safeCooldown = Math.max(0, Number.isFinite(cooldownMs) ? cooldownMs : 0)
    return now - lastTriggeredAt >= safeCooldown
}
