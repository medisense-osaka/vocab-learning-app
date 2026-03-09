/* ========================================
   VocabForge — Word Data Manager
   localStorage CRUD + SRS metadata
   ======================================== */

const WordManager = (() => {
    const STORAGE_KEY = 'vocabforge_words';
    const HISTORY_KEY = 'vocabforge_history';
    const STREAK_KEY = 'vocabforge_streak';

    // SRS intervals in days
    const SRS_INTERVALS = [0, 1, 3, 7, 14, 30];

    // --- Data Access ---
    function getAllWords() {
        const data = localStorage.getItem(STORAGE_KEY);
        return data ? JSON.parse(data) : [];
    }

    function saveAllWords(words) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(words));
    }

    // --- CRUD ---
    function addWord(word, meaning, example = '') {
        const words = getAllWords();
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const newWord = {
            id,
            word: word.trim(),
            meaning: meaning.trim(),
            example: example.trim(),
            level: 0,              // SRS level (0 = new, 1-5 = learning, 6 = mastered)
            nextReview: null,      // ISO timestamp
            lastReview: null,
            correctCount: 0,
            wrongCount: 0,
            createdAt: new Date().toISOString()
        };
        words.push(newWord);
        saveAllWords(words);
        return newWord;
    }

    function addWords(wordPairs) {
        const words = getAllWords();
        const added = [];
        wordPairs.forEach(({ word, meaning, example }) => {
            if (!word || !meaning) return;
            const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
            const newWord = {
                id,
                word: word.trim(),
                meaning: meaning.trim(),
                example: (example || '').trim(),
                level: 0,
                nextReview: null,
                lastReview: null,
                correctCount: 0,
                wrongCount: 0,
                createdAt: new Date().toISOString()
            };
            words.push(newWord);
            added.push(newWord);
        });
        saveAllWords(words);
        return added;
    }

    function updateWord(id, updates) {
        const words = getAllWords();
        const idx = words.findIndex(w => w.id === id);
        if (idx === -1) return null;
        Object.assign(words[idx], updates);
        saveAllWords(words);
        return words[idx];
    }

    function deleteWord(id) {
        const words = getAllWords().filter(w => w.id !== id);
        saveAllWords(words);
    }

    function getWordById(id) {
        return getAllWords().find(w => w.id === id) || null;
    }

    // --- SRS Logic ---
    function markCorrect(id) {
        const words = getAllWords();
        const idx = words.findIndex(w => w.id === id);
        if (idx === -1) return;

        const w = words[idx];
        w.level = Math.min(w.level + 1, SRS_INTERVALS.length - 1);
        w.correctCount++;
        w.lastReview = new Date().toISOString();

        const daysUntilNext = SRS_INTERVALS[w.level] || 30;
        const next = new Date();
        next.setDate(next.getDate() + daysUntilNext);
        next.setHours(0, 0, 0, 0);
        w.nextReview = next.toISOString();

        saveAllWords(words);
        recordStudy('correct');
        return w;
    }

    function markWrong(id) {
        const words = getAllWords();
        const idx = words.findIndex(w => w.id === id);
        if (idx === -1) return;

        const w = words[idx];
        w.level = Math.max(w.level - 1, 0);
        w.wrongCount++;
        w.lastReview = new Date().toISOString();

        // Review again tomorrow
        const next = new Date();
        next.setDate(next.getDate() + 1);
        next.setHours(0, 0, 0, 0);
        w.nextReview = next.toISOString();

        saveAllWords(words);
        recordStudy('wrong');
        return w;
    }

    // --- Queries ---
    function getReviewWords() {
        const now = new Date();
        now.setHours(23, 59, 59, 999);
        return getAllWords().filter(w => {
            if (w.level === 0 && w.nextReview === null) return false; // Unlearned
            if (!w.nextReview) return false;
            return new Date(w.nextReview) <= now;
        });
    }

    function getNewWords(count = 10) {
        return getAllWords()
            .filter(w => w.level === 0 && w.nextReview === null)
            .slice(0, count);
    }

    function getStats() {
        const words = getAllWords();
        const newCount = words.filter(w => w.level === 0 && w.nextReview === null).length;
        const learningCount = words.filter(w => w.level > 0 && w.level < SRS_INTERVALS.length - 1).length;
        const masteredCount = words.filter(w => w.level >= SRS_INTERVALS.length - 1).length;
        // Words at level 0 but with a nextReview set are "in review" (got wrong)
        const inReviewCount = words.filter(w => w.level === 0 && w.nextReview !== null).length;

        return {
            total: words.length,
            new: newCount,
            learning: learningCount + inReviewCount,
            mastered: masteredCount,
            reviewDue: getReviewWords().length,
            streak: getStreak()
        };
    }

    function getStatus(word) {
        if (word.level === 0 && word.nextReview === null) return 'new';
        if (word.level >= SRS_INTERVALS.length - 1) return 'mastered';
        return 'learning';
    }

    // --- Study History ---
    function recordStudy(result) {
        const history = getHistory();
        const today = todayKey();
        if (!history[today]) {
            history[today] = { correct: 0, wrong: 0 };
        }
        history[today][result]++;
        localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
        updateStreak();
    }

    function getHistory() {
        const data = localStorage.getItem(HISTORY_KEY);
        return data ? JSON.parse(data) : {};
    }

    function getLast7Days() {
        const history = getHistory();
        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const key = dateKey(d);
            const dayName = d.toLocaleDateString('ja-JP', { weekday: 'short' });
            days.push({
                key,
                label: dayName,
                correct: history[key]?.correct || 0,
                wrong: history[key]?.wrong || 0,
                total: (history[key]?.correct || 0) + (history[key]?.wrong || 0)
            });
        }
        return days;
    }

    // --- Streak ---
    function getStreak() {
        const data = localStorage.getItem(STREAK_KEY);
        if (!data) return 0;
        const { count, lastDate } = JSON.parse(data);
        const today = todayKey();
        const yesterday = dateKey(new Date(Date.now() - 86400000));
        if (lastDate === today || lastDate === yesterday) return count;
        return 0;
    }

    function updateStreak() {
        const data = localStorage.getItem(STREAK_KEY);
        const today = todayKey();
        let count = 1;
        if (data) {
            const prev = JSON.parse(data);
            const yesterday = dateKey(new Date(Date.now() - 86400000));
            if (prev.lastDate === today) {
                count = prev.count;
            } else if (prev.lastDate === yesterday) {
                count = prev.count + 1;
            }
        }
        localStorage.setItem(STREAK_KEY, JSON.stringify({ count, lastDate: today }));
    }

    // --- Export / Import ---
    function exportData() {
        return JSON.stringify({
            words: getAllWords(),
            history: getHistory(),
            streak: JSON.parse(localStorage.getItem(STREAK_KEY) || '{}'),
            exportedAt: new Date().toISOString()
        }, null, 2);
    }

    function importData(jsonString) {
        try {
            const data = JSON.parse(jsonString);
            if (!data.words || !Array.isArray(data.words)) throw new Error('Invalid format');
            saveAllWords(data.words);
            if (data.history) localStorage.setItem(HISTORY_KEY, JSON.stringify(data.history));
            if (data.streak) localStorage.setItem(STREAK_KEY, JSON.stringify(data.streak));
            return data.words.length;
        } catch (e) {
            throw new Error('インポートに失敗しました: ' + e.message);
        }
    }

    // --- Helpers ---
    function todayKey() {
        return dateKey(new Date());
    }

    function dateKey(date) {
        return date.toISOString().split('T')[0];
    }

    // Fisher-Yates shuffle
    function shuffle(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    return {
        getAllWords,
        addWord,
        addWords,
        updateWord,
        deleteWord,
        getWordById,
        markCorrect,
        markWrong,
        getReviewWords,
        getNewWords,
        getStats,
        getStatus,
        getLast7Days,
        exportData,
        importData,
        shuffle
    };
})();
