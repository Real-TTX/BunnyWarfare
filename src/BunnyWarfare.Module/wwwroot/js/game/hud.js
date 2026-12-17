// Lobby, match overlays, chat and results shared by online play and the offline app.
import { $, el, icon, button, toast, copyText, themeName, LEVEL_NAMES } from './ui.js';
import { weaponIcon, seatBadge } from './icons.js';
import { mapCanvasByName } from './maps.js';
import { portrait } from './avatars.js';

export class Hud {
    constructor() {
        this.root = $('bw-hud');
        this.weaponButtons = new Map();
        this.lobbyMap = null;
        this.chatLogs = [$('bw-chat-log')];
        this.scores = button(null, {
            className: 'battle-scores', title: 'Teamübersicht',
            onClick: () => this.scores.setAttribute('aria-expanded', String(!this.scores.matches('[aria-expanded=true]'))),
        });
        this.scores.setAttribute('aria-controls', 'bw-teams');
        this.scores.setAttribute('aria-expanded', 'false');
        this.scores.append(el('span', 'score-bars'), icon('chevron-down'));
        $('bw-teams').before(this.scores);
    }

    show(on) {
        this.root.hidden = !on;
    }

    // ------------------------------------------------------------ lobby

    /** The room before the start: seats, bots, rules, the map of the world, the chat. actions: addBot, remove, start, leave. */
    lobby(room, me, actions) {
        const layer = $('layer-lobby');
        layer.hidden = false;
        const host = room.hostPlayerId === me;
        const panel = layer.querySelector('.panel') ?? this.buildLobby(layer, actions);

        panel.querySelector('[data-name]').textContent = room.name;
        const slots = panel.querySelector('[data-slots]');
        slots.replaceChildren();
        for (const s of room.slots) {
            const mine = s.playerId === me;
            const li = el('li', `slot${mine ? ' is-me' : ''}`);
            const text = el('div', null, [
                el('strong', null, s.teamName),
                el('small', null, s.isBot ? `Computer · ${LEVEL_NAMES[s.botLevel] ?? s.botLevel}` : s.playerName),
            ]);
            const actionsBox = el('div', 'actions');
            if (s.playerId === room.hostPlayerId) actionsBox.append(el('span', 'badge host', 'Gastgeber'));
            if (mine) actionsBox.append(el('span', 'badge mine', 'Du'));
            const dot = el('span', `dot${s.connected ? ' on' : ''}`);
            dot.title = s.connected ? 'verbunden' : 'nicht verbunden';
            actionsBox.append(dot);
            if ((host && !mine) || (!host && mine)) {
                actionsBox.append(button(null, {
                    className: 'round-btn small', iconName: 'x', title: host ? 'Entfernen' : 'Platz freigeben', onClick: () => actions.remove(s.teamIndex),
                }));
            }
            li.append(portrait(s, { size: 54, level: s.level || null, className: s.isBot ? 'is-bot' : '' }), text, actionsBox);
            slots.append(li);
        }
        for (let i = room.slots.length; i < room.maxTeams; i++) {
            const li = el('li', 'slot is-free');
            const text = el('div', null, [el('strong', null, 'Freier Platz'), el('small', null, host ? 'Einladen oder einen Bot dazunehmen' : 'Wartet auf Mitspieler')]);
            const box = el('div', 'actions');
            if (host) {
                for (const level of ['Easy', 'Normal', 'Hard']) {
                    box.append(button(`+ ${LEVEL_NAMES[level]}`, { className: 'btn small', title: `Bot (${LEVEL_NAMES[level]}) dazunehmen`, onClick: () => actions.addBot(level) }));
                }
            }
            li.append(seatBadge('#e9dccb', false, true), text, box);
            slots.append(li);
        }

        const rules = panel.querySelector('[data-rules]');
        rules.replaceChildren(...[
            themeName(room.theme) !== room.worldName ? el('span', null, themeName(room.theme)) : null,
            el('span', null, `${room.bunniesPerTeam} Hasen pro Team`),
            el('span', null, `${room.bunnyHealth} Leben`),
            el('span', null, `${room.turnSeconds} s pro Zug`),
            room.crateRate !== undefined && room.crateRate !== null ? el('span', null, ['Keine Kisten', 'Selten Kisten', 'Kisten', 'Oft Kisten'][room.crateRate] ?? 'Kisten') : null,
            el('span', null, `bis ${room.maxTeams} Teams`)].filter(Boolean));
        panel.querySelector('[data-world]').textContent = room.worldName;
        if (this.lobbyMap?.name !== room.worldName) {
            const holder = panel.querySelector('[data-map]');
            const canvas = mapCanvasByName(room.worldName);
            holder.replaceChildren(canvas);
            this.lobbyMap = { name: room.worldName };
        }

        const start = panel.querySelector('[data-start]');
        start.hidden = !host;
        start.disabled = room.slots.length < 2;
        panel.querySelector('[data-hint]').textContent = host
            ? (room.slots.length < 2 ? 'Lade Freunde mit dem Link ein oder nimm einen Bot dazu – ab zwei Teams geht es los.' : 'Alles bereit? Dann ab aufs Schlachtfeld!')
            : 'Gleich geht es los – der Gastgeber startet das Spiel.';
    }

    buildLobby(layer, actions) {
        const panel = el('section', 'panel wide');
        panel.setAttribute('aria-label', 'Lobby');
        const head = el('div', 'panel-head', [
            button(null, { className: 'round-btn', iconName: 'back', title: 'Lobby verlassen', onClick: () => actions.leave() }),
            el('h2', 'title', [document.createTextNode('Lobby '), el('span', 'tag', '')]),
            el('span', 'spacer'),
            actions.link() == null ? null : button('Einladungslink kopieren', {
                className: 'btn small', iconName: 'link', onClick: async () => {
                    const link = actions.link();
                    if (await copyText(link)) toast('Einladungslink kopiert.', 'success');
                    else window.prompt('Einladungslink:', link);
                },
            }),
        ]);
        head.querySelector('.tag').dataset.name = '';
        const slots = el('ul', 'slots');
        slots.dataset.slots = '';
        slots.style.listStyle = 'none';
        slots.style.margin = '0';
        slots.style.padding = '0';

        const left = el('div', 'stack', [el('h3', 'h3', [icon('users'), document.createTextNode('Teams')]), slots]);
        // the chat goes under the seats, so the island and the rules fit beside them
        const map = el('div', 'lobby-world');
        map.dataset.map = '';
        const worldName = el('div', 'muted');
        worldName.dataset.world = '';
        worldName.style.textAlign = 'center';
        worldName.style.marginTop = '8px';
        const rules = el('div', 'rules');
        rules.dataset.rules = '';

        const chatLog = el('div', 'chatlog');
        chatLog.setAttribute('aria-live', 'polite');
        this.chatLogs.push(chatLog);
        const chatInput = el('input', 'field');
        chatInput.maxLength = 200;
        chatInput.placeholder = 'Sag hallo …';
        chatInput.setAttribute('aria-label', 'Chat-Nachricht');
        const chatForm = el('form', 'chatform', [chatInput, button(null, { className: 'round-btn small', iconName: 'arrow-right', title: 'Senden', type: 'submit' })]);
        chatForm.addEventListener('submit', e => {
            e.preventDefault();
            const text = chatInput.value.trim();
            chatInput.value = '';
            if (text) actions.chat(text);
        });

        const right = el('div', 'stack', [
            el('h3', 'h3', [icon('globe-map'), document.createTextNode('Insel')]),
            map, worldName, rules,
        ]);
        left.append(el('div', 'lobby-chat', [el('h3', 'h3', [icon('message-square'), document.createTextNode('Chat')]), chatLog, chatForm]));

        const hint = el('p', 'sub');
        hint.dataset.hint = '';
        const start = button('Spiel starten', { className: 'btn big primary', iconName: 'play', onClick: () => actions.start() });
        start.dataset.start = '';
        const foot = el('div', 'panel-foot', [hint, el('span', 'spacer'), button('Verlassen', { className: 'btn ghost', iconName: 'logout', onClick: () => actions.leave() }), start]);

        panel.append(head, el('div', 'grid2', [left, right]), foot);
        layer.replaceChildren(panel);
        return panel;
    }

    hideLobby() {
        const layer = $('layer-lobby');
        layer.hidden = true;
        const log = layer.querySelector('.chatlog');
        this.chatLogs = this.chatLogs.filter(l => l !== log);
        layer.replaceChildren();
        this.lobbyMap = null;
    }

    // ------------------------------------------------------------ results

    goals(tour, showStars = false) {
        const list = el('ol', 'stage-goals', tour.goals.map((goal, i) => {
            const star = icon('star');
            const earned = showStars && i < tour.stars;
            const item = el('li', earned ? 'earned' : '', [star, el('span', null, goal)]);
            if (showStars) item.setAttribute('aria-label', goal + (earned ? ' – erreicht' : ' – nicht erreicht'));
            return item;
        }));
        return el('div', 'battle-goals', [el('b', null, tour.title), list]);
    }

    /** Keep the panel while inspecting the island. Returning must never award XP or advance the tour again. */
    gameOver(result, myTeam, actions) {
        const { tour, quick } = actions;
        const teams = [...(result.teams ?? [])].sort((a, b) => (a.placement || 99) - (b.placement || 99));
        const winner = teams.find(t => t.index === result.winnerTeam);
        const mine = teams.find(t => t.index === myTeam && !t.isBot);
        const won = !!winner && mine === winner && !result.aborted;
        const title = result.aborted ? 'Abgebrochen' : !result.winnerName ? 'Unentschieden' : won ? 'Sieg!' : mine ? 'Niederlage' : 'Spielende';
        const sub = result.aborted ? 'Die Partie wurde vorzeitig beendet.' : !result.winnerName ? 'Kein Hase hat überlebt.' : `${result.winnerName} gewinnt!`;
        const heading = el('header', 'result-head', [
            winner ? portrait(winner, { size: 78 }) : icon('swords'),
            el('div', null, [el('h2', 'title', title), el('p', null, sub)]),
            winner ? icon('trophy') : null,
        ]);

        const table = el('table', 'result-table');
        table.innerHTML = '<thead><tr><th>Platz</th><th>Team</th><th>K.O.</th><th>Schaden</th></tr></thead>';
        const body = el('tbody');
        for (const t of teams) {
            const tr = el('tr', t === mine ? 'is-me' : '');
            tr.style.setProperty('--team', t.color);
            tr.append(
                el('td', null, t.placement > 0 ? `${t.placement}.` : '–'),
                el('td', null, el('div', null, [
                    portrait(t, { size: 36 }),
                    el('b', null, t.name),
                    t === mine || t.isBot ? el('small', null, t === mine ? 'Du' : 'Bot') : null,
                ])),
                el('td', null, t.kills),
                el('td', null, t.damage));
            body.append(tr);
        }
        table.append(body);
        const again = button(tour?.next ? 'Nächste Etappe' : quick ? 'Nochmal' : 'Neues Spiel', {
            className: 'btn primary', iconName: tour?.next ? 'arrow-right' : quick ? 'refresh' : 'play',
        });
        const foot = el('div', 'panel-foot', [
            actions.view ? button(null, { className: 'round-btn', title: 'Insel ansehen', iconName: 'eye', onClick: actions.view }) : null,
            el('span', 'spacer'),
            button(tour ? 'Zur Inseltour' : 'Zum Menü', { iconName: 'home', onClick: actions.menu }),
            again,
        ]);
        again.onclick = async () => {
            foot.inert = true;
            again.disabled = true;
            try {
                await actions.again();
            } finally {
                foot.inert = false;
                again.disabled = false;
            }
        };
        const panel = el('section', 'panel battle-result', [
            heading,
            tour ? this.goals(tour, true) : null,
            this.xpGain(mine, result.aborted),
            teams.length ? table : null,
            foot,
        ]);
        $('layer-over').replaceChildren(panel);
        this.showResults(true);
    }

    xpGain(mine, aborted) {
        if (!mine || aborted) return null;
        if (!mine.xpGained) return el('p', 'result-xp', 'Diesmal gab es keine XP.');
        const up = mine.levelAfter > mine.levelBefore;
        const gain = el('div', 'result-xp', [
            icon('sparkles'),
            el('strong', null, `+${mine.xpGained} XP`),
            el('span', up ? 'levelup' : '', `${up ? 'Aufstieg auf ' : ''}Level ${mine.levelAfter}`),
        ]);
        if (mine.unlocked?.length) {
            const kinds = { fur: 'Fell', outfit: 'Hut', face: 'Gesicht', frame: 'Rahmen' };
            const list = el('div', 'result-unlocks', [el('b', null, 'Neu im Kleiderschrank')]);
            for (const u of mine.unlocked) {
                const item = el('span', null, [portrait({ ...mine, [u.kind]: u.key }, { size: 36 }), el('span', null, u.name)]);
                item.title = kinds[u.kind] ?? '';
                list.append(item);
            }
            gain.append(list);
        }
        return gain;
    }

    showResults(visible) {
        $('layer-over').hidden = !visible;
        $('bw-results').hidden = visible;
        this.root.hidden = visible;
    }

    hideOver() {
        const layer = $('layer-over');
        layer.hidden = true;
        layer.replaceChildren();
        $('bw-results').hidden = true;
    }

    // ------------------------------------------------------------ turn

    turn({ title, sub, color, mine, done }) {
        write('bw-turn-title', title);
        write('bw-turn-sub', sub);
        const box = $('bw-turn');
        box.style.setProperty('--team', color ?? '#9a8a78');
        box.classList.toggle('is-mine', mine);
        this.root.classList.toggle('is-finished', done);
    }

    timer(ms, totalMs) {
        const t = $('bw-timer');
        const seconds = Math.max(0, Math.ceil(ms / 1000));
        write('bw-timer', ms === null ? '–' : String(seconds));
        t.classList.toggle('is-urgent', ms !== null && seconds <= 5);
        t.style.setProperty('--time', share(ms ?? 0, totalMs));
    }

    challenge(tour, turn, active) {
        const button = $('bw-challenge');
        button.hidden = !tour || !active;
        if (button.hidden) return;
        const count = turn <= tour.limit ? 3 : turn <= tour.limit * 2 ? 2 : 1;
        const goal = tour.goals[count - 1];
        if (button.dataset.goal === goal) return;
        button.dataset.goal = goal;
        button.replaceChildren(...Array.from({ length: count }, () => icon('star')), el('span', null, goal));
        button.setAttribute('aria-label', `Für ${count} ${count === 1 ? 'Stern' : 'Sterne'} · ${goal}. Alle Etappenziele ansehen`);
    }

    wind(windX, windZ, maxWind, cameraYaw) {
        const strength = Math.hypot(windX, windZ);
        const screen = cameraYaw - Math.atan2(windX, windZ);
        const arrow = $('bw-wind-arrow');
        arrow.style.transform = `rotate(${screen}rad)`;
        arrow.style.opacity = strength < 0.05 ? '0.25' : '1';
        $('bw-wind-fill').style.width = share(strength, maxWind);
        write('bw-wind-text', strength < 0.05 ? 'Windstill' : `Wind ${strength.toFixed(1).replace('.', ',')}`);
    }

    stamina(value, max, visible) {
        $('bw-stamina').hidden = !visible;
        $('bw-stick').hidden = !visible || value <= 0.001;
        $('bw-stamina-fill').style.width = share(value, max);
        write('bw-distance', `${value.toFixed(1).replace('.', ',')} m`);
    }

    teams(teams, bunnies, currentTeam, myTeam) {
        // Keep the nodes alive for smooth health transitions, stable scroll position and cached portraits.
        const box = $('bw-teams');
        const bars = this.scores.firstElementChild;
        const all = [...bunnies];
        if (box.children.length !== teams.length) {
            box.replaceChildren();
            bars.replaceChildren();
        }
        teams.forEach((t, i) => {
            const own = all.filter(b => b.team === t.index);
            const hp = own.reduce((sum, b) => sum + (b.alive ? Math.max(0, b.health) : 0), 0);
            const max = own.reduce((sum, b) => sum + b.maxHealth, 0);
            const alive = own.filter(b => b.alive && b.health > 0).length;
            let row = box.children[i];
            if (!row) {
                row = el('div', 'battle-team', [
                    portrait(t, { size: 42, className: 'mini' }),
                    el('div', 'team-info', [
                        el('div', 'team-name', [el('b', null, t.name), t.index === myTeam || t.isBot ? el('small', null, t.index === myTeam ? 'Du' : 'Bot') : null]),
                        el('span', 'meter', el('i')),
                    ]),
                    el('div', 'team-life', [el('strong'), el('span')]),
                ]);
                row.style.setProperty('--team', t.color);
                box.append(row);
                const score = el('span', 'score', [el('b'), el('span', 'meter', el('i'))]);
                score.style.setProperty('--team', t.color);
                bars.append(score);
            }
            const score = bars.children[i];
            score.firstElementChild.textContent = String(hp);
            score.lastElementChild.firstElementChild.style.width = share(hp, max);
            score.classList.toggle('is-current', t.index === currentTeam);
            const extras = (t.effects ?? []).map(e => e === 'double' ? '×2' : e === 'turbo' ? 'Turbo' : e).join(' ');
            row.classList.toggle('is-current', t.index === currentTeam);
            row.classList.toggle('is-out', t.out || !alive);
            row.querySelector('.meter i').style.width = share(hp, max);
            row.querySelector('.team-life strong').textContent = String(hp);
            row.querySelector('.team-life span').textContent = extras || `${alive}/${own.length}`;
            row.classList.toggle('has-bonus', !!extras);
            row.title = `${t.name} · ${hp} LP · ${alive} von ${own.length} am Leben · ${t.kills} K.O.`;
        });
    }

    weapons(weapons, team, selectedId, enabled, onSelect) {
        const bar = $('bw-weapons');
        if (this.weaponButtons.size !== weapons.length) {
            bar.replaceChildren();
            this.weaponButtons.clear();
            weapons.forEach((w, i) => {
                const b = el('button', 'loadout-item');
                b.type = 'button';
                const info = w.kind === 'Teleport' ? 'Grabe dich an eine freie Stelle'
                    : `${w.damage} Schaden · ${String(w.radius).replace('.', ',')} m Radius${w.wind ? ' · Wind beachten' : ''}`;
                b.title = `${w.name} · ${info}${w.ammo === 0 ? ' · Nur aus Kisten' : ''}`;
                b.append(el('span', 'key', i < 9 ? String(i + 1) : ''), weaponIcon(w.kind, w.name), el('span', 'ammo'));
                b.onclick = () => onSelect(w.id);
                bar.append(b);
                this.weaponButtons.set(w.id, b);
            });
        }
        for (const w of weapons) {
            const b = this.weaponButtons.get(w.id);
            const left = ammoLeft(w, team);
            const active = w.id === selectedId;
            const ammo = b.querySelector('.ammo');
            if (ammo.dataset.count !== String(left)) {
                ammo.dataset.count = String(left);
                ammo.replaceChildren(left < 0 ? '∞' : left === 0 && w.ammo === 0 ? icon('box') : String(left));
                b.setAttribute('aria-label', `${w.name} · ${left < 0 ? 'unbegrenzt' : left === 0 ? 'nicht verfügbar' : left + ' übrig'}`);
            }
            if (active && !b.classList.contains('is-on') && !this.root.hidden) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
            b.classList.toggle('is-on', active);
            b.setAttribute('aria-pressed', String(active));
            b.disabled = !enabled || left === 0;
        }
    }

    resetWeapons() {
        this.weaponButtons.clear();
        $('bw-weapons').replaceChildren();
        $('bw-teams').replaceChildren();
        this.scores.firstElementChild.replaceChildren();
        this.scores.setAttribute('aria-expanded', 'false');
    }

    power(value, charging, preview) {
        const meter = $('bw-power');
        meter.classList.toggle('is-charging', charging);
        const current = charging ? value : preview;
        $('bw-power-fill').style.transform = `scaleX(${current})`;
        $('bw-notch').style.left = share(preview, 1);
        write('bw-power-number', `${Math.round(current * 100)} %`);
        write('bw-power-label', charging ? 'Kraft' : 'Vorschau');
    }

    birdsEye(on) {
        const button = $('bw-btn-bird');
        if (button.classList.contains('is-on') === !!on) return;
        button.classList.toggle('is-on', !!on);
        button.setAttribute('aria-pressed', String(!!on));
    }

    controls({ canAim, mine, targeting, charged, weapon, angle, tip, fireLabel, disabled, canSurrender }) {
        $('bw-console').hidden = !mine;
        $('bw-tips').hidden = !mine;
        $('bw-btn-surrender').hidden = !canSurrender;
        if (!mine) return;
        write('bw-tip', tip);
        $('bw-console').classList.toggle('retreat', !canAim);
        $('bw-btn-fire').disabled = disabled;
        $('bw-pitch-down').hidden = $('bw-pitch-up').hidden = targeting;
        $('bw-power').hidden = !charged;
        const label = $('bw-btn-fire').querySelector('span');
        if (label.textContent !== fireLabel) label.textContent = fireLabel;
        write('bw-equipped', weapon?.name ?? 'Keine Munition');
        write('bw-aiminfo', angle);
    }

    impact(text) {
        const tag = $('bw-impact');
        clearTimeout(this.impactTimer);
        tag.hidden = !text;
        if (!text) return;
        tag.textContent = text;
        this.impactTimer = setTimeout(() => { tag.hidden = true; }, 2300);
    }

    openChat(open, focus = false) {
        $('bw-chat').hidden = !open;
        const button = $('bw-btn-chat');
        button.setAttribute('aria-expanded', String(open));
        if (!open) return;
        button.classList.remove('has-message');
        $('bw-chat-log').scrollTop = $('bw-chat-log').scrollHeight;
        if (focus && !$('bw-chat-form').hidden) $('bw-chat-input').focus({ preventScroll: true });
    }

    chat({ name, color, text, system }) {
        if (!system && !this.root.hidden && $('bw-chat').hidden) $('bw-btn-chat').classList.add('has-message');
        for (const log of this.chatLogs) {
            const line = el('div', `line${system ? ' sys' : ''}`);
            if (!system) {
                const who = el('strong', null, `${name}: `);
                who.style.setProperty('--team', color);
                line.append(who);
            }
            line.append(document.createTextNode(text));
            log.append(line);
            while (log.children.length > 80) log.firstChild.remove();
            log.scrollTop = log.scrollHeight;
        }
    }

    clearChat() {
        $('bw-chat-log').replaceChildren();
        $('bw-chat-input').value = '';
        $('bw-btn-chat').classList.remove('has-message');
        this.openChat(false);
    }
}

function write(id, text) {
    const node = $(id);
    if (node.textContent !== text) node.textContent = text;
}

function share(value, max) {
    return `${max > 0 ? Math.max(0, Math.min(1, value / max)) * 100 : 0}%`;
}

/** Shots left of a weapon for a team: -1 = unlimited. */
export function ammoLeft(weapon, team) {
    if (weapon.ammo < 0) return -1;
    const left = team?.ammo?.[String(weapon.id)];
    return left === undefined ? weapon.ammo : left;
}
