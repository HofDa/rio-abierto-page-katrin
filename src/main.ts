import './styles.css';
import { SynchronizedGrooveEngine, type MusicSyncState } from './audio';
import {
  CONTACT_INFO,
  CONTENT,
  TRACKS,
  UI_STRINGS,
  type Lang,
  type TrackId,
  type TrackMeta,
} from './data/content';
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
  /** The question at the start waits for an answer, or for any other way in. */
  private arriving = true;

  // Key DOM refs
  private shell = document.getElementById('app') as HTMLElement;
  private channelsEl = document.getElementById('mixer-channels') as HTMLElement;
  private discContentEl = document.getElementById('disc-content') as HTMLElement;
  private discDotsEl = document.getElementById('disc-dots') as HTMLElement;
  private discSideEl = document.getElementById('disc-side') as HTMLElement;
  private discTrackNumEl = document.getElementById('disc-track-num') as HTMLElement;
  private brandSubEl = document.getElementById('brand-sub') as HTMLElement;
  private arcTopEl = document.getElementById('arc-text-top') as unknown as SVGTextPathElement;
  private arcBottomEl = document.getElementById('arc-text-bottom') as unknown as SVGTextPathElement;
  private tonearmEl = document.getElementById('tonearm-arm') as unknown as SVGGElement;
  private choreoReadoutEl = document.getElementById('choreo-readout') as HTMLElement;
  private songCreditEl = document.getElementById('song-credit') as HTMLElement;
  private hintKeysEl = document.getElementById('hint-keys') as HTMLElement;
  private plinthRegionEl = document.getElementById('plinth-region') as HTMLElement;

  private playBtn = document.getElementById('play-toggle-btn') as HTMLButtonElement;
  private rpmBtn = document.getElementById('rpm-toggle-btn') as HTMLButtonElement;
  private rpmLabelEl = document.getElementById('rpm-label') as HTMLElement;
  private soundBtn = document.getElementById('sound-toggle-btn') as HTMLButtonElement;
  private brandBtn = document.getElementById('brand-home-btn') as HTMLButtonElement;

  private langButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.lang-btn'));
  private vuBars = Array.from(document.querySelectorAll<HTMLElement>('.vu-bar'));

  private channelButtons = new Map<TrackId, HTMLButtonElement>();
  private dotButtons = new Map<TrackId, HTMLButtonElement>();
  private switchTimer: number | null = null;
  private vuTick = 0;

  constructor() {
    const svg = document.getElementById('turntable-svg') as unknown as SVGSVGElement;

    this.groove = new SynchronizedGrooveEngine((active, armed) => {
      this.syncSoundUI(active, armed);
    });

    this.engine = new Turntable(svg, {
      sampleSync: () => this.groove.sampleSync(),
      onPulse: (sync) => this.updateVuMeter(sync),
      onSplash: (place, depth) => {
        this.endArrival();
        this.groove.playRipple(place, depth);
      },
      onCircle: () => {
        this.groove.playCircle();
        this.ringText.say(UI_STRINGS[this.lang].circleClosed, 6);
      },
      onGrab: () => {
        this.endArrival();
        this.groove.beginScratch();
      },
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
    this.buildDiscDots();
    this.bindControls();
    this.bindFirstGesture();
    this.bindKeyboard();

    this.syncLanguageUI();
    this.syncPlayUI();
    this.syncSoundUI(this.groove.isSoundActive(), this.groove.isSoundArmed());
    this.applyTrack(this.activeTrack, { animate: false, playAudio: false });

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
        this.groove.unlockIfArmed();
        this.selectTrack(track.id);
      });

      this.channelsEl.appendChild(btn);
      this.channelButtons.set(track.id, btn);
    });
  }

  private buildDiscDots(): void {
    this.discDotsEl.innerHTML = '';
    TRACKS.forEach((track) => {
      const dot = el('button', 'disc-dot');
      dot.type = 'button';
      dot.dataset.track = track.id;
      dot.setAttribute('aria-label', CONTENT[this.lang][track.id].navLabel);
      dot.addEventListener('click', () => {
        this.groove.unlockIfArmed();
        this.selectTrack(track.id);
      });
      this.discDotsEl.appendChild(dot);
      this.dotButtons.set(track.id, dot);
    });
  }

  /** The first touch or key anywhere sets the stuck record free and lets the music in. */
  private bindFirstGesture(): void {
    const start = (ev: Event) => {
      const key = ev instanceof KeyboardEvent ? ev.key : '';
      const modified = ev instanceof KeyboardEvent && (ev.ctrlKey || ev.metaKey || ev.altKey);
      if (modified || ['Tab', 'Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'Escape'].includes(key)) return;
      if (this.engine.loosen(ev instanceof PointerEvent ? ev : undefined)) this.groove.free();
      // The buttons for sound and pause, and their shortcuts, handle their own first gesture.
      const target = ev.target instanceof Element ? ev.target : document.body;
      if (target.closest('#sound-toggle-btn, #play-toggle-btn')) return;
      if (key.toLowerCase() === 'm' || (key === ' ' && target === document.body)) return;
      if (this.groove.unlockIfArmed()) {
        this.syncSoundUI(true, false);
      }
      window.removeEventListener('pointerdown', start, true);
      window.removeEventListener('keydown', start, true);
    };
    window.addEventListener('pointerdown', start, true);
    window.addEventListener('keydown', start, true);
    for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
      window.addEventListener(type, () => this.groove.wake(), true);
    }
  }

  private bindControls(): void {
    this.brandBtn.addEventListener('click', () => {
      this.groove.unlockIfArmed();
      this.selectTrack('home');
    });

    this.langButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang as Lang | undefined;
        if (!nextLang || nextLang === this.lang) return;
        this.groove.unlockIfArmed();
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
      this.updateReadouts();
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
    this.renderCenterContent(this.activeTrack);
    this.updateReadouts();
  }

  private togglePlaying(): void {
    const playing = !this.engine.getPlaying();
    this.groove.setPlaying(playing);
    this.engine.setPlaying(playing);
    if (playing) this.groove.unlockIfArmed();
    this.groove.playDetentClick(playing ? 1.05 : 0.82);
    this.syncPlayUI();
    if (this.arriving) return;
    if (this.engine.isResting()) this.ringText.say(UI_STRINGS[this.lang].stillness, 7);
    else this.ringText.clear();
  }

  private askArrival(): void {
    const { arrivalQuestion, arrivalWords } = UI_STRINGS[this.lang];
    this.ringText.ask(arrivalQuestion, arrivalWords, (index, x, y) => {
      this.arriving = false;
      this.engine.feel(index, x, y);
      this.groove.feel(index);
      this.ringText.say(UI_STRINGS[this.lang].arrivalReplies[index]);
    });
  }

  private endArrival(): void {
    if (!this.arriving) return;
    this.arriving = false;
    this.ringText.clear();
  }

  private syncPlayUI(): void {
    const playing = this.engine.getPlaying();
    const ui = UI_STRINGS[this.lang];
    this.shell.dataset.playing = String(playing);
    if (!playing) this.vuBars.forEach(bar => { bar.style.height = '3px'; });
    const action = playing ? ui.pauseLabel : ui.playLabel;
    this.playBtn.setAttribute('aria-label', action);
    this.playBtn.title = action;
  }

  private syncSoundUI(active: boolean, armed: boolean): void {
    this.soundBtn.classList.toggle('is-active', active);
    this.soundBtn.classList.toggle('is-armed', armed);
    this.soundBtn.setAttribute('aria-pressed', String(active));
  }

  private syncLanguageUI(): void {
    const ui = UI_STRINGS[this.lang];
    document.documentElement.lang = this.lang;
    document.title = ui.htmlTitle;

    this.brandSubEl.textContent = ui.mixerBrandSub;
    this.brandBtn.setAttribute('aria-label', `${CONTACT_INFO.name} — ${CONTENT[this.lang].home.navLabel}`);
    this.discSideEl.textContent = ui.sideLabel;
    this.arcTopEl.textContent = ui.ringArcTop;
    this.arcBottomEl.textContent = ui.ringArcBottom;
    this.hintKeysEl.textContent = ui.hintKeys;
    this.soundBtn.setAttribute('aria-label', ui.soundLabel);
    this.soundBtn.title = `${ui.soundLabel} (M)`;
    this.plinthRegionEl.textContent =
      this.lang === 'de'
        ? CONTACT_INFO.regionDe
        : this.lang === 'it'
          ? CONTACT_INFO.regionIt
          : CONTACT_INFO.regionEn;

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
      const dot = this.dotButtons.get(track.id);
      dot?.setAttribute('aria-label', label);
    });

    this.syncPlayUI();
    if (this.arriving) this.askArrival();
  }

  private selectTrack(id: TrackId): void {
    this.endArrival();
    if (id === this.activeTrack) {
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

    // Update bottom center-disc dots
    this.dotButtons.forEach((dot, trackId) => {
      dot.classList.toggle('is-active', trackId === id);
      dot.setAttribute('aria-current', String(trackId === id));
    });

    // Glide SVG brass tonearm smoothly across the turntable vinyl grooves
    this.tonearmEl.style.transform = `rotate(${meta.tonearmDeg}deg)`;

    // Switch the music and the character of the river together
    this.groove.setTrack(id);
    this.engine.setChoreography(meta.choreography, opts.animate);

    // Update track number & plinth choreography readout
    this.discTrackNumEl.textContent = `${meta.number} / 0${TRACKS.length}`;
    this.updateReadouts();

    if (this.switchTimer !== null) {
      window.clearTimeout(this.switchTimer);
      this.switchTimer = null;
    }

    if (!opts.animate) {
      this.renderCenterContent(id);
      return;
    }

    this.discContentEl.classList.add('is-switching');
    this.switchTimer = window.setTimeout(() => {
      this.renderCenterContent(id);
      this.discContentEl.classList.remove('is-switching');
      this.switchTimer = null;
    }, 150);
  }

  private updateReadouts(): void {
    const meta = this.getTrackMeta(this.activeTrack);
    const content = CONTENT[this.lang][this.activeTrack];
    const bpm = this.groove.getCurrentBpm();
    this.choreoReadoutEl.textContent = `${meta.number} · ${content.choreographyName} · ${bpm} BPM`;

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

  private renderCenterContent(id: TrackId): void {
    const data = CONTENT[this.lang][id];
    const ui = UI_STRINGS[this.lang];

    const frag = document.createDocumentFragment();

    frag.appendChild(el('p', 'disc-eyebrow', data.eyebrow));
    frag.appendChild(el('h1', 'disc-heading', data.heading));

    if (data.subtitle) {
      frag.appendChild(el('p', 'disc-subtitle', data.subtitle));
    }

    // Narrow layouts keep the title and action on the record and place longer text below it.
    const details = el('div', 'disc-details');
    frag.appendChild(details);
    if (data.body) {
      details.appendChild(el('p', 'disc-copy', data.body));
    }

    if (data.tags && data.tags.length > 0) {
      const tagsWrap = el('div', 'disc-tags');
      data.tags.forEach((tag) => {
        tagsWrap.appendChild(el('span', 'disc-tag', tag));
      });
      details.appendChild(tagsWrap);
    }

    if (data.quote) {
      details.appendChild(el('p', 'disc-quote', data.quote));
    }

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
      frag.appendChild(mailLink);
      details.appendChild(pill);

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
      details.appendChild(el('p', 'disc-meta', `${data.locationLine ?? ''} · ${ui.languagesSpoken}`));
    } else {
      if (data.locationLine) {
        frag.appendChild(el('p', 'disc-meta', data.locationLine));
      }

      if (data.ctaLabel && data.ctaTarget) {
        const target = data.ctaTarget;
        const cta = el('button', 'disc-cta', `${data.ctaLabel} →`);
        cta.type = 'button';
        cta.addEventListener('click', () => {
          this.groove.unlockIfArmed();
          this.selectTrack(target);
        });
        frag.appendChild(cta);
      }
    }

    this.discContentEl.innerHTML = '';
    this.discContentEl.appendChild(frag);
  }

  private updateVuMeter(sync: MusicSyncState): void {
    this.vuTick += 1;
    if (this.vuTick % 2 !== 0) return;

    const playing = this.engine.getPlaying();
    // 7 frequency-weighted bars: bass frame-drum on left, conga mid, marimba melody on right!
    const bands = [
      sync.kickPulse * 1.0,
      sync.kickPulse * 0.85 + sync.accentPulse * 0.25,
      sync.kickPulse * 0.55 + sync.accentPulse * 0.65,
      sync.accentPulse * 0.95 + sync.melodyPulse * 0.3,
      sync.accentPulse * 0.55 + sync.melodyPulse * 0.75,
      sync.melodyPulse * 0.95 + sync.phraseBreath * 0.2,
      sync.melodyPulse * 0.72 + sync.phraseBreath * 0.3,
    ];

    this.vuBars.forEach((bar, i) => {
      if (!playing) {
        bar.style.height = '3px';
        return;
      }
      const level = Math.min(1, bands[i] ?? 0);
      const h = Math.round(3 + level * 13);
      bar.style.height = `${h}px`;
    });
  }
}

new RioAbiertoTurntableApp();
