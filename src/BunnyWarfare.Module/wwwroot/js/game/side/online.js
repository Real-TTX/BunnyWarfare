import { api, BASE, session } from '../api.js';
import { banner, button, el, toast } from '../ui.js';
import { Classic, classicSetup } from './play.js';
import { lobby, lobbyChat, roomBrowser } from './lobby.js';

function route(token) {
    const url = new URL(location.href);
    if (token) url.searchParams.set('classic', token);
    else url.searchParams.delete('classic');
    history.replaceState(history.state, '', url);
}

export function startOnline(menu, token = 'online') {
    if (session.mode !== 'online') return menu.showServers();
    if (!session.signedIn) {
        route(token);
        menu.showAuth('classic');
        return;
    }
    const controller = menu.sideOnline = new SideOnline(menu);
    controller.connect(token);
}

export function onlineSignIn(menu) {
    const invitation = new URLSearchParams(location.search).get('classic') !== 'online';
    return el('section', 'panel narrow sign-in', [
        menu.head(invitation ? '2D-Einladung' : 'Klassik 2D', { back: false }),
        el('p', 'lead', invitation ? 'Melde dich an, um der Partie beizutreten.' : 'Spiele online mit Freunden und anderen Teams.'),
        el('div', 'stack', [
            session.guests && button('Als Gast spielen', { className: 'btn primary big', iconName: 'play', onClick: () => menu.showAuth('guest') }),
            button('Anmelden', { iconName: 'login', onClick: () => menu.showAuth('login') }),
            session.canRegister && button('Konto erstellen', { iconName: 'user', onClick: () => menu.showAuth('register') }),
            button('Zurück', { className: 'btn ghost', iconName: 'back', onClick: () => menu.showAuth() }),
        ]),
    ]);
}

export function backToAuth(menu) {
    if (menu.authMode === 'classic') route(null);
    menu.showAuth(new URLSearchParams(location.search).has('classic') ? 'classic' : null);
}

class SideOnline {
    constructor(menu) {
        this.menu = menu;
        this.player = session.player;
        this.rooms = [];
        this.messages = [];
        this.transport = api.sideTransport();
        this.transport.on('Room', room => {
            if (this.ready && !this.rejoining && room.token === this.room?.token) this.update(room);
        });
        this.transport.on('Frame', frame => {
            if (!this.rejoining) this.frame(frame);
        });
        this.transport.on('Closed', reason => {
            if (this.closed) return;
            toast(reason);
            this.browse();
        });
        this.transport.on('Chat', message => {
            if (message.token !== this.room?.token) return;
            this.messages.push(message);
            if (this.messages.length > 60) this.messages.shift();
            this.panel?.updateChat?.(this.messages);
            this.menu.classic?.updateChat();
        });
        this.transport.onClose(() => {
            if (!this.closed) this.failure(this.room?.token);
        });
    }

    async connect(token = 'online') {
        this.menu.openPanel('side-connect', el('section', 'panel narrow', [
            this.menu.head('Klassik 2D'), el('p', 'lead', 'Verbinde mit dem Spielserver …'),
        ]));
        try {
            await this.transport.start();
        } catch {
            if (!this.closed) this.failure(token);
            return;
        }
        if (this.closed) return this.transport.stop();
        this.transport.connection.onreconnecting(() => {
            if (this.closed) return;
            this.ready = false;
            this.menu.classic?.controls.clear();
            banner('Verbindung verloren. Stelle die Verbindung wieder her …');
        });
        this.transport.connection.onreconnected(async () => {
            if (this.closed) return;
            banner(null);
            this.ready = true;
            if (this.room) {
                // Frame sequence numbers restart when the server reloads a save.
                // Rebuild from the complete Join snapshot, including the terrain edits.
                this.rejoining = true;
                try { await this.join(this.room.token); }
                finally { this.rejoining = false; }
            }
            else if (this.menu.panel === 'side-connect') this.browse();
            else await this.refresh();
        });
        this.ready = true;
        if (token && token !== 'online') await this.join(token);
        else this.browse();
    }

    failure(token) {
        this.ready = false;
        banner(null);
        this.menu.openPanel('side-retry', el('section', 'panel narrow', [
            this.menu.head('Klassik 2D'),
            el('p', 'lead', 'Keine Verbindung zum Spielserver. Bei einem Abbruch bleibt dein Platz eine Minute frei. Nach einem Serverneustart findest du gespeicherte Partien unter „Deine Partien“.'),
            button('Erneut verbinden', { className: 'btn primary', iconName: 'refresh', onClick: () => this.connect(token) }),
        ]));
    }

    async call(method, ...args) {
        if (!this.ready || this.closed) return;
        try {
            return await this.transport.invoke(method, ...args);
        } catch (e) {
            if (!this.closed && this.transport.connected) {
                toast(e.message.split('HubException: ')[1] || 'Aktion fehlgeschlagen. Bitte versuche es erneut.');
            }
        }
    }

    browse() {
        if (this.closed) return;
        route(null);
        this.room = null;
        this.messages = [];
        this.rooms = [];
        this.panel = roomBrowser(this);
        this.menu.openPanel('side-browser', this.panel);
        this.refresh();
        this.menu.refreshTimer = setInterval(() => this.refresh(), 5000);
    }

    async refresh() {
        if (this.menu.panel !== 'side-browser') return;
        const rooms = await this.call('ListRooms');
        if (rooms && !this.closed) this.panel?.updateList?.(this.rooms = rooms);
    }

    setup() {
        this.panel = null;
        classicSetup(this.menu, this.player, this);
    }

    join(token) { return this.enter('Join', token); }

    create({ map, count, size, seconds, isPublic }) {
        return this.enter('Create', map, count, size, seconds, isPublic);
    }

    async enter(method, ...args) {
        if (this.pending || this.closed) return;
        this.pending = true;
        const room = await this.call(method, ...args);
        this.pending = false;
        if (this.closed || !this.ready) return;
        if (!room) {
            if (method === 'Join') this.browse();
            return;
        }
        if (this.rejoining) this.menu.stopClassic();
        route(room.token);
        this.update(room);
    }

    update(room) {
        if (this.closed) return;
        this.room = room;
        if (room.rewarded && !room.settling) this.refreshProgress(room);
        if (room.status === 'lobby') {
            if (this.menu.panel === 'side-lobby') this.panel.updateRoom(room);
            else {
                this.panel = lobby(this);
                this.menu.openPanel('side-lobby', this.panel);
            }
            return;
        }
        if (room.frame) this.frame(room.frame);
        const round = this.menu.classic;
        if (round?.options.round === room.round) round.updateRoster(room);
        else {
            // The first complete frame follows the start notification.
            clearTimeout(this.waitFrame);
            this.waitFrame = setTimeout(() => this.sync(), 700);
        }
    }

    frame(frame) {
        if (!this.ready || frame.token !== this.room?.token || frame.round !== this.room.round) return;
        if (this.menu.classic?.game.round === frame.round) {
            this.menu.classic.game.receive(frame);
        } else if (frame.state.fromCut === 0) {
            clearTimeout(this.waitFrame);
            this.panel = null;
            this.menu.classic = new Classic(this.menu, this.player, { ...this.room, frame, online: this });
            this.menu.classic.updateRoster(this.room);
        } else this.sync();
    }

    // Keep the signed-in player object stable while the profile refresh is in flight.
    // The title screen also reloads /home with the latest statistics and history on exit.
    async refreshProgress(room) {
        const key = room.token + '/' + room.round;
        const mine = room.teams.find(t => t.playerId === this.player.id);
        if (!mine || this.rewardKey === key) return;
        this.rewardKey = key;
        try {
            const profile = await api.get('/profile');
            if (this.rewardKey === key && session.player === this.player) {
                this.player.level = profile.level;
                this.player.xp = profile.xp;
            }
        } catch {
            if (this.rewardKey === key) this.rewardKey = null;
        }
    }

    async sync() {
        if (this.syncing || !this.room || this.closed || !this.ready || this.rejoining) return;
        const before = this.room;
        this.syncing = true;
        const room = await this.call('Sync');
        this.syncing = false;
        if (room && this.ready && !this.rejoining && before === this.room &&
            room.token === before.token && room.round >= before.round) this.update(room);
    }

    chat(text) { return this.call('Chat', text); }
    chatPanel() { return lobbyChat(this, 'Spielchat'); }
    input(...args) {
        if (this.ready && !this.pending && !this.rejoining && this.room?.status === 'running' && !this.room.paused) {
            this.transport.send('Input', ...args);
        }
    }

    inviteUrl() {
        const url = new URL(BASE, api.isApp ? session.server : location.origin);
        url.searchParams.set('classic', this.room.token);
        return url.href;
    }

    async exit() {
        if (this.pending) return;
        if (this.menu.panel === 'classic-setup') return this.browse();
        if (!this.room || !this.ready) return this.menu.closePanel();
        if (this.room.rewarded) this.refreshProgress(this.room);
        this.pending = true;
        try {
            // A paused save can be revisited without forfeiting the team.
            await this.transport.invoke(this.room.paused ? 'Defer' : 'Leave');
        } catch {
            if (!this.closed) toast('Die Partie konnte nicht verlassen werden. Bitte versuche es erneut.');
            return;
        } finally {
            this.pending = false;
        }
        this.browse();
    }

    dispose() {
        this.closed = true;
        this.ready = false;
        clearTimeout(this.waitFrame);
        banner(null);
        route(null);
        this.transport.stop();
    }
}
