const SVG_NS = 'http://www.w3.org/2000/svg';
const RADIUS = 492;
/** Text size on the screen, and its limits in the 1200-unit drawing. */
const TEXT_PIXELS = 16.5;
const SMALLEST = 25;
const LARGEST = 47;
const LONGEST = RADIUS * 2.86;

type Side = 'top' | 'bottom';
interface Pill { group: SVGGElement; x: number; y: number }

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

/** Words that lie on the river: one question with its answers, or a short message. */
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
    new ResizeObserver(() => this.draw?.()).observe(svg);
    void document.fonts?.ready.then(() => this.draw?.());
  }

  ask(question: string, words: string[], choose: (index: number, x: number, y: number) => void) {
    window.clearTimeout(this.timer);
    this.draw = () => {
      const focused = [...this.layer.querySelectorAll('.ring-word')].indexOf(document.activeElement!);
      const group = shape('g', { role: 'group', 'aria-label': question });
      this.layer.replaceChildren(group);
      this.write(group, 'top', [question], 'ring-line');
      this.write(group, 'bottom', words, 'ring-word').forEach(({ group: word, x, y }, index) => {
        word.setAttribute('role', 'button');
        word.setAttribute('tabindex', '0');
        word.setAttribute('aria-label', words[index]);
        word.addEventListener('pointerdown', ev => ev.stopPropagation());
        word.addEventListener('click', () => choose(index, x, y));
        word.addEventListener('keydown', ev => {
          if (ev.key !== 'Enter' && ev.key !== ' ') return;
          ev.preventDefault();
          choose(index, x, y);
        });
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
      this.write(group, 'top', [text], 'ring-line');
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

  private write(group: SVGGElement, side: Side, texts: string[], className: string): Pill[] {
    const size = this.svg.getBoundingClientRect().width || 1200;
    // The slender serif of the questions needs a little more size than the words.
    let font = Math.max(SMALLEST, Math.min(LARGEST, TEXT_PIXELS * 1200 / size)) * (className === 'ring-line' ? 1.2 : 1);
    const measure = shape('text', { class: className + '-text', 'font-size': font });
    group.append(measure);
    const lengths = texts.map(text => {
      measure.textContent = text;
      return measure.getComputedTextLength();
    });
    measure.remove();

    // Between two words there is room for their round ends and a gap.
    const gap = font * 2.05;
    const total = lengths.reduce((sum, n) => sum + n, 0) + gap * (texts.length - 1);
    const fit = Math.min(1, LONGEST / total);
    font *= fit;
    const middle = side === 'top' ? -Math.PI / 2 : Math.PI / 2;
    const direction = side === 'top' ? 1 : -1;
    let at = -total * fit / 2;
    return texts.map((text, i) => {
      const from = middle + direction * at / RADIUS, length = lengths[i] * fit;
      const to = from + direction * length / RADIUS;
      const half = direction * gap * fit / 2 / RADIUS, slack = direction * font / RADIUS;
      at += length + gap * fit;
      const id = `ring-text-path-${paths++}`;
      const pill = shape('g', { class: className });
      const line = shape('text', { class: className + '-text', 'font-size': font.toFixed(1) });
      const along = shape('textPath', { href: '#' + id, startOffset: '50%', 'text-anchor': 'middle' });
      along.textContent = text;
      line.append(along);
      pill.append(
        // The whole width of the river around a word belongs to it.
        shape('path', { class: 'ring-reach', d: arc(side, RADIUS, from - half, to + half), 'stroke-width': 178 }),
        shape('path', { class: 'ring-ribbon', d: arc(side, RADIUS, from, to), 'stroke-width': (font * 1.72).toFixed(1) }),
        shape('path', { id, fill: 'none', d: arc(side, RADIUS - direction * font * .32, from - slack, to + slack) }),
        line,
      );
      group.append(pill);
      const centre = (from + to) / 2;
      return { group: pill, x: RADIUS * Math.cos(centre), y: RADIUS * Math.sin(centre) };
    });
  }
}
