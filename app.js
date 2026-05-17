let currentUnit = null;
let currentWordIndex = 0;
let score = 0;
let wrongScore = 0; // Track incorrect answers
let synth = window.speechSynthesis;
let gameWords = []; // Randomly selected words for the current session

// Elements
const appDiv = document.getElementById('app');

// State
let phase = 0; // 0: Home, 1: Unit Select, 2: Phase 1 (Input), 3: Phase 2 (Elkonin), 4: Phase 3 (Context), 5: Phase 4 (Game), 6: Report, 20: Game Lobby, 100: Teacher Panel
let gameMode = 'match';
let currentGrade = null;
let raceWords = [];
let groupAScore = 0;
let groupBScore = 0;
let activeRaceBox = null;
let raceTimer = null;
let timeLeft = 0;

let bgMusic = new Audio();
bgMusic.loop = true;
let musicEnabled = true;

// Persistence for Teacher-created content
let customUnits = JSON.parse(localStorage.getItem('lingo_custom_units')) || [];
let isTeacher = false;

function saveCustomUnits() {
    localStorage.setItem('lingo_custom_units', JSON.stringify(customUnits));
}

function getAllUnits() {
    return [...(typeof appData !== 'undefined' ? appData.units : []), ...customUnits];
}

function playSfx(type) {
    try {
        const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = audioCtx.createOscillator();
        const gainNode = audioCtx.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioCtx.destination);

        if (type === 'correct') {
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(523.25, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.1);
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.3);
        } else if (type === 'wrong') {
            oscillator.type = 'sawtooth';
            oscillator.frequency.setValueAtTime(220, audioCtx.currentTime);
            oscillator.frequency.exponentialRampToValueAtTime(110, audioCtx.currentTime + 0.2);
            gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.4);
        } else if (type === 'click') {
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(660, audioCtx.currentTime);
            gainNode.gain.setValueAtTime(0.05, audioCtx.currentTime);
            gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.1);
            oscillator.start();
            oscillator.stop(audioCtx.currentTime + 0.1);
        } else if (type === 'congrats') {
            const notes = [523.25, 659.25, 783.99, 1046.50]; // C-E-G-C Arpeggio
            notes.forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                const gn = audioCtx.createGain();
                osc.connect(gn);
                gn.connect(audioCtx.destination);
                osc.frequency.setValueAtTime(freq, audioCtx.currentTime + i * 0.1);
                gn.gain.setValueAtTime(0.1, audioCtx.currentTime + i * 0.1);
                gn.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + i * 0.1 + 0.4);
                osc.start(audioCtx.currentTime + i * 0.1);
                osc.stop(audioCtx.currentTime + i * 0.1 + 0.4);
            });
        }
    } catch (e) { console.log("Audio not supported"); }
}

function startMusic(mode) {
    if (!musicEnabled) return;
    
    let url = '';
    if (mode === 'home') url = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3';
    else if (mode === 'match') url = 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3';
    else if (mode === 'race') {
        stopMusic();
        return;
    }
    
    if (url && bgMusic.src !== url) {
        bgMusic.src = url;
        bgMusic.volume = 0.15;
        bgMusic.play().catch(e => {
            const playOnce = () => {
                if (musicEnabled) bgMusic.play();
                document.removeEventListener('click', playOnce);
            };
            document.addEventListener('click', playOnce);
        });
    }
}

function toggleMusic() {
    musicEnabled = !musicEnabled;
    if (musicEnabled) {
        if (phase === 0) startMusic('home');
        else if (phase === 5) startMusic('match');
        else if (phase === 30) startMusic('race');
    } else {
        bgMusic.pause();
    }
    renderScreen();
}

function stopMusic() {
    bgMusic.pause();
    bgMusic.src = "";
}

function renderScreen() {
    appDiv.innerHTML = '';
    
    // Progress Bar
    if (phase >= 2 && phase <= 5) {
        const totalSteps = currentUnit.words.length * 3 + 1; // 3 phases per word + game phase
        const currentStep = currentWordIndex * 3 + (phase - 1);
        const progress = (currentStep / totalSteps) * 100;
        
        const pb = document.createElement('div');
        pb.className = 'progress-bar';
        pb.style.width = `${progress}%`;
        appDiv.appendChild(pb);
    }

    if (phase > 0 && phase !== 6 && phase !== 30 && phase < 100) {
        const homeBtn = document.createElement('button');
        homeBtn.innerHTML = '🏠 Ana Menü';
        homeBtn.className = 'btn';
        homeBtn.style.position = 'absolute';
        homeBtn.style.top = '15px';
        homeBtn.style.left = '20px';
        homeBtn.style.padding = '10px 15px';
        homeBtn.style.fontSize = '1.2rem';
        homeBtn.style.margin = '0';
        homeBtn.style.zIndex = '50';
        homeBtn.style.background = 'white';
        homeBtn.style.color = 'var(--primary)';
        homeBtn.style.boxShadow = '0 5px 15px rgba(0,0,0,0.1)';
        homeBtn.onclick = resetApp;
        appDiv.appendChild(homeBtn);
    }

    const screenDiv = document.createElement('div');
    screenDiv.className = 'screen active';

    if (phase === 0) {
        startMusic('home');
        // Home Screen
        screenDiv.innerHTML = `
            <div style="flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; width: 100%;">
                <h1 class="home-title">LingoBox v2.0</h1>
                <p class="home-subtitle">Geleceğin Kelime Öğrenme Platformu</p>
                
                <div class="grade-grid">
                    <div class="grade-card" onclick="selectGrade(5)">5. Sınıf</div>
                    <div class="grade-card" onclick="selectGrade(6)">6. Sınıf</div>
                    <div class="grade-card" onclick="selectGrade(7)">7. Sınıf</div>
                    <div class="grade-card" onclick="selectGrade(8)">8. Sınıf</div>
                    <div class="grade-card game-room-card" onclick="goToPhase(20)">🎮 Oyun Odasına Giriş</div>
                </div>
                
                <div class="home-buttons-container">
                    <button class="btn" style="background: ${musicEnabled ? 'var(--secondary)' : '#94a3b8'};" onclick="toggleMusic()">
                        ${musicEnabled ? '🔊 Müzik Açık' : '🔇 Müzik Kapalı'}
                    </button>
                    <button class="btn" style="background: #475569;" onclick="teacherLogin()">
                        👨‍🏫 Öğretmen Girişi
                    </button>
                </div>
            </div>
        `;
    } else if (phase === 20) {
        // Games Menu
        screenDiv.innerHTML = `
            <h1 style="font-size: 3rem; color: var(--secondary);">🎮 Oyun Odası</h1>
            <p style="font-size: 1.5rem; color: var(--text-light);">Hangi oyunu oynamak istersiniz?</p>
            <div class="grade-grid">
                <div class="grade-card" style="font-size: 1.8rem;" onclick="goToGameMode('match')">Resim-Kelime Eşleştirme</div>
                <div class="grade-card" style="font-size: 1.8rem; background: linear-gradient(135deg, #f6d365 0%, #fda085 100%); color:white;" onclick="goToGameMode('race')">Kelime Yarışı (Grup Oyunu)</div>
            </div>
            <button class="btn" style="background: var(--text-light);" onclick="goToPhase(0)">Ana Menüye Dön</button>
        `;
    } else if (phase === 21) {
        // Game Grade Select
        screenDiv.innerHTML = `
            <h2>Oyun: ${gameMode === 'match' ? 'Resim-Kelime Eşleştirme' : 'Kelime Yarışı'}</h2>
            <p style="font-size: 1.5rem; color: var(--text-light);">Lütfen sınıf seviyesini seçin</p>
            <div class="grade-grid">
                <div class="grade-card" onclick="selectGameGrade(5)">5. Sınıf</div>
                <div class="grade-card" onclick="selectGameGrade(6)">6. Sınıf</div>
                <div class="grade-card" onclick="selectGameGrade(7)">7. Sınıf</div>
                <div class="grade-card" onclick="selectGameGrade(8)">8. Sınıf</div>
            </div>
            <button class="btn" onclick="goToPhase(20)">Geri</button>
        `;
    } else if (phase === 22) {
        // Game Unit Select
        screenDiv.innerHTML = `
            <h2>${currentGrade}. Sınıf Üniteleri</h2>
            <div id="game-unit-list" class="grade-grid" style="margin-top:20px;"></div>
            <button class="btn" style="margin-top:30px;" onclick="goToPhase(21)">Geri</button>
        `;
        setTimeout(() => {
            const ul = document.getElementById('game-unit-list');
            getAllUnits().filter(u => u.grade === currentGrade).forEach(u => {
                const div = document.createElement('div');
                div.className = 'grade-card';
                div.style.fontSize = '1.5rem';
                div.innerText = u.name;
                div.onclick = () => startDirectGame(u);
                ul.appendChild(div);
            });
        }, 0);
    } else if (phase === 30) {
        // Word Race Game
        screenDiv.innerHTML = `
            <div style="display:flex; justify-content: space-between; width: 100%; padding: 0 50px;">
                <h2 style="color: var(--primary); font-size: 2.5rem;">A Grubu: <span id="scoreA">${groupAScore}</span></h2>
                <h1 style="color: var(--secondary); font-size: 3rem;">Kelime Yarışı</h1>
                <h2 style="color: var(--success); font-size: 2.5rem;">B Grubu: <span id="scoreB">${groupBScore}</span></h2>
            </div>
            <div id="race-grid" style="display:grid; grid-template-columns: repeat(5, 1fr); gap: 15px; width: 100%; margin-top: 20px;">
                <!-- Boxes injected here -->
            </div>
            
            <!-- Modal -->
            <div id="race-modal" style="display:none; position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(255,255,255,0.95); z-index:100; flex-direction:column; align-items:center; justify-content:center;">
                <div id="race-timer" style="font-size: 6rem; color: #ef4444; font-weight:800; margin-bottom:20px;">10</div>
                <div id="race-word" style="font-size: 6rem; font-weight: 800; color: var(--primary); margin-bottom: 30px;"></div>
                <div style="display:flex; gap:20px;">
                    <button class="btn" style="background: var(--primary); font-size:1.5rem;" onclick="playSfx('click'); raceCorrect('A')">A Grubu Doğru</button>
                    <button class="btn" style="background: #ef4444; font-size:1.5rem;" onclick="playSfx('wrong'); raceWrong()">Bilemedi (Yanlış)</button>
                    <button class="btn" style="background: var(--success); font-size:1.5rem;" onclick="playSfx('click'); raceCorrect('B')">B Grubu Doğru</button>
                </div>
            </div>
            <button class="btn" style="position: absolute; bottom: 20px; right: 20px; background: var(--text-light);" onclick="goToPhase(20)">Çıkış</button>
        `;
        
        setTimeout(() => {
            const grid = document.getElementById('race-grid');
            raceWords.forEach((w, index) => {
                const box = document.createElement('div');
                box.className = 'grade-card';
                box.style.padding = '20px';
                box.style.display = 'flex';
                box.style.alignItems = 'center';
                box.style.justifyContent = 'center';
                if (w.revealed) {
                    box.style.background = '#e2e8f0';
                    box.style.color = '#94a3b8';
                    box.style.cursor = 'default';
                    box.innerText = w.word;
                } else {
                    box.style.background = 'linear-gradient(135deg, #f6d365 0%, #fda085 100%)';
                    box.style.color = 'white';
                    box.innerText = w.points + " Puan";
                    box.onclick = () => openRaceModal(index);
                }
                grid.appendChild(box);
            });
        }, 0);
    } else if (phase === 1) {
        // Unit Select
        screenDiv.innerHTML = `
            <h2>${currentGrade}. Sınıf Üniteleri</h2>
            <div id="unit-list" class="grade-grid" style="margin-top:20px;"></div>
            <button class="btn" style="margin-top:30px;" onclick="goToPhase(0)">Geri</button>
        `;
        setTimeout(() => {
            const ul = document.getElementById('unit-list');
            getAllUnits().filter(u => u.grade === currentGrade).forEach(u => {
                const div = document.createElement('div');
                div.className = 'grade-card';
                div.style.fontSize = '1.5rem';
                div.innerText = u.name;
                div.onclick = () => selectUnit(u);
                ul.appendChild(div);
            });
        }, 0);
    } else if (phase === 15) {
        // Word List Preview
        let listHTML = `<div style="display:flex; flex-wrap:wrap; gap:10px; justify-content:center; max-height:400px; overflow-y:auto; margin-bottom: 20px; padding: 10px;">`;
        currentUnit.words.forEach(w => {
            listHTML += `<div style="background:var(--primary-light); color:white; padding:10px 20px; border-radius:10px; font-weight:600; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">${w.word} - ${w.translation}</div>`;
        });
        listHTML += `</div>`;
        
        screenDiv.innerHTML = `
            <h2>${currentUnit.name} Kelimeleri</h2>
            <p style="font-size:1.2rem; color:var(--text-light); margin-bottom:20px;">Bu ünitede aşağıdaki kelimeleri öğreneceğiz:</p>
            ${listHTML}
            <button class="btn" onclick="goToPhase(2)">Öğrenmeye Başla! ➔</button>
            <button class="btn" style="background: var(--text-light); margin-top: 5px;" onclick="goToPhase(1)">Geri</button>
        `;
    } else if (phase === 2) {
        // Phase 1: Input (Duy-Gör-Söyle)
        const w = currentUnit.words[currentWordIndex];
        screenDiv.innerHTML = `
            <h3>Aşama 1: Duy, Gör, Söyle!</h3>
            <div class="image-container">
                <img src="${w.image}" alt="${w.word}">
            </div>
            <div class="word-display">${w.word}</div>
            <div class="translation">${w.translation}</div>
            <button class="speaker-btn" onclick="speak('${w.word}')">🔊</button>
            <div style="display: flex; gap: 15px;">
                <button class="btn" style="background: var(--text-light); margin: 0;" onclick="previousWord()">Geri</button>
                <button class="btn" style="margin: 0;" onclick="goToPhase(3)">Sonraki Aşama ➔</button>
            </div>
        `;
        speak(w.word);
    } else if (phase === 3) {
        // Phase 2: Elkonin Boxes
        const w = currentUnit.words[currentWordIndex];
        screenDiv.innerHTML = `
            <h3>Aşama 2: Kelimeyi Tamamla!</h3>
            <div class="boxes-container" id="boxes"></div>
            <div class="letters-container" id="letters"></div>
            <div style="display: flex; gap: 15px; align-items: center; margin-top: 20px;">
                <button class="btn" style="background: var(--text-light); margin: 0;" onclick="goToPhase(2)">Geri</button>
                <button class="btn" id="nextBtn" style="display:none; margin: 0;" onclick="goToPhase(4)">Harika! Sonraki Aşama ➔</button>
            </div>
        `;
        setTimeout(() => setupElkonin(w.word.toUpperCase()), 0);
    } else if (phase === 4) {
        // Phase 3: Context
        const w = currentUnit.words[currentWordIndex];
        screenDiv.innerHTML = `
            <h3>Aşama 3: Cümle İçinde Kullanım</h3>
            <div class="image-container">
                <img src="${w.image}" alt="${w.word}">
            </div>
            <div class="sentence-display">${w.sentence}</div>
            <div class="sentence-translation">${w.sentenceTranslation}</div>
            <button class="speaker-btn" id="contextSpeakBtn">🔊</button>
            <div style="display: flex; gap: 15px;">
                <button class="btn" style="background: var(--text-light); margin: 0;" onclick="goToPhase(3)">Geri</button>
                <button class="btn" style="margin: 0;" onclick="nextWord()">Anladım ➔</button>
            </div>
        `;
        setTimeout(() => {
            const btn = document.getElementById('contextSpeakBtn');
            if (btn) btn.onclick = () => speak(w.sentence);
        }, 0);
        speak(w.sentence);
    } else if (phase === 5) {
        // Phase 4: Mini Game
        screenDiv.innerHTML = `
            <div class="game-stats">
                <div class="stat-item correct">Doğru: ${score}</div>
                <div class="stat-item wrong">Yanlış: ${wrongScore}</div>
                <div class="stat-item counter">Soru ${gameIndex + 1} / ${gameWords.length}</div>
            </div>
            <h1>Mini Oyun Zamanı!</h1>
            <p style="font-size:1.2rem; margin-bottom:15px; color: var(--text-light);">Doğru kelimeyi seç!</p>
            <div id="game-container" style="display:flex; flex-direction:column; align-items:center;"></div>
        `;
        setTimeout(() => setupMiniGame(), 0);
    } else if (phase === 6) {
        // Phase 5: Report
        const totalPlayed = gameWords.length > 0 ? gameWords.length : currentUnit.words.length;
        const ratio = score / totalPlayed;
        
        let reportHTML = `
            <h1 style="font-size: 4rem; color: var(--success);">OYUN BİTTİ! 🎉</h1>
            <h2 style="margin-bottom: 20px;">${currentUnit.name}</h2>
            <div style="background: white; padding: 30px; border-radius: 20px; box-shadow: 0 10px 30px rgba(0,0,0,0.1); margin-bottom: 30px;">
                <div style="font-size: 3rem; font-weight: 800; color: var(--primary);">${score} / ${totalPlayed}</div>
                <div style="font-size: 1.5rem; color: var(--text-light);">Doğru Cevap Sayısı</div>
            </div>
        `;
        
        if (ratio >= 0.5) {
            reportHTML += `<h1 style="color: var(--secondary); margin-bottom: 30px;">TEBRİKLER! 🥳</h1>`;
            setTimeout(() => {
                playSfx('congrats');
                shootConfetti();
            }, 500);
        } else {
            reportHTML += `<h2 style="color: var(--text-light); margin-bottom: 30px;">Biraz daha çalışarak tekrar deneyebilirsin! 😊</h2>`;
        }
        
        reportHTML += `<button class="btn" onclick="resetApp()">Ana Menüye Dön</button>`;
        screenDiv.innerHTML = reportHTML;
    } else if (phase === 100) {
        // Teacher Dashboard
        screenDiv.innerHTML = `
            <h1 style="color: var(--primary);">👨‍🏫 Öğretmen Paneli</h1>
            <p style="color: var(--text-light); margin-bottom: 20px;">Yeni ünite oluşturun veya mevcutları düzenleyin.</p>
            
            <div style="width: 100%; max-width: 600px; background: white; padding: 30px; border-radius: 20px; box-shadow: 0 10px 30px rgba(0,0,0,0.1);">
                <h3>Yeni Ünite Ekle</h3>
                <input type="text" id="new-unit-name" placeholder="Ünite Adı (Örn: Unit 5 - Travel)" style="width:100%; padding:15px; margin:10px 0; border-radius:10px; border:1px solid #ddd;">
                <select id="new-unit-grade" style="width:100%; padding:15px; margin:10px 0; border-radius:10px; border:1px solid #ddd;">
                    <option value="5">5. Sınıf</option>
                    <option value="6">6. Sınıf</option>
                    <option value="7">7. Sınıf</option>
                    <option value="8">8. Sınıf</option>
                </select>
                <button class="btn" style="width:100%; margin-top:10px;" onclick="addCustomUnit()">Üniteyi Oluştur</button>
            </div>

            <div style="margin-top: 40px; width: 100%; max-width: 600px;">
                <h3>Mevcut Özel Üniteleriniz</h3>
                <div id="custom-unit-list" style="display:flex; flex-direction:column; gap:10px; margin-top:15px;"></div>
            </div>
            
            <button class="btn" style="margin-top:40px; background: #64748b;" onclick="goToPhase(0)">Ana Menüye Dön</button>
        `;
        setTimeout(() => renderCustomUnitList(), 0);
    } else if (phase === 101) {
        // Word Editor for a specific unit
        const unit = customUnits.find(u => u.id === currentEditUnitId);
        screenDiv.innerHTML = `
            <h1 style="color: var(--secondary);">${unit.name} - Kelime Düzenleyici</h1>
            <p>Üniteye yeni kelimeler ekleyin.</p>
            
            <div style="width: 100%; max-width: 600px; background: white; padding: 30px; border-radius: 20px; margin-top:20px; box-shadow: 0 10px 30px rgba(0,0,0,0.1);">
                <input type="text" id="new-word" placeholder="Kelime (İngilizce)" style="width:100%; padding:12px; margin:5px 0; border-radius:8px; border:1px solid #ddd;">
                <input type="text" id="new-trans" placeholder="Anlamı (Türkçe)" style="width:100%; padding:12px; margin:5px 0; border-radius:8px; border:1px solid #ddd;">
                <input type="text" id="new-emoji" placeholder="Emoji (Örn: 🍎)" style="width:100%; padding:12px; margin:5px 0; border-radius:8px; border:1px solid #ddd;">
                <input type="text" id="new-sentence" placeholder="Örnek Cümle (İngilizce)" style="width:100%; padding:12px; margin:5px 0; border-radius:8px; border:1px solid #ddd;">
                <input type="text" id="new-sent-trans" placeholder="Cümle Çevirisi" style="width:100%; padding:12px; margin:5px 0; border-radius:8px; border:1px solid #ddd;">
                <button class="btn" style="width:100%; margin-top:15px; background: var(--success);" onclick="addWordToUnit()">Ekle</button>
            </div>

            <div style="margin-top: 30px; width: 100%; max-width: 800px;">
                <h3>Kelime Listesi (${unit.words.length})</h3>
                <div id="unit-words-list" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap:10px; margin-top:15px;"></div>
            </div>

            <button class="btn" style="margin-top:40px;" onclick="goToPhase(100)">Panel'e Dön</button>
        `;
        setTimeout(() => renderUnitWordsList(), 0);
    }

    appDiv.appendChild(screenDiv);
}

// Teacher Functions
function teacherLogin() {
    const pin = prompt("Öğretmen Giriş Şifresi (Varsayılan: 1234):");
    if (pin === "1234") {
        isTeacher = true;
        goToPhase(100);
    } else {
        alert("Hatalı Şifre!");
    }
}

function addCustomUnit() {
    const name = document.getElementById('new-unit-name').value;
    const grade = parseInt(document.getElementById('new-unit-grade').value);
    if (!name) return alert("Lütfen ünite adı girin.");
    
    const newUnit = {
        id: 'custom_' + Date.now(),
        grade: grade,
        name: name,
        words: []
    };
    
    customUnits.push(newUnit);
    saveCustomUnits();
    renderCustomUnitList();
    document.getElementById('new-unit-name').value = '';
}

function renderCustomUnitList() {
    const list = document.getElementById('custom-unit-list');
    list.innerHTML = '';
    customUnits.forEach(u => {
        const div = document.createElement('div');
        div.style.background = '#f8fafc';
        div.style.padding = '15px';
        div.style.borderRadius = '12px';
        div.style.display = 'flex';
        div.style.justifyContent = 'space-between';
        div.style.alignItems = 'center';
        div.innerHTML = `
            <div>
                <strong>${u.name}</strong> (${u.grade}. Sınıf) - ${u.words.length} Kelime
            </div>
            <div style="display:flex; gap:10px;">
                <button class="btn" style="padding:5px 12px; font-size:0.9rem; background: var(--primary);" onclick="renameUnit('${u.id}')">Adlandır</button>
                <button class="btn" style="padding:5px 12px; font-size:0.9rem; background: var(--secondary);" onclick="editUnitWords('${u.id}')">Kelimeler</button>
                <button class="btn" style="padding:5px 12px; font-size:0.9rem; background: #ef4444;" onclick="deleteUnit('${u.id}')">Sil</button>
            </div>
        `;
        list.appendChild(div);
    });
}

function renameUnit(id) {
    const unit = customUnits.find(u => u.id === id);
    const newName = prompt("Ünite için yeni isim girin:", unit.name);
    if (newName && newName !== unit.name) {
        unit.name = newName;
        saveCustomUnits();
        renderCustomUnitList();
    }
}

let currentEditUnitId = null;
function editUnitWords(id) {
    currentEditUnitId = id;
    goToPhase(101);
}

function deleteUnit(id) {
    if (confirm("Bu üniteyi silmek istediğinize emin misiniz?")) {
        customUnits = customUnits.filter(u => u.id !== id);
        saveCustomUnits();
        renderCustomUnitList();
    }
}

function addWordToUnit() {
    const word = document.getElementById('new-word').value;
    const trans = document.getElementById('new-trans').value;
    const emoji = document.getElementById('new-emoji').value;
    const sent = document.getElementById('new-sentence').value;
    const sentTrans = document.getElementById('new-sent-trans').value;
    
    if (!word || !trans) return alert("Kelime ve anlamı zorunludur.");
    
    const unit = customUnits.find(u => u.id === currentEditUnitId);
    unit.words.push({
        word: word,
        translation: trans,
        image: getImg(word, emoji || '📝'),
        sentence: sent || "Example sentence.",
        sentenceTranslation: sentTrans || "Örnek cümle."
    });
    
    saveCustomUnits();
    renderUnitWordsList();
    
    // Clear inputs
    ['new-word', 'new-trans', 'new-emoji', 'new-sentence', 'new-sent-trans'].forEach(id => {
        document.getElementById(id).value = '';
    });
}

function renderUnitWordsList() {
    const container = document.getElementById('unit-words-list');
    const unit = customUnits.find(u => u.id === currentEditUnitId);
    container.innerHTML = '';
    unit.words.forEach((w, index) => {
        const div = document.createElement('div');
        div.style.background = 'white';
        div.style.border = '1px solid #ddd';
        div.style.padding = '10px';
        div.style.borderRadius = '8px';
        div.style.textAlign = 'center';
        div.innerHTML = `
            <div style="font-size:1.2rem; font-weight:700;">${w.word}</div>
            <div style="font-size:0.8rem; color:#666; margin-bottom:5px;">${w.translation}</div>
            <div style="display:flex; justify-content:center; gap:5px;">
                <button style="background:none; border:none; color:var(--primary); cursor:pointer; font-size:0.8rem;" onclick="editWord(${index})">✏️ Düzenle</button>
                <button style="background:none; border:none; color:red; cursor:pointer; font-size:0.8rem;" onclick="deleteWord(${index})">🗑️ Sil</button>
            </div>
        `;
        container.appendChild(div);
    });
}

function deleteWord(index) {
    if (confirm("Bu kelimeyi silmek istediğinize emin misiniz?")) {
        const unit = customUnits.find(u => u.id === currentEditUnitId);
        unit.words.splice(index, 1);
        saveCustomUnits();
        renderUnitWordsList();
    }
}

function editWord(index) {
    const unit = customUnits.find(u => u.id === currentEditUnitId);
    const w = unit.words[index];
    
    const newWord = prompt("Kelime (İngilizce):", w.word);
    if (!newWord) return;
    
    const newTrans = prompt("Anlamı (Türkçe):", w.translation);
    if (!newTrans) return;
    
    const newEmoji = prompt("Emoji:", w.image.split('>')[0].split('<text')[1]?.split('>')[1]?.split('</text')[0] || '📝');
    
    w.word = newWord;
    w.translation = newTrans;
    w.image = getImg(newWord, newEmoji || '📝');
    
    saveCustomUnits();
    renderUnitWordsList();
}

function selectGrade(grade) {
    if (grade !== 5 && grade !== 6 && grade !== 7 && grade !== 8) {
        alert(grade + ". Sınıf içerikleri yakında eklenecek!");
        return;
    }
    currentGrade = grade;
    phase = 1;
    renderScreen();
}

function selectGameGrade(grade) {
    if (grade !== 5 && grade !== 6 && grade !== 7 && grade !== 8) {
        alert(grade + ". Sınıf içerikleri yakında eklenecek!");
        return;
    }
    currentGrade = grade;
    phase = 22;
    renderScreen();
}

function selectUnit(unit) {
    currentUnit = unit;
    currentWordIndex = 0;
    score = 0;
    phase = 15;
    renderScreen();
}

function goToPhase(p) {
    phase = p;
    renderScreen();
}

function nextWord() {
    currentWordIndex++;
    if (currentWordIndex >= currentUnit.words.length) {
        phase = 5; // Go to mini game
    } else {
        phase = 2; // Go back to phase 1 for next word
    }
    renderScreen();
}

function previousWord() {
    if (currentWordIndex > 0) {
        currentWordIndex--;
        phase = 2;
    } else {
        phase = 15;
    }
    renderScreen();
}

function speak(text) {
    if (synth.speaking) {
        synth.cancel();
    }
    const utterThis = new SpeechSynthesisUtterance(text);
    utterThis.lang = 'en-US';
    utterThis.rate = 0.9;
    
    const voices = synth.getVoices();
    const enVoice = voices.find(v => v.lang === 'en-US' || v.lang === 'en-GB');
    if (enVoice) utterThis.voice = enVoice;
    
    synth.speak(utterThis);
}

// Elkonin Logic
function setupElkonin(word) {
    const boxesContainer = document.getElementById('boxes');
    const lettersContainer = document.getElementById('letters');
    
    const words = word.split(' ');
    let validChars = [];
    
    boxesContainer.style.display = 'flex';
    boxesContainer.style.flexWrap = 'wrap';
    boxesContainer.style.justifyContent = 'center';
    boxesContainer.style.gap = '30px';
    
    const totalChars = word.replace(/ /g, '').length;
    let boxSize = 80;
    let fontSize = 3;
    if (totalChars > 10) { boxSize = 60; fontSize = 2; }
    if (totalChars > 15) { boxSize = 45; fontSize = 1.5; }
    if (totalChars > 20) { boxSize = 35; fontSize = 1.2; }
    
    words.forEach((w, wIdx) => {
        const wordDiv = document.createElement('div');
        wordDiv.style.display = 'flex';
        wordDiv.style.gap = '8px';
        
        w.split('').forEach((char, i) => {
            validChars.push(char);
            const box = document.createElement('div');
            box.className = 'elkonin-box';
            box.style.width = boxSize + 'px';
            box.style.height = (boxSize * 1.25) + 'px';
            box.style.fontSize = fontSize + 'rem';
            box.dataset.char = char;
            
            box.addEventListener('dragover', e => e.preventDefault());
            box.addEventListener('drop', e => {
                e.preventDefault();
                if (box.classList.contains('filled')) return;
                
                const draggedChar = e.dataTransfer.getData('text/plain');
                const draggedId = e.dataTransfer.getData('id');
                
                if (draggedChar === char) {
                    box.innerText = char;
                    box.classList.add('filled');
                    document.getElementById(draggedId).style.visibility = 'hidden';
                    checkElkoninComplete(word);
                } else {
                    box.style.borderColor = 'red';
                    setTimeout(() => box.style.borderColor = 'var(--primary-light)', 500);
                }
            });
            wordDiv.appendChild(box);
        });
        boxesContainer.appendChild(wordDiv);
    });
    
    let shuffled = [...validChars].sort(() => Math.random() - 0.5);
    
    shuffled.forEach((char, i) => {
        const letter = document.createElement('div');
        letter.className = 'draggable-letter';
        letter.style.width = boxSize + 'px';
        letter.style.height = boxSize + 'px';
        letter.style.fontSize = fontSize + 'rem';
        letter.innerText = char;
        letter.draggable = true;
        letter.id = 'letter-' + i;
        
        letter.addEventListener('dragstart', e => {
            e.dataTransfer.setData('text/plain', char);
            e.dataTransfer.setData('id', letter.id);
        });
        
        // Touch event support for mobile
        let startX, startY;
        letter.addEventListener('touchstart', e => {
            const touch = e.touches[0];
            startX = touch.clientX;
            startY = touch.clientY;
            letter.style.zIndex = '1000';
            letter.style.transition = 'none';
        });

        letter.addEventListener('touchmove', e => {
            e.preventDefault();
            const touch = e.touches[0];
            const dx = touch.clientX - startX;
            const dy = touch.clientY - startY;
            letter.style.transform = `translate(${dx}px, ${dy}px) scale(1.1)`;
        });

        letter.addEventListener('touchend', e => {
            letter.style.display = 'none'; // Hide to find element below
            
            const touch = e.changedTouches[0];
            const elements = document.elementsFromPoint(touch.clientX, touch.clientY);
            
            letter.style.display = '';
            letter.style.zIndex = '';
            letter.style.transition = '';
            letter.style.transform = ''; // Reset position
            
            const dropBox = elements.find(el => el.classList.contains('elkonin-box'));
            
            if (dropBox && !dropBox.classList.contains('filled')) {
                if (char === dropBox.dataset.char) {
                    dropBox.innerText = char;
                    dropBox.classList.add('filled');
                    letter.style.visibility = 'hidden';
                    checkElkoninComplete(word);
                } else {
                    dropBox.style.borderColor = 'red';
                    setTimeout(() => dropBox.style.borderColor = 'var(--primary-light)', 500);
                }
            }
        });

        lettersContainer.appendChild(letter);
    });
}

function checkElkoninComplete(word) {
    const validCharCount = word.replace(/ /g, '').length;
    const filled = document.querySelectorAll('.elkonin-box.filled').length;
    if (filled === validCharCount) {
        document.getElementById('nextBtn').style.display = 'block';
        shootConfetti();
        speak(word);
    }
}

// Mini Game Logic
let gameIndex = 0;
function setupMiniGame() {
    const container = document.getElementById('game-container');
    container.innerHTML = '';
    
    if (gameIndex >= gameWords.length) {
        phase = 6;
        renderScreen();
        return;
    }
    
    const currentW = gameWords[gameIndex];
    
    // Update stats if they exist
    const stats = document.querySelector('.game-stats');
    if (stats) {
        stats.querySelector('.correct').innerText = `Doğru: ${score}`;
        stats.querySelector('.wrong').innerText = `Yanlış: ${wrongScore}`;
        stats.querySelector('.counter').innerText = `Soru ${gameIndex + 1} / ${gameWords.length}`;
    }
    
    const imgCont = document.createElement('div');
    imgCont.className = 'image-container';
    imgCont.innerHTML = `<img src="${currentW.image}">`;
    container.appendChild(imgCont);
    
    const optionsGrid = document.createElement('div');
    optionsGrid.className = 'game-options';
    
    let options = [currentW.word];
    let others = currentUnit.words.filter(w => w.word !== currentW.word).map(w => w.word);
    others = others.sort(() => Math.random() - 0.5).slice(0, 3);
    options = [...options, ...others].sort(() => Math.random() - 0.5);
    
    options.forEach(opt => {
        const btn = document.createElement('div');
        btn.className = 'game-option';
        btn.innerText = opt;
        btn.onclick = () => {
            if (btn.classList.contains('correct') || btn.classList.contains('wrong')) return;
            
            playSfx('click');
            if (opt === currentW.word) {
                playSfx('correct');
                btn.classList.add('correct');
                score++;
                // Update counter immediately
                document.querySelector('.correct').innerText = `Doğru: ${score}`;
                setTimeout(() => {
                    gameIndex++;
                    setupMiniGame();
                }, 800);
            } else {
                playSfx('wrong');
                btn.classList.add('wrong');
                wrongScore++;
                // Update counter immediately
                document.querySelector('.wrong').innerText = `Yanlış: ${wrongScore}`;
            }
        };
        optionsGrid.appendChild(btn);
    });
    
    container.appendChild(optionsGrid);
    startMusic('match');
}

function resetApp() {
    stopMusic();
    if (synth && synth.speaking) synth.cancel();
    if (typeof raceTimer !== 'undefined' && raceTimer) clearInterval(raceTimer);
    currentUnit = null;
    currentWordIndex = 0;
    score = 0;
    wrongScore = 0;
    gameIndex = 0;
    phase = 0;
    renderScreen();
}

function selectGameGrade(grade) {
    if (grade !== 5 && grade !== 6 && grade !== 7 && grade !== 8) {
        alert(grade + ". Sınıf içerikleri yakında eklenecek!");
        return;
    }
    currentGrade = grade;
    phase = 22;
    renderScreen();
}

function goToGameMode(mode) {
    gameMode = mode;
    goToPhase(21);
}

function startDirectGame(unit) {
    currentUnit = unit;
    if (gameMode === 'match') {
        // Randomly pick up to 20 words from the unit
        gameWords = [...unit.words].sort(() => Math.random() - 0.5).slice(0, 20);
        currentWordIndex = 0;
        score = 0;
        wrongScore = 0;
        gameIndex = 0;
        phase = 5; 
        renderScreen();
    } else if (gameMode === 'race') {
        initWordRace();
    }
}

function initWordRace() {
    groupAScore = 0;
    groupBScore = 0;
    let shuffled = [...currentUnit.words].sort(() => Math.random() - 0.5);
    raceWords = shuffled.slice(0, 20);
    
    raceWords = raceWords.map(w => ({
        ...w,
        points: [10, 20, 30, 40, 50][Math.floor(Math.random() * 5)],
        revealed: false
    }));
    
    phase = 30;
    renderScreen();
    startMusic('race');
}

function openRaceModal(index) {
    if (raceWords[index].revealed) return;
    
    activeRaceBox = index;
    const modal = document.getElementById('race-modal');
    const wordDiv = document.getElementById('race-word');
    const timerDiv = document.getElementById('race-timer');
    
    wordDiv.innerText = raceWords[index].word;
    modal.style.display = 'flex';
    
    timeLeft = 10;
    timerDiv.innerText = timeLeft;
    
    clearInterval(raceTimer);
    raceTimer = setInterval(() => {
        timeLeft--;
        timerDiv.innerText = timeLeft;
        if (timeLeft <= 0) {
            clearInterval(raceTimer);
            raceWrong();
        }
    }, 1000);
}

function raceCorrect(group) {
    clearInterval(raceTimer);
    const pts = raceWords[activeRaceBox].points;
    if (group === 'A') groupAScore += pts;
    if (group === 'B') groupBScore += pts;
    
    raceWords[activeRaceBox].revealed = true;
    closeRaceModal();
}

function raceWrong() {
    clearInterval(raceTimer);
    raceWords[activeRaceBox].revealed = true;
    closeRaceModal();
}

function closeRaceModal() {
    document.getElementById('race-modal').style.display = 'none';
    renderScreen();
}

function shootConfetti() {
    for (let i = 0; i < 50; i++) {
        const conf = document.createElement('div');
        conf.className = 'confetti';
        conf.style.left = Math.random() * 100 + 'vw';
        conf.style.backgroundColor = ['#f00', '#0f0', '#00f', '#ff0', '#f0f', '#0ff'][Math.floor(Math.random()*6)];
        conf.style.animationDuration = (Math.random() * 3 + 2) + 's';
        document.body.appendChild(conf);
        setTimeout(() => conf.remove(), 5000);
    }
}

speechSynthesis.onvoiceschanged = () => {
    synth.getVoices();
};

renderScreen();
