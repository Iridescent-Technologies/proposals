#!/usr/bin/env node
//
// Check anything written AS Juliette against her voice rules.
//
//   node scripts/voice-check.mjs               # check, exit 1 on an error
//   node scripts/voice-check.mjs --warn        # report but never fail
//   node scripts/voice-check.mjs --root ../x   # check a different repo
//
// WHY THIS EXISTS. The voice guide (docs/JULIETTE-VOICE.md) is a document, and
// documents get skimmed. The rules that matter most are mechanical, so they can
// be enforced rather than remembered.
//
// THE ONE THAT MATTERS MOST IS SENTENCE LENGTH. Juliette is dyslexic. Short
// sentences are not a style preference, they are so she can read her own work
// back. A beautiful paragraph she cannot get through has failed, however
// accurate it is. That is why length is an ERROR here and not a suggestion.
//
// Errors block. Warnings are judgement calls that a human should look at but
// which are sometimes right.
//
// ---------------------------------------------------------------------------
// TWO TIERS, AND WHY THE SPLIT IS NOT OPTIONAL
// ---------------------------------------------------------------------------
//
// The voice guide opens by saying it is for "emails, the Friday Diary, LinkedIn
// posts, letters, replies. Not for Zavmo product copy." That line is load
// bearing, and this file used to sidestep it by only ever looking at the diary.
//
// Pointing the whole rule set at everything would be worse than checking
// nothing, because the sentence rules would fail work that is correct. An
// assessment criterion like "Evaluate the risks the recommendation carries for
// the department, and what would be done about each" is sixteen words and every
// one of them is doing a job. Shortening it to satisfy a linter would damage a
// regulated qualification to make a number go down.
//
// So:
//
//   tier "hard"      the mechanical bans only. Em dashes, AI lexicon, American
//                    spellings, emoji. True of anything with her name near it,
//                    including specifications, proposals and product copy.
//
//   tier "juliette"  the bans PLUS sentence length, average length and
//                    exclamations. Only where she is speaking as herself.
//
//   tier "email"     everything in "juliette" PLUS the shape of an email. Only
//                    for one-to-one mail she sends. See the block below for why
//                    these four are errors rather than warnings.
//
// Targets come from voice-targets.json in the repo being checked, so one script
// serves several repos without knowing anything about them. If that file is
// absent the defaults below apply, which keeps this repo behaving as it did.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const WARN_ONLY = process.argv.includes('--warn');

const rootFlag = process.argv.indexOf('--root');
const ROOT = rootFlag !== -1 ? process.argv[rootFlag + 1] : '.';

// The field notes are deliberately NOT included, because those are evergreen
// essays with a different register.
const DEFAULT_TARGETS = [
  { dir: 'src/content/friday-diary', tier: 'juliette', match: '\\.mdx?$' },
];

function loadTargets() {
  const file = join(ROOT, 'voice-targets.json');
  if (!existsSync(file)) return DEFAULT_TARGETS;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(parsed.targets)) throw new Error('needs a "targets" array');
    return parsed.targets;
  } catch (err) {
    // Loud rather than silent. A malformed config that quietly fell back to the
    // defaults would stop checking the very files it was added to cover.
    console.error(`voice-check: cannot read voice-targets.json - ${err.message}`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

// Hard bans, from the Zavmo tone guide and shared with Juliette's own voice.
// The em dash is first because it is the single most reliable tell that a line
// was generated rather than written.
const BANNED = [
  { re: /—/g, msg: 'em dash. Two sentences trying to be one. Split it.' },
  { re: /\b(delve|delving)\b/gi, msg: 'AI lexicon: "delve"' },
  { re: /\b(crucial|pivotal)\b/gi, msg: 'AI lexicon: use "important", or say why it matters' },
  { re: /\b(landscape|realm|tapestry)\b/gi, msg: 'AI lexicon: metaphor doing no work' },
  { re: /\b(multifaceted|nuanced|robust|holistic|seamless|cutting-edge)\b/gi, msg: 'AI lexicon' },
  { re: /\b(leverage|foster|streamline)\b/gi, msg: 'AI lexicon: say "use", "build", "simplify"' },
  { re: /\bempower\b/gi, msg: 'AI lexicon: say what actually changes for the person' },
  // "navigate to the root" is a real instruction about moving around a
  // filesystem, and banning it would fail correct technical writing. The lexicon
  // sense is the metaphor: navigating a merger, a landscape, complexity.
  { re: /\bnavigat(?:e|ing|es|ed)\b(?! to\b)/gi, msg: 'AI lexicon: say what they are actually dealing with' },
  { re: /\bunlock(ing|s|ed)?\b/gi, msg: 'AI lexicon: say what becomes possible' },
  { re: /\bcomprehensive\b/gi, msg: 'AI lexicon: say what it covers' },
  { re: /it'?s important to note/gi, msg: 'If it is important, just say it' },
  // CLAIMING TO BE HONEST. Her rule, and the one she gives most often: "the word
  // honest makes it seem not honest, only people who are not honest talk about
  // being honest." Her note adding it here, September 2026: "overly honest
  // sounds completely fake."
  //
  // These match the SPEAKER CLAIM only, never the adverb of manner. "Judge it
  // honestly afterwards", "report what's true, framed honestly" and "read each
  // one honestly" are all correct writing and all stay legal. What is banned is
  // a writer stopping to certify themselves before saying the thing.
  { re: /\b(?:to be|i want to be|i'?d like to be|let me be|i'?ll be|i will be|i have to be|we have to be|if i'?m|if i am|if we'?re)\s+(?:completely |totally |perfectly |entirely |brutally |really |quite |fully )?honest\b/gi, msg: 'never claim to be honest. Say the thing instead.' },
  { re: /\bin all honesty\b/gi, msg: 'never claim to be honest. Say the thing instead.' },
  { re: /\b(?:to be|i have to be|we have to be|let me be|i'?ll be|i will be)\s+straight with you\b/gi, msg: 'never claim to be honest. Say the thing instead.' },
  { re: /\bthe honest truth\b/gi, msg: 'never claim to be honest. Say the thing instead.' },
  // The hedge form only, at the start of a sentence or as a one-word aside.
  // "Honestly, I think" is the tell. "answered honestly" is not.
  { re: /(?:^|[.!?]\s+|["\u201c]\s*)honestly[,?]/gim, msg: 'never claim to be honest. Say the thing instead.' },
  // "MY ASK". Her instruction, 31 December 2026, after a draft to a colleague
  // opened its request that way: "i never ever want to see those words again".
  // A hard ban, unlike "the ask" below, which stays a warning because it is
  // shorthand in code comments. Nobody writes "my ask" in a comment.
  { re: /\bmy\s+asks?\b/gi, msg: 'never "my ask". Use the verb: "I am asking", or to one person, "Can you".' },
  { re: /\b(recognize|organiz(e|ed|ation)|color|behavior|analyze)\b/gi, msg: 'American spelling. British English throughout.' },
  { re: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, msg: 'emoji. Fine in chat, not in published writing.' },
];

// Real judgement calls. Flagged, never blocking.
const WARNINGS = [
  { re: /\b(unleash|revolution)\w*/gi, msg: 'allowed when she says it in the first person about her own mission, never as a slogan or a headline' },
  { re: /\b(competency|pedagogy|triangulation|cognitive profile)\b/gi, msg: 'L&D jargon: fine for an L&D audience, not for anyone else' },
  { re: /\b(paradigm shift|thought leadership|best.in.class)\b/gi, msg: 'corporate filler' },
  // "THE ASK" as a noun. Her instruction, September 2026: "that is AI speak as
  // well, and I see it too much everywhere." A warning and not an error for two
  // reasons. It is engineering shorthand in code comments right across the
  // estate, where it is fine and nobody reads it. And "a big ask" is ordinary
  // English, which this does not match anyway.
  { re: /\b(?:the|my|our|your|their|one)\s+asks?\b/gi, msg: '"the ask": say what is wanted, or use the verb' },
  // SELF-NARRATION. A sentence about her own state of mind standing in front of
  // the thing she actually wants to say. Her correction on a LinkedIn draft,
  // September 2026: "a human would say 'and here is the tough part', it's
  // shorter, punchier, and it does not bring personal emotion into it."
  //
  // A warning and not an error, because the neighbouring move is the voice at
  // its best. "I looked at the number and felt sick" is content: the feeling is
  // the point of the sentence. "Here is the part I find harder to look at" is
  // throat-clearing wearing a feeling. No regex can tell those apart, so this
  // flags the shapes she has actually rejected and leaves the call to a person.
  { re: /\b(?:here|this) is the (?:part|bit) (?:I|that I)\b/gi, msg: 'self-narration: "and here is the tough part", then move' },
  { re: /\bthe (?:part|bit) (?:I|that I) find\b/gi, msg: 'self-narration: cut it and say the thing' },
  { re: /\bwhat I keep coming back to\b/gi, msg: 'self-narration: cut it and say the thing' },
  { re: /\bI (?:will|'ll) say (?:this |it )?plainly\b/gi, msg: 'self-narration: then say it plainly' },
];

// The ten-year-old rule, in numbers. Derived from what she actually writes when
// it reads right, not picked arbitrarily. Tier "juliette" only.
const MAX_SENTENCE_WORDS = 34;   // one long sentence is fine, a 40-word one is not
const MAX_AVERAGE_WORDS = 14;    // her entries land around 10-11
const MAX_EXCLAMATIONS = 3;      // she uses them, sparingly

// ---------------------------------------------------------------------------
// THE SHAPE OF AN EMAIL
// ---------------------------------------------------------------------------
//
// From the guide's section "The shape of an email, and it applies to all of
// them", which carries her own instruction: *that is the way I communicate, and
// I understand it better as well.*
//
// WHY THESE ARE ERRORS AND NOT WARNINGS. On 7 Sep 2026 all 55 outreach drafts
// passed this checker clean, and all 55 broke every one of these four. The
// checker measured sentence length, and every fault sat above that line. A
// warning would have been read the same way the silence was.
//
// WHY THEY ARE THEIR OWN TIER. Two of them are wrong outside one-to-one mail.
// The guide says the easy exit "belongs in a one-to-one email and reads as wet"
// in a company announcement, and her note on a draft that had it was *you're too
// nice*. So a repo opts in per target, and nothing gets these by default.

// Her openers, from the guide and from mail she actually sent. The rule is
// "open with the person, not the business", and this is the whitelist of moves
// that clear it. Thanking somebody for reading a newsletter does not: that is a
// metric wearing a pleasantry, and it is the business talking.
const HUMAN_OPENERS = /\b(how are you|hope (this|you|things|it)|good to (see|hear|speak)|lovely to (see|meet|hear)|it was (good|great|lovely) to|thanks for your (note|reply|time)|thank you for your (note|reply|time)|congratulations|well done on)/i;

// "Make it easy to say no." She does this instinctively, and the guide is
// explicit that it is respect for the other person's time rather than
// self-deprecation.
const EASY_EXIT = /\b(bin (this|it|if)|easy to (ignore|bin)|ignore (this|it)|no need to (reply|respond)|delete this|say no|not interested|leave it there)/i;

// Exits she has turned down for the question close (2 October 2026). Wet, not upbeat.
const NOT_HER_EXIT = /\b(feel free to bin|bin (this|it)|easy to (ignore|bin)|treat this as easy|delete this)\b/i;

// "Close on a specific next step and a date." A time-bound ask, not a feeling.
const SPECIFIC_ASK = /\b(half an hour|twenty minutes|thirty minutes|fifteen minutes|\d+ ?(?:minutes|mins)|this week|next week|this month|next month|before (the end of )?(january|february|march|april|may|june|july|august|september|october|november|december)|on (monday|tuesday|wednesday|thursday|friday)|w\/c|week commencing)/i;

// The OTHER close, opt-in per target with `"close": "question"` in voice-targets.json.
//
// Added 27 September 2026 for the flywheel's outbound mail, on Juliette's instruction: 39 warm
// emails had gone with no reply, about half ended on half an hour or twenty minutes, and she
// decided every outbound email closes on one easy question the reader can answer in a line.
// That is the opposite of SPECIFIC_ASK, so a target chooses one or the other. The default is
// unchanged: everything not opted in still needs a time-bound ask, as her guide says.
// The THIRD close, opt-in per target with `"close": "ask"` in voice-targets.json.
//
// Added 11 October 2026 for the flywheel's outbound mail, on Juliette's instruction. 175 warm
// emails that closed on a question earned no human reply and no meeting, so the first email now
// makes an offer and asks for fifteen minutes. That reverses the question close for those drafts,
// so a time-bound ask is required again. No easy exit is asked for, and the wet ones are refused:
// "bin this", "ignore this" and "no need to reply" were all in emails nobody answered.
const WET_EXIT = /\b(feel free to bin|bin (this|it)|easy to (ignore|bin)|ignore (this|it)|no need to (reply|respond)|treat this as easy|delete this)\b/i;

const MEETING_ASK = /\b(half an hour|twenty minutes|thirty minutes|fifteen minutes|\d+ ?(?:minutes|mins)|compare notes|a (quick )?call|catch up|grab a coffee|book (a|some) time)\b/i;

// The closes she names as the ones to never write. "Never 'let me know your
// thoughts'."
// The length ceiling, and it is the rule she actually asked for. Her complaint on
// 7 Sep 2026 was that the outreach mail "seems a bit wordy", and she was right:
// the 58 drafts averaged 228 words. The guide's own test is "could you cut a
// third of the words and lose nothing? Then it is not finished." A third off 228
// is 152. After that pass the drafts average 161 and the longest is 182, so 185
// is the ceiling that band sits under rather than a number picked from the air.
//
// Counted from "Subject:" to the sign-off, so the frontmatter and the send-time
// footer comment are not charged to the writing.
const MAX_EMAIL_WORDS = 185;

const VAGUE_CLOSE = /\b(let me know your thoughts|would welcome the conversation|welcome your thoughts|keen to hear your thoughts|how are you thinking about|interested in your (view|perspective)|explore synergies|touch base|circle back|any thoughts\??)/i;

// ---------------------------------------------------------------------------

// schema.org vocabulary is a fixed identifier, not a spelling choice.
// '@type': 'Organization' is spelled that way by Google, and "correcting" it to
// Organisation breaks the structured data. Applied to BOTH readings below: the
// prose body AND the raw frontmatter, because an .astro file's `---` fence is
// JavaScript rather than prose and that is where the JSON-LD lives.
const SCHEMA_VOCAB = /['"]@(type|context)['"]\s*:\s*['"][^'"]*['"]/g;

// ---------------------------------------------------------------------------
// SCRIPTS
// ---------------------------------------------------------------------------
//
// A .js file is not a document, and the rest of this file assumes documents.
// Pointing prose() at one would measure class names, log lines and selectors as
// English. So scripts are not stripped down to prose. The prose is pulled OUT
// of them.
//
// WHY THIS EXISTS. tracker.js writes a large share of the language Juliette
// actually reads on her board: every empty state, every count, every briefing
// sentence. None of it appears in any built page, because it is composed at
// runtime, so checking dist/**/*.html proves nothing about it. Two em dashes
// sat on that board while the site verified clean.
//
// WHAT COUNTS AS PROSE HERE. Only two things:
//
//   1. A string literal in a position that reaches a person.
//   2. The STATIC parts of a template literal in one of those positions.
//
// Everything else is data. `text: label` is a variable and carries whatever the
// board holds; the authored English is the bit around it. That distinction is
// the whole design: in `${m.ref}: ${m.from} to ${m.to} — ` the interpolations
// are data and ": ", " to " and " — " are the writing. That em dash is exactly
// what used to be invisible.

// Where a string becomes something a person reads. Property names rather than a
// hardcoded `el(...)`, so this keeps working if the DOM helper is renamed.
// \b matters: it stops `context:` matching `text:` and `subtitle:` matching
// `title:`.
const SCRIPT_SINKS = [
  /\btext\s*:\s*/,                  // el(tag, { text: ... }), the main one
  /\.textContent\s*=\s*/,
  /\.innerHTML\s*=\s*/,
  /\btitle\s*:\s*/,                 // hover titles on chips and buttons
  /\bplaceholder\s*:\s*/,
  /['"]aria-label['"]\s*:\s*/,
  /\balt\s*:\s*/,
  /\btoast\s*\(\s*/,                // the board's own notifications
  /\bconfirm\s*\(\s*/,
  // The same names as VARIABLES, because the DOM helper takes shorthand:
  // `const title = ...` then `el('a', { href, title })`. There is no `title:`
  // to match at the point the words are written. `(?![=>])` keeps `===` and
  // `=>` out; the quote check below would reject them anyway, but being wrong
  // for a cheaper reason is worth a character.
  /\b(?:text|title|label|message|placeholder)\s*=\s*(?![=>])/,
];

// The same names again, as PARAMETERS. A script builds its own small helpers on
// top of the DOM helper, and hands them the writing positionally:
//
//   function field(label, control, hint) { ... }
//   field('Complete by', date, 'Leave empty to clear the deadline.')
//
// By the time those words reach a `text:` they are variables, so the sinks
// above see nothing. Naming the helpers here would work and would rot: it is
// the same hardcoding the property-name rule exists to avoid. So the helpers
// are DERIVED from the file instead. A parameter named like a sink makes that
// argument position a sink, wherever the helper is called.
//
// It reads the call site the way a person does. In
//
//   line('tk-item__next', 'Next', item.nextStep, 'Say what happens next', save)
//
// `label` and `placeholder` are positions 1 and 3, so those two are writing.
// Position 0 is a class name and position 2 is data, and neither is a sink, so
// neither is read as English.
//
// `name` is deliberately absent. `icon(name)` is called with 'trash' and
// 'folder', which are keys into an icon table, not words anyone reads.
const SINK_PARAM = /^(?:text|title|label|message|placeholder|hint|lede|alt|caption|heading)$/;

/**
 * Read one string literal starting at `src[i]`, which must be a quote.
 *
 * Returns the AUTHORED text and where the literal ends, or null if this was not
 * a literal after all. For a template literal the interpolations are skipped,
 * because they are data: each one becomes a single space so the static chunks
 * either side stay separate words rather than being run together.
 */
function readLiteral(src, i) {
  const quote = src[i];
  let out = '';
  let j = i + 1;
  while (j < src.length) {
    const c = src[j];
    if (c === '\\') { j += 2; continue; }
    if (c === quote) return { text: out, end: j + 1 };
    if (quote === '`' && c === '$' && src[j + 1] === '{') {
      // Step over the interpolation. Depth-tracked, because one can hold an
      // object or another template literal, and a naive scan to the next `}`
      // would end the literal early and spill code into the prose.
      //
      // Its nested literals are KEPT, not discarded. That looks wrong for a
      // moment (an interpolation is data) and is not: authored English hides in
      // there constantly, because a conditional is how a sentence gets its
      // optional half. The real example this was written against:
      //
      //   `${pr.repo}#${pr.number}${live.stale ? ' (last known state)' : ''}` +
      //   `${live.reason ? ` — ${live.reason}` : ''}`
      //
      // " (last known state)" is writing a person reads, and the em dash was
      // inside a nested template inside a ternary inside an interpolation.
      // Discarding nested literals would have kept it invisible.
      let depth = 1;
      j += 2;
      while (j < src.length && depth > 0) {
        const d = src[j];
        if (d === '\\') { j += 2; continue; }
        if (d === '"' || d === "'" || d === '`') {
          const nested = readLiteral(src, j);
          if (!nested) return null;
          if (nested.text.trim()) out += ` ${nested.text} `;
          j = nested.end;
          continue;
        }
        if (d === '{') depth++;
        else if (d === '}') depth--;
        j++;
      }
      out += ' ';
      continue;
    }
    // A quoted string cannot span a line. Hitting one means the opening quote
    // was an apostrophe in a comment, not a literal, so this is not prose.
    if (quote !== '`' && c === '\n') return null;
    out += c;
    j++;
  }
  return null;
}

const isQuote = (c) => c === '"' || c === "'" || c === '`';

/**
 * Harvest the literals from a CONDITIONAL sitting in a sink, and say where the
 * value ends.
 *
 *   text: filtered ? 'Nothing matches that filter.' : bare
 *
 * A sink whose value is not a quote used to be dropped whole, on the grounds
 * that it must be a variable. Usually it is. But a ternary is how a line gets
 * its other wording, and the branches are as written as any plain literal. Six
 * empty states, the signed-out message and both halves of every toggle were
 * being skipped for this reason alone.
 *
 * The rule is the one already used for interpolations, one level up: the TEST
 * is data and the BRANCHES are writing. So nothing is collected until a `?` has
 * been passed, and a literal being COMPARED against is skipped even after that.
 * Both halves are needed, and the second one is the one that is easy to miss.
 * Chains are how this file lists its filters:
 *
 *   : f.type === 'waitingMe'  ? 'Yours to unblock'
 *   : f.type === 'waitingOther' ? 'With someone else'
 *
 * Only the first test sits before any `?`. Every test after it is inside the
 * previous alternative, so passing a `?` once is not enough to tell a sentinel
 * from a sentence. Reading what precedes the quote is. It is also what keeps
 *
 *   err.message === 'unauthorised' ? 'Sign in to see the tracker.' : ...
 *
 * from reporting the sentinel as English while still reading the sentence.
 *
 * Depth 0 only, for the same reason: an argument to some other call is that
 * call's business, and `fmt('short')` is not a sentence.
 */
const COMPARED = /(?:[=!]==?|[<>]=?)\s*$/;

function readConditional(raw, i) {
  const out = [];
  let depth = 0;
  let armed = false;               // have we passed the `?` yet
  let j = i;
  // A value is bounded, and an unterminated scan must not run to end of file
  // harvesting the rest of the program.
  const limit = Math.min(raw.length, i + 2000);
  while (j < limit) {
    const c = raw[j];
    if (isQuote(c)) {
      const lit = readLiteral(raw, j);
      if (!lit) return out;        // an apostrophe in a comment, not a literal
      const test = COMPARED.test(raw.slice(Math.max(0, j - 4), j));
      if (armed && !test && depth === 0 && lit.text.trim()) out.push([j, lit.text]);
      j = lit.end;
      continue;
    }
    if (c === '(' || c === '[' || c === '{') { depth++; j++; continue; }
    if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) return out; // the value ended with its container
      depth--; j++; continue;
    }
    if (depth === 0) {
      if (c === ',' || c === ';') return out;
      if (c === '?' && raw[j + 1] !== '.') armed = true;
    }
    j++;
  }
  return out;
}

/**
 * Which argument positions of which local helpers carry writing.
 *
 * Read off the declarations in the file itself, so renaming a helper cannot
 * quietly switch the check off, and adding one turns it on with no edit here.
 */
function sinkParams(raw) {
  const helpers = new Map();
  const decl = /(?:function\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)|(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?\(([^)]*)\)\s*=>)/g;
  let m;
  while ((m = decl.exec(raw)) !== null) {
    const name = m[1] ?? m[3];
    const params = (m[2] ?? m[4]).split(',');
    const slots = new Set();
    params.forEach((p, idx) => {
      const bare = p.trim().replace(/[=:].*$/s, '').trim();
      if (SINK_PARAM.test(bare)) slots.add(idx);
    });
    if (slots.size) helpers.set(name, slots);
  }
  return helpers;
}

/** The literals a helper is handed in its sink positions. */
function readCallArgs(raw, i, slots) {
  const out = [];
  let depth = 0;
  let arg = 0;
  let j = i;
  const limit = Math.min(raw.length, i + 4000);
  while (j < limit) {
    const c = raw[j];
    if (isQuote(c)) {
      const lit = readLiteral(raw, j);
      if (!lit) return out;
      // Only the first thing in the argument counts, so a literal buried in an
      // expression is left to whatever rule owns it.
      if (depth === 0 && slots.has(arg) && lit.text.trim()) out.push([j, lit.text]);
      j = lit.end;
      // Anything after it in the same argument is not this position's writing.
      slots = new Set([...slots].filter((s) => s !== arg));
      continue;
    }
    if (c === '(' || c === '[' || c === '{') { depth++; j++; continue; }
    if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) return out; // end of the argument list
      depth--; j++; continue;
    }
    if (depth === 0 && c === ',') arg++;
    j++;
  }
  return out;
}

/** Pull the human-readable strings out of a script, in source order. */
function scriptProse(raw) {
  // Keyed by position, because one string can sit in two sinks at once and an
  // em dash counted twice reads as two em dashes.
  const found = new Map();
  const keep = ([at, text]) => found.set(at, text);

  for (const sink of SCRIPT_SINKS) {
    const re = new RegExp(sink.source, 'g');
    let m;
    while ((m = re.exec(raw)) !== null) {
      const start = m.index + m[0].length;
      if (isQuote(raw[start])) {
        const lit = readLiteral(raw, start);
        if (lit && lit.text.trim()) keep([start, lit.text]);
      } else {
        readConditional(raw, start).forEach(keep);
      }
    }
  }

  const helpers = sinkParams(raw);
  if (helpers.size) {
    const names = [...helpers.keys()].map((n) => n.replace(/[$]/g, '\\$&')).join('|');
    // `(?<![.\w$])` so `obj.field(...)` is somebody else's method, not this one.
    const call = new RegExp(`(?<![.\\w$])(${names})\\s*\\(`, 'g');
    let m;
    while ((m = call.exec(raw)) !== null) {
      readCallArgs(raw, m.index + m[0].length, new Set(helpers.get(m[1]))).forEach(keep);
    }
  }

  return [...found.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t).join('\n');
}

const isScript = (path) => /\.(m|c)?js$/i.test(path);

/**
 * Strip frontmatter, code, markup and links so PROSE is measured, not markup.
 *
 * Script and style bodies go first, and whole. Without that a page's own
 * JavaScript gets measured as English, and one minified line becomes a
 * four-hundred-word sentence failing a rule it was never subject to.
 *
 * `dropFragments` removes headings and list items. They ARE fragments by
 * design, so measuring them for sentence length would fail correct writing.
 *
 * But that exemption used to apply to the mechanical bans too, and it should
 * never have. An em dash inside a bullet is exactly as banned as one in a
 * paragraph, and it was invisible: week-one.mdx reported clean on the strictest
 * tier while carrying two, both inside list items. So the bans now read a body
 * that KEEPS the fragments, and only the length rules read one without them.
 */
function prose(raw, isHtml, { dropFragments = true } = {}) {
  let s = raw;
  if (isHtml) {
    s = s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  }
  s = s
    .replace(/^---[\s\S]*?\n---\n/, '')        // frontmatter
    .replace(/```[\s\S]*?```/g, '')            // fenced code
    .replace(/<[^>]+>/g, ' ')                  // html/jsx tags incl. figures
    .replace(/&[a-z]+;|&#\d+;/gi, ' ')         // entities, once the tags are gone
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')     // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')   // links, keep the text
    .replace(SCHEMA_VOCAB, ' ');
  if (dropFragments) {
    s = s
      .replace(/^#{1,6}\s.*$/gm, '')           // headings: fragments by design
      .replace(/^[-*]\s.*$/gm, '');            // list items: also fragments
  }
  return s.replace(/[*_`>]/g, '');
}

function sentences(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).filter(Boolean).length > 1);
}

function checkFile(path, tier, close = 'dated') {
  const raw = readFileSync(path, 'utf8');
  const isHtml = /\.(html?|astro)$/i.test(path);
  // A script is inverted: prose is pulled OUT of it rather than markup being
  // stripped off it. See SCRIPT_SINKS above for why.
  const script = isScript(path);

  // Two readings of the same file. `body` keeps headings and list items, so a
  // banned character cannot hide in a bullet. `measurable` drops them, because
  // a fragment is not a sentence and must not be measured as one.
  const body = script ? scriptProse(raw) : prose(raw, isHtml, { dropFragments: false });
  const measurable = script ? '' : prose(raw, isHtml);
  const errors = [];
  const warnings = [];
  let stats = null;

  for (const { re, msg } of BANNED) {
    const hits = [...body.matchAll(re)];
    // The frontmatter is checked separately for bans that matter there too.
    // The frontmatter is read raw because prose() strips it, and for an .astro
    // file that fence carries real page copy (BaseLayout builds every page's
    // <title> in there). It also carries JSON-LD, hence the vocabulary strip.
    // A script has no frontmatter, and a `---` in one is a horizontal rule in a
    // string, not a fence.
    const frontmatter = script
      ? ''
      : (raw.match(/^---[\s\S]*?\n---\n/)?.[0] ?? '').replace(SCHEMA_VOCAB, ' ');
    const fmHits = [...frontmatter.matchAll(re)];
    const all = [...hits, ...fmHits];
    if (all.length) {
      const sample = all.slice(0, 3).map((m) => `"${m[0]}"`).join(', ');
      errors.push(`${all.length}x ${msg}  ${sample}`);
    }
  }

  for (const { re, msg } of WARNINGS) {
    const hits = [...body.matchAll(re)];
    if (hits.length) warnings.push(`${hits.length}x ${hits[0][0]} - ${msg}`);
  }

  // Everything below is the "speaking as herself" tier. Applying it to a
  // specification would fail correct writing, which is the whole reason the
  // tiers exist. See the note at the top of this file.
  // Scripts are bans-only, whatever the target says. UI microcopy is fragments
  // by nature ("Save", "Search", "13 more in Next up") and measuring it for
  // sentence length would be measuring the wrong thing entirely.
  if ((tier === 'juliette' || tier === 'email') && !script) {
    const sents = sentences(measurable);
    if (sents.length) {
      const lengths = sents.map((s) => s.split(/\s+/).filter(Boolean).length);
      const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
      const longest = Math.max(...lengths);

      if (avg > MAX_AVERAGE_WORDS) {
        errors.push(`average sentence ${avg.toFixed(1)} words, limit ${MAX_AVERAGE_WORDS}. This is the accessibility rule, not a style one.`);
      }
      const tooLong = sents.filter((s) => s.split(/\s+/).filter(Boolean).length > MAX_SENTENCE_WORDS);
      for (const s of tooLong) {
        errors.push(`${s.split(/\s+/).length}-word sentence, limit ${MAX_SENTENCE_WORDS}: "${s.slice(0, 80)}…"`);
      }
      stats = { count: sents.length, avg: avg.toFixed(1), longest };
    }

    const bangs = (body.match(/!/g) ?? []).length;
    if (bangs > MAX_EXCLAMATIONS) warnings.push(`${bangs} exclamation marks. She uses them, but sparingly.`);
  }

  // The shape of an email. Only for one-to-one mail, because two of these four
  // are actively wrong in a company announcement. See the block above.
  if (tier === 'email' && !script) {
    // The opening is what follows the greeting. Everything before "Hi <name>,"
    // is a subject line and routing, and the guide's rule is about the first
    // thing she says to the person, not the first thing in the file.
    const greeting = body.match(/\b(hi|hello|dear)\b[^\n.!?]{0,40}[,\n]/i);
    const afterGreeting = greeting
      ? body.slice(body.indexOf(greeting[0]) + greeting[0].length)
      : body;
    const opening = sentences(afterGreeting).slice(0, 2).join(' ');
    if (!HUMAN_OPENERS.test(opening)) {
      errors.push('opens with the business, not the person. Her rule: their name, then a human line, and the reason for writing comes after.');
    }

    // The easy exit is the rule for the dated close only. Under the question close it is not
    // asked for, and "bin this" is refused outright: Juliette, 2 October 2026, "that's not very
    // me, can we make it more upbeat". The closing question already leaves the reader free.
    if (close === 'ask') {
      const wet = body.match(WET_EXIT);
      if (wet) {
        errors.push(`closes on "${wet[0]}". Not her: this target ends on a confident, specific ask.`);
      }
    } else if (close === 'question') {
      const bin = body.match(NOT_HER_EXIT);
      if (bin) {
        errors.push(`closes on "${bin[0]}". Not her: she wants the close upbeat. End on the question.`);
      }
    } else if (!EASY_EXIT.test(body)) {
      errors.push('no easy exit. She always gives one: "feel free to bin this", "treat this as easy to ignore". It is respect for their time, not self-deprecation.');
    }

    if (close === 'ask') {
      // A specific, time-bound ask, put as a question after the opening.
      if (!SPECIFIC_ASK.test(body)) {
        errors.push('no specific ask. This target closes on a small, time-bound ask, such as fifteen minutes.');
      }
      const rest = afterGreeting.slice(opening.length);
      if (!/\?/.test(rest)) {
        errors.push('no closing question. Put the ask as a question the reader can say yes to.');
      }
    } else if (close === 'question') {
      // One easy question, and no meeting. The question is looked for AFTER the opening, because
      // "How are you?" is the opener, not the ask.
      const meeting = body.match(MEETING_ASK);
      if (meeting) {
        errors.push(`asks for a meeting ("${meeting[0]}"). This target closes on one easy question they can answer in a line.`);
      }
      const rest = afterGreeting.slice(opening.length);
      if (!/\?/.test(rest)) {
        errors.push('no closing question. This target closes on one easy question they can answer in a line.');
      }
    } else if (!SPECIFIC_ASK.test(body)) {
      errors.push('no specific next step and no date. Ask for something small and time-bound: half an hour, a view, this week.');
    }

    const email = body.slice(body.indexOf('Subject:'));
    const upto = email.search(/\bAll the best\b|\bJuliette\s*$/);
    const wordCount = (upto === -1 ? email : email.slice(0, upto)).split(/\s+/).filter(Boolean).length;
    if (wordCount > MAX_EMAIL_WORDS) {
      errors.push(`${wordCount} words, ceiling ${MAX_EMAIL_WORDS}. Cut a third and see what is lost. Usually it is the second paragraph of research.`);
    }

    const vague = body.match(VAGUE_CLOSE);
    if (vague) {
      errors.push(`vague close: "${vague[0]}". Her rule is a specific next step, never "let me know your thoughts".`);
    }

    // One ask, one sentence. Two questions means the reader has to choose which
    // to answer, and most choose neither.
    //
    // The opening is excluded, because "How are you?" is a question and it is
    // the rule immediately above this one. Counting it would make the two rules
    // contradict each other, which is how a checker teaches people to ignore it.
    const asks = (afterGreeting.slice(opening.length).match(/\?/g) ?? []).length;
    if (asks > 1) {
      warnings.push(`${asks} questions. One ask, one sentence. The guide is explicit that it is not repeated, not softened, not built up to.`);
    }
  }

  return { errors, warnings, stats };
}

/** Every file under `dir` matching `re`, recursively. */
function walk(dir, re, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, re, found);
    else if (re.test(entry)) found.push(full);
  }
  return found;
}

// ---------------------------------------------------------------------------

const targets = loadTargets();
const jobs = [];

for (const t of targets) {
  const dir = join(ROOT, t.dir);
  const re = new RegExp(t.match ?? '\\.mdx?$');
  // `warn: true` reports without blocking. This is how a rule gets introduced
  // to writing that predates it: new work is held to the standard from the
  // first day, and the backlog is counted in the open rather than either
  // failing the build on day one or being quietly exempted forever.
  //
  // FIRST MATCHING TARGET WINS, so config order is precedence. This matters:
  // a broad, warn-only entry listed after a narrow, blocking one must not
  // reclaim its files and quietly downgrade them. Putting src/content before
  // src/content/friday-diary would otherwise turn the strictest check in the
  // repo into a non-blocking note, which is the failure that check exists to
  // prevent and would look exactly like everything passing.
  for (const file of walk(dir, re)) {
    if (jobs.some((j) => j.file === file)) continue;
    jobs.push({ file, tier: t.tier ?? 'hard', warn: t.warn === true,
                close: ['question', 'ask'].includes(t.close) ? t.close : 'dated' });
  }
}

// Drafts are skipped. A draft is work in progress, and a half-written entry
// must not block a build of something unrelated. The check that matters happens
// when the draft flag comes off, because that is when it publishes.
const drafts = jobs.filter(({ file }) => /^draft:\s*true\s*$/m.test(readFileSync(file, 'utf8')));
const files = jobs.filter((j) => !drafts.includes(j));

if (!files.length) {
  console.error('voice-check: no files found. Did the content move, or is voice-targets.json wrong?');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// SELF-TEST
// ---------------------------------------------------------------------------
//
// `node scripts/voice-check.mjs --self-test`
//
// The extractor is the one part of this file whose behaviour is not obvious
// from reading it, and the repo has no test runner, so it carries its own. The
// cases are not invented: 1 and 3 are the two em dashes that were live on the
// board in tracker.js, and 3 is the shape that made one of them invisible for
// months. Case 4 is the line above it in the same file, which must stay quiet.
//
// Every case is a pair. Each thing the extractor must READ is followed by the
// neighbouring thing it must IGNORE, because on its own "it found the string"
// only proves the extractor is wide, and wide is the failure that matters here.
const SELF_TESTS = [
  {
    name: 'a literal in a plain sink is prose',
    src: `toast('Saved — nothing else to do.');`,
    expect: 1,
  },
  {
    name: 'the static parts of a template are prose, the interpolations are not',
    src: "el('span', { text: `${m.ref}: ${m.from} to ${m.to} — ` })",
    expect: 1,
  },
  {
    name: 'a nested literal inside an interpolation is still prose',
    src: "const title = `${pr.n}${live.reason ? ` — ${live.reason}` : ''}`;",
    expect: 1,
  },
  {
    name: 'a code comment is not prose',
    src: '// "14 Aug 06:17" — for anything that runs more than once a day.',
    expect: 0,
  },
  {
    name: 'a variable in a sink carries data, not writing',
    src: "el('span', { text: someLabel })",
    expect: 0,
  },
  {
    name: 'a non-sink string is left alone',
    src: "const cls = 'tk-btn — modifier';",
    expect: 0,
  },
  // 7 to 10 cover the two positions the first version could not see. The
  // shapes are lifted from tracker.js unchanged; only the em dash is planted,
  // because that is the character the harness counts.
  {
    name: 'a branch of a ternary in a sink is prose',
    src: "el('p', { text: filtered ? 'Nothing matches that filter — try another.' : bare })",
    expect: 1,
  },
  {
    name: 'what a ternary TESTS is data, however long the chain',
    // activeFilterBar(), trimmed. The sentinel sits AFTER a `?`, which is the
    // whole point: by then "have we passed a question mark" answers yes and
    // only reading back to the `===` still says data.
    src: "const label = !f ? null\n  : f.type === 'waiting—Me' ? 'Yours to unblock'\n  : f.type === 'waitingOther' ? 'With someone else'\n  : null;",
    expect: 0,
  },
  {
    name: 'a parameter named like a sink makes that argument prose',
    src: "function field(label, control, hint) {}\nfield('Complete by', date, 'Leave empty — it clears.');",
    expect: 1,
  },
  {
    name: 'the argument positions either side of it are not',
    src: "const line = (cls, label, value, placeholder) => {};\nline('tk-item—next', 'Next', item.next—Step, 'Say what happens next');",
    expect: 0,
  },
];

if (process.argv.includes('--self-test')) {
  const emDash = /—/g;
  let bad = 0;
  console.log('Voice check self-test\n');
  for (const t of SELF_TESTS) {
    const got = (scriptProse(t.src).match(emDash) ?? []).length;
    const ok = got === t.expect;
    if (!ok) bad++;
    console.log(`  ${ok ? 'pass' : 'FAIL'}  ${t.name}  (expected ${t.expect}, got ${got})`);
  }
  if (bad) {
    console.error(`\n${bad} self-test failure(s). The extractor no longer does what it says.`);
    process.exit(1);
  }
  console.log('\nAll self-tests pass.');
  process.exit(0);
}

let failed = 0;
let backlog = 0;
console.log('Voice check\n');
if (drafts.length) {
  console.log(`  (skipping ${drafts.length} draft(s): ${drafts.map((d) => d.file.split('/').pop()).join(', ')})\n`);
}

for (const { file, tier, warn, close } of files) {
  const { errors, warnings, stats } = checkFile(file, tier, close);
  const head = stats ? `${stats.count} sentences, avg ${stats.avg}, longest ${stats.longest}` : `[${tier}]`;
  console.log(`  ${relative(ROOT, file)}  ${head}${warn ? '  (backlog)' : ''}`);
  for (const e of errors) {
    console.log(`    ${warn ? 'BACKLOG' : 'ERROR  '}  ${e}`);
    if (warn) backlog++; else failed++;
  }
  for (const w of warnings) console.log(`    note   ${w}`);
  if (!errors.length && !warnings.length) console.log('    clean');
}

// Counted every run, so it cannot quietly grow. If this number is going up,
// somebody is adding to writing that was already exempt.
if (backlog) console.log(`\n${backlog} backlog error(s) in writing that predates this check. Not blocking.`);

if (failed && !WARN_ONLY) {
  console.error(`\n${failed} error(s). See docs/JULIETTE-VOICE.md.`);
  process.exit(1);
}
console.log(failed ? `\n${failed} error(s), not failing (--warn).` : '\nAll clean.');
