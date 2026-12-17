// The play area excludes the HUD and phone cutouts. Bunny tags, terrain and
// the lethal waterline all fit between y=190 and y=700 in the wide view.
export function fieldScale(area) {
    return Math.min(area.width / 1440, area.height / 510);
}

export function project(area, zoom, focus) {
    const scale = fieldScale(area) * zoom;
    const axis = (length, world, point) => {
        const extent = world * scale;
        if (length >= extent) return (length - extent) / 2;
        return Math.max(length - extent, Math.min(0, length / 2 - point * scale));
    };
    return {
        x: area.left + axis(area.width, 1440, focus.x),
        y: area.top + axis(area.height, 810, zoom === 1 ? 445 : focus.y - 70),
        scale,
    };
}

// Keep the world point under the midpoint of the two fingers fixed as the
// distance changes. The same transform works for dragging with one finger.
export function gestureFocus(area, scale, anchor, point) {
    return {
        x: anchor.x + (area.left + area.width / 2 - point.x) / scale,
        y: anchor.y + (area.top + area.height / 2 - point.y) / scale + 70,
    };
}
