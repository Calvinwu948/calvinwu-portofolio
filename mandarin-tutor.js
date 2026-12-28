const form = document.getElementById('chat-form');
const promptInput = document.getElementById('prompt');
const messagesEl = document.getElementById('messages');
const sendButton = document.getElementById('send');
const clearButton = document.getElementById('clear-chat');

let history = [];
let busy = false;

function addMessage(role, text, extraClass = '') {
  const bubble = document.createElement('div');
  bubble.className = 'message ' + role + (extraClass ? ' ' + extraClass : '');
  const speaker = document.createElement('span');
  speaker.className = 'speaker';
  speaker.textContent = role === 'user' ? 'Kamu' : 'Mandarin Tutor';
  const content = document.createElement('div');
  content.textContent = text;
  bubble.append(speaker, content);
  messagesEl.appendChild(bubble);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return bubble;
}

function resetChat() {
  history = [];
  messagesEl.innerHTML = '';
  const welcome = document.createElement('div');
  welcome.className = 'welcome';
  welcome.innerHTML = '<span class="welcome-kicker">你好，Calvin！</span><h3>Mau belajar apa hari ini?</h3><p>Tulis pertanyaanmu dalam bahasa Indonesia atau Mandarin.</p><div class="suggestions"><button type="button" data-prompt="Jelaskan perbedaan 提高 dan 增加, lengkap dengan contoh kalimat dan penggunaan sehari-hari.">提高 vs 增加</button><button type="button" data-prompt="Koreksi kalimat Mandarin saya: 今天干脆把他做好吧。 Jelaskan kesalahan dan versi yang lebih alami.">Koreksi kalimat</button><button type="button" data-prompt="Ajari saya kosakata 划分 dengan pinyin, arti, 词性, contoh, 常见搭配, dan penggunaan sehari-hari.">Belajar kosakata</button><button type="button" data-prompt="Buat latihan lisan HSK 6: berikan satu teks pendek untuk saya 复述, lalu nilai jawaban saya.">Latihan HSK 6</button></div>';
  messagesEl.appendChild(welcome);
}

messagesEl.addEventListener('click', event => {
  const button = event.target.closest('[data-prompt]');
  if (!button || busy) return;
  promptInput.value = button.dataset.prompt;
  promptInput.focus();
  promptInput.dispatchEvent(new Event('input'));
});

promptInput.addEventListener('input', () => {
  promptInput.style.height = 'auto';
  promptInput.style.height = Math.min(promptInput.scrollHeight, 120) + 'px';
});

promptInput.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

clearButton.addEventListener('click', () => {
  if (busy) return;
  resetChat();
  promptInput.focus();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const text = promptInput.value.trim();
  if (!text || busy) return;

  const welcome = document.getElementById('welcome');
  if (welcome) welcome.remove();

  addMessage('user', text);
  history.push({ role: 'user', content: text });
  promptInput.value = '';
  promptInput.style.height = 'auto';
  busy = true;
  sendButton.disabled = true;
  sendButton.querySelector('span').textContent = 'Menjawab…';
  const typing = document.createElement('div');
  typing.className = 'typing';
  typing.textContent = 'Mandarin Tutor sedang berpikir…';
  messagesEl.appendChild(typing);
  messagesEl.scrollTop = messagesEl.scrollHeight;

  try {
    const response = await fetch('/api/mandarin-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history.slice(-12) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Permintaan gagal. Coba lagi sebentar.');
    if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('AI mengirim jawaban kosong. Coba ulangi.');
    history.push({ role: 'assistant', content: data.reply });
    addMessage('assistant', data.reply);
  } catch (error) {
    addMessage('assistant', error.message || 'Terjadi kesalahan. Coba lagi.', 'error');
    history.pop();
  } finally {
    typing.remove();
    busy = false;
    sendButton.disabled = false;
    sendButton.querySelector('span').textContent = 'Kirim';
    promptInput.focus();
  }
});

resetChat();