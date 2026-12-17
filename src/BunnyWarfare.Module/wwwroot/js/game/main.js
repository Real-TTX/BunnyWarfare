// BunnyWarfare for players: one full-screen player app. Island previews and lobbies (Showcase) share the stage with the match (Match).
// Routing below the app's base ("/bunnywarfare/" on the master and in the app shell): "<base>" = the menu, "<base>Play/{token}" = a lobby or a match
// (history.pushState, no reloads). Where and as whom it plays (a MatGame master, or offline in the app) is api.js's business; the admin area is MatGame's /Admin.
import { Stage } from './scene.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Sound } from './audio.js';
import { Floaters } from './effects.js';
import { Showcase } from './showcase.js';
import { Menu } from './menu.js';
import { Match } from './match.js';
import { api, session, BASE } from './api.js';
import { finishStage } from './tour.js';
import { $, toast } from './ui.js';

const PLAY_PATH = new RegExp(`^${BASE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}Play/([0-9a-f-]{36})/?$`, 'i');

// Mobile browsers may move the visible part of the page above a keyboard
// without resizing the layout viewport. Keep forms inside that visible part.
function watchKeyboard() {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const sync = event => {
        const open = viewport.scale === 1 && window.innerHeight - viewport.height > 80;
        root.classList.toggle('keyboard-open', open);
        root.style.setProperty('--visible-height', viewport.height + 'px');
        root.style.setProperty('--visible-top', viewport.offsetTop + 'px');
        if (open && event?.type === 'resize') requestAnimationFrame(() => {
            if (document.activeElement?.matches('input, textarea')) {
                document.activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            }
        });
    };
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    sync();
}

function initStage() {
    try {
        return new Stage($('bw-stage'));
    } catch {
        // The local side view uses plain Canvas 2D and also works without WebGL 2.
        return null;
    }
}

const stage = initStage();
const sound = new Sound();
const hud = new Hud();
const floaters = stage && new Floaters($('bw-floaters'), stage.camera);
const showcase = stage && new Showcase(stage);

const app = {
    stage,
    sound,
    showcase,
    startMatch: (token, options) => startMatch(token, options),
    signedIn: () => afterSignIn(),
    signedOut: () => showSignIn(),
    signOut: () => signOut(),
    reconnect: server => reconnect(server),
};
const menu = new Menu(app);
const match = stage && new Match({
    stage,
    sound,
    floaters,
    hud,
    me: () => session.player?.id ?? 0,
    onExit: () => exitMatch({ returnToTour: !!match.quick?.tour }),
    onResult: (quick, result, team, turn) => {
        if (team == null) return;
        const won = !result.aborted && result.winnerTeam === team;
        if (won) sound.victory();
        else if (!result.aborted) sound.defeat();
        if (!quick?.tour) return;
        const outcome = finishStage(menu.tourKey, quick.tour, won, turn);
        if (outcome.temporary) toast('Sterne bleiben nur bis zum Schließen der App erhalten.', 'info');
        return outcome;
    },
    onAgain: options => again(options),
    onRoom: room => {
        const lobby = room.status === 'Lobby';
        menu.blur(lobby ? 'strong' : 'none');
        if (!lobby || !match.quick) $('bw-loading').hidden = true;
        if (lobby && !match.quick) showcase.show();
        if (!lobby) document.title = `${room.worldName} · BunnyWarfare`;
    },
    beforeWorld: () => showcase.release(),
});

// ---------------------------------------------------------------- routing

function tokenInPath() {
    return PLAY_PATH.exec(location.pathname)?.[1]?.toLowerCase() ?? null;
}

async function startMatch(token, options = {}) {
    if (!session.signedIn) {
        showSignIn();
        return;
    }
    if (match?.active) await match.leave();
    menu.hideAll();
    menu.blur('strong');
    $('bw-loading').hidden = false;
    sound.inMatch = true;
    if (tokenInPath() !== token) {
        history.pushState({ token, quick: options.quick, owner: menu.tourKey }, '', `${BASE}Play/${token}`);
    } else if (history.state?.token === token && history.state.owner === menu.tourKey) {
        options.quick ??= history.state.quick;
    }
    document.title = 'Lobby · BunnyWarfare';
    await match.start(token, options);
    // If auto-start failed, leave the regular lobby controls available.
    if (match.token === token) $('bw-loading').hidden = true;
}

async function exitMatch({ push = true, returnToTour = false } = {}) {
    $('bw-loading').hidden = true;
    sound.inMatch = false;
    if (match?.active) await match.leave();
    document.title = 'BunnyWarfare';
    if (push && location.pathname !== BASE) history.pushState({}, '', BASE);
    if (!session.signedIn) showSignIn();
    else if (returnToTour) await menu.showTour();
    else menu.showMain();
}

async function again(options) {
    const quick = options?.quick;
    if (!quick) {
        await exitMatch();
        menu.showCreate();
        return;
    }
    try {
        if (quick.tour) {
            const won = !match.state.result?.aborted && match.state.result?.winnerTeam === match.state.myTeam?.index;
            return await menu.playStage(quick.tour.index, won);
        }
        const { token } = await api.post('/matches/quick', quick);
        await startMatch(token, { quick });
    } catch (error) {
        toast(error.message);
    }
}

window.addEventListener('popstate', () => {
    if (!stage) return;
    const token = tokenInPath();
    if (token && token !== match.token) startMatch(token);
    else if (!token && match.active) exitMatch({ push: false });
});

// ---------------------------------------------------------------- session

function showSignIn() {
    if (match?.active) match.leave();
    menu.showAuth(new URLSearchParams(location.search).has('classic') ? 'classic' : null);
}

async function afterSignIn() {
    const returnUrl = new URLSearchParams(location.search).get('returnUrl');
    if (returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')) {
        location.href = returnUrl;
        return;
    }
    const classic = new URLSearchParams(location.search).get('classic');
    if (classic && session.mode === 'online') return menu.showSideOnline(classic);
    if (location.search) history.replaceState(history.state, '', location.pathname);
    const token = tokenInPath();
    if (token && stage) startMatch(token);
    else menu.showMain();
}

async function signOut() {
    try {
        if (match?.active) await match.leave();
        await api.logout();
    } catch (error) {
        toast(error.message);
    }
    history.pushState({}, '', BASE);
    showSignIn();
}

/** Connects again (server: another master, null = offline in the app, undefined = the same), then the sign-in or the menu of that mode. */
async function reconnect(server) {
    if (match?.active) await match.leave();
    try {
        if (server === undefined) await api.connect();
        else await api.useServer(server);
    } catch (error) {
        toast(error.message);
    }
    showcase?.release();
    if (session.signedIn) menu.showMain();
    else showSignIn();
}

// ---------------------------------------------------------------- input and the buttons of the HUD

const input = stage && new Input(stage.renderer.domElement, {
    keyDown: (code, e) => {
        if (match.active && match.world) return match.keyDown(code, e);
        return false;
    },
    keyUp: code => (match.active && match.world ? match.keyUp(code) : false),
    rotate: (dx, dy, button, shift) => {
        if (menu.island) showcase.takeControl();
        if (menu.island || (match.active && match.world && !match.aimDrag(dx, dy, button, shift))) stage.rig.rotate(dx, dy);
    },
    zoom: delta => {
        if (menu.island) showcase.takeControl();
        if (menu.island || (match.active && match.world)) stage.rig.zoom(delta);
    },
    click: (x, y) => {
        if (match.active && match.world) match.click(x, y);
    },
});

function wireHud() {
    $('bw-btn-skip').onclick = () => match.skip();
    $('bw-btn-bird').onclick = () => match.toggleBird();
    $('bw-btn-help').onclick = () => match.help();
    $('bw-help-close').onclick = () => match.help(false);
    $('bw-btn-menu').onclick = () => match.menu();
    const soundButton = $('bw-btn-sound');
    soundButton.classList.toggle('is-off', sound.muted);
    soundButton.onclick = () => sound.toggle();
    $('bw-btn-full').onclick = () => {
        if (document.fullscreenElement) document.exitFullscreen();
        else document.documentElement.requestFullscreen?.().catch(() => {});
    };
    $('bw-btn-surrender').onclick = () => {
        match.menu(false);
        $('bw-confirm').hidden = false;
    };
    $('bw-btn-leave').onclick = () => {
        match.menu(false);
        exitMatch();
    };
    $('bw-confirm-no').onclick = () => ($('bw-confirm').hidden = true);
    $('bw-confirm-yes').onclick = () => {
        $('bw-confirm').hidden = true;
        match.surrender();
    };
    const chatInput = $('bw-chat-input');
    $('bw-chat-form').addEventListener('submit', e => {
        e.preventDefault();
        const text = chatInput.value.trim();
        chatInput.value = '';
        chatInput.blur();
        if (text) match.chat(text);
    });
    chatInput.addEventListener('keydown', e => {
        if (e.key === 'Escape') chatInput.blur();
    });
}

// ---------------------------------------------------------------- the frame

let previous = performance.now();
function frame(now) {
    const dt = Math.max(0, Math.min(0.05, (now - previous) / 1000)); // the first frame stamp can lie before "previous"
    previous = now;
    requestAnimationFrame(frame);
    // The full-screen illustration covers the 3D stage in the title menu.
    if (menu.classic || (!match.active && !$('title-art').hidden)) return;
    const playing = match.active && match.frame(dt, now, input);
    if (!playing) {
        showcase.update(dt, now / 1000);
        floaters.update(dt);
    }
    stage.render();
}

// ---------------------------------------------------------------- start

/** The icons (MatUi's and the game's own) inline in the page, for <use href="#mat-i-...">: the page is a plain file (also in the app). */
async function loadSprite() {
    try {
        const [toolkit, own] = await Promise.all(['img/matui-icons.svg', 'img/app-icons.svg'].map(f => fetch(f).then(r => (r.ok ? r.text() : ''))));
        const holder = document.createElement('div');
        holder.hidden = true;
        holder.innerHTML = toolkit + own;
        document.body.prepend(holder);
    } catch {
        // without icons the game still works
    }
}

function hideSplash() {
    $('bw-splash').classList.add('is-gone');
}

async function boot() {
    watchKeyboard();
    menu.applySettings();
    await loadSprite();
    if (stage) {
        wireHud();
        requestAnimationFrame(frame);
    }
    try {
        await api.connect();
    } catch (error) {
        hideSplash();
        toast(error.message);
        showSignIn();
        return;
    }
    hideSplash();
    if (session.signedIn) afterSignIn();
    else showSignIn();
}

boot();
