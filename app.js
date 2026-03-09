/* ========================================
   VocabForge — Main Application Logic
   Screen navigation, study sessions, UI
   ======================================== */

document.addEventListener('DOMContentLoaded', () => {
    // --- Navigation ---
    const navBtns = document.querySelectorAll('.nav-btn');
    const screens = document.querySelectorAll('.screen');

    function showScreen(name) {
        screens.forEach(s => s.classList.remove('active'));
        navBtns.forEach(b => b.classList.remove('active'));
        const screen = document.getElementById(`screen-${name}`);
        const btn = document.querySelector(`.nav-btn[data-screen="${name}"]`);
        if (screen) screen.classList.add('active');
        if (btn) btn.classList.add('active');

        // Refresh content on screen show
        if (name === 'home') refreshHome();
        if (name === 'wordbook') refreshWordbook();
        if (name === 'study') refreshStudyModes();
        if (name === 'dashboard') refreshDashboard();
    }

    navBtns.forEach(btn => {
        btn.addEventListener('click', () => showScreen(btn.dataset.screen));
    });

    // --- Toast ---
    function showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    // ==========================================
    //   HOME SCREEN
    // ==========================================
    function refreshHome() {
        const stats = WordManager.getStats();
        document.getElementById('home-review-count').textContent = stats.reviewDue;
        document.getElementById('home-streak-count').textContent = stats.streak;
        document.getElementById('home-total-count').textContent = stats.total;
        document.getElementById('home-mastered-count').textContent = stats.mastered;
    }

    document.getElementById('btn-start-review').addEventListener('click', () => {
        showScreen('study');
        startSession('review');
    });

    document.getElementById('btn-start-new').addEventListener('click', () => {
        showScreen('import');
    });

    // ==========================================
    //   IMPORT SCREEN
    // ==========================================

    // Tab switching
    const tabBtns = document.querySelectorAll('.tab-btn');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`tab-content-${btn.dataset.tab}`).classList.add('active');
        });
    });

    // Upload zone
    const uploadZone = document.getElementById('upload-zone');
    const imageInput = document.getElementById('image-input');

    uploadZone.addEventListener('click', () => imageInput.click());
    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('drag-over');
    });
    uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('drag-over');
        if (e.dataTransfer.files.length > 0) {
            handleImage(e.dataTransfer.files[0]);
        }
    });

    imageInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleImage(e.target.files[0]);
        }
    });

    async function handleImage(file) {
        const preview = document.getElementById('ocr-preview');
        const previewImg = document.getElementById('preview-image');
        const ocrStatus = document.getElementById('ocr-status');
        const ocrResults = document.getElementById('ocr-results');

        // Show preview
        const url = URL.createObjectURL(file);
        previewImg.src = url;
        preview.style.display = 'block';
        ocrStatus.style.display = 'flex';
        ocrResults.style.display = 'none';
        uploadZone.style.display = 'none';

        try {
            const result = await OCRModule.processImage(file);
            ocrStatus.style.display = 'none';

            if (result.pairs.length === 0) {
                // Show raw text and let user manually create pairs
                const pairs = [{ word: '', meaning: '', example: '' }];
                renderOCRResults(pairs);
                showToast('文字は検出されましたが、単語ペアを認識できませんでした。手動で入力してください。', 'info');
            } else {
                renderOCRResults(result.pairs);
                showToast(`${result.pairs.length}件の単語を検出しました`, 'success');
            }
        } catch (err) {
            ocrStatus.style.display = 'none';
            showToast('OCR処理でエラーが発生しました', 'error');
            console.error(err);
            resetImportScreen();
        }
    }

    function renderOCRResults(pairs) {
        const ocrResults = document.getElementById('ocr-results');
        const listEl = document.getElementById('ocr-word-list');
        ocrResults.style.display = 'block';
        listEl.innerHTML = '';

        pairs.forEach((p, i) => {
            addOCRRow(p.word, p.meaning);
        });
    }

    function addOCRRow(word = '', meaning = '') {
        const listEl = document.getElementById('ocr-word-list');
        const row = document.createElement('div');
        row.className = 'ocr-word-row';
        row.innerHTML = `
            <input type="text" placeholder="英単語" value="${escapeHTML(word)}" class="ocr-input-word">
            <input type="text" placeholder="意味" value="${escapeHTML(meaning)}" class="ocr-input-meaning">
            <button class="btn-remove-row" title="削除">✕</button>
        `;
        row.querySelector('.btn-remove-row').addEventListener('click', () => row.remove());
        listEl.appendChild(row);
    }

    document.getElementById('btn-add-ocr-row').addEventListener('click', () => {
        addOCRRow();
    });

    document.getElementById('btn-save-ocr').addEventListener('click', () => {
        const rows = document.querySelectorAll('.ocr-word-row');
        const pairs = [];
        rows.forEach(row => {
            const word = row.querySelector('.ocr-input-word').value.trim();
            const meaning = row.querySelector('.ocr-input-meaning').value.trim();
            if (word && meaning) {
                pairs.push({ word, meaning, example: '' });
            }
        });

        if (pairs.length === 0) {
            showToast('英単語と意味を入力してください', 'error');
            return;
        }

        const added = WordManager.addWords(pairs);
        showToast(`${added.length}語を単語帳に追加しました！`, 'success');
        resetImportScreen();
    });

    function resetImportScreen() {
        document.getElementById('upload-zone').style.display = '';
        document.getElementById('ocr-preview').style.display = 'none';
        document.getElementById('ocr-results').style.display = 'none';
        document.getElementById('ocr-word-list').innerHTML = '';
        imageInput.value = '';
    }

    // Manual input
    document.getElementById('btn-save-manual').addEventListener('click', () => {
        const word = document.getElementById('manual-word').value.trim();
        const meaning = document.getElementById('manual-meaning').value.trim();
        const example = document.getElementById('manual-example').value.trim();

        if (!word || !meaning) {
            showToast('英単語と意味を入力してください', 'error');
            return;
        }

        WordManager.addWord(word, meaning, example);
        showToast(`「${word}」を追加しました！`, 'success');
        document.getElementById('manual-word').value = '';
        document.getElementById('manual-meaning').value = '';
        document.getElementById('manual-example').value = '';
        document.getElementById('manual-word').focus();
    });

    // ==========================================
    //   WORDBOOK SCREEN
    // ==========================================
    function refreshWordbook() {
        const listEl = document.getElementById('wordbook-list');
        const searchVal = document.getElementById('wordbook-search').value.toLowerCase();
        const filterVal = document.getElementById('wordbook-filter').value;

        let words = WordManager.getAllWords();

        // Filter
        if (filterVal !== 'all') {
            words = words.filter(w => WordManager.getStatus(w) === filterVal);
        }

        // Search
        if (searchVal) {
            words = words.filter(w =>
                w.word.toLowerCase().includes(searchVal) ||
                w.meaning.toLowerCase().includes(searchVal)
            );
        }

        if (words.length === 0) {
            listEl.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">📭</div>
                    <p>${searchVal || filterVal !== 'all' ? '条件に一致する単語がありません' : 'まだ単語が登録されていません'}</p>
                    ${!searchVal && filterVal === 'all' ? '<button class="btn btn-primary" id="btn-go-import">📸 単語を追加する</button>' : ''}
                </div>
            `;
            const goImportBtn = listEl.querySelector('#btn-go-import');
            if (goImportBtn) goImportBtn.addEventListener('click', () => showScreen('import'));
            return;
        }

        listEl.innerHTML = words.map(w => {
            const status = WordManager.getStatus(w);
            const statusText = { new: '未学習', learning: '学習中', mastered: '習得済' }[status];
            return `
                <div class="word-item" data-id="${w.id}">
                    <div class="word-info">
                        <div class="word-en">${escapeHTML(w.word)}</div>
                        <div class="word-jp">${escapeHTML(w.meaning)}</div>
                    </div>
                    <span class="word-status ${status}">${statusText}</span>
                </div>
            `;
        }).join('');

        // Click to edit
        listEl.querySelectorAll('.word-item').forEach(item => {
            item.addEventListener('click', () => openEditModal(item.dataset.id));
        });
    }

    document.getElementById('wordbook-search').addEventListener('input', refreshWordbook);
    document.getElementById('wordbook-filter').addEventListener('change', refreshWordbook);

    // Go to import from wordbook empty state
    document.getElementById('btn-go-import')?.addEventListener('click', () => showScreen('import'));

    // Export
    document.getElementById('btn-export').addEventListener('click', () => {
        const data = WordManager.exportData();
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vocabforge_backup_${new Date().toISOString().split('T')[0]}.json`;
        a.click();
        URL.revokeObjectURL(url);
        showToast('データをエクスポートしました', 'success');
    });

    // Import
    document.getElementById('btn-import-json').addEventListener('click', () => {
        document.getElementById('import-json-input').click();
    });

    document.getElementById('import-json-input').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            try {
                const count = WordManager.importData(ev.target.result);
                showToast(`${count}語をインポートしました！`, 'success');
                refreshWordbook();
            } catch (err) {
                showToast(err.message, 'error');
            }
        };
        reader.readAsText(file);
        e.target.value = '';
    });

    // ==========================================
    //   EDIT MODAL
    // ==========================================
    let editingWordId = null;

    function openEditModal(wordId) {
        const word = WordManager.getWordById(wordId);
        if (!word) return;
        editingWordId = wordId;
        document.getElementById('edit-word').value = word.word;
        document.getElementById('edit-meaning').value = word.meaning;
        document.getElementById('edit-example').value = word.example || '';
        document.getElementById('edit-modal').style.display = 'flex';
    }

    function closeEditModal() {
        document.getElementById('edit-modal').style.display = 'none';
        editingWordId = null;
    }

    document.getElementById('btn-close-modal').addEventListener('click', closeEditModal);
    document.getElementById('edit-modal').addEventListener('click', (e) => {
        if (e.target === e.currentTarget) closeEditModal();
    });

    document.getElementById('btn-save-edit').addEventListener('click', () => {
        if (!editingWordId) return;
        const word = document.getElementById('edit-word').value.trim();
        const meaning = document.getElementById('edit-meaning').value.trim();
        const example = document.getElementById('edit-example').value.trim();
        if (!word || !meaning) {
            showToast('英単語と意味を入力してください', 'error');
            return;
        }
        WordManager.updateWord(editingWordId, { word, meaning, example });
        showToast('更新しました', 'success');
        closeEditModal();
        refreshWordbook();
    });

    document.getElementById('btn-delete-word').addEventListener('click', () => {
        if (!editingWordId) return;
        if (confirm('この単語を削除しますか？')) {
            WordManager.deleteWord(editingWordId);
            showToast('削除しました', 'info');
            closeEditModal();
            refreshWordbook();
        }
    });

    // ==========================================
    //   STUDY SCREEN
    // ==========================================
    let sessionWords = [];
    let sessionIndex = 0;
    let sessionCorrect = 0;
    let sessionWrong = 0;
    let sessionMode = '';

    function refreshStudyModes() {
        const stats = WordManager.getStats();
        document.getElementById('mode-review-count').textContent = `${stats.reviewDue}語`;
        document.getElementById('mode-new-count').textContent = `${stats.new}語`;
        document.getElementById('mode-all-count').textContent = `${stats.total}語`;

        // Show mode select, hide session
        document.getElementById('study-mode-select').style.display = 'block';
        document.getElementById('study-session').style.display = 'none';
        document.getElementById('study-result').style.display = 'none';
    }

    document.getElementById('btn-mode-review').addEventListener('click', () => startSession('review'));
    document.getElementById('btn-mode-new').addEventListener('click', () => startSession('new'));
    document.getElementById('btn-mode-all').addEventListener('click', () => startSession('all'));

    function startSession(mode) {
        sessionMode = mode;
        sessionIndex = 0;
        sessionCorrect = 0;
        sessionWrong = 0;

        let words = [];
        if (mode === 'review') {
            words = WordManager.getReviewWords();
        } else if (mode === 'new') {
            words = WordManager.getNewWords(10);
        } else if (mode === 'all') {
            words = WordManager.getAllWords();
        }

        if (words.length === 0) {
            const msgs = {
                review: '今日の復習単語はありません 🎉',
                new: '未学習の単語がありません。新しい単語を追加しましょう！',
                all: '単語が登録されていません。まず単語を追加しましょう！'
            };
            showToast(msgs[mode], 'info');
            return;
        }

        sessionWords = WordManager.shuffle(words);

        const modeLabels = { review: '📝 今日の復習', new: '🆕 新規学習', all: '🔀 全体復習' };
        document.getElementById('session-mode-label').textContent = modeLabels[mode];

        document.getElementById('study-mode-select').style.display = 'none';
        document.getElementById('study-session').style.display = 'block';
        document.getElementById('study-result').style.display = 'none';

        showCard();
    }

    function showCard() {
        if (sessionIndex >= sessionWords.length) {
            showResult();
            return;
        }

        const word = sessionWords[sessionIndex];
        document.getElementById('card-word').textContent = word.word;
        document.getElementById('card-meaning').textContent = word.meaning;
        document.getElementById('card-example').textContent = word.example || '';

        document.getElementById('session-current').textContent = sessionIndex + 1;
        document.getElementById('session-total').textContent = sessionWords.length;

        const pct = ((sessionIndex) / sessionWords.length) * 100;
        document.getElementById('session-progress-bar').style.width = `${pct}%`;

        // Reset card state
        document.getElementById('card-inner').classList.remove('flipped');
        document.getElementById('answer-buttons').style.display = 'none';
    }

    // Card flip
    document.getElementById('flash-card').addEventListener('click', () => {
        const inner = document.getElementById('card-inner');
        if (!inner.classList.contains('flipped')) {
            inner.classList.add('flipped');
            document.getElementById('answer-buttons').style.display = 'flex';
        }
    });

    // Answer buttons
    document.getElementById('btn-remembered').addEventListener('click', () => {
        const word = sessionWords[sessionIndex];
        WordManager.markCorrect(word.id);
        sessionCorrect++;
        sessionIndex++;
        showCard();
    });

    document.getElementById('btn-forgot').addEventListener('click', () => {
        const word = sessionWords[sessionIndex];
        WordManager.markWrong(word.id);
        sessionWrong++;
        sessionIndex++;
        showCard();
    });

    // End session early
    document.getElementById('btn-end-session').addEventListener('click', () => {
        if (sessionIndex > 0 && confirm('セッションを終了しますか？')) {
            showResult();
        } else if (sessionIndex === 0) {
            refreshStudyModes();
        }
    });

    function showResult() {
        document.getElementById('study-session').style.display = 'none';
        document.getElementById('study-result').style.display = 'block';

        document.getElementById('result-total').textContent = sessionCorrect + sessionWrong;
        document.getElementById('result-correct').textContent = sessionCorrect;
        document.getElementById('result-wrong').textContent = sessionWrong;

        const pct = 100;
        document.getElementById('session-progress-bar').style.width = `${pct}%`;
    }

    document.getElementById('btn-back-home').addEventListener('click', () => {
        showScreen('home');
    });

    // ==========================================
    //   DASHBOARD SCREEN
    // ==========================================
    function refreshDashboard() {
        const stats = WordManager.getStats();

        // Level bars
        const total = Math.max(stats.total, 1);
        document.getElementById('bar-new').style.width = `${(stats.new / total) * 100}%`;
        document.getElementById('bar-learning').style.width = `${(stats.learning / total) * 100}%`;
        document.getElementById('bar-mastered').style.width = `${(stats.mastered / total) * 100}%`;
        document.getElementById('count-new').textContent = stats.new;
        document.getElementById('count-learning').textContent = stats.learning;
        document.getElementById('count-mastered').textContent = stats.mastered;

        // History chart
        const days = WordManager.getLast7Days();
        const maxTotal = Math.max(...days.map(d => d.total), 1);
        const chartEl = document.getElementById('history-chart');
        chartEl.innerHTML = days.map(d => {
            const h = Math.max((d.total / maxTotal) * 80, 4);
            return `
                <div class="history-bar">
                    <div class="history-bar-count">${d.total}</div>
                    <div class="history-bar-fill" style="height: ${h}px"></div>
                    <div class="history-bar-label">${d.label}</div>
                </div>
            `;
        }).join('');
    }

    // ==========================================
    //   UTILITY
    // ==========================================
    function escapeHTML(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // --- PWA Registration ---
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('service-worker.js').catch(() => { });
    }

    // --- Init ---
    refreshHome();
});
