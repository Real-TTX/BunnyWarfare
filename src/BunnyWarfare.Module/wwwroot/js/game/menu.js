// The menus of the player app over the illustrated title scene: sign-in, the main menu and its panels
// (quick match, open matches, new match, leaderboard, profile & team, guide, about).
import { $, el, icon, button, segmented, field, toast, themeName, LEVEL_NAMES } from './ui.js';
import { startScreen, applySettings } from './title.js';
import { startOnline, onlineSignIn, backToAuth } from './side/online.js';
import { classicSetup } from './side/play.js';
import { itinerary, tourProgress, totalStars, stageCount } from './tour.js';
import { bunnyAvatar, weaponIcon } from './icons.js';
import { api, session, worlds, ApiError, status } from './api.js';
import { mapCanvasByName } from './maps.js';
import { portrait, updatePortrait, levelBadge, sizeBadge } from './avatars.js';
import { BunnyPreview, lookOf } from './portrait.js';
import { shotElement } from './thumbs.js';
import { isVenue } from './world/surfaces.js';

const TOKEN_IN_LINK = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

/** How often supply crates fall (Match.CrateRate 0..3). */
const CRATE_RATES = ['Aus', 'Selten', 'Normal', 'Oft'];

/** Shows the message of an ApiError at its field (when it has one of these inputs) or as a toast. */
function showError(error, inputs = {}) {
    const message = error instanceof ApiError || error?.message ? error.message : 'Das hat nicht geklappt.';
    const target = error?.field ? inputs[error.field] : null;
    if (target) {
        target.input.classList.add('is-invalid');
        target.error.textContent = message;
        target.input.focus();
    } else {
        toast(message);
    }
}

async function busy(buttonElement, work) {
    buttonElement.disabled = true;
    try {
        return await work();
    } finally {
        buttonElement.disabled = false;
    }
}

export class Menu {
    /** app: stage, sound, showcase, startMatch(token, options), signedIn(), signedOut(), returnUrl */
    constructor(app) {
        this.app = app;
        this.panel = null;
        this.refreshTimer = 0;
        this.home = null;
        document.addEventListener('click', e => {
            if (e.target.closest('#menu button, #layer-auth button, #layer-panel button') && !e.target.closest('.sound-btn')) this.app.sound.tick();
        }, true);
        window.addEventListener('keydown', e => {
            if (this.classic) return;
            if (['ArrowDown', 'ArrowUp'].includes(e.key) && !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey) {
                const choices = [...document.querySelectorAll('.title-screen:not([hidden]) .mode-button')];
                if (choices.length) {
                    const index = choices.indexOf(document.activeElement);
                    const next = index < 0 && e.key === 'ArrowUp' ? -1 : index + (e.key === 'ArrowDown' ? 1 : -1);
                    choices[(next + choices.length) % choices.length].focus();
                    e.preventDefault();
                }
            }
            if (e.key === 'Escape' && this.island) {
                this.endPreview();
                return;
            }
            if (e.key === 'Escape' && !$('layer-auth').hidden && this.authMode) {
                backToAuth(this);
                return;
            }
            if (e.key === 'Escape' && this.panel && !$('layer-panel').hidden) {
                e.preventDefault();
                if (this.sideOnline) this.sideOnline.exit();
                else this.closePanel();
            }
        });
    }

    // ------------------------------------------------------------ layers

    hideAll() {
        $('layer-auth').hidden = true;
        $('layer-auth').replaceChildren();
        $('menu').hidden = true;
        this.closePanel(false);
    }

    blur(mode) {
        $('title-art').hidden = mode === 'none' || (mode === 'strong' && !this.panel);
        $('title-art').classList.toggle('dimmed', mode === 'strong');
        const stage = $('bw-stage');
        stage.classList.toggle('is-soft', mode === 'soft');
        stage.classList.toggle('is-blurred', mode === 'strong');
    }

    /** The 3D bunny of the wardrobe lives only while its panel is open. */
    disposePreview() {
        this.preview?.dispose();
        this.preview = null;
    }

    openPanel(kind, content) {
        this.stopClassic();
        clearInterval(this.refreshTimer);
        if (!this.preview || !content.contains(this.preview.container)) this.disposePreview();
        const layer = $('layer-panel');
        $('layer-auth').hidden = true;
        layer.replaceChildren(content);
        layer.hidden = false;
        $('menu').hidden = true;
        this.panel = kind;
        this.blur('strong');
        content.tabIndex = -1;
        content.focus({ preventScroll: true });
    }

    closePanel(toMenu = true) {
        this.stopClassic();
        this.sideOnline?.dispose();
        this.sideOnline = null;
        this.endPreview();
        clearInterval(this.refreshTimer);
        this.disposePreview();
        const layer = $('layer-panel');
        layer.hidden = true;
        layer.replaceChildren();
        const wasOpen = !!this.panel;
        this.panel = null;
        if (toMenu && wasOpen) {
            if (session.signedIn) this.showMain();
            else this.showAuth();
        }
    }

    head(title, { back = true, extra = [] } = {}) {
        return el('div', 'panel-head', [
            back ? button(null, { className: 'round-btn', iconName: 'back', title: 'Zurück (Esc)', onClick: () => this.sideOnline ? this.sideOnline.exit() : this.closePanel() }) : null,
            el('h2', 'title', title),
            el('span', 'spacer'),
            ...extra,
        ]);
    }

    // ------------------------------------------------------------ sign-in

    showAuth(mode = null) {
        this.hideAll();
        this.blur('soft');
        const layer = $('layer-auth');
        layer.hidden = false;
        this.authMode = mode;
        layer.classList.remove('title-screen');
        if (session.mode === 'unreachable' && (!api.isApp || status.value === 'update')) {
            layer.replaceChildren(this.unreachablePanel());
            return;
        }
        if (mode === 'classic') {
            layer.replaceChildren(onlineSignIn(this));
            return;
        }
        if (!mode) {
            this.home = null;
            startScreen(this, layer);
            return;
        }
        const kind = mode;
        const panel = el('section', 'panel narrow sign-in');
        panel.append(el('div', 'panel-head', [
            button(null, { className: 'round-btn', iconName: 'back', title: 'Zurück (Esc)', onClick: () => backToAuth(this) }),
            el('h2', 'title small', { login: 'Anmelden', register: 'Konto erstellen', guest: 'Als Gast spielen' }[kind]),
        ]));
        const inputs = {};
        const form = el('form', 'stack');
        form.noValidate = true;
        let submitText = 'Los geht’s!';
        let submitIcon = 'login';
        if (kind === 'register') {
            inputs.displayName = field('Dein Name', { maxLength: 60, autocomplete: 'nickname', placeholder: 'So sehen dich die anderen' });
            inputs.loginName = field('Anmeldename', { maxLength: 40, autocomplete: 'username' });
            inputs.password = field('Passwort', { type: 'password', maxLength: 100, autocomplete: 'new-password', placeholder: 'mindestens 6 Zeichen' });
            form.append(inputs.displayName.row, inputs.loginName.row, inputs.password.row);
            submitText = 'Konto anlegen';
            submitIcon = 'user';
        } else if (kind === 'guest') {
            inputs.name = field('Dein Name', { maxLength: 24, autocomplete: 'nickname', placeholder: 'So sehen dich die anderen' });
            form.append(inputs.name.row, el('p', 'hint', 'Als Gast spielst du ohne Rangliste. Bei der späteren Anmeldung mit einem neuen Konto behältst du Level und Outfits.'));
            submitText = 'Als Gast spielen';
            submitIcon = 'play';
        } else {
            inputs.loginName = field('Anmeldename', { maxLength: 40, autocomplete: 'username' });
            inputs.password = field('Passwort', { type: 'password', maxLength: 100, autocomplete: 'current-password' });
            form.append(inputs.loginName.row, inputs.password.row);
        }
        const submit = button(submitText, { className: 'btn big primary block', iconName: submitIcon, type: 'submit' });
        form.append(submit);
        form.addEventListener('submit', async e => {
            e.preventDefault();
            await busy(submit, async () => {
                try {
                    if (kind === 'register') await api.register(inputs.displayName.input.value, inputs.loginName.input.value, inputs.password.input.value);
                    else if (kind === 'guest') await api.guest(inputs.name.input.value);
                    else await api.login(inputs.loginName.input.value, inputs.password.input.value);
                    this.app.signedIn();
                } catch (error) {
                    showError(error, inputs);
                }
            });
        });
        panel.append(form);
        if (kind === 'login' && api.isApp) panel.append(this.browserSignIn());
        if (kind === 'login' && !session.canRegister) panel.append(el('p', 'hint', 'Neue Konten legt die Administration an.'));
        if (api.isApp) panel.append(this.serverLine());
        layer.replaceChildren(panel);
        if (matchMedia('(pointer: fine)').matches) (inputs.displayName ?? inputs.name ?? inputs.loginName).input.focus({ preventScroll: true });
    }

    /** Apps: sign in on the master's page in the system browser (MatIdentity too); the app waits for the confirmation. */
    browserSignIn() {
        const box = el('div', 'stack');
        const b = button('Im Browser anmelden', { className: 'btn block', iconName: 'external' });
        b.onclick = () => busy(b, async () => {
            const controller = new AbortController();
            const code = el('div', 'device-code');
            const cancel = button('Abbrechen', { className: 'btn small', onClick: () => controller.abort() });
            try {
                await api.deviceLogin(({ code: text }) => {
                    code.replaceChildren(el('span', 'muted', 'Bestätige im Browser diesen Code:'), el('b', null, text), cancel);
                    box.append(code);
                }, controller.signal);
                this.app.signedIn();
            } catch (error) {
                code.remove();
                showError(error);
            }
        });
        box.append(b);
        return box;
    }

    /** Apps: which master the app plays on, and the ways to another one or offline. */
    serverLine() {
        const name = session.serverName ?? session.server;
        return el('div', 'server-line', [
            el('span', `net-badge is-${session.mode}`, session.mode === 'online' ? 'Online' : 'Offline'),
            name && el('span', 'muted', name),
            el('span', 'spacer'),
            button('Server', { className: 'btn small', iconName: 'server', onClick: () => this.showServers() }),
            session.mode !== 'offline' && button('Offline spielen', { className: 'btn small', iconName: 'gamepad', onClick: () => this.app.reconnect(null) }),
        ]);
    }

    /** The master could not be reached (or the app is too old for it): again, another server, or offline. */
    unreachablePanel() {
        const update = status.value === 'update';
        return el('section', 'panel narrow', [
            el('div', 'panel-head center', el('h2', 'title small', update ? 'Update nötig' : 'Server nicht erreichbar')),
            el('p', 'lead', session.problem ?? 'Der Server antwortet gerade nicht.'),
            el('p', 'muted', session.server ?? ''),
            el('div', 'panel-foot', [
                button('Nochmal', { className: 'btn', iconName: 'refresh', onClick: () => this.app.reconnect() }),
                button('Klassik 2D', { className: 'btn', iconName: 'gamepad', onClick: () => this.showClassic() }),
                api.isApp && button('Anderer Server', { className: 'btn', iconName: 'server', onClick: () => this.showServers() }),
                el('span', 'spacer'),
                api.isApp && button('Offline spielen', { className: 'btn primary', iconName: 'gamepad', onClick: () => this.app.reconnect(null) }),
            ]),
        ]);
    }

    /** Apps: the masters – the built-in one, own addresses (tested before they are used), offline play. */
    async showServers() {
        $('layer-auth').hidden = true;
        const list = el('div', 'servers');
        const current = await api.currentServer();
        const draw = async () => {
            const known = await api.servers();
            list.replaceChildren(...known.map(s => {
                const on = s.url === current;
                return el('div', `server${on ? ' is-on' : ''}`, [
                    el('span', 'server-icon', icon(on ? 'check-circle' : 'server')),
                    el('div', 'server-text', [el('b', null, s.name ?? s.url.replace(/^https?:\/\//, '')), el('small', 'muted', s.builtIn ? `${s.url} · voreingestellt` : s.url)]),
                    el('span', 'spacer'),
                    on && session.mode === 'online'
                        ? el('span', 'net-badge is-online', 'Verbunden')
                        : button('Verbinden', { className: 'btn small primary', onClick: () => this.app.reconnect(s.url) }),
                    s.builtIn ? null : button(null, {
                        className: 'round-btn', iconName: 'trash', title: 'Entfernen', onClick: async () => {
                            await api.removeServer(s.url);
                            draw();
                        },
                    }),
                ]);
            }));
        };
        await draw();
        const address = field('Adresse eines Servers', { maxLength: 200, placeholder: 'games.example.com', autocomplete: 'url' });
        const result = el('p', 'hint', 'Jede MatGame-Installation mit BunnyWarfare: Adresse eingeben, testen, verbinden.');
        const test = button('Testen', { className: 'btn', iconName: 'search' });
        test.onclick = () => busy(test, async () => {
            try {
                const doc = await api.testServer(address.input.value);
                result.textContent = `✔ ${doc.name ?? 'MatGame'} · Version ${doc.version}`;
            } catch (error) {
                result.textContent = `✘ ${error.message}`;
            }
        });
        const add = button('Verbinden', { className: 'btn primary', iconName: 'plug' });
        add.onclick = () => busy(add, async () => {
            try {
                await api.testServer(address.input.value);
                await this.app.reconnect(address.input.value);
            } catch (error) {
                result.textContent = `✘ ${error.message}`;
            }
        });
        const offline = button('Offline spielen', { className: 'btn', iconName: 'gamepad', onClick: () => this.app.reconnect(null) });
        const lead = session.mode === 'offline'
            ? 'Du spielst auf diesem Gerät gegen Bots.'
            : `Du spielst auf ${session.serverName ?? session.server ?? '–'}.`;
        const panel = el('section', 'panel menu-panel', [
            this.head('Server'),
            el('p', 'lead', lead),
            list,
            el('div', 'stack', [address.row, el('div', 'row', [test, add]), result]),
            el('div', 'panel-foot', [el('span', 'sub', 'Offline bleibt dein Fortschritt auf diesem Gerät.'), el('span', 'spacer'), offline]),
        ]);
        this.openPanel('servers', panel);
    }

    // ------------------------------------------------------------ title screen

    applySettings() {
        applySettings(this.app);
    }

    get tourKey() {
        return `bunnywarfare.tour.1:${session.server ?? 'offline'}:${session.player?.id}`;
    }

    showMain() {
        const layer = $('menu');
        $('layer-auth').hidden = true;
        this.closePanel(false);
        layer.hidden = false;
        this.blur('soft');
        startScreen(this, layer, session.player);
        this.loadHome();
    }

    async loadHome() {
        const player = session.player;
        try {
            const home = await api.get('/home');
            if (session.player !== player) return;
            this.home = home;
            const layer = $('menu');
            const me = layer.querySelector('[data-me]');
            if (me && home.player) {
                Object.assign(player, home.player);
                updatePortrait(me, player, home.player.level);
                const stats = home.stats;
                me.closest('button').querySelector('small').textContent =
                    `Level ${player.level} · ${player.xp} XP${stats?.gamesWon ? ' · ' + stats.gamesWon + (stats.gamesWon === 1 ? ' Sieg' : ' Siege') : ''}`;
            }
            const announce = layer.querySelector('[data-announce]');
            if (announce) {
                announce.hidden = !home.announcement;
                announce.replaceChildren(icon('bell'), el('span', null, home.announcement ?? ''));
            }
        } catch (error) {
            if (error?.status === 401 && session.player === player) this.app.signedOut();
        }
    }

    // ------------------------------------------------------------ world tour

    async tourRoute() {
        const [list, settings] = await Promise.all([worlds(), api.get('/settings')]);
        if (!list.length) throw new Error('Auf diesem Server gibt es noch keine Karten.');
        return itinerary(list, settings.maxTeamsPerMatch);
    }

    async playStage(index, advance = false) {
        const route = await this.tourRoute();
        const next = advance && index < route.length - 1 ? index + 1 : index;
        if (next > tourProgress(this.tourKey).current) throw new Error('Gewinne zuerst die vorige Etappe.');
        const quick = route[next];
        const { token } = await api.post('/matches', quick.tour.rules);
        await this.app.startMatch(token, { quick });
    }

    async showTour() {
        let route;
        try {
            route = await this.tourRoute();
        } catch (error) {
            this.showMain();
            showError(error);
            return;
        }
        const { stars, current, total, complete } = tourProgress(this.tourKey);
        let selected = current;
        const count = el('span', 'star-bank', [icon('star'), `${total} / ${totalStars}`]);
        const path = el('div', 'tour-path');
        const detail = el('div', 'tour-detail');
        const launch = button('Etappe starten', { className: 'btn big primary', iconName: 'play' });
        let starting = false;
        launch.onclick = async () => {
            starting = launch.disabled = true;
            try {
                await this.playStage(selected);
            } catch (error) {
                showError(error);
            } finally {
                starting = false;
                launch.disabled = selected > current;
            }
        };
        const select = i => {
            const { tour, level, bots } = route[i];
            const { world, name, hint, goals, rules } = tour;
            selected = i;
            [...path.children].forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
            const shot = this.islandView(world);
            detail.replaceChildren(
                el('div', 'tour-scene', [shot, el('div', 'scene-title', [el('small', null, tour.title), el('h3', null, name)])]),
                el('div', 'rules', [
                    el('span', null, `${bots} × ${LEVEL_NAMES[level]}`),
                    el('span', null, rules.bunniesPerTeam === 1 ? '1 Hase' : `${rules.bunniesPerTeam} Hasen`),
                    el('span', null, `${rules.bunnyHealth} LP`),
                    el('span', null, `${rules.turnSeconds} s`),
                    el('span', null, 'Kisten · ' + CRATE_RATES[rules.crateRate]),
                ]),
                el('p', 'stage-hint', hint),
                el('ol', 'tour-goals', goals.map((g, n) => el('li', n < stars[i] ? 'earned' : '', [icon('star'), g]))),
            );
            launch.querySelector('span').textContent = i > current ? 'Gesperrt' : stars[i] ? 'Erneut spielen' : 'Etappe starten';
            launch.disabled = starting || i > current;
        };
        route.forEach(({ tour }, i) => {
            const status = i > current ? icon('lock') : el('span', 'tour-stars', [0, 1, 2].map(n => icon('star', n < stars[i] ? 'ico earned' : 'ico')));
            const b = el('button', `stage-choice${i > current ? ' locked' : ''}`, [
                el('span', 'stage-number', i + 1), el('b', null, tour.world.name), status,
            ]);
            b.type = 'button';
            b.title = i > current ? 'Gewinne zuerst die vorige Etappe.' : `${stars[i]} von 3 Sternen`;
            b.onclick = () => select(i);
            path.append(b);
        });
        const panel = el('section', 'panel menu-panel wide tour', [
            this.head('Welttour', { extra: [count] }),
            el('div', 'tour-body', [
                el('div', 'tour-list', [
                    el('h3', 'h3', complete ? (total === totalStars ? 'Alle Sterne gesammelt!' : 'Tour geschafft!') : 'Deine Route'),
                    path, el('small', 'muted', 'Deine Sterne bleiben auf diesem Gerät.'),
                ]),
                detail,
            ]),
            el('div', 'panel-foot', [
                el('span', 'sub', complete ? 'Wiederhole eine Etappe für mehr Sterne.' : 'Jeder Sieg öffnet die nächste Karte. Für Sterne zählen die Züge aller Teams.'),
                el('span', 'spacer'), launch,
            ]),
        ]);
        select(current);
        this.openPanel('tour', panel);
        const active = path.children[current];
        if (path.scrollWidth > path.clientWidth) path.scrollLeft = active.offsetLeft - 30;
        if (path.scrollHeight > path.clientHeight) path.scrollTop = active.offsetTop - path.clientHeight / 2;
    }

    /** The real island on demand. Leave the setup panel mounted so every choice survives the preview. */
    islandView(w) {
        const shot = shotElement(w.id, 'shot big');
        const preview = button('3D', { className: 'preview-action', iconName: 'eye', title: 'Karte in 3D ansehen' });
        preview.onclick = async () => {
            await busy(preview, () => this.app.showcase.show(w.id));
            if (!preview.isConnected) return;
            if (this.app.showcase.worldName !== w.name) {
                toast('Vorschau nicht verfügbar.');
                return;
            }
            this.blur('none');
            const back = button('Zurück', { className: 'btn', iconName: 'back', onClick: () => this.endPreview() });
            this.island = el('section', 'island-preview', [back, el('h2', null, w.name)]);
            $('layer-panel').hidden = true;
            document.body.append(this.island);
            back.focus();
        };
        shot.append(preview);
        return shot;
    }

    endPreview() {
        if (!this.island) return;
        this.app.showcase.release();
        this.island.remove();
        this.island = null;
        $('layer-panel').hidden = false;
        this.blur('strong');
        $('layer-panel').querySelector('.preview-action')?.focus({ preventScroll: true });
    }

    // ------------------------------------------------------------ 2D matches

    showSideOnline(token) {
        startOnline(this, token);
    }

    showClassic() {
        classicSetup(this, session.player);
    }

    stopClassic() {
        if (!this.classic) return;
        this.classic.dispose();
        this.classic = null;
    }

    // ------------------------------------------------------------ quick match

    featureOf(w) {
        if (!w) {
            return el('div', 'feature', [
                el('div', 'shot big dice', icon('refresh')),
                el('div', 'feature-text', [
                    el('h3', 'feature-name', 'Zufallskarte'),
                    el('p', null, 'Die Karte wird beim Start ausgelost.'),
                ]),
            ]);
        }
        const type = themeName(w.theme);
        const hints = [isVenue(w.theme) && !w.name.startsWith(type) ? type : null,
            w.gravity < 6 ? 'Niedrige Schwerkraft' : null,
            w.maxWind === 0 ? 'Windstill' : w.maxWind >= 4 ? 'Starker Wind' : w.maxWind <= 1.5 ? 'Kaum Wind' : null,
            w.theme === 'Volcano' ? 'Lava' : null].filter(Boolean);
        return el('div', 'feature', [
            this.islandView(w),
            el('div', 'feature-text', [
                el('h3', 'feature-name', w.name),
                el('small', 'muted', [Math.round(w.width) + ' m', ...hints].join(' · ')),
                w.description ? el('p', null, w.description) : null,
            ]),
        ]);
    }

    worldCard(w, onPick) {
        const detail = isVenue(w?.theme)
            ? el('small', 'wshot-detail', `${themeName(w.theme)} · ${Math.round(w.width)} m`) : null;
        const card = el('button', 'wshot', [
            w ? shotElement(w.id, 'shot') : el('div', 'shot dice', icon('refresh')),
            el('span', 'wshot-name', [el('b', null, w?.name ?? 'Zufall'), w ? sizeBadge(w.width) : null, detail]),
        ]);
        card.type = 'button';
        card.dataset.id = w ? String(w.id) : '';
        card.title = w ? `${w.name} · ${w.themeName ?? themeName(w.theme)} · ${Math.round(w.width)} m` : 'Eine zufällige Karte';
        card.onclick = () => onPick(w);
        return card;
    }

    /** Quick play and private/public rooms share one picker. Random selection on
     * the server covers all maps, so only offer it in the unfiltered list. */
    mapPicker(list, choice, initial, quick = false) {
        const feature = el('div', quick ? 'feature-box' : 'feature-box small');
        feature.setAttribute('aria-live', 'polite');
        const grid = el('div', 'wshots');
        const pick = w => {
            choice.worldId = w?.id ?? null;
            for (const card of grid.children) {
                const on = card.dataset.id === String(choice.worldId ?? '');
                card.classList.toggle('is-on', on);
                card.setAttribute('aria-pressed', String(on));
            }
            feature.replaceChildren(this.featureOf(w));
        };
        // Server ids and names vary. Surface one of each new theme first, even
        // when a server also offers several custom variants of the same map.
        const featured = ['Castle', 'Station', 'Fleet'].map(theme => list.find(w => w.theme === theme)).filter(Boolean);
        const arenas = [...featured, ...list.filter(w => isVenue(w.theme) && !featured.includes(w))];
        const islands = list.filter(w => !isVenue(w.theme));
        const ordered = [initial, ...arenas.filter(w => w !== initial)];
        if (quick) ordered.splice(1 + featured.length, 0, null);
        ordered.push(...islands.filter(w => w !== initial));
        for (const w of ordered) grid.append(this.worldCard(w, pick));
        pick(initial);
        const heading = el('div', 'map-heading', [el('h3', 'tile-head', [icon('globe-map'), 'Karte wählen'])]);
        if (islands.length && arenas.length) {
            const filters = segmented([
                { label: 'Alle', value: 'all' },
                { label: 'Arenen', value: 'arenas' },
                { label: 'Inseln', value: 'islands' },
            ], 'all', group => {
                grid.dataset.group = group;
                ordered.forEach((w, i) => {
                    grid.children[i].hidden = group !== 'all' && (!w || isVenue(w.theme) !== (group === 'arenas'));
                });
                const selected = grid.querySelector('.is-on');
                if (selected.hidden) pick(group === 'arenas' ? arenas[0] : islands[0]);
                const active = grid.querySelector('.is-on');
                grid.scrollLeft = active.offsetLeft - 5;
                grid.scrollTop = active.offsetTop - 5;
            });
            filters.element.setAttribute('aria-label', 'Kartentyp');
            heading.append(filters.element);
        }
        return { feature, picker: el('div', 'map-picker', [heading, grid]) };
    }

    async showQuick() {
        let list, settings;
        try {
            [list, settings] = await Promise.all([worlds(), api.get('/settings')]);
            if (!list.length) throw new Error('Auf diesem Server gibt es noch keine Karten.');
        } catch (error) {
            showError(error);
            return;
        }
        const initial = list.find(w => w.name === 'Möhrenwiese') ?? list[0];
        const maxBots = Math.min(3, settings.maxTeamsPerMatch - 1);
        const choice = { bots: 1, level: 'Normal', worldId: initial.id, crateRate: 2 };
        const { feature, picker } = this.mapPicker(list, choice, initial, true);
        const setting = (title, name, key, values) => el('div', 'opt', [
            el('h3', 'tile-head', [icon(name), title]),
            segmented(values, choice[key], v => choice[key] = v).element,
        ]);
        const foes = Array.from({ length: maxBots }, (_, i) => ({ value: i + 1, label: i ? `${i + 1} Teams` : '1 Team' }));
        const start = button('Spiel starten', { className: 'btn big primary', iconName: 'play' });
        start.onclick = () => busy(start, async () => {
            try {
                const quick = { ...choice };
                const { token } = await api.post('/matches/quick', quick);
                await this.app.startMatch(token, { quick });
            } catch (error) {
                showError(error);
            }
        });
        const panel = el('section', 'panel menu-panel wide quick', [
            this.head('Schnellspiel', { extra: [el('span', 'lead-inline', 'Gegen Bots · 3 Hasen pro Team')] }),
            el('div', 'quick-grid', [
                el('div', 'quick-main', [
                    feature,
                    setting('Gegner', 'users', 'bots', foes),
                    setting('Stärke', 'sliders', 'level', Object.entries(LEVEL_NAMES).map(([value, label]) => ({ value, label }))),
                    setting('Kisten', 'box', 'crateRate', CRATE_RATES.map((label, value) => ({ value, label }))),
                ]),
                picker,
            ]),
            el('div', 'panel-foot', [el('span', 'sub', 'Schnapp dir die Kisten für Extras, Munition und Leben.'), el('span', 'spacer'), start]),
        ]);
        this.openPanel('quick', panel);
    }

    // ------------------------------------------------------------ open matches

    showOnline() {
        if (session.mode !== 'online') {
            toast('Mit Freunden spielen geht über einen Server – wähle einen aus.');
            this.showServers();
            return;
        }
        const filter = { q: '', status: '' };
        const list = el('div', 'matches');
        const count = el('span', 'muted');
        const load = async () => {
            try {
                const params = new URLSearchParams();
                if (filter.q) params.set('q', filter.q);
                if (filter.status) params.set('status', filter.status);
                const data = await api.get(`/matches?${params}`);
                count.textContent = data.matching === data.total ? `${data.total} Spiele` : `${data.matching} von ${data.total}`;
                this.renderMatches(list, data.items ?? []);
            } catch (error) {
                showError(error);
            }
        };

        const search = el('input', 'field');
        search.type = 'search';
        search.placeholder = 'Spiel, Gastgeber oder Karte';
        search.setAttribute('aria-label', 'Spiele durchsuchen');
        let timer = 0;
        search.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                filter.q = search.value.trim();
                load();
            }, 250);
        });
        const chips = [['', 'Alle'], ['lobby', 'Lobby'], ['running', 'Läuft'], ['mine', 'Meine']].map(([value, label]) => {
            const c = el('button', `chip${value === '' ? ' is-on' : ''}`, label);
            c.type = 'button';
            c.onclick = () => {
                filter.status = value;
                for (const x of chips) x.classList.toggle('is-on', x === c);
                load();
            };
            return c;
        });

        const link = el('input', 'field');
        link.placeholder = 'Einladungslink oder Code einfügen';
        link.setAttribute('aria-label', 'Einladungslink');
        const joinLink = () => {
            const m = TOKEN_IN_LINK.exec(link.value);
            if (!m) {
                toast('Das ist kein Einladungslink.');
                return;
            }
            if (/[?&]classic=/i.test(link.value)) this.showSideOnline(m[1].toLowerCase());
            else this.app.startMatch(m[1].toLowerCase());
        };
        link.addEventListener('keydown', e => {
            if (e.key === 'Enter') joinLink();
        });

        const panel = el('section', 'panel menu-panel wide online', [
            this.head('Online 3D', {
                extra: [
                    count,
                    button(null, { className: 'round-btn', iconName: 'refresh', title: 'Aktualisieren', onClick: load }),
                    button('Neues Spiel', { className: 'btn green', iconName: 'plus', onClick: () => this.showCreate() }),
                ],
            }),
            el('div', 'toolbar', [button('Klassik 2D', { className: 'btn', iconName: 'gamepad', onClick: () => this.showSideOnline() }),
                el('div', 'search', [icon('search'), search]), ...chips]),
            list,
            el('div', 'joinlink', [icon('link'), link, button('Beitreten', { className: 'btn', iconName: 'arrow-right', onClick: joinLink })]),
        ]);
        this.openPanel('online', panel);
        load();
        this.refreshTimer = setInterval(load, 5000);
    }

    renderMatches(list, items) {
        if (items.length === 0) {
            const empty = el('div', 'empty', [el('div', 'avatar'), el('p', null, 'Gerade ist keine Lobby offen.'), button('Selbst eins eröffnen', { className: 'btn primary', iconName: 'plus', onClick: () => this.showCreate() })]);
            const a = empty.querySelector('.avatar');
            a.style.width = '90px';
            a.style.height = '90px';
            a.style.margin = '0 auto 10px';
            a.append(bunnyAvatar('#c2410c', { wink: true }));
            empty.style.gridColumn = '1 / -1';
            list.replaceChildren(empty);
            return;
        }
        // the maps of the cards are kept between refreshes (by match), so the list does not flicker
        const thumbs = new Map([...list.querySelectorAll('canvas[data-token]')].map(c => [c.dataset.token, c]));
        list.replaceChildren();
        for (const m of items) {
            const running = m.status === 'Running';
            const seats = el('span', 'seats');
            for (let i = 0; i < m.maxTeams; i++) seats.append(el('i', i < m.seats ? 'on' : null));
            const thumb = thumbs.get(m.token) ?? mapCanvasByName(m.worldName);
            thumb.dataset.token = m.token;
            const card = el('article', `mcard2${m.isMine ? ' is-mine' : ''}`, [
                thumb,
                el('div', null, [
                    el('h4', null, m.name),
                    el('div', 'meta', `${themeName(m.theme) === m.worldName ? m.worldName : `${themeName(m.theme)} · ${m.worldName}`} · von ${m.hostName}`),
                    el('div', 'meta', `${m.bunniesPerTeam} Hasen · ${m.turnSeconds} s pro Zug`),
                    el('div', 'row', [
                        el('span', `badge ${running ? 'running' : 'lobby'}`, running ? 'Läuft' : 'Lobby'),
                        m.isMine ? el('span', 'badge mine', 'Deins') : null,
                        seats,
                        el('span', 'spacer'),
                        button(running ? (m.isMine ? 'Weiter' : 'Zuschauen') : 'Beitreten', {
                            className: `btn small${running ? '' : ' primary'}`, iconName: running ? 'eye' : 'play', onClick: () => this.app.startMatch(m.token),
                        }),
                    ]),
                ]),
            ]);
            card.querySelector('.row .spacer').style.flex = '1';
            list.append(card);
        }
    }

    // ------------------------------------------------------------ new match

    async showCreate() {
        let settings = { defaultTurnSeconds: 45, maxTeamsPerMatch: 6 };
        let list = [];
        try {
            [settings, list] = await Promise.all([api.get('/settings'), worlds()]);
        } catch (error) {
            showError(error);
            return;
        }
        if (list.length === 0) {
            toast('Die Administration muss zuerst eine Karte anlegen.');
            return;
        }
        const p = session.player;
        const choice = {
            name: `Schlacht von ${p.displayName}`.slice(0, 60),
            worldId: list[0].id,
            maxTeams: Math.min(4, settings.maxTeamsPerMatch),
            bunniesPerTeam: 3,
            bunnyHealth: 100,
            turnSeconds: settings.defaultTurnSeconds,
            isPublic: session.mode === 'online',
            crateRate: 2,
        };
        const initial = list.find(w => w.name === this.app.showcase.worldName) ?? list.find(w => w.theme === 'Castle') ?? list[0];
        const { feature, picker } = this.mapPicker(list, choice, initial);

        const name = field('Name', { value: choice.name, maxLength: 60 });
        const inputs = { name };
        const teamOptions = [];
        for (let n = 2; n <= settings.maxTeamsPerMatch; n++) teamOptions.push({ value: n, label: String(n) });
        const turnValues = [...new Set([30, 45, 60, 90, choice.turnSeconds])].sort((a, b) => a - b);
        const pub = el('input');
        pub.type = 'checkbox';
        pub.checked = choice.isPublic;
        pub.onchange = () => (choice.isPublic = pub.checked);
        const open = button('Lobby öffnen', { className: 'btn big primary', iconName: 'play' });
        open.onclick = () => busy(open, async () => {
            try {
                const { token } = await api.post('/matches', { ...choice, name: name.input.value });
                this.app.startMatch(token);
            } catch (error) {
                showError(error, inputs);
            }
        });

        const panel = el('section', 'panel menu-panel wide create', [
            this.head('Eigene Partie'),
            el('div', 'create-grid', [
                el('div', 'create-left', [feature, picker]),
                el('div', 'create-right', [
                    el('div', 'tile', [name.row, session.mode === 'online' ? el('label', 'switch', [pub, el('span', null, 'Öffentlich im Mehrspieler-Menü')]) : null]),
                    el('div', 'tile', [
                        el('h3', 'tile-head', [icon('users'), document.createTextNode('Teams')]),
                        el('div', 'opt', [el('span', 'label', 'Teams'), segmented(teamOptions, choice.maxTeams, v => (choice.maxTeams = v)).element]),
                        el('div', 'opt', [el('span', 'label', 'Hasen pro Team'), segmented([1, 2, 3, 4, 5, 6].map(n => ({ value: n, label: String(n) })), 3, v => (choice.bunniesPerTeam = v)).element]),
                    ]),
                    el('div', 'tile', [
                        el('h3', 'tile-head', [icon('sliders'), document.createTextNode('Regeln')]),
                        el('div', 'opt', [el('span', 'label', 'Leben pro Hase'), segmented([50, 100, 150, 200].map(n => ({ value: n, label: String(n) })), 100, v => (choice.bunnyHealth = v)).element]),
                        el('div', 'opt', [el('span', 'label', 'Zugzeit'), segmented(turnValues.map(n => ({ value: n, label: `${n} s` })), choice.turnSeconds, v => (choice.turnSeconds = v)).element]),
                        el('div', 'opt', [el('span', 'label', 'Kisten'), segmented(CRATE_RATES.map((label, value) => ({ value, label })), choice.crateRate, v => (choice.crateRate = v)).element]),
                    ]),
                ]),
            ]),
            el('div', 'panel-foot', [el('span', 'sub', session.mode === 'online' ? 'Mit dem Link aus der Lobby kannst du Freunde einladen.' : 'In der Lobby kannst du Bots hinzufügen.'), el('span', 'spacer'), open]),
        ]);
        this.openPanel('create', panel);
    }

    // ------------------------------------------------------------ leaderboard

    showLeaderboard() {
        const query = { q: '', sort: 'rank', dir: 'asc', page: 1 };
        const podium = el('div', 'podium');
        const tbody = el('tbody');
        const pager = el('div', 'pager');
        const load = async () => {
            try {
                const params = new URLSearchParams({ sort: query.sort, dir: query.dir, page: String(query.page) });
                if (query.q) params.set('q', query.q);
                const data = await api.get(`/leaderboard?${params}`);
                this.renderBoard(data, query, podium, tbody, pager, load);
            } catch (error) {
                showError(error);
            }
        };
        const search = el('input', 'field');
        search.type = 'search';
        search.placeholder = 'Spieler oder Team suchen';
        search.setAttribute('aria-label', 'Rangliste durchsuchen');
        let timer = 0;
        search.addEventListener('input', () => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                query.q = search.value.trim();
                query.page = 1;
                load();
            }, 250);
        });
        const sorts = [['rank', 'Rang', 'asc'], ['level', 'Level', 'desc'], ['kills', 'K.O.', 'desc'], ['damage', 'Schaden', 'desc'], ['games', 'Spiele', 'desc'], ['name', 'Name', 'asc']];
        const chips = sorts.map(([value, label, dir]) => {
            const c = el('button', `chip${value === 'rank' ? ' is-on' : ''}`, label);
            c.type = 'button';
            c.onclick = () => {
                query.sort = value;
                query.dir = dir;
                query.page = 1;
                for (const x of chips) x.classList.toggle('is-on', x === c);
                load();
            };
            return c;
        });
        const table = el('table', 'table');
        table.innerHTML = '<thead><tr><th>#</th><th>Spieler</th><th class="hide-sm">Team</th><th class="num">Spiele</th><th class="num">Siege</th><th class="num hide-sm">Quote</th><th class="num">K.O.</th><th class="num hide-sm">Schaden</th></tr></thead>';
        table.append(tbody);
        const panel = el('section', 'panel menu-panel wide leaderboard', [
            this.head('Rangliste', { extra: session.mode === 'online' ? [el('span', 'side-local', [icon('trophy'), '2D & 3D'])] : [] }),
            podium,
            el('div', 'toolbar', [el('div', 'search', [icon('search'), search]), ...chips]),
            table,
            pager,
        ]);
        this.openPanel('leaderboard', panel);
        load();
    }

    renderBoard(data, query, podium, tbody, pager, reload) {
        const items = data.items ?? [];
        const me = session.player?.id;
        if (query.sort === 'rank' && query.page === 1 && !query.q) {
            const top = items.slice(0, 3);
            const order = [top[1], top[0], top[2]];
            const classes = ['second', 'first', 'third'];
            podium.replaceChildren();
            order.forEach((r, i) => {
                if (!r) return;
                const a = portrait(r, { size: i === 1 ? 92 : 74, level: r.level, className: 'podium-portrait' });
                podium.append(el('div', `place ${classes[i]}`, [
                    el('div', 'who', [a, el('b', null, r.displayName), el('small', null, `${r.gamesWon} ${r.gamesWon === 1 ? 'Sieg' : 'Siege'} · ${r.kills} K.O.`)]),
                    el('div', 'block', String(r.rank)),
                ]));
            });
            podium.hidden = top.length === 0;
        } else {
            podium.hidden = true;
        }
        tbody.replaceChildren();
        if (items.length === 0) {
            const tr = el('tr');
            const td = el('td', null, 'Niemand gefunden.');
            td.colSpan = 8;
            tr.append(td);
            tbody.append(tr);
        }
        const headers = tbody.closest('table').tHead.rows[0].cells;
        for (const r of items) {
            const sw = el('span', 'swatch');
            sw.style.setProperty('--c', r.teamColor);
            const row = el('tr', r.playerId === me ? 'is-me' : null, [
                el('td', 'rank', String(r.rank)),
                el('td', null, el('div', 'playercell', [portrait(r, { size: 34, level: r.level }), el('span', null, r.displayName)])),
                el('td', 'hide-sm', el('div', 'teamcell', [sw, el('span', null, r.teamName)])),
                el('td', 'num', String(r.gamesPlayed)),
                el('td', 'num', String(r.gamesWon)),
                el('td', 'num hide-sm', `${r.winRate} %`),
                el('td', 'num', String(r.kills)),
                el('td', 'num hide-sm', String(r.damageDealt)),
            ]);
            // In the compact layout each statistic carries its own column heading.
            for (const cell of row.querySelectorAll('.num')) cell.dataset.label = headers[cell.cellIndex].textContent;
            tbody.append(row);
        }
        const pages = Math.max(1, Math.ceil((data.matching ?? 0) / 50));
        pager.replaceChildren();
        if (pages > 1) {
            const prev = button(null, { className: 'round-btn small', iconName: 'chevron-left', title: 'Vorherige Seite', onClick: () => { query.page--; reload(); } });
            const next = button(null, { className: 'round-btn small', iconName: 'chevron-right', title: 'Nächste Seite', onClick: () => { query.page++; reload(); } });
            prev.disabled = query.page <= 1;
            next.disabled = query.page >= pages;
            pager.append(prev, el('span', null, `Seite ${query.page} von ${pages}`), next);
        }
    }

    // ------------------------------------------------------------ profile, wardrobe & team

    async showProfile(tab = 'profile') {
        let profile;
        try {
            profile = await api.get('/profile');
        } catch (error) {
            showError(error);
            return;
        }
        // the account (password, guest → account) is MatGame's and only there online
        const online = session.mode === 'online';
        const tabs = [['profile', 'Profil', 'user'], ['wardrobe', 'Kleiderschrank', 'sparkles'], ['team', 'Team', 'users']];
        if (online && profile.isGuest) tabs.push(['account', 'Konto erstellen', 'key']);
        else if (online) tabs.push(['security', 'Sicherheit', 'lock']);
        const tabRow = el('div', 'tabs');
        for (const [value, label, iconName] of tabs) {
            const c = el('button', `chip${value === tab ? ' is-on' : ''}`, [icon(iconName), el('span', null, label)]);
            c.type = 'button';
            c.onclick = () => this.showProfile(value);
            tabRow.append(c);
        }
        const body = el('div');
        const foot = el('div', 'panel-foot');
        const inputsByField = {};
        const save = async (work, okText) => {
            try {
                await work();
                await api.refreshSession();
                toast(okText, 'success');
            } catch (error) {
                showError(error, inputsByField);
            }
        };
        if (tab === 'profile') {
            this.profileOverview(profile, body, foot, save, inputsByField);
        } else if (tab === 'wardrobe') {
            this.wardrobe(profile, body, foot);
        } else if (tab === 'team') {
            let color = profile.teamColor;
            const name = field('Teamname', { value: profile.teamName, maxLength: 40 });
            inputsByField.teamName = name;
            const preview = el('div', 'preview-bunny');
            const draw = () => preview.replaceChildren(portrait({ ...profile, color }, { size: 150, className: 'big' }));
            const colors = el('div', 'colors');
            for (const c of profile.colors ?? []) {
                const sw = el('button', c.value === color ? 'is-on' : null);
                sw.type = 'button';
                sw.title = c.label;
                sw.setAttribute('aria-label', c.label);
                sw.style.setProperty('--c', c.value);
                sw.onclick = () => {
                    color = c.value;
                    for (const x of colors.children) x.classList.toggle('is-on', x === sw);
                    draw();
                };
                colors.append(sw);
            }
            draw();
            body.append(el('div', 'grid2', [
                el('div', 'stack', [name.row, el('div', null, [el('span', 'label', 'Teamfarbe'), colors]), el('p', 'hint', 'Helm, Schal und Rahmen tragen die Teamfarbe. Ist sie in einem Spiel schon vergeben, bekommst du eine freie.')]),
                preview,
            ]));
            const b = button('Speichern', { className: 'btn primary', iconName: 'save' });
            b.onclick = () => busy(b, () => save(() => api.put('/profile', { teamName: name.input.value, teamColor: color }), 'Dein Team ist bereit.'));
            foot.append(el('span', 'spacer'), b);
        } else if (tab === 'account') {
            const displayName = field('Dein Name', { value: profile.displayName, maxLength: 60, autocomplete: 'nickname' });
            const loginName = field('Anmeldename', { maxLength: 40, autocomplete: 'username' });
            const password = field('Passwort', { type: 'password', maxLength: 100, autocomplete: 'new-password', placeholder: 'mindestens 6 Zeichen' });
            Object.assign(inputsByField, { displayName, loginName, password });
            body.append(el('p', 'lead', 'Aus deinem Gast wird ein richtiges Konto: Level, Kleiderschrank und Statistik bleiben, und du kommst in die Rangliste.'),
                displayName.row, loginName.row, password.row);
            const b = button('Konto erstellen', { className: 'btn primary', iconName: 'key' });
            b.onclick = () => busy(b, () => save(() => api.upgrade(displayName.input.value, loginName.input.value, password.input.value), 'Willkommen! Dein Konto ist fertig.'));
            foot.append(el('span', 'spacer'), b);
        } else if (online) {
            const current = field('Aktuelles Passwort', { type: 'password', maxLength: 100, autocomplete: 'current-password' });
            const next = field('Neues Passwort', { type: 'password', maxLength: 100, autocomplete: 'new-password', placeholder: 'mindestens 6 Zeichen' });
            inputsByField.currentPassword = current;
            inputsByField.newPassword = next;
            body.append(current.row, next.row);
            const b = button('Passwort ändern', { className: 'btn primary', iconName: 'key' });
            b.onclick = () => busy(b, () => save(async () => {
                await api.account('POST', '/account/password', { currentPassword: current.input.value, newPassword: next.input.value });
                current.input.value = '';
                next.input.value = '';
            }, 'Das Passwort wurde geändert.'));
            foot.append(el('span', 'spacer'), b);
        }
        const wide = tab === 'profile' || tab === 'wardrobe';
        const panel = el('section', `panel menu-panel profile${wide ? ' wide' : ''}`, [this.head(tab === 'wardrobe' ? 'Kleiderschrank' : 'Profil'), tabRow, body, foot]);
        this.openPanel('profile', panel);
        if (tab === 'wardrobe') this.preview?.start?.();
    }

    /** The profile at a glance: portrait, level and XP, numbers, the next rewards, the name. */
    profileOverview(profile, body, foot, save, inputsByField) {
        const inLevel = profile.xp - profile.xpAtLevel;
        const share = profile.maxLevel ? 1 : Math.max(0, Math.min(1, inLevel / Math.max(1, profile.xpForNext)));
        const fill = el('i');
        fill.style.width = `${share * 100}%`;
        const xpbar = el('div', 'xpbar', [fill, el('span', null, profile.maxLevel ? 'Höchstes Level erreicht!' : `${inLevel} / ${profile.xpForNext} XP bis Level ${profile.level + 1}`)]);
        const items = (profile.wardrobe ?? []).flatMap(k => k.items.map(i => ({ ...i, kind: k.kind, kindName: k.name })));
        const owned = items.filter(i => i.unlocked).length;
        const next = items.filter(i => !i.unlocked && i.level > profile.level).sort((a, b) => a.level - b.level).slice(0, 4);
        const special = items.filter(i => !i.unlocked && i.level === 0).slice(0, 3);
        const look = { ...profile, color: profile.teamColor };
        const rewardTile = i => {
            const tile = el('div', `reward${i.wild ? ' is-wild' : ''}`, [
                portrait({ ...look, [i.kind]: i.key }, { size: 54 }),
                el('div', null, [el('b', null, i.name), el('small', null, `${i.kindName} · ${i.requirement}`)]),
            ]);
            if (i.wild) tile.append(el('span', 'flame', '🔥'));
            return tile;
        };
        const s = profile.stats ?? {};
        const tile = (value, label) => el('div', 'stat', [el('b', null, String(value)), el('span', null, label)]);
        const name = field('Dein Name', { value: profile.displayName, maxLength: 60 });
        inputsByField.displayName = name;
        const dress = button('Zum Kleiderschrank', { className: 'btn small', iconName: 'sparkles', onClick: () => this.showProfile('wardrobe') });

        body.append(
            el('div', 'profile-hero', [
                el('div', 'hero-portrait', [portrait(look, { size: 150, className: 'big' }), levelBadge(profile.level)]),
                el('div', 'who', [
                    el('h3', 'pname', profile.displayName),
                    el('div', 'muted', `${profile.teamName} · ${session.mode === 'offline' ? 'offline auf diesem Gerät' : profile.isGuest ? 'Gast' : `angemeldet als ${session.account?.loginName ?? profile.displayName}`}`),
                    el('div', 'lvl-line', [el('b', null, `Level ${profile.level}`), el('span', 'muted', `${profile.xp} XP gesamt`)]),
                    xpbar,
                    el('div', 'row', [el('span', 'muted', `${owned} von ${items.length} Sachen freigeschaltet`), el('span', 'spacer'), dress]),
                ]),
            ]),
            el('div', 'stat-tiles', [tile(s.gamesPlayed ?? 0, 'Spiele'), tile(s.gamesWon ?? 0, 'Siege'), tile(s.kills ?? 0, 'K.O.'), tile(s.damageDealt ?? 0, 'Schaden'), tile(s.rank ? `#${s.rank}` : '–', 'Rang')]),
            el('div', 'grid2', [
                el('div', 'stack', [el('h3', 'h3', [icon('star'), document.createTextNode('Nächste Belohnungen')]),
                    next.length ? el('div', 'rewards', next.map(rewardTile)) : el('p', 'hint', 'Alles, was es mit Leveln gibt, hast du schon!')]),
                el('div', 'stack', [el('h3', 'h3', [icon('trophy'), document.createTextNode('Nur für Helden')]),
                    special.length ? el('div', 'rewards', special.map(rewardTile)) : el('p', 'hint', 'Alle Sieg- und K.O.-Belohnungen gehören dir.'),
                    name.row]),
            ]));
        const recent = this.home?.history?.slice(0, 5);
        if (recent?.length) {
            body.append(el('h3', 'h3', [icon('clock'), 'Letzte Partien']), el('ul', 'history', recent.map(h => el('li', null, [
                el('b', null, h.worldName), el('span', 'xp', '+' + (h.xpGained ?? 0) + ' XP'),
                h.status === 'Aborted' ? 'Abgebrochen' : h.placement === 1 ? 'Sieg' : h.placement + '. Platz',
            ]))));
        }
        const b = button('Speichern', { className: 'btn primary', iconName: 'save' });
        b.onclick = () => busy(b, () => save(() => (session.mode === 'online' ? api.account('PUT', '/account', { displayName: name.input.value }) : api.put('/profile', { displayName: name.input.value, teamName: profile.teamName, teamColor: profile.teamColor })), 'Gespeichert.'));
        foot.append(el('span', 'sub', 'Siege, K.O. und Schaden bringen zusätzliche XP.'), el('span', 'spacer'), b);
    }

    /** The wardrobe: fur, hat, face and frame; a turning 3D bunny shows the choice, locked things say how to get them. */
    wardrobe(profile, body, foot) {
        const color = profile.teamColor;
        const saved = lookOf(profile);
        const draft = { fur: saved.fur, outfit: saved.outfit, face: saved.face, frame: saved.frame };
        const kinds = profile.wardrobe ?? [];
        let kind = kinds[0]?.kind ?? 'fur';

        const stage = el('div', 'wardrobe-stage');
        this.disposePreview();
        try {
            this.preview = new BunnyPreview(stage);
            this.preview.setLook({ ...draft, color });
        } catch {
            this.preview = null;
        }
        const big = portrait({ ...draft, color }, { size: 96 });
        const caption = el('div', 'wardrobe-caption');
        const kindRow = el('div', 'tabs small');
        const grid = el('div', 'wardrobe-grid');
        const count = el('span', 'muted');
        const saveButton = button('Anziehen', { className: 'btn primary', iconName: 'save' });

        let saving = false;
        const dirty = () => ['fur', 'outfit', 'face', 'frame'].some(k => draft[k] !== saved[k]);
        const nameOf = (k, key) => kinds.find(x => x.kind === k)?.items.find(i => i.key === key)?.name ?? key;
        const selectedItems = () => kinds.map(k => k.items.find(i => i.key === draft[k.kind]));
        const refresh = (cheer = false) => {
            updatePortrait(big, { ...draft, color });
            this.preview?.setLook({ ...draft, color });
            if (cheer) this.preview?.play?.('cheer');
            caption.replaceChildren(el('b', null, `${nameOf('fur', draft.fur)} · ${nameOf('outfit', draft.outfit)}`),
                el('small', null, [nameOf('face', draft.face), `Rahmen ${nameOf('frame', draft.frame)}`].filter(name => name !== 'Nichts').join(' · ')));
            const locked = selectedItems().find(item => item && !item.unlocked);
            if (locked) caption.append(el('small', 'try-on', `${locked.name} · ${locked.requirement}`));
            saveButton.disabled = saving || !dirty() || !!locked;
            saveButton.querySelector('span').textContent = locked ? 'Nur Vorschau' : 'Anziehen';
        };
        const render = () => {
            const group = kinds.find(k => k.kind === kind);
            grid.replaceChildren();
            if (!group) return;
            count.textContent = `${group.items.filter(i => i.unlocked).length} / ${group.items.length} freigeschaltet`;
            for (const item of group.items) {
                const on = draft[kind] === item.key;
                const tile = el('button', `witem${on ? ' is-on' : ''}${item.unlocked ? '' : ' is-locked'}${item.wild ? ' is-wild' : ''}`, [
                    portrait({ ...draft, [kind]: item.key, color }, { size: 64 }),
                    el('b', null, item.name),
                    item.unlocked ? null : el('small', 'req', [icon('lock'), el('span', null, item.requirement)]),
                ]);
                if (item.wild) tile.append(el('span', 'flame', '🔥'));
                tile.type = 'button';
                tile.title = item.unlocked ? item.name : `${item.name} – gesperrt: ${item.requirement}`;
                tile.onclick = () => {
                    draft[kind] = item.key;
                    render();
                    refresh(true);
                };
                grid.append(tile);
            }
        };
        for (const k of kinds) {
            const c = el('button', `chip${k.kind === kind ? ' is-on' : ''}`, k.name);
            c.type = 'button';
            c.onclick = () => {
                kind = k.kind;
                for (const x of kindRow.children) x.classList.toggle('is-on', x === c);
                render();
            };
            kindRow.append(c);
        }
        const shuffle = button('Zufall', { className: 'btn small', iconName: 'refresh', title: 'Ein zufälliger Look aus deinen Sachen' });
        shuffle.onclick = () => {
            for (const k of kinds) {
                const free = k.items.filter(i => i.unlocked);
                if (free.length) draft[k.kind] = free[Math.floor(Math.random() * free.length)].key;
            }
            render();
            refresh(true);
        };
        saveButton.onclick = async () => {
            const look = { ...draft };
            saving = saveButton.disabled = true;
            try {
                await api.put('/profile/look', look);
                Object.assign(saved, look);
                await api.refreshSession();
                if (stage.isConnected && !dirty()) this.preview?.play?.('dance');
                toast('Dein neues Outfit ist gespeichert.', 'success');
            } catch (error) {
                showError(error);
            } finally {
                saving = false;
                if (stage.isConnected) refresh();
            }
        };

        body.append(el('div', 'wardrobe', [
            el('div', 'wardrobe-left', [stage, el('div', 'row wardrobe-me', [big, caption])]),
            el('div', 'wardrobe-right', [el('div', 'row', [kindRow, el('span', 'spacer'), count]), grid]),
        ]));
        foot.append(el('span', 'sub', 'Probiere alle Looks an. Freigeschaltete Teile kannst du anziehen.'), el('span', 'spacer'), shuffle, saveButton);
        render();
        refresh();
    }

    // ------------------------------------------------------------ guide & about

    showGuide() {
        const keys = el('ul', 'keys');
        const k = (...parts) => {
            const li = el('li');
            for (const p of parts) li.append(typeof p === 'string' && p.startsWith('[') ? el('kbd', null, p.slice(1, -1)) : document.createTextNode(p));
            keys.append(li);
        };
        k('[W]', '[A]', '[S]', '[D]', ' oder der Stick links bewegen deinen Hasen, solange er Ausdauer hat.');
        k('Zieh das Bild, um dich zu drehen. Mit ', '[↑]', '[↓]', ' oder den Pfeilen am Winkel änderst du die Flugbahn.');
        k('Die Punkte zeigen den Flug bei der angezeigten Kraft. Das Fadenkreuz markiert den Einschlag. Rot steht für einen Treffer. Bei Blau geht der Schuss ins Leere.');
        k('Halte ', '[Leertaste]', ' oder die Feuertaste und lass an der weißen Marke los. Bei voller Kraft geht der Schuss automatisch los.');
        k('[1]', '–', '[9]', ' oder die Symbole unten wechseln die Waffe. Für Möhrenregen und Hasenloch tippst du auf die Karte und bestätigst das Ziel.');
        k('[Rechte Maustaste]', ' ziehen oder ', '[Shift]', ' halten zum feinen Zielen. Mit dem Mausrad zoomst du.');
        k('[Tab]', ' Zug beenden · ', '[Enter]', ' Chat · ', '[H]', ' Hilfe · ', '[V]', ' Vogelperspektive');
        k('Lauf zu den Kisten am Fallschirm. Holz bringt Munition, ein Herz bringt Leben und ein Stern bringt Extras. Waffenkisten können explodieren.');
        const weapons = [
            ['Projectile', 'Karottenwerfer', 'Fliegt weit, treibt im Wind und gräbt beim Aufschlag einen Krater.'],
            ['Grenade', 'Rübengranate', 'Springt über Hügel und explodiert nach ihrem Zünder. Der Wind ist ihr egal.'],
            ['Cluster', 'Kohlkopf-Splitter', 'Platzt beim Aufschlag und verteilt Kohlblätter mit Wumms.'],
            ['Hitscan', 'Löwenzahn-Flinte', 'Mehrere Samenkugeln geradeaus – ideal auf kurze Distanz.'],
            ['Airstrike', 'Möhrenregen', 'Ziel anklicken, und von oben regnet es Karotten. Die Kamera geht dafür in die Vogelperspektive.'],
            ['Projectile', 'Goldene Riesenmöhre', 'Nur aus Kisten: ein riesiger Krater in Gold.', 'Goldene Riesenmöhre'],
            ['Teleport', 'Hasenloch', 'Nur aus Kisten: Ziel anklicken – dein Hase buddelt sich ein und taucht dort wieder auf.'],
        ];
        const cards = el('div', 'guide', weapons.map(([kind, name, text, iconName]) => el('div', 'card', [el('h4', null, [weaponIcon(kind, iconName ?? ''), document.createTextNode(name)]), el('p', null, text)])));
        const rules = el('div', 'card', [
            el('h4', null, [icon('info'), document.createTextNode('So läuft eine Runde')]),
            el('p', null, 'Das letzte Team mit Hasen gewinnt. Nach jedem Schuss hast du drei Sekunden für den Rückzug. Wer ins Wasser, in die Schmelze, in den Abgrund oder ins All fällt, scheidet aus. In der Stadt ist die Straße tabu.'),
        ]);
        const panel = el('section', 'panel menu-panel wide', [
            this.head('Anleitung'),
            el('div', 'grid2', [el('div', 'stack', [rules,
                el('div', 'card', [
                    el('h4', null, [icon('compass'), 'Welttour']),
                    el('p', null, `Die Welttour führt dich in ${stageCount} Etappen vom Möhrchen-Atoll bis zur Raumstation Nova. Ein Sieg bringt einen Stern und öffnet die nächste Karte. Für den zweiten und dritten Stern zählt die Anzahl der Züge aller Teams.`),
                ]),
                el('h3', 'h3', [icon('gamepad'), document.createTextNode('Steuerung')]), el('div', 'card', keys)]),
                el('div', 'stack', [el('h3', 'h3', [icon('carrot'), document.createTextNode('Waffen')]), cards])]),
        ]);
        this.openPanel('guide', panel);
    }

    showAbout() {
        const mark = el('img');
        mark.src = 'img/logo/bunnywarfare-mark.svg';
        mark.alt = '';
        mark.width = 84;
        mark.height = 84;
        const dl = el('dl');
        for (const [k, v] of [['Version', session.version], ['Grafik', 'three.js (MIT)'], ['Echtzeit', 'ASP.NET Core SignalR'], ['Schriften', 'Lilita One, Nunito (SIL OFL)'], ['Idee', 'Rundenbasierte Artillerie mit Hasen']]) {
            dl.append(el('dt', null, k), el('dd', null, v));
        }
        const panel = el('section', 'panel menu-panel narrow about', [
            this.head('Über das Spiel'),
            el('div', 'row', [mark, el('div', null, [el('h3', 'h3', 'BunnyWarfare'), el('p', 'muted', 'Karotten werfen, Rüben rollen lassen und mit deinem Team die Dächer der Stadt erobern.')])]),
            dl,
        ]);
        this.openPanel('about', panel);
    }
}

