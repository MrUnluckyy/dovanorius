import type { GameKind, ItemContent, ItemSecret, RoundConfig } from "@/lib/party/types";

export type Lang = "lt" | "en";

export type SampleRound = {
  game: GameKind;
  title: string;
  config?: RoundConfig;
  items: { content: ItemContent; secret?: ItemSecret }[];
};

export type PackId = "christmas" | "party" | "nineties" | "lithuania" | "pop" | "funny";

/** Ready-made programs offered when creating a game night. `skin` is the suggested look. */
export const PACKS: { id: PackId; emoji: string; skin: "noriuto" | "nineties" | "sweater"; label: Record<Lang, string> }[] = [
  { id: "pop", emoji: "🎬", skin: "noriuto", label: { lt: "Pop kultūra", en: "Pop culture" } },
  { id: "nineties", emoji: "📼", skin: "nineties", label: { lt: "90-ieji", en: "The 90s" } },
  { id: "lithuania", emoji: "🇱🇹", skin: "noriuto", label: { lt: "Lietuva", en: "Lithuania" } },
  { id: "funny", emoji: "🤪", skin: "noriuto", label: { lt: "Linksmieji", en: "Just for laughs" } },
  { id: "christmas", emoji: "🎄", skin: "sweater", label: { lt: "Kalėdos", en: "Christmas" } },
  { id: "party", emoji: "🎉", skin: "sweater", label: { lt: "Kalėdos: piešk, rodyk, spėk", en: "Christmas party mix" } },
];

/** A ready-to-play evening (≈ 60–75 min for 8–12 people). Edit freely in the editor. */
export function packRounds(lang: Lang, pack: PackId): SampleRound[] {
  switch (pack) {
    case "party": return partyPack(lang);
    case "nineties": return ninetiesPack(lang);
    case "lithuania": return lithuaniaPack(lang);
    case "pop": return popPack(lang);
    case "funny": return funnyPack(lang);
    default: return christmasPack(lang);
  }
}

/** The pack that best shows off a skin (theme preview). */
export function samplePack(lang: Lang, skin: string = "noriuto"): SampleRound[] {
  return packRounds(lang, skin === "nineties" ? "nineties" : skin === "sweater" ? "christmas" : "pop");
}

function christmasPack(lang: Lang): SampleRound[] {
  const lt = lang === "lt";
  const L = (a: string, b: string) => (lt ? a : b);
  return [
    {
      game: "quiz",
      title: L("Apšilimas", "Warm-up"),
      items: [
        {
          content: { question: L("Kiek patiekalų tradiciškai būna ant Kūčių stalo?", "How many dishes are traditionally served at Lithuanian Christmas Eve (Kūčios)?"), options: ["7", "9", "12", "24"] },
          secret: { correct: 2 },
        },
        {
          content: { question: L("Kur skrenda McCallisterių šeima filme „Vienas namuose“?", "Where are the McCallisters flying to in Home Alone?"), options: [L("Į Londoną", "London"), L("Į Paryžių", "Paris"), L("Į Romą", "Rome"), L("Į Niujorką", "New York")] },
          secret: { correct: 1 },
        },
        {
          content: { question: L("Kiek iš viso dovanų gaunama dainoje „Twelve Days of Christmas“?", "How many gifts in total are given in “The Twelve Days of Christmas”?"), options: ["78", "144", "364", "12"] },
          secret: { correct: 2 },
        },
        {
          content: { question: L("Kas daroma iš aguonų Kūčioms?", "What is made from poppy seeds for Kūčios?"), options: [L("Aguonų pienas", "Poppy milk"), L("Kisielius", "Kissel"), L("Gira", "Kvass"), L("Šakotis", "Tree cake")] },
          secret: { correct: 0 },
        },
        {
          content: { question: L("Kurioje šalyje išpopuliarėjo Kalėdų eglutės tradicija?", "Which country popularised the Christmas tree tradition?"), options: [L("Vokietijoje", "Germany"), L("Suomijoje", "Finland"), L("Anglijoje", "England"), L("Italijoje", "Italy")] },
          secret: { correct: 0 },
        },
      ],
    },
    {
      game: "most_likely",
      title: L("Kas labiausiai tikėtina…", "Who's most likely to…"),
      items: [
        { content: { prompt: L("…suvalgys visus meduolius dar prieš Kalėdas?", "…eat all the gingerbread before Christmas?") } },
        { content: { prompt: L("…dovanas supakuos likus 5 minutėms?", "…wrap presents 5 minutes before handing them over?") } },
        { content: { prompt: L("…padovanos dovaną, kurią pats gavo pernai?", "…re-gift something they got last year?") } },
        { content: { prompt: L("…užmigs per Kalėdų filmą?", "…fall asleep during the Christmas movie?") } },
      ],
    },
    {
      game: "emoji",
      title: L("Jaustukų kinas", "Emoji cinema"),
      items: [
        { content: { emojis: "🏠👦😱🧔‍♂️🧔‍♂️" }, secret: { answers: ["Vienas namuose", "Home Alone"] } },
        { content: { emojis: "💚😠🎄🐕" }, secret: { answers: ["Grinčas", "The Grinch", "Grinch", "Kaip Grinčas pavogė Kalėdas"] } },
        { content: { emojis: "❄️👸👸⛄" }, secret: { answers: ["Ledo šalis", "Frozen"] } },
        { content: { emojis: "🚂🎅🔔❄️" }, secret: { answers: ["Poliarinis ekspresas", "The Polar Express", "Polar Express"] } },
        { content: { emojis: "🧝‍♂️🎄🗽" }, secret: { answers: ["Elfas", "Elf"] } },
      ],
    },
    {
      game: "race",
      title: L("Elnių lenktynės", "Reindeer race"),
      config: { taps: 80, seconds: 30 },
      items: [{ content: { label: L("Į Šiaurės ašigalį! 🏁", "To the North Pole! 🏁") } }],
    },
    {
      game: "estimate",
      title: L("Spėk skaičių", "Guess the number"),
      items: [
        { content: { question: L("Kiek km tiesia linija nuo Vilniaus iki Šiaurės ašigalio?", "How many km in a straight line from Vilnius to the North Pole?"), unit: "km" }, secret: { answer: 3925 } },
        { content: { question: L("Kuriais metais išleista daina „Jingle Bells“?", "In what year was “Jingle Bells” published?") }, secret: { answer: 1857 } },
        { content: { question: L("Kiek sekundžių turi gruodžio mėnuo?", "How many seconds are there in December?"), unit: "s" }, secret: { answer: 2678400 } },
      ],
    },
    {
      game: "bluff",
      title: L("Melas po eglute", "Fib under the tree"),
      items: [
        {
          content: { question: L("Norvegijoje Kūčių vakarą žmonės paslepia savo ___, kad jų nepavogtų raganos.", "In Norway on Christmas Eve, people hide their ___ so witches can't steal them.") },
          secret: { answer: L("šluotas", "brooms"), answers: ["šluotas", "šluotą", "brooms", "broom"] },
        },
        {
          content: { question: L("Japonijoje populiari Kalėdų vakarienė – maistas iš ___.", "In Japan a popular Christmas dinner comes from ___.") },
          secret: { answer: "KFC", answers: ["KFC", "Kentucky Fried Chicken"] },
        },
        {
          content: { question: L("Ukrainoje eglutės dažnai puošiamos dirbtiniais ___.", "In Ukraine, Christmas trees are often decorated with artificial ___.") },
          secret: { answer: L("voratinkliais", "spider webs"), answers: ["voratinkliais", "voratinkliai", "spider webs", "spiderwebs", "cobwebs"] },
        },
      ],
    },
    {
      game: "draw",
      title: L("Elfo eskizas", "Sketch the elf"),
      items: [
        { content: {}, secret: { answers: [L("Sniego senis", "Snowman"), "sniego senis", "snowman", "besmegenis"] } },
        { content: {}, secret: { answers: [L("Šiaurės elnias", "Reindeer"), "elnias", "šiaurės elnias", "reindeer"] } },
        { content: {}, secret: { answers: [L("Pirštinės", "Mittens"), "pirštinės", "pirštinė", "mittens", "mitten", "gloves"] } },
        { content: {}, secret: { answers: [L("Kalėdų Senelis", "Santa"), "kalėdų senelis", "senelis", "santa", "santa claus"] } },
      ],
    },
    {
      game: "photo",
      title: L("Foto medžioklė", "Photo hunt"),
      config: { seconds: 120, vote_seconds: 40 },
      items: [
        { content: { prompt: L("Nufotografuok keisčiausią daiktą šiame kambaryje!", "Photograph the weirdest object in this room!") } },
        { content: { prompt: L("Asmenukė su kuo daugiau žmonių ir kalėdine poza!", "A selfie with as many people as possible in a festive pose!") } },
      ],
    },
  ];
}

/**
 * Christmas without the quiz marathon: almost every round is about the people in the room
 * (who's most likely, drawing, fibs, photos) or a quick guess, with one music round.
 * Song start times sit on each video's most-replayed part (the chorus); all are embeddable.
 */
function partyPack(lang: Lang): SampleRound[] {
  const lt = lang === "lt";
  const L = (a: string, b: string) => (lt ? a : b);
  return [
    {
      game: "most_likely",
      title: L("Kas labiausiai tikėtina…", "Who's most likely to…"),
      items: [
        { content: { prompt: L("…suvalgys visus meduolius dar prieš Kalėdas?", "…eat all the gingerbread before Christmas?") } },
        { content: { prompt: L("…dovanas supakuos likus 5 minutėms?", "…wrap presents 5 minutes before handing them over?") } },
        { content: { prompt: L("…pirks dovanas kitiems, o grįš su dovana sau?", "…go shopping for others and come back with a present for themselves?") } },
        { content: { prompt: L("…pirmas pradės traukti kalėdines dainas?", "…be the first to start singing Christmas songs?") } },
        { content: { prompt: L("…užmigs per Kalėdų filmą?", "…fall asleep during the Christmas movie?") } },
        { content: { prompt: L("…pažadės nuo sausio sportuoti ir neišsilaikys nė savaitės?", "…promise to work out from January and not last a week?") } },
      ],
    },
    {
      game: "estimate",
      title: L("Daugiau ar mažiau?", "Higher or lower?"),
      items: [
        { content: { question: L("Kiek kojų iš viso turi Kalėdų Senelio elniai (8 elniai + Rudolfas)?", "How many legs do Santa's reindeer have in total (8 reindeer + Rudolph)?") }, secret: { answer: 36 } },
        { content: { question: L("Kiek dovanų iš viso gaunama dainoje „The Twelve Days of Christmas“?", "How many gifts in total are given in “The Twelve Days of Christmas”?") }, secret: { answer: 364 } },
        { content: { question: L("Kiek minučių trunka filmas „Vienas namuose“ (1990)?", "How many minutes long is Home Alone (1990)?"), unit: "min" }, secret: { answer: 103 } },
        { content: { question: L("Kiek km tiesia linija nuo Vilniaus iki Šiaurės ašigalio?", "How many km in a straight line from Vilnius to the North Pole?"), unit: "km" }, secret: { answer: 3925 } },
        { content: { question: L("Kiek sekundžių turi gruodžio mėnuo?", "How many seconds are there in December?"), unit: "s" }, secret: { answer: 2678400 } },
      ],
    },
    {
      game: "draw",
      title: L("Piešk ir spėk", "Draw and guess"),
      items: [
        { content: {}, secret: { answers: [L("Sniego senis", "Snowman"), "sniego senis", "besmegenis", "snowman"] } },
        { content: {}, secret: { answers: [L("Šiaurės elnias", "Reindeer"), "elnias", "šiaurės elnias", "reindeer"] } },
        { content: {}, secret: { answers: [L("Rogės", "Sleigh"), "rogės", "rogutės", "sleigh", "sled"] } },
        { content: {}, secret: { answers: [L("Meduolis", "Gingerbread"), "meduolis", "meduoliai", "meduolinis žmogeliukas", "gingerbread", "gingerbread man"] } },
        { content: {}, secret: { answers: [L("Pačiūžos", "Ice skates"), "pačiūžos", "pačiūža", "skates", "ice skates"] } },
        { content: {}, secret: { answers: [L("Varveklis", "Icicle"), "varveklis", "varvekliai", "icicle"] } },
        { content: {}, secret: { answers: [L("Kaminas", "Chimney"), "kaminas", "chimney"] } },
        { content: {}, secret: { answers: [L("Kalėdų Senelis", "Santa"), "kalėdų senelis", "senelis", "santa", "santa claus"] } },
      ],
    },
    {
      game: "race",
      title: L("Elnių lenktynės", "Reindeer race"),
      config: { taps: 80, seconds: 30 },
      items: [{ content: { label: L("Į Šiaurės ašigalį! 🏁", "To the North Pole! 🏁") } }],
    },
    {
      game: "song",
      title: L("Atspėk dainą", "Name that song"),
      config: { seconds: 25 },
      items: [
        { content: { youtube: "https://www.youtube.com/watch?v=yXQViqx6GMY", start: 53, clip: 12, options: ["Last Christmas", "All I Want for Christmas Is You", "Jingle Bell Rock", "Santa Baby"] }, secret: { correct: 1 } },
        { content: { youtube: "https://www.youtube.com/watch?v=pkPMzndNvpQ", start: 30, clip: 12, options: ["Kalėdų naktį tylią", "Laukiu Kalėdų", "Švęsim Kalėdas kartu", "Ateina Kalėdos"] }, secret: { correct: 2 } },
        { content: { youtube: "https://www.youtube.com/watch?v=E8gmARGvPlI", start: 0, clip: 12, options: ["Last Christmas", "Driving Home for Christmas", "Do They Know It's Christmas?", "Merry Christmas Everyone"] }, secret: { correct: 0 } },
        { content: { youtube: "https://www.youtube.com/watch?v=pLKtclgiE3c", start: 65, clip: 12, options: ["Vėl Kalėdos", "Šalta balta", "Baltos Kalėdos", "Velnias, man patinka Kalėdos"] }, secret: { correct: 3 } },
        { content: { youtube: "https://www.youtube.com/watch?v=nlR0MkrRklg", start: 7, clip: 12, options: ["Underneath the Tree", "Santa Tell Me", "Mistletoe", "Santa Baby"] }, secret: { correct: 1 } },
        { content: { youtube: "https://www.youtube.com/watch?v=VNIHnKdNcKU", start: 53, clip: 12, options: ["Kalėdos ištinka", "Tavo rankose per Kalėdas", "Nauji metai", "Kalėdinė naktis"] }, secret: { correct: 0 } },
      ],
    },
    {
      game: "bluff",
      title: L("Melas po eglute", "Fib under the tree"),
      items: [
        {
          content: { question: L("Norvegijoje Kūčių vakarą žmonės paslepia savo ___, kad jų nepavogtų raganos.", "In Norway on Christmas Eve, people hide their ___ so witches can't steal them.") },
          secret: { answer: L("šluotas", "brooms"), answers: ["šluotas", "šluotą", "šluotos", "brooms", "broom"] },
        },
        {
          content: { question: L("Japonijoje populiari Kalėdų vakarienė – maistas iš ___.", "In Japan a popular Christmas dinner comes from ___.") },
          secret: { answer: "KFC", answers: ["KFC", "Kentucky Fried Chicken"] },
        },
        {
          content: { question: L("Islandijoje sakoma, kad Kalėdų ___ suėda tuos, kurie negavo naujų drabužių.", "In Iceland they say the Yule ___ eats anyone who didn't get new clothes.") },
          secret: { answer: L("katinas", "cat"), answers: ["katinas", "katė", "katinu", "cat"] },
        },
        {
          content: { question: L("Katalonijoje vaikai muša lazdomis ___, kad šis „iškakotų“ dovanas.", "In Catalonia children beat a ___ with sticks so it will “poop out” presents.") },
          secret: { answer: L("rąstą", "log"), answers: ["rąstą", "rąstas", "medį", "pliauską", "kaladę", "log", "wooden log"] },
        },
      ],
    },
    {
      game: "photo",
      title: L("Foto medžioklė", "Photo hunt"),
      config: { seconds: 120, vote_seconds: 40 },
      items: [
        { content: { prompt: L("Asmenukė su kuo daugiau žmonių ir kalėdine poza!", "A selfie with as many people as possible in a festive pose!") } },
        { content: { prompt: L("Pastatyk iš to, kas po ranka, Kalėdų eglutę ir nufotografuok!", "Build a Christmas tree out of whatever is at hand and photograph it!") } },
      ],
    },
  ];
}

/** "Dial-up '98": the 90s, with a little Christmas. Every fact here is checkable. */
function ninetiesPack(lang: Lang): SampleRound[] {
  const lt = lang === "lt";
  const L = (a: string, b: string) => (lt ? a : b);
  return [
    {
      game: "quiz",
      title: L("Apšilimas: 90-ieji", "Warm-up: the 90s"),
      items: [
        { content: { question: L("Kuriais metais Lietuva atkūrė nepriklausomybę?", "In which year did Lithuania restore its independence?"), options: ["1988", "1990", "1991", "1993"] }, secret: { correct: 1 } },
        { content: { question: L("Kuri grupė 1996 m. išleido dainą „Wannabe“?", "Which group released “Wannabe” in 1996?"), options: ["Spice Girls", "All Saints", "TLC", "Destiny's Child"] }, secret: { correct: 0 } },
        { content: { question: L("Kuris žaidimų pultas pirmą kartą pasirodė 1994 m. Japonijoje?", "Which games console first launched in Japan in 1994?"), options: ["Nintendo 64", "Sega Dreamcast", "PlayStation", "Game Boy"] }, secret: { correct: 2 } },
        { content: { question: L("Kaip vadinosi virtualus augintinis kiaušinyje, kurį 1997 m. turėjo visi?", "What was the egg-shaped virtual pet everyone had in 1997?"), options: ["Furby", "Tamagotchi", "Pokémon", "Neopet"] }, secret: { correct: 1 } },
        { content: { question: L("Koks filmas 1998 m. laimėjo 11 „Oskarų“?", "Which film won 11 Oscars in 1998?"), options: [L("Titanikas", "Titanic"), L("Forestas Gampas", "Forrest Gump"), L("Matrica", "The Matrix"), L("Liūtas karalius", "The Lion King")] }, secret: { correct: 0 } },
      ],
    },
    {
      game: "emoji",
      title: L("90-ųjų kino vakaras", "90s movie night"),
      items: [
        { content: { emojis: "🏠👦😱🧔‍♂️🧔‍♂️" }, secret: { answers: ["Vienas namuose", "Home Alone"] } },
        { content: { emojis: "🦁👑🌅" }, secret: { answers: ["Liūtas karalius", "The Lion King", "Lion King"] } },
        { content: { emojis: "🚢🧊💔" }, secret: { answers: ["Titanikas", "Titanic"] } },
        { content: { emojis: "🦖🏝️🚙" }, secret: { answers: ["Juros periodo parkas", "Jurassic Park"] } },
        { content: { emojis: "🤠🚀🧸" }, secret: { answers: ["Žaislų istorija", "Toy Story"] } },
        { content: { emojis: "💊🕶️💻" }, secret: { answers: ["Matrica", "The Matrix", "Matrix"] } },
      ],
    },
    {
      game: "song",
      title: L("90-ųjų radijas", "90s radio"),
      config: { seconds: 25 },
      items: [
        { content: { youtube: "https://www.youtube.com/watch?v=ZyhrYis509A", start: 40, clip: 15, options: ["Blue (Da Ba Dee)", "Barbie Girl", "Boom, Boom, Boom, Boom!!", "Dr. Jones"] }, secret: { correct: 1 } },
        { content: { youtube: "https://www.youtube.com/watch?v=4fndeDfaWCg", start: 50, clip: 15, options: ["I Want It That Way", "Tearin' Up My Heart", "No Matter What", "As Long as You Love Me"] }, secret: { correct: 0 } },
        { content: { youtube: "https://www.youtube.com/watch?v=HEXWRTEbj1I", start: 30, clip: 15, options: ["Rhythm Is a Dancer", "Mr. Vain", "What Is Love", "Be My Lover"] }, secret: { correct: 2 } },
      ],
    },
    {
      game: "most_likely",
      title: L("Kas labiausiai tikėtina…", "Who's most likely to…"),
      items: [
        { content: { prompt: L("…vis dar turi dėžę VHS kasečių?", "…still owns a box of VHS tapes?") } },
        { content: { prompt: L("…šoktų „Macarena“ be jokio raginimo?", "…dance the Macarena without being asked?") } },
        { content: { prompt: L("…laimėtų „Snake“ varžybas senoje Nokia?", "…win a Snake tournament on an old Nokia?") } },
        { content: { prompt: L("…dar moka mintinai „Ice Ice Baby“ žodžius?", "…still knows all the words to “Ice Ice Baby”?") } },
      ],
    },
    {
      game: "race",
      title: L("Modemo lenktynės", "Modem race"),
      config: { taps: 80, seconds: 30 },
      items: [{ content: { label: L("Jungiamės prie interneto… spausk!", "Dialing up… tap!") } }],
    },
    {
      game: "bluff",
      title: L("Melas iš 90-ųjų", "90s fibs"),
      items: [
        {
          content: { question: L("1995 m. pirmasis per „eBay“ parduotas daiktas buvo sugedęs ___.", "The first item ever sold on eBay, in 1995, was a broken ___.") },
          secret: { answer: L("lazerinis žymeklis", "laser pointer"), answers: ["lazerinis žymeklis", "lazerinė rodyklė", "lazeris", "laser pointer", "laser"] },
        },
        {
          content: { question: L("1996 m. klonuota avis Dolly pavadinta dainininkės ___ garbei.", "Dolly, the sheep cloned in 1996, was named after the singer ___.") },
          secret: { answer: "Dolly Parton", answers: ["Dolly Parton", "Parton"] },
        },
        {
          content: { question: L("Pavadinimas „Tamagotchi“ sujungia japonišką žodį „kiaušinis“ ir angliškai skambantį ___.", "The name “Tamagotchi” blends the Japanese word for “egg” with ___.") },
          secret: { answer: L("„watch“ (laikrodis)", "“watch”"), answers: ["watch", "laikrodis", "laikrodi", "uotchi", "watch (laikrodis)"] },
        },
      ],
    },
    {
      game: "estimate",
      title: L("Spėk skaičių", "Guess the number"),
      items: [
        { content: { question: L("Kiek kilobaitų telpa į 3,5 colio diskelį?", "How many kilobytes fit on a 3.5-inch floppy disk?"), unit: "KB" }, secret: { answer: 1440 } },
        { content: { question: L("Kuriais metais įkurta „Google“?", "In which year was Google founded?") }, secret: { answer: 1998 } },
        { content: { question: L("Kiek sezonų turi serialas „Draugai“?", "How many seasons does “Friends” have?") }, secret: { answer: 10 } },
      ],
    },
    {
      game: "draw",
      title: L("Piešiame 90-uosius", "Draw the 90s"),
      items: [
        { content: {}, secret: { answers: [L("Diskelis", "Floppy disk"), "diskelis", "diskas", "floppy", "floppy disk", "disketė"] } },
        { content: {}, secret: { answers: [L("Kasetė", "Cassette"), "kasetė", "kasete", "cassette", "tape", "vhs"] } },
        { content: {}, secret: { answers: ["Tamagotchi", "tamagočis", "tamagotchi", "tamagotchis"] } },
        { content: {}, secret: { answers: [L("Riedlentė", "Skateboard"), "riedlentė", "riedlente", "skateboard", "skate"] } },
      ],
    },
    {
      game: "photo",
      title: L("Foto medžioklė", "Photo hunt"),
      config: { seconds: 120, vote_seconds: 40 },
      items: [
        { content: { prompt: L("Nufotografuok ką nors, kas 90-aisiais būtų buvę labai kieta!", "Photograph something that would have been really cool in the 90s!") } },
        { content: { prompt: L("Atkurk 90-ųjų grupės nuotrauką: visi į kadrą, rimti veidai!", "Recreate a 90s band photo: everyone in, serious faces!") } },
      ],
    },
  ];
}

/** Lithuania: history, places, food, basketball. Every fact here is checkable. */
function lithuaniaPack(lang: Lang): SampleRound[] {
  const lt = lang === "lt";
  const L = (a: string, b: string) => (lt ? a : b);
  return [
    {
      game: "quiz",
      title: L("Apšilimas: Lietuva", "Warm-up: Lithuania"),
      items: [
        { content: { question: L("Kuriais metais Lietuva įstojo į Europos Sąjungą?", "In which year did Lithuania join the European Union?"), options: ["1999", "2002", "2004", "2007"] }, secret: { correct: 2 } },
        { content: { question: L("Kuris miestas tarpukariu buvo laikinoji sostinė?", "Which city was Lithuania's temporary capital between the wars?"), options: [L("Klaipėda", "Klaipėda"), L("Kaunas", "Kaunas"), L("Šiauliai", "Šiauliai"), L("Trakai", "Trakai")] }, secret: { correct: 1 } },
        { content: { question: L("Kaip vadinasi aukščiausia Lietuvos kalva?", "What is the highest hill in Lithuania called?"), options: [L("Juozapinė", "Juozapinė"), L("Aukštojas", "Aukštojas"), L("Medvėgalis", "Medvėgalis"), L("Gedimino kalnas", "Gediminas Hill")] }, secret: { correct: 1 } },
        { content: { question: L("Kiek kartų Lietuvos vyrų krepšinio rinktinė tapo Europos čempione?", "How many times have Lithuania's men won the EuroBasket?"), options: ["1", "2", "3", "4"] }, secret: { correct: 2 } },
        { content: { question: L("Kuriais metais Lietuva pirmą kartą dalyvavo „Eurovizijoje“?", "In which year did Lithuania first take part in Eurovision?"), options: ["1994", "1999", "2001", "2006"] }, secret: { correct: 0 } },
      ],
    },
    {
      game: "emoji",
      title: L("Lietuva jaustukais", "Lithuania in emoji"),
      items: [
        { content: { emojis: "🥔🎈🥓" }, secret: { answers: ["Cepelinai", "cepelinas", "didžkukuliai", "zeppelins", "zeppelin"] } },
        { content: { emojis: "🌳🍰🔥" }, secret: { answers: ["Šakotis", "sakotis", "tree cake", "šakočiai"] } },
        { content: { emojis: "🏰🏝️🛶" }, secret: { answers: ["Trakų pilis", "Trakai", "Trakai castle", "Trakų salos pilis"] } },
        { content: { emojis: "✝️✝️✝️⛰️" }, secret: { answers: ["Kryžių kalnas", "Hill of Crosses"] } },
        { content: { emojis: "🩷🥣🥒🥶" }, secret: { answers: ["Šaltibarščiai", "cold beet soup", "cold borscht", "pink soup"] } },
        { content: { emojis: "👸🐍🌲" }, secret: { answers: ["Eglė žalčių karalienė", "Eglė", "Egle the Queen of Serpents", "Queen of Serpents"] } },
      ],
    },
    {
      game: "most_likely",
      title: L("Kas labiausiai tikėtina…", "Who's most likely to…"),
      items: [
        { content: { prompt: L("…per Jonines visą naktį ieškos paparčio žiedo?", "…spend all of Midsummer night looking for the fern flower?") } },
        { content: { prompt: L("…valgytų cepelinus pusryčiams?", "…eat cepelinai for breakfast?") } },
        { content: { prompt: L("…per krepšinio rungtynes rėks „Lietuva!“ garsiausiai?", "…shout “Lietuva!” loudest during a basketball game?") } },
        { content: { prompt: L("…kasmet atostogaus Palangoje, nors žada išvykti į užsienį?", "…holiday in Palanga every year despite promising to go abroad?") } },
      ],
    },
    {
      game: "bluff",
      title: L("Tikra ar išgalvota?", "Real or made up?"),
      items: [
        {
          content: { question: L("Užupio respublikos konstitucijoje parašyta: „Šuo turi teisę būti ___“.", "The constitution of the Republic of Užupis says: “A dog has the right to be ___”.") },
          secret: { answer: L("šunimi", "a dog"), answers: ["šunimi", "šuo", "šunim", "a dog", "dog"] },
        },
        {
          content: { question: L("1995 m. Vilniuje atidengtas paminklas amerikiečių muzikantui ___.", "In 1995 Vilnius unveiled a monument to the American musician ___.") },
          secret: { answer: "Frank Zappa", answers: ["Frank Zappa", "Frankas Zappa", "Zappa", "Frankui Zappai"] },
        },
        {
          content: { question: L("1992 m. olimpiadoje Lietuvos krepšininkų marškinėlius rėmė roko grupė ___.", "At the 1992 Olympics, the Lithuanian basketball team's T-shirts were sponsored by the rock band ___.") },
          secret: { answer: "Grateful Dead", answers: ["Grateful Dead", "the Grateful Dead"] },
        },
        {
          content: { question: L("Kalbininkai lietuvių kalbą dažnai lygina su senovine ___ kalba.", "Linguists often compare Lithuanian with the ancient ___ language.") },
          secret: { answer: L("sanskrito", "Sanskrit"), answers: ["sanskrito", "sanskritas", "sanskrit"] },
        },
      ],
    },
    {
      game: "estimate",
      title: L("Spėk skaičių", "Guess the number"),
      items: [
        { content: { question: L("Kiek metrų aukščio Vilniaus televizijos bokštas?", "How tall is the Vilnius TV Tower, in metres?"), unit: "m" }, secret: { answer: 326 } },
        { content: { question: L("Kuriais metais Vilnius pirmą kartą paminėtas Gedimino laiškuose?", "In which year was Vilnius first mentioned, in Gediminas' letters?") }, secret: { answer: 1323 } },
        { content: { question: L("Kiek kilometrų ilgio yra visa Kuršių nerija?", "How long is the whole Curonian Spit, in km?"), unit: "km" }, secret: { answer: 98 } },
        { content: { question: L("Koks Lietuvos plotas kvadratiniais kilometrais?", "What is Lithuania's area in square kilometres?"), unit: "km²" }, secret: { answer: 65300 } },
      ],
    },
    {
      game: "race",
      title: L("Lenktynės į pajūrį", "Race to the seaside"),
      config: { taps: 80, seconds: 30 },
      items: [{ content: { label: L("Kas pirmas į Palangą! 🏖️", "First one to Palanga! 🏖️") } }],
    },
    {
      game: "draw",
      title: L("Piešiame Lietuvą", "Draw Lithuania"),
      items: [
        { content: {}, secret: { answers: [L("Gandras", "Stork"), "gandras", "gandrai", "stork", "baltasis gandras"] } },
        { content: {}, secret: { answers: [L("Cepelinas", "Cepelinas"), "cepelinas", "cepelinai", "zeppelin", "didžkukulis"] } },
        { content: {}, secret: { answers: [L("Gintaras", "Amber"), "gintaras", "gintarai", "amber"] } },
        { content: {}, secret: { answers: [L("Krepšinis", "Basketball"), "krepšinis", "krepšinio kamuolys", "kamuolys", "basketball"] } },
      ],
    },
    {
      game: "photo",
      title: L("Foto medžioklė", "Photo hunt"),
      config: { seconds: 120, vote_seconds: 40 },
      items: [
        { content: { prompt: L("Nufotografuok patį lietuviškiausią daiktą šiame kambaryje!", "Photograph the most Lithuanian thing in this room!") } },
        { content: { prompt: L("Grupinė nuotrauka: krepšinio rinktinės pergalės poza!", "Group photo: the national basketball team's victory pose!") } },
      ],
    },
  ];
}

/** Pop culture: films, series, music, games. Every fact here is checkable. */
function popPack(lang: Lang): SampleRound[] {
  const lt = lang === "lt";
  const L = (a: string, b: string) => (lt ? a : b);
  return [
    {
      game: "quiz",
      title: L("Apšilimas: pop kultūra", "Warm-up: pop culture"),
      items: [
        { content: { question: L("Kaip vadinasi Hario Poterio burtų mokykla?", "What is Harry Potter's school of witchcraft and wizardry called?"), options: [L("Hogvartsas", "Hogwarts"), L("Durmstrangas", "Durmstrang"), L("Beauxbatons", "Beauxbatons"), L("Ilvermornis", "Ilvermorny")] }, secret: { correct: 0 } },
        { content: { question: L("Kuri šalis laimėjo „Euroviziją“ 2024 m.?", "Which country won Eurovision 2024?"), options: [L("Kroatija", "Croatia"), L("Šveicarija", "Switzerland"), L("Ukraina", "Ukraine"), L("Italija", "Italy")] }, secret: { correct: 1 } },
        { content: { question: L("Kuris serialas: žaidėjai žaliais sportiniais kostiumais žaidžia vaikiškus žaidimus dėl pinigų?", "Which series has players in green tracksuits playing children's games for money?"), options: ["Squid Game", "Money Heist", "Wednesday", "Alice in Borderland"] }, secret: { correct: 0 } },
        { content: { question: L("Kuris piktadarys sako „I am inevitable“?", "Which villain says “I am inevitable”?"), options: [L("Lokis", "Loki"), L("Tanosas", "Thanos"), L("Darthas Veideris", "Darth Vader"), L("Ultronas", "Ultron")] }, secret: { correct: 1 } },
        { content: { question: L("Kaip vadinosi Taylor Swift 2023–2024 m. koncertinis turas?", "What was Taylor Swift's 2023–2024 concert tour called?"), options: ["The Eras Tour", "Reputation Tour", "1989 World Tour", "Lover Fest"] }, secret: { correct: 0 } },
      ],
    },
    {
      game: "song",
      title: L("Atspėk hitą", "Name that hit"),
      config: { seconds: 25 },
      items: [
        { content: { youtube: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", start: 43, clip: 15, options: ["Never Gonna Give You Up", "Together Forever", "Take On Me", "Don't You Want Me"] }, secret: { correct: 0 } },
        { content: { youtube: "https://www.youtube.com/watch?v=9bZkp7q19f0", start: 65, clip: 15, options: ["Gentleman", "Gangnam Style", "Dynamite", "Fantastic Baby"] }, secret: { correct: 1 } },
        { content: { youtube: "https://www.youtube.com/watch?v=OPf0YbXqDm0", start: 20, clip: 15, options: ["24K Magic", "Treasure", "Uptown Funk", "Get Lucky"] }, secret: { correct: 2 } },
        { content: { youtube: "https://www.youtube.com/watch?v=kJQP7kiw5Fk", start: 60, clip: 15, options: ["Bailando", "Despacito", "Mi Gente", "Gasolina"] }, secret: { correct: 1 } },
        { content: { youtube: "https://www.youtube.com/watch?v=fJ9rUzIMcZQ", start: 2, clip: 15, options: ["We Will Rock You", "Don't Stop Me Now", "Bohemian Rhapsody", "Somebody to Love"] }, secret: { correct: 2 } },
      ],
    },
    {
      game: "emoji",
      title: L("Kino vakaras", "Movie night"),
      items: [
        { content: { emojis: "🧙‍♂️💍🌋" }, secret: { answers: ["Žiedų valdovas", "The Lord of the Rings", "Lord of the Rings"] } },
        { content: { emojis: "🍫🏭🎩" }, secret: { answers: ["Čarlis ir šokolado fabrikas", "Charlie and the Chocolate Factory", "Willy Wonka", "Wonka"] } },
        { content: { emojis: "👻🚫🔫" }, secret: { answers: ["Vaiduoklių medžiotojai", "Ghostbusters"] } },
        { content: { emojis: "🧪👨‍🏫🚐💰" }, secret: { answers: ["Bręstantis blogis", "Breaking Bad"] } },
        { content: { emojis: "👱‍♀️🩷👠🏖️" }, secret: { answers: ["Barbė", "Barbie"] } },
        { content: { emojis: "🕷️🧑🏙️" }, secret: { answers: ["Žmogus-voras", "Žmogus voras", "Spider-Man", "Spiderman"] } },
      ],
    },
    {
      game: "bluff",
      title: L("Užkulisių faktai", "Behind the scenes"),
      items: [
        {
          content: { question: L("Peliukas Mikis iš pradžių turėjo vadintis ___.", "Mickey Mouse was originally going to be called ___.") },
          secret: { answer: L("Mortimeris", "Mortimer"), answers: ["Mortimeris", "Mortimer", "Mortimer Mouse"] },
        },
        {
          content: { question: L("Pirmasis „YouTube“ vaizdo įrašas (2005 m.) nufilmuotas ___.", "The first YouTube video (2005) was filmed at ___.") },
          secret: { answer: L("zoologijos sode", "the zoo"), answers: ["zoologijos sode", "zoo", "zoosode", "the zoo", "a zoo"] },
        },
        {
          content: { question: L("„Pac-Man“ forma įkvėpta ___, iš kurios išimtas vienas gabalas.", "Pac-Man's shape was inspired by a ___ with one slice missing.") },
          secret: { answer: L("picos", "pizza"), answers: ["picos", "pica", "pizza"] },
        },
      ],
    },
    {
      game: "estimate",
      title: L("Spėk skaičių", "Guess the number"),
      items: [
        { content: { question: L("Kuriais metais pasirodė pirmasis „Žvaigždžių karų“ filmas?", "In which year was the first Star Wars film released?") }, secret: { answer: 1977 } },
        { content: { question: L("Kiek metų buvo Leonardo DiCaprio, kai jis pagaliau gavo „Oskarą“?", "How old was Leonardo DiCaprio when he finally won an Oscar?") }, secret: { answer: 41 } },
        { content: { question: L("Kiek minučių trunka filmas „Titanikas“?", "How many minutes long is the film Titanic?"), unit: "min" }, secret: { answer: 194 } },
      ],
    },
    {
      game: "most_likely",
      title: L("Kas labiausiai tikėtina…", "Who's most likely to…"),
      items: [
        { content: { prompt: L("…pažiūrės visą sezoną per vieną naktį?", "…binge a whole season in one night?") } },
        { content: { prompt: L("…atpažins dainą iš pirmų trijų sekundžių?", "…recognise a song from the first three seconds?") } },
        { content: { prompt: L("…pirmas iškristų iš realybės šou?", "…be the first one voted off a reality show?") } },
        { content: { prompt: L("…verks per animacinį filmą?", "…cry during an animated film?") } },
      ],
    },
    {
      game: "draw",
      title: L("Piešiame herojus", "Draw the characters"),
      items: [
        { content: {}, secret: { answers: [L("Šrekas", "Shrek"), "šrekas", "shrek"] } },
        { content: {}, secret: { answers: ["Pac-Man", "pacman", "pakmenas", "pacmanas"] } },
        { content: {}, secret: { answers: [L("Minionas", "Minion"), "minionas", "minionai", "minion", "minions"] } },
        { content: {}, secret: { answers: ["Pikachu", "pikačiu", "pikachu", "pokemonas", "pokemon"] } },
      ],
    },
    {
      game: "photo",
      title: L("Foto medžioklė", "Photo hunt"),
      config: { seconds: 120, vote_seconds: 40 },
      items: [
        { content: { prompt: L("Atkurk garsaus filmo plakatą!", "Recreate a famous film poster!") } },
        { content: { prompt: L("Albumo viršelis: jūs – nauja pop grupė!", "Album cover: you're a brand-new pop band!") } },
      ],
    },
  ];
}

/** Just for laughs: weird-but-true facts and silly prompts. Every fact here is checkable. */
function funnyPack(lang: Lang): SampleRound[] {
  const lt = lang === "lt";
  const L = (a: string, b: string) => (lt ? a : b);
  return [
    {
      game: "quiz",
      title: L("Keista, bet tiesa", "Weird but true"),
      items: [
        { content: { question: L("Kuris gyvūnas negali šokti?", "Which animal can't jump?"), options: [L("Dramblys", "Elephant"), L("Kengūra", "Kangaroo"), L("Ožka", "Goat"), L("Katė", "Cat")] }, secret: { correct: 0 } },
        { content: { question: L("Kiek širdžių turi aštuonkojis?", "How many hearts does an octopus have?"), options: ["1", "2", "3", "8"] }, secret: { correct: 2 } },
        { content: { question: L("Kokios spalvos yra baltojo lokio oda?", "What colour is a polar bear's skin?"), options: [L("Balta", "White"), L("Rožinė", "Pink"), L("Juoda", "Black"), L("Pilka", "Grey")] }, secret: { correct: 2 } },
        { content: { question: L("Koks yra Škotijos nacionalinis gyvūnas?", "What is Scotland's national animal?"), options: [L("Liūtas", "Lion"), L("Elnias", "Stag"), L("Vienaragis", "Unicorn"), L("Erelis", "Eagle")] }, secret: { correct: 2 } },
        { content: { question: L("Kuris iš šių botaniškai yra uoga?", "Which of these is botanically a berry?"), options: [L("Braškė", "Strawberry"), L("Bananas", "Banana"), L("Avietė", "Raspberry"), L("Vyšnia", "Cherry")] }, secret: { correct: 1 } },
      ],
    },
    {
      game: "most_likely",
      title: L("Kas labiausiai tikėtina…", "Who's most likely to…"),
      items: [
        { content: { prompt: L("…nusiųs žinutę ne tam žmogui?", "…send a text to the wrong person?") } },
        { content: { prompt: L("…juoksis iš savo anekdoto dar jo nepabaigęs?", "…laugh at their own joke before finishing it?") } },
        { content: { prompt: L("…mokytoją pavadins „mama“?", "…call the teacher “mum”?") } },
        { content: { prompt: L("…ilgiausiai išgyvens zombių apokalipsę?", "…survive the zombie apocalypse the longest?") } },
        { content: { prompt: L("…užmigs pirmas šį vakarą?", "…fall asleep first tonight?") } },
      ],
    },
    {
      game: "bluff",
      title: L("Melas ar tiesa?", "Fib or fact?"),
      items: [
        {
          content: { question: L("Vombatų išmatos yra ___ formos.", "Wombat poo is shaped like a ___.") },
          secret: { answer: L("kubo", "cube"), answers: ["kubo", "kubas", "kubeliai", "kubelio", "cube", "cubes", "kubiukai"] },
        },
        {
          content: { question: L("Jūrų ūdros miegodamos laikosi už ___, kad nenuplauktų viena nuo kitos.", "Sea otters hold ___ while they sleep so they don't drift apart.") },
          secret: { answer: L("rankų", "hands"), answers: ["rankų", "rankos", "letenų", "letenos", "hands", "paws"] },
        },
        {
          content: { question: L("Burbuliukinė plėvelė iš pradžių buvo kuriama kaip ___.", "Bubble wrap was originally invented as ___.") },
          secret: { answer: L("sienų tapetai", "wallpaper"), answers: ["sienų tapetai", "tapetai", "tapetas", "wallpaper", "textured wallpaper"] },
        },
      ],
    },
    {
      game: "estimate",
      title: L("Spėk skaičių", "Guess the number"),
      items: [
        { content: { question: L("Kiek dešrainių per 10 minučių suvalgė Nathan's konkurso rekordininkas Joey Chestnut?", "How many hot dogs did Joey Chestnut eat in 10 minutes to set the Nathan's contest record?") }, secret: { answer: 76 } },
        { content: { question: L("Kiek minučių truko trumpiausias istorijoje karas (Anglija prieš Zanzibarą, 1896 m.)?", "How many minutes did history's shortest war last (Britain vs Zanzibar, 1896)?"), unit: "min" }, secret: { answer: 38 } },
        { content: { question: L("Kiek valandų per parą vidutiniškai miega koala?", "How many hours a day does a koala sleep on average?"), unit: L("val.", "h") }, secret: { answer: 20 } },
      ],
    },
    {
      game: "race",
      title: L("Skubios lenktynės", "Urgent race"),
      config: { taps: 80, seconds: 30 },
      items: [{ content: { label: L("Kas pirmas į tualetą! 🚽", "First one to the toilet! 🚽") } }],
    },
    {
      game: "draw",
      title: L("Kvaili piešiniai", "Silly sketches"),
      items: [
        { content: {}, secret: { answers: [L("Vienaragis", "Unicorn"), "vienaragis", "unicorn"] } },
        { content: {}, secret: { answers: [L("Tualetinis popierius", "Toilet paper"), "tualetinis popierius", "tualetinis", "toilet paper", "toilet roll"] } },
        { content: {}, secret: { answers: [L("Pingvinas", "Penguin"), "pingvinas", "penguin"] } },
        { content: {}, secret: { answers: [L("Ananasas", "Pineapple"), "ananasas", "pineapple"] } },
      ],
    },
    {
      game: "photo",
      title: L("Foto medžioklė", "Photo hunt"),
      config: { seconds: 120, vote_seconds: 40 },
      items: [
        { content: { prompt: L("Tavo dramatiškiausia veido išraiška!", "Your most dramatic face!") } },
        { content: { prompt: L("Pastatyk skulptūrą iš daiktų ant stalo!", "Build a sculpture out of things on the table!") } },
        { content: { prompt: L("Nufotografuok daiktą, kuris atrodo, lyg turėtų veidą!", "Photograph an object that looks like it has a face!") } },
      ],
    },
  ];
}
