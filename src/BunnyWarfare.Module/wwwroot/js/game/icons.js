// The menu guide and the match toolbar use the same illustrations.
import { html } from './ui.js';

const S = '#13213b';
const leaves = `<path d="M29 18Q20 9 28 3q5 1 4 9Q38 1 45 4q2 8-10 12 9-2 10 5-9 5-16-3Z" fill="#6fc73c"/>
    <path d="m31 18 10-10m-11 8-2-8m6 11 7 1" stroke="#abd949" stroke-width="2"/>`;
function carrot(gold) {
    return `${leaves}
        <path d="M4 42q6-19 18-28c7-5 17 6 12 13Q23 39 7 45q-4 1-3-3Z" fill="${gold ? '#ffdb2e' : '#ff8b20'}"/>
        <path d="M6 43q21-13 25-26 4 5 1 10Q19 40 6 43Z" fill="${gold ? '#efa30e' : '#e6551a'}" stroke="none"/>
        <path d="m15 22 5 4m5 7-4-4M9 33l3 2" fill="none" stroke="${gold ? '#b67500' : '#a94012'}" stroke-width="2.2"/>
        <path d="M20 20q4-6 7-4" stroke="#fff1bc" fill="none" stroke-width="3"/>
        ${gold ? '<path d="m11 2 2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM39 29l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff9af" stroke-width="1.8"/>' : ''}`;
}

const WEAPONS = {
    Projectile: carrot(false),
    Golden: carrot(true),
    Grenade: `<path d="M24 19Q9 21 5 8q9-2 13 3Q13 4 18 2q9 2 8 15" fill="#74d052"/>
        <path d="M24 19q0-12 12-10" fill="none"/>
        <path d="m39 2 1 5 5-1-3 5 3 4-5-1-3 5-1-6-6-1 5-4Z" fill="#ffe354" stroke-width="1.8"/>
        <path d="M24 46C20 39 6 41 6 28 5 11 40 9 41 27c1 13-13 13-17 19Z" fill="#d53e8a"/>
        <path d="M11 35q23 2 25-14 11 12-12 22Z" fill="#992457" stroke="none"/>
        <path d="M13 26q2-5 10-5" fill="none" stroke="#ffd0ed" stroke-width="4"/>`,
    Cluster: `<path d="M7 25Q6 12 15 10q5-10 13-4 7-1 9 6 7 4 4 15Z" fill="#abe649"/>
        <path d="M13 12q14 0 16 15M35 12q-13 3-13 17" fill="none" stroke="#529f37"/>
        <path d="M23 44Q1 41 3 22q3-7 12-1 17 4 15 20Z" fill="#74d648"/>
        <path d="M22 44q-5-13 6-18 2-9 10-7 9 0 6 12-4 13-22 13Z" fill="#46b54b"/>
        <path d="M10 26q9 3 13 14 6-8 15-12m-5 4v-6m-15 9-7-1" fill="none" stroke="#bdfa87" stroke-width="2"/>
        <path d="M18 12q4-5 10-3" stroke="#f8ffc8" fill="none"/>`,
    Hitscan: `<path d="M11 45q5-8 9-24" fill="none" stroke-width="6"/><path d="M11 45q5-8 9-24" fill="none" stroke="#98dc36" stroke-width="3"/>
        <path d="M6 23Q0 17 6 12q1-8 9-7 7-6 11 1 9 1 7 10 5 8-3 10-4 9-12 5Q9 34 6 23Z" fill="#fffdf3"/>
        <path d="m19 18-9-5m9 5 4-10m-4 10 9-5m-9 5 10 4m-10-4 5 9m-5-9-8 7m8-7-2-9" fill="none" stroke="#bdcbd3" stroke-width="2"/>
        <circle cx="19" cy="18" r="5" fill="#ffca31" stroke-width="2"/>
        <path d="m36 8 6-5m-4 14 7-1m-9 10 6 3" fill="none" stroke="#fffdf3" stroke-width="3"/>`,
    Airstrike: `<path d="M11 23C0 23 0 10 10 10 13 0 27-1 31 9q9-3 10 5 8 7-2 9Z" fill="#fff"/>
        <path d="M7 19q6-4 12 0 7-7 16-3 5-3 8 3l-3 2H10Z" fill="#abe3ff" stroke="none"/>
        ${[9,22,35].map((x,i) => `<g transform="translate(${x} ${i === 1 ? 27 : 21}) rotate(19)"><path d="M4 3Q-2-2 1-5l4 4 3-5q3 4-2 8Z" fill="#78cf3b" stroke-width="2"/><path d="M1 3q4-4 8 0L5 19Z" fill="#ff891d" stroke-width="2"/></g>`).join('')}`,
    Teleport: `<ellipse cx="22" cy="38" rx="19" ry="7" fill="#be7854"/>
        <ellipse cx="22" cy="37" rx="14" ry="4" fill="#182239" stroke="none"/>
        <path d="M12 37Q0 7 8 6q9-2 11 30m2 0Q20 9 30 9q8 1-3 28" fill="#fff7eb"/>
        <path d="M14 30q-2-13-5-18m15 19 5-16" stroke="#ff9eae" stroke-width="4"/>
        <path d="m43 2-5 25" stroke-width="6"/><path d="m43 2-5 25" stroke="#ef9b36" stroke-width="3"/>
        <path d="m33 23-2 9 4 5 7-4 2-8Z" fill="#ade3f1"/>`,
};

/** The icon of a weapon by its kind (the golden carrot by its name). */
export function weaponIcon(kind, name = '') {
    const key = kind === 'Projectile' && /gold/i.test(name) ? 'Golden' : kind;
    return html(`<svg class="wico" viewBox="0 0 48 48" aria-hidden="true" stroke="${S}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
        ${WEAPONS[key] ?? WEAPONS.Projectile}
    </svg>`);
}

/** A cute bunny head with a helmet in the team colour (for chips, the podium, the profile). */
export function bunnyAvatar(color = '#c2410c', { wink = false } = {}) {
    return html(`<svg viewBox="0 0 100 100" aria-hidden="true" style="--team:${color}">
        <rect width="100" height="100" fill="${color}" opacity=".22"/>
        <path class="bun-ear" d="M33 46c-8-14-9-32-2-38 7-2 13 16 13 34z"/>
        <path class="bun-inner" d="M35 40c-4-10-5-22-2-27 3 0 7 12 7 24z"/>
        <path class="bun-ear" d="M58 44c3-15 12-31 21-32 5 5-4 22-12 34z"/>
        <path class="bun-inner" d="M61 40c3-10 9-21 15-23 2 4-4 15-10 22z"/>
        <ellipse class="bun-body" cx="50" cy="66" rx="30" ry="26"/>
        <path class="bun-helmet" d="M22 56c0-17 12-26 28-26s28 9 28 26c-8-4-18-6-28-6s-20 2-28 6z"/>
        <path d="M20 57c10-5 20-6 30-6s20 1 30 6" fill="none" stroke="${S}" stroke-width="4" stroke-linecap="round"/>
        ${wink
            ? `<path d="M34 66c3-3 7-3 10 0" fill="none" stroke="${S}" stroke-width="4" stroke-linecap="round"/>`
            : `<circle cx="39" cy="66" r="5.2" fill="${S}"/><circle cx="40.6" cy="64.4" r="1.7" fill="#fff"/>`}
        <circle cx="61" cy="66" r="5.2" fill="${S}"/><circle cx="62.6" cy="64.4" r="1.7" fill="#fff"/>
        <path d="M46 74h8l-4 4z" fill="#f28aa0" stroke="${S}" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M50 78v5M46 83h8" stroke="${S}" stroke-width="2.4" stroke-linecap="round"/>
        <rect x="46.5" y="83" width="7" height="6" rx="1.5" fill="#fff" stroke="${S}" stroke-width="2"/>
        <circle cx="30" cy="76" r="4" fill="#f7a6b8" opacity=".7"/><circle cx="70" cy="76" r="4" fill="#f7a6b8" opacity=".7"/>
    </svg>`);
}

/** The badge of a lobby seat: a rounded hexagon in the team colour with a bunny or a robot inside. */
export function seatBadge(color, bot = false, free = false) {
    const fill = free ? '#e9dccb' : color;
    const inner = free
        ? `<path d="M50 34v32M34 50h32" stroke="#a8927a" stroke-width="7" stroke-linecap="round"/>`
        : bot
            ? `<rect x="33" y="38" width="34" height="28" rx="8" fill="#fff" stroke="${S}" stroke-width="4"/><circle cx="43" cy="51" r="4" fill="${S}"/><circle cx="57" cy="51" r="4" fill="${S}"/><path d="M50 38v-8" stroke="${S}" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="28" r="4" fill="#ffd34d" stroke="${S}" stroke-width="3"/>`
            : `<path d="M41 44c-4-8-4-17 0-20 4 0 6 10 6 18zM55 42c2-9 6-17 10-17 3 3-1 13-5 19z" fill="#fff" stroke="${S}" stroke-width="3.6" stroke-linejoin="round"/><ellipse cx="50" cy="56" rx="15" ry="13" fill="#fff" stroke="${S}" stroke-width="4"/><circle cx="45" cy="55" r="2.6" fill="${S}"/><circle cx="55" cy="55" r="2.6" fill="${S}"/><path d="M48 61h4l-2 2z" fill="#f28aa0"/>`;
    return html(`<svg class="hexbadge" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M50 6 88 28v44L50 94 12 72V28z" fill="${S}" transform="translate(0 4)"/>
        <path d="M50 6 88 28v44L50 94 12 72V28z" fill="${fill}" stroke="${S}" stroke-width="6" stroke-linejoin="round"/>
        <path d="M50 14 80 31v8L50 22 20 39v-8z" fill="#fff" opacity=".25"/>
        ${inner}
    </svg>`);
}

/** A speaker (with sound waves) for the sound buttons. */
export function speakerIcon() {
    return html(`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`);
}
