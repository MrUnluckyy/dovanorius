import type { GameKind, ItemContent, ItemSecret, RoundConfig } from "@/lib/party/types";

export type Lang = "lt" | "en";

export type SampleRound = {
  game: GameKind;
  title: string;
  config?: RoundConfig;
  items: { content: ItemContent; secret?: ItemSecret }[];
};

/** A ready-to-play evening (≈ 60–75 min for 8–12 people). Edit freely in the editor. */
export function samplePack(lang: Lang, skin: string = "noriuto"): SampleRound[] {
  return skin === "nineties" ? ninetiesPack(lang) : christmasPack(lang);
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
      title: L("Kalėdų radijas", "Christmas radio"),
      config: { seconds: 25 },
      items: [
        {
          content: { youtube: "https://www.youtube.com/watch?v=yXQViqx6GMY", start: 55, clip: 15, options: ["All I Want for Christmas Is You", "Last Christmas", "Jingle Bell Rock", "Rockin' Around the Christmas Tree"] },
          secret: { correct: 0 },
        },
        {
          content: { youtube: "https://www.youtube.com/watch?v=E8gmARGvPlI", start: 20, clip: 15, options: ["Driving Home for Christmas", "Do They Know It's Christmas?", "Last Christmas", "Merry Xmas Everybody"] },
          secret: { correct: 2 },
        },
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
          content: { question: L("Pirmoji pasaulyje SMS žinutė, išsiųsta 1992 m. gruodį, buvo „___“.", "The world's first SMS, sent in December 1992, said “___”.") },
          secret: { answer: "Merry Christmas", answers: ["Merry Christmas", "Linksmų Kalėdų", "Linksmu Kaledu"] },
        },
        {
          content: { question: L("1996 m. klonuota avis Dolly pavadinta dainininkės ___ garbei.", "Dolly, the sheep cloned in 1996, was named after the singer ___.") },
          secret: { answer: "Dolly Parton", answers: ["Dolly Parton", "Parton"] },
        },
        {
          content: { question: L("Pavadinimas „Tamagotchi“ sujungia japonišką žodį „kiaušinis“ ir angliškai skambantį ___.", "The name “Tamagotchi” blends the Japanese word for “egg” with ___.") },
          secret: { answer: L("„watch“ (laikrodis)", "“watch”"), answers: ["watch", "laikrodis", "laikrodi", "uotchi"] },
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
