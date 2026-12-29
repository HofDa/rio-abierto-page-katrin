<img src="assets/icon.svg" width="64" height="64" alt="">

# Rio Abierto page Katrin

Created in [T3 Code](https://t3.codes).

## First sessions and search

The opening screen, Sessions and Contact all lead to Katrin's existing Instagram profile. Set the account
in `CONTACT_INFO.instagram` in `src/data/content.ts`. Visitors can also open the first-session details directly
at `de/#first-session`, `it/#first-session` or `en/#first-session` under the site URL. These links work in a bio or QR code.
No analytics are installed.

Edit `INFO` in `src/site.ts` in all three languages when the meeting time, venue or price is confirmed.
Page titles and descriptions live in `UI_STRINGS` in `src/data/content.ts`. Run `npm test` and `npm run build`
to check and generate the localized HTML, structured data, `sitemap.xml` and `llms.txt`. If the site moves,
update `SITE` in `src/site.ts` and the sitemap URL in `public/robots.txt`.

## What is still to come

These optional features stay hidden until their content is available.

- Save **Katrin's photo** as `assets/katrin.jpg`, square, 1200 × 1200 pixels and below 300 KB, with the face in the
  middle. It then opens the page "Katrin" and fills the whole label.
- Add **voices from the group** to `VOICES` in `src/data/content.ts`, in all three languages. Up to 100 letters fit
  well. Only use real sentences, with the permission of those who said them.
- To enable the **legal page**, fill in both `address` and `email` (and `vatNumber`, if there is one) in
  `CONTACT_INFO` in the same file. The build will include the page and link it below the record.
  Katrin should check the text in `src/data/privacy.ts` before publication.

`public/preview.jpg` is the picture that appears when somebody shares the page. The fonts are in `assets/fonts` with
their licence, so the page loads nothing from other companies.

## Music

Each page plays an excerpt of a recording that its musicians have released for everybody to use. The page
names them at the bottom. All of them are cut to length, looped and evened out in loudness.

| Page | Style | Recording | Licence |
| --- | --- | --- | --- |
| Start | Bossa nova | [BossaBossa](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600055) by Kevin MacLeod (incompetech.com) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Method | Jazz quartet | [Olvidando (Per a T. C.)](https://www.jamendo.com/track/922539/olvidando-per-a-t-c) by Leandro Perpiñán Quartet | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Katrin | Piano with layered humming | [Aria of the Goldberg Variations, J. S. Bach](https://commons.wikimedia.org/wiki/File:Kimiko_Ishizaka_-_01_-_Aria.ogg) played by Kimiko Ishizaka, mixed with a separate humming recording | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) for the piano recording |
| Courses | West African guitar | [West in Africa](https://freemusicarchive.org/music/John_Bartmann/Public_Domain_Soundtrack_Music_Album_One/west-in-africa/) by John Bartmann | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Contact | Klezmer | [Lachaim](https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100412) by Kevin MacLeod (incompetech.com) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Side B | Tek | [2001-tek-REASON](https://www.jamendo.com/track/557290) by Olivier R. | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Side B | Psytrance | [Toy Factory Nightshift](https://www.jamendo.com/track/1539200) by Fortrecs | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| Side B | Rockabilly | [Groovester](https://www.jamendo.com/track/1862916) by Simply studio | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |

To change a record, run `tools/cut_record.py` with another recording. It also writes the score that the river
and the touch sounds follow. Electronic music in perfect time needs `--steady`. Only use music whose licence allows
commercial use and changes, and listen for voices from films, which no musician can give away.

## The hidden side

The brass foot of the tonearm is a button (or press `B`). It turns the record over to side B, with tools to mix the
music: beat, loop, echo, rewind, drop and a filter. Tap a tool to switch it on, or hold it for as long as you need it.
The arrows beside the title (or the arrow keys) reach into a crate with all eight records. Three of them belong to no
page and are only loaded when somebody puts them on. Visitors who scratch the record get a hint. The drums are computed in `src/drums.ts`, with a pattern for each record.
