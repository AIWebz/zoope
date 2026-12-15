# zoope

zoope is an AI avatar that goes to your Zoom, Google Meet and Microsoft Teams calls for you (work, school, clubs, friends or family), using your face and voice, and always tells people it is your AI assistant.

The whole AI engine runs in the browser scripts. It uses no APIs and no servers, and your face and voice stay on your device.

zoope is made for computers (Chrome or Edge on a Mac or PC). On a phone, the app pages show a notice instead.

## Run it

The site has two parts:

- **Marketing site** (`#/`): the landing page, with the meeting-grid hero, how it works, judgement, features and privacy.
- **App** (`#/setup`, `#/clone`, `#/demo`, `#/meetings`): a sidebar layout with a getting-started checklist, in-app dialogs and toasts.

The design system lives in `css/style.css`. It uses neutral zinc tones with one blue accent, 1px borders, and the Geist and Geist Mono typefaces bundled in `vendor/fonts`. The brand wordmark stays in bold Arial.

Open `index.html` through any static server, for example `python3 -m http.server`. Then go to http://localhost:8000. The camera and mic only work on `localhost` or over HTTPS.

## How it works

**Liveness (real face, real voice):** the face scan only accepts a living face: you blink during the countdown (a printed or on-screen photo can't) and your head shows natural micro-motion; known virtual cameras (OBS, ManyCam, …) are refused. The voice scan only accepts your own voice: the camera watches your lips while you read, and they must move with the sound, so a recording or an AI voice played to the microphone fails; virtual microphones (VB-Cable, BlackHole, Voicemod, …) and recordings with the digital silence of injected audio are refused (`js/liveness.js`). These are on-device checks that stop casual misuse (cloning someone from their photos or videos), not a guarantee against a determined attacker.

**Payments (Stripe):** plans use Stripe Payment Links, so no server is needed and zoope never handles card details. Put your links in `js/config.js` (the steps are in that file): a paid plan then opens Stripe's checkout, and the plan becomes active when Stripe redirects back with `?paid=…&session_id=…`. With a customer-portal link, paid users can manage or cancel from Setup. Without links, plans stay a demo. Without a server, the redirect is trusted; to enforce payment, verify the session (or a webhook) on a server.

**AI disclosure (always on):** when zoope joins a call it posts in the chat that it is your AI assistant, here on your behalf, and that it won't look at anyone's camera or screen unless they say so. Its video carries a small "AI avatar · zoope" label in the corner. There is no switch to turn this off. If someone sincerely asks whether it's an AI, it says so.

**Two ways to give zoope your face and voice:** scan them with the camera and mic (with the liveness checks above), or upload: two photos (mouth closed, and mouth open wide so the teeth show) and any recording of you speaking, a phrase or a few sentences (at least 3 seconds of clear speech, up to 30 seconds are used; MP3, WAV, M4A, OGG or a video file). Uploads go through the same checks as the scan (a clear, front-facing face; the mouth really open; enough speech), but can't be checked for liveness, so you confirm with a tick box that they are of you, or that you have the person's permission.

**Seeing screens and cameras, only with permission:** zoope never looks at anyone's camera or shared screen unless that person says yes. When someone starts sharing their screen, zoope asks them in the chat; anyone can also say or type "zoope, you can see my screen" (or "my camera"), and "zoope, stop looking" at any time. With a yes, a reply that needs it (they're sharing, or the question is about something to see) gets one still picture of that person's screen or camera, which goes to the AI on this computer and is not saved. This needs Chrome's built-in AI with image input; zoope's own model can't see.

**Get started (required):** before anything else, every user completes five steps on the Get started page: 1. names and nicknames, 2. the voice and face scan (face, mouth open, voice), 3. linking Zoom, Microsoft Teams and/or Google Meet (changeable any time in Setup), 4. a plan (a demo: nothing is billed and no payment details are asked for), 5. personality and style. Until then the app opens on that page; the face & voice scanner is reachable from step 2.

The face, segmentation, avatar rendering and voice runtimes are bundled in `vendor/`. The only thing fetched from outside is the voice model's weights, once, when you make your voice.

1. **Link** the Zoom, Google Meet or Microsoft Teams accounts you use. zoope saves them; it doesn't sign in.
2. **Names:** zoope asks for your full name, the names and nicknames people call you, and which one to introduce itself with.
3. **Face scan → live avatar:** after a countdown, the bundled MediaPipe Face Landmarker finds 478 points on your face, with depth, and a person segmenter outlines your head, hair and shoulders. `js/portrait.js` turns that camera photo into a live avatar. A depth mesh over the real photo turns, nods and tilts the head, sways a little, blinks, moves the eyes, smiles and breathes, with light sensor grain so it reads as webcam video. A second photo is taken with your mouth open wide ("ah"): when the avatar talks, the inside of its mouth is your own open mouth (the upper teeth stay with the upper lip, the lower teeth and tongue drop with the jaw), so it opens naturally instead of showing a drawn mouth. While it talks, the jaw follows the voice through a spring (it never snaps), the lips round, spread or close for each sound and get ready for the next sound early, as real lips do (a 20 ms dip in the sound doesn't snap them shut), the lower lip rises to the teeth on "f" and "v", the jaw opens a touch unevenly, and the head nods and the brows lift on stressed words; between sentences it glances away briefly as if thinking.

   **Lip sync from the generated audio:** every 20 ms of the voice zoope is actually playing is analysed. The jaw opens with loudness and with F1 (the first vocal-tract resonance: high in "ah", low in "ee"/"oo"); the lips round when F2 is low and F1 isn't high ("oo", "oh") and spread when F2 is high ("ee"); hiss above 3.5 kHz (s, f, sh) brings the teeth together; silence and stops (m, b, p) close the lips. The lips lead the sound by about 50 ms, as in real speech, and the mouth stays closed whenever no audio is playing. While speaking, the face also smiles a little on warm or upbeat lines (corners, cheeks and lower lids), nods and lifts its brows on stressed syllables; while the AI is writing a reply its eyes drift aside as people's do when thinking; and between turns it blinks, glances, breathes and shifts its posture. With the browser voice, each word is sounded out into visemes (m/b/p close the lips, f/v put the lip to the teeth, and so on), timed from the speech engine's word boundaries.
4. **Voice (two steps):**
   1. **Scan your voice:** read a passage for 15 seconds. zoope measures your typical pitch, pitch range, speaking pace and brightness (timbre), and plots your pitch contour.
   2. **Make your voice:** Kyutai's Pocket TTS, a 100M-parameter neural TTS model with zero-shot voice cloning, encodes that recording and then generates every sentence in your voice. It runs in the browser through onnxruntime-web in a Web Worker, and nothing is uploaded. The weights (~216 MB) download once (from `vendor/models/pocket-tts/en/` if you self-host them, else Hugging Face, else the hf-mirror.com mirror, with retries) and are cached; see `vendor/README.md` to self-host them. If the model can't load, zoope falls back to the browser's voice tuned to your measured pitch and pace, and tells you that it is not your voice.
5. **Notes:** on the Notes page you send zoope background facts, or things to bring up at the next meeting. During a call you can send a live note, and zoope says it at the next pause.
6. **Meetings:** zoope only attends meetings you confirm. Confirmed meetings join automatically at their start time while the page is open.
7. **Summaries:** when a meeting ends, zoope writes a summary on your device: an overview, key points, decisions, action items with owners and due dates, questions waiting on you, and what it said for you. Summaries are saved on the Summaries page, and you can copy them or download them as Markdown.

### Joining real Zoom, Google Meet and Teams calls

zoope uses no platform APIs. The `extension/` folder is a Chrome/Edge extension that drives each platform's own web app:

1. On Setup, click **Download the extension** (`zoope-extension.zip`) and unzip it. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the unzipped folder. Setup then shows "Installed". Phone browsers can't run extensions, so real calls are joined from a computer.
2. Add a meeting with its link (a `zoom.us/j/…`, `meet.google.com/…` or `teams.microsoft.com/l/meetup-join/…` link) and approve it.
3. At the start time, or when you click **Join now**, the extension opens the link in a new tab. Zoom links go straight to the Zoom web client. It enters your name, turns on the camera and microphone, and clicks Join. If there's a lobby, it waits there.
4. In that tab, the meeting's camera is your live portrait and its microphone is your voice. The avatar is rendered in the meeting tab, and your voice streams from the zoope tab over a local WebRTC link (with no jitter buffer). The meeting tab measures that link's delay every second and times the avatar's mouth to the voice the meeting actually hears. No server is involved.
5. zoope turns on the meeting's live captions and reads them, with each speaker's name, to decide when to reply. It also opens the meeting chat and forwards every new chat message (sent after it joined) to the zoope tab, where the AI reads it like a spoken line and answers aloud in the meeting. If your neural voice isn't ready, it replies in the meeting chat instead.
6. When the meeting ends, or you click Leave, it leaves the call and writes the summary.

If you host zoope somewhere other than localhost, `*.github.io`, `*.pages.dev`, `*.netlify.app` or `*.vercel.app`, add your site to `bridge.js`'s `matches` in `extension/manifest.json`. After changing `js/portrait.js`, run `extension/build.sh`.

### What zoope says, and what it won't

zoope speaks in the first person as you ("Hi, I'm Alex"). It will not lie about what it is: if someone sincerely asks whether it's a bot or an AI, it says it's your AI avatar speaking from your notes. It shares facts only from your notes, and only when a note clearly matches the question. It never agrees, commits or gives an opinion on your behalf. When it doesn't know something, it says so and passes the question on to you.

### The AI engine (`js/brain.js`, `js/brainworker.js`)

zoope's replies are generated, not picked from templates, by an AI that runs in your browser. When your Chrome has its built-in AI (Gemini Nano, through the Prompt API: recent desktop Chrome with enough disk space and GPU memory), zoope uses it: it is far more capable than the small model zoope can load itself, and nothing is downloaded through zoope. Otherwise a language model runs in your browser through transformers.js: Qwen2.5 0.5B Instruct (4-bit), on WebGPU when your computer has a GPU, otherwise WebAssembly. It is always on: it starts as soon as zoope opens on a computer, and the sidebar shows its status. Its weights download once from Hugging Face (or hf-mirror.com) and are cached; if that fails, zoope retries on its own and uses the rule engine's replies meanwhile. There are no API calls.

The rule engine decides *when* to speak. The model then writes *what* to say, as you, in the moment, from the conversation (the last 14 lines), your notes, your **Personality & style** setting and instructions (Setup), and its general knowledge: answers, small talk, reactions, clarifying questions when something is unclear. It sees everything it has already said and is told not to repeat itself, and a sentence that nearly repeats an earlier one is dropped. Nothing zoope says is scripted: the join greeting, the reply when someone just says your name, and your live notes are all generated too. If the AI engine isn't running, zoope listens but stays quiet (and pings you about questions meant for you) rather than using canned lines. Replies stream: each sentence is spoken as soon as it is generated (the first clause of a long first sentence even sooner), so zoope starts talking almost at once, and turns are kept to three sentences at most. 

**The avatar in a real meeting:** the avatar keeps moving when the meeting tab is in the background. Chrome slows background tabs' timers to about once a second, which froze the avatar (and its mouth) for everyone in the call; it is now drawn about 30 times a second from the incoming voice audio, which Chrome doesn't slow down. A light voice is also made next to your cloned voice, so while the cloned voice is still loading (or if it fails) zoope speaks, and its mouth moves, instead of answering in the chat; the room says so when replies go to the chat.

**More natural mouth and face:** as the mouth opens, the upper lip lifts a little (more at its inner edge, showing the upper teeth) and the corners draw in, as real lips do; without an open-mouth photo, the drawn mouth has shaded teeth with faint gaps, lower-teeth tips and a tongue when it opens wider, and a moist darker inner lip edge. The face mesh no longer has near-flat triangles that smeared into a dark wedge as the face moved (MediaPipe's own face layout and the photo sit behind it to fill the gaps), and the video has a webcam's slight auto-exposure drift and lens vignette.

**Understanding and timing:** the AI is told to work out what each person actually means (a question, a request, an opinion, a joke) from the whole conversation and who said what, and knows who is on the call. It starts with a short first sentence, and a reply must start within 3 seconds on Chrome's AI or a GPU: at that point whatever is written is spoken, and if nothing is, the reply is dropped rather than said late. When someone talks over zoope (3 words, as the captions show them), it stops mid-sentence, including between the sentences of a reply.

**Answering instantly in meetings:** the meeting tab sends what someone has said so far as soon as they pause (a "partial" line), and if zoope would answer it, the AI starts writing the answer right then, held back. When the finished line arrives with the same words, the answer is spoken at once; if they kept talking, it is dropped and redone. (On the CPU model this waits for the finished line, since a dropped answer would hold up the next.) A line ending in a question mark counts as finished after 0.12 s. With Chrome's built-in AI, one session with zoope's instructions is kept loaded all meeting, and each line of the conversation is added to it as it is said; each reply runs in an instant copy of it, so it only has to read the new question, not the whole meeting again.

**Taking turns like a person:** lines for zoope that come in while it is busy are answered together in one turn, not one reply after another. A new reply waits (up to 2.5 seconds) for whoever is talking to pause, and leaves a short breath after zoope's previous reply, so separate replies never run together. Each reply shows as one line in the transcript.

**Never answering late:** people answer within seconds, so a reply that can't start within 9 seconds (15 on the CPU model) is dropped, not said minutes later; a question meant for you then pings you, and the room says once that a reply took too long (and, on the CPU, that Chrome's built-in AI or a graphics card is much faster). If several lines for zoope come in while it is busy, only the newest is answered. A reply never waits for the AI to switch modes. Your live notes are said in zoope's words if the AI has them within 10 seconds, otherwise as you wrote them ("Note that there's a meeting Thursday" is said as "There's a meeting Thursday"). The sidebar badge shows which AI is running: Chrome AI, GPU, or CPU (slow).

**Talking like a person:** zoope is told to talk like someone on a call (contractions, short turns, the odd "Yeah," or "So,"), never like an assistant. Assistant phrases ("Certainly!", "Great question", "happy to help", "let me know if…", "as an AI…") are taken out of what it says, along with emojis and formatting, except when someone sincerely asks whether it is an AI: then it still says it is your AI avatar. If someone talks over it, it stops mid-sentence and lets them speak, as people do (what it had said so far counts as said). In the meeting, the avatar nods now and then while others talk, parts its lips just before it speaks, and glances away while it thinks of a reply. 

Honesty rails: facts about your own work, plans, schedule and numbers may only come from your notes. When they don't cover what you were asked, the model says it will check and get back to them, and zoope pings you. A sentence that claims something personal with a number or name found nowhere in your notes or the conversation is dropped. 

**Installing the AI engine into the extension:** click the zoope icon in Chrome's toolbar and press **Connect**. If Chrome's built-in AI is available (or can be downloaded, which Connect starts), the extension uses it. Otherwise the extension downloads the model into its own storage (using its permission to reach Hugging Face, so the website's download limits don't apply) and runs it in a hidden extension page (`extension/ai.html`). Every zoope tab then sends its replies to that engine instead of loading its own. After a browser restart it starts again from the extension's storage, with no new download. The engine code (`js/aicore.js`) is shared by the website and the extension; `extension/build.sh` packages it with transformers.js into the extension zip.

**Pings:** when zoope can't answer a question meant for you (by name, one-on-one, or right after it spoke), it pings you: a desktop notification, two beeps and a highlighted line saying who asked what. Type an answer in the note box and zoope says it at the next pause. Pings are spaced at least 90 seconds apart, and small talk or questions for others never ping. Everything unanswered is listed in the summary.

### When zoope speaks (`js/engine.js`)

- **Just your name** ("Alex?", "Hey Alex"): zoope answers with a short, generated acknowledgement that invites them to go on. If the same person keeps talking, their next line is treated as meant for you and answered.
- **One-on-one:** with only one other person in the meeting, zoope answers every finished line, not just questions.

Every line said in a meeting gets a score. zoope speaks when the score reaches 0.5 or more.

- It is called by any of your names (spelling mistakes from speech-to-text are tolerated).
- It is asked a question meant for the whole group, and your notes cover the topic.
- It is asked a follow-up about something it just said.
- It is asked a hear-check ("can you hear me?"), an introduction, or the meeting is wrapping up.
- It stays quiet when a question is aimed at someone else, when the speaker hasn't finished their sentence, or when it just spoke and wasn't addressed again.

Requests like "Alex, could you draft the email by Thursday?" become action items. Questions zoope can't answer become follow-ups. If someone is called by a name zoope doesn't know (for example "Hey Jay, …"), the meeting summary asks whether that is one of your names.

"zoope's thinking" under the meeting room shows the score and the reasons for each decision.

### Limits

- **Meetings:** real calls need the extension, and the zoope tab must stay open during the meeting. Platforms change their web apps often. The extension finds buttons by their visible names, but it has only been tested against mock pages, not the live Zoom, Meet and Teams sites, so a platform update can break a step. If captions can't be turned on automatically, turn them on in the meeting yourself. Some hosts block guests or web-client joins. Tell participants an AI avatar is attending, or get their consent, where the law or your workplace requires it.
- **Face:** the live avatar animates one photo, so the head only turns a few degrees. Scan with your mouth closed and in even light for the most natural mouth movement.
- **Voice on phones:** the HD voice (the neural clone) needs about 1 GB of memory, more than most phones give a tab. On phones, and on any device where the HD model can't load, zoope makes a **light voice** instead (`js/litevoice.js`). It uses eSpeak NG (18 MB, WebAssembly) tuned to your scan: it measures the synthesizer at two pitch settings and aims for your median pitch, matches your syllable rate, and builds a filter from your recording's long-term spectrum versus the synthesizer reading the same passage, so it has your tone. It works on every device and in meetings, but it sounds synthetic, not like a recording of you.
- **Voice:** making your voice needs the one-time model download, so the first time needs internet. A zero-shot clone sounds close to you rather than identical, and a quiet room helps. Clone only your own voice, or one you have permission to use.
