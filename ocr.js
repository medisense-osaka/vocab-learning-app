/* ========================================
   VocabForge — OCR Module (Tesseract.js)
   ======================================== */

const OCRModule = (() => {
    let worker = null;

    async function initWorker() {
        if (worker) return worker;
        const statusEl = document.getElementById('ocr-status');
        if (statusEl) {
            statusEl.querySelector('span').textContent = 'OCRエンジンを起動中...';
        }

        worker = await Tesseract.createWorker('eng+jpn', 1, {
            logger: (m) => {
                if (m.status === 'recognizing text' && statusEl) {
                    const pct = Math.round(m.progress * 100);
                    statusEl.querySelector('span').textContent = `文字を認識中... ${pct}%`;
                }
            }
        });
        return worker;
    }

    async function recognizeImage(imageSource) {
        const w = await initWorker();
        const { data } = await w.recognize(imageSource);
        return data;
    }

    function parseWordPairs(ocrText) {
        const lines = ocrText.split('\n')
            .map(l => l.trim())
            .filter(l => l.length > 0);

        const pairs = [];

        for (const line of lines) {
            // Try common delimiters: tab, multiple spaces, colon, dash/arrow, slash
            let parts = null;

            // Tab separated
            if (line.includes('\t')) {
                parts = line.split('\t').map(s => s.trim()).filter(s => s);
            }
            // Colon separated (e.g. "word : 意味")
            else if (line.includes(':') || line.includes('：')) {
                parts = line.split(/[:：]/).map(s => s.trim()).filter(s => s);
            }
            // Arrow / dash separated (e.g. "word → 意味" or "word - 意味")
            else if (line.match(/[→⇒＝=\-—–]/)) {
                parts = line.split(/[→⇒＝=\-—–]/).map(s => s.trim()).filter(s => s);
            }
            // Multiple spaces (3+)
            else if (line.match(/\s{3,}/)) {
                parts = line.split(/\s{3,}/).map(s => s.trim()).filter(s => s);
            }
            // Try to split English and Japanese parts
            else {
                const match = line.match(/^([a-zA-Z\s'-]+)\s+(.+)$/);
                if (match) {
                    parts = [match[1].trim(), match[2].trim()];
                }
            }

            if (parts && parts.length >= 2) {
                // Determine which is English and which is Japanese
                const hasJapanese = (s) => /[\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]/.test(s);
                const isEnglish = (s) => /^[a-zA-Z\s'-]+$/.test(s);

                let word = '', meaning = '';
                if (isEnglish(parts[0]) && hasJapanese(parts[1])) {
                    word = parts[0];
                    meaning = parts[1];
                } else if (hasJapanese(parts[0]) && isEnglish(parts[1])) {
                    word = parts[1];
                    meaning = parts[0];
                } else {
                    // Default: first part = word, second = meaning
                    word = parts[0];
                    meaning = parts[1];
                }

                pairs.push({ word, meaning, example: '' });
            } else if (line.length > 0) {
                // Single word/phrase line — add as word with empty meaning for user to fill
                const isEnglishLine = /^[a-zA-Z\s'-]+$/.test(line);
                if (isEnglishLine && line.length < 40) {
                    pairs.push({ word: line, meaning: '', example: '' });
                }
            }
        }

        return pairs;
    }

    async function processImage(imageSource) {
        const data = await recognizeImage(imageSource);
        const pairs = parseWordPairs(data.text);
        return { rawText: data.text, pairs, confidence: data.confidence };
    }

    async function terminate() {
        if (worker) {
            await worker.terminate();
            worker = null;
        }
    }

    return {
        processImage,
        parseWordPairs,
        terminate
    };
})();
