// PROTOTYPE. The three cuts. Times are "<mark or click in the take>+/-seconds"; boxes are app pixels.
const card = (title, sub) => `<div class="card"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>`;

const a = (step, text) => `<div class="a-cap"><i>${step}</i><span>${text}</span></div>`;
const A_LEARN = "1 Learn";
const A_RECALL = "2 Recall";
const A_READ = "3 Read";
const A_KEEP = "4 Remember";
const lesson = { x: 480, y: 366, w: 960 };
const steps = { x: 760, y: 270, w: 860 };
const sheet = { x: 760, y: 330, w: 1040 };

const A = {
  file: "a-one-lesson.mp4",
  win: { x: 160, y: 36, w: 1600, h: 900, r: 18, css: "box-shadow:0 20px 60px rgba(0,0,0,.45)" },
  shots: [
    { dur: 3.2, html: card("Learn Japanese by<br>reading your own stories", "One lesson in ibbun, start to finish") },
    { take: "learn", from: "learn+0.1", to: "start+1.6", html: a(A_LEARN, "Start with three new patterns. A pattern is a small building block of a sentence.") },
    { take: "learn", from: "card-1+0.3", to: "turn-1+0.5", cam: [[0, null], [0.5, lesson]], html: a(A_LEARN, "This one is <b>ながら</b>, said “nagara”.") },
    { take: "learn", from: "turn-1+0.5", to: "next-card-1-0.6", cam: [[0, lesson]], html: a(A_LEARN, "It means <b>while</b>: “I cooked <b>while</b> listening to music.”") },
    { take: "learn", from: "turn-2-0.7", to: "next-card-2-0.6", cam: [[0, lesson]], html: a(A_LEARN, "<b>てしまう</b> is for regrets: “I <b>ended up</b> eating the whole cake.”") },
    { take: "learn", from: "turn-3-0.7", to: "to-quiz+0.2", cam: [[0, lesson], [2.8, null]], html: a(A_LEARN, "And <b>かもしれない</b> means <b>might</b>.") },
    { take: "learn", from: "quiz-1+0.1", to: "quiz-next-1-0.3", html: a(A_RECALL, "Now from memory. Which card fills the gap?") },
    { take: "learn", from: "quiz-take-2-1.2", to: "quiz-next-2-0.6", html: a(A_RECALL, "“I <b>ended up</b> eating the whole cake.” Right.") },
    { take: "learn", from: "writing+0.1", to: "writing+3.4", cam: [[0, null], [0.4, steps]], html: a(A_READ, "Then AI <b>writes you a new story</b>, built around the patterns you just learned.") },
    { take: "learn", from: "checking-0.2", to: "checking+2.4", cam: [[0, steps]], html: a(A_READ, "A second AI <b>checks the Japanese</b> before you see it.") },
    { take: "learn", from: "ready-0.1", to: "story-0.6", cam: [[0, steps], [0.6, null]], html: a(A_READ, "It’s a letter about a day at the sea. Nobody has read it before you.") },
    { take: "learn", from: "story-card:ながら-0.9", to: "story-card:てしまい-1", cam: [[0, sheet]], html: a(A_READ, "There’s <b>while</b>: “we drank coffee <b>while</b> looking at the sea.”") },
    { take: "learn", from: "story-card:てしまい-0.9", to: "story-card:かもしれない-1", cam: [[0, sheet]], html: a(A_READ, "There’s the regret: “I <b>ended up</b> losing my ticket.”") },
    { take: "learn", from: "story-card:かもしれない-0.9", to: "story-card:たほうがいい-1", cam: [[0, sheet]], html: a(A_READ, "And <b>might</b>: “it <b>might</b> not be there, but ask the station staff.”") },
    { take: "read", from: "word:電車-0.9", to: "word:電車+0.3", cam: [[0, sheet]], html: a(A_READ, "Stuck on a word? Tap it. <b>電車</b> is a train.") },
    { take: "read", from: "word:切符-3.2", to: "word:切符-1", cam: [[0, sheet]], html: a(A_READ, "Stuck on a word? Tap it. <b>電車</b> is a train.") },
    { take: "read", from: "understood:てしまい-1.4", to: "understood:てしまい+1.1", cam: [[0, sheet]], html: a(A_READ, "Mark what you understood, and what you didn’t.") },
    { take: "today", from: "take1-1.6", to: "next1-1.6", cam: [[0, null]], html: a(A_KEEP, "Every pattern comes back for review, shortly before you’d forget it.") },
    { take: "today", from: "take2-1", to: "next2-2.4", cam: [[0, null]], html: a(A_KEEP, "Every pattern comes back for review, shortly before you’d forget it.") },
    { take: "cards", from: "cards+0.6", to: "N1-shown+1.6", speed: 3.4, cursor: false, html: a("Then?", "686 patterns, from beginner (N5) to advanced (N1). Your stories grow too.") },
    { dur: 3, html: card("ibbun", "Learn it. Recall it. Read it in a story of your own.") },
  ],
};

const b = (text) => `<div class="b-cap"><span>${text}</span></div>`;
const col = (x, w, extra = {}) => ({ x, y: 106, w, h: 496, ...extra });
const line = (spot, dur, text) => ({ take: "learn", from: "story-0.4", to: "story-0.3", dur, cursor: false, spot: { ...spot, keep: true }, html: b(text) });
const B = {
  file: "b-can-you-read-this.mp4",
  win: { x: 152, y: 30, w: 1616, h: 909, r: 18 },
  shots: [
    { take: "learn", from: "story-0.4", to: "story-0.3", dur: 3, cursor: false, cam: [[0, { x: 560, y: 330, w: 900 }], [0.2, null]], html: b("Can you read this letter?") },
    { take: "learn", from: "story-0.4", to: "story-0.3", dur: 3, cursor: false, html: b("Not yet. But it was written so that <b>one learner could</b>.") },
    { dur: 2.2, html: card("Five minutes earlier") },
    { take: "learn", from: "card-1+0.2", to: "next-card-1-0.7", speed: 1.15, html: b("The learner meets <b>ながら</b>: doing one thing <b>while</b> doing another.") },
    { take: "learn", from: "turn-2-0.8", to: "next-card-2-0.7", speed: 1.15, html: b("<b>てしまう</b>: something you <b>ended up</b> doing, and regret.") },
    { take: "learn", from: "turn-3-0.8", to: "to-quiz-0.5", speed: 1.15, html: b("<b>かもしれない</b>: something that <b>might</b> be true.") },
    { take: "learn", from: "quiz-take-1-1.1", to: "quiz-next-1-1.2", html: b("A quick check from memory…") },
    { take: "learn", from: "quiz-take-2-0.8", to: "quiz-next-2-1.6", html: b("A quick check from memory…") },
    { take: "learn", from: "quiz-take-3-0.8", to: "quiz-next-3-1.6", html: b("A quick check from memory…") },
    { take: "learn", from: "writing+0.1", to: "writing+3.2", cam: [[0, null], [0.3, { x: 700, y: 300, w: 1000 }]], html: b("…and AI writes a new story around the patterns they know.") },
    { take: "learn", from: "checking-0.2", to: "checking+2.2", cam: [[0, { x: 700, y: 300, w: 1000 }]], html: b("A second AI checks it for mistakes.") },
    { take: "learn", from: "ready-0.1", to: "ready+5.2", cam: [[0, { x: 700, y: 300, w: 1000 }], [0.3, null]], html: b("Now read it again.") },
    line(col(739, 112), 2.4, "“Dear Yuki, thank you for today.”"),
    line(col(634, 104), 3.6, "“We took the train to the sea and drank coffee <b>while</b> looking at the water.”"),
    line(col(581, 52), 3, "“Before going home, I <b>ended up</b> losing my ticket.”"),
    line(col(478, 102), 3.8, "“You said: it <b>might</b> not be there, but you’<b>d better</b> ask the station staff.”"),
    line(col(422, 52), 2.4, "“We had to catch the six o’clock train.”"),
    line(col(367, 52), 2.6, "“I <b>tried</b> asking, and there it was.”"),
    line(col(262, 104), 2.8, "“Even if it rains, let’s go again. Kenta”"),
    { take: "learn", from: "story-card:たほうがいい-0.9", to: "story-card:たほうがいい+1.9", html: b("Forgot a pattern? Tap it.") },
    { take: "read", from: "word:電車-0.9", to: "word:電車+0.3", html: b("Never saw that word? Tap that too.") },
    { take: "read", from: "word:切符-3.2", to: "word:切符-1", html: b("Never saw that word? Tap that too.") },
    { dur: 3.4, html: card("Every few lessons,<br>a new story.", "Always written from the patterns you’ve learned.") },
    { take: "cards", from: "cards+0.6", to: "N1-shown+1.4", speed: 3.6, cursor: false, html: b("686 patterns, from beginner to advanced.") },
    { dur: 2.8, html: card("ibbun", "Learn Japanese by reading it.") },
  ],
};

const c = (when, title, body = "") => `<div class="c-col"><i>${when}</i><h2>${title}</h2>${body}</div>`;
const p = (text) => `<p>${text}</p>`;
const eq = (...parts) => `<div class="eq">${parts.join("")}</div>`;
const piece = (jp, en, key) => `<span class="${key ? "k" : ""}">${jp}<small>${en}</small></span>`;
const phoneSheet = { x: 195, y: 240, w: 390 };
const C = {
  file: "c-one-pattern.mp4",
  win: { x: 1270, y: 40, w: 500, h: 1000, r: 54, css: "box-shadow:0 0 0 12px #0c110f,0 30px 80px rgba(0,0,0,.5)" },
  shots: [
    { take: "phone-learn", from: "card-1+0.4", to: "card-1+0.5", dur: 3.4, cursor: false, html: c("One piece of Japanese", "This is<br><b>ながら</b>.", p("Say it “nagara”. Let’s follow it from the first time you meet it until you know it by heart.")) },
    { take: "phone-learn", from: "card-1+0.5", to: "turn-1+0.6", html: c("Minute 1: meet it", "It means <b>while</b>.", p("Turn the card over for the meaning, with real sentences to go with it.")) },
    { take: "phone-learn", from: "turn-1+0.6", to: "next-card-1-0.6", html: c("Minute 1: meet it", "It means <b>while</b>.", p("Turn the card over for the meaning, with real sentences to go with it.")) },
    { take: "phone-learn", from: "next-card-1-0.7", to: "next-card-1-0.6", dur: 4.2, cursor: false, spot: { x: 14, y: 481, w: 200, h: 236 }, html: c("Minute 1: meet it", "Stick it on a verb.", eq(piece("音楽を", "music"), piece("聞き", "listen"), piece("ながら", "while", true)) + p("“<b>While</b> listening to music…”")) },
    { take: "phone-learn", from: "quiz-1+0.1", to: "quiz-next-1-0.5", html: c("Minute 3: recall it", "Which card<br>fills the gap?", p("You pull it out of your own memory. That’s what makes it stick.")) },
    { take: "phone-learn", from: "writing+0.1", to: "writing+3.2", html: c("Minute 5: read it", "AI writes you<br><b>a new story</b>.", p("It has to use ながら and the other patterns you just learned.")) },
    { take: "phone-learn", from: "checking-0.2", to: "checking+2.2", html: c("Minute 5: read it", "A second AI<br>checks it.", p("So you don’t learn somebody’s mistakes.")) },
    { take: "phone-learn", from: "ready-0.1", to: "ready+4", html: c("Minute 5: read it", "“The Station<br>by the Sea”", p("Yuki and Kenta take the train to the coast. It’s a full story, in Japanese, at your level.")) },
    { take: "phone-learn", from: "story-card:てしまい-0.5", to: "story-card:てしまい+1.8", cursor: false, html: c("The story", "“Kenta <b>lost</b> his<br>ticket home.”", p("Tap any pattern you’ve learned to see what it means again.")) },
    { take: "phone-learn", from: "story-card:かもしれない-0.4", to: "story-card:かもしれない+1.8", cursor: false, html: c("The story", "“You’d better buy one. The train <b>might</b> come.”", p("Tap any pattern you’ve learned to see what it means again.")) },
    { take: "phone-learn", from: "story-card:ながら-0.4", to: "story-card:ながら+2.6", dur: 4.6, cursor: false, html: c("The story", "And there it is.", eq(piece("海を", "the sea"), piece("見", "watch"), piece("ながら", "while", true)) + p("“They waited for the train <b>while</b> watching the sea.”")) },
    { take: "phone-later", from: "later+0.6", to: "check-1-0.2", html: c("Weeks later: keep it", "It comes back<br>before you forget.", p("This time there are no cards to pick from. You type it yourself.")) },
    { take: "phone-later", from: "check-1-0.2", to: "next-1-0.4", html: c("Weeks later: keep it", "Now it’s yours.", p("“I cooked <b>while</b> listening to music.”")) },
    { take: "phone-later", from: "typing-2+0", to: "next-2-0.8", speed: 1.3, html: c("Weeks later: keep it", "And so are<br>the others.", p("“I <b>ended up</b> eating the whole cake.”")) },
    { take: "phone-later", from: "typing-3+0", to: "next-3-0.8", speed: 1.3, html: c("Weeks later: keep it", "And so are<br>the others.", p("“This cake <b>might</b> be delicious.”")) },
    { dur: 3.6, html: card("One down. 685 to go.", "ibbun: learn Japanese in stories written for you.") },
  ],
};

export const VIDEOS = { a: A, b: B, c: C };
