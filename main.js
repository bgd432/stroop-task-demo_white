// --- Constants and Configuration ---
const COLORS = [
    { id: 'black', name: '검정', hex: '#000000', key: 'a' },
    { id: 'orange', name: '주황', hex: '#E69F00', key: 's' },
    { id: 'blue', name: '파랑', hex: '#0072B2', key: 'd' },
    { id: 'yellow', name: '노랑', hex: '#F0E442', key: 'f' }
];

const CONFIG = {
    BLOCKS: [
        { 
            id: 'COLOR', 
            icon: '🎨',
            title: '글자 색 반응', 
            desc: '글자의 의미나 소리는 무시하고, 화면에 보이는 <b>글자의 색</b>에 집중하세요.' 
        },
        { 
            id: 'MEANING', 
            icon: '📝',
            title: '글자 의미 반응', 
            desc: '글자의 색이나 소리는 무시하고, 화면에 보이는 <b>글자의 의미(내용)</b>에 집중하세요.' 
        },
        { 
            id: 'AUDIO', 
            icon: '🎧',
            title: '음성 자극 반응', 
            desc: '화면의 글자는 무시하고, 들리는 <b>음성</b>에만 집중하세요.' 
        }
    ],
    TIMINGS: [
        { id: 'AUDIO_FIRST', title: '음성 200ms 먼저', icon: '🎧 ⏩', soa: -400 },
        { id: 'SIMULTANEOUS', title: '시각/음성 동시', icon: '⚖️', soa: 0 },
        { id: 'VISUAL_FIRST', title: '시각 200ms 먼저', icon: '🎨 ⏩', soa: 200 }
    ],
    TRIAL_DURATION_MS: 2500,
    FEEDBACK_MS: 500,
    TRIAL_COUNT: 60
};

// --- Helper Functions ---
function generateTrials(blockType, count = 60) {
    const trials = [];
    for (let i = 0; i < count; i++) {
        const colorIdx = Math.floor(Math.random() * COLORS.length);
        const wordIdx = Math.floor(Math.random() * COLORS.length);
        const audioIdx = Math.floor(Math.random() * COLORS.length);
        
        let targetKey = '';
        if (blockType === 'COLOR') targetKey = COLORS[colorIdx].key;
        else if (blockType === 'MEANING') targetKey = COLORS[wordIdx].key;
        else if (blockType === 'AUDIO') targetKey = COLORS[audioIdx].key;
        
        trials.push({
            id: i,
            text: COLORS[wordIdx].name,
            color: COLORS[colorIdx].hex,
            audioText: COLORS[audioIdx].name,
            targetKey: targetKey
        });
    }
    return trials;
}

// --- Audio System ---
class AudioSystem {
    constructor() {
        this.synth = window.speechSynthesis;
        this.voice = null;
        this.init();
    }
    init() {
        const loadVoices = () => {
            const voices = this.synth.getVoices();
            this.voice = voices.find(v => v.lang === 'ko-KR' || v.lang.includes('ko')) || voices[0];
        };
        if (this.synth.onvoiceschanged !== undefined) {
            this.synth.onvoiceschanged = loadVoices;
        }
        loadVoices();
    }
    speak(text) {
        return new Promise((resolve) => {
            if (!this.synth) {
                resolve();
                return;
            }
            this.synth.cancel();
            
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.voice = this.voice;
            utterance.rate = 1.2;
            
            let resolved = false;
            const finish = () => {
                if (!resolved) {
                    resolved = true;
                    resolve();
                }
            };

            utterance.onstart = finish;
            setTimeout(finish, 150);
            this.synth.speak(utterance);
        });
    }
}
const audioSystem = new AudioSystem();

// --- Main App Logic ---
class StroopApp {
    constructor() {
        this.currentBlockIdx = 0;
        this.currentTimingIdx = 0;
        this.trials = [];
        this.currentTrialIdx = 0;
        this.state = 'START'; // START, MENU, TIMING_MENU, INSTRUCTIONS, TASK, FEEDBACK, RESULTS
        this.results = [];
        this.startTime = 0;
        this.canRespond = false;
        
        this.el = {
            content: document.getElementById('screen-content')
        };
        this.init();
    }
    init() {
        window.addEventListener('keydown', (e) => this.handleInput(e.key.toLowerCase()));
        this.render();
    }
    setState(newState) {
        this.state = newState;
        this.render();
    }
    render() {
        this.el.content.innerHTML = '';
        const container = document.createElement('div');
        container.className = this.state === 'TASK' ? 'instant' : 'fade-in';
        
        switch (this.state) {
            case 'START':
                container.innerHTML = `
                    <h1>Visual Audio Stroop Task</h1>
                    <p class="description">인지 조절 능력을 측정하는 검사입니다.<br>최대한 빠르고 정확하게 응답해 주세요.</p>
                    <button class="primary" id="btn-start">검사 시작하기</button>
                `;
                setTimeout(() => {
                    const btn = document.getElementById('btn-start');
                    if(btn) btn.onclick = () => this.setState('MENU');
                }, 0);
                break;
            
            case 'MENU':
                container.innerHTML = `
                    <h1>1. 검사 모드 선택</h1>
                    <p class="description">진행하실 검사 항목을 선택해 주세요.</p>
                    <div class="menu-grid">
                        ${CONFIG.BLOCKS.map((block, idx) => `
                            <div class="menu-card" data-idx="${idx}">
                                <div class="icon">${block.icon}</div>
                                <h3>${block.title}</h3>
                                <p>${block.desc}</p>
                            </div>
                        `).join('')}
                    </div>
                `;
                setTimeout(() => {
                    const cards = document.querySelectorAll('.menu-card');
                    cards.forEach(card => {
                        card.onclick = () => {
                            this.currentBlockIdx = parseInt(card.dataset.idx);
                            this.setState('TIMING_MENU');
                        };
                    });
                }, 0);
                break;

            case 'TIMING_MENU':
                container.innerHTML = `
                    <h1>2. 자극 제시 시간 선택</h1>
                    <p class="description">시각 및 청각 자극이 나타나는 순서를 선택해 주세요.</p>
                    <div class="menu-grid">
                        ${CONFIG.TIMINGS.map((timing, idx) => `
                            <div class="menu-card" data-idx="${idx}">
                                <div class="icon">${timing.icon}</div>
                                <h3>${timing.title}</h3>
                                <p>${timing.soa === 0 ? '동시에 제시' : '200ms 먼저 제시'}</p>
                            </div>
                        `).join('')}
                    </div>
                    <button class="primary" style="margin-top: 2rem; background: #475569;" id="btn-back">뒤로 가기</button>
                `;
                setTimeout(() => {
                    const cards = document.querySelectorAll('.menu-card');
                    cards.forEach(card => {
                        card.onclick = () => {
                            this.currentTimingIdx = parseInt(card.dataset.idx);
                            this.setState('INSTRUCTIONS');
                        };
                    });
                    document.getElementById('btn-back').onclick = () => this.setState('MENU');
                }, 0);
                break;

            case 'INSTRUCTIONS':
                const block = CONFIG.BLOCKS[this.currentBlockIdx];
                const timing = CONFIG.TIMINGS[this.currentTimingIdx];
                container.innerHTML = `
                    <h1>${block.title} 지침</h1>
                    <p class="description">${block.desc}</p>
                    <p class="description" style="color: var(--color-blue); font-weight: 700;">현재 설정: ${timing.title}</p>
                    <p class="description" style="margin-top: 1rem;">아래의 <b>색상 버튼을 마우스로 클릭</b>하여 응답하세요.</p>
                    <div class="response-buttons" style="pointer-events: none; opacity: 0.8; margin-bottom: 2rem;">
                        ${COLORS.map(c => `<div class="color-btn" data-color="${c.id}"></div>`).join('')}
                    </div>
                    <button class="primary" id="btn-begin">준비되었습니다</button>
                    <button class="primary" style="margin-top: 1rem; background: #475569; display: block; margin-left: auto; margin-right: auto;" id="btn-back-timing">뒤로 가기</button>
                `;
                setTimeout(() => {
                    document.getElementById('btn-begin').onclick = () => this.startBlock();
                    document.getElementById('btn-back-timing').onclick = () => this.setState('TIMING_MENU');
                }, 0);
                break;
            
            case 'TASK':
                const trial = this.trials[this.currentTrialIdx];
                container.innerHTML = `
                    <div class="stimulus-container">
                        <div class="mode-indicator" style="position: absolute; top: -20px; font-size: 0.9rem; color: var(--text-muted); font-weight: 700;">
                            현재 모드: ${CONFIG.BLOCKS[this.currentBlockIdx].title}
                        </div>
                        <div class="audio-icon" id="audio-icon">🔊</div>
                        <div class="word-card" style="margin-bottom: 2rem;">
                            <div class="word-display" id="word-display" style="color: transparent;">${trial.text}</div>
                        </div>
                        <div class="response-buttons" id="task-buttons">
                            ${COLORS.map(c => `<div class="color-btn" data-color="${c.id}" data-ans-key="${c.key}"></div>`).join('')}
                        </div>
                    </div>
                `;
                setTimeout(() => {
                    const btns = document.querySelectorAll('.color-btn');
                    btns.forEach(btn => {
                        btn.onclick = () => {
                            if (this.canRespond) {
                                this.handleInput(btn.dataset.ansKey);
                            }
                        };
                    });
                }, 0);
                break;
            
            case 'FEEDBACK':
                const lastResult = this.results[this.results.length - 1];
                container.innerHTML = `
                    <div class="stimulus-container">
                        <div class="feedback ${lastResult.correct ? 'good' : 'wrong'}">
                            ${lastResult.correct ? 'Good!' : 'Wrong!'}
                        </div>
                    </div>
                `;
                break;
            
            case 'RESULTS':
                const correctCount = this.results.filter(r => r.correct).length;
                const validResults = this.results.filter(r => r.correct && r.rt > 0);
                const avgRt = validResults.length > 0 
                    ? Math.floor(validResults.reduce((acc, r) => acc + r.rt, 0) / validResults.length) 
                    : 0;
                container.innerHTML = `
                    <h1>결과 리포트</h1>
                    <div class="description">${CONFIG.BLOCKS[this.currentBlockIdx].title} | ${CONFIG.TIMINGS[this.currentTimingIdx].title}</div>
                    <div class="description">
                        정답률: ${Math.round((correctCount / this.trials.length) * 100)}%<br>
                        평균 반응 속도: ${avgRt}ms
                    </div>
                    <button class="primary" id="btn-menu">메뉴로 돌아가기</button>
                `;
                setTimeout(() => {
                    const btn = document.getElementById('btn-menu');
                    if(btn) btn.onclick = () => this.setState('MENU');
                }, 0);
                break;
        }
        
        this.el.content.appendChild(container);
        
        if (this.state === 'TASK') {
            this.runTrial();
        }
    }
    startBlock() {
        const blockId = CONFIG.BLOCKS[this.currentBlockIdx].id;
        this.trials = generateTrials(blockId, CONFIG.TRIAL_COUNT);
        this.currentTrialIdx = 0;
        this.results = [];
        this.setState('TASK');
    }
    async runTrial() {
        const trial = this.trials[this.currentTrialIdx];
        const timing = CONFIG.TIMINGS[this.currentTimingIdx];
        const audioIcon = document.getElementById('audio-icon');
        const wordDisplay = document.getElementById('word-display');
        
        const soa = timing.soa;

        if (soa < 0) {
            if(audioIcon) audioIcon.classList.add('active');
            await audioSystem.speak(trial.audioText);
            await new Promise(r => setTimeout(r, Math.abs(soa)));
            if(wordDisplay) wordDisplay.style.color = trial.color;
        } else if (soa > 0) {
            if(wordDisplay) wordDisplay.style.color = trial.color;
            await new Promise(r => setTimeout(r, soa));
            if(audioIcon) audioIcon.classList.add('active');
            await audioSystem.speak(trial.audioText);
        } else {
            if(audioIcon) audioIcon.classList.add('active');
            audioSystem.speak(trial.audioText);
            if(wordDisplay) wordDisplay.style.color = trial.color;
        }
        
        this.startTime = performance.now();
        this.canRespond = true;

        this.trialTimeout = setTimeout(() => {
            if (this.canRespond) {
                this.recordResponse(null, false);
            }
        }, CONFIG.TRIAL_DURATION_MS);
    }
    handleInput(key) {
        if (!this.canRespond) return;
        if (!['a', 's', 'd', 'f'].includes(key)) return;

        clearTimeout(this.trialTimeout);
        const trial = this.trials[this.currentTrialIdx];
        const rt = performance.now() - this.startTime;
        const correct = (key === trial.targetKey);
        
        // Debugging
        const targetColor = COLORS.find(c => c.key === trial.targetKey);
        const inputColor = COLORS.find(c => c.key === key);
        console.log(`[TRIAL ${this.currentTrialIdx + 1}]`);
        console.log(`- Mode: ${CONFIG.BLOCKS[this.currentBlockIdx].title}`);
        console.log(`- Input Key: ${key} (${inputColor ? inputColor.name : 'Unknown'})`);
        console.log(`- Target Key: ${trial.targetKey} (${targetColor ? targetColor.name : 'Unknown'})`);
        console.log(`- Result: ${correct ? 'CORRECT' : 'WRONG'}`);
        
        this.recordResponse(key, correct, rt);
    }
    recordResponse(key, correct, rt = 0) {
        this.canRespond = false;
        this.results.push({ correct, rt });
        this.setState('FEEDBACK');

        setTimeout(() => {
            this.nextTrial();
        }, CONFIG.FEEDBACK_MS);
    }
    nextTrial() {
        this.currentTrialIdx++;
        if (this.currentTrialIdx < this.trials.length) {
            this.setState('TASK');
        } else {
            this.setState('RESULTS');
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new StroopApp();
});
