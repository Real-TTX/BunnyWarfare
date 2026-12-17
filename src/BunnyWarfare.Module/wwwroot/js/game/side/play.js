import { el, button, icon, segmented, copyText, toast } from '../ui.js';
import { preference } from '../audio.js';
import { speakerIcon } from '../icons.js';
import { MAPS, makeLand, Landscape } from './land.js';
import { OnlineGame } from './remote.js';
import { SideGame } from './game.js';
import { SideCast, paintItem } from './cast.js';
import { project } from './camera.js';
import { Controls } from './controls.js';
import { onlineResult } from './recap.js';

const colors = ['#fa564b', '#3999ff', '#23c890', '#cb77f8'];
const bots = ['Möhrenklau', 'Kohlköpfe', 'Rübenbande'];
const items = [
    ['carrot', 'Karotte', 'Fliegt im Bogen mit dem Wind.'],
    ['beet', 'Rübe', 'Hüpft über den Boden und platzt nach kurzer Zeit.'],
    ['cabbage', 'Kohlkopf', 'Verteilt beim Aufprall explosive Blätter.'],
    ['drill', 'Wurzelbohrer', 'Gräbt sich vor dem Platzen ins Gelände.'],
];
const previews = new Map();

export function mapShot(id) {
    if (!previews.has(id)) {
        const scene = new Landscape(makeLand(id));
        const canvas = el('canvas');
        canvas.width = 576;
        canvas.height = 324;
        const ctx = canvas.getContext('2d');
        ctx.scale(0.4, 0.4);
        scene.draw(ctx, 0, true);
        scene.water(ctx, 0, true);
        previews.set(id, canvas);
    }
    return previews.get(id);
}

export function classicSetup(menu, player, online = null) {
    const choices = menu.sideChoices ??= { map: 'meadow', count: 2, size: 2, seconds: 45, bots: [false, true, true, true] };
    const maps = el('div', 'side-maps');
    maps.setAttribute('role', 'group');
    maps.setAttribute('aria-label', 'Karte auswählen');
    const caption = el('p', 'side-caption');
    caption.setAttribute('aria-live', 'polite');
    const pick = map => {
        choices.map = map.id;
        for (const card of maps.children) card.setAttribute('aria-pressed', String(card.dataset.map === map.id));
        caption.textContent = map.description;
    };
    for (const map of MAPS) {
        const card = button(null, { className: 'side-map', onClick: () => pick(map) });
        card.dataset.map = map.id;
        card.title = map.description;
        card.append(mapShot(map.id), el('b', null, map.name), icon('check'));
        maps.append(card);
    }
    pick(MAPS.find(map => map.id === choices.map) ?? MAPS[0]);
    const players = el('div', 'side-players');
    function teams() {
        return colors.slice(0, choices.count).map((color, i) => ({
            color, bot: choices.bots[i],
            name: i === 0 ? player?.displayName || 'Spieler 1' : choices.bots[i] ? bots[i - 1] : 'Spieler ' + (i + 1),
        }));
    }
    function roster() {
        players.replaceChildren(...teams().map((team, i) => {
            const row = el('div', 'side-player', [icon('bunny'), el('b', null, team.name)]);
            row.style.setProperty('--team', team.color);
            if (!i) row.append(el('small', null, 'Du'));
            else {
                const toggle = button(team.bot ? 'Bot' : 'Mensch', {
                    className: 'side-toggle', iconName: team.bot ? 'monitor' : 'user',
                    onClick: () => {
                        choices.bots[i] = !choices.bots[i];
                        roster();
                        players.children[i].querySelector('button').focus({ preventScroll: true });
                    },
                });
                toggle.append(icon('refresh'));
                toggle.title = 'Team ' + (i + 1) + ' zwischen Bot und Mensch wechseln';
                row.append(toggle);
            }
            return row;
        }));
    }
    if (!online) roster();
    const option = (title, key, values) => {
        const control = segmented(values.map(value => ({ value, label: value + (key === 'seconds' ? ' s' : '') })),
            choices[key], value => {
                choices[key] = value;
                if (!online && key === 'count') roster();
            });
        control.element.setAttribute('aria-label', title);
        return el('div', 'side-option', [el('b', null, title), control.element]);
    };
    if (online) {
        choices.isPublic ??= false;
        const hint = el('p', 'side-caption');
        const privacy = value => {
            choices.isPublic = value;
            hint.textContent = value ? 'Die Partie erscheint in der öffentlichen Liste. Jeder kann mitspielen oder zuschauen.'
                : 'Nur wer deinen Einladungslink hat, kann mitspielen oder zuschauen.';
        };
        privacy(choices.isPublic);
        players.append(el('div', 'side-option', [
            el('b', null, 'Sichtbarkeit'),
            segmented([{ value: false, label: 'Privat' }, { value: true, label: 'Öffentlich' }], choices.isPublic, privacy).element,
        ]), hint);
    }
    const launch = () => {
        if (online) return online.create(choices);
        const options = { ...choices, teams: teams() };
        menu.classic = new Classic(menu, player, options);
    };
    const credit = el('div', 'side-credit', [
        icon(online ? 'sparkles' : 'gamepad'),
        online ? player?.isGuest ? 'Du sammelst XP als Gast. Für die Rangliste brauchst du ein Konto.'
            : 'Deine XP und dein Rang zählen für 2D und 3D gemeinsam.'
            : 'Lokal spielen ohne XP und Rangliste.',
    ]);
    const panel = el('section', 'panel classic-setup', [
        menu.head('Klassik 2D', { extra: online ? [el('span', 'side-local', [icon('globe'), 'Online'])]
            : [el('span', 'side-local', [icon('gamepad'), 'Lokal']),
                button('Online spielen', { className: 'btn green', iconName: 'globe', onClick: () => menu.showSideOnline() })] }),
        el('div', 'side-setup-body', [
            el('div', 'side-picker', [maps, caption]),
            el('div', 'side-settings', [
                el('div', 'side-options', [
                    option('Teams', 'count', [2, 3, 4]),
                    option('Hasen pro Team', 'size', [1, 2]),
                    option('Zeit pro Zug', 'seconds', [30, 45, 60]),
                    credit,
                ]),
                players,
            ]),
        ]),
        el('div', 'panel-foot', [
            el('span', 'sub', online ? 'Freunde und Bots fügst du in der Lobby hinzu.' : 'Tippe auf „Bot“, um gemeinsam an einem Gerät zu spielen.'),
            el('span', 'spacer'),
            button(online ? 'Lobby öffnen' : '2D-Spiel starten', { className: 'btn big primary', iconName: 'play', onClick: launch }),
        ]),
    ]);
    menu.openPanel('classic-setup', panel);
}

function itemIcon(kind) {
    const canvas = el('canvas');
    canvas.width = canvas.height = 96;
    paintItem(canvas.getContext('2d'), kind, 48, 48, 74, -0.75);
    return canvas;
}

export class Classic {
    constructor(menu, player, options) {
        this.menu = menu;
        this.player = player;
        this.initialLevel = player?.level;
        this.options = options;
        this.online = options.online;
        this.sound = menu.app.sound;
        this.root = el('section', 'classic-round');
        this.root.setAttribute('aria-label', 'Klassik 2D');
        this.canvas = el('canvas', 'side-canvas');
        this.canvas.setAttribute('aria-label', 'Spielfeld. Zum Zielen auf die Karte tippen.');
        this.ctx = this.canvas.getContext('2d', { alpha: false });
        this.shade = el('div', 'side-shade');
        this.shade.hidden = true;
        this.map = el('canvas', 'side-overview');
        this.map.width = 480;
        this.map.height = 140;
        this.map.title = 'Auf die Übersicht tippen, um die Kamera zu bewegen';
        this.head = this.header();
        this.bottom = this.toolbar();
        this.root.append(this.canvas, this.head, this.map, this.bottom, this.shade);
        if (this.online) {
            this.root.classList.add('side-network');
            this.wait = el('div', 'side-restore');
            this.wait.hidden = true;
            this.root.insertBefore(this.wait, this.shade);
            this.chat = this.online.chatPanel();
            this.chat.hidden = true;
            this.chat.querySelector('h3').append(button(null, { className: 'round-btn', title: 'Chat schließen', iconName: 'x', onClick: () => this.toggleChat() }));
            this.root.append(this.chat);
        }
        menu.openPanel('classic', this.root);
        this.controls = new Controls(this);
        this.sound.inMatch = true;
        this.sound.mix();
        this.steady = document.documentElement.classList.contains('reduce-motion');
        this.score = options.teams.map(() => 0);
        this.world = el('canvas');
        // Use the display density for text and crosshairs, cap the offscreen
        // canvas on phones where the entire landscape is drawn every frame.
        this.density = Math.min(2, window.devicePixelRatio || 1);
        this.scale = Math.min(this.controls.touch ? 1 : 1.5, preference('quality', 'high') === 'standard' ? 1 : window.devicePixelRatio || 1);
        this.world.width = Math.round(1440 * this.scale);
        this.world.height = Math.round(810 * this.scale);
        this.brush = this.world.getContext('2d', { alpha: false });
        this.brush.scale(this.scale, this.scale);
        this.resize = new ResizeObserver(() => { this.bounds = null; });
        for (const element of [this.canvas, this.head, this.map, this.bottom]) this.resize.observe(element);
        this.reset();
        this.tick = now => {
            const dt = Math.min(0.08, (now - this.last) / 1000);
            this.last = now;
            this.frame(dt);
            this.raf = requestAnimationFrame(this.tick);
        };
        this.last = performance.now();
        this.raf = requestAnimationFrame(this.tick);
    }

    reset() {
        this.controls.clear();
        const land = makeLand(this.options.map);
        this.landscape = new Landscape(land);
        this.game = this.online ? new OnlineGame(land, this.options, this.online) : new SideGame({ land, teams: this.options.teams.map(t => ({ ...t })), size: this.options.size,
            seconds: this.options.seconds, seed: Math.floor(Math.random() * 0x7fffffff) });
        this.cast = new SideCast(this.game, this.player ?? {});
        this.clock = this.shake = this.endTime = 0;
        this.portrait = this.canvas.clientWidth < this.canvas.clientHeight;
        this.setZoom(this.portrait);
        this.resultShown = false;
        this.turn = null;
        this.resume();
        this.teamBox.replaceChildren(...this.game.teams.map(team => {
            const row = el('div', 'side-health', [
                icon('bunny'), el('div', null, [el('b', null, team.name), el('div', 'side-bar', el('i'))]), el('strong'),
            ]);
            row.style.setProperty('--team', team.color);
            return row;
        }));
        this.frame(0);
    }

    header() {
        this.teamBox = el('div', 'side-healths');
        this.turnName = el('b');
        this.turnInfo = el('small');
        this.timer = el('strong', 'side-clock');
        this.wind = el('div', 'side-wind', [icon('arrow-right'), el('b')]);
        this.wind.title = this.options.map === 'station' ? 'Windstill · Halbe Schwerkraft' : 'Windrichtung und Stärke';
        const clock = el('div', 'side-turn', [
            this.timer, el('div', 'side-turn-name', [this.turnName, this.turnInfo]), this.wind,
        ]);
        this.turnName.setAttribute('aria-live', 'polite');
        const tool = (name, image, onClick) => button(null, { title: name, iconName: image, onClick, className: 'side-tool' });
        this.zoomButton = tool('Ansicht wechseln (V)', 'eye', () => this.toggleZoom());
        const sound = button(null, { className: 'side-tool sound-btn', title: 'Ton', onClick: () => this.sound.toggle() });
        sound.append(speakerIcon());
        if (this.online) this.chatButton = tool('Chat (Enter)', 'message-square', () => this.toggleChat());
        return el('header', 'side-head', [
            this.teamBox, clock, el('div', 'side-tools', [
                this.zoomButton, sound, this.chatButton,
                tool('Hilfe (H)', 'help-circle', () => this.overlay('help')),
                tool(this.online ? 'Spielmenü (Esc)' : 'Pause (Esc)', 'pause', () => this.overlay('pause')),
            ]),
        ]);
    }

    toggleChat() {
        this.controls.clear();
        this.chat.hidden = !this.chat.hidden;
        this.chatButton.classList.remove('unread');
        if (this.chat.hidden) this.root.focus({ preventScroll: true });
        else {
            this.updateChat();
            this.chat.querySelector('input').focus({ preventScroll: true });
        }
    }

    updateChat() {
        if (this.chat.hidden) this.chatButton.classList.add('unread');
        else this.chat.update(this.online.messages);
    }

    updateRoster(room) {
        this.score = room.teams.map(t => t.wins);
        this.game.mine = room.teams.findIndex(t => !t.substitute && t.playerId === this.player.id);
        room.teams.forEach((team, i) => {
            const row = this.teamBox.children[i];
            Object.assign(this.game.teams[i], team);
            row.classList.toggle('away', !team.connected && !team.substitute);
            row.querySelector('b').textContent = team.name + (team.substitute ? ' · Bot' : '');
            row.title = team.substitute ? 'Ein Bot spielt für ' + team.name :
                team.surrendered ? 'Aufgegeben' : team.connected ? team.name : 'Verbindung unterbrochen';
        });
        this.updateWaiting(room);
        if (this.resultShown) this.overlay('result');
    }

    // This is a server-side pause after restoring a saved round, independent of
    // the local menu. The host can wait, come back later or continue with bots.
    updateWaiting(room) {
        const wasWaiting = !this.wait.hidden;
        this.wait.hidden = !room.paused;
        this.root.classList.toggle('side-restoring', !!room.paused);
        if (!room.paused) {
            this.wait.replaceChildren();
            this.continueButton = null;
            if (wasWaiting && this.paused && !this.resultShown) this.resume();
            return;
        }
        this.controls.clear();
        const host = room.hostId === this.player.id;
        const missing = room.teams.filter(t => !t.bot && !t.connected && !t.surrendered && !t.substitute &&
            this.game.teams[t.index]?.hp > 0);
        const status = el('div', 'side-restore-status', [
            el('h3', null, [icon('save'), 'Spielstand geladen']),
            el('p', null, missing.length ? 'Wir warten auf ' + missing.map(t => t.name).join(', ') + '.' :
                'Sobald alle wieder da sind, geht es weiter.'),
            el('small', null, 'Ihr könnt der gespeicherten Partie bis zu 24 Stunden lang wieder beitreten.'),
        ]);
        status.setAttribute('role', 'status');
        const later = button('Später zurückkehren', { className: 'btn', iconName: 'back',
            onClick: () => this.online.room?.paused && this.online.exit() });
        this.continueButton = host ? button('Mit Bots fortsetzen', {
            className: 'btn primary', iconName: 'play',
            onClick: async () => {
                if (!this.online.room.paused || this.resuming) return;
                this.resuming = true;
                try { await this.online.call('Resume'); }
                finally { this.resuming = false; }
            },
        }) : null;
        this.wait.replaceChildren(status, el('div', 'side-actions', [later, this.continueButton]));
        if (host) this.wait.append(el('small', null, 'Beim Fortsetzen übernehmen Bots die fehlenden Teams. Für abwesende Spieler zählt die Partie als Niederlage.'));
        this.updateCountdown();
    }

    updateCountdown() {
        if (!this.continueButton) return;
        const until = this.online.room.resumeAt;
        const seconds = until ? Math.max(0, Math.ceil((Date.parse(until) - Date.now()) / 1000)) : 0;
        const label = seconds ? 'Mit Bots fortsetzen (' + seconds + ' s)' : 'Mit Bots fortsetzen';
        const caption = this.continueButton.lastChild;
        if (caption.textContent !== label) caption.textContent = label;
        this.continueButton.disabled = !until || seconds > 0 || !this.online.ready || this.online.pending ||
            this.online.rejoining || !!this.resuming;
    }

    toolbar() {
        this.itemButtons = items.map(([kind, name, text], i) => {
            const b = button(null, { className: 'side-item', title: name + ' (' + (i + 1) + ') · ' + text, onClick: () => this.game.select(kind) });
            b.append(itemIcon(kind), el('small', null, i + 1));
            return b;
        });
        this.itemName = el('b');
        this.angle = el('span');
        this.power = el('strong');
        this.fill = el('i');
        this.stamina = el('i');
        this.fire = button('Aufladen', { className: 'side-fire', iconName: 'crosshair', title: 'Zum Aufladen gedrückt halten und loslassen' });
        this.skip = button(null, { className: 'side-skip', title: 'Zug beenden (Tab)', iconName: 'chevron-right', onClick: () => this.game.skip() });
        this.tip = el('span');
        this.touchItem = el('b');
        const step = (action, name, image, text) => {
            const b = button(text, { title: name, className: 'side-key', iconName: image });
            b.dataset.action = action;
            return b;
        };
        const steps = el('div', 'side-steps', [
            step('left', 'Links laufen', 'chevron-left'), step('right', 'Rechts laufen', 'chevron-right'),
            step('jump', 'Springen (W)', 'arrow-up'),
        ]);
        const angle = el('div', 'side-angle', [
            step('lower', 'Winkel senken', 'chevron-down'), this.angle, step('higher', 'Winkel erhöhen', 'chevron-up'),
        ]);
        this.fire.dataset.action = 'charge';
        return el('div', 'side-bottom', [
            el('div', 'side-tips', [icon('route'), el('div', 'side-bar', this.stamina), this.touchItem, this.tip]),
            el('div', 'side-console', [
                steps, el('div', 'side-items', this.itemButtons),
                el('div', 'side-adjust', [this.itemName, angle]),
                el('div', 'side-power', [this.power, el('div', 'side-bar', this.fill)]),
                this.fire, this.skip,
            ]),
        ]);
    }

    overlay(type) {
        const game = this.game;
        if (game.phase === 'over') type = 'result';
        if (this.chat && !this.chat.hidden) this.toggleChat();
        this.controls.clear();
        this.paused = true;
        this.shade.hidden = false;
        this.shade.setAttribute('role', 'dialog');
        this.shade.setAttribute('aria-modal', 'true');
        const online = this.online;
        const leave = online ? button('Verlassen', { iconName: 'logout', onClick: () => {
            if (online.room.paused || game.phase === 'over' || !game.teams[game.mine]?.hp) online.exit();
            else this.overlay('leave');
        } }) : button('Hauptmenü', { iconName: 'home', onClick: () => this.menu.closePanel() });
        const setup = button('Neue Partie', { iconName: 'sliders', onClick: () => this.menu.showClassic() });
        const resume = button('Weiterspielen', { className: 'btn primary', iconName: 'play', onClick: () => this.resume() });
        const dialog = el('div', 'panel side-dialog');
        const headline = (label, glyph) => {
            this.shade.setAttribute('aria-label', label);
            dialog.append(el('h2', 'title', [icon(glyph), label]));
        };
        if (type === 'result') {
            if (!this.resultShown) {
                this.resultShown = true;
                if (!online && game.winner != null) this.score[game.winner]++;
                if (game.teams[game.winner]?.bot || (online && game.winner != null && game.mine !== game.winner)) this.sound.defeat();
                else if (game.winner != null) this.sound.victory();
            }
            headline(game.winner == null ? 'Unentschieden' : game.teams[game.winner].name + ' gewinnt!', 'trophy');
            dialog.append(el('p', 'side-caption', MAPS.find(m => m.id === this.options.map).name + ' · ' + game.turn + (game.turn === 1 ? ' Zug' : ' Züge')));
            const rematch = button('Revanche', { className: 'btn primary', iconName: 'refresh',
                onClick: () => online ? online.call('Rematch') : this.reset() });
            if (online) {
                rematch.disabled = !onlineResult(dialog, game, online.room, this.player, this.initialLevel);
            } else {
                const board = el('div', 'side-board');
                board.append(el('div', null, ['Team', el('span', null, 'Leben'), el('span', null, 'Siege')]));
                game.teams.forEach((team, i) => {
                    const row = el('div', i === game.winner ? 'best' : '', [
                        el('b', null, [icon('bunny'), team.name]), el('span', null, team.hp), el('span', null, this.score[i]),
                    ]);
                    row.style.setProperty('--team', team.color);
                    board.append(row);
                });
                dialog.append(board);
            }
            dialog.append(el('div', 'side-actions', [leave, !online && setup,
                online && online.room.hostId !== this.player.id ? el('span', 'muted', online.room.hostName + ' kann die Revanche starten.') : rematch]));
        } else if (type === 'switch') {
            const team = game.teams[game.active.team];
            headline(team.name + ' ist dran', 'gamepad');
            resume.querySelector('span').textContent = 'Zug starten';
            dialog.append(el('p', null, 'Gib die Steuerung weiter. Die Zeit läuft erst, wenn der neue Zug startet.'), resume);
        } else if (type === 'help') {
            headline('Klassik 2D', 'gamepad');
            const hazard = MAPS.find(m => m.id === this.options.map)?.hazard;
            const danger = hazard === 'lava' ? 'in die Lava' : hazard === 'street' ? 'auf die Straße' : hazard === 'space' ? 'ins All' : 'ins Wasser';
            const rule = hazard === 'space' ? 'Bei halber Schwerkraft und Windstille fliegen Geschosse weiter und du springst höher.' : 'Krater bleiben bestehen.';
            dialog.append(
                el('p', null, `Wer ${danger} fällt, scheidet aus. ${rule} Das letzte Team gewinnt.`),
                el('div', 'side-help', [
                    el('b', null, 'Laufen'), this.controls.touch ? 'Mit den Pfeilen links unten laufen und springen.' : 'A / D oder ← → · W zum Springen',
                    el('b', null, 'Zielen'), this.controls.touch ? 'Tippe auf ein Ziel. Mit den Pfeilen am Winkel justierst du nach.' : 'Ins Bild tippen oder ↑ ↓ drücken. Mit Umschalt fein einstellen.',
                    el('b', null, 'Aufladen'), this.controls.touch ? 'Halte „Aufladen“. Lass zum Feuern los oder zieh zum Abbrechen nach oben. Bei voller Kraft schießt du automatisch.' : 'Leertaste oder „Aufladen“ halten. Die Punkte zeigen die Flugbahn. Zum Schießen loslassen.',
                    el('b', null, 'Ansicht'), 'Mit zwei Fingern, dem Auge oder V zoomen. Ziehe die vergrößerte Karte oder die Übersicht.',
                    el('b', null, 'Menü'), this.controls.touch ? (online ? 'Das Pausensymbol öffnet das Menü. Die Uhr läuft weiter.' : 'Das Pausensymbol hält das Spiel an.') : online ? 'Esc öffnet das Menü. Die Uhr läuft weiter. Tab beendet den Zug.' : 'Esc zum Abbrechen oder Pausieren. Tab beendet den Zug.',
                ]),
                el('div', 'side-legend', items.map(([kind, name, text], i) => el('div', null, [
                    itemIcon(kind), el('span', null, [el('b', null, (i + 1) + ' · ' + name + ' '), text]),
                ]))), resume);
        } else if (online?.room.paused) {
            headline('Spielstand geladen', 'save');
            dialog.append(el('p', null, 'Die Uhr steht still. Du kannst im Menü „Klassik 2D“ später wieder einsteigen.'),
                el('div', 'side-actions', [button('Später zurückkehren', { iconName: 'back', onClick: () => online.room?.paused && online.exit() }), resume]));
        } else if (online && (type === 'leave' || type === 'surrender')) {
            const quit = type === 'leave';
            headline(quit ? 'Partie verlassen?' : 'Team aufgeben?', 'bunny');
            dialog.append(el('p', null, quit ? 'Dein Team scheidet aus und du verlässt die Partie.' :
                'Dein Team scheidet aus. Du kannst zuschauen und bei der Revanche wieder mitspielen.'),
                el('div', 'side-actions', [button(quit ? 'Jetzt verlassen' : 'Jetzt aufgeben', {
                    className: 'btn danger', onClick: () => {
                        if (quit) online.exit();
                        else {
                            online.call('Surrender');
                            this.resume();
                        }
                    },
                }), resume]));
        } else if (online) {
            const room = online.room;
            headline('Klassik 2D · Online', 'globe');
            dialog.append(el('p', null, 'Runde ' + room.round + ' · ' + room.spectators + ' Zuschauer · Die Zeit läuft weiter.'),
                el('div', 'side-actions', [leave,
                    game.teams[game.mine]?.hp > 0 && button('Aufgeben', { onClick: () => this.overlay('surrender') }), resume]),
                el('div', 'side-actions', [
                    button('Hilfe', { className: 'btn ghost', iconName: 'help-circle', onClick: () => this.overlay('help') }),
                    button('Einladungslink kopieren', { className: 'btn ghost', iconName: 'link', onClick: async () => {
                        const ok = await copyText(online.inviteUrl());
                        toast(ok ? 'Einladungslink kopiert.' : 'Kopiere den Link aus der Adresszeile.', ok ? 'success' : 'info');
                    } }),
                ]));
        } else {
            headline('Pause', 'pause');
            dialog.append(el('div', 'side-actions', [leave, setup, resume]),
                button('Steuerung & Hilfe', { className: 'btn ghost', iconName: 'help-circle', onClick: () => this.overlay('help') }));
        }
        if (type === 'pause' && !this.head.querySelector('.sound-btn').offsetWidth) {
            const label = () => this.sound.muted ? 'Ton einschalten' : 'Ton ausschalten';
            const sound = button(label(), { className: 'btn ghost', onClick: () => {
                this.sound.toggle();
                sound.firstChild.textContent = label();
            } });
            dialog.append(sound);
        }
        this.shade.replaceChildren(dialog);
        const focus = this.shade.querySelector('.primary') ?? this.shade.querySelector('button');
        focus?.focus({ preventScroll: true });
    }

    resume() {
        this.paused = false;
        this.shade.hidden = true;
        this.shade.replaceChildren();
        this.root.focus({ preventScroll: true });
    }

    toggleZoom() {
        this.setZoom(!this.zoom);
    }

    setZoom(zoom) {
        const fit = this.portrait ? Math.min(2.8, this.canvas.clientHeight / this.canvas.clientWidth * 1.37) : 1.65;
        this.magnify(zoom ? fit : 1);
        this.pan = null;
        this.focusX = null;
        this.focusY = null;
    }

    magnify(value) {
        this.factor = Math.max(1, Math.min(4, value));
        this.zoom = this.factor > 1;
        if (this.map.hidden !== !this.zoom || !this.zoomButton.hasAttribute('aria-pressed')) {
            this.map.hidden = !this.zoom;
            this.zoomButton.setAttribute('aria-pressed', String(this.zoom));
            this.bounds = null;
        }
    }

    field(h) {
        if (this.bounds) return this.bounds;
        const head = this.head.getBoundingClientRect();
        const top = Math.max(head.bottom, this.head.querySelector('.side-turn').getBoundingClientRect().bottom,
            this.map.getBoundingClientRect().bottom) + 6;
        const toolbar = this.bottom.getBoundingClientRect();
        return this.bounds = {
            left: head.left, top, width: head.width,
            height: Math.max(100, (toolbar.height ? toolbar.top : h) - top - 4),
        };
    }

    // Render at a consistent world resolution. A mobile screen can zoom to follow a bunny
    // or a flying item without changing the map coordinates passed to the simulation.
    draw(dt) {
        const { game, canvas, ctx } = this;
        const w = canvas.clientWidth, h = canvas.clientHeight;
        if (!w || !h) return;
        if (this.portrait !== (w < h)) {
            this.controls.clear();
            this.portrait = w < h;
            this.setZoom(this.portrait);
        }
        const width = Math.round(w * this.density), height = Math.round(h * this.density);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
            this.bounds = null;
        }
        const area = this.field(h);
        const focus = this.pan || game.shots[0] || game.active;
        const lerp = this.steady || this.controls.pointers.size ? 1 : 1 - Math.exp(-dt * 10);
        this.focusX = this.focusX == null ? focus.x : this.focusX + (focus.x - this.focusX) * lerp;
        this.focusY = this.focusY == null ? focus.y : this.focusY + (focus.y - this.focusY) * lerp;
        const shake = () => this.shake * (Math.random() - .5);
        const view = project(area, this.factor, { x: this.focusX, y: this.focusY });
        const x = view.x + shake(), y = view.y + shake(), scale = view.scale;
        this.view = { x, y, scale };
        const scene = this.brush;
        scene.save();
        this.landscape.draw(scene, this.clock, this.steady);
        this.cast.draw(scene, this.clock, dt, this.steady, Math.max(0, -x / scale), Math.min(1440, (w - x) / scale));
        this.landscape.water(scene, this.clock, this.steady);
        scene.restore();
        ctx.setTransform(this.density, 0, 0, this.density, 0, 0);
        // Continue the map's sky and water colours beyond the playfield.
        const world = this.world;
        const dw = 1440 * scale, dh = 810 * scale;
        if (x > 0) ctx.drawImage(world, 0, 0, 1, world.height, 0, y, x + 1, dh);
        if (x + dw < w) ctx.drawImage(world, world.width - 1, 0, 1, world.height, x + dw - 1, y, w - x - dw + 1, dh);
        const { sky, ocean } = this.landscape.palette;
        if (y > 0) {
            ctx.fillStyle = sky[0];
            ctx.fillRect(0, 0, w, y + 1);
        }
        if (y + dh < h) {
            ctx.fillStyle = ocean[3];
            ctx.fillRect(0, y + dh - 1, w, h - y - dh + 1);
        }
        ctx.drawImage(world, x, y, dw, dh);
        if (y > 0) {
            const fade = ctx.createLinearGradient(0, y, 0, y + dh * .11);
            fade.addColorStop(0, sky[0]);
            fade.addColorStop(1, sky[0] + '00');
            ctx.fillStyle = fade;
            ctx.fillRect(0, y - 1, w, dh * .12);
        }
        // A wide screen can extend beyond the edges of the arena. Shade the
        // stretched edge pixels so moving details do not streak into the bezel.
        if (x > 12 || x + dw < w - 12) {
            const margin = (outer, inner) => {
                const shade = ctx.createLinearGradient(outer, 0, inner, 0);
                shade.addColorStop(0, sky[0]);
                shade.addColorStop(.68, sky[0] + 'df');
                shade.addColorStop(1, sky[0] + '00');
                ctx.fillStyle = shade;
                ctx.fillRect(outer, 0, inner - outer, h);
            };
            if (x > 12) margin(0, x + 8);
            if (x + dw < w - 12) margin(w, x + dw - 8);
        }
        if (this.zoom && this.map.clientWidth) this.drawOverview(area);
    }

    drawOverview(area) {
        const c = this.map.getContext('2d');
        const { x, scale } = this.view;
        const left = (area.left - x) / scale / 3;
        const width = area.width / scale / 3;
        c.drawImage(this.world, 0, 285 * this.scale, this.world.width, 420 * this.scale, 0, 0, 480, 140);
        c.fillStyle = '#06173469';
        c.fillRect(0, 0, left, 140);
        c.fillRect(left + width, 0, 480 - left - width, 140);
        c.strokeStyle = '#fff';
        c.lineWidth = 4;
        c.strokeRect(left, 1, width, 138);
        for (const b of this.game.bunnies) {
            if (b.hp <= 0) continue;
            c.beginPath();
            c.arc(b.x / 3, Math.max(12, b.y / 3 - 107), 9, 0, 2 * Math.PI);
            c.fillStyle = this.game.teams[b.team].color;
            c.fill();
            c.strokeStyle = this.game.active === b ? '#ffeb71' : '#102343';
            c.stroke();
        }
    }

    frame(dt) {
        if (this.paused && !this.online) return;
        const game = this.game;
        this.clock += dt;
        this.shake *= Math.exp(-dt * 12);
        if (this.shake < 0.1) this.shake = 0;
        game.update(dt, this.controls.input());
        for (const e of game.events.splice(0)) {
            this.cast.event(e);
            if (e.type === 'jump') this.sound.tone(260, 0.23, 0.14, 'sine', 680);
            if (e.type === 'launch') {
                this.pan = null;
                this.sound.fire();
            }
            if (e.type === 'blast') {
                if (this.zoom && !game.shots.length) this.pan = e;
                if (!this.steady) this.shake = Math.max(this.shake, e.r / 7);
                this.sound.boom(e.r / 32);
            }
            if (e.type === 'splash') {
                if (game.inOrbit) this.sound.tone(830, .52, .16, 'triangle', 78);
                else this.sound.splash();
            }
            if (e.type === 'turn') {
                this.pan = null;
                this.controls.clear();
                if (game.turn > 1 && game.human) {
                    this.sound.ping();
                    if (!this.online && game.teams.filter(t => !t.bot && t.hp > 0).length > 1) this.overlay('switch');
                }
            }
        }
        this.draw(dt);
        this.refresh();
        if (game.phase === 'over') {
            this.endTime += dt;
            if (!this.resultShown && this.endTime > 0.85) this.overlay('result');
        }
    }

    refresh() {
        if (this.continueButton) this.updateCountdown();
        const g = this.game;
        const active = g.active;
        const team = g.teams[active.team];
        const percent = v => Math.round(v * 100) + '%';
        const label = (element, value) => {
            if (element.textContent !== String(value)) element.textContent = value;
        };
        if (this.turn !== g.turn) {
            this.turn = g.turn;
            const solo = this.online ? active.team === g.mine : g.teams.filter(t => !t.bot).length === 1;
            label(this.turnName, team.bot ? team.name : solo ? 'Dein Zug' : team.name);
            label(this.turnInfo, 'Zug ' + g.turn + ' · ' + active.name);
            this.timer.style.setProperty('--team', team.color);
            this.wind.firstChild.style.transform = g.wind < 0 ? 'rotate(180deg)' : 'none';
            this.wind.firstChild.style.visibility = g.wind ? 'visible' : 'hidden';
            label(this.wind.lastChild, g.inOrbit ? 'Windstill' : 'Wind ' + Math.abs(g.wind).toFixed(1).replace('.', ','));
        }
        label(this.timer, Math.ceil(g.remaining));
        this.timer.classList.toggle('low', g.remaining < 8);
        g.teams.forEach((t, i) => {
            const row = this.teamBox.children[i];
            row.classList.toggle('on', i === active.team);
            row.classList.toggle('out', !t.hp);
            const hp = row.lastChild;
            if (hp.textContent !== String(t.hp)) {
                hp.textContent = t.hp;
                row.querySelector('i').style.width = percent(t.hp / (this.options.size * 100));
            }
        });
        this.itemButtons.forEach((b, i) => {
            const on = items[i][0] === g.weapon;
            if (on) {
                label(this.itemName, items[i][1]);
                label(this.touchItem, items[i][1]);
            }
            if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
            b.disabled = !g.human || g.charging;
        });
        this.fire.disabled = this.skip.disabled = !g.human;
        this.root.classList.toggle('side-waiting', !g.human);
        this.root.classList.toggle('side-charging', g.charging);
        label(this.angle, Math.round(g.angle) + '°');
        label(this.power, percent(g.power));
        label(this.fire.lastChild, g.charging ? 'Loslassen' : 'Aufladen');
        this.fill.style.width = percent(g.power);
        this.stamina.style.width = percent(g.stamina);
        const touch = this.controls.touch;
        label(this.tip, g.phase !== 'aim' ? (g.phase === 'flight' ? 'Unterwegs!' : 'Zug endet …') :
            this.online && g.mine !== active.team ? (g.mine < 0 ? 'Zuschauen · ' : '') + team.name + ' ist am Zug' :
            team.bot ? 'Bot ist am Zug' : g.charging ? (touch ? 'Hochziehen zum Abbrechen' : 'Zum Schießen loslassen') :
                touch ? 'Auf Ziel tippen' : 'A D laufen  ·  W springen  ·  ↑ ↓ zielen  ·  Leertaste halten');
    }

    dispose() {
        cancelAnimationFrame(this.raf);
        this.resize.disconnect();
        this.controls.dispose();
        this.sound.inMatch = false;
    }
}
