/**
 * 英語學習助手 (English Learning Assistant) - Core Logic
 */

// --- CONFIG & STATE ---
const CONFIG = {
    API_URL: 'https://openrouter.ai/api/v1/chat/completions',
    MODEL: 'google/gemini-2.0-flash-001', // 便宜且快速的 Gemini 模型
    STORAGE_KEYS: {
        API_KEY: 'eng_app_api_key',
        TOPICS: 'eng_app_topics',
        MISTAKES: 'eng_app_mistakes',
        VAULT: 'eng_app_vault',
        HISTORY: 'eng_app_history'
    }
};

pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

let state = {
    apiKey: localStorage.getItem(CONFIG.STORAGE_KEYS.API_KEY) || '',
    topics: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.TOPICS)) || [],
    mistakes: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.MISTAKES)) || [],
    vault: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.VAULT)) || [],
    chatHistory: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.HISTORY)) || [],
    activeTab: 'chat',
    isProcessing: false,
    currentQuiz: null,
    quizIndex: 0,
    quizScore: 0,
    quizAnswers: []
};

// --- DOM ELEMENTS ---
const el = {
    tabs: document.querySelectorAll('.tab-btn'),
    panels: document.querySelectorAll('.tab-panel'),
    chatMessages: document.getElementById('chat-messages'),
    chatInput: document.getElementById('chat-input'),
    sendBtn: document.getElementById('send-btn'),
    setupWarning: document.getElementById('setup-warning'),
    settingsBtn: document.getElementById('settings-btn'),
    settingsPanel: document.getElementById('settings-panel'),
    settingsOverlay: document.getElementById('settings-overlay'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    apiKeyInput: document.getElementById('api-key-input'),
    saveSettingsBtn: document.getElementById('save-settings-btn'),
    toggleKeyBtn: document.getElementById('toggle-key-btn'),
    clearAllBtn: document.getElementById('clear-all-data-btn'),
    topicsList: document.getElementById('topics-list'),
    mistakesList: document.getElementById('mistakes-list'),
    topicsCount: document.getElementById('topics-count'),
    mistakesCount: document.getElementById('mistakes-count'),
    clearLogBtn: document.getElementById('clear-log-btn'),
    logBadge: document.getElementById('log-badge'),
    
    // Quiz Elements
    quizStart: document.getElementById('quiz-start'),
    quizLoading: document.getElementById('quiz-loading'),
    quizActive: document.getElementById('quiz-active'),
    quizResults: document.getElementById('quiz-results'),
    generateQuizBtn: document.getElementById('generate-quiz-btn'),
    quizCountBtns: document.querySelectorAll('.count-btn'),
    quizNotice: document.getElementById('quiz-notice'),
    quizProgressFill: document.getElementById('quiz-progress-fill'),
    quizProgressText: document.getElementById('quiz-progress-text'),
    quizTypeBadge: document.getElementById('quiz-type-badge'),
    quizQuestionText: document.getElementById('quiz-question-text'),
    quizAnswerArea: document.getElementById('quiz-answer-area'),
    quizFeedback: document.getElementById('quiz-feedback'),
    quizSubmitBtn: document.getElementById('quiz-submit-btn'),
    quizNextBtn: document.getElementById('quiz-next-btn'),
    resultsScoreNum: document.getElementById('results-score-num'),
    resultsScoreDenom: document.getElementById('results-score-denom'),
    resultsMessage: document.getElementById('results-message'),
    resultsReview: document.getElementById('results-review'),
    retryQuizBtn: document.getElementById('retry-quiz-btn'),
    newQuizBtn: document.getElementById('new-quiz-btn'),
    noteUpload: document.getElementById('note-upload'),
    vaultList: document.getElementById('vault-list'),
    toast: document.getElementById('toast')
};

// --- INITIALIZATION ---
function init() {
    // Event Listeners
    el.tabs.forEach(tab => tab.addEventListener('click', () => switchTab(tab.dataset.tab)));
    
    el.chatInput.addEventListener('input', () => {
        el.chatInput.style.height = 'auto';
        el.chatInput.style.height = el.chatInput.scrollHeight + 'px';
        el.sendBtn.disabled = !el.chatInput.value.trim() || state.isProcessing;
    });

    el.chatInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    });

    el.sendBtn.addEventListener('click', sendMessage);
    
    // Settings logic
    el.settingsBtn.addEventListener('click', openSettings);
    el.closeSettingsBtn.addEventListener('click', closeSettings);
    el.settingsOverlay.addEventListener('click', closeSettings);
    el.saveSettingsBtn.addEventListener('click', saveSettings);
    el.toggleKeyBtn.addEventListener('click', () => {
        const type = el.apiKeyInput.type === 'password' ? 'text' : 'password';
        el.apiKeyInput.type = type;
        el.toggleKeyBtn.textContent = type === 'password' ? '👁️' : '👁️‍🗨️';
    });
    
    el.clearAllBtn.addEventListener('click', () => {
        if (confirm('確定要清除所有學習記錄與設定嗎？此動作無法復原。')) {
            localStorage.clear();
            location.reload();
        }
    });

    el.clearLogBtn.addEventListener('click', () => {
        if (confirm('確定要清除所有學習主題與錯誤記錄嗎？')) {
            state.topics = [];
            state.mistakes = [];
            saveMemory();
            renderLogs();
            showToast('記錄已清除');
        }
    });

    // Quiz logic
    el.generateQuizBtn.addEventListener('click', startQuizGeneration);
    el.quizCountBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            el.quizCountBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });
    el.quizSubmitBtn.addEventListener('click', submitAnswer);
    el.quizNextBtn.addEventListener('click', nextQuestion);
    el.retryQuizBtn.addEventListener('click', () => startQuiz(state.currentQuiz));
    el.newQuizBtn.addEventListener('click', () => {
        showPanel(el.quizStart);
        showPanel(el.tabQuiz);
    });

    el.noteUpload.addEventListener('change', handleNoteUpload);

    // Load initial data
    if (!state.apiKey) {
        el.setupWarning.classList.remove('hidden');
    }
    
    renderHistory();
    renderLogs();
    updateLogBadge();
}

// --- TAB SYSTEM ---
function switchTab(tabId) {
    el.tabs.forEach(btn => btn.classList.toggle('active', btn.dataset.tab === tabId));
    el.panels.forEach(panel => panel.classList.toggle('active', panel.id === `tab-${tabId}`));
    state.activeTab = tabId;
    
    if (tabId === 'log') {
        renderLogs();
        updateLogBadge(true); // Clear badge
    }
}

function showPanel(panelEl) {
    [el.quizStart, el.quizLoading, el.quizActive, el.quizResults].forEach(p => p.classList.add('hidden'));
    panelEl.classList.remove('hidden');
}

// --- CHAT LOGIC ---
async function sendMessage() {
    const text = el.chatInput.value.trim();
    if (!text || state.isProcessing) return;
    
    if (!state.apiKey) {
        showToast('請先設定 API 金鑰');
        openSettings();
        return;
    }

    // Add user message
    addMessage('user', text);
    el.chatInput.value = '';
    el.chatInput.style.height = 'auto';
    el.sendBtn.disabled = true;
    
    state.isProcessing = true;
    
    try {
        const aiResponse = await callAI(text);
        processAIResponse(aiResponse);
    } catch (error) {
        console.error(error);
        addMessage('ai', `❌ 錯誤: ${error.message || '無法連接到 AI 服務。'}`);
    } finally {
        state.isProcessing = false;
        el.sendBtn.disabled = false;
    }
}

function addMessage(role, text, skipSave = false) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role}-message`;
    msgDiv.innerHTML = `
        <div class="message-avatar">${role === 'user' ? '👤' : '🤖'}</div>
        <div class="message-bubble">${formatMarkdown(text)}</div>
    `;
    el.chatMessages.appendChild(msgDiv);
    el.chatMessages.scrollTop = el.chatMessages.scrollHeight;
    
    if (!skipSave) {
        state.chatHistory.push({ role, text, time: Date.now() });
        localStorage.setItem(CONFIG.STORAGE_KEYS.HISTORY, JSON.stringify(state.chatHistory.slice(-50)));
    }
}

function formatMarkdown(text) {
    // Simple formatter for bold and code
    return text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/`(.*?)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br>');
}

async function callAI(userInput, customSystemPrompt = null) {
    const vaultContext = state.vault.length > 0 
        ? `\n\nSTUDENT NOTES VAULT (Reference these if relevant):\n${state.vault.slice(0, 5).map(v => v.summary).join('\n---\n')}`
        : '';

    // Build history for context
    const messages = [
        { role: 'system', content: (customSystemPrompt || `
You are a friendly, expert English tutor.
Respond in Traditional Chinese (繁體中文) but use English for examples and terminology.
Help the user with vocabulary, grammar, and pronunciation.

CRITICAL INSTRUCTION:
After your helpful response, you MUST provide a JSON block enclosed in <DATA> tags that summarizes the learning point and any user errors.
If the user's English input had errors, list them.
Example format:
<DATA>
{
  "topic": "Difference between 'much' and 'many'",
  "mistakes": [
    {"original": "I have much friends", "corrected": "I have many friends", "explanation": "Friends is a countable noun."}
  ]
}
</DATA>

If no mistakes, "mistakes" should be an empty array [].
"topic" should be a short phrase in Traditional Chinese.`) + vaultContext },
        ...state.chatHistory.slice(-6).map(h => ({
            role: h.role,
            content: h.text
        })),
        { role: 'user', content: userInput }
    ];

    const response = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.apiKey.trim()}`
        },
        body: JSON.stringify({
            model: CONFIG.MODEL,
            messages: messages,
            temperature: 0.7
        })
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message || 'API 請求失敗');
    
    return data.choices[0].message.content;
}

function processAIResponse(fullText) {
    // Extract JSON data
    const dataMatch = fullText.match(/<DATA>([\s\S]*?)<\/DATA>/);
    let cleanText = fullText.replace(/<DATA>[\s\S]*?<\/DATA>/, '').trim();
    
    addMessage('ai', cleanText);

    if (dataMatch) {
        try {
            const data = JSON.parse(dataMatch[1].trim());
            if (data.topic) {
                state.topics.unshift({ text: data.topic, date: Date.now() });
            }
            if (data.mistakes && data.mistakes.length > 0) {
                data.mistakes.forEach(m => {
                    state.mistakes.unshift({ ...m, date: Date.now() });
                });
            }
            saveMemory();
            updateLogBadge();
        } catch (e) {
            console.error("Failed to parse AI data", e);
        }
    }
}

// --- MEMORY & LOGS ---
function saveMemory() {
    localStorage.setItem(CONFIG.STORAGE_KEYS.TOPICS, JSON.stringify(state.topics.slice(0, 50)));
    localStorage.setItem(CONFIG.STORAGE_KEYS.MISTAKES, JSON.stringify(state.mistakes.slice(0, 50)));
    localStorage.setItem(CONFIG.STORAGE_KEYS.VAULT, JSON.stringify(state.vault.slice(0, 20)));
}

function renderLogs() {
    // Topics ... (rest omitted, will be handled in next chunk)
    // Topics
    if (state.topics.length === 0) {
        document.getElementById('topics-empty').classList.remove('hidden');
        el.topicsList.innerHTML = '';
        el.topicsList.appendChild(document.getElementById('topics-empty'));
    } else {
        el.topicsList.innerHTML = state.topics.map((t, i) => `
            <div class="log-item">
                <div class="log-item-content">
                    <div>${t.text}</div>
                    <span class="log-item-date">${new Date(t.date).toLocaleDateString()}</span>
                </div>
                <button class="delete-item" onclick="deleteLog('topics', ${i})">✕</button>
            </div>
        `).join('');
    }
    el.topicsCount.textContent = state.topics.length;

    // Mistakes
    if (state.mistakes.length === 0) {
        document.getElementById('mistakes-empty').classList.remove('hidden');
        el.mistakesList.innerHTML = '';
        el.mistakesList.appendChild(document.getElementById('mistakes-empty'));
    } else {
        el.mistakesList.innerHTML = state.mistakes.map((m, i) => `
            <div class="log-item">
                <div class="log-item-content">
                    <div style="text-decoration: line-through; color: #f87171; font-size: 0.8rem;">${m.original}</div>
                    <div style="color: #4ade80; font-weight: 500;">${m.corrected}</div>
                    <div style="font-size: 0.75rem; color: #94a3b8; margin-top: 2px;">${m.explanation}</div>
                </div>
                <button class="delete-item" onclick="deleteLog('mistakes', ${i})">✕</button>
            </div>
        `).join('');
    }
    el.mistakesCount.textContent = state.mistakes.length;

    // Vault
    if (state.vault.length === 0) {
        document.getElementById('vault-empty').classList.remove('hidden');
        el.vaultList.innerHTML = '';
        el.vaultList.appendChild(document.getElementById('vault-empty'));
    } else {
        el.vaultList.innerHTML = state.vault.map((v, i) => `
            <div class="vault-item">
                <div class="vault-item-header">
                    <span class="vault-filename">📄 ${v.filename}</span>
                    <button class="delete-item" onclick="deleteLog('vault', ${i})">✕</button>
                </div>
                <div class="vault-summary">${formatMarkdown(v.summary)}</div>
                <div class="vault-date">${new Date(v.date).toLocaleDateString()}</div>
            </div>
        `).join('');
    }
}

// --- PDF & VAULT LOGIC ---
async function handleNoteUpload(e) {
    const file = e.target.files[0];
    if (!file || !file.name.endsWith('.pdf')) return;
    
    if (!state.apiKey) {
        showToast('請先設定 API 金鑰以分析筆記');
        return;
    }

    showToast('正在分析筆記內容...');
    
    try {
        const text = await extractTextFromPDF(file);
        if (!text || text.trim().length < 10) {
            throw new Error('無法從 PDF 中提取足夠文字。如果這是純手寫且未經 OCR 的檔案，請嘗試先進行 OCR 或上傳文字版 PDF。');
        }

        // Send to AI to summarize learning points
        const prompt = `
Please analyze the following student notes (extracted from a PDF) and extract key English learning points (vocabulary, grammar, examples).
Summarize them clearly in Traditional Chinese so they can be added to the student's study vault.
Ignore non-English related clutter.

Notes Content:
${text.slice(0, 5000)} // Limit context
        `;

        const summary = await callAI(prompt, "You are a specialized Note Analyzer. ");
        
        state.vault.unshift({
            filename: file.name,
            summary: summary,
            date: Date.now()
        });
        
        saveMemory();
        renderLogs();
        showToast('筆記已成功匯入知識庫！');
    } catch (err) {
        console.error(err);
        showToast('匯入失敗: ' + err.message);
    } finally {
        el.noteUpload.value = '';
    }
}

async function extractTextFromPDF(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = '';
    
    for (let i = 1; i <= Math.min(pdf.numPages, 10); i++) { // Limit to 10 pages
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const strings = content.items.map(item => item.str);
        fullText += strings.join(' ') + '\n';
    }
    
    return fullText;
}

window.deleteLog = (type, index) => {
    state[type].splice(index, 1);
    saveMemory();
    renderLogs();
};

function updateLogBadge(clear = false) {
    const total = state.topics.length + state.mistakes.length;
    if (clear || total === 0 || state.activeTab === 'log') {
        el.logBadge.classList.add('hidden');
    } else {
        el.logBadge.textContent = total > 99 ? '99+' : total;
        el.logBadge.classList.remove('hidden');
    }
}

function renderHistory() {
    state.chatHistory.forEach(msg => addMessage(msg.role, msg.text, true));
}

// --- QUIZ ENGINE ---
async function startQuizGeneration() {
    const totalPoints = state.topics.length + state.mistakes.length;
    if (totalPoints < 3) {
        showToast('請先與 AI 聊聊。累積至少 3 個學習點後才能生成測驗！');
        return;
    }

    const count = parseInt(document.querySelector('.count-btn.active').dataset.count);
    showPanel(el.quizLoading);

    try {
        const quizData = await generateQuizData(count);
        startQuiz(quizData);
    } catch (error) {
        showToast('測驗生成失敗: ' + error.message);
        showPanel(el.quizStart);
    }
}

async function generateQuizData(count) {
    const memoryContext = {
        topics: state.topics.slice(0, 10).map(t => t.text),
        mistakes: state.mistakes.slice(0, 10).map(m => ({ o: m.original, c: m.corrected, e: m.explanation })),
        vault: state.vault.slice(0, 5).map(v => v.summary)
    };

    const prompt = `
Generate ${count} English quiz questions based on the following learning history and notes vault of a student.
History:
Topics: ${JSON.stringify(memoryContext.topics)}
Mistakes: ${JSON.stringify(memoryContext.mistakes)}
Notes Vault Summaries: ${JSON.stringify(memoryContext.vault)}

Return the quiz ONLY as a valid JSON array of objects. Do not include any other text.
Each object must have:
- type: "choice" (multiple choice), "blank" (fill in the blank), or "translate" (Chinese to English)
- question: The question text (in Traditional Chinese where appropriate)
- options: (Only for "choice") Array of 4 strings
- answer: The correct answer (string)
- explanation: Short explanation in Traditional Chinese

Example:
[
  { "type": "choice", "question": "I ____ to the store yesterday.", "options": ["go", "gone", "went", "goes"], "answer": "went", "explanation": "這是過去式，應該用 went。" }
]
    `;

    const response = await fetch(CONFIG.API_URL, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${state.apiKey.trim()}`
        },
        body: JSON.stringify({
            model: CONFIG.MODEL,
            messages: [{ role: 'user', content: prompt }],
            temperature: 0.8,
            response_format: { type: "json_object" }
        })
    });

    const data = await response.json();
    if (data.error) throw new Error(data.error.message || '測驗生成失敗');
    
    let text = data.choices[0].message.content;
    const parsed = JSON.parse(text);
    // OpenRouter may return the array directly or wrapped in an object
    return Array.isArray(parsed) ? parsed : (parsed.quiz || parsed.questions || []);
}

function startQuiz(quiz) {
    state.currentQuiz = quiz;
    state.quizIndex = 0;
    state.quizScore = 0;
    state.quizAnswers = [];
    showPanel(el.quizActive);
    renderQuestion();
}

function renderQuestion() {
    const q = state.currentQuiz[state.quizIndex];
    const total = state.currentQuiz.length;
    
    el.quizProgressFill.style.width = `${((state.quizIndex + 1) / total) * 100}%`;
    el.quizProgressText.textContent = `第 ${state.quizIndex + 1} 題，共 ${total} 題`;
    
    const types = { choice: '🔢 選擇題', blank: '✍️ 填空題', translate: '🌐 翻譯題' };
    el.quizTypeBadge.textContent = types[q.type] || '📝 練習題';
    el.quizQuestionText.textContent = q.question;
    
    el.quizAnswerArea.innerHTML = '';
    el.quizFeedback.classList.add('hidden');
    el.quizSubmitBtn.classList.remove('hidden');
    el.quizNextBtn.classList.add('hidden');
    
    if (q.type === 'choice') {
        q.options.forEach(opt => {
            const btn = document.createElement('button');
            btn.className = 'option-btn';
            btn.textContent = opt;
            btn.onclick = () => {
                document.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
            };
            el.quizAnswerArea.appendChild(btn);
        });
    } else {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'quiz-input';
        input.placeholder = q.type === 'blank' ? '輸入缺少的單字...' : '輸入英文翻譯...';
        input.id = 'quiz-text-input';
        el.quizAnswerArea.appendChild(input);
        input.focus();
    }
}

function submitAnswer() {
    const q = state.currentQuiz[state.quizIndex];
    let userAnswer = '';
    
    if (q.type === 'choice') {
        const selected = document.querySelector('.option-btn.selected');
        if (!selected) {
            showToast('請選擇一個答案');
            return;
        }
        userAnswer = selected.textContent;
    } else {
        userAnswer = document.getElementById('quiz-text-input').value.trim();
        if (!userAnswer) {
            showToast('請輸入答案');
            return;
        }
    }

    const isCorrect = userAnswer.toLowerCase() === q.answer.toLowerCase();
    if (isCorrect) state.quizScore++;
    
    state.quizAnswers.push({ userAnswer, isCorrect });

    // Show feedback
    el.quizFeedback.className = isCorrect ? 'correct' : 'wrong';
    el.quizFeedback.classList.remove('hidden');
    document.getElementById('quiz-feedback-result').innerHTML = isCorrect ? '✅ 答對了！' : `❌ 答錯了！正確答案是: <strong>${q.answer}</strong>`;
    document.getElementById('quiz-feedback-explanation').textContent = q.explanation;
    
    // UI Updates
    el.quizSubmitBtn.classList.add('hidden');
    el.quizNextBtn.classList.remove('hidden');
    
    if (q.type === 'choice') {
        document.querySelectorAll('.option-btn').forEach(btn => {
            if (btn.textContent === q.answer) btn.classList.add('correct');
            else if (btn.classList.contains('selected')) btn.classList.add('wrong');
        });
    }
}

function nextQuestion() {
    state.quizIndex++;
    if (state.quizIndex < state.currentQuiz.length) {
        renderQuestion();
    } else {
        showResults();
    }
}

function showResults() {
    showPanel(el.quizResults);
    const total = state.currentQuiz.length;
    el.resultsScoreNum.textContent = state.quizScore;
    el.resultsScoreDenom.textContent = `/${total}`;
    
    const percent = (state.quizScore / total) * 100;
    if (percent === 100) el.resultsMessage.textContent = '完美！你對學習的內容掌握得非常好！🌟';
    else if (percent >= 70) el.resultsMessage.textContent = '做得很棒！大部分的內容你都記住了。👏';
    else el.resultsMessage.textContent = '繼續加油！多跟 AI 聊天練習，你會進步得很快。💪';

    el.resultsReview.innerHTML = state.currentQuiz.map((q, i) => `
        <div class="log-item" style="margin-bottom: 10px; border: 1px solid ${state.quizAnswers[i].isCorrect ? 'var(--success)' : 'var(--error)'}">
            <div class="log-item-content">
                <div style="font-size: 0.8rem; opacity: 0.7;">Q: ${q.question}</div>
                <div style="font-weight: 500;">A: ${q.answer}</div>
            </div>
        </div>
    `).join('');
}

// --- SETTINGS ---
function openSettings() {
    el.apiKeyInput.value = state.apiKey;
    el.settingsPanel.classList.add('open');
    el.settingsOverlay.style.display = 'block';
}

function closeSettings() {
    el.settingsPanel.classList.remove('open');
    el.settingsOverlay.style.display = 'none';
}

function saveSettings() {
    const key = el.apiKeyInput.value.trim();
    if (key) {
        state.apiKey = key;
        localStorage.setItem(CONFIG.STORAGE_KEYS.API_KEY, key);
        el.setupWarning.classList.add('hidden');
        showToast('設定已儲存');
        closeSettings();
    } else {
        showToast('請輸入有效金鑰');
    }
}

// --- UTILS ---
function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('hidden');
    setTimeout(() => el.toast.classList.add('hidden'), 3000);
}

// Start app
init();
