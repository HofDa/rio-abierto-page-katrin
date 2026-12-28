"""Cut a recording for the turntable.

    python tools/cut_record.py sessions recording.mp3 --from 12 --seconds 85 \\
        --title "…" --artist "…" --source https://… --licence "CC BY 3.0" --licence-url https://…

Finds the beats, picks two bars between which the record can go round without a
seam, evens out the loudness, and writes assets/records/<page>.mp3 together with
<page>.json, the score that the river and the touch sounds follow.

Needs ffmpeg and: pip install librosa pyloudnorm beat_this
"""
import argparse
import json
import pathlib
import subprocess
import tempfile

import librosa
import numpy as np
import pyloudnorm
import soundfile
from beat_this.inference import File2Beats

RATE = 44100
EAR = 22050  # sample rate for listening, which is all in mono
HOP = 256
TAIL = 6  # seconds of the loop's beginning repeated behind its end
RECORDS = pathlib.Path(__file__).parent.parent / 'assets' / 'records'


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()


def listen(sound):
    return librosa.resample(sound.mean(1), orig_sr=RATE, target_sr=EAR)


def keep_time(heard, gap, earliest):
    """Walk along the beats that were heard, bridging the ones that were missed and passing over any extra."""
    beats = [heard[0]]
    while beats[0] - gap > earliest - .2 * gap:
        beats.insert(0, max(earliest, beats[0] - gap))
    while True:
        expected = beats[-1] + gap
        if expected > heard[-1] + gap / 2:
            return np.array(beats)
        nearest = heard[np.abs(heard - expected).argmin()]
        if abs(nearest - expected) < .22 * gap:
            gap += .25 * (nearest - beats[-1] - gap)
            expected = nearest
        beats.append(expected)


def find_loop(mono, bars, seconds, earliest):
    """The two bars that sound most alike, about this far apart, compared over two bars on either side."""
    chroma = librosa.feature.chroma_cqt(y=mono, sr=EAR, hop_length=HOP)
    timbre = librosa.util.normalize(librosa.feature.mfcc(y=mono, sr=EAR, hop_length=HOP, n_mfcc=14)[1:], axis=0)
    loud = librosa.amplitude_to_db(librosa.feature.rms(y=mono, hop_length=HOP), ref=np.max) / 20
    features = np.vstack([chroma / np.sqrt(12), timbre / 2, loud])

    def bar(i):
        a, b = librosa.time_to_frames(bars[i:i + 2], sr=EAR, hop_length=HOP)
        return np.array([part.mean(1) for part in np.array_split(features[:, a:max(b, a + 8)], 8, axis=1)])

    shapes = [bar(i) for i in range(len(bars) - 1)]
    found = []
    for i in range(2, len(shapes) - 2):
        for j in range(i + 4, len(shapes) - 1):
            if bars[i] < earliest or bars[j] > 1.3 * seconds or not .72 * seconds < bars[j] - bars[i] < 1.15 * seconds:
                continue
            apart = [np.linalg.norm(shapes[i + k] - shapes[j + k], axis=1).mean() for k in (-2, -1, 0, 1)]
            lengths = abs((bars[i + 1] - bars[i]) / (bars[j + 1] - bars[j]) - 1)
            found.append((float(np.mean(apart)) + 2 * lengths, i, j))
    return sorted(found)


def harmony(mono, beats):
    """A bass note and four notes above it for every two beats, taken from what really sounds there."""
    tuning = float(librosa.estimate_tuning(y=mono, sr=EAR))
    calm = librosa.effects.harmonic(mono, margin=2)
    upper = librosa.feature.chroma_cqt(y=calm, sr=EAR, hop_length=HOP, tuning=tuning, fmin=librosa.note_to_hz('C3'), n_octaves=4)
    low = librosa.feature.chroma_cqt(y=calm, sr=EAR, hop_length=HOP, tuning=tuning, fmin=librosa.note_to_hz('C1'), n_octaves=3)
    shapes, names = [], []
    for kind in ([0, 4, 7], [0, 3, 7], [0, 4, 7, 10], [0, 3, 7, 10], [0, 4, 7, 11]):
        for root in range(12):
            shape = np.full(12, -.12)
            shape[[(root + step) % 12 for step in kind]] = 1 / np.sqrt(len(kind))
            shapes.append(shape)
            names.append((root, kind))
    marks = librosa.time_to_frames(beats[::2] + ([beats[-1]] if len(beats) % 2 == 0 else []), sr=EAR, hop_length=HOP)
    fits = []
    for a, b in zip(marks, marks[1:]):
        notes = upper[:, a:b].mean(1)
        bass = low[:, a:b].mean(1)
        fits.append([shape @ notes / np.linalg.norm(notes) + .3 * bass[root] / bass.max() - .04 * (len(kind) - 3)
                     for shape, (root, kind) in zip(shapes, names)])
    # A chord lasts. Change it only when another one fits clearly better.
    best = np.array(fits[0])
    back = []
    for fit in fits[1:]:
        stay = best >= best.max() - .16
        back.append(np.where(stay, np.arange(len(names)), best.argmax()))
        best = np.where(stay, best, best.max() - .16) + fit
    path = [int(best.argmax())]
    for step in reversed(back):
        path.append(int(step[path[-1]]))
    chords = []
    for root, kind in (names[i] for i in reversed(path)):
        tones = [(root + step) % 12 for step in kind]
        voicing = [pitch for pitch in range(53, 72) if pitch % 12 in tones][:4]
        chords.append([33 + (root - 9) % 12, *voicing])
    return tuning, chords


def strikes(mono, end):
    """Bass drum, other drums and melody, each with its strength."""
    calm, sharp = librosa.decompose.hpss(librosa.stft(mono, n_fft=2048, hop_length=HOP), margin=1.2)
    hz = librosa.fft_frequencies(sr=EAR, n_fft=2048)
    full = np.abs(calm) + np.abs(sharp)
    hits = []

    def pick(kind, power, wait, delta, pitches=None):
        flux = librosa.onset.onset_strength(S=librosa.power_to_db(power ** 2, ref=np.max), sr=EAR, hop_length=HOP)
        frames = librosa.onset.onset_detect(onset_envelope=flux, sr=EAR, hop_length=HOP, wait=round(wait * EAR / HOP), delta=delta)
        if not len(frames):
            return
        top = np.quantile(flux[frames], .9)
        for frame in frames:
            time = frame * HOP / EAR
            if time < end:
                pitch = pitches(frame) if pitches else 0
                hits.append([round(time, 2), kind, round(float(min(1, .25 + .75 * flux[frame] / top)), 2), pitch])

    pick(0, full[(hz > 30) & (hz < 130)], .2, .1)
    pick(1, np.abs(sharp)[(hz > 900) & (hz < 9000)], .11, .09)
    tones = np.abs(librosa.cqt(librosa.istft(calm, hop_length=HOP), sr=EAR, hop_length=HOP, fmin=librosa.note_to_hz('C4'), n_bins=40))

    def loudest(frame):
        return 60 + int(tones[:, frame + 2:frame + 8].mean(1).argmax()) if frame + 2 < tones.shape[1] else 72

    pick(2, np.abs(calm)[(hz > 240) & (hz < 3000)], .15, .07, loudest)
    return sorted(hits)


def main():
    ask = argparse.ArgumentParser()
    ask.add_argument('page')
    ask.add_argument('recording')
    ask.add_argument('--from', dest='start', type=float, default=0, help='where the needle goes down')
    ask.add_argument('--seconds', type=float, default=80, help='length of the loop')
    ask.add_argument('--loop-after', type=float, default=2, help='keep this much opening out of the loop')
    ask.add_argument('--choice', type=int, default=0, help='take another loop, 0 is the closest match')
    ask.add_argument('--bpm', type=float, help='tempo, if it is not heard correctly')
    ask.add_argument('--meter', type=int, help='beats per bar, counted from the first beat, if they are not heard correctly')
    ask.add_argument('--half', action='store_true', help='count only every other beat of a very fast piece')
    ask.add_argument('--loudness', type=float, default=-16)
    ask.add_argument('--out', type=pathlib.Path, default=RECORDS)
    for name in ('title', 'artist', 'source', 'licence', 'licence-url'):
        ask.add_argument('--' + name, required=True)
    args = ask.parse_args()

    sound = read(args.recording)[:int((args.start + 1.7 * args.seconds + 20) * RATE)]
    with tempfile.NamedTemporaryFile(suffix='.wav') as wav:
        soundfile.write(wav.name, sound, RATE)
        beats, downbeats = File2Beats(device='cpu')(wav.name)
    beats = beats[beats >= args.start - .05]
    first_sound = float(np.argmax(np.abs(sound).max(1) > .02 * np.abs(sound).max())) / RATE
    beats = keep_time(beats, 60 / args.bpm if args.bpm else float(np.median(np.diff(beats))), max(args.start, first_sound))
    meter = args.meter or int(np.bincount(np.diff(np.searchsorted(beats, downbeats - .02))).argmax())
    # The first beat of the bar is where most downbeats were heard, unless the bars are counted by hand.
    ones = np.searchsorted(beats, downbeats[downbeats >= beats[0] - .05] - .05) % meter
    beats = beats[0 if args.meter else int(np.bincount(ones, minlength=meter).argmax()):]
    # Leave a breath before the first note.
    lead = min(beats[0], .06)
    sound = sound[int((beats[0] - lead) * RATE):]
    beats = beats - beats[0] + lead
    if args.half:
        beats = beats[::2]
    bars = beats[::meter]

    loops = find_loop(listen(sound), bars, args.seconds, args.loop_after)
    print('loops', [(round(score, 3), round(bars[i], 1), round(bars[j], 1)) for score, i, j in loops[:6]])
    _, i, j = loops[args.choice]
    a, b = round(bars[i] * RATE), round(bars[j] * RATE)
    # Let the bar before the loop fade in under the last moments before it closes.
    blend = round(.03 * RATE)
    fade = np.linspace(0, np.pi / 2, blend)[:, None]
    cut = np.concatenate([sound[:b], sound[a:a + TAIL * RATE]])
    cut[b - blend:b] = sound[b - blend:b] * np.cos(fade) + sound[a - blend:a] * np.sin(fade)
    cut[:200] *= np.linspace(0, 1, 200)[:, None]

    meterman = pyloudnorm.Meter(RATE)
    gain = 10 ** ((args.loudness - meterman.integrated_loudness(cut)) / 20)
    peak = np.abs(librosa.resample(cut.T, orig_sr=RATE, target_sr=4 * RATE)).max()
    ceiling = 10 ** (-1.5 / 20)
    cut *= min(gain, ceiling / peak)
    print(f'loudness {meterman.integrated_loudness(cut):.1f} LUFS, peak {20 * np.log10(peak * min(gain, ceiling / peak)):.1f} dB')

    args.out.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ac', '2', '-ar', str(RATE), '-i', '-', '-map_metadata', '-1',
                    '-metadata', f'title={args.title}', '-metadata', f'artist={args.artist}', '-metadata', f'copyright={args.licence} {args.licence_url}',
                    '-ar', '48000', '-c:a', 'libmp3lame', '-q:a', '3', str(args.out / f'{args.page}.mp3')], input=cut.astype(np.float32).tobytes(), check=True)

    beats = [round(float(beat), 3) for beat in beats[beats <= bars[j] + .01]]
    mono = listen(cut[:round((beats[-1] + 1) * RATE)].astype(np.float32))
    tuning, chords = harmony(mono, beats)
    score = {
        'title': args.title, 'artist': args.artist, 'source': args.source,
        'licence': args.licence, 'licenceUrl': args.licence_url,
        'bpm': round(60 / float(np.median(np.diff(beats)))), 'meter': meter, 'tuning': round(tuning, 2),
        'beats': beats, 'loopFrom': i * meter, 'chords': chords, 'hits': strikes(mono, beats[-1]),
    }
    (args.out / f'{args.page}.json').write_text(json.dumps(score, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(args.page, score['bpm'], 'bpm', meter, 'beats, loop', beats[i * meter], '–', beats[-1], 'tuning', score['tuning'],
          'hits', [sum(hit[1] == kind for hit in score['hits']) for kind in range(3)])


if __name__ == '__main__':
    main()
