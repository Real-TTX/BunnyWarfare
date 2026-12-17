// Input ownership stays with this round until the panel closes.
const actions = {
    KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    KeyW: 'jump', ArrowUp: 'higher', ArrowDown: 'lower', Space: 'charge',
};

export class Controls {
    constructor(round) {
        this.round = round;
        this.touch = matchMedia('(pointer: coarse)').matches;
        this.events = new AbortController();
        const on = (target, type, fn) => target.addEventListener(type, fn, { signal: this.events.signal });
        this.held = new Map();
        on(window, 'keydown', e => this.key(e));
        on(window, 'keyup', e => this.end(e.code));
        on(window, 'blur', () => this.blur());
        on(document, 'visibilitychange', () => { if (document.hidden) this.blur(); });
        const { root, canvas } = round;
        on(root, 'contextmenu', e => e.preventDefault());
        on(root, 'pointerdown', e => {
            if (round.paused || round.online?.room?.paused || e.button !== 0) return;
            const key = e.target.closest('button[data-action]');
            if (key && !key.disabled) {
                e.preventDefault();
                key.setPointerCapture(e.pointerId);
                this.start(e.pointerId, key.dataset.action);
            } else if (e.target === canvas && e.isPrimary) {
                canvas.setPointerCapture(e.pointerId);
                const { x, y, scale } = round.view;
                this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY,
                    fx: (canvas.clientWidth / 2 - x) / scale, fy: (canvas.clientHeight / 2 - y) / scale + 70 };
                if (!round.zoom) this.aim(e);
            }
        });
        on(canvas, 'pointermove', e => {
            const d = this.drag;
            if (e.pointerId !== d?.id || round.paused) return;
            if (!round.zoom) return this.aim(e);
            const dx = e.clientX - d.x, dy = e.clientY - d.y;
            if (Math.hypot(dx, dy) > 5) d.moved = true;
            if (d.moved) round.pan = { x: d.fx - dx / round.view.scale, y: d.fy - dy / round.view.scale };
        });
        on(root, 'pointerup', e => {
            if (e.pointerId === this.drag?.id) {
                if (!this.drag.moved && !round.paused) this.aim(e);
                this.drag = null;
            }
            this.end(e.pointerId);
        });
        for (const event of ['pointercancel', 'lostpointercapture']) {
            on(root, event, e => {
                if (e.pointerId === this.drag?.id) this.drag = null;
                this.end(e.pointerId, true);
            });
        }
        on(canvas, 'wheel', e => {
            if (e.ctrlKey || !e.deltaY || round.paused) return;
            e.preventDefault();
            if ((e.deltaY < 0) !== round.zoom) round.toggleZoom();
        });
    }

    aim(e) {
        const { view, game, canvas } = this.round;
        if (!view) return;
        const bounds = canvas.getBoundingClientRect();
        game.aim((e.clientX - bounds.left - view.x) / view.scale, (e.clientY - bounds.top - view.y) / view.scale);
    }

    key(e) {
        if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
        const r = this.round;
        if (r.chat && !r.chat.hidden) {
            if (e.key === 'Escape') r.toggleChat();
            return;
        }
        if (r.paused) {
            if (e.key === 'Escape' && !e.repeat && r.game.phase !== 'over') r.resume();
            if (e.key === 'Tab') {
                const buttons = [...r.shade.querySelectorAll('button:enabled')];
                const index = buttons.indexOf(document.activeElement);
                buttons[(index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
                e.preventDefault();
            }
            return;
        }
        if (r.online && e.key === 'Enter' && !e.repeat && !e.target.closest?.('button')) {
            e.preventDefault();
            r.toggleChat();
            return;
        }
        if (r.online?.room?.paused && e.code !== 'Escape') return;
        if (e.key === 'Shift') {
            this.held.set(e.code, 'fine');
            return;
        }
        const act = actions[e.code];
        const digit = /^Digit[1-4]$/.test(e.code);
        if (!act && !digit && !['KeyV', 'KeyH', 'Escape', 'Tab'].includes(e.code)) return;
        e.preventDefault();
        if (e.repeat) return;
        if (act) this.start(e.code, act);
        else if (digit) r.itemButtons[Number(e.code.slice(-1)) - 1]?.click();
        else if (e.code === 'KeyV') r.toggleZoom();
        else if (e.code === 'KeyH') r.overlay('help');
        else if (e.code === 'Tab') r.game.skip();
        else if (r.game.charging && r.game.human) this.clear();
        else r.overlay('pause');
    }

    start(key, action) {
        const game = this.round.game;
        if (!game.human) return;
        if (action === 'charge' && game.charging) return;
        this.held.set(key, action);
        if (action === 'jump') game.jump();
        if (action === 'charge') game.charge();
        if (action === 'higher' || action === 'lower') game.adjust(action === 'higher' ? 1 : -1);
    }

    end(key, cancelled = false) {
        const action = this.held.get(key);
        if (action === 'charge') {
            if (cancelled) this.round.game.cancel();
            else this.round.game.release();
        }
        this.held.delete(key);
    }

    input() {
        const active = [...this.held.values()];
        const axis = (pos, neg) => Number(active.includes(pos)) - Number(active.includes(neg));
        return { move: axis('right', 'left'), tilt: axis('higher', 'lower') * (active.includes('fine') ? 0.25 : 1) };
    }

    clear() {
        if (this.round.online) this.round.game?.clear();
        else this.round.game?.cancel();
        this.held.clear();
        this.drag = null;
    }

    blur() {
        this.clear();
        if (!this.round.online && !this.round.paused && this.round.game.phase !== 'over') this.round.overlay('pause');
    }

    dispose() {
        // The game is already gone. Sending "clear" here can reach the next round
        // or a connection that has just left the room.
        this.events.abort();
        this.held.clear();
        this.drag = null;
    }
}
