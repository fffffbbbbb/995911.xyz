    // =====================================================================
    // MUSIC SYSTEM
    // =====================================================================
    let audioContext = null;
    let isMusicPlaying = false;
    let musicAnimationId = null;
    let allSourceNodes = new Set();
    const Phases = { INTRO: 0, BUILDUP: 1, OUTRO: 2 };
    let currentPhase = Phases.INTRO;
    let phaseStartTime = 0;
    let elapsedTime = 0;
    let beatInterval = 0.7;
    let currentBeat = 0;
    let lastBeatTime = 0;
    let trackGains = {};
    let masterAnalyser = null;
    let currentHarmonyNotes = [];
    let harmonyUpdateCounter = 0;

    function initAudio() {
        if (audioContext && audioContext.state !== 'closed') return;
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
        trackGains.kick = createGainWithAutomation(0.7);
        trackGains.snare = createGainWithAutomation(0.5);
        trackGains.hihat = createGainWithAutomation(0.4);
        trackGains.harmony = createGainWithAutomation(0.6);
        const masterGain = audioContext.createGain();
        Object.values(trackGains).forEach(g => g.connect(masterGain));
        masterAnalyser = audioContext.createAnalyser();
        masterAnalyser.fftSize = 4096;
        masterGain.connect(masterAnalyser);
        masterAnalyser.connect(audioContext.destination);
    }

    function createGainWithAutomation(v) {
        const g = audioContext.createGain();
        g.gain.value = v;
        return g;
    }

    const drumKit = {
        kick: (time, vel) => {
            vel = vel || 1;
            const osc = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(120, time);
            osc.frequency.exponentialRampToValueAtTime(0.001, time + 0.4);
            gainNode.gain.setValueAtTime(0.6 * vel, time);
            gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.4);
            osc.connect(gainNode);
            gainNode.connect(trackGains.kick);
            osc.start(time); osc.stop(time + 0.4);
            allSourceNodes.add(osc);
        },
        snare: (time, vel) => {
            vel = vel || 1;
            const bufferSize = audioContext.sampleRate * 0.2;
            const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
            const output = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
            const noise = audioContext.createBufferSource();
            noise.buffer = noiseBuffer;
            const noiseGain = audioContext.createGain();
            noiseGain.gain.setValueAtTime(0.5 * vel, time);
            noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
            const bandpass = audioContext.createBiquadFilter();
            bandpass.type = 'bandpass'; bandpass.frequency.value = 1000;
            const highpass = audioContext.createBiquadFilter();
            highpass.type = 'highpass'; highpass.frequency.value = 300;
            noise.connect(noiseGain);
            noiseGain.connect(bandpass);
            bandpass.connect(highpass);
            highpass.connect(trackGains.snare);
            noise.start(time);
            allSourceNodes.add(noise);
        },
        hihat_closed: (time, vel) => {
            vel = vel || 1;
            const bufferSize = audioContext.sampleRate * 0.05;
            const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
            const output = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
            const noise = audioContext.createBufferSource();
            noise.buffer = noiseBuffer;
            const noiseGain = audioContext.createGain();
            noiseGain.gain.setValueAtTime(0.3 * vel, time);
            noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.05);
            const highpass = audioContext.createBiquadFilter();
            highpass.type = 'highpass'; highpass.frequency.value = 9000;
            noise.connect(noiseGain);
            noiseGain.connect(highpass);
            highpass.connect(trackGains.hihat);
            noise.start(time);
            allSourceNodes.add(noise);
        },
        hihat_open: (time, vel) => {
            vel = vel || 1;
            const bufferSize = audioContext.sampleRate * 0.15;
            const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
            const output = noiseBuffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
            const noise = audioContext.createBufferSource();
            noise.buffer = noiseBuffer;
            const noiseGain = audioContext.createGain();
            noiseGain.gain.setValueAtTime(0.2 * vel, time);
            noiseGain.gain.exponentialRampToValueAtTime(0.01, time + 0.15);
            const highpass = audioContext.createBiquadFilter();
            highpass.type = 'highpass'; highpass.frequency.value = 6000;
            const lowpass = audioContext.createBiquadFilter();
            lowpass.type = 'lowpass'; lowpass.frequency.value = 10000;
            noise.connect(noiseGain);
            noiseGain.connect(highpass);
            highpass.connect(lowpass);
            lowpass.connect(trackGains.hihat);
            noise.start(time);
            allSourceNodes.add(noise);
        }
    };

    const NOTE_FREQUENCIES = {
        'C2':65.41,'D2':73.42,'E2':82.41,'F2':87.31,'G2':98.00,'A2':110.00,'B2':123.47,
        'C3':130.81,'D3':146.83,'E3':164.81,'F3':174.61,'G3':196.00,'A3':220.00,'B3':246.94,
        'C4':261.63,'D4':293.66,'E4':329.63,'F4':349.23,'G4':392.00,'A4':440.00,'B4':493.88,
        'C5':523.25,'D5':587.33,'E5':659.25,'F5':698.46,'G5':783.99,'A5':880.00,'B5':987.77,
        'C6':1046.50,'D6':1174.66,'E6':1318.51,'F6':1396.91,'G6':1567.98,'A6':1760.00,'B6':1975.53,
    };

    function getExtendedChord(rootNote, type) {
        type = type || 'maj7';
        const root = NOTE_FREQUENCIES[rootNote];
        if (!root) return [];
        const intervals = { maj7: [root, root*1.2599, root*1.4983, root*1.8877], min7: [root, root*1.1892, root*1.4983, root*1.7818], sus4: [root, root*1.3348, root*1.4983] };
        return intervals[type] || [root];
    }

    function playChord(notes, time, duration, velocity, filterFreq, qValue) {
        velocity = velocity || 1; filterFreq = filterFreq || 1500; qValue = qValue || 1.0;
        currentHarmonyNotes.forEach(osc => { try { osc.stop(); } catch(e) {} });
        currentHarmonyNotes = [];
        notes.forEach((noteFreq, index) => {
            const osc = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            const filter = audioContext.createBiquadFilter();
            osc.type = index % 3 === 0 ? 'sawtooth' : (index % 3 === 1 ? 'square' : 'triangle');
            osc.frequency.value = noteFreq * (1 + (index * 0.001));
            const maxVol = (0.12 * velocity) / notes.length;
            const noteDelay = (index * duration) / (notes.length * 3);
            gainNode.gain.setValueAtTime(0, time + noteDelay);
            gainNode.gain.linearRampToValueAtTime(maxVol, time + noteDelay + 0.1);
            gainNode.gain.exponentialRampToValueAtTime(maxVol * 0.6, time + noteDelay + duration * 0.4);
            gainNode.gain.exponentialRampToValueAtTime(0.01, time + noteDelay + duration);
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(filterFreq, time + noteDelay);
            filter.Q.setValueAtTime(qValue, time + noteDelay);
            filter.frequency.exponentialRampToValueAtTime(filterFreq * 0.8, time + noteDelay + duration);
            osc.connect(gainNode); gainNode.connect(filter); filter.connect(trackGains.harmony);
            osc.start(time + noteDelay); osc.stop(time + noteDelay + duration);
            currentHarmonyNotes.push(osc);
            allSourceNodes.add(osc);
        });
    }

    const DRUM_PATTERNS = {
        intro: [1,0,0,0,0,0,0,0],
        buildup: [[1,0,2,0,1,0,2,0],[1,3,2,3,1,3,2,3],[1,4,2,0,1,4,2,0]],
        outro: [1,0,2,0,0,0,2,0]
    };

    function playDrumsForBeat(beatIndex, time) {
        if (currentPhase === Phases.BUILDUP) {
            const pattern = DRUM_PATTERNS.buildup;
            const row = Math.floor(beatIndex / 8) % pattern.length;
            const step = beatIndex % 8;
            const inst = pattern[row][step];
            if (inst & 1) drumKit.kick(time);
            if (inst & 2) drumKit.snare(time);
            if (inst & 4) { if (Math.random() > 0.6) drumKit.hihat_open(time, 0.5); else drumKit.hihat_closed(time, 0.6); }
        } else if (currentPhase === Phases.OUTRO) {
            const step = beatIndex % 8;
            const inst = DRUM_PATTERNS.outro[step];
            if (inst & 1) drumKit.kick(time);
            if (inst & 2) drumKit.snare(time);
            if (inst & 4) { if (Math.random() > 0.6) drumKit.hihat_open(time, 0.5); else drumKit.hihat_closed(time, 0.6); }
        } else {
            const step = beatIndex % 8;
            if (DRUM_PATTERNS.intro[step] & 1) drumKit.kick(time);
        }
    }

    function startSyntheticMusic() {
        if (isMusicPlaying) return;
        initAudio();
        if (audioContext.state === 'suspended') audioContext.resume();
        else if (audioContext.state === 'closed') { audioContext = null; initAudio(); audioContext.resume(); }
        isMusicPlaying = true;
        document.getElementById('music-control')?.classList.add('rotating');
        phaseStartTime = audioContext.currentTime;
        currentPhase = Phases.INTRO;
        currentBeat = 0;
        lastBeatTime = audioContext.currentTime;
        harmonyUpdateCounter = 0;

        function loop() {
            if (!isMusicPlaying) return;
            const now = audioContext.currentTime;
            elapsedTime = now - phaseStartTime;
            if (now >= lastBeatTime + beatInterval) {
                currentBeat++;
                lastBeatTime = now;
                if (currentPhase === Phases.BUILDUP) beatInterval = 0.4;
                else if (currentPhase === Phases.OUTRO) beatInterval = 0.55;
                else beatInterval = 0.7;
                playDrumsForBeat(currentBeat, now);
                harmonyUpdateCounter++;
                let updateInterval = currentPhase === Phases.INTRO ? 6 : (currentPhase === Phases.BUILDUP ? 4 : 8);
                if (harmonyUpdateCounter >= updateInterval) {
                    harmonyUpdateCounter = 0;
                    const roots = ['A3','F3','C4','G3','E4','D4'];
                    const types = currentPhase < Phases.BUILDUP ? ['maj7','min7'] : ['maj7','sus4','min7'];
                    const root = roots[Math.floor(currentBeat / updateInterval) % roots.length];
                    const type = types[Math.floor(Math.random() * types.length)];
                    const chord = getExtendedChord(root, type);
                    let dur = beatInterval * updateInterval;
                    let ff = 1200 + (currentPhase * 150);
                    let vel = 0.6 + (currentPhase * 0.05);
                    let qv = 0.8 + (currentPhase * 0.1);
                    if (currentPhase === Phases.OUTRO) { dur *= 1.5; vel *= 0.7; qv *= 0.6; }
                    playChord(chord, now, dur, vel, ff, qv);
                }
            }
            if (currentPhase === Phases.INTRO && elapsedTime > 25) { currentPhase = Phases.BUILDUP; phaseStartTime = now; }
            else if (currentPhase === Phases.BUILDUP && elapsedTime > 70) { currentPhase = Phases.OUTRO; phaseStartTime = now; }
            else if (currentPhase === Phases.OUTRO && elapsedTime > 130) { currentPhase = Phases.INTRO; phaseStartTime = now; currentBeat = 0; lastBeatTime = now; }
            if (trackGains.kick) {
                const pp = Math.min(1, elapsedTime / 95);
                let kt=0.2, st=0.2, ht=0.2, hyt=0.5;
                if (currentPhase === Phases.BUILDUP) { const bp = Math.min(1, (elapsedTime-25)/70); kt=0.2+bp*0.3; st=0.2+bp*0.2; ht=0.2+bp*0.15; hyt=0.5+bp*0.1; }
                else if (currentPhase === Phases.OUTRO) { const op = Math.min(1, (elapsedTime-95)/130); kt=0.5*(1-op*0.6); st=0.4*(1-op*0.5); ht=0.35*(1-op*0.5); hyt=0.6*(1-op*0.4); }
                trackGains.kick.gain.linearRampToValueAtTime(kt, now+0.1);
                trackGains.snare.gain.linearRampToValueAtTime(st, now+0.1);
                trackGains.hihat.gain.linearRampToValueAtTime(ht, now+0.1);
                trackGains.harmony.gain.linearRampToValueAtTime(Math.max(0.1,hyt+Math.sin(now*0.5)*0.03), now+0.1);
            }
            musicAnimationId = requestAnimationFrame(loop);
        }
        loop();
    }

    function stopSyntheticMusic() {
        if (!isMusicPlaying) return;
        isMusicPlaying = false;
        if (musicAnimationId) { cancelAnimationFrame(musicAnimationId); musicAnimationId = null; }
        allSourceNodes.forEach(src => { try { src.stop(); } catch(e) {} });
        allSourceNodes.clear();
        if (audioContext && audioContext.state === 'running') audioContext.suspend();
        phaseStartTime = 0; elapsedTime = 0; currentBeat = 0; lastBeatTime = 0; harmonyUpdateCounter = 0;
        currentPhase = Phases.INTRO;
        document.getElementById('music-control')?.classList.remove('rotating');
    }

    function toggleSyntheticMusic() {
        if (isMusicPlaying) stopSyntheticMusic();
        else startSyntheticMusic();
    }

    export function initMusic() {
        document.getElementById('music-control')?.addEventListener('click', (event) => {
            event.stopPropagation();
            toggleSyntheticMusic();
        });
    }

