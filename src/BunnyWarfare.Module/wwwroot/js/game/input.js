// Keyboard and pointer: which keys are held, camera drags, zoom, clicks on the island.
export class Input {
    /** handlers: keyDown(code, event) → true when used, keyUp(code), rotate(dx, dy, button, shift), zoom(delta), click(x, y) */
    constructor(surface, handlers) {
        this.held = new Set();
        this.handlers = handlers;
        this.drag = null;

        window.addEventListener('keydown', e => {
            if (typing(e) || e.altKey || e.ctrlKey || e.metaKey) return;
            if (!e.repeat) this.held.add(e.code);
            if (handlers.keyDown?.(e.code, e)) e.preventDefault();
        });
        window.addEventListener('keyup', e => {
            this.held.delete(e.code);
            if (typing(e)) return;
            if (handlers.keyUp?.(e.code, e)) e.preventDefault();
        });
        window.addEventListener('blur', () => {
            // Losing focus cancels a held action. A synthetic keyup would fire a charging shot.
            this.held.clear();
            this.drag = null;
        });
        window.addEventListener('focusin', e => {
            if (typing(e)) this.held.clear();
        });

        surface.addEventListener('pointerdown', e => {
            if (!e.isPrimary || (e.button !== 0 && e.button !== 2)) return;
            surface.setPointerCapture(e.pointerId);
            this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, button: e.button };
        });
        surface.addEventListener('pointermove', e => {
            if (!this.drag || this.drag.id !== e.pointerId) return;
            const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
            this.drag.x = e.clientX;
            this.drag.y = e.clientY;
            this.drag.moved += Math.abs(dx) + Math.abs(dy);
            handlers.rotate?.(dx, dy, this.drag.button, e.shiftKey);
        });
        const end = e => {
            if (!this.drag || this.drag.id !== e.pointerId) return;
            if (this.drag.moved < 6 && this.drag.button === 0) handlers.click?.(e.clientX, e.clientY);
            this.drag = null;
        };
        surface.addEventListener('pointerup', end);
        surface.addEventListener('pointercancel', e => {
            if (this.drag?.id === e.pointerId) this.drag = null;
        });
        surface.addEventListener('wheel', e => {
            e.preventDefault();
            handlers.zoom?.(e.deltaY);
        }, { passive: false });
        surface.addEventListener('contextmenu', e => e.preventDefault());
    }

    isDown(...codes) {
        return codes.some(c => this.held.has(c));
    }
}

function typing(e) {
    const t = e.target;
    return t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t?.isContentEditable;
}
