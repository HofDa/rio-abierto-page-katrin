const SVG_NS = 'http://www.w3.org/2000/svg';
const RADIUS = 492;
/** Text size on the screen, and its limits in the 1200-unit drawing. */
const TEXT_PIXELS = 19.8;
const SMALLEST = 30;
const LARGEST = 56;
const LONGEST = RADIUS * 2.86;

/** The middle of the dark record, between the label and the rim. */
const WORD_RADIUS = 320;

type Side = 'top' | 'bottom';
interface Word { text: string; turn: number; ink: string }

let paths = 0;

function shape<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

/** An arc that reads from left to right, above or below the record. */
function arc(side: Side, radius: number, from: number, to: number) {
  const point = (angle: number) => `${(radius * Math.cos(angle)).toFixed(1)},${(radius * Math.sin(angle)).toFixed(1)}`;
  return `M ${point(from)} A ${radius},${radius} 0 0,${side === 'top' ? 1 : 0} ${point(to)}`;
}

/** A piece of the ring from one radius to another. */
function wedge(inner: number, outer: number, from: number, to: number) {
  const point = (radius: number, angle: number) =>
    `${(radius * Math.cos(angle)).toFixed(1)},${(radius * Math.sin(angle)).toFixed(1)}`;
  return `M ${point(inner, from)} L ${point(outer, from)} A ${outer},${outer} 0 0,1 ${point(outer, to)}`
    + ` L ${point(inner, to)} A ${inner},${inner} 0 0,0 ${point(inner, from)} Z`;
}

/** Words on the record and on the river: the answers to a question, or a short message. */
export class RingText {
  private svg: SVGSVGElement;
  private layer: SVGGElement;
  private status: HTMLElement;
  private draw?: () => void;
  private timer = 0;

  constructor(svg: SVGSVGElement, layer: SVGGElement, status: HTMLElement) {
    this.svg = svg;
    this.layer = layer;
    this.status = status;
    // Words have to be measured again when the page or its fonts change.
    let width = svg.getBoundingClientRect().width;
    new ResizeObserver(([entry]) => {
      if (width === entry.contentRect.width) return;
      width = entry.contentRect.width;
      this.draw?.();
    }).observe(svg);
    document.fonts.addEventListener('loadingdone', () => this.draw?.());
  }

  /** Every picture on the ring gets its word on the record beside it. Together they are one button. */
  ask(question: string, words: Word[], lean: (index: number) => void, choose: (index: number) => void) {
    window.clearTimeout(this.timer);
    this.draw = () => {
      const focused = [...this.layer.querySelectorAll('.ring-word')].indexOf(document.activeElement!);
      const group = shape('g', { role: 'group', 'aria-label': question });
      this.layer.replaceChildren(group);
      const size = this.svg.getBoundingClientRect().width || 1200;
      let font = Math.max(57, Math.min(74, 18.5 * 1200 / size));
      // Measure all five words together, with a single layout pass.
      const samples = words.map(({ text }) => {
        const sample = shape('text', { class: 'ring-word-text', 'font-size': font });
        sample.textContent = text;
        return sample;
      });
      group.append(...samples);
      const longest = Math.max(...samples.map(sample => sample.getComputedTextLength()));
      group.replaceChildren();
      font *= Math.min(1, 340 / longest);
      const half = Math.PI / words.length;
      words.forEach(({ text, turn, ink }, index) => {
        const middle = turn * 2 * Math.PI, side = Math.sin(middle) > .5 ? 'bottom' : 'top';
        const direction = side === 'top' ? 1 : -1;
        const word = shape('g', { class: 'ring-word', role: 'button', tabindex: 0, 'aria-label': text });
        word.style.setProperty('--ink', ink);
        word.style.animationDelay = `${index * 90}ms`;
        const id = `ring-text-path-${paths++}`;
        const from = middle - direction * half, to = middle + direction * half;
        word.append(
          shape('path', { class: 'ring-reach', d: wedge(262, 589, middle - half, middle + half) }),
          shape('path', { class: 'ring-beam', d: wedge(262, 371, middle - half + .012, middle + half - .012) }),
          shape('path', { id, fill: 'none', d: arc(side, WORD_RADIUS - font * (side === 'top' ? .27 : -.2), from, to) }),
          this.along(id, text, 'ring-word-text', font),
        );
        // The pictures lie on the water, but here they are chosen and not stirred.
        word.addEventListener('pointerdown', ev => ev.stopPropagation());
        for (const type of ['pointerenter', 'focus']) word.addEventListener(type, () => lean(index));
        for (const type of ['pointerleave', 'blur']) word.addEventListener(type, () => lean(-1));
        word.addEventListener('click', () => choose(index));
        word.addEventListener('keydown', ev => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          ev.preventDefault();
          choose(index);
        });
        group.append(word);
        if (index === focused) word.focus();
      });
    };
    this.draw();
  }

  /** Show one line for a few seconds. */
  say(text: string, seconds = 5) {
    window.clearTimeout(this.timer);
    this.status.textContent = text;
    this.draw = () => {
      const group = shape('g', { 'aria-hidden': 'true' });
      this.layer.replaceChildren(group);
      this.write(group, text);
    };
    this.draw();
    this.timer = window.setTimeout(() => this.clear(), seconds * 1000);
  }

  clear() {
    window.clearTimeout(this.timer);
    this.draw = undefined;
    const old = this.layer.firstElementChild;
    old?.classList.add('is-leaving');
    this.timer = window.setTimeout(() => old?.remove(), 600);
  }

  /** One line on a dark ribbon at the top of the ring. */
  private write(group: SVGGElement, text: string) {
    const size = this.svg.getBoundingClientRect().width || 1200;
    let font = Math.max(SMALLEST, Math.min(LARGEST, TEXT_PIXELS * 1200 / size));
    let length = this.measure(group, text, 'ring-line-text', font);
    const fit = Math.min(1, LONGEST / length);
    font *= fit;
    length *= fit;
    const half = length / 2 / RADIUS, slack = font / RADIUS, top = -Math.PI / 2;
    const id = `ring-text-path-${paths++}`;
    const line = shape('g', { class: 'ring-line' });
    line.append(
      shape('path', { class: 'ring-ribbon', d: arc('top', RADIUS, top - half, top + half), 'stroke-width': (font * 1.72).toFixed(1) }),
      shape('path', { id, fill: 'none', d: arc('top', RADIUS - font * .32, top - half - slack, top + half + slack) }),
      this.along(id, text, 'ring-line-text', font),
    );
    group.append(line);
  }

  private measure(group: SVGGElement, text: string, className: string, font: number): number {
    const sample = shape('text', { class: className, 'font-size': font });
    sample.textContent = text;
    group.append(sample);
    const length = sample.getComputedTextLength();
    sample.remove();
    return length;
  }

  private along(id: string, text: string, className: string, font: number) {
    const line = shape('text', { class: className, 'font-size': font.toFixed(1) });
    const path = shape('textPath', { href: '#' + id, startOffset: '50%', 'text-anchor': 'middle' });
    path.textContent = text;
    line.append(path);
    return line;
  }
}
