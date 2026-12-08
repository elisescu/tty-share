import './keybar.css';

const ESC = '\x1b';

const CTRL_SPECIAL: Record<string, string> = {
    ' ': '\x00', '@': '\x00', '2': '\x00',
    '[': '\x1b', '3': '\x1b',
    '\\': '\x1c', '4': '\x1c',
    ']': '\x1d', '5': '\x1d',
    '^': '\x1e', '6': '\x1e',
    '_': '\x1f', '-': '\x1f', '7': '\x1f',
    '?': '\x7f', '8': '\x7f',
};

export function ctrlChar(ch: string): string {
    const code = ch.toLowerCase().charCodeAt(0);
    if (code >= 97 && code <= 122) return String.fromCharCode(code - 96);
    return CTRL_SPECIAL[ch] ?? ch;
}

type Direction = 'up' | 'down' | 'left' | 'right';
const ARROW_FINAL: Record<Direction, string> = { up: 'A', down: 'B', right: 'C', left: 'D' };

interface KeyDef {
    label: string;
    aria: string;
    send: string;
    secondary?: boolean;
    modifiable?: boolean;
}

const MAIN_KEYS: KeyDef[] = [
    { label: 'esc', aria: 'Escape', send: ESC },
    { label: 'tab', aria: 'Tab', send: '\t' },
];

const EXTRA_KEYS: KeyDef[] = [
    { label: '⇧⇥', aria: 'Shift-Tab', send: `${ESC}[Z`, secondary: true },
    { label: '^C', aria: 'Ctrl-C', send: '\x03', secondary: true },
    { label: '⇧⏎', aria: 'Shift-Enter', send: `${ESC}[13;2u`, secondary: true },
    { label: '|', aria: 'Pipe', send: '|', modifiable: true },
    { label: '~', aria: 'Tilde', send: '~', modifiable: true },
    { label: '/', aria: 'Slash', send: '/', modifiable: true },
    { label: '-', aria: 'Dash', send: '-', modifiable: true },
    { label: '`', aria: 'Backtick', send: '`', modifiable: true },
];

// Tap arms a one-shot; holding acts as a chord while held.
class Modifier {
    held = false;
    armed = false;
    private usedWhileHeld = false;

    constructor(readonly el: HTMLElement) {
        el.addEventListener('pointerdown', () => {
            this.held = true;
            this.usedWhileHeld = false;
            this.render();
        });
        el.addEventListener('pointerup', () => {
            this.held = false;
            this.armed = this.usedWhileHeld ? false : !this.armed;
            this.render();
        });
        el.addEventListener('pointercancel', () => {
            this.held = false;
            this.render();
        });
    }

    get active() {
        return this.held || this.armed;
    }

    consume() {
        if (this.held) this.usedWhileHeld = true;
        this.armed = false;
        this.render();
    }

    private render() {
        this.el.classList.toggle('is-armed', this.armed);
        this.el.classList.toggle('is-held', this.held);
        this.el.setAttribute('aria-pressed', String(this.active));
    }
}

// Drag from where the finger landed; the dominant axis past 20px picks the direction.
// Repeats after 500ms, then every 100ms.
class Joystick {
    private dir: Direction | null = null;
    private timer: number | undefined;
    private start: { x: number; y: number } | null = null;

    constructor(private el: HTMLElement, private onArrow: (dir: Direction, first: boolean) => void) {
        el.addEventListener('pointerdown', (e) => {
            el.setPointerCapture?.(e.pointerId);
            this.start = { x: e.clientX, y: e.clientY };
            el.classList.add('is-active');
        });
        el.addEventListener('pointermove', (e) => {
            if (!this.start) return;
            const dx = e.clientX - this.start.x;
            const dy = e.clientY - this.start.y;
            let dir: Direction | null = null;
            if (Math.hypot(dx, dy) >= 20) {
                dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
            }
            this.setDir(dir);
        });
        for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) {
            el.addEventListener(ev, () => this.end());
        }
    }

    private end() {
        this.start = null;
        this.setDir(null);
        this.el.classList.remove('is-active');
    }

    private setDir(dir: Direction | null) {
        if (dir === this.dir) return;
        this.dir = dir;
        clearTimeout(this.timer);
        clearInterval(this.timer);
        this.el.dataset.dir = dir ?? '';
        if (!dir) return;
        this.onArrow(dir, true);
        this.timer = window.setTimeout(() => {
            this.onArrow(dir, false);
            this.timer = window.setInterval(() => this.onArrow(dir, false), 100);
        }, 500);
    }
}

const barIcon = (chevron: string) => `<svg viewBox="0 0 28 22" width="26" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
    <rect x="2" y="1.5" width="24" height="12" rx="2"/>
    <path d="M6 5.5h1M10 5.5h1M14 5.5h1M18 5.5h1M22 5.5h1M6 9.5h1M10 9.5h8M22 9.5h1"/>
    <path d="${chevron}"/></svg>`;

const keyButton = (k: KeyDef, id: string) =>
    `<button type="button" class="key${k.secondary ? ' key-secondary' : ''}${k.modifiable ? ' key-symbol' : ''}" tabindex="-1" data-key="${id}" aria-label="${k.aria}">${k.label}</button>`;

const MARKUP = `
    <div class="kb-row kb-main">
        ${MAIN_KEYS.map((k, i) => keyButton(k, `m${i}`)).join('')}
        <button type="button" class="key" tabindex="-1" data-mod="ctrl" aria-label="Control" aria-pressed="false">ctrl</button>
        <button type="button" class="key" tabindex="-1" data-mod="alt" aria-label="Alt" aria-pressed="false">alt</button>
        <span class="kb-spacer"></span>
        <button type="button" class="key key-secondary kb-more" tabindex="-1" data-more aria-label="More keys">•••</button>
        <div class="key joystick" data-joystick role="img" aria-label="Arrow keys: press and drag in a direction">
            <span class="arr up">↑</span><span class="arr down">↓</span><span class="arr left">←</span><span class="arr right">→</span>
        </div>
        <button type="button" class="key key-secondary kb-toggle" tabindex="-1" data-collapse aria-label="Hide key bar">${barIcon('M10.5 17l3.5 3 3.5-3')}</button>
    </div>
    <div class="kb-row kb-extras">
        ${EXTRA_KEYS.map((k, i) => keyButton(k, `x${i}`)).join('')}
    </div>
    <button type="button" class="key key-secondary kb-handle" tabindex="-1" data-collapse aria-label="Show key bar">${barIcon('M10.5 20l3.5-3 3.5 3')}</button>`;

const prefs = {
    get(k: string, d: string) {
        try { return localStorage.getItem(k) ?? d; } catch { return d; }
    },
    set(k: string, v: string) {
        try { localStorage.setItem(k, v); } catch { /* storage unavailable */ }
    },
};

export interface KeyBarOptions {
    send(data: string): void;
    applicationCursor(): boolean;
    onResize(): void;
}

export class KeyBar {
    readonly el: HTMLDivElement;
    private ctrl: Modifier;
    private alt: Modifier;

    constructor(private opts: KeyBarOptions) {
        const el = this.el = document.createElement('div');
        el.className = 'keybar';
        el.innerHTML = MARKUP;

        // A bar tap must never move focus off the terminal, or iOS drops the keyboard.
        el.addEventListener('mousedown', (e) => e.preventDefault());
        el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
        el.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });

        this.ctrl = new Modifier(el.querySelector('[data-mod="ctrl"]'));
        this.alt = new Modifier(el.querySelector('[data-mod="alt"]'));

        const defs: Record<string, KeyDef> = {};
        MAIN_KEYS.forEach((k, i) => defs[`m${i}`] = k);
        EXTRA_KEYS.forEach((k, i) => defs[`x${i}`] = k);
        el.querySelectorAll<HTMLElement>('[data-key]').forEach((btn) => {
            const k = defs[btn.dataset.key];
            this.bindTap(btn, () => opts.send(k.modifiable ? this.applyModifiers(k.send) : k.send));
        });

        let lastArrow = '';
        new Joystick(el.querySelector('[data-joystick]'), (dir, first) => {
            if (first) lastArrow = this.arrowSeq(dir);
            opts.send(lastArrow);
        });

        el.querySelectorAll<HTMLElement>('[data-collapse]').forEach((btn) => this.bindTap(btn, () => this.toggle('bar-collapsed', 'collapsed')));
        this.bindTap(el.querySelector('[data-more]'), () => this.toggle('extras-hidden', 'extrasHidden'));

        el.classList.toggle('bar-collapsed', prefs.get('tty-share.keybar.collapsed', '1') === '1');
        el.classList.toggle('extras-hidden', prefs.get('tty-share.keybar.extrasHidden', '0') === '1');
    }

    // Like iSH, only a single typed character is transformed, but any input disarms one-shot
    // modifiers. xterm's own replies (DA, focus reports) are multi-byte, so they pass through.
    applyModifiers(data: string): string {
        const ctrl = this.ctrl.active;
        const alt = this.alt.active;
        if (!ctrl && !alt) return data;
        this.ctrl.consume();
        this.alt.consume();
        if ([...data].length !== 1) return data;
        const out = ctrl ? ctrlChar(data) : data;
        return alt ? ESC + out : out;
    }

    private toggle(cls: string, pref: string) {
        const on = this.el.classList.toggle(cls);
        prefs.set(`tty-share.keybar.${pref}`, on ? '1' : '0');
        this.opts.onResize();
    }

    private arrowSeq(dir: Direction): string {
        const ctrl = this.ctrl.active;
        const alt = this.alt.active;
        this.ctrl.consume();
        this.alt.consume();
        const final = ARROW_FINAL[dir];
        if (ctrl || alt) return `${ESC}[1;${1 + (alt ? 2 : 0) + (ctrl ? 4 : 0)}${final}`;
        return (this.opts.applicationCursor() ? `${ESC}O` : `${ESC}[`) + final;
    }

    private bindTap(el: HTMLElement, fire: () => void) {
        el.addEventListener('pointerdown', (e) => {
            el.classList.add('is-pressed');
            el.setPointerCapture?.(e.pointerId);
        });
        el.addEventListener('pointerup', (e) => {
            el.classList.remove('is-pressed');
            const r = el.getBoundingClientRect();
            if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) fire();
        });
        el.addEventListener('pointercancel', () => el.classList.remove('is-pressed'));
    }
}
