// PROTOTYPE, throwaway. Sample content from prototype/ui-refresh.
// PROTOTYPE, throwaway. Sample content, hand-made in the shape the generators produce.
// <漢字:よみ|okurigana|gloss> is a Word, [id|text] is a Grammar Point in a text.
// card: columns on the grab card. s: [before, target, after, English, alternates that are also good Japanese].

const TE = (me) => ["teiru", "tekudasai", "temoii"].filter((x) => x !== me);

const POINTS = [
  { id: "nagara", card: ["ながら"], en: "while doing", form: "Verb ます-stem + ながら", ja: "二つの動作を同時にすることを表す。", m: "Young", s: [
    ["<音楽:おんがく>を<聞:き>き", "ながら", "<勉強:べんきょう>します。", "I study while listening to music."],
    ["<母:はは>は<歌:うた>い", "ながら", "<料理:りょうり>を<作:つく>ります。", "My mother cooks while singing."],
    ["テレビを<見:み>", "ながら", "ご<飯:はん>を<食:た>べます。", "I eat while watching TV."]] },
  { id: "made", card: ["まで"], en: "until, as far as", form: "Noun + まで", ja: "時間や場所の終わりを表す。", m: "Mature", s: [
    ["<家:いえ>から<駅:えき>", "まで", "<歩:ある>きます。", "I walk from home to the station."],
    ["<九時:くじ>から<五時:ごじ>", "まで", "<働:はたら>きます。", "I work from nine to five."],
    ["<東京:とうきょう>から<大阪:おおさか>", "まで", "<新幹線:しんかんせん>で<行:い>きます。", "I take the bullet train from Tokyo to Osaka."]] },
  { id: "yori", card: ["より"], en: "than", form: "Noun + より", ja: "二つのものを比べるとき、比べる相手につける。", m: "Learning", s: [
    ["<犬:いぬ>", "より", "<猫:ねこ>のほうが<好:す>きです。", "I like cats more than dogs."],
    ["<今日:きょう>は<昨日:きのう>", "より", "<寒:さむ>いです。", "Today is colder than yesterday."],
    ["<電車:でんしゃ>はバス", "より", "<速:はや>いです。", "The train is faster than the bus."]] },
  { id: "tai", card: ["たい"], en: "want to do", form: "Verb ます-stem + たい", ja: "話す人がしたいと思っていることを表す。", m: "Young", s: [
    ["<日本:にほん>へ<行:い>き", "たい", "です。", "I want to go to Japan."],
    ["<冷:つめ>たい<水:みず>が<飲:の>み", "たい", "です。", "I want to drink cold water."],
    ["<今日:きょう>は<早:はや>く<寝:ね>", "たい", "です。", "I want to go to bed early today."]] },
  { id: "teiru", card: ["ています"], en: "is doing, is in a state", form: "Verb て-form + います", ja: "動作が続いていること、または結果の状態を表す。", m: "Mature", s: [
    ["<雨:あめ>がふっ", "ています", "から、うちにいます。", "It's raining, so I'm staying in."],
    ["<兄:あに>は<銀行:ぎんこう>で<働:はたら>い", "ています", "。", "My older brother works at a bank."],
    ["<弟:おとうと>は<今:いま>、テレビを<見:み>", "ています", "。", "My little brother is watching TV now."]] },
  { id: "tekudasai", card: ["てください"], en: "please do", form: "Verb て-form + ください", ja: "相手に何かをするように丁寧に頼む言い方。", m: "Mature", s: [
    ["ここに<名前:なまえ>を<書:か>い", "てください", "。", "Please write your name here.", TE("tekudasai")],
    ["ちょっと<待:ま>っ", "てください", "。", "Please wait a moment.", TE("tekudasai")],
    ["もう<一度:いちど><言:い>っ", "てください", "。", "Please say it one more time.", TE("tekudasai")]] },
  { id: "temoii", card: ["てもいい", "ですか"], en: "may I?", form: "Verb て-form + もいいですか", ja: "してもよいかどうか、相手に許可を求める言い方。", m: "Learning", s: [
    ["ここに<座:すわ>っ", "てもいいですか", "。", "May I sit here?", TE("temoii")],
    ["<写真:しゃしん>をとっ", "てもいいですか", "。", "May I take a photo?", TE("temoii")],
    ["トイレに<行:い>っ", "てもいいですか", "。", "May I go to the toilet?", TE("temoii")]] },
  { id: "kotoga", card: ["ことが", "できます"], en: "can do", form: "Verb dictionary form + ことができます", ja: "能力があること、または可能であることを表す。", m: "Relearning", s: [
    ["<私:わたし>は<漢字:かんじ>を<読:よ>む", "ことができます", "。", "I can read kanji."],
    ["<姉:あね>はピアノをひく", "ことができます", "。", "My older sister can play the piano."],
    ["ここで<切符:きっぷ>を<買:か>う", "ことができます", "。", "You can buy tickets here."]] },

  { id: "node", card: ["ので"], en: "because, so", form: "Plain form + ので (な-adjective or noun + なので)", ja: "理由や原因を丁寧に表す。", m: "New", s: [
    ["<熱:ねつ>がある", "ので", "、<学校:がっこう>を<休:やす>みます。", "I have a fever, so I'm taking the day off school."],
    ["ここは<静:しず>かな", "ので", "、<好:す>きです。", "I like it here because it's quiet."],
    ["<電車:でんしゃ>が<来:こ>ない", "ので", "、<歩:ある>いて<行:い>きます。", "The train isn't coming, so I'm going on foot."]] },
  { id: "takoto", card: ["たことが", "あります"], en: "have done before", form: "Verb た-form + ことがあります", ja: "過去に経験したことを表す。", m: "New", s: [
    ["<富士山:ふじさん>に<登:のぼ>っ", "たことがあります", "。", "I have climbed Mount Fuji."],
    ["<一度:いちど>だけ、<馬:うま>に<乗:の>っ", "たことがあります", "。", "I have ridden a horse just once."],
    ["<寿司:すし>を<作:つく>っ", "たことがあります", "。", "I have made sushi before."]] },
  { id: "tsumori", card: ["つもり", "です"], en: "plan to, intend to", form: "Verb dictionary form + つもりです", ja: "前から決めている予定や意志を表す。", m: "New", s: [
    ["<来年:らいねん>、<日本:にほん>に<行:い>く", "つもりです", "。", "I plan to go to Japan next year."],
    ["<夏休:なつやす>みに<本:ほん>をたくさん<読:よ>む", "つもりです", "。", "I intend to read a lot of books over the summer."],
    ["<今晩:こんばん>、<早:はや>く<寝:ね>る", "つもりです", "。", "I plan to go to bed early tonight."]] },

  { id: "maeni", card: ["前に"], en: "before doing", form: "Verb dictionary form + 前に", m: "Young", s: [["<寝:ね>る", "<前:まえ>に", "、<本:ほん>を<読:よ>みます。", "I read a book before I go to bed."]] },
  { id: "hoshii", card: ["ほしい"], en: "want (a thing)", form: "Noun + が + ほしい", m: "Mature", s: [["<新:あたら>しいかばんが", "ほしい", "です。", "I want a new bag."]] },
  { id: "shika", card: ["しか"], en: "only (with a negative)", form: "Noun + しか + negative", m: "Learning", s: [["<水:みず>", "しか", "ありません。", "There's only water."]] },
  { id: "mashou", card: ["ましょう"], en: "let's", form: "Verb ます-stem + ましょう", m: "Mature", s: [["<少:すこ>し<休:やす>み", "ましょう", "。", "Let's rest a little."]] },
  { id: "gaimasu", card: ["がいます"], en: "there is (someone)", form: "Person or animal + がいます", m: "Mature", s: [["<公園:こうえん>に<子:こ>ども", "がいます", "。", "There are children in the park."]] },
  { id: "atode", card: ["後で"], en: "after", form: "Verb た-form + 後で", m: "Young", s: [["ご<飯:はん>を<食:た>べた", "<後:あと>で", "、<散歩:さんぽ>します。", "I go for a walk after I eat."]] },
  { id: "masenka", card: ["ませんか"], en: "won't you? (invitation)", form: "Verb ます-stem + ませんか", m: "Young", s: [["<一緒:いっしょ>に<映画:えいが>を<見:み>", "ませんか", "。", "Won't you watch a film with me?"]] },

  { id: "wa", card: ["は"], en: "as for (topic)", form: "Noun + は", m: "Mature", s: [["<私:わたし>", "は", "<学生:がくせい>です。", "I am a student."]] },
  { id: "wo", card: ["を"], en: "marks what the verb acts on", form: "Noun + を", m: "Mature", s: [["<毎朝:まいあさ>、パン", "を", "<食:た>べます。", "I eat bread every morning."]] },
  { id: "kara", card: ["から"], en: "from; because", form: "Noun or sentence + から", m: "Mature", s: [["<授業:じゅぎょう>は<九時:くじ>", "から", "です。", "Class starts at nine."]] },
  { id: "ga", card: ["が"], en: "marks the subject", form: "Noun + が", m: "Mature", s: [["<空:そら>", "が", "きれいです。", "The sky is beautiful."]] },
  { id: "ya", card: ["や"], en: "and (among others)", form: "Noun + や + noun", m: "Young", s: [["りんご", "や", "みかんを<買:か>いました。", "I bought apples, oranges and so on."]] },
  { id: "deshou", card: ["でしょう"], en: "probably", form: "Plain form + でしょう", m: "Young", s: [["<明日:あした>は<雨:あめ>", "でしょう", "。", "It will probably rain tomorrow."]] },
  { id: "dake", card: ["だけ"], en: "only", form: "Noun + だけ", m: "Learning", s: [["<一人:ひとり>", "だけ", "<来:き>ました。", "Only one person came."]] },
  { id: "tekara", card: ["てから"], en: "after doing", form: "Verb て-form + から", m: "New", s: [["<手:て>を<洗:あら>っ", "てから", "<食:た>べます。", "I eat after washing my hands."]] },
  { id: "nakereba", card: ["なければ", "なりません"], en: "must do", form: "Verb ない-stem + なければなりません", m: "New", s: [["<早:はや>く<起:お>き", "なければなりません", "。", "I have to get up early."]] },
  { id: "tewaikemasen", card: ["ては", "いけません"], en: "must not do", form: "Verb て-form + はいけません", m: "New", s: [["ここでたばこを<吸:す>っ", "てはいけません", "。", "You must not smoke here."]] },
  { id: "tari", card: ["たり", "たり"], en: "do things like A and B", form: "Verb た-form + り, twice, + する", m: "New", s: [["<歌:うた>ったり<踊:おど>っ", "たり", "しました。", "We sang, danced and so on."]] },
  { id: "sugiru", card: ["すぎます"], en: "too much", form: "Stem + すぎます", m: "New", s: [["この<服:ふく>は<大:おお>き", "すぎます", "。", "These clothes are too big."]] },
  { id: "naru", card: ["なります"], en: "become", form: "い-adjective く / noun に + なります", m: "New", s: [["<春:はる>は<暖:あたた>かく", "なります", "。", "It gets warm in spring."]] },
  { id: "toki", card: ["とき"], en: "when", form: "Plain form + とき", m: "New", s: [["<子:こ>どもの", "とき", "、<海:うみ>の<近:ちか>くに<住:す>んでいました。", "When I was a child, I lived near the sea."]] },
];
const P = Object.fromEntries(POINTS.map((p) => [p.id, { ...p, title: p.card.join("") }]));

const REVIEWS = ["yori", "nagara", "tekudasai", "made", "kotoga", "teiru", "tai", "temoii"];
const BATCH = ["node", "takoto", "tsumori"];
const DECOYS = ["shika", "hoshii", "maeni", "mashou", "gaimasu", "atode", "masenka"];
const QUIZ_DECOYS = ["nagara", "yori", "hoshii", "made", "shika"];

const TEXTS = [
  { n: 1, title: "新しい町", en: "A new town", genre: "Diary", trust: "High", batch: ["teiru", "tekudasai", "tai", "ga"], read: true, lines: [
    "<私:わたし||I>は<先月:せんげつ||last month>、この<町:まち||town>に<来:き|ました|came>。",
    "<町:まち||town>は<小:ちい|さい|small>です[ga|が]、とても<きれい:||pretty, clean>です。",
    "<駅:えき||station>の<近:ちか|く|near>に、<古:ふる|い|old><パン屋:パンや||bakery>があります。",
    "<パン屋:パンや||bakery>の<人:ひと||person>は、いつも<笑:わら|っ|to smile, to laugh>[teiru|ています]。",
    "「ここに<名前:なまえ||name>を<書:か|い|to write>[tekudasai|てください]。」と、カードをくれました。",
    "<明日:あした||tomorrow>もパンを<買:か|い|to buy>[tai|たい]です。"] },
  { n: 2, title: "雨とコーヒー", en: "Rain and coffee", genre: "Story", trust: "Medium", batch: ["temoii", "yori", "nagara", "made"], read: true, lines: [
    "<朝:あさ||morning>から<雨:あめ||rain>がふっ[teiru|ています]。",
    "<かさ:||umbrella>がないから、<パン屋:パンや||bakery>で<外:そと||outside>を<見:み|ました|to look at>。",
    "「コーヒーを<飲:の|ん|to drink>[temoii|でもいいですか]。」と、<私:わたし||I>は<聞:き|きました|to ask>。",
    "「はい、どうぞ。」",
    "この<店:みせ||shop>では、パン[yori|より]コーヒーのほうが<安:やす|い|cheap>です。",
    "<昼:ひる||noon>[made|まで]、<本:ほん||book>を<読:よ|み|to read>[nagara|ながら]<待:ま|ちました|to wait>。"] },
  { n: 3, title: "駅の猫", en: "The cat at the station", genre: "Story", trust: "High", batch: ["teiru", "nagara", "yori", "made", "tai"], read: false, lines: [
    "<駅:えき||station>の<前:まえ||front>に、<白:しろ|い|white><猫:ねこ||cat>が<座:すわ|っ|to sit>[teiru|ています]。",
    "<毎朝:まいあさ||every morning>、<私:わたし||I>は<猫:ねこ||cat>を<見:み||to look at>[nagara|ながら]パンを<食:た|べます|to eat>。",
    "<今日:きょう||today>は<昨日:きのう||yesterday>[yori|より]<寒:さむ|い|cold>です。",
    "<猫:ねこ||cat>も<寒:さむ|い|cold>でしょう。",
    "「うちに<来:き||to come>ませんか。」",
    "でも、<猫:ねこ||cat>は<何:なに||what, nothing>も<言:い|いません|to say>。",
    "<電車:でんしゃ||train>の<時間:じかん||time>[made|まで]、<私:わたし||I>は<猫:ねこ||cat>の<横:よこ||beside>に<座:すわ|っ|to sit>[teiru|ていました]。",
    "いつか、この<猫:ねこ||cat>と<一緒:いっしょ||together>に<住:す|み|to live>[tai|たい]です。"] },
  { n: 4, title: "はじめての富士山", en: "Mount Fuji for the first time", genre: "Dialogue", trust: "High", batch: ["node", "takoto", "tsumori", "kotoga"], uses: ["takoto", "tsumori", "node", "yori", "kotoga", "nagara"], read: false, lines: [
    "「<富士山:ふじさん||Mount Fuji>に<登:のぼ|っ|to climb>[takoto|たことがあります]か。」と、<駅:えき||station>で<友:とも|だち|friend>が<聞:き|きました|to ask>。",
    "「いいえ、ありません。」",
    "「<夏休:なつやす|み|summer holiday>に<登:のぼ|る|to climb>[tsumori|つもりです]。<一緒:いっしょ||together>に<行:い|き|to go>ませんか。」",
    "<私:わたし||I>は<山:やま||mountain>が<好:す|きな|liked>[node|ので]、すぐ「はい」と<言:い|いました|to say>。",
    "でも、<富士山:ふじさん||Mount Fuji>は<学校:がっこう||school>の<山:やま||mountain>[yori|より]ずっと<高:たか|い|high>です。",
    "「<上:うえ||top>まで<登:のぼ|る|to climb>[kotoga|ことができます]か。」と、<私:わたし||I>は<聞:き|きました|to ask>。",
    "<今日:きょう||today>から、<音楽:おんがく||music>を<聞:き|き|to listen>[nagara|ながら]<毎日:まいにち||every day><歩:ある|く|to walk>[tsumori|つもりです]。",
    "<白:しろ|い|white><猫:ねこ||cat>が、<駅:えき||station>の<前:まえ||front>で<私:わたし||I>を<見:み||to look at>[teiru|ていました]。"] },
];
const TRUST = {
  High: ["確認済み", "Checked, nothing flagged"],
  Medium: ["修正済み", "One sentence was flagged and fixed"],
  Low: ["要注意", "Read with care, a fix did not pass"],
};
