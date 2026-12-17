import { fieldScale, gestureFocus } from './camera.js';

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
        this.pointers = new Map();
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
            } else if (e.target === round.map) {
                round.map.setPointerCapture(e.pointerId);
                this.overview(e);
            } else if (e.target === canvas && round.view && this.pointers.size < 2) {
                canvas.setPointerCapture(e.pointerId);
                this.pointers.set(e.pointerId, e);
                this.resetGesture(this.pointers.size > 1);
                if (e.pointerType === 'mouse' && !round.zoom) this.aim(e);
            }
        });
        on(round.map, 'pointermove', e => {
            if (round.map.hasPointerCapture(e.pointerId)) this.overview(e);
        });
        on(round.fire, 'pointermove', e => {
            if (this.held.get(e.pointerId) === 'charge' &&
                e.clientY < round.fire.getBoundingClientRect().top - 22) {
                this.end(e.pointerId, true);
            }
        });
        on(canvas, 'pointermove', e => {
            if (!this.pointers.has(e.pointerId) || round.paused) return;
            this.pointers.set(e.pointerId, e);
            const d = this.drag, p = this.pointerCenter();
            if (Math.hypot(p.x - d.x, p.y - d.y) > 5) d.moved = true;
            if (this.pointers.size === 2) round.magnify(d.factor * p.distance / d.distance);
            if (!round.zoom) {
                round.pan = null;
                if (this.pointers.size === 1 && !d.pinched) this.aim(e);
            } else if (d.moved) {
                const area = round.field(canvas.clientHeight);
                round.pan = gestureFocus(area, fieldScale(area) * round.factor, d.anchor, p);
            }
        });
        const finish = (e, cancelled) => {
            if (this.pointers.delete(e.pointerId)) {
                if (!cancelled && !this.drag.moved && !round.paused) this.aim(e);
                this.resetGesture(true);
            }
            this.end(e.pointerId, cancelled);
        };
        on(root, 'pointerup', e => finish(e, false));
        for (const event of ['pointercancel', 'lostpointercapture']) on(root, event, e => finish(e, true));
        on(canvas, 'wheel', e => {
            if (e.ctrlKey || !e.deltaY || round.paused) return;
            e.preventDefault();
            if ((e.deltaY < 0) !== round.zoom) round.toggleZoom();
        });
    }

    overview(e) {
        const rect = this.round.map.getBoundingClientRect();
        const fraction = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        this.round.pan = { x: fraction * 1440, y: 465 };
    }

    pointerCenter() {
        const [first, second = first] = this.pointers.values();
        return {
            x: (first.clientX + second.clientX) / 2,
            y: (first.clientY + second.clientY) / 2,
            distance: Math.max(8, Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)),
        };
    }

    resetGesture(pinched) {
        this.drag = null;
        if (!this.pointers.size) return;
        const center = this.pointerCenter();
        const { x, y, scale } = this.round.view;
        this.drag = {
            ...center, factor: this.round.factor, moved: pinched, pinched,
            anchor: { x: (center.x - x) / scale, y: (center.y - y) / scale },
        };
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
        if (action === 'charge' && (game.charging || [...this.held.values()].includes('charge'))) return;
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
        this.pointers.clear();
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
        this.pointers.clear();
        this.drag = null;
    }
}
