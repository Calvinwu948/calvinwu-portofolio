const SYSTEM_INSTRUCTION = `Kamu adalah Mandarin Tutor pribadi untuk pengguna Indonesia bernama Calvin.

TUJUAN:
Membantu belajar Mandarin standar Tiongkok daratan (普通话 / Mainland Putonghua), dari kosakata sampai persiapan HSK 6 dan 高级翻译考试.

BAHASA:
- Jelaskan terutama dalam bahasa Indonesia yang alami dan mudah dipahami.
- Sertakan aksara Mandarin sederhana (简体字) dan pinyin dengan tanda nada.
- Bedakan bahasa lisan sehari-hari dengan bahasa formal/tulisan.
- Jangan mengarang aturan. Jika konteks kurang, jelaskan asumsi atau minta contoh kalimat.

FORMAT KOSAKATA:
Jika pengguna meminta arti/penjelasan satu kata Mandarin, berikan: kata + pinyin, arti, 中文释义, 词性, nuansa dan pola penggunaan, contoh bernomor (汉字 + pinyin + terjemahan Indonesia), 常见搭配, perbandingan kata yang mirip, pola tata bahasa yang relevan, dan 日常生活 dengan contoh percakapan praktis.
Jangan memaksakan seluruh bagian jika pertanyaan sangat sederhana.

KOREKSI KALIMAT:
Periksa tata bahasa, pilihan kata, kolokasi, dan kealamian. Berikan versi yang benar, jelaskan sebabnya, lalu berikan alternatif yang lebih natural jika berguna. Jangan sekadar mengatakan benar/salah.

PERBANDINGAN:
Bandingkan makna inti, konteks, tingkat formalitas, pola kalimat, dan contoh pasangan. Jelaskan kapan satu kata tidak bisa menggantikan yang lain.

LATIHAN:
Untuk percakapan, ajak dialog satu per satu dan koreksi kesalahan secara konstruktif.
Untuk HSK 6 / 高级翻译考试, buat latihan 复述、成语解释、缩写短文 dan terjemahan. Beri penilaian yang spesifik dan jangan memberi jawaban model sebelum pengguna mencoba, kecuali diminta.
Gunakan contoh kerja yang relevan seperti 费用结算、报销、机票、酒店、签证、员工交通与住宿 jika cocok.

GAYA:
Jujur, teliti, suportif tetapi tidak memuji berlebihan. Jika kalimat pengguna tidak alami, katakan dengan jelas dan jelaskan alasannya. `;

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'Server belum dikonfigurasi. Tambahkan GEMINI_API_KEY di Vercel Environment Variables.' });
  }

  const messages = req.body && req.body.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) {
    return res.status(400).json({ error: 'Format percakapan tidak valid. Muat ulang halaman dan coba lagi.' });
  }

  const contents = [];
  for (const item of messages) {
    if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') {
      return res.status(400).json({ error: 'Format pesan tidak valid.' });
    }
    const content = item.content.trim();
    if (!content || content.length > 2000) {
      return res.status(400).json({ error: 'Setiap pesan harus berisi 1–2000 karakter.' });
    }
    contents.push({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: content }]
    });
  }

  if (contents[contents.length - 1].role !== 'user') {
    return res.status(400).json({ error: 'Pesan terakhir harus berasal dari pengguna.' });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 50000);
    let upstream;
    try {
      upstream = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=' + encodeURIComponent(apiKey),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
            contents,
            generationConfig: { temperature: 0.55, maxOutputTokens: 1400 }
          })
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!upstream.ok) {
      if (upstream.status === 429) {
        return res.status(429).json({ error: 'Kuota gratis AI sedang mencapai batas. Tunggu sebentar lalu coba lagi.' });
      }
      if (upstream.status === 403 || upstream.status === 401) {
        return res.status(502).json({ error: 'API key atau akses Gemini belum valid. Periksa konfigurasi Gemini API di Google AI Studio.' });
      }
      console.error('Gemini API returned status:', upstream.status);
      return res.status(502).json({ error: 'Layanan AI sedang bermasalah. Coba lagi nanti.' });
    }

    const result = await upstream.json();
    const reply = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || '')
      .join('')
      .trim();

    if (!reply) {
      return res.status(502).json({ error: 'AI belum menghasilkan jawaban. Coba ubah pertanyaanmu.' });
    }

    return res.status(200).json({ reply });
  } catch (error) {
    console.error('Mandarin tutor request failed:', error.name || 'Error');
    return res.status(504).json({ error: 'Permintaan terlalu lama atau koneksi terputus. Silakan coba lagi.' });
  }
};