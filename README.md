<img src="assets/icon.svg" width="64" height="64" alt="">

# Rio Abierto page Katrin

Created in [T3 Code](https://t3.codes).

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

To change a record, run `tools/cut_record.py` with another recording. It also writes the score that the river
and the touch sounds follow. Only use music whose licence allows commercial use and changes.

## The hidden side

The brass foot of the tonearm is a button (or press `B`). It turns the record over to side B, with tools to mix the
music: beat, loop, echo, rewind, drop and a filter. Tap a tool to switch it on, or hold it for as long as you need it.
Visitors who scratch the record get a hint. The drums are computed in `src/drums.ts`, with a pattern for each record.
