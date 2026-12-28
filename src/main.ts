import './styles.css';
import { SynchronizedGrooveEngine, type MusicSyncState, type Tool } from './audio';
import { Cards, type Direction, type Step } from './cards';
import {
  CONTACT_INFO,
  CONTENT,
  TRACKS,
  UI_STRINGS,
  type Card,
  type Lang,
  type TrackId,
  type TrackMeta,
} from './data/content';
import { FEELINGS } from './feelings';
import { RECORDS } from './records.ts';
import { RingText } from './ring-text';
import { SideB } from './side-b';
import { Turntable } from './turntable';

function detectInitialLang(): Lang {
  const param = new URLSearchParams(window.location.search).get('lang');
  if (param === 'de' || param === 'it' || param === 'en') {
    return param;
  }
  const nav = (navigator.language || 'de').toLowerCase();
  if (nav.startsWith('it')) return 'it';
  if (nav.startsWith('en')) return 'en';
  return 'de';
}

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

/** Cards turn by themselves after there was time to read them, and wait longer once a hand has turned one. */
const READING_MS = 4200;
const LETTER_MS = 38;
const PATIENCE_MS = 22000;
/** Whoever has turned the record this far by hand gets a hint that it has another side. */
const CURIOUS_TURNS = .5;

class RioAbiertoTurntableApp {
  private lang: Lang = detectInitialLang();
  private at: Place = { track: 'home', card: 0 };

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

  // Key DOM refs
  private shell = document.getElementById('app') as HTMLElement;
  private channelsEl = document.getElementById('mixer-channels') as HTMLElement;
  private discContentEl = document.getElementById('disc-content') as HTMLElement;
  private brandSubEl = document.getElementById('brand-sub') as HTMLElement;
  private tonearmEl = document.getElementById('tonearm-arm') as unknown as SVGGElement;
  private songCreditEl = document.getElementById('song-credit') as HTMLElement;
  private sideBEl = document.getElementById('side-b') as HTMLElement;
  private sideBtn = document.getElementById('side-btn') as unknown as SVGGElement;
  private clubGlowEl = document.getElementById('club-glow') as HTMLElement;
  private hintKeysEl = document.getElementById('hint-keys') as HTMLElement;

  private playBtn = document.getElementById('play-toggle-btn') as HTMLButtonElement;
  private rpmBtn = document.getElementById('rpm-toggle-btn') as HTMLButtonElement;
  private rpmLabelEl = document.getElementById('rpm-label') as HTMLElement;
  private soundBtn = document.getElementById('sound-toggle-btn') as HTMLButtonElement;
  private brandBtn = document.getElementById('brand-home-btn') as HTMLButtonElement;

  private langButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.lang-btn'));

  private channelButtons = new Map<TrackId, HTMLButtonElement>();
  private cards: Cards;
  private sideB: SideB;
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
      onFrame: (sync) => this.lightClub(sync),
      onSplash: (place, depth) => this.groove.playRipple(place, depth),
      onCircle: () => {
        this.groove.playCircle();
        this.ringText.say(UI_STRINGS[this.lang].circleClosed, 6);
      },
      onGrab: () => this.groove.beginScratch(),
      onScratch: (turns, elapsed) => {
        this.groove.scratchBy(turns, elapsed);
        this.handTurns += Math.abs(turns);
      },
      onRelease: () => {
        this.groove.endScratch();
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

    this.sideB = new SideB(this.sideBEl, {
      onTool: (tool, on) => this.useTool(tool, on),
      onFilter: (turn) => {
        if (!turn) this.groove.playDetentClick(1.3);
        this.groove.setFilter(turn);
      },
      onBack: () => this.flip(false),
    });

    this.buildMixerChannels();
    this.buildSteps();
    this.bindControls();
    this.bindGestures();
    this.bindKeyboard();

    this.syncLanguageUI();
    this.syncPlayUI();
    this.syncSoundUI(this.groove.isSoundActive(), this.groove.isSoundArmed());
    this.applyTrack('home', false);
    this.showCard();

    this.engine.start();

    // The page itself comes first. The record is then ready before anyone grabs it.
    if (document.readyState === 'complete') this.groove.preload();
    else window.addEventListener('load', () => this.groove.preload(), { once: true });
  }

  private getTrackMeta(id: TrackId): TrackMeta {
    return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
  }

  private buildMixerChannels(): void {
    TRACKS.forEach((track) => {
      const btn = el('button', 'mixer-btn');
      btn.type = 'button';
      btn.role = 'tab';
      btn.id = `track-${track.id}`;
      btn.setAttribute('aria-controls', this.discContentEl.id);
      btn.setAttribute('aria-keyshortcuts', String(Number(track.number)));
      btn.dataset.track = track.id;
      const ch = el('span', 'btn-ch', track.number);
      ch.setAttribute('aria-hidden', 'true');
      const label = el('span', 'btn-label', CONTENT[this.lang][track.id].navLabel);
      btn.append(ch, label);

      btn.addEventListener('click', () => {
        this.selectTrack(track.id);
      });

      this.channelsEl.appendChild(btn);
      this.channelButtons.set(track.id, btn);
    });
  }

  /** Arrows and dots under the cards. */
  private buildSteps(): void {
    const steps = el('div', 'card-steps');
    for (const [button, direction] of [[this.backBtn, -1], [this.onBtn, 1]] as const) {
      button.type = 'button';
      button.addEventListener('click', () => this.turnCard(direction));
    }
    steps.append(this.backBtn, this.dotsEl, this.onBtn);
    this.discContentEl.append(steps);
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

    this.langButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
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

    this.sideBtn.addEventListener('click', () => this.flip(!this.flipped));
    this.sideBtn.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      this.flip(!this.flipped);
    });

    this.soundBtn.addEventListener('click', () => {
      const enabled = this.groove.toggleSound();
      this.syncSoundUI(enabled, false);
    });
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (ev.altKey || ev.metaKey || ev.ctrlKey || target?.matches('input, textarea, [contenteditable]')) return;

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
        const enabled = this.groove.toggleSound();
        this.syncSoundUI(enabled, false);
        return;
      }

      if (ev.key === 'b' || ev.key === 'B' || (ev.key === 'Escape' && this.flipped)) {
        this.flip(!this.flipped);
        return;
      }

      if (ev.key === 'l' || ev.key === 'L') {
        const order: Lang[] = ['de', 'it', 'en'];
        this.setLanguage(order[(order.indexOf(this.lang) + 1) % order.length]);
      }
    });
  }

  private setLanguage(next: Lang): void {
    this.lang = next;
    this.groove.playDetentClick(1.18);
    this.syncLanguageUI();
    this.showCard();
    this.updateCredit();
  }

  private togglePlaying(): void {
    const playing = !this.engine.getPlaying();
    this.groove.setPlaying(playing);
    this.engine.setPlaying(playing);
    if (playing) this.groove.unlockIfArmed();
    this.groove.playDetentClick(playing ? 1.05 : 0.82);
    this.syncPlayUI();
    if (this.asking) return;
    if (this.engine.isResting()) this.ringText.say(UI_STRINGS[this.lang].stillness, 7);
    else this.ringText.clear();
  }

  /** Turn the record over. What is switched on there keeps playing on this side too. */
  private flip(flipped: boolean): void {
    if (this.flipped === flipped) return;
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
    // Whoever has switched the sound off can see where it comes back.
    if (on && !this.groove.isSoundActive()) {
      this.soundBtn.animate({ scale: [1, 1.22, 1] }, { duration: 380, iterations: 2, easing: 'ease-in-out' });
    }
  }

  private syncMix(): void {
    const { groove } = this;
    this.sideB?.show((tool) => groove.uses(tool), groove.getFilter());
    this.shell.classList.toggle('is-mixing', groove.getFilter() !== 0
      || (['beat', 'loop', 'echo'] as const).some((tool) => groove.uses(tool)));
  }

  private hintAtSideB(): void {
    if (this.hinted || this.flipped || this.asking || this.handTurns < CURIOUS_TURNS) return;
    this.hinted = true;
    this.shell.classList.add('is-calling');
    this.ringText.say(UI_STRINGS[this.lang].sideHint, 8);
  }

  /** On the hidden side the light follows the drums. */
  private lightClub(sync: MusicSyncState): void {
    if (!this.flipped) return;
    this.sideB.count(sync, RECORDS[this.at.track].score.meter);
    const beat = this.groove.uses('beat') || this.groove.uses('drop');
    const strength = sync.landed ? 1.6 : beat ? Math.max(0, ...sync.hits.map((h) => (h.pulse === 'kick' ? h.strength : 0))) : 0;
    if (strength < .3 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    this.clubGlowEl.animate(
      { opacity: [.25 + .45 * strength, .25] },
      { duration: sync.landed ? 1600 : 420, easing: 'cubic-bezier(.1, .6, .4, 1)' },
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
      this.showCard();
      this.due = performance.now() + READING_MS;
      this.onBtn.focus({ preventScroll: true });
    });
  }

  private stopAsking(): void {
    if (!this.asking) return;
    this.asking = false;
    this.shell.classList.remove('is-asking');
    this.ringText.clear();
    this.engine.open();
    this.placeArm();
  }

  /** The arm rests beside the record until the needle comes down. */
  private placeArm(): void {
    this.shell.classList.toggle('is-parked', this.asking && !this.groove.isSoundActive());
    this.tonearmEl.style.setProperty('--arm', `${this.getTrackMeta(this.at.track).tonearmDeg}deg`);
  }

  private syncPlayUI(): void {
    const playing = this.engine.getPlaying();
    const ui = UI_STRINGS[this.lang];
    this.shell.dataset.playing = String(playing);
    const action = playing ? ui.pauseLabel : ui.playLabel;
    this.playBtn.setAttribute('aria-label', action);
    this.playBtn.title = action;
  }

  private syncSoundUI(active: boolean, armed: boolean): void {
    this.soundBtn.classList.toggle('is-active', active);
    this.soundBtn.classList.toggle('is-armed', armed);
    this.soundBtn.setAttribute('aria-pressed', String(active));
    this.placeArm();
  }

  private syncLanguageUI(): void {
    const ui = UI_STRINGS[this.lang];
    document.documentElement.lang = this.lang;
    document.title = ui.htmlTitle;

    this.brandSubEl.textContent = ui.mixerBrandSub;
    this.brandBtn.setAttribute('aria-label', `${CONTACT_INFO.name} — ${CONTENT[this.lang].home.navLabel}`);
    this.hintKeysEl.textContent = ui.hintKeys;
    this.soundBtn.setAttribute('aria-label', ui.soundLabel);
    this.soundBtn.title = `${ui.soundLabel} (M)`;
    this.backBtn.setAttribute('aria-label', ui.previous);
    this.onBtn.setAttribute('aria-label', ui.next);
    this.sideBtn.setAttribute('aria-label', ui.sideB);
    this.sideB.translate(ui.sideA, ui.filterLow, ui.filterHigh, ui.filterOpen);

    this.langButtons.forEach((btn) => {
      const isActive = btn.dataset.lang === this.lang;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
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
    this.groove.unlockIfArmed();
    this.stopAsking();
    this.flip(false);
    const same = id === this.at.track;
    this.at = { track: id, card: 0 };
    if (same) {
      this.engine.setChoreography(this.getTrackMeta(id).choreography, true);
      this.groove.playDetentClick(1.0);
    } else this.applyTrack(id, true);
    this.showCard();
  }

  /** Put on the record of a page: its music, its colours and the character of its river. */
  private applyTrack(id: TrackId, animate: boolean): void {
    const meta = this.getTrackMeta(id);

    this.shell.dataset.track = id;
    document.documentElement.style.setProperty('--track-accent', meta.accentHex);
    document.documentElement.style.setProperty('--track-glow', meta.glowHex);

    // Keep a single tab stop and follow selection only while navigating the tabs.
    const focusInTabs = this.channelsEl.contains(document.activeElement);
    this.channelButtons.forEach((btn, trackId) => {
      const active = trackId === id;
      btn.tabIndex = active ? 0 : -1;
      btn.setAttribute('aria-selected', String(active));
    });
    const selected = this.channelButtons.get(id)!;
    this.discContentEl.setAttribute('aria-labelledby', selected.id);
    if (focusInTabs) selected.focus({ preventScroll: true });

    // Glide SVG brass tonearm smoothly across the turntable vinyl grooves
    this.placeArm();

    // Switch the music and the character of the river together
    this.groove.setTrack(id);
    this.engine.setChoreography(meta.choreography, animate);

    this.updateCredit();
  }

  private cardsOf({ track, felt }: Place): Card[] {
    if (felt === undefined) return CONTENT[this.lang][track].cards;
    // Meet the visitors where they are, and invite them to come along.
    const ui = UI_STRINGS[this.lang];
    return [
      { title: ui.arrivalReplies[felt] },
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
      card: this.buildCard(this.cardsOf(place)[place.card], place.felt !== undefined && place.card === 0),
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

  /** On the hidden side the arrow keys put on the next record. */
  private changeRecord(direction: Direction): void {
    const index = TRACKS.findIndex(({ id }) => id === this.at.track);
    this.at = { track: TRACKS[(index + direction + TRACKS.length) % TRACKS.length].id, card: 0 };
    this.applyTrack(this.at.track, true);
    this.showCard();
  }

  /** The cards of a page follow each other with the music, unless somebody is busy with one of them. */
  private loop(): void {
    const { track, card } = this.at, disc = this.discContentEl;
    if (this.asking || this.flipped || performance.now() < this.due || track === 'contact' || this.cards.busy) return;
    if (disc.querySelector(':focus-visible') || (matchMedia('(hover: hover)').matches && disc.matches(':hover'))) return;
    this.cards.turn(1, this.stepTo({ ...this.at, card: (card + 1) % this.cardsOf(this.at).length }, 1, false));
  }

  private showCard(): void {
    this.discContentEl.ariaLive = 'polite';
    this.cards.show(this.asking
      ? this.buildQuestion()
      : this.buildCard(this.cardsOf(this.at)[this.at.card], this.at.felt !== undefined && this.at.card === 0));
    this.markStep();
  }

  private markStep(patience = 0): void {
    const cards = this.cardsOf(this.at), { card } = this.at;
    this.dotsEl.replaceChildren(...cards.map((_, i) => el('i', i === card ? 'is-active' : '')));
    const { title = '', lead = '', text = '' } = cards[card];
    this.due = performance.now() + Math.max(patience, READING_MS + LETTER_MS * (title + lead + text).length);
  }

  private updateCredit(): void {
    const { title, artist, source, licence, licenceUrl } = RECORDS[this.at.track].score;
    const link = (text: string, href: string, hint: string) => {
      const a = el('a', undefined, text);
      a.href = href;
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = hint;
      return a;
    };
    const { excerpt } = UI_STRINGS[this.lang];
    this.songCreditEl.replaceChildren(
      link(title, source, `${title} (${excerpt})`), ` ${artist} · `, link(licence, licenceUrl, licenceUrl),
    );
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
      el('h1', 'card-title', ui.arrivalQuestion),
      el('p', 'card-text ask-hint', ui.arrivalHint),
      this.goButton('card-link', `${ui.arrivalSkip} →`, 'home'),
    );
    return card;
  }

  private buildCard({ title, lead, text, go, contact }: Card, spoken: boolean): HTMLElement {
    const card = el('div', 'card');
    if (title) card.append(el('h1', spoken ? 'card-title is-spoken' : 'card-title', title));
    if (lead) card.append(el('p', 'card-lead', lead));
    if (text) card.append(el('p', 'card-text', text));
    if (go) card.append(this.goButton('card-go', go.label, go.to));
    if (contact === 'write') card.append(...this.buildWrite());
    if (contact === 'address') card.append(...this.buildAddress());
    return card;
  }

  private buildWrite(): HTMLElement[] {
    const mail = el('a', 'card-go', UI_STRINGS[this.lang].writeEmail);
    mail.href = `mailto:${CONTACT_INFO.email}?subject=Rio%20Abierto%20—%20${encodeURIComponent(CONTACT_INFO.name)}`;

    const instagram = el('a', 'card-link');
    instagram.href = `https://www.instagram.com/${CONTACT_INFO.instagram}/`;
    instagram.target = '_blank';
    instagram.rel = 'noopener';
    instagram.setAttribute('aria-label', `Instagram: @${CONTACT_INFO.instagram}`);
    instagram.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="1.5" y="1.5" width="13" height="13" rx="3.8" /><circle cx="8" cy="8" r="3.1" />
      <circle class="dot" cx="11.7" cy="4.3" r=".9" /></svg>`;
    instagram.append(`@${CONTACT_INFO.instagram}`);
    return [mail, instagram];
  }

  private buildAddress(): HTMLElement[] {
    const ui = UI_STRINGS[this.lang];
    const copy = el('button', 'card-link', ui.copyEmail);
    copy.type = 'button';
    copy.addEventListener('click', () => {
      this.groove.playDetentClick(1.2);
      void navigator.clipboard?.writeText(CONTACT_INFO.email).catch(() => undefined);
      copy.textContent = ui.copiedEmail;
      window.setTimeout(() => { copy.textContent = ui.copyEmail; }, 1600);
    });
    // A narrow label may break the address after the @.
    const address = el('p', 'card-text card-address'), [name, place] = CONTACT_INFO.email.split('@');
    address.append(`${name}@`, el('wbr'), place);
    return [address, copy];
  }
}

new RioAbiertoTurntableApp();
