// Keyboard and pointer: which keys are held, camera drags, zoom, clicks on the island.
export class Input {
    /** handlers: keyDown(code, event) → true when used, keyUp(code), rotate(dx, dy, button, shift), zoom(delta), click(x, y) */
    constructor(surface, handlers) {
        this.held = new Set();
        this.handlers = handlers;
        // Only track fingers that started on the scene. The other thumb can use the stick.
        const pointers = new Map();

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
            pointers.clear();
        });
        window.addEventListener('focusin', e => {
            if (typing(e)) this.held.clear();
        });

        surface.addEventListener('pointerdown', e => {
            const touch = e.pointerType === 'touch';
            if ((!touch && !e.isPrimary) || (e.button !== 0 && e.button !== 2) || pointers.size >= 2) return;
            surface.setPointerCapture(e.pointerId);
            const other = pointers.values().next().value;
            if (other) other.tap = false;
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button, touch, moved: 0, tap: !other });
        });
        surface.addEventListener('pointermove', e => {
            const drag = pointers.get(e.pointerId);
            if (!drag) return;
            const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
            // Ignore finger jitter when placing an airstrike. A pinch never places a target.
            if (drag.touch && drag.tap && Math.hypot(dx, dy) < 7) return;
            if (pointers.size === 2) {
                const [a, b] = pointers.values();
                const other = drag === a ? b : a;
                const before = Math.max(24, Math.hypot(drag.x - other.x, drag.y - other.y));
                const after = Math.max(24, Math.hypot(e.clientX - other.x, e.clientY - other.y));
                handlers.zoom?.((before / after - 1) / 0.0012);
            } else {
                drag.moved += Math.abs(dx) + Math.abs(dy);
                if (drag.moved >= 6) drag.tap = false;
                handlers.rotate?.(dx, dy, drag.button, e.shiftKey);
            }
            drag.x = e.clientX;
            drag.y = e.clientY;
        });
        const end = e => {
            const drag = pointers.get(e.pointerId);
            pointers.delete(e.pointerId);
            if (e.type === 'pointerup' && drag?.tap && drag.button === 0) handlers.click?.(e.clientX, e.clientY);
        };
        surface.addEventListener('pointerup', end);
        surface.addEventListener('pointercancel', end);
        surface.addEventListener('lostpointercapture', end);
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
