// Small offline language helpers for the AI-style text tools (js/tools/ai.js): sentence splitting, extractive
// summaries, keyword scoring, rule-based grammar fixes, synonym rewrites, language guessing and "AI-like" signals.
// Everything here is plain JavaScript and works in every browser with no model download.

export const STOP = new Set(("a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers herself him himself his how i if in into is it its itself just let me more most my myself no nor not now of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours yourself yourselves also may might must shall one two get got make made much many well even still yet however although though since unless whether either neither").split(" "));

export function sentences(text) {
  const t = String(text).replace(/\s+/g, " ").trim(); if (!t) return [];
  const out = [], re = /[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)/g; let m;
  while ((m = re.exec(t))) { const s = m[0].trim(); if (!s) continue;
    // glue back common abbreviations (Mr. Dr. e.g. U.S.)
    if (out.length && /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|No|Inc|Ltd|U\.S|U\.K)\.$/i.test(out[out.length - 1])) out[out.length - 1] += " " + s; else out.push(s); }
  return out;
}
export const wordsOf = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []);
const stem = (w) => w.replace(/(?:ing|edly|ed|ies|es|s|ly)$/, "") || w;

/** Extractive summary: scores sentences by content-word frequency and position, keeps the best in original order. */
export function summarize(text, { ratio = 0.3, max = 0 } = {}) {
  const ss = sentences(text); if (ss.length <= 2) return ss;
  const freq = new Map();
  for (const w of wordsOf(text)) if (!STOP.has(w) && w.length > 2) { const k = stem(w); freq.set(k, (freq.get(k) || 0) + 1); }
  const top = Math.max(1, ...freq.values());
  const scored = ss.map((s, i) => {
    const ws = wordsOf(s).filter((w) => !STOP.has(w) && w.length > 2); if (!ws.length) return { s, i, sc: 0 };
    let sc = ws.reduce((a, w) => a + (freq.get(stem(w)) || 0) / top, 0) / Math.pow(ws.length, 0.7);
    if (i === 0) sc *= 1.35; else if (i === ss.length - 1) sc *= 1.1;
    if (/\d/.test(s)) sc *= 1.08; if (ws.length < 4) sc *= 0.6;
    return { s, i, sc };
  });
  const n = max || Math.max(1, Math.round(ss.length * ratio));
  return scored.slice().sort((a, b) => b.sc - a.sc).slice(0, n).sort((a, b) => a.i - b.i).map((x) => x.s);
}

/** Keywords and key phrases (RAKE-style): phrases are runs of content words split at stop words and punctuation. */
export function keywords(text, n = 20) {
  const phrases = String(text).toLowerCase().split(/[.,;:!?()\[\]{}"“”\n\r\t—–]+|\s-\s/).flatMap((chunk) => {
    const out = []; let cur = [];
    for (const w of chunk.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []) { if (STOP.has(w) || w.length < 3 && !/\d/.test(w)) { if (cur.length) out.push(cur); cur = []; } else cur.push(w); }
    if (cur.length) out.push(cur); return out;
  }).filter((p) => p.length <= 4);
  const freq = new Map(), deg = new Map();
  for (const p of phrases) for (const w of p) { freq.set(w, (freq.get(w) || 0) + 1); deg.set(w, (deg.get(w) || 0) + p.length); }
  const score = new Map();
  for (const p of phrases) { const k = p.join(" "); if (score.has(k)) { score.get(k).n++; continue; } score.set(k, { k, n: 1, sc: p.reduce((a, w) => a + deg.get(w) / freq.get(w), 0) }); }
  return [...score.values()].map((x) => ({ ...x, sc: x.sc * (1 + Math.log(x.n)) })).sort((a, b) => b.sc - a.sc).slice(0, n);
}

/** Word frequency table without stop words. */
export function topWords(text, n = 30) {
  const f = new Map(); for (const w of wordsOf(text)) if (!STOP.has(w) && w.length > 2 && !/^\d+$/.test(w)) f.set(w, (f.get(w) || 0) + 1);
  return [...f.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
}

// ---------- grammar & spelling rules ----------
const MISSPELL = Object.fromEntries(("accomodate:accommodate acheive:achieve acknowlege:acknowledge adress:address agressive:aggressive alot:a_lot amatuer:amateur apparantly:apparently arguement:argument assasination:assassination basicly:basically begining:beginning beleive:believe belive:believe buisness:business calender:calendar camoflage:camouflage carribean:Caribbean cemetary:cemetery collegue:colleague comming:coming commitee:committee completly:completely concious:conscious definately:definitely definatly:definitely dilema:dilemma dissapear:disappear dissapoint:disappoint embarass:embarrass enviroment:environment existance:existence experiance:experience familar:familiar finaly:finally foriegn:foreign freind:friend goverment:government gaurd:guard happend:happened harrass:harass heighth:height hieght:height hygeine:hygiene ignorence:ignorance immediatly:immediately independant:independent interupt:interrupt irregardless:regardless knowlege:knowledge liason:liaison libary:library lisence:license maintainance:maintenance millenium:millennium mischievious:mischievous neccessary:necessary necesary:necessary noticable:noticeable occassion:occasion occured:occurred occurence:occurrence ocurred:occurred oppurtunity:opportunity paralell:parallel persistant:persistent posession:possession prefered:preferred presense:presence probaly:probably proffesional:professional publically:publicly recieve:receive recieved:received reccomend:recommend recomend:recommend refered:referred relevent:relevant religous:religious remeber:remember repitition:repetition resistence:resistance rythm:rhythm seperate:separate seperately:separately sieze:seize similiar:similar sincerly:sincerely speach:speech succesful:successful successfull:successful supercede:supersede suprise:surprise tendancy:tendency therefor:therefore threshhold:threshold tommorow:tomorrow tommorrow:tomorrow tounge:tongue truely:truly untill:until unfortunatly:unfortunately vaccuum:vacuum wierd:weird wether:whether whereever:wherever writting:writing becuase:because becasue:because teh:the adn:and taht:that wich:which whcih:which thier:their freinds:friends goign:going recieving:receiving occuring:occurring begginning:beginning aquire:acquire aparent:apparent arrangment:arrangement bizzare:bizarre catagory:category cheif:chief comittee:committee concensus:consensus decieve:deceive embarassed:embarrassed excercise:exercise fourty:forty gratefull:grateful grammer:grammar guage:gauge harrassment:harassment idiosyncracy:idiosyncrasy innoculate:inoculate judgement:judgment lightening:lightning medeval:medieval miniscule:minuscule mispell:misspell neice:niece nieghbor:neighbor peice:piece percieve:perceive priviledge:privilege pronounciation:pronunciation questionaire:questionnaire realy:really reciept:receipt refrence:reference rember:remember tomatos:tomatoes potatos:potatoes useing:using wellcome:welcome yeild:yield youre:you're").split(" ").map((p) => p.replace("_", " ").split(":")));
const CONTRACT = Object.fromEntries("dont:don't doesnt:doesn't didnt:didn't isnt:isn't arent:aren't wasnt:wasn't werent:weren't havent:haven't hasnt:hasn't hadnt:hadn't couldnt:couldn't shouldnt:shouldn't wouldnt:wouldn't mustnt:mustn't im:I'm ive:I've id:I'd thats:that's theyre:they're theyve:they've weve:we've youve:you've youll:you'll itll:it'll shes:she's whats:what's lets:let's".split(" ").map((p) => p.split(":")));
const VOWEL_SOUND_EXC_A = /^(?:uni|use|usu|uti|eu|ewe|one|once|ubiq|ufo|uk\b|us\b|ur(?:a|i|o))/i; // "a university", "a one-off"
const SILENT_H = /^(?:hour|honest|honou?r|heir)/i; // "an hour"

/** Returns { text, fixes: [{ from, to, why, index }] } */
export function fixGrammar(input, { spelling = true, style = true } = {}) {
  let text = String(input); const fixes = [];
  const rule = (re, to, why) => { text = text.replace(re, (...m) => { const s = m[0], idx = m[m.length - 2]; const r = typeof to === "function" ? to(...m) : to.replace(/\$(\d)/g, (_, n) => m[n] ?? ""); if (r !== s) fixes.push({ from: s.trim() === r.trim() ? s.replace(/ /g, "␣") : s.trim(), to: s.trim() === r.trim() ? r.replace(/ /g, "␣") : r.trim(), why, index: idx }); return r; }); };
  rule(/[ \t]{2,}/g, " ", "Extra spaces");
  rule(/ +([,.;:!?])/g, "$1", "Space before punctuation");
  rule(/([,;:])(?=[A-Za-z])/g, "$1 ", "Missing space after punctuation");
  rule(/([a-z]{2})([.!?])(?=[A-Z][a-z])/g, "$1$2 ", "Missing space after a sentence");
  rule(/\b(\w+)(\s+)\1\b/gi, (s, w, sp) => (/^(?:had|that|is|bye|no|very|so|ha|really|go|well)$/i.test(w) ? s : w), "Repeated word");
  rule(/(^|[^\w'])i(?=[\s,.!?;:']|$)/g, "$1I", "“I” is always capital");
  rule(/\b(could|should|would|must|might)\s+of\b/gi, "$1 have", "“of” should be “have”");
  rule(/\b(more|less|better|worse|rather|other|greater|smaller|faster|slower|bigger|higher|lower)\s+then\b/gi, "$1 than", "Use “than” for comparisons");
  rule(/\btheir\s+(is|are|was|were)\b/gi, (s, v) => "there " + v, "“there” for existence");
  rule(/\bin\s+regards\s+to\b/gi, "regarding", "Wordy phrase");
  rule(/\b(a)\s+([aeiou]\w*)/gi, (s, a, w) => (VOWEL_SOUND_EXC_A.test(w) ? s : (a === "A" ? "An " : "an ") + w), "“an” before a vowel sound");
  rule(/\b(an)\s+([b-df-hj-np-tv-z]\w*)/gi, (s, a, w) => (SILENT_H.test(w) || /^[A-Z]{2,}/.test(w) ? s : (a === "An" ? "A " : "a ") + w), "“a” before a consonant sound");
  rule(/\b(an)\s+(uni\w*|use\w*|usu\w*|uti\w*|eu\w*|one\b|once\b)/gi, (s, a, w) => (a === "An" ? "A " : "a ") + w, "“a” before a “you” or “w” sound");
  rule(/\b(a)\s+(hour|honest|honou?r|heir)/gi, (s, a, w) => (a === "A" ? "An " : "an ") + w, "“an” before a silent h");
  if (spelling) {
    rule(/\b[\p{L}']+\b/gu, (w) => { const lw = w.toLowerCase(); const fix = CONTRACT[lw] || MISSPELL[lw]; if (!fix || (lw === "id" && w === "ID") || (lw === "lets" && false)) return w; return w[0] === w[0].toUpperCase() && fix[0] !== "I" ? fix[0].toUpperCase() + fix.slice(1) : fix; }, "Spelling");
  }
  rule(/\b(he|she|it|this|that)\s+don['’]t\b/gi, "$1 doesn't", "“doesn't” after he / she / it");
  rule(/\b(they|we|you|I)\s+doesn['’]t\b/g, "$1 don't", "“don't” after I / you / we / they");
  rule(/(^\s*|[.!?]\s+)([a-z])/g, (s, p, c) => p + c.toUpperCase(), "Capital letter at the start of a sentence");
  if (style) rule(/!{2,}/g, "!", "Too many exclamation marks");
  rule(/\?{2,}/g, "?", "Repeated question marks");
  rule(/,{2,}/g, ",", "Double comma");
  rule(/\.\.(?!\.)/g, ".", "Double period");
  return { text, fixes };
}

// ---------- rewrite (offline) ----------
const SYN = Object.fromEntries(("big:large|huge|sizable small:little|compact|tiny fast:quick|rapid|speedy quick:fast|swift|rapid slow:unhurried|gradual good:great|solid|fine bad:poor|weak|unfavorable important:key|crucial|vital show:reveal|demonstrate|display shows:reveals|demonstrates|displays help:assist|support|aid helps:assists|supports|aids use:employ|apply|rely on uses:employs|applies|relies on make:create|produce|build makes:creates|produces|builds start:begin|launch|kick off starts:begins|launches begin:start|commence end:finish|conclude|wrap up ends:finishes|concludes get:obtain|receive|gain gets:obtains|receives|gains give:provide|offer|hand gives:provides|offers need:require|want needs:requires try:attempt|aim tries:attempts|aims buy:purchase|pick up choose:pick|select|opt for chose:picked|selected keep:retain|maintain|hold keeps:retains|maintains think:believe|reckon|feel thinks:believes|feels idea:concept|notion|thought ideas:concepts|notions problem:issue|challenge|difficulty problems:issues|challenges answer:response|reply answers:responses|replies change:shift|alter|adjust changes:shifts|alters easy:simple|straightforward|effortless hard:difficult|tough|challenging difficult:hard|tough|tricky many:numerous|plenty of|lots of often:frequently|regularly|commonly usually:typically|generally|normally maybe:perhaps|possibly really:truly|genuinely very:extremely|highly|remarkably also:as well|too|besides because:since|as but:yet|though so:therefore|thus about:around|roughly|approximately enough:sufficient|adequate main:primary|chief|central new:fresh|recent|novel old:former|aging|earlier whole:entire|complete happy:glad|pleased|cheerful sad:unhappy|down|gloomy smart:clever|bright|sharp people:individuals|folks|persons person:individual|someone job:role|position|task jobs:roles|positions work:effort|labor|job look:appear|seem|glance looks:appears|seems find:discover|locate|uncover finds:discovers|locates allow:let|permit|enable allows:lets|permits|enables improve:enhance|boost|upgrade improves:enhances|boosts increase:raise|boost|grow increases:raises|boosts decrease:reduce|lower|cut reduce:cut|lower|decrease benefit:advantage|perk|gain benefits:advantages|perks clear:obvious|evident|plain example:instance|case|sample examples:instances|cases goal:aim|target|objective goals:aims|targets result:outcome|effect results:outcomes|effects method:approach|technique|way methods:approaches|techniques simple:basic|plain|easy quickly:rapidly|swiftly|fast completely:fully|entirely|totally mostly:largely|mainly|chiefly enough:plenty|ample several:a few|various|multiple various:different|diverse|assorted especially:particularly|notably finally:lastly|in the end|eventually however:still|even so|that said therefore:so|thus|as a result moreover:also|besides|what's more furthermore:also|in addition|plus utilize:use|employ utilizes:uses|employs commence:start|begin purchase:buy|get assist:help|support obtain:get|gain demonstrate:show|prove additional:extra|more|further approximately:about|around|roughly numerous:many|lots of|plenty of individuals:people|folks sufficient:enough|adequate").split(/\s+(?=[\w']+:)/).map((p) => { const [k, v] = p.split(":"); return [k, v.split("|")]; }));
const FORMAL = [[/\bkids\b/gi, "children"], [/\ba lot of\b/gi, "a great deal of"], [/\blots of\b/gi, "many"], [/\bget\b/gi, "obtain"], [/\bgot\b/gi, "received"], [/\bbuy\b/gi, "purchase"], [/\bhelp\b/gi, "assist"], [/\bshow\b/gi, "demonstrate"], [/\bstart\b/gi, "commence"], [/\bmaybe\b/gi, "perhaps"], [/\bokay\b|\bok\b/gi, "acceptable"], [/\bthanks\b/gi, "thank you"], [/\bguys\b/gi, "everyone"], [/\bpretty\s+(?=\w+)/gi, "fairly "], [/\breally\b/gi, "truly"], [/\bstuff\b/gi, "material"], [/\bthing(s?)\b/gi, "item$1"], [/\bwanna\b/gi, "want to"], [/\bgonna\b/gi, "going to"], [/\bgotta\b/gi, "have to"], [/\byeah\b/gi, "yes"], [/\bnope\b/gi, "no"]];
const CASUAL = [[/\butilize(s|d)?\b/gi, "use$1"], [/\bcommence(s|d)?\b/gi, "start$1"], [/\bpurchase(s|d)?\b/gi, "buy"], [/\bassist(s|ed)?\b/gi, "help$1"], [/\bobtain(s|ed)?\b/gi, "get"], [/\bdemonstrate(s|d)?\b/gi, "show$1"], [/\bapproximately\b/gi, "about"], [/\bnumerous\b/gi, "lots of"], [/\bindividuals\b/gi, "people"], [/\bsufficient\b/gi, "enough"], [/\bfurthermore,?\s*/gi, "Also, "], [/\bmoreover,?\s*/gi, "Plus, "], [/\bin addition,?\s*/gi, "Also, "], [/\btherefore,?\s*/gi, "So "], [/\bhowever,\s*/gi, "But "], [/\bin conclusion,?\s*/gi, "All in all, "], [/\bit is important to note that\s*/gi, ""], [/\bit is worth noting that\s*/gi, ""], [/\bin today's (?:fast-paced|digital) world,?\s*/gi, "These days, "], [/\bdelve into\b/gi, "dig into"], [/\bplays a (?:crucial|pivotal|vital) role in\b/gi, "matters a lot for"], [/\ba testament to\b/gi, "proof of"], [/\bleverage(s|d)?\b/gi, "use"], [/\bseamless(ly)?\b/gi, "smooth$1"], [/\brobust\b/gi, "solid"], [/\bembark on\b/gi, "start"], [/\bfoster(s|ed)?\b/gi, "build"], [/\bin order to\b/gi, "to"], [/\bdue to the fact that\b/gi, "because"], [/\bat this point in time\b/gi, "now"], [/\bprior to\b/gi, "before"], [/\bsubsequently\b/gi, "later"]];
const CONTRACTIONS = [["do not", "don't"], ["does not", "doesn't"], ["did not", "didn't"], ["is not", "isn't"], ["are not", "aren't"], ["was not", "wasn't"], ["were not", "weren't"], ["have not", "haven't"], ["has not", "hasn't"], ["can not", "can't"], ["cannot", "can't"], ["will not", "won't"], ["would not", "wouldn't"], ["should not", "shouldn't"], ["could not", "couldn't"], ["it is", "it's"], ["that is", "that's"], ["there is", "there's"], ["I am", "I'm"], ["you are", "you're"], ["we are", "we're"], ["they are", "they're"], ["I have", "I've"], ["we have", "we've"], ["I will", "I'll"], ["you will", "you'll"], ["we will", "we'll"], ["let us", "let's"]];
const matchCase = (src, w) => (src[0] === src[0].toUpperCase() && src[0] !== src[0].toLowerCase() ? w[0].toUpperCase() + w.slice(1) : w);
export function contract(s) { for (const [a, b] of CONTRACTIONS) s = s.replace(new RegExp(`\\b${a}\\b`, "gi"), (m) => matchCase(m, b)); return s; }
export function expand(s) { for (const [a, b] of CONTRACTIONS) s = s.replace(new RegExp(`\\b${b.replace("'", "['’]")}`, "gi"), (m) => matchCase(m, a)); return s; }

/** Offline rewrite. mode: standard | fluent | formal | casual | natural | shorter. strength 0..1 = how many words to swap. */
export function rewrite(text, { mode = "standard", strength = 0.5, seed = 1 } = {}) {
  let rnd = seed >>> 0 || 1; const rand = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296);
  let s = String(text);
  if (mode === "formal") { for (const [re, to] of FORMAL) s = s.replace(re, (m) => matchCase(m, to)); s = expand(s); }
  if (mode === "casual" || mode === "natural" || mode === "shorter") { for (const [re, to] of CASUAL) s = s.replace(re, (m, g) => matchCase(m, typeof to === "string" ? to.replace("$1", g || "") : to)); s = contract(s); }
  if (mode === "shorter") s = s.replace(/\b(?:very|really|basically|actually|literally|just|quite|totally|simply|definitely|certainly|extremely)\s+/gi, "").replace(/\b(?:that|which) (?:is|are) /gi, "");
  if (mode !== "shorter") s = s.replace(/[\p{L}']+/gu, (w) => { const alts = SYN[w.toLowerCase()]; if (!alts || rand() > strength) return w; return matchCase(w, alts[Math.floor(rand() * alts.length)]); });
  if (mode === "natural") {
    // vary rhythm: split some long sentences at ", and" / "; " and join some very short ones
    s = s.replace(/([^.!?]{60,}?),\s+and\s+/g, (m, a) => (rand() < 0.5 ? a + ". And " : m)).replace(/;\s+/g, ". ");
  }
  if (mode === "fluent") s = s.replace(/\s+,/g, ",").replace(/\s{2,}/g, " ");
  return s.replace(/(^\s*|[.!?]\s+)([a-z])/g, (m, p, c) => p + c.toUpperCase());
}

// ---------- language guessing ----------
const LANG_WORDS = {
  en: "the and is are of to in that it you for was with on this have be not but", es: "el la de que y en los se del las un por con no una su para es", fr: "le la les de des et est en un une que qui dans pour pas sur au avec ce", de: "der die und das ist nicht ein eine zu den mit sich des auf für im dem von",
  it: "il di che la e è un una per non in sono con del della gli le", pt: "o a de que e do da em um uma para não com os no na por se é", nl: "de het een en van is dat in te op niet zijn met voor ook", id: "yang dan di ini itu dengan untuk tidak dari dalam akan ada saya kami",
  tr: "bir ve bu da de için ile çok ne olarak gibi daha ama ben", sw: "na ya wa kwa ni la katika za kuwa hii", pl: "i w nie się na że z do to jest jak co", sv: "och att det i som en på är av för med till inte", ro: "și în de la cu nu o un pe care este mai", vi: "của và là có không những được cho trong một các người",
};
const LANG_NAMES = { en: "English", es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", nl: "Dutch", id: "Indonesian / Malay", tr: "Turkish", sw: "Swahili", pl: "Polish", sv: "Swedish", ro: "Romanian", vi: "Vietnamese", hi: "Hindi / Marathi (Devanagari)", bn: "Bengali", ta: "Tamil", te: "Telugu", kn: "Kannada", ml: "Malayalam", gu: "Gujarati", pa: "Punjabi (Gurmukhi)", ar: "Arabic / Urdu / Persian (Arabic script)", he: "Hebrew", ru: "Russian / Ukrainian (Cyrillic)", el: "Greek", th: "Thai", zh: "Chinese", ja: "Japanese", ko: "Korean", ka: "Georgian", hy: "Armenian", am: "Amharic" };
const SCRIPTS = [["hi", /\p{Script=Devanagari}/gu], ["bn", /\p{Script=Bengali}/gu], ["ta", /\p{Script=Tamil}/gu], ["te", /\p{Script=Telugu}/gu], ["kn", /\p{Script=Kannada}/gu], ["ml", /\p{Script=Malayalam}/gu], ["gu", /\p{Script=Gujarati}/gu], ["pa", /\p{Script=Gurmukhi}/gu], ["ar", /\p{Script=Arabic}/gu], ["he", /\p{Script=Hebrew}/gu], ["ru", /\p{Script=Cyrillic}/gu], ["el", /\p{Script=Greek}/gu], ["th", /\p{Script=Thai}/gu], ["ja", /[\p{Script=Hiragana}\p{Script=Katakana}]/gu], ["ko", /\p{Script=Hangul}/gu], ["zh", /\p{Script=Han}/gu], ["ka", /\p{Script=Georgian}/gu], ["hy", /\p{Script=Armenian}/gu], ["am", /\p{Script=Ethiopic}/gu]];
export const langName = (c) => { try { return LANG_NAMES[c] || new Intl.DisplayNames(["en"], { type: "language" }).of(c); } catch { return c; } };
export function guessLanguage(text) {
  const t = String(text), letters = (t.match(/\p{L}/gu) || []).length || 1, res = [];
  for (const [c, re] of SCRIPTS) { const n = (t.match(re) || []).length; if (n) res.push({ code: c, score: n / letters }); }
  if (res.some((r) => r.code === "ja")) { const j = res.find((r) => r.code === "ja"); const z = res.find((r) => r.code === "zh"); if (z) { j.score += z.score; z.score *= 0.2; } }
  const latin = (t.match(/\p{Script=Latin}/gu) || []).length / letters;
  if (latin > 0.3) {
    const ws = wordsOf(t), total = ws.length || 1, sets = Object.fromEntries(Object.entries(LANG_WORDS).map(([k, v]) => [k, new Set(v.split(" "))]));
    const hits = Object.entries(sets).map(([k, set]) => [k, ws.filter((w) => set.has(w)).length / total]).sort((a, b) => b[1] - a[1]);
    const sum = hits.reduce((a, [, x]) => a + x, 0) || 1;
    for (const [k, x] of hits.slice(0, 4)) if (x > 0) res.push({ code: k, score: latin * (x / sum) });
  }
  return res.sort((a, b) => b.score - a.score).map((r) => ({ ...r, name: langName(r.code), score: Math.min(1, r.score) }));
}

// ---------- AI-like writing signals ----------
const AI_PHRASES = ["delve", "delves", "delving", "tapestry", "testament to", "it's important to note", "it is important to note", "it's worth noting", "it is worth noting", "in today's fast-paced", "in today's digital", "navigate the complexities", "navigating the", "ever-evolving", "ever-changing landscape", "the realm of", "in the realm", "embark on", "a journey", "unlock the", "unleash", "seamless", "seamlessly", "leverage", "leveraging", "robust", "pivotal", "foster", "fostering", "showcase", "showcasing", "elevate", "intricate", "multifaceted", "holistic", "furthermore", "moreover", "additionally", "in conclusion", "in summary", "overall,", "plays a crucial role", "plays a vital role", "plays a pivotal role", "a myriad of", "myriad", "vibrant", "bustling", "resonate", "underscore", "underscores", "paramount", "meticulous", "meticulously", "commendable", "landscape", "game-changer", "cutting-edge", "dive into", "let's dive", "harness", "crucial", "comprehensive", "invaluable", "transformative", "nuanced", "stands as", "serves as a", "not only", "but also", "whether you're", "look no further", "at the end of the day", "when it comes to"];
export function aiSignals(text) {
  const t = String(text), ss = sentences(t), ws = wordsOf(t), lower = " " + t.toLowerCase().replace(/’/g, "'") + " ";
  if (ws.length < 40) return { error: "Paste at least 40 words (a few paragraphs works best)." };
  const lens = ss.map((s) => wordsOf(s).length).filter((n) => n > 0), mean = lens.reduce((a, b) => a + b, 0) / lens.length;
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length), cv = sd / (mean || 1);
  const win = 50; let mattr = 0, nw = 0; for (let i = 0; i + win <= ws.length; i += 10) { mattr += new Set(ws.slice(i, i + win)).size / win; nw++; } mattr = nw ? mattr / nw : new Set(ws).size / ws.length;
  const hits = AI_PHRASES.map((p) => [p, lower.split(p).length - 1]).filter(([, n]) => n > 0);
  const phraseRate = hits.reduce((a, [, n]) => a + n, 0) / (ws.length / 100);
  const contractions = (t.match(/\b\w+['’](?:t|s|re|ve|ll|d|m)\b/gi) || []).length / (ws.length / 100);
  const emDash = (t.match(/—/g) || []).length / (ws.length / 100);
  const firstPerson = (lower.match(/\b(?:i|me|my|i'm|i've|mine)\b/g) || []).length / (ws.length / 100);
  const triads = (t.match(/\b\w+, \w+,? and \w+\b/g) || []).length / Math.max(1, ss.length);
  const typos = Object.keys(MISSPELL).filter((m) => lower.includes(" " + m + " ")).length;
  const starts = ss.map((s) => wordsOf(s)[0]).filter(Boolean), startVar = new Set(starts).size / Math.max(1, starts.length);
  // each signal → 0..1 "AI-like"
  const sig = [
    ["Even sentence lengths (low burstiness)", Math.max(0, Math.min(1, (0.55 - cv) / 0.35)), `variation ${cv.toFixed(2)} (people usually 0.5+)`, 1.4],
    ["Typical AI words and phrases", Math.min(1, phraseRate / 2.5), `${hits.reduce((a, [, n]) => a + n, 0)} found`, 1.6],
    ["Few contractions (don't, it's)", Math.max(0, Math.min(1, (1.2 - contractions) / 1.2)), `${contractions.toFixed(1)} per 100 words`, 0.8],
    ["Little personal voice (I, me, my)", Math.max(0, Math.min(1, (1 - firstPerson) / 1)), `${firstPerson.toFixed(1)} per 100 words`, 0.6],
    ["Lists of three (x, y and z)", Math.min(1, triads * 2.5), `${(triads * 100).toFixed(0)} per 100 sentences`, 0.6],
    ["Long dashes (—)", Math.min(1, emDash / 0.8), `${emDash.toFixed(2)} per 100 words`, 0.6],
    ["Polished spelling (no typos)", typos ? 0 : 0.6, typos ? `${typos} common typos` : "none found", 0.4],
    ["Repetitive sentence openings", Math.max(0, Math.min(1, (0.75 - startVar) / 0.4)), `${Math.round(startVar * 100)}% different first words`, 0.5],
    ["Vocabulary variety", Math.max(0, Math.min(1, (0.78 - mattr) / 0.2)), `${(mattr * 100).toFixed(0)}% unique words per 50`, 0.4],
  ];
  const wsum = sig.reduce((a, s) => a + s[3], 0), score = Math.round((sig.reduce((a, s) => a + s[1] * s[3], 0) / wsum) * 100);
  return { score, signals: sig, phrases: hits.sort((a, b) => b[1] - a[1]), words: ws.length, sentences: ss.length };
}
