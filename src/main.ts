import './styles.css';
import { MixerAudio } from './audio';
import {
  CONTACT_INFO,
  CONTENT,
  TRACKS,
  UI_STRINGS,
  type Lang,
  type TrackId,
  type TrackMeta,
} from './data/content';
import { TurntableHandsEngine } from './hands';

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

  private audio = new MixerAudio();
  private engine: TurntableHandsEngine;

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
  private tonearmEl = document.getElementById('tonearm-arm') as HTMLElement;
  private choreoKickerEl = document.getElementById('choreo-kicker') as HTMLElement;
  private choreoReadoutEl = document.getElementById('choreo-readout') as HTMLElement;
  private hintKeysEl = document.getElementById('hint-keys') as HTMLElement;
  private plinthRegionEl = document.getElementById('plinth-region') as HTMLElement;

  private playBtn = document.getElementById('play-toggle-btn') as HTMLButtonElement;
  private playIconEl = document.getElementById('play-icon') as HTMLElement;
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

    this.engine = new TurntableHandsEngine(svg, {
      onPulse: (energy) => this.updateVuMeter(energy),
    });

    this.buildMixerChannels();
    this.buildDiscDots();
    this.bindControls();
    this.bindKeyboard();

    this.syncLanguageUI();
    this.syncPlayUI();
    this.applyTrack(this.activeTrack, { animate: false, playAudio: false });

    this.engine.start();
  }

  private getTrackMeta(id: TrackId): TrackMeta {
    return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
  }

  private buildMixerChannels(): void {
    this.channelsEl.innerHTML = '';
    TRACKS.forEach((track) => {
      const btn = el('button', 'mixer-btn');
      btn.type = 'button';
      btn.role = 'tab';
      btn.dataset.track = track.id;
      btn.style.setProperty('--btn-led', track.accentHex);

      const led = el('span', 'btn-led-bar');
      led.setAttribute('aria-hidden', 'true');

      const row = el('span', 'btn-row');
      const ch = el('span', 'btn-ch', track.number);
      const label = el('span', 'btn-label', CONTENT[this.lang][track.id].navLabel);

      row.append(ch, label);
      btn.append(led, row);

      btn.addEventListener('click', () => {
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
        this.selectTrack(track.id);
      });
      this.discDotsEl.appendChild(dot);
      this.dotButtons.set(track.id, dot);
    });
  }

  private bindControls(): void {
    this.brandBtn.addEventListener('click', () => {
      this.selectTrack('home');
    });

    this.langButtons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.lang as Lang | undefined;
        if (!nextLang || nextLang === this.lang) return;
        this.lang = nextLang;
        this.audio.playDetentClick(1.18);
        this.syncLanguageUI();
        this.renderCenterContent(this.activeTrack);
        this.updateReadouts();
      });
    });

    this.playBtn.addEventListener('click', () => {
      const nextPlaying = !this.engine.getPlaying();
      this.engine.setPlaying(nextPlaying);
      this.audio.playDetentClick(nextPlaying ? 1.05 : 0.82);
      this.syncPlayUI();
    });

    this.rpmBtn.addEventListener('click', () => {
      const nextRpm: 33 | 45 = this.engine.getSpeed() === 33 ? 45 : 33;
      this.engine.setSpeed(nextRpm);
      this.audio.playDetentClick(nextRpm === 45 ? 1.25 : 0.9);
      this.rpmLabelEl.textContent = String(nextRpm);
      this.rpmBtn.classList.toggle('is-fast', nextRpm === 45);
      this.updateReadouts();
    });

    this.soundBtn.addEventListener('click', () => {
      const enabled = this.audio.toggle();
      this.soundBtn.classList.toggle('is-active', enabled);
      this.soundBtn.setAttribute('aria-pressed', String(enabled));
      if (enabled) {
        this.audio.playTrackCue(this.activeTrack);
      }
    });
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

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
        const nextPlaying = !this.engine.getPlaying();
        this.engine.setPlaying(nextPlaying);
        this.audio.playDetentClick(nextPlaying ? 1.05 : 0.82);
        this.syncPlayUI();
        return;
      }

      if (ev.key === 'l' || ev.key === 'L') {
        const order: Lang[] = ['de', 'it', 'en'];
        const nextLang = order[(order.indexOf(this.lang) + 1) % order.length];
        this.lang = nextLang;
        this.audio.playDetentClick(1.18);
        this.syncLanguageUI();
        this.renderCenterContent(this.activeTrack);
        this.updateReadouts();
      }
    });
  }

  private syncPlayUI(): void {
    const playing = this.engine.getPlaying();
    const ui = UI_STRINGS[this.lang];
    this.shell.dataset.playing = String(playing);
    this.playBtn.classList.toggle('is-active', playing);
    this.playBtn.setAttribute('aria-pressed', String(playing));
    this.playBtn.setAttribute('aria-label', playing ? ui.pauseLabel : ui.playLabel);
    this.playIconEl.textContent = playing ? '❚❚' : '▶';
  }

  private syncLanguageUI(): void {
    const ui = UI_STRINGS[this.lang];
    document.documentElement.lang = this.lang;
    document.title = ui.htmlTitle;

    this.brandSubEl.textContent = ui.mixerBrandSub;
    this.discSideEl.textContent = ui.sideLabel;
    this.arcTopEl.textContent = ui.ringArcTop;
    this.arcBottomEl.textContent = ui.ringArcBottom;
    this.choreoKickerEl.textContent = ui.choreoPrefix;
    this.hintKeysEl.textContent = ui.hintKeys;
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
  }

  private selectTrack(id: TrackId): void {
    if (id === this.activeTrack) {
      // Pressing the active mixer channel gives a gentle cue pulse without blanking text
      this.engine.setChoreography(this.getTrackMeta(id).choreography, true);
      this.audio.playTrackCue(id);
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

    // Update physical mixer channel push-buttons
    this.channelButtons.forEach((btn, trackId) => {
      const active = trackId === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    // Update bottom center-disc dots
    this.dotButtons.forEach((dot, trackId) => {
      dot.classList.toggle('is-active', trackId === id);
    });

    // Glide tonearm to this vinyl track band
    this.tonearmEl.style.transform = `translate(-50%, 0) rotate(${meta.tonearmDeg}deg)`;

    // Update track number & plinth choreography readout
    this.discTrackNumEl.textContent = `${meta.number} / 0${TRACKS.length}`;
    this.updateReadouts();

    // Morph dancing hand-pair choreography + give subtle vinyl cue impulse
    this.engine.setChoreography(meta.choreography, opts.animate);

    if (opts.playAudio) {
      this.audio.playTrackCue(id);
    }

    // Smooth center content transition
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
    const rpmText = this.engine.getSpeed() === 45 ? '45 RPM' : '33⅓ RPM';
    this.choreoReadoutEl.textContent = `${meta.number} · ${content.choreographyName} · ${rpmText}`;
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

    if (data.body) {
      frag.appendChild(el('p', 'disc-copy', data.body));
    }

    if (data.tags && data.tags.length > 0) {
      const tagsWrap = el('div', 'disc-tags');
      data.tags.forEach((tag) => {
        tagsWrap.appendChild(el('span', 'disc-tag', tag));
      });
      frag.appendChild(tagsWrap);
    }

    if (data.quote) {
      frag.appendChild(el('p', 'disc-quote', data.quote));
    }

    if (data.items && data.items.length > 0) {
      const list = el('div', 'disc-sessions');
      data.items.forEach((item) => {
        const row = el('div', 'session-row');
        row.appendChild(el('span', 'session-title', item.title));
        row.appendChild(el('span', 'session-detail', item.detail));
        list.appendChild(row);
      });
      frag.appendChild(list);
    }

    if (id === 'contact') {
      const actions = el('div', 'contact-actions');

      const mailLink = el('a', 'contact-primary-btn', `${ui.writeEmail} →`);
      mailLink.href = `mailto:${CONTACT_INFO.email}?subject=Rio%20Abierto%20—%20${encodeURIComponent(CONTACT_INFO.name)}`;

      const pill = el('div', 'contact-email-pill');
      const emailSpan = el('span', 'contact-email-text', CONTACT_INFO.email);
      const copyBtn = el('button', 'copy-mini-btn', ui.copyEmail);
      copyBtn.type = 'button';
      copyBtn.addEventListener('click', () => {
        this.audio.playDetentClick(1.2);
        void navigator.clipboard?.writeText(CONTACT_INFO.email).catch(() => undefined);
        copyBtn.textContent = ui.copiedEmail;
        copyBtn.classList.add('is-copied');
        window.setTimeout(() => {
          copyBtn.textContent = UI_STRINGS[this.lang].copyEmail;
          copyBtn.classList.remove('is-copied');
        }, 1600);
      });

      pill.append(emailSpan, copyBtn);
      actions.append(mailLink, pill);
      frag.appendChild(actions);

      frag.appendChild(el('p', 'disc-meta', `${data.locationLine ?? ''} · ${ui.languagesSpoken}`));
    } else {
      if (data.locationLine) {
        frag.appendChild(el('p', 'disc-meta', data.locationLine));
      }

      if (data.ctaLabel && data.ctaTarget) {
        const target = data.ctaTarget;
        const cta = el('button', 'disc-cta', `${data.ctaLabel} →`);
        cta.type = 'button';
        cta.addEventListener('click', () => {
          this.selectTrack(target);
        });
        frag.appendChild(cta);
      }
    }

    this.discContentEl.innerHTML = '';
    this.discContentEl.appendChild(frag);
  }

  private updateVuMeter(energy: number): void {
    this.vuTick += 1;
    // Update VU bars at ~20Hz to stay gentle and authentic
    if (this.vuTick % 3 !== 0) return;

    const playing = this.engine.getPlaying();
    const weights = [0.55, 0.82, 1.0, 0.92, 0.74, 0.62, 0.44];
    const now = performance.now() * 0.004;

    this.vuBars.forEach((bar, i) => {
      if (!playing) {
        bar.style.height = '3px';
        return;
      }
      const shimmer = 0.75 + 0.25 * Math.sin(now + i * 1.15);
      const h = Math.round(4 + energy * weights[i] * shimmer * 12);
      bar.style.height = `${h}px`;
    });
  }
}

new RioAbiertoTurntableApp();
