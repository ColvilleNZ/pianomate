# Piano Mate

Use it here: https://colvillenz.github.io/pianomate/

A standalone app for learning piano and reading music. It listens to you play and tells you how you went, note by note.

## Using it

- **On a computer:** download `index.html` and double click it. Chrome or Edge work best. Everything is inside that one file and it works with no internet.
- **On a phone or tablet:** the browser only allows the microphone on a web address starting with https, so put these files on a web host first: `index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`. Then open the address and choose Add to Home Screen. After that it works offline.

## What to expect from the listening

A digital piano on a cable or Bluetooth is exact. The microphone is very good but not perfect. In tests with recorded grand piano notes mixed into every song it heard 97 to 99 in 100 notes depending on the conditions, with up to 2 in 100 false. If you leave one note out of a chord, about 1 time in 10 it won't notice. Notes an octave apart played together can't always be split, so the app gives you the benefit of the doubt. Phones, room noise and older pianos will vary.

## Metronome

On the home page, and beside Start in every song. 30 to 240 beats a minute, tap to set the speed, 1 to 12 beats in a bar, in between clicks, three sounds, lights, and it can get faster as you go. Close the box and it keeps running. While the microphone is judging your playing it goes silent and only shows the beat, unless you tick I'm wearing headphones.

## Small screens

The controls fold away under Menu, and fold again when you press Start. The music shrinks if it has to, so a whole line always shows. In Options you can make the on screen piano smaller or hide it, and put the picture of the hands beside the music. Turn the phone sideways and that happens by itself.

## Falling notes with the written note

In Options, Show, pick **Falling, with the written note**. Each falling note then carries its own bit of stave just above it, with the note head right over the key to press, so there is one place to look.

## Learning to read

Under Learn to read music on the home page, and along the path:

- **Name the note.** See a note, play it or pick its name.
- **Place the notes.** The other way round: you get the letters and put the notes on the stave. Eight levels: five notes, climbing the scale, treble, bass, from the keys, sharps and flats, name and length, and by ear. Ten in a row finishes a level.
- **The signs.** Eight short topics, 62 signs, each with a drawing, what it means, its French and American names, and mostly a sound to hear. Each topic has a quiz, and there is one on everything.

There is a full screen button at the bottom of every screen. iPhones don't allow it, so there it explains how to add the app to the home screen.

## People talking

The app tells a struck string from a voice: a string starts all at once, holds a dead steady pitch and fades, a voice slides and swells. It also keeps matching itself to your piano's tuning, as a whole and key by key, while you play. Tested with recorded voices it had not heard before, mixed over recorded piano:

| Talking | Notes heard | Wrong notes made up, a minute |
|---|---|---|
| None | 97 to 98 in 100 | under 1 |
| About half as loud as the piano | 95 in 100 | 1 to 2, it was 225 before |
| As loud as the piano | 89 in 100 | 2, it was 285 before |

A wrong key is harder to be sure of than a right one, so when people talk loudly it lets more wrong keys pass, about 4 in 10 when they are as loud as the piano. Singing, a TV with music, or another instrument will still confuse it. A cable or Bluetooth piano has none of these problems.

## Turning a song into sheet music

On the home page press Turn a song into sheet music. Three ways in:

- **Share a browser tab's sound**, for YouTube and the like. Chrome or Edge on a computer only. The app does not download anything from YouTube, it listens while you play the video.
- **Open a sound file**, such as an mp3 or wav.
- **The microphone**, with the song playing on another device.

Then choose the part you want, and how much to write: just the tune, tune and bass, or everything. Adjust the music lets you change the beat, the bar lines and the key, and remove wrong notes.

How good is it? Tested on 20 made up recordings, half real piano samples and half game style sounds with drums, where the right answer was known. With Tune and bass it caught 67 to 100 in 100 notes of the tune, usually about 90, and nearly all of what it wrote was right. These were clean recordings. A real song with singing, effects or a big band will be rougher. The beat is sometimes counted at half or double speed, and bar one can land on the wrong beat, which is what the adjust buttons are for. Triplets and swing get rounded.

Songs belong to the people who made them. Keep what you write out for your own practice.

## Changing it

Edit the files in `src`, then run `node build.mjs`. Don't edit `index.html` or `sw.js` directly.

To add a song, copy one in `src/songs.js`. Bars are split by `|`. Notes are a pitch, then a length: `w` 4 beats, `h` 2, `q` 1, `e` half, `s` quarter. Add `.` for dotted, `~` to tie, `+` for chords, `r` for a rest and `:1` for a finger. So `C4+E4q. rq F#4e:2`. Only add tunes that are out of copyright.

Checks:

```
node tests/songs.test.js              every song adds up and can be fingered
node tests/app.test.js                the whole app in a browser (needs playwright)
node tests/ear.test.js <folder> -c0   the listening, using raw piano recordings, -c0 to -c9
node tests/talk.test.js <piano folder> <voices folder> fr,ru none,-6   the same with people talking
```

## Credits

Piano sound: Salamander Grand Piano by Alexander Holm, CC BY 3.0, shortened and compressed. Music symbols: Bravura by Steinberg. Note finding: Basic Pitch by Spotify and TensorFlow.js by Google, both Apache 2.0 (`src/vendor/LICENSE-APACHE.txt`), built from `tools/transcriber-entry.js` with esbuild. Fonts: Young Serif and Figtree. Symbols and fonts are under the SIL Open Font License 1.1.
