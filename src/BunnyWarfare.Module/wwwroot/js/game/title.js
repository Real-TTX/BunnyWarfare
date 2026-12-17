// The same start screen works on the master, in the app and without an account.
import { el, button, icon, segmented } from './ui.js';
import { speakerIcon } from './icons.js';
import { portrait } from './avatars.js';
import { session, api } from './api.js';
import { preference, remember } from './audio.js';
import { totalStars, tourProgress } from './tour.js';

function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
}

function tools(menu) {
    const sound = button(null, { className: 'round-btn sound-btn', title: 'Ton', onClick: () => menu.app.sound.toggle() });
    sound.append(speakerIcon());
    return el('div', 'title-tools', [
        sound,
        document.fullscreenEnabled ? button(null, { className: 'round-btn', title: 'Vollbild', iconName: 'monitor', onClick: fullscreen }) : null,
        button(null, { className: 'round-btn', title: 'Einstellungen', iconName: 'settings', onClick: () => options(menu) }),
    ]);
}

function logo() {
    const mark = el('img');
    mark.src = 'img/logo/title.webp';
    mark.alt = 'BunnyWarfare';
    mark.width = 600;
    mark.height = 300;
    mark.draggable = false;
    return el('h1', 'title-mark', mark);
}

function action(name, iconName, onClick, major = false, extra = null) {
    const b = button(name, { className: 'mode-button' + (major ? ' featured' : ''), iconName, onClick });
    if (extra) b.append(extra);
    b.append(icon('chevron-right'));
    return b;
}

function account(menu, p) {
    const avatar = portrait(p, { size: 50, level: p.level ?? 1 });
    avatar.dataset.me = '';
    const team = el('small', null, p.teamName);
    const chip = button(null, { className: 'player-chip', onClick: () => menu.showProfile() });
    chip.title = 'Profil & Team';
    chip.append(avatar, el('span', 'name', [el('b', null, p.displayName), team]), icon('chevron-right'));
    return chip;
}

export function startScreen(menu, layer, player = null) {
    const nav = el('nav', 'play-modes');
    const shortcut = (text, iconName, onClick) => button(text, { className: 'menu-link', iconName, onClick });
    const links = el('div', 'menu-links');
    const online = session.mode === 'online';
    const announce = el('div', 'announce');
    announce.hidden = true;
    announce.dataset.announce = '';
    const classic = () => menu.showClassic();
    const localOnly = !menu.app.stage;
    if (localOnly) {
        nav.append(action('Klassik 2D', 'gamepad', classic, true));
        if (online) nav.append(action('Online spielen', 'globe', () => menu.showSideOnline()));
        if (online && player) links.append(shortcut('Rangliste', 'trophy', () => menu.showLeaderboard()));
        announce.hidden = false;
        announce.append(icon('info'), el('span', null, 'Klassik 2D ist spielbereit. Für 3D benötigst du WebGL 2.'));
    } else if (session.mode === 'unreachable') {
        announce.hidden = false;
        announce.append(icon('server'), el('span', null, session.problem || 'Server nicht erreichbar'));
        nav.append(
            action('Offline spielen', 'play', () => menu.app.reconnect(null), true),
            action('Erneut versuchen', 'refresh', () => menu.app.reconnect()),
            action('Server wechseln', 'server', () => menu.showServers()),
        );
    } else if (player) {
        const progress = tourProgress(menu.tourKey);
        const stars = el('small', 'tour-count', [icon('star'), `${progress.total}/${totalStars}`]);
        nav.append(
            action('Schnellspiel', 'play', () => menu.showQuick(), true),
            action('Klassik 2D', 'gamepad', classic, false, el('small', 'tour-count classic-tag', online ? 'Online' : 'Lokal')),
            action('Inseltour', 'compass', () => menu.showTour(), false, stars),
            action('Mehrspieler', 'users', () => menu.showOnline()),
            action('Eigene Partie', 'sliders', () => menu.showCreate()),
        );
        links.append(shortcut('Outfits', 'sparkles', () => menu.showProfile('wardrobe')),
            shortcut('Rangliste', 'trophy', () => menu.showLeaderboard()));
    } else {
        const signIn = () => menu.showAuth('login');
        if (session.guests) nav.append(action('Als Gast spielen', 'play', () => menu.showAuth('guest'), true));
        else if (api.isApp) nav.append(action('Offline spielen', 'play', () => menu.app.reconnect(null), true));
        nav.append(action('Anmelden', 'login', signIn, !nav.children.length));
        if (session.canRegister) nav.append(action('Konto erstellen', 'user', () => menu.showAuth('register')));
        if (api.isApp && session.guests) links.append(shortcut('Offline spielen', 'gamepad', () => menu.app.reconnect(null)));
    }
    if (!player && !localOnly) links.append(shortcut('Klassik 2D', 'gamepad', classic));
    if (!localOnly) links.append(shortcut('Anleitung', 'book', () => menu.showGuide()));

    const status = el(api.isApp && !localOnly ? 'button' : 'span', `session-label is-${session.mode}`,
        el('span', null, online ? session.serverName ?? 'Online' : 'Offline'));
    status.title = api.isApp ? 'Server wechseln' : session.server ?? '';
    if (api.isApp && !localOnly) {
        status.type = 'button';
        status.append(icon('chevron-right'));
        status.onclick = () => menu.showServers();
    }
    const footer = el('div', 'title-footer', [status, shortcut('Über das Spiel', 'info', () => menu.showAbout())]);
    if (player?.isAdmin && online) {
        const admin = el('a', 'menu-link', [icon('shield'), 'Administration']);
        admin.href = `${api.isApp ? session.server : ''}/Admin`;
        if (api.isApp) admin.target = '_blank';
        footer.append(admin);
    }
    if (player && online) footer.append(shortcut('Abmelden', 'logout', () => menu.app.signOut()));

    const header = el('div', 'title-bar', [player && !localOnly ? account(menu, player) : null, tools(menu)]);
    const column = el('div', 'title-column', [logo(), nav, links]);
    layer.classList.add('title-screen');
    layer.replaceChildren(header, column, announce, footer);
    menu.app.sound.mix();
}

const systemMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? '1' : '0';
export function applySettings({ sound, stage }) {
    document.documentElement.classList.toggle('reduce-motion', preference('reduce-motion', systemMotion()) === '1');
    const max = preference('quality', 'high') === 'high' ? 2 : 1;
    stage?.renderer.setPixelRatio(Math.min(max, window.devicePixelRatio || 1));
    stage?.resize();
    sound.mix();
}

function options(menu) {
    const sound = menu.app.sound;
    const toggle = (name, checked, onChange) => {
        const input = el('input');
        input.type = 'checkbox';
        input.checked = checked;
        input.onchange = () => onChange(input.checked);
        return el('label', 'switch', [input, name]);
    };
    const slider = (name, key) => {
        const input = el('input');
        input.type = 'range';
        input.min = 0;
        input.max = 100;
        input.value = sound[key];
        const value = el('b', null, `${input.value}%`);
        input.oninput = () => {
            value.textContent = `${input.value}%`;
            sound.setVolume(key, Number(input.value));
        };
        input.onchange = () => sound.tick();
        return el('label', 'volume', [name, input, value]);
    };
    const update = (key, value) => {
        remember(key, value);
        applySettings(menu.app);
    };
    const quality = segmented([{ label: 'Standard', value: 'standard' }, { label: 'Hoch', value: 'high' }],
        preference('quality', 'high'), v => update('quality', v));
    const panel = el('section', 'panel menu-panel narrow preferences', [
        menu.head('Einstellungen'),
        el('div', 'stack', [
            toggle('Ton', !sound.muted, () => sound.toggle()),
            slider('Musik', 'music'), slider('Effekte', 'effects'),
            el('div', 'opt', [el('b', null, 'Auflösung'), quality.element]),
            toggle('Weniger Bewegung', document.documentElement.classList.contains('reduce-motion'),
                on => update('reduce-motion', on ? '1' : '0')),
            api.isApp && menu.app.stage ? menu.serverLine() : null,
            button('Fertig', { className: 'btn primary block', iconName: 'check', onClick: () => menu.closePanel() }),
        ]),
    ]);
    menu.openPanel('settings', panel);
}
