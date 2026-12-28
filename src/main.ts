import './styles.css';
import { SynchronizedGrooveEngine } from './audio';
import {
  CONTACT_INFO,
  CONTENT,
  TRACKS,
  UI_STRINGS,
  type Lang,
  type TrackId,
  type TrackMeta,
} from './data/content';
import { FEELINGS } from './feelings';
import { RECORDS } from './records.ts';
import { RingText } from './ring-text';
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

class RioAbiertoTurntableApp {
  private lang: Lang = detectInitialLang();
  private activeTrack: TrackId = 'home';

  private groove: SynchronizedGrooveEngine;
  private engine: Turntable;
  private ringText: RingText;
  /** The page opens with a question and waits for an answer, or for any other way in. */
  private asking = true;
  /** The answer stays on the label until the visitor moves on. */
  private felt?: number;

  // Key DOM refs
  private shell = document.getElementById('app') as HTMLElement;
  private channelsEl = document.getElementById('mixer-channels') as HTMLElement;
  private discContentEl = document.getElementById('disc-content') as HTMLElement;
  private brandSubEl = document.getElementById('brand-sub') as HTMLElement;
  private tonearmEl = document.getElementById('tonearm-arm') as unknown as SVGGElement;
  private songCreditEl = document.getElementById('song-credit') as HTMLElement;
  private hintKeysEl = document.getElementById('hint-keys') as HTMLElement;

  private playBtn = document.getElementById('play-toggle-btn') as HTMLButtonElement;
  private rpmBtn = document.getElementById('rpm-toggle-btn') as HTMLButtonElement;
  private rpmLabelEl = document.getElementById('rpm-label') as HTMLElement;
  private soundBtn = document.getElementById('sound-toggle-btn') as HTMLButtonElement;
  private brandBtn = document.getElementById('brand-home-btn') as HTMLButtonElement;

  private langButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.lang-btn'));

  private channelButtons = new Map<TrackId, HTMLButtonElement>();
  private switchTimer: number | null = null;

  constructor() {
    const svg = document.getElementById('turntable-svg') as unknown as SVGSVGElement;

    this.groove = new SynchronizedGrooveEngine((active, armed) => {
      this.syncSoundUI(active, armed);
    });

    this.engine = new Turntable(svg, {
      sampleSync: () => this.groove.sampleSync(),
      onSplash: (place, depth) => this.groove.playRipple(place, depth),
      onCircle: () => {
        this.groove.playCircle();
        this.ringText.say(UI_STRINGS[this.lang].circleClosed, 6);
      },
      onGrab: () => this.groove.beginScratch(),
      onScratch: (turns, elapsed) => this.groove.scratchBy(turns, elapsed),
      onRelease: () => this.groove.endScratch(),
    });

    this.ringText = new RingText(
      svg,
      document.getElementById('ring-text') as unknown as SVGGElement,
      document.getElementById('ring-status') as HTMLElement,
    );

    this.groove.setPlaying(this.engine.getPlaying());

    this.buildMixerChannels();
    this.bindControls();
    this.bindGestures();
    this.bindKeyboard();

    this.syncLanguageUI();
    this.syncPlayUI();
    this.syncSoundUI(this.groove.isSoundActive(), this.groove.isSoundArmed());
    this.applyTrack(this.activeTrack, { animate: false, playAudio: false });

    this.engine.start();
    document.fonts.addEventListener('loadingdone', () => this.fitTitle());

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
        const curIdx = TRACKS.findIndex((t) => t.id === this.activeTrack);
        const delta = ev.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (curIdx + delta + TRACKS.length) % TRACKS.length;
        ev.preventDefault();
        this.selectTrack(TRACKS[nextIdx].id);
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
    this.renderCenter();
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
      this.felt = index;
      this.switchCenter(() => this.discContentEl.querySelector<HTMLElement>('.disc-cta')?.focus({ preventScroll: true }));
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
    const parked = this.asking && !this.groove.isSoundActive();
    this.tonearmEl.style.transform = `rotate(${parked ? -8.7 : this.getTrackMeta(this.activeTrack).tonearmDeg}deg)`;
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
    const opening = this.asking || this.felt !== undefined;
    this.stopAsking();
    this.felt = undefined;
    if (id === this.activeTrack) {
      if (opening) this.switchCenter();
      this.engine.setChoreography(this.getTrackMeta(id).choreography, true);
      this.groove.playDetentClick(1.0);
      return;
    }
    this.applyTrack(id, { animate: true, playAudio: true });
  }

  private applyTrack(id: TrackId, opts: { animate: boolean; playAudio: boolean }): void {
    this.activeTrack = id;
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
    this.engine.setChoreography(meta.choreography, opts.animate);

    this.updateCredit();
    if (opts.animate) this.switchCenter();
    else this.renderCenter();
  }

  private switchCenter(then?: () => void): void {
    if (this.switchTimer !== null) window.clearTimeout(this.switchTimer);
    this.discContentEl.classList.add('is-switching');
    this.switchTimer = window.setTimeout(() => {
      this.renderCenter();
      this.discContentEl.classList.remove('is-switching');
      this.switchTimer = null;
      then?.();
    }, 150);
  }

  private updateCredit(): void {
    const { title, artist, source, licence, licenceUrl } = RECORDS[this.activeTrack].score;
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

  private renderCenter(): void {
    if (this.asking) this.renderQuestion();
    else if (this.felt !== undefined) this.renderAnswer(this.felt);
    else this.renderCenterContent(this.activeTrack);
    this.fitTitle();
  }

  /** The title grows until its lines reach the edge of the round label. */
  private fitTitle(): void {
    const title = this.discContentEl.querySelector<HTMLElement>('.disc-heading')!;
    const disc = this.discContentEl.parentElement!.getBoundingClientRect();
    const lines = document.createRange();
    lines.selectNodeContents(title);
    const fits = () => [...lines.getClientRects()].every(({ left, right, top, height }) =>
      [left, right].every((x) => [top + height * .2, top + height * .8].every((y) =>
        Math.hypot(x - disc.x - disc.width / 2, y - disc.y - disc.height / 2) < disc.width * .473)));
    for (let size = 100; size >= 50; size -= 2) {
      title.style.setProperty('--fit', String(size / 1000));
      if (fits()) return;
    }
  }

  private goButton(className: string, label: string, target: TrackId): HTMLButtonElement {
    const button = el('button', className, `${label} →`);
    button.type = 'button';
    button.addEventListener('click', () => this.selectTrack(target));
    return button;
  }

  private renderQuestion(): void {
    const ui = UI_STRINGS[this.lang];
    const details = el('div', 'disc-details');
    details.append(el('p', 'disc-lead ask-hint', ui.arrivalHint), el('p', 'disc-copy', ui.arrivalContext),
      this.goButton('disc-link', ui.arrivalSkip, 'home'));
    this.discContentEl.replaceChildren(el('h1', 'disc-heading ask-heading', ui.arrivalQuestion), details);
  }

  /** Meet the visitors where they are, and invite them to come along. */
  private renderAnswer(feeling: number): void {
    const ui = UI_STRINGS[this.lang];
    const details = el('div', 'disc-details');
    details.append(
      el('p', 'disc-lead', ui.arrivalInvitations[feeling]),
      this.goButton('disc-cta', CONTENT[this.lang].sessions.ctaLabel!, 'contact'),
      this.goButton('disc-link', ui.arrivalAbout, 'method'),
    );
    this.discContentEl.replaceChildren(el('h1', 'disc-heading answer-heading', ui.arrivalReplies[feeling]), details);
  }

  private renderCenterContent(id: TrackId): void {
    const data = CONTENT[this.lang][id];
    const ui = UI_STRINGS[this.lang];

    // The record carries only the title. Everything else stands in large type beside it.
    const details = el('div', 'disc-details');
    this.discContentEl.replaceChildren(el('h1', 'disc-heading', data.heading), details);
    if (data.lead) details.append(el('p', 'disc-lead', data.lead));
    if (data.body) details.append(el('p', 'disc-copy', data.body));

    if (data.items && data.items.length > 0) {
      const list = el('div', 'disc-sessions');
      data.items.forEach((item) => {
        const row = el('div', 'session-row');
        row.appendChild(el('span', 'session-title', item.title));
        row.appendChild(el('span', 'session-detail', item.detail));
        list.appendChild(row);
      });
      details.appendChild(list);
    }

    if (id === 'contact') {
      const mailLink = el('a', 'contact-primary-btn', `${ui.writeEmail} →`);
      mailLink.href = `mailto:${CONTACT_INFO.email}?subject=Rio%20Abierto%20—%20${encodeURIComponent(CONTACT_INFO.name)}`;

      const pill = el('div', 'contact-email-pill');
      const emailSpan = el('span', 'contact-email-text', CONTACT_INFO.email);
      const copyBtn = el('button', 'copy-mini-btn', ui.copyEmail);
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', () => {
        this.groove.playDetentClick(1.2);
        void navigator.clipboard?.writeText(CONTACT_INFO.email).catch(() => undefined);
        copyBtn.textContent = ui.copiedEmail;
        copyBtn.classList.add('is-copied');
        window.setTimeout(() => {
          copyBtn.textContent = UI_STRINGS[this.lang].copyEmail;
          copyBtn.classList.remove('is-copied');
        }, 1600);
      });

      pill.append(emailSpan, copyBtn);
      details.append(mailLink, pill);

      const instagram = el('a', 'contact-instagram');
      instagram.href = `https://www.instagram.com/${CONTACT_INFO.instagram}/`;
      instagram.target = '_blank';
      instagram.rel = 'noopener';
      instagram.setAttribute('aria-label', `Instagram: @${CONTACT_INFO.instagram}`);
      instagram.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">
        <rect x="1.5" y="1.5" width="13" height="13" rx="3.8" /><circle cx="8" cy="8" r="3.1" />
        <circle class="dot" cx="11.7" cy="4.3" r=".9" /></svg>`;
      instagram.append(`@${CONTACT_INFO.instagram}`);
      details.appendChild(instagram);
    } else if (data.ctaLabel && data.ctaTarget) {
      details.append(this.goButton('disc-cta', data.ctaLabel, data.ctaTarget));
    }
  }
}

new RioAbiertoTurntableApp();
