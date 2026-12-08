import { Terminal } from 'xterm';

import { KeyBar } from './keybar';

const embedded = (() => { try { return window.self !== window.top; } catch { return true; } })();
const coarse = window.matchMedia('(pointer: coarse)').matches;

// Inside an iframe iOS keeps the keyboard in the top-level page, so the frame's
// visualViewport never shrinks: estimate the keyboard from the screen instead.
function estimatedKeyboard(): number {
    const portrait = window.matchMedia('(orientation: portrait)').matches;
    const tall = Math.max(screen.width, screen.height);
    const short = Math.min(screen.width, screen.height);
    return portrait ? tall * 0.46 : short * 0.62;
}

// The terminal plus the touch key bar, pinned to the visual viewport so the bar rides on top
// of the on-screen keyboard. The host owns the terminal size; the font scales to fit it.
export class TerminalView {
    readonly term: Terminal;
    private keybar: KeyBar;
    private termEl: HTMLDivElement;
    private hostSize: { cols: number; rows: number };

    constructor(private root: HTMLElement, onInput: (data: string) => void) {
        root.classList.add('tty-share');
        const wrap = document.createElement('div');
        wrap.className = 'term-wrap';
        this.termEl = document.createElement('div');
        this.termEl.id = 'terminal';
        wrap.appendChild(this.termEl);

        this.term = new Terminal({
            cursorBlink: true,
            macOptionIsMeta: true,
            scrollback: 1000,
            fontSize: 12,
            letterSpacing: 0,
            fontFamily: 'SauceCodePro MonoWindows, courier-new, monospace',
        });

        this.keybar = new KeyBar({
            send: onInput,
            applicationCursor: () => this.term.modes.applicationCursorKeysMode,
            onResize: () => this.layout(),
        });

        root.append(wrap, this.keybar.el);
        this.term.open(this.termEl);
        this.hostSize = { cols: this.term.cols, rows: this.term.rows };

        this.term.onData((d) => onInput(this.keybar.applyModifiers(d)));
        this.term.onCursorMove(() => this.panToCursor());
        this.term.onWriteParsed(() => this.panToCursor());

        const textarea = this.term.textarea;
        for (const [k, v] of Object.entries({ autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' })) {
            textarea.setAttribute(k, v);
        }
        const onFocusChange = () => {
            this.layout();
            setTimeout(() => this.layout(), 350);
        };
        textarea.addEventListener('focus', onFocusChange);
        textarea.addEventListener('blur', onFocusChange);

        // A tap raises the keyboard; a drag scrolls without stealing focus.
        let touchStart: { x: number; y: number } | null = null;
        wrap.addEventListener('touchstart', (e) => {
            touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }, { passive: true });
        wrap.addEventListener('touchend', (e) => {
            const t = e.changedTouches[0];
            if (touchStart && Math.hypot(t.clientX - touchStart.x, t.clientY - touchStart.y) < 10) this.term.focus();
            touchStart = null;
        });
        // Clicks on the empty area around a smaller host terminal would otherwise blur to <body>.
        wrap.addEventListener('mousedown', (e) => {
            if ((e.target as HTMLElement).closest('.xterm-screen')) return;
            e.preventDefault();
            this.term.focus();
        });

        window.visualViewport?.addEventListener('resize', () => this.layout());
        window.visualViewport?.addEventListener('scroll', () => this.layout());
        window.addEventListener('resize', () => this.layout());
        new ResizeObserver(() => this.refit()).observe(this.termEl);
        document.fonts?.ready.then(() => this.refit());

        this.layout();
        this.term.focus();
    }

    setHostSize(cols: number, rows: number) {
        this.hostSize = { cols, rows };
        this.term.resize(cols, rows);
        this.refit();
    }

    private layout() {
        const vv = window.visualViewport;
        let h = vv ? vv.height : window.innerHeight;
        let kbOpen = window.innerHeight - h > 120;
        if (embedded && coarse && !kbOpen && document.activeElement === this.term.textarea) {
            h = Math.max(140, window.innerHeight - estimatedKeyboard());
            kbOpen = true;
        }
        this.root.style.height = `${h}px`;
        this.root.style.transform = `translateY(${vv ? vv.offsetTop : 0}px)`;
        this.root.classList.toggle('kb-open', kbOpen);
        requestAnimationFrame(() => this.refit());
    }

    // Keyboard closed: scale so the whole host screen fits. Keyboard open: fit the width only,
    // so text stays readable, and pan to keep the cursor row in view.
    private refit() {
        const screen = this.termEl.querySelector<HTMLElement>('.xterm-screen');
        if (!screen || !screen.clientWidth) return;
        const { cols, rows } = this.hostSize;
        const cur = this.term.options.fontSize;
        const perCol = screen.clientWidth / this.term.cols / cur;
        const perRow = screen.clientHeight / this.term.rows / cur;
        const byWidth = this.termEl.clientWidth / (cols * perCol);
        const byHeight = this.termEl.clientHeight / (rows * perRow);
        const target = this.root.classList.contains('kb-open') ? byWidth : Math.min(byWidth, byHeight);
        const fontSize = Math.max(5, Math.floor(target * 10) / 10);
        if (fontSize !== cur) this.term.options.fontSize = fontSize;
        if (this.term.cols !== cols || this.term.rows !== rows) this.term.resize(cols, rows);
        requestAnimationFrame(() => this.panToCursor());
    }

    private panToCursor() {
        const screen = this.termEl.querySelector<HTMLElement>('.xterm-screen');
        const xtermEl = this.term.element;
        if (!screen || !xtermEl) return;
        const overflow = screen.clientHeight - this.termEl.clientHeight;
        let y = 0;
        if (overflow > 0) {
            const rowH = screen.clientHeight / this.term.rows;
            const cursorBottom = (this.term.buffer.active.cursorY + 1) * rowH;
            y = Math.min(overflow, Math.max(0, cursorBottom + rowH - this.termEl.clientHeight));
        }
        xtermEl.style.transform = y ? `translateY(${-Math.round(y)}px)` : '';
    }
}
