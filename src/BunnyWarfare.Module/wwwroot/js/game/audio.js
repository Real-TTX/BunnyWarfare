// Original short cues and a looping, lightly swung title theme. No network or audio files.
// Schedule against the audio clock so GPU work never changes the tempo.
const settings = 'bunnywarfare.';
export function preference(key, fallback) {
    try { return localStorage.getItem(settings + key) ?? fallback; } catch { return fallback; }
}
export function remember(key, value) {
    try { localStorage.setItem(settings + key, value); } catch { /* private browsing */ }
}

const chords = [
    [48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 53, 59],
    [48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 53, 59],
];
const melody = [
    [76, 0, 79, 81, 0, 79, 76, 0], [72, 0, 0, 69, 72, 0, 0, 0],
    [69, 0, 72, 76, 0, 74, 72, 0], [71, 0, 67, 0, 0, 0, 67, 69],
    [72, 0, 76, 0, 79, 81, 79, 0], [84, 0, 0, 81, 0, 79, 76, 0],
    [77, 0, 76, 0, 74, 0, 72, 0], [74, 0, 0, 0, 0, 67, 71, 74],
];
const hz = note => 440 * 2 ** ((note - 69) / 12);

export class Sound {
    constructor() {
        this.muted = preference('muted', '0') === '1';
        this.music = Number(preference('music', '35'));
        this.effects = Number(preference('effects', '80'));
        this.context = null;
        this.inMatch = false;
        const unlock = () => {
            if (!this.ctx()) return;
            window.removeEventListener('pointerdown', unlock);
            window.removeEventListener('keydown', unlock);
        };
        window.addEventListener('pointerdown', unlock);
        window.addEventListener('keydown', unlock);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.context?.suspend().catch(() => {});
            else if (!this.muted) this.context?.resume().catch(() => {});
        });
    }

    toggle() {
        this.muted = !this.muted;
        remember('muted', this.muted ? '1' : '0');
        if (!this.muted) this.ctx();
        this.mix();
        return this.muted;
    }

    setVolume(channel, value) {
        this[channel] = value;
        remember(channel, value);
        this.mix();
    }

    mix() {
        document.querySelectorAll('.sound-btn, #bw-btn-sound').forEach(button => {
            button.classList.toggle('is-off', this.muted);
            button.setAttribute('aria-pressed', String(!this.muted));
            button.title = this.muted ? 'Ton einschalten' : 'Ton ausschalten';
        });
        if (!this.context) return;
        const now = this.context.currentTime;
        this.sfx.gain.setTargetAtTime(this.muted ? 0 : this.effects / 100, now, 0.015);
        this.score.gain.setTargetAtTime(this.muted ? 0 : this.music / 100, now, 0.045);
    }

    ctx() {
        if (this.muted || document.hidden) return null;
        if (!this.context) {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (!AudioContext) return null;
            try { this.context = new AudioContext(); } catch { return null; }
            this.sfx = this.context.createGain();
            this.score = this.context.createGain();
            this.sfx.connect(this.context.destination);
            this.score.connect(this.context.destination);
            this.mix();
            this.step = 0;
            this.nextBeat = 0;
            setInterval(() => this.schedule(), 100);
        }
        if (this.context.state === 'suspended') this.context.resume().catch(() => {});
        return this.context;
    }

    schedule() {
        const c = this.context;
        if (this.muted || !this.music || document.hidden || c.state !== 'running') return;
        if (this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.04;
        while (this.nextBeat < c.currentTime + 0.28) {
            const k = this.step % 8;
            const bar = Math.floor(this.step / 8) % chords.length;
            const chord = chords[bar];
            const t = this.nextBeat + (k % 2 ? 0.038 : 0);
            const note = (n, duration, level, type = 'sine') => this.voice(this.score, t, hz(n), duration, level, type);
            if (k === 0 || k === 4) note(chord[k ? 1 : 0] - 12, 0.62, 0.16, 'triangle');
            if (k === 2 || k === 6) for (const n of chord.slice(1)) note(n + 12, 0.26, 0.043, 'triangle');
            // Let the theme breathe on alternate phrases. Under the match only the soft backing plays.
            if (!this.inMatch && this.step % 128 < 64 && melody[bar][k]) {
                const lead = melody[bar][k];
                note(lead, 0.5, 0.105);
                note(lead + 12, 0.12, 0.024);
            }
            this.step++;
            this.nextBeat += 30 / 104;
        }
    }

    voice(bus, t, freq, duration, gain, type, end = freq) {
        const o = this.context.createOscillator();
        const g = this.context.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (end !== freq) o.frequency.exponentialRampToValueAtTime(end, t + duration * 0.8);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(gain, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
        o.connect(g).connect(bus);
        o.start(t);
        o.stop(t + duration);
    }

    noise(duration, { from, to, gain, type = 'lowpass' }) {
        const c = this.ctx();
        if (!c) return;
        const length = Math.floor(c.sampleRate * duration);
        const buffer = c.createBuffer(1, length, c.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
        const source = c.createBufferSource();
        source.buffer = buffer;
        const filter = c.createBiquadFilter();
        filter.type = type;
        filter.frequency.setValueAtTime(from, c.currentTime);
        filter.frequency.exponentialRampToValueAtTime(to, c.currentTime + duration);
        const g = c.createGain();
        g.gain.value = gain;
        source.connect(filter).connect(g).connect(this.sfx);
        source.start();
    }

    tone(freq, duration, gain = 0.15, type = 'sine', end = freq, delay = 0) {
        const c = this.ctx();
        if (c) this.voice(this.sfx, c.currentTime + delay, freq, duration, gain, type, end);
    }

    fire() {
        this.tone(470, 0.23, 0.26, 'triangle', 90);
        this.noise(0.38, { from: 3400, to: 480, gain: 0.37, type: 'bandpass' });
    }

    boom(radius = 2.5) {
        this.tone(175, 0.59, 0.4, 'sine', 37);
        this.noise(0.9 + radius * 0.1, { from: 1600, to: 60, gain: 0.9 });
    }

    splash() {
        this.noise(0.6, { from: 5000, to: 800, gain: 0.2, type: 'highpass' });
        this.tone(220, 0.28, 0.14, 'sine', 740, 0.12);
        this.tone(360, 0.2, 0.1, 'sine', 940, 0.24);
    }

    jingle(notes, pace) { notes.forEach((n, i) => this.tone(hz(n), 0.52, 0.15, 'triangle', hz(n), i * pace)); }
    ping() { this.jingle([81, 88], 0.12); }
    tick() { this.tone(650, 0.10, 0.085, 'sine', 850); }
    victory() { this.jingle([72, 76, 79, 84, 81, 84, 88], 0.11); }
    defeat() { this.jingle([72, 71, 67, 64], 0.18); }
}
