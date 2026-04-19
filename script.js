lucide.createIcons();

// ================= UI =================
const chatInput = document.getElementById('chatInput');
const sendBtn = document.getElementById('sendBtn');
const previewFrame = document.getElementById('previewFrame');
const tabBar = document.getElementById('tabBar');
const addFileTabBtn = document.getElementById('addFileTabBtn');
const hiddenFileInput = document.getElementById('hiddenFileInput');
const uploadPromptFileBtn = document.getElementById('uploadPromptFileBtn');

let editor;
let currentFile = null;
let files = {}; // 🔥 REAL FILE SYSTEM

// ================= API =================
const API_KEYS_URL = "https://groq-api-keys.pages.dev/apikeys.txt";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT = `
You are an AI Vibe Coder.

ALWAYS respond in JSON format:
{
  "files": [
    { "name": "index.html", "content": "..." },
    { "name": "styles.css", "content": "..." },
    { "name": "main.js", "content": "..." }
  ]
}

Rules:
- Always include index.html
- Use Tailwind + DaisyUI
- Clean modern UI
- No explanations, only JSON
`;

let apiKeys = [];
let apiKeyIndex = -1;
let messageHistory = [{ role: "system", content: SYSTEM_PROMPT }];

// ================= API KEY =================
async function initApiKeys() {
    const saved = localStorage.getItem("apiKeysJSON");
    if (saved) {
        apiKeys = JSON.parse(saved);
    } else {
        const res = await fetch(API_KEYS_URL);
        const txt = await res.text();
        apiKeys = txt.split("\n").filter(Boolean);
        localStorage.setItem("apiKeysJSON", JSON.stringify(apiKeys));
    }
}

function getNextApiKey() {
    apiKeyIndex = (apiKeyIndex + 1) % apiKeys.length;
    return apiKeys[apiKeyIndex];
}

// ================= MONACO =================
require.config({ paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.44.0/min/vs' } });

require(['vs/editor/editor.main'], function () {
    editor = monaco.editor.create(document.getElementById('monacoInstance'), {
        value: '',
        language: 'html',
        theme: 'vs-dark',
        automaticLayout: true
    });

    editor.onDidChangeModelContent(() => {
        if (currentFile) {
            files[currentFile].content = editor.getValue();
            debouncePreview();
        }
    });
});

// ================= FILE SYSTEM =================
function createTab(name, content) {
    files[name] = { content };

    const tab = document.createElement('div');
    tab.className = 'tab';
    tab.textContent = name;

    tab.onclick = () => switchFile(name);

    tabBar.insertBefore(tab, addFileTabBtn);

    if (!currentFile) switchFile(name);
}

function switchFile(name) {
    currentFile = name;

    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    [...tabBar.children].find(t => t.textContent === name)?.classList.add('active');

    const lang = name.endsWith('.css') ? 'css' :
                 name.endsWith('.js') ? 'javascript' : 'html';

    const model = monaco.editor.createModel(files[name].content, lang);
    editor.setModel(model);
}

// ================= PREVIEW =================
function buildPreviewHTML() {
    let html = files["index.html"]?.content || "";

    const css = files["styles.css"]?.content || "";
    const js = files["main.js"]?.content || "";

    return html
        .replace("</head>", `<style>${css}</style></head>`)
        .replace("</body>", `<script>${js}<\/script></body>`);
}

function updatePreview() {
    const blob = new Blob([buildPreviewHTML()], { type: "text/html" });
    previewFrame.src = URL.createObjectURL(blob);
}

// debounce
let previewTimeout;
function debouncePreview() {
    clearTimeout(previewTimeout);
    previewTimeout = setTimeout(updatePreview, 500);
}

// ================= AI =================
async function handleSend() {
    const prompt = chatInput.value.trim();
    if (!prompt) return;

    chatInput.value = '';
    messageHistory.push({ role: "user", content: prompt });

    sendBtn.innerHTML = `<i data-lucide="loader" class="animate-spin"></i>`;
    lucide.createIcons();

    try {
        const res = await fetch(GROQ_ENDPOINT, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${getNextApiKey()}`
            },
            body: JSON.stringify({
                model: "openai/gpt-oss-120b",
                messages: messageHistory
            })
        });

        const data = await res.json();
        let reply = data.choices[0].message.content;

        messageHistory.push({ role: "assistant", content: reply });

        // 🔥 SAFE JSON PARSE
        let parsed;
        try {
            parsed = JSON.parse(reply);
        } catch {
            console.warn("Bad AI JSON, fallback");
            parsed = {
                files: [{ name: "index.html", content: reply }]
            };
        }

        // CLEAR OLD FILES
        files = {};
        document.querySelectorAll('.tab').forEach(t => t.remove());

        // CREATE FILES
        parsed.files.forEach(f => createTab(f.name, f.content));

        updatePreview();

    } catch (err) {
        console.error(err);
    }

    sendBtn.innerHTML = `<i data-lucide="arrow-up"></i>`;
    lucide.createIcons();
}

// ================= FILE UPLOAD =================
uploadPromptFileBtn.onclick = () => hiddenFileInput.click();

hiddenFileInput.onchange = async (e) => {
    const fileList = [...e.target.files];

    for (const file of fileList) {
        const text = await file.text();
        createTab(file.name, text);
    }

    updatePreview();
};

// ================= EVENTS =================
sendBtn.onclick = handleSend;

chatInput.addEventListener('keypress', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
    }
});

// ================= INIT =================
initApiKeys();
