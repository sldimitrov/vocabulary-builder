# Staywords brand

**Name:** Staywords. One word, capital S.
**Promise:** the words from your lesson stay with you.
**Line:** Words from your lessons, practised until they stick. In Bulgarian: „Думите от уроците ви остават с вас.“
**Address:** [staywords.app](https://staywords.app)

## Which file to use

| For | File |
| --- | --- |
| Light backgrounds | `staywords-logo.svg` or `.png` |
| Dark backgrounds | `staywords-logo-dark.svg` or `.png` |
| One-colour printing | `staywords-logo-black.svg`, `staywords-logo-white.svg` |
| Icon | `staywords-icon.svg`, or `.png` at 192, 512 and 1024 pixels |
| Profile pictures and app stores, which round the corners themselves | `staywords-icon-square-1024.png` |
| Link previews and social posts | `staywords-share-1200x630.png` |
| First Instagram posts, in Bulgarian, 1080 × 1350 | `social/post-1-staywords.png`, `post-2-reluctant.png`, `post-3-story.png` |
| Email signature | `email-signature.html`. Open it in a browser and copy it into Gmail |

Use the SVG where you can: it stays sharp at any size. The letters are outlines, so no font is needed.
The site takes the logo and icon straight from this folder (`frontend/src/Logo.tsx`). Three files in `frontend/public` are copies, so change them together:

- `favicon.svg`: `staywords-icon.svg`
- `apple-touch-icon.png`: `staywords-icon-square-1024.png` at 180 pixels
- `share.png`: `staywords-share-1200x630.png`. The preview tags are in `frontend/index.html`

## Colours

| Name | Light | Dark | For |
| --- | --- | --- | --- |
| Marker | `#FFE14A` | `#7A6A00` | Highlighting words. Never for text |
| Pen | `#1F45C4` | `#9DB4FF` | Buttons, links, the icon's background |
| Ink | `#171B26` | `#ECEFF4` | Text |
| Paper | `#F3F5FA` | `#12151B` | Page background |
| Right | `#0B6B45` | `#6FD3A5` | Right answers |
| Wrong | `#B8232F` | `#FF8F94` | Mistakes only |

They come from `frontend/src/index.css`. If one changes there, change it here.

## Fonts

- **[Literata](https://fonts.google.com/specimen/Literata)**, bold: the logo, and any vocabulary word.
- **[Onest](https://fonts.google.com/specimen/Onest)**: everything else.

Both are free, also for commercial use.

## Marko, the mascot

Marko (Марко) is a dachshund made from the logo's marker stroke. The word is written on his body, so a longer word makes a longer dog. All his files are in `mascot/`.

- **Standing:** a word you're still learning. `marko-standing.svg`
- **Resting:** a word you know. It stays. `marko-resting.svg`
- On dark or blue backgrounds, use the files ending in `-dark`.
- With a word: open `word-dog-maker.html` in a browser, type the word and download the picture.

He never looks sad or disappointed, and never makes anyone feel guilty about a missed day. He doesn't replace the logo or the icon. The other pictures in the folder are early sketches, apart from `marko-final.png`, which shows both poses.

## What we stand for

- **The teacher leads.** Students practise their own teacher's words.
- **Remembering beats scoring.** A word counts as known when it lasts, not when it's tapped once.
- **Nobody is shamed.** No group rankings, no lives, no limits on practice.
- **Honest about data.** No adverts, no tracking, and students know what their teacher sees.

## Keep the logo clear

- Leave space around it, at least the height of the "a".
- Don't stretch it, recolour it or move the marker.
- Under about 80 pixels wide, use the icon instead.
