import './styles.css';
import { SynchronizedGrooveEngine, type MusicSyncState, type RollSize, type Tool } from './audio';
import { Cards, type Direction, type Step } from './cards';
import {
  cardsOfPage,
  CONTACT_INFO,
  CONTENT,
  CRATE,
  TRACKS,
  UI_STRINGS,
  type Card,
  type Lang,
  type RecordId,
  type RecordMeta,
  type TrackId,
  type TrackMeta,
} from './data/content';
import { FEELINGS } from './feelings';
import { detectInitialLang } from './lang';
import { CREDITS } from './records.ts';
import { INFO, INSTAGRAM, LANGUAGES, canonical, structuredData } from './site';
import { RingText } from './ring-text';
import type { SideB } from './side-b';
import { Turntable } from './turntable';

/** Katrin's photo shows up as soon as there is a picture with this name. */
const [PHOTO] = Object.values(import.meta.glob<string>('../assets/katrin.{jpg,jpeg,png,webp,avif}', {
  eager: true, query: '?url', import: 'default',
}));

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Where the visitor is: a page, one of its cards, and the feeling they have just named. */
interface Place { track: TrackId; card: number; felt?: number }

const FIRST_VISIT = '#first-session';
const ROOT = new URL(document.documentElement.dataset.root ?? './', location.href);

/** Cards turn by themselves after there was time to read them, and wait longer once a hand has turned one. */
const READING_MS = 4200;
const FELT_READING_MS = 8500;
const LETTER_MS = 38;
const PATIENCE_MS = 22000;
/** Whoever flips through the crate faster than this does not want to hear the records in between. */
const FLIPPING_MS = 260;
/** Whoever has turned the record this far by hand gets a hint that it has another side. */
const CURIOUS_TURNS = .5;

function detectInitialTrack(): TrackId | null {
  const hash = window.location.hash.slice(1).toLowerCase();
  return TRACKS.find((t) => t.id === hash)?.id ?? null;
}

class RioAbiertoTurntableApp {
  private lang: Lang = detectInitialLang();
  private at: Place = { track: 'home', card: 0 };
  /** What lies on the platter: the record of the page, or one from the crate on side B. */
  private record: RecordId = 'home';

  private groove: SynchronizedGrooveEngine;
  private engine: Turntable;
  private ringText: RingText;
  /** The page opens with a question and waits for an answer, or for any other way in. */
  private asking = true;
  /** When the next card may come by itself. */
  private due = Infinity;
  /** The hidden side of the record lies on top. */
  private flipped = false;
  private handTurns = 0;
  private hinted = false;
  private touchedRiver = false;
  private lastSoundPulse = -Infinity;
  private lastResting = false;

  // Key DOM refs
  private shell = document.getElementById('app') as HTMLElement;
  private channelsEl = document.getElementById('mixer-channels') as HTMLElement;
  private discContentEl = document.getElementById('disc-content') as HTMLElement;
  private brandSubEl = document.getElementById('brand-sub') as HTMLElement;
  private tonearmEl = document.getElementById('tonearm-arm') as unknown as SVGGElement;
  private crateEl = document.getElementById('crate') as HTMLElement;
  private crateStyleEl = document.getElementById('crate-style') as HTMLElement;
  private crateBackBtn = document.getElementById('crate-back') as HTMLButtonElement;
  private crateOnBtn = document.getElementById('crate-on') as HTMLButtonElement;
  private songCreditEl = document.getElementById('song-credit') as HTMLElement;
  private sideBEl = document.getElementById('side-b') as HTMLElement;
  private sideBtn = document.getElementById('side-btn') as unknown as SVGGElement;
  private clubGlowEl = document.getElementById('club-glow') as HTMLElement;
  private hintKeysEl = document.getElementById('hint-keys') as HTMLElement;
  private checkinBtn = document.getElementById('checkin-btn') as HTMLButtonElement;
  private checkinLabelEl = document.getElementById('checkin-label') as HTMLElement;
  private shortcutsBtn = document.getElementById('shortcuts-btn') as HTMLButtonElement;
  private shortcutsTipEl = document.getElementById('shortcuts-tip') as HTMLElement;

  private playBtn = document.getElementById('play-toggle-btn') as HTMLButtonElement;
  private rpmBtn = document.getElementById('rpm-toggle-btn') as HTMLButtonElement;
  private rpmLabelEl = document.getElementById('rpm-label') as HTMLElement;
  private soundBtn = document.getElementById('sound-toggle-btn') as HTMLButtonElement;
  private brandBtn = document.getElementById('brand-home-btn') as HTMLButtonElement;

  private langButtons = Array.from(document.querySelectorAll<HTMLAnchorElement>('.lang-btn'));
  private visit = document.querySelector<HTMLDialogElement>('#visit')!;
  private visitBtn = document.querySelector<HTMLButtonElement>('#first-visit')!;

  private channelButtons = new Map<TrackId, HTMLButtonElement>();
  private cards: Cards;
  private sideB?: SideB;
  private sideBLoading?: Promise<SideB>;
  private chapterEl = el('p', 'disc-chapter');
  private dotsEl = el('span', 'card-dots');
  private backBtn = el('button', 'card-arrow', '‹');
  private onBtn = el('button', 'card-arrow', '›');

  constructor() {
    const svg = document.getElementById('turntable-svg') as unknown as SVGSVGElement;

    this.groove = new SynchronizedGrooveEngine((active, armed) => {
      this.syncSoundUI(active, armed);
    }, () => this.syncMix());

    this.engine = new Turntable(svg, {
      sampleSync: () => this.groove.sampleSync(),
      onBar: () => this.loop(),
      onFrame: (sync, restBreath) => {
        this.lightClub(sync);
        this.syncRestBreath(restBreath);
      },
      onSplash: (place, depth) => {
        this.touchedRiver = true;
        this.syncHint();
        this.groove.unlockIfArmed();
        if (!this.groove.isSoundActive()) this.pulseSoundHint();
        if (this.flipped) {
          const drum = this.groove.playDrumPad(place, depth);
          if (drum === 'kick' || drum === 'crash' || drum === 'zap') this.engine.shockwave(drum === 'kick' ? 1.15 : .95);
        } else {
          this.groove.playRipple(place, depth);
        }
      },
      onCircle: () => {
        this.groove.playCircle();
        this.ringText.say(UI_STRINGS[this.lang].circleClosed, 6);
      },
      onGrab: () => {
        this.groove.unlockIfArmed();
        if (!this.groove.isSoundActive()) this.pulseSoundHint();
        this.groove.beginScratch();
      },
      onScratch: (turns, elapsed) => {
        this.groove.scratchBy(turns, elapsed);
        this.handTurns += Math.abs(turns);
      },
      onRelease: () => {
        this.groove.endScratch();
        this.syncHint();
        this.hintAtSideB();
      },
    });

    this.ringText = new RingText(
      svg,
      document.getElementById('ring-text') as unknown as SVGGElement,
      document.getElementById('ring-status') as HTMLElement,
    );

    this.groove.setPlaying(this.engine.getPlaying());

    this.cards = new Cards(this.discContentEl, (direction) =>
      this.asking ? undefined : this.stepTo(this.neighbour(direction), direction));

    // Resolve the icon before changing the directory with history.replaceState.
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')!;
    icon.href = new URL(icon.href).pathname;
    this.bindMixerChannels();
    this.buildSteps();
    this.bindControls();
    this.bindGestures();
    this.bindKeyboard();
    this.bindHistory();

    const initialTrack = detectInitialTrack();
    if (initialTrack) {
      this.asking = false;
      this.shell.classList.remove('is-asking');
      this.at = { track: initialTrack, card: 0 };
      this.engine.open();
    }

    this.syncLanguageUI();
    this.syncPlayUI();
    this.syncSoundUI(this.groove.isSoundActive(), this.groove.isSoundArmed());
    if (location.hash === FIRST_VISIT) this.visit.showModal();
    this.applyTrack(this.at.track, false, false);
    this.showCard();

    this.engine.start();
  }

  /** Load the hidden Side B mixer UI on demand so it costs nothing on initial page load. */
  private ensureSideB(): Promise<SideB> {
    if (this.sideB) return Promise.resolve(this.sideB);
    if (this.sideBLoading) return this.sideBLoading;
    this.sideBLoading = import('./side-b').then(({ SideB }) => {
      const deckHost = document.querySelector<HTMLElement>('.turntable')!;
      const panel = new SideB(this.sideBEl, deckHost, {
        onTool: (tool, on) => this.useTool(tool, on),
        onRoll: (beats: RollSize) => {
          this.groove.unlockIfArmed();
          if (!this.engine.getPlaying()) this.togglePlaying();
          this.groove.setRoll(beats);
          if (!this.groove.isSoundActive()) this.pulseSoundHint();
        },
        onSirenBend: (bend) => this.groove.bendSiren(bend),
        onFilter: (turn) => {
          if (!turn) this.groove.playDetentClick(1.3);
          this.groove.setFilter(turn);
        },
        onPhaser: (turn) => {
          if (!turn) this.groove.playDetentClick(1.35);
          this.groove.setPhaser(turn);
        },
        onPitch: (bend) => {
          if (!bend) this.groove.playDetentClick(1.2);
          this.groove.setPitch(bend);
        },
        onCue: (slot) => {
          this.groove.unlockIfArmed();
          if (!this.engine.getPlaying()) this.togglePlaying();
          const action = this.groove.triggerCue(slot);
          if (action === 'jump') this.engine.shockwave(1.1);
          if (!this.groove.isSoundActive()) this.pulseSoundHint();
        },
        onCueClear: (slot) => this.groove.clearCue(slot),
        onOverdubClear: () => this.groove.clearOverdub(),
        onKnobMode: () => this.groove.playDetentClick(1.15),
        onBank: () => this.groove.playDetentClick(1.08),
        onReset: () => {
          this.groove.resetMix();
          this.groove.playDetentClick(.88);
        },
        onBack: () => this.flip(false),
      });
      panel.translate(this.sideBWords());
      this.sideB = panel;
      this.syncMix();
      return panel;
    });
    return this.sideBLoading;
  }

  private sideBWords() {
    const ui = UI_STRINGS[this.lang];
    return {
      back: ui.sideA,
      low: ui.filterLow,
      high: ui.filterHigh,
      open: ui.filterOpen,
      phaserSlow: ui.phaserSlow,
      phaserFast: ui.phaserFast,
      phaserOff: ui.phaserOff,
      pitchLabel: ui.pitchLabel,
      bankLabel: ui.bankLabel,
      cueLabel: ui.cueLabel,
      reset: ui.resetMix,
    };
  }

  private getTrackMeta(id: TrackId): TrackMeta {
    return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
  }

  private bindMixerChannels(): void {
    TRACKS.forEach((track) => {
      const btn = document.getElementById('track-' + track.id) as HTMLButtonElement;
      btn.addEventListener('click', () => this.selectTrack(track.id));
      this.channelButtons.set(track.id, btn);
    });
  }

  /** Chapter label above and arrows/dots under the cards. */
  private buildSteps(): void {
    this.chapterEl.setAttribute('aria-hidden', 'true');
    const steps = el('div', 'card-steps');
    for (const [button, direction] of [[this.backBtn, -1], [this.onBtn, 1]] as const) {
      button.type = 'button';
      button.addEventListener('click', () => this.turnCard(direction));
    }
    steps.append(this.backBtn, this.dotsEl, this.onBtn);
    this.discContentEl.append(this.chapterEl, steps);
  }

  /** Phones only let the music in once the finger has lifted. */
  private bindGestures(): void {
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, () => this.groove.wake(), true);
    }
  }

  private bindControls(): void {
    this.brandBtn.addEventListener('click', () => {
      this.selectTrack('home');
    });

    this.checkinBtn.addEventListener('click', () => {
      this.reask();
    });

    this.shortcutsBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.toggleShortcuts();
    });
    window.addEventListener('click', (ev) => {
      if (!this.shortcutsTipEl.hidden && !this.shortcutsTipEl.contains(ev.target as Node)) {
        this.toggleShortcuts(false);
      }
    });

    this.visitBtn.addEventListener('click', () => this.openVisit());
    this.visit.addEventListener('close', () => {
      if (location.hash !== FIRST_VISIT) return;
      if (history.state?.visit) history.back();
      else this.syncUrl(false);
    });
    this.visit.addEventListener('click', (event) => {
      if (event.target !== this.visit) return;
      const rect = this.visit.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right
        || event.clientY < rect.top || event.clientY > rect.bottom) this.visit.close();
    });

    this.langButtons.forEach((btn) => {
      btn.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const nextLang = btn.dataset.lang as Lang | undefined;
        if (!nextLang || nextLang === this.lang) return;
        this.setLanguage(nextLang);
      });
    });

    this.playBtn.addEventListener('click', () => this.togglePlaying());

    this.rpmBtn.addEventListener('click', () => {
      const nextRpm: 33 | 45 = this.engine.getSpeed() === 33 ? 45 : 33;
      this.engine.setSpeed(nextRpm);
      this.groove.setSpeed(nextRpm);
      this.groove.unlockIfArmed();
      this.groove.playDetentClick(nextRpm === 45 ? 1.25 : 0.9);
      this.rpmLabelEl.textContent = String(nextRpm);
      this.updateCredit();
    });

    this.sideBtn.addEventListener('pointerenter', () => void this.ensureSideB(), { once: true });
    this.sideBtn.addEventListener('focus', () => void this.ensureSideB(), { once: true });
    this.sideBtn.addEventListener('click', () => this.flip(!this.flipped));
    this.sideBtn.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      this.flip(!this.flipped);
    });

    this.soundBtn.addEventListener('click', () => this.toggleSound());

    this.crateBackBtn.addEventListener('click', () => this.changeRecord(-1));
    this.crateOnBtn.addEventListener('click', () => this.changeRecord(1));
  }

  private openVisit(): void {
    this.visit.showModal();
    this.syncUrl(true);
  }

  /** Browser Back and Forward follow visited tracks, and direct hashes open straight to that page. */
  private bindHistory(): void {
    const syncFromLocation = () => {
      const lang = detectInitialLang();
      if (lang !== this.lang) this.setLanguage(lang, false);
      if (location.hash === FIRST_VISIT) {
        if (!this.visit.open) this.visit.showModal();
        return;
      }
      if (this.visit.open) this.visit.close();
      const target = detectInitialTrack();
      if (!target) {
        if (!this.asking) this.reask(false);
        return;
      }
      if (this.asking || target !== this.at.track) {
        this.stopAsking();
        this.flip(false);
        this.at = { track: target, card: 0 };
        this.applyTrack(target, true, false);
        this.showCard();
      }
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
  }

  private syncUrl(push: boolean): void {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('lang');
      url.pathname = ROOT.pathname + this.lang + '/';
      url.hash = this.visit.open ? FIRST_VISIT : this.asking ? '' : this.at.track;
      for (const link of this.langButtons) {
        link.href = ROOT.pathname + link.dataset.lang + '/' + url.search + url.hash;
      }
      const next = `${url.pathname}${url.search}${url.hash}`;
      const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (next === current) return;
      if (push) window.history.pushState({ track: this.at.track, visit: this.visit.open }, '', next);
      else window.history.replaceState({ track: this.at.track }, '', next);
    } catch {
      // File or sandboxed origins may disallow history updates.
    }
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (this.visit.open || ev.altKey || ev.metaKey || ev.ctrlKey || target?.matches('input, textarea, [contenteditable]')) return;

      if (this.channelsEl.contains(target) && (ev.key === 'Home' || ev.key === 'End')) {
        ev.preventDefault();
        this.selectTrack(TRACKS[ev.key === 'Home' ? 0 : TRACKS.length - 1].id);
        return;
      }

      if (ev.key >= '1' && ev.key <= '5') {
        const idx = Number(ev.key) - 1;
        if (TRACKS[idx]) {
          ev.preventDefault();
          this.selectTrack(TRACKS[idx].id);
        }
        return;
      }

      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        const direction = ev.key === 'ArrowRight' ? 1 : -1;
        ev.preventDefault();
        if (this.channelsEl.contains(target)) {
          const index = TRACKS.findIndex((t) => t.id === this.at.track);
          this.selectTrack(TRACKS[(index + direction + TRACKS.length) % TRACKS.length].id);
        } else this.turnCard(direction);
        return;
      }

      if (ev.key === ' ' && (!target || target === document.body)) {
        ev.preventDefault();
        this.togglePlaying();
        return;
      }

      if (ev.key === 'm' || ev.key === 'M') {
        this.toggleSound();
        return;
      }

      if (ev.key === 'Escape' && !this.shortcutsTipEl.hidden) {
        this.toggleShortcuts(false);
        return;
      }

      if (ev.key === '?' && !this.asking) {
        this.toggleShortcuts();
        return;
      }

      if (ev.key === 'b' || ev.key === 'B' || (ev.key === 'Escape' && this.flipped)) {
        this.flip(!this.flipped);
        return;
      }

      // Side B DJ performance hotkeys (Bank switch, Hot Cues Q/W/E, Knob Mode F)
      if (this.flipped && !ev.repeat) {
        const lower = ev.key.toLowerCase();
        if (lower === 'x') {
          this.sideB?.setBank(this.sideB.getBank() === 0 ? 1 : 0);
          return;
        }
        if (lower === 'f') {
          this.sideB?.toggleKnobMode();
          return;
        }
        const cueIndex = { q: 0, w: 1, e: 2 }[lower];
        if (cueIndex !== undefined) {
          this.groove.unlockIfArmed();
          if (!this.engine.getPlaying()) this.togglePlaying();
          if (this.groove.triggerCue(cueIndex) === 'jump') this.engine.shockwave(1.1);
          return;
        }
      }

      if (ev.key === 'l' || ev.key === 'L') {
        const order: Lang[] = ['de', 'it', 'en'];
        this.setLanguage(order[(order.indexOf(this.lang) + 1) % order.length]);
      }
    });
  }

  private toggleSound(): void {
    // While still on the arrival question, muting disarms sound without waking audio yet.
    if (this.asking && !this.groove.isSoundActive()) {
      const armed = this.groove.toggleArmed();
      this.syncSoundUI(false, armed);
      return;
    }
    const enabled = this.groove.toggleSound();
    this.syncSoundUI(enabled, false);
  }

  private toggleShortcuts(force?: boolean): void {
    const open = force ?? this.shortcutsTipEl.hidden;
    this.shortcutsTipEl.hidden = !open;
    this.shortcutsBtn.setAttribute('aria-expanded', String(open));
  }

  private setLanguage(next: Lang, updateUrl = true): void {
    this.lang = next;
    this.groove.playDetentClick(1.18);
    this.syncLanguageUI();
    this.showCard();
    this.updateCredit();
    if (updateUrl) this.syncUrl(false);
  }

  private togglePlaying(): void {
    // On the opening screen the record stands still, so pressing Play enters cleanly.
    if (this.asking) {
      this.selectTrack('home');
      return;
    }
    const playing = !this.engine.getPlaying();
    this.groove.setPlaying(playing);
    this.engine.setPlaying(playing);
    if (playing) this.groove.unlockIfArmed();
    this.groove.playDetentClick(playing ? 1.05 : 0.82);
    this.syncPlayUI();
    this.syncProgress();
    if (this.engine.isResting()) this.ringText.say(UI_STRINGS[this.lang].stillness, 7);
    else this.ringText.clear();
  }

  /** Turn the record over. What is switched on there keeps playing on this side too. */
  private flip(flipped: boolean): void {
    if (this.flipped === flipped) return;
    if (flipped) void this.ensureSideB();
    if (this.asking) this.selectTrack('home');
    this.groove.unlockIfArmed();
    this.flipped = flipped;
    this.hinted = true;
    const inside = this.sideBEl.contains(document.activeElement);
    this.shell.dataset.side = flipped ? 'b' : 'a';
    this.shell.classList.remove('is-calling');
    this.sideBtn.setAttribute('aria-pressed', String(flipped));
    this.discContentEl.inert = flipped;
    this.sideBEl.inert = !flipped;
    if (inside && !flipped) this.sideBtn.focus({ preventScroll: true });
    this.ringText.clear();
    this.engine.nudge(flipped ? -1 : 1);
    this.groove.playDetentClick(flipped ? .72 : 1.1);
    this.syncMix();
    this.markStep();
  }

  private useTool(tool: Tool, on: boolean): void {
    this.groove.unlockIfArmed();
    if (on && !this.engine.getPlaying()) this.togglePlaying();
    this.groove.setTool(tool, on);
    if (on && tool === 'siren') this.engine.shockwave(1.3);
    if (on && !this.groove.isSoundActive()) this.pulseSoundHint();
  }

  /** Whoever has switched the sound off can see where it comes back. */
  private pulseSoundHint(): void {
    const now = performance.now();
    if (now - this.lastSoundPulse < 3500) return;
    this.lastSoundPulse = now;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.soundBtn.animate({ scale: [1, 1.2, 1] }, { duration: 380, iterations: 2, easing: 'ease-in-out' });
  }

  private syncRestBreath(restBreath: number): void {
    const resting = restBreath > 0.005;
    if (resting !== this.lastResting) {
      this.lastResting = resting;
      this.shell.classList.toggle('is-resting', resting);
    }
    if (resting) this.shell.style.setProperty('--breath', restBreath.toFixed(3));
  }

  private syncHint(): void {
    const ui = UI_STRINGS[this.lang];
    this.hintKeysEl.textContent = this.touchedRiver ? ui.hintKeys : ui.hintRiver;
  }

  private syncMix(): void {
    const { groove } = this;
    const mixing = groove.isMixing();
    this.sideB?.show({
      uses: (tool) => groove.uses(tool),
      filter: groove.getFilter(),
      phaser: groove.getPhaser(),
      pitch: groove.getPitch(),
      rollSize: groove.getRollSize(),
      cues: groove.getCues(),
      hasOverdub: groove.hasOverdub(),
      isMixing: mixing,
    });
    this.engine.setCuePins(this.flipped ? groove.getCueAngles() : [null, null, null]);
    this.shell.classList.toggle('is-mixing', mixing);
  }

  private hintAtSideB(): void {
    if (this.hinted || this.flipped || this.asking || this.handTurns < CURIOUS_TURNS) return;
    this.hinted = true;
    this.shell.classList.add('is-calling');
    this.ringText.say(UI_STRINGS[this.lang].sideHint, 8);
  }

  /** On the hidden side the light follows the drums and trance-gate chops. */
  private lightClub(sync: MusicSyncState): void {
    if (!this.flipped) return;
    this.sideB?.count(sync, CREDITS[this.record].meter);
    const beat = this.groove.uses('beat') || this.groove.uses('drop');
    const chop = sync.chopStrobe > .65 ? .85 : 0;
    const strength = sync.landed
      ? 1.6
      : Math.max(chop, beat ? Math.max(0, ...sync.hits.map((h) => (h.pulse === 'kick' ? h.strength : 0))) : 0);
    if (strength < .3 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.clubGlowEl.animate(
      { opacity: [.25 + .45 * strength, .25] },
      { duration: sync.landed ? 1600 : chop ? 180 : 420, easing: 'cubic-bezier(.1, .6, .4, 1)' },
    );
  }

  private ask(): void {
    const { arrivalQuestion, arrivalWords, arrivalReplies, arrivalHint } = UI_STRINGS[this.lang];
    const words = FEELINGS.map(({ turn, ink }, i) => ({ text: arrivalWords[i], turn, ink }));
    this.ringText.ask(arrivalQuestion, words, (index) => {
      this.engine.lean(index);
      // The picture under the hand already tells what will follow.
      const hint = this.discContentEl.querySelector('.ask-hint');
      if (!hint) return;
      hint.textContent = index < 0 ? arrivalHint : arrivalReplies[index];
      hint.classList.toggle('is-reply', index >= 0);
    }, (index) => {
      this.groove.unlockIfArmed();
      this.engine.feel(index);
      this.groove.feel(index);
      this.stopAsking();
      this.at = { track: 'home', card: 0, felt: index };
      this.syncChannelSelection();
      this.syncPlayUI();
      this.syncUrl(true);
      this.showCard(FELT_READING_MS);
      this.onBtn.focus({ preventScroll: true });
    });
  }

  /** Bring the five feeling medallions back at any time so visitors can check in again. */
  private reask(pushUrl = true): void {
    if (this.asking) return;
    this.flip(false);
    this.toggleShortcuts(false);
    this.asking = true;
    this.shell.classList.add('is-asking');
    this.engine.depict();
    this.syncChannelSelection();
    this.syncPlayUI();
    this.placeArm();
    this.ask();
    this.showCard();
    this.syncDocumentMeta();
    this.syncUrl(pushUrl);
  }

  private stopAsking(): void {
    if (!this.asking) return;
    this.asking = false;
    this.shell.classList.remove('is-asking');
    this.ringText.clear();
    this.engine.open();
    this.syncChannelSelection();
    this.syncPlayUI();
    this.syncDocumentMeta();
    this.placeArm();
  }

  /** The arm rests beside the record until the needle comes down. */
  private placeArm(): void {
    this.shell.classList.toggle('is-parked', this.asking && !this.groove.isSoundActive());
    this.tonearmEl.style.setProperty('--arm', `${this.recordMeta.tonearmDeg}deg`);
  }

  private syncPlayUI(): void {
    const playing = !this.asking && this.engine.getPlaying();
    const ui = UI_STRINGS[this.lang];
    this.shell.dataset.playing = String(playing);
    const action = playing ? ui.pauseLabel : ui.playLabel;
    this.playBtn.setAttribute('aria-label', action);
    this.playBtn.title = action;
  }

  private syncSoundUI(active: boolean, armed: boolean): void {
    this.soundBtn.classList.toggle('is-active', active);
    this.soundBtn.classList.toggle('is-armed', armed);
    this.soundBtn.classList.toggle('is-loading', this.groove.isLoading());
    this.crateEl.classList.toggle('is-loading', this.groove.isLoading());
    this.soundBtn.setAttribute('aria-pressed', String(active || armed));
    this.placeArm();
  }

  private syncChannelSelection(): void {
    const focusInTabs = this.channelsEl.contains(document.activeElement);
    this.channelButtons.forEach((btn, trackId) => {
      const selected = !this.asking && trackId === this.at.track;
      const focusable = this.asking ? trackId === 'home' : selected;
      btn.tabIndex = focusable ? 0 : -1;
      btn.setAttribute('aria-selected', String(selected));
    });
    const current = this.channelButtons.get(this.at.track)!;
    this.discContentEl.setAttribute('aria-labelledby', current.id);
    if (focusInTabs && !this.asking) current.focus({ preventScroll: true });
  }

  private syncDocumentMeta(): void {
    const ui = UI_STRINGS[this.lang];
    document.documentElement.lang = this.lang;
    const section = !this.asking && this.at.track !== 'home' ? `${CONTENT[this.lang][this.at.track].navLabel} · ` : '';
    document.title = section + ui.htmlTitle;
    const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (desc) desc.content = ui.metaDescription;
  }

  private syncLanguageUI(): void {
    const ui = UI_STRINGS[this.lang];
    this.syncDocumentMeta();

    // Keep an in-place language change equivalent to opening its URL directly.
    const info = INFO[this.lang];
    document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href = canonical(this.lang);
    const setMeta = (key: string, value: string) => {
      document.querySelector<HTMLMetaElement>(`meta[property="${key}"],meta[name="${key}"]`)!.content = value;
    };
    setMeta('og:url', canonical(this.lang));
    setMeta('og:locale', info.locale);
    const other = LANGUAGES.filter(lang => lang !== this.lang);
    document.querySelectorAll<HTMLMetaElement>('meta[property="og:locale:alternate"]').forEach((meta, i) => {
      meta.content = INFO[other[i]].locale;
    });
    for (const network of ['og', 'twitter']) {
      setMeta(network + ':title', ui.htmlTitle);
      setMeta(network + ':description', ui.metaDescription);
      setMeta(network + ':image:alt', info.image);
    }
    document.querySelector('script[type="application/ld+json"]')!.textContent = JSON.stringify(structuredData(this.lang));
    const copy = { ...info, firstSession: ui.firstSession, instagramLink: ui.instagramLink };
    this.visit.querySelectorAll<HTMLElement>('[data-copy]').forEach(node => {
      node.textContent = copy[node.dataset.copy as keyof typeof copy];
    });
    this.visit.querySelector('.visit-close')!.setAttribute('aria-label', info.close);
    this.visitBtn.firstElementChild!.textContent = ui.firstSession;
    document.getElementById('turntable-svg')!.setAttribute('aria-label', info.image);
    this.brandSubEl.textContent = ui.mixerBrandSub;
    this.brandBtn.setAttribute('aria-label', `${CONTACT_INFO.name} · ${info.name} · ${CONTENT[this.lang].home.navLabel}`);
    this.syncHint();
    this.checkinLabelEl.textContent = ui.checkIn;
    this.checkinBtn.setAttribute('aria-label', ui.checkIn);
    this.checkinBtn.title = ui.checkIn;
    this.shortcutsBtn.setAttribute('aria-label', ui.shortcutsLabel);
    this.shortcutsBtn.title = ui.shortcutsLabel;
    this.shortcutsTipEl.textContent = ui.shortcuts;
    this.soundBtn.setAttribute('aria-label', ui.soundLabel);
    this.soundBtn.title = `${ui.soundLabel} (M)`;
    this.backBtn.setAttribute('aria-label', ui.previous);
    this.onBtn.setAttribute('aria-label', ui.next);
    this.sideBtn.setAttribute('aria-label', ui.sideB);
    for (const [button, label] of [[this.crateBackBtn, ui.previousRecord], [this.crateOnBtn, ui.nextRecord]] as const) {
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    this.sideB?.translate(this.sideBWords());

    this.langButtons.forEach((btn) => {
      const isActive = btn.dataset.lang === this.lang;
      btn.classList.toggle('is-active', isActive);
      if (isActive) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    TRACKS.forEach((track) => {
      const label = CONTENT[this.lang][track.id].navLabel;
      const btn = this.channelButtons.get(track.id);
      const labelNode = btn?.querySelector('.btn-label');
      if (labelNode) labelNode.textContent = label;
    });

    this.syncPlayUI();
    if (this.asking) this.ask();
  }

  private selectTrack(id: TrackId): void {
    const wasAsking = this.asking;
    this.groove.unlockIfArmed();
    this.stopAsking();
    this.flip(false);
    const same = id === this.at.track && id === this.record;
    this.at = { track: id, card: 0 };
    if (same && !wasAsking) {
      this.engine.setChoreography(this.getTrackMeta(id).choreography, true);
      this.groove.playDetentClick(1.0);
    } else this.applyTrack(id, true, true);
    this.showCard();
  }

  /** Open a page. Its record comes along. */
  private applyTrack(id: TrackId, animate: boolean, pushUrl = true, patience = 0): void {
    this.shell.dataset.track = id;
    this.syncChannelSelection();
    this.syncDocumentMeta();
    this.putOn(id, animate, patience);
    this.syncUrl(pushUrl);
  }

  private get recordMeta(): RecordMeta {
    return CRATE.find(({ id }) => id === this.record)!;
  }

  /** Put on a record: its music, its colours and the character of its river. */
  private putOn(id: RecordId, animate: boolean, patience = 0): void {
    this.record = id;
    const meta = this.recordMeta;
    document.documentElement.style.setProperty('--track-accent', meta.accentHex);
    document.documentElement.style.setProperty('--track-glow', meta.glowHex);

    // Glide SVG brass tonearm smoothly across the turntable vinyl grooves
    this.placeArm();

    // Switch the music and the character of the river together
    this.groove.setTrack(id, patience);
    this.engine.setChoreography(meta.choreography, animate);

    this.updateCredit();
  }

  private cardsOf({ track, felt }: Place): Card[] {
    if (felt === undefined) return cardsOfPage(this.lang, track, Boolean(PHOTO));
    // Meet the visitors where they are, and invite them to come along.
    const ui = UI_STRINGS[this.lang];
    return [
      { title: ui.arrivalReplies[felt], spoken: true },
      { lead: ui.arrivalInvitations[felt], go: { label: ui.comeAndTry, to: 'contact' } },
      { lead: ui.arrivalAbout, go: { label: ui.arrivalMore, to: 'method' } },
    ];
  }

  /** Behind the last card of a page waits the next page. */
  private neighbour(direction: Direction): Place {
    const { track, card, felt } = this.at;
    if (this.cardsOf(this.at)[card + direction]) return { track, card: card + direction, felt };
    if (felt !== undefined && direction > 0) return { track, card: 0 };
    const index = TRACKS.findIndex(({ id }) => id === track);
    const next = { track: TRACKS[(index + direction + TRACKS.length) % TRACKS.length].id, card: 0 };
    if (direction < 0) next.card = this.cardsOf(next).length - 1;
    return next;
  }

  private stepTo(place: Place, direction: Direction = 1, byHand = true): Step {
    return {
      card: this.buildCard(this.cardsOf(place)[place.card]),
      arrive: () => {
        const { track } = this.at;
        this.at = place;
        this.discContentEl.ariaLive = byHand ? 'polite' : 'off';
        if (byHand) this.groove.unlockIfArmed();
        if (place.track !== track) this.applyTrack(place.track, true);
        else {
          this.engine.nudge(direction);
          if (byHand) this.groove.playDetentClick(1.1);
        }
        this.markStep(byHand ? PATIENCE_MS : 0);
      },
    };
  }

  private turnCard(direction: Direction): void {
    if (this.asking) this.selectTrack('home');
    else if (this.flipped) this.changeRecord(direction);
    else this.cards.turn(direction, this.stepTo(this.neighbour(direction), direction));
  }

  /** Reach into the crate. The record of a page brings its page along for later. */
  private changeRecord(direction: Direction): void {
    const index = CRATE.findIndex(({ id }) => id === this.record);
    const { id, style } = CRATE[(index + direction + CRATE.length) % CRATE.length];
    const page = TRACKS.find((track) => track.id === id);
    this.groove.unlockIfArmed();
    if (page) {
      this.at = { track: page.id, card: 0 };
      this.applyTrack(page.id, true, true, FLIPPING_MS);
      this.showCard();
    } else this.putOn(id, true, FLIPPING_MS);
    this.ringText.say(style, 3);
  }

  /** The cards of a page follow each other with the music, unless somebody is busy with one of them. */
  private loop(): void {
    const { track, card } = this.at, disc = this.discContentEl;
    if (this.asking || this.flipped || this.visit.open || performance.now() < this.due || track === 'contact' || this.cards.busy) return;
    if (disc.querySelector(':focus-visible') || (matchMedia('(hover: hover)').matches && disc.matches(':hover'))) return;
    this.cards.turn(1, this.stepTo({ ...this.at, card: (card + 1) % this.cardsOf(this.at).length }, 1, false));
  }

  private showCard(patience = 0): void {
    this.discContentEl.ariaLive = 'polite';
    this.cards.show(this.asking ? this.buildQuestion() : this.buildCard(this.cardsOf(this.at)[this.at.card]));
    this.markStep(patience);
  }

  private jumpToCard(index: number): void {
    if (this.asking || this.flipped || index === this.at.card) return;
    const direction: Direction = index > this.at.card ? 1 : -1;
    this.cards.turn(direction, this.stepTo({ ...this.at, card: index }, direction, true));
  }

  private syncProgress(durationMs?: number): void {
    const canLoop = !this.asking && !this.flipped && this.at.track !== 'contact'
      && this.engine.getPlaying() && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.discContentEl.classList.toggle('is-ticking', canLoop);
    if (durationMs !== undefined) {
      this.discContentEl.style.setProperty('--step-ms', `${Math.round(durationMs)}ms`);
    }
  }

  private markStep(patience = 0): void {
    const cards = this.cardsOf(this.at), { card, track, felt } = this.at;
    const meta = this.getTrackMeta(track);
    const { title = '', lead = '', text = '', photo = false } = cards[card];
    const showChapter = !this.asking && !photo && felt === undefined;
    this.chapterEl.textContent = showChapter ? `${meta.number} · ${CONTENT[this.lang][track].navLabel}` : '';
    this.chapterEl.hidden = !showChapter;

    this.dotsEl.replaceChildren(...cards.map((_, i) => {
      const active = i === card;
      const dot = el('button', active ? 'card-dot is-active' : 'card-dot');
      dot.type = 'button';
      dot.setAttribute('aria-label', `${i + 1} / ${cards.length}`);
      if (active) dot.setAttribute('aria-current', 'true');
      dot.addEventListener('click', () => this.jumpToCard(i));
      return dot;
    }));

    this.discContentEl.classList.toggle('shows-photo', photo && !this.asking);
    const wait = Math.max(patience, READING_MS + LETTER_MS * (title + lead + text).length);
    this.due = performance.now() + wait;
    this.syncProgress(wait);
  }

  private updateCredit(): void {
    const { title, artist, source, licence, licenceUrl } = CREDITS[this.record];
    const { style } = this.recordMeta;
    const place = CRATE.findIndex(({ id }) => id === this.record) + 1;
    this.crateStyleEl.replaceChildren(`${style} `, el('span', 'crate-count', `${place}/${CRATE.length}`));
    const link = (text: string, href: string, hint: string) => {
      const a = el('a', undefined, text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = hint;
      return a;
    };
    const { excerpt, legal } = UI_STRINGS[this.lang];
    this.songCreditEl.replaceChildren(
      link(title, source, `${title} (${excerpt})`), ` ${artist} · `, link(licence, licenceUrl, licenceUrl),
    );
    if (CONTACT_INFO.address && CONTACT_INFO.email) {
      this.songCreditEl.append(' · ', link(legal, `${ROOT.pathname}privacy.html?lang=${this.lang}`, legal));
    }
  }

  private goButton(className: string, label: string, target: TrackId): HTMLButtonElement {
    const button = el('button', className, label);
    button.type = 'button';
    button.addEventListener('click', () => this.selectTrack(target));
    return button;
  }

  private buildQuestion(): HTMLElement {
    const ui = UI_STRINGS[this.lang], card = el('div', 'card');
    card.append(
      el('h2', 'card-title', ui.arrivalQuestion),
      el('p', 'card-text ask-hint', ui.arrivalHint),
      this.goButton('card-link', `${ui.arrivalSkip} →`, 'home'),
    );
    return card;
  }

  private buildCard({ title, lead, text, spoken, photo, go, contact }: Card): HTMLElement {
    const card = el('div', photo ? 'card is-photo' : 'card'), voice = spoken ? ' is-spoken' : '';
    if (photo) {
      const picture = el('img');
      picture.src = PHOTO;
      picture.alt = CONTACT_INFO.name;
      picture.draggable = false;
      card.append(picture);
    }
    if (title) card.append(el('h2', 'card-title' + voice, title));
    if (lead) card.append(el('p', 'card-lead' + voice, lead));
    if (text) card.append(el('p', 'card-text', text));
    if (go) card.append(this.goButton('card-go', go.label, go.to));
    if (contact === 'write') {
      const instagram = el('a', 'card-go', 'Instagram ↗');
      instagram.href = INSTAGRAM;
      instagram.target = '_blank';
      instagram.rel = 'noopener noreferrer';
      instagram.setAttribute('aria-label', UI_STRINGS[this.lang].instagramLink);
      card.append(instagram, el('p', 'card-handle', '@' + CONTACT_INFO.instagram));
    }
    if (contact === 'first') {
      const first = el('button', 'card-go', UI_STRINGS[this.lang].firstSession);
      first.type = 'button';
      first.setAttribute('aria-haspopup', 'dialog');
      first.setAttribute('aria-controls', this.visit.id);
      first.addEventListener('click', () => this.openVisit());
      card.append(first);
    }
    return card;
  }
}

new RioAbiertoTurntableApp();
