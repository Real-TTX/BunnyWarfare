// Online classic mode. These panels consume snapshots from the connection controller.
// They never own a hub, timer or game loop.
import { el, button, icon, copyText, toast } from '../ui.js';
import { portrait } from '../avatars.js';
import { MAPS } from './land.js';
import { mapShot } from './play.js';

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function inviteToken(value) {
    const input = value.trim();
    if (guid.test(input)) return input.toLowerCase();
    try {
        const token = new URL(input, document.baseURI).searchParams.get('classic');
        if (guid.test(token)) return token.toLowerCase();
    } catch { /* malformed invitation */ }
    return null;
}

function heading(title, back, ...extra) {
    return el('div', 'panel-head', [
        button(null, { className: 'round-btn', title: 'Zurück (Esc)', iconName: 'back', onClick: back }),
        el('h2', 'title', title), el('span', 'spacer'), ...extra,
    ]);
}

function inputField(label) {
    const input = el('input', 'field');
    input.type = 'text';
    input.autocomplete = 'off';
    input.placeholder = label;
    input.setAttribute('aria-label', label);
    return input;
}

function badge(text, symbol, state = '') {
    return el('span', 'sr-badge ' + state, [icon(symbol), text]);
}

function mapName(room) {
    return MAPS.find(m => m.id === room.map)?.name ?? room.map;
}

// mapShot belongs to the setup picker. The same map may appear on several cards.
function picture(map, width) {
    const source = mapShot(map);
    const canvas = el('canvas');
    canvas.width = width;
    canvas.height = Math.round(width * source.height / source.width);
    canvas.setAttribute('aria-hidden', 'true');
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
}

function details(room) {
    return el('div', 'sr-details', [
        el('span', null, [icon('users'), room.teams.length + '/' + room.count + ' Teams']),
        el('span', null, [icon('bunny'), room.size === 1 ? '1 Hase' : room.size + ' Hasen']),
        el('span', null, [icon('clock'), room.seconds + ' s']),
    ]);
}

function member(team, id) {
    return !team.bot && !team.substitute && team.playerId != null && team.playerId === id;
}

function isMine(room, controller) {
    return room.teams.some(team => !team.surrendered && member(team, controller.player?.id));
}

function roomCard(controller, room) {
    const playing = room.status === 'running';
    const own = isMine(room, controller);
    const full = room.teams.length >= room.count;
    const watch = !own && (playing || full);
    const status = room.paused ? badge('Pausiert', 'pause', 'wait') : playing ? badge('Läuft', 'activity', 'live') :
        full ? badge('Voll', 'users') : badge('Offen', 'login', 'ready');
    const open = button(own ? (playing ? 'Fortsetzen' : 'Zur Lobby') : watch ? 'Zuschauen' : 'Beitreten', {
        className: own ? 'btn primary' : watch ? 'btn' : 'btn green',
        iconName: watch ? 'eye' : 'play',
        onClick: () => controller.join(room.token),
    });
    const name = el('b', null, room.hostName);
    name.title = room.hostName;
    return el('article', 'sr-room' + (own ? ' mine' : ''), [
        picture(room.map, 256),
        el('div', 'sr-summary', [
            el('div', 'sr-heading', [el('h3', null, mapName(room)), status, !room.isPublic && badge('Privat', 'lock')]),
            el('div', 'sr-host', [icon('user'), name]),
            details(room),
            own && room.saved && el('small', 'sr-saved', [icon('save'), room.paused
                ? 'Spielstand bis zu 24 Stunden verfügbar'
                : 'Spielstand gespeichert']),
        ]),
        open,
    ]);
}

function emptyBrowser() {
    return el('div', 'sr-empty', [
        picture('meadow', 576),
        el('div', null, [
            el('h3', null, 'Noch keine öffentliche Partie'),
            el('p', null, 'Eröffne eine Lobby oder tritt mit einer Einladung bei.'),
        ]),
    ]);
}

export function roomBrowser(controller) {
    const add = button('Lobby erstellen', { className: 'btn primary', iconName: 'plus', onClick: () => controller.setup() });
    const refresh = button(null, {
        className: 'round-btn', title: 'Aktualisieren', iconName: 'refresh',
        onClick: async () => {
            refresh.disabled = true;
            try { await controller.refresh(); }
            finally { refresh.disabled = false; }
        },
    });
    const list = el('div', 'sr-list');
    const count = el('span', 'sr-total');
    count.setAttribute('aria-live', 'polite');

    const input = inputField('Einladungslink oder Code');
    input.placeholder = 'Link oder Code';
    input.spellcheck = false;
    input.autocapitalize = 'none';
    input.enterKeyHint = 'go';
    const enter = button('Beitreten', { type: 'submit', iconName: 'arrow-right' });
    const form = el('form', 'sr-join', [icon('link'), input, enter]);
    form.onsubmit = e => {
        e.preventDefault();
        const token = inviteToken(input.value);
        if (!token) {
            input.focus();
            toast('Bitte füge einen gültigen 2D-Einladungslink oder Raumcode ein.');
            return;
        }
        controller.join(token);
    };
    const title = el('h3', null, 'Öffentliche Partien');
    const panel = el('section', 'panel sr-browser', [
        heading('Klassik 2D', () => controller.exit(), badge('Online', 'globe', 'ready'), add),
        el('div', 'sr-row', [title, count, el('span', 'spacer'), refresh]),
        list, form,
    ]);

    let previous;
    panel.updateList = (rooms = controller.rooms) => {
        const visible = (rooms ?? []).filter(r => (r.status === 'lobby' || r.status === 'running') &&
            (isMine(r, controller) || (r.isPublic && !r.paused)));
        const priority = r => isMine(r, controller) ? (r.paused ? 0 : 1) : r.status === 'lobby' ? 2 : 3;
        visible.sort((a, b) => priority(a) - priority(b));
        // Keep focus and the user's scroll position across background refreshes.
        const key = JSON.stringify(visible.map(r => [r.token, r.map, r.status, r.hostName, r.size,
            r.count, r.seconds, r.teams.length, isMine(r, controller), r.isPublic, r.saved, r.paused]));
        if (previous === key) return;
        previous = key;
        const mine = visible.filter(r => isMine(r, controller)).length;
        title.textContent = mine ? 'Deine Partien' : 'Öffentliche Partien';
        count.textContent = mine || visible.length;
        const oldScroll = list.scrollTop;
        const focused = document.activeElement?.closest('.sr-room')?.dataset.room;
        const cards = visible.map(room => {
            const card = roomCard(controller, room);
            card.dataset.room = room.token;
            return card;
        });
        const content = [...cards];
        if (mine && mine < cards.length) content.splice(mine, 0, el('h3', 'sr-group', [
            'Öffentliche Partien', el('span', 'sr-total', cards.length - mine),
        ]));
        list.replaceChildren(...(content.length ? content : [emptyBrowser()]));
        list.scrollTop = oldScroll;
        if (focused) cards.find(c => c.dataset.room === focused)?.querySelector('button').focus({ preventScroll: true });
    };
    panel.updateList();
    return panel;
}

function invitation(controller) {
    const input = inputField('Einladungslink');
    input.value = controller.inviteUrl();
    input.readOnly = true;
    input.onclick = () => input.select();
    const copy = button('Kopieren', {
        iconName: 'copy',
        onClick: async () => {
            if (await copyText(input.value)) toast('Einladungslink kopiert.', 'success');
            else {
                input.focus();
                input.select();
                toast('Markierten Link bitte manuell kopieren.', 'info');
            }
        },
    });
    // Keep the link selectable even when the phone offers a native share sheet.
    const share = navigator.share && matchMedia('(any-pointer: coarse)').matches && button('Teilen', {
        className: 'btn green',
        title: 'Einladungslink teilen',
        onClick: async () => {
            try { await navigator.share({ title: 'BunnyWarfare · Klassik 2D', url: input.value }); }
            catch (error) {
                if (error.name !== 'AbortError') toast('Teilen nicht möglich. Kopiere den Link.', 'info');
            }
        },
    });
    return el('div', 'sr-invite', [icon('link'), input, copy, share]);
}

export function lobbyChat(controller, title = 'Lobby-Chat') {
    const log = el('div', 'sr-log');
    log.setAttribute('role', 'log');
    log.setAttribute('aria-label', 'Chatverlauf');
    log.tabIndex = 0;
    const input = inputField('Nachricht schreiben');
    input.maxLength = 240;
    input.enterKeyHint = 'send';
    const send = button(null, { type: 'submit', className: 'btn', title: 'Senden', iconName: 'arrow-right' });
    const form = el('form', 'sr-send', [input, send]);
    form.onsubmit = e => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        input.value = '';
        input.focus({ preventScroll: true });
        controller.chat(text);
    };

    const box = el('section', 'sr-chat', [
        el('h3', null, [icon('message-square'), title]), log, form,
    ]);
    let previous = [];
    box.update = messages => {
        const lines = messages ?? [];
        const atEnd = log.scrollHeight - log.clientHeight - log.scrollTop < 24;
        if (lines.length < previous.length || previous.some((old, i) =>
            old.text !== lines[i].text || old.name !== lines[i].name)) {
            log.replaceChildren();
            previous = [];
        }
        // Only append new chat lines. Retain the input and existing text selection.
        for (const { name, text } of lines.slice(previous.length)) {
            log.append(el('div', 'sr-message', [el('b', null, name), el('span', null, text)]));
        }
        previous = lines.slice();
        if (atEnd) {
            // The first snapshot can arrive before the panel has been mounted.
            if (log.isConnected) log.scrollTop = log.scrollHeight;
            else if (lines.length) requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
        }
    };
    return box;
}

function teamRow(controller, room, team, host) {
    const me = member(team, controller.player?.id);
    const captain = member(team, room.hostId);
    const name = el('b', null, team.name);
    name.title = team.name;
    const role = team.bot ? 'Bot' : [captain ? 'Gastgeber' : 'Spieler', me ? 'Du' : null].filter(Boolean).join(' · ');
    const remove = host && !captain && button(null, {
        title: team.name + ' entfernen', className: 'btn ghost small', iconName: 'x',
        onClick: async () => {
            if (!team.bot && !remove.dataset.armed) {
                remove.dataset.armed = '1';
                remove.classList.replace('ghost', 'danger');
                remove.replaceChildren(icon('x'), el('span', null, 'Raus?'));
                return;
            }
            remove.disabled = true;
            try { await controller.call('RemoveTeam', team.index); }
            finally { remove.disabled = false; }
        },
    });
    if (remove) remove.onblur = () => {
        delete remove.dataset.armed;
        remove.classList.replace('danger', 'ghost');
        remove.replaceChildren(icon('x'));
    };
    const row = el('div', 'sr-team' + (me ? ' mine' : ''), [
        portrait(team, { size: 42 }),
        el('div', 'sr-team-name', [name, el('small', null, role)]),
        team.bot || team.connected ? badge('Bereit', 'check', 'ready') : badge('Offline', 'alert', 'wait'),
        remove,
    ]);
    row.style.setProperty('--team', team.color);
    return row;
}

export function lobby(controller) {
    const room = controller.room;
    const info = el('div', 'sr-scenery', [
        picture(room.map, 576),
        el('div', null, [el('h3', null, mapName(room)), details(room)]),
    ]);
    const roster = el('div', 'sr-roster');
    const viewers = el('span', 'sr-viewers');
    const add = button('Bot hinzufügen', {
        className: 'btn small', iconName: 'plus', onClick: () => controller.call('AddBot'),
    });
    const chat = lobbyChat(controller);
    const message = el('span', 'sr-status');
    message.setAttribute('role', 'status');
    const start = button('Spiel starten', {
        className: 'btn primary big', iconName: 'play', onClick: () => controller.call('Start'),
    });
    const leave = button('Verlassen', { className: 'btn ghost', iconName: 'logout', onClick: () => controller.exit() });
    const panel = el('section', 'panel sr-lobby', [
        el('div', 'panel-head', [
            el('h2', 'title', '2D-Lobby'),
            room.isPublic ? badge('Öffentlich', 'globe', 'ready') : badge('Privat', 'lock'),
            el('span', 'spacer'), leave,
        ]),
        el('div', 'sr-columns', [
            el('section', 'sr-teams', [
                info,
                el('div', 'sr-row', [el('h3', null, 'Teams'), viewers, el('span', 'spacer'), add]),
                roster,
            ]),
            el('div', 'sr-social', [el('h3', null, 'Freunde einladen'), invitation(controller), chat]),
        ]),
        el('div', 'panel-foot', [message, start]),
    ]);
    panel.updateChat = (messages = controller.messages) => chat.update(messages);
    panel.updateRoom = (next = controller.room) => {
        const teams = next.teams;
        const host = next.hostId === controller.player?.id;
        const watching = !teams.some(t => member(t, controller.player?.id));
        const free = next.count - teams.length;
        const absent = teams.some(team => !team.bot && !team.connected);
        const ready = teams.length >= 2 && !absent;
        info.querySelector('.sr-details').replaceWith(details(next));
        viewers.replaceChildren(icon('eye'), String(next.spectators ?? 0));
        viewers.title = (next.spectators ?? 0) + ' Zuschauer';
        add.hidden = !host || free <= 0;
        roster.replaceChildren(...teams.map(team => teamRow(controller, next, team, host)));
        if (free > 0) {
            roster.append(el('div', 'sr-open', [
                icon('users'), free === 1 ? '1 freier Platz' : free + ' freie Plätze',
            ]));
        }
        start.hidden = !host;
        start.disabled = !ready;
        const hint = watching ? 'Du schaust zu. ' + next.hostName + ' startet die Partie.'
            : !host ? 'Warte auf den Start durch ' + next.hostName + ' …'
            : absent ? 'Warte auf die Verbindung der anderen Teams.'
            : !ready ? 'Lade Freunde ein oder füge einen Bot hinzu.'
            : 'Alle Teams sind bereit.';
        message.replaceChildren(icon(ready && host ? 'check-circle' : 'clock'), el('span', null, hint));
    };
    panel.updateRoom();
    panel.updateChat();
    return panel;
}
