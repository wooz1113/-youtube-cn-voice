/* popup.js – YouTube CN Voice v2.0 控制面板 */

// ====== 可用语音列表 ======
const VOICES = [
  // 👉 神经网络语音（推荐，效果最自然）
  { id: 'zh-CN-XiaoxiaoNeural',  name: '晓晓 (女) 🌟',         type: 'neural' },
  { id: 'zh-CN-YunxiNeural',     name: '云希 (男)',            type: 'neural' },
  { id: 'zh-CN-YunjianNeural',   name: '云健 (男·沉稳)',       type: 'neural' },
  { id: 'zh-CN-XiaoyiNeural',    name: '晓伊 (女·温柔)',       type: 'neural' },
  { id: 'zh-CN-YunyangNeural',   name: '云扬 (男·新闻)',       type: 'neural' },
  { id: 'zh-CN-XiaohanNeural',   name: '晓涵 (女·知性)',       type: 'neural' },
  { id: 'zh-CN-XiaomoNeural',    name: '晓墨 (女·文艺)',       type: 'neural' },
  { id: 'zh-CN-XiaoruiNeural',   name: '晓瑞 (女·活力)',       type: 'neural' },
  { id: 'zh-CN-XiaoshuangNeural',name: '晓双 (儿童)',          type: 'neural' },
  { id: 'zh-CN-YunfengNeural',   name: '云枫 (男·自然)',       type: 'neural' },
  { id: 'zh-CN-YunxiaNeural',    name: '云夏 (男·少年)',       type: 'neural' },
  { id: 'zh-CN-YunzeNeural',     name: '云泽 (男·成熟)',       type: 'neural' },
  // 港台口音
  { id: 'zh-HK-HiuGaaiNeural',   name: '曉佳 (粤语·女)',       type: 'neural' },
  { id: 'zh-HK-WanLungNeural',   name: '雲龍 (粤语·男)',       type: 'neural' },
  { id: 'zh-TW-HsiaoChenNeural', name: '曉臻 (台湾·女)',       type: 'neural' },
  { id: 'zh-TW-YunJheNeural',    name: '雲哲 (台湾·男)',       type: 'neural' },
  // 标准语音
  { id: 'browser-fallback',      name: '浏览器内置语音 (回退)', type: 'fallback' },
];

// ====== Edge TTS 引擎（popup 用） ======
class PopupEdgeTTS {
  constructor() {
    this.WS_URL = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=6A5AA1D4EAFF4E9FB37E23D68491D6F4&ConnectionId=';
  }

  _dateString() {
    const d = new Date();
    const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${days[d.getUTCDay()]} ${months[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2,'0')} ${d.getUTCFullYear()} ${String(d.getUTCHours()).padStart(2,'0')}:${String(d.getUTCMinutes()).padStart(2,'0')}:${String(d.getUTCSeconds()).padStart(2,'0')} GMT+0000`;
  }

  _escapeXml(text) {
    return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  _rateToPercent(rate) {
    const p = Math.round((rate - 1) * 100);
    return p >= 0 ? `+${p}%` : `${p}%`;
  }

  async synthesize(text, voice, rate) {
    const connectionId = crypto.randomUUID();
    const requestId = crypto.randomUUID();

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.WS_URL + connectionId);
      const audioChunks = [];
      let resolved = false;

      const timeout = setTimeout(() => {
        if (!resolved) { resolved = true; ws.close(); reject(new Error('TTS 超时')); }
      }, 15000);

      ws.onopen = () => {
        const date = this._dateString();
        const config = [
          `X-Timestamp:${date}\r\n`,
          `Content-Type:application/json; charset=utf-8\r\n`,
          `Path:speech.config\r\n\r\n`,
          JSON.stringify({
            context: { synthesis: { audio: {
              metadataoptions: { sentenceBoundaryEnabled: "false", wordBoundaryEnabled: "false" },
              outputFormat: "audio-24khz-48kbitrate-mono-mp3"
            }}}
          })
        ].join('');
        ws.send(config);

        const rateP = this._rateToPercent(rate || 1.0);
        const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='zh-CN'><voice name='${voice}'><prosody pitch='+0Hz' rate='${rateP}' volume='+0%'>${this._escapeXml(text)}</prosody></voice></speak>`;
        const ssmlMsg = [
          `X-RequestId:${requestId}\r\n`,
          `Content-Type:application/ssml+xml\r\n`,
          `X-Timestamp:${date}\r\n`,
          `Path:ssml\r\n\r\n`,
          ssml
        ].join('');
        ws.send(ssmlMsg);
      };

      ws.onmessage = (event) => {
        event.data.arrayBuffer().then(buffer => {
          if (resolved) return;
          const view = new DataView(buffer);
          if (buffer.byteLength < 2) return;
          const header = view.getUint16(0, false);
          const isText = (header & 0x8000) !== 0;
          if (isText) {
            const decoder = new TextDecoder();
            const message = decoder.decode(new Uint8Array(buffer, 2));
            if (message.includes('Path:turn.end')) {
              resolved = true; clearTimeout(timeout); ws.close();
              resolve(audioChunks.length > 0 ? new Blob(audioChunks, { type: 'audio/mpeg' }) : null);
            }
          } else {
            audioChunks.push(new Uint8Array(buffer, 2));
          }
        });
      };

      ws.onerror = () => { if (!resolved) { resolved = true; clearTimeout(timeout); reject(new Error('WebSocket 连接失败')); }};
      ws.onclose = () => { if (!resolved) { resolved = true; clearTimeout(timeout); resolve(audioChunks.length > 0 ? new Blob(audioChunks, { type: 'audio/mpeg' }) : null); }};
    });
  }

  play(blob) {
    if (this._audio) { this._audio.pause(); this._audio = null; }
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    this._audio = audio;
    audio.onended = () => { URL.revokeObjectURL(url); this._audio = null; };
    audio.play().catch(() => { URL.revokeObjectURL(url); this._audio = null; });
    return audio;
  }

  stop() {
    if (this._audio) { this._audio.pause(); this._audio = null; }
  }
}

const edgeTTS = new PopupEdgeTTS();

// ====== DOM 引用 ======
document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('toggle');
  const voiceSelect = document.getElementById('voice-select');
  const modelSelect = document.getElementById('model-select');
  const rateSlider = document.getElementById('rate');
  const rateValue = document.getElementById('rate-value');
  const testBtn = document.getElementById('test');
  const statusEl = document.getElementById('status');
  const deeplKeyRow = document.getElementById('deepl-key-row');
  const baiduKeyRow = document.getElementById('baidu-key-row');
  const deeplKeyInput = document.getElementById('deepl-key');
  const baiduKeyInput = document.getElementById('baidu-key');

  // ====== 填充语音列表 ======
  VOICES.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.id;
    let badge = '';
    if (v.type === 'neural') badge = '<span class="voice-badge badge-neural">神经网络</span>';
    else if (v.type === 'fallback') badge = '<span class="voice-badge badge-fallback">回退</span>';
    opt.innerHTML = v.name + ' ' + badge;
    voiceSelect.appendChild(opt);
  });

  // ====== 加载设置 ======
  chrome.storage.local.get(
    ['enabled', 'model', 'rate', 'voice', 'deepl_api_key', 'baidu_api_key'],
    (result) => {
      toggle.checked = !!result.enabled;
      modelSelect.value = result.model || 'google';
      rateSlider.value = result.rate || 1.0;
      rateValue.textContent = `${rateSlider.value}x`;
      voiceSelect.value = result.voice || 'zh-CN-XiaoxiaoNeural';
      if (result.deepl_api_key) deeplKeyInput.value = result.deepl_api_key;
      if (result.baidu_api_key) baiduKeyInput.value = result.baidu_api_key;
      showApiKeyRow(modelSelect.value);
    }
  );

  // ====== 保存设置 ======
  function saveSettings() {
    chrome.storage.local.set({
      enabled: toggle.checked,
      model: modelSelect.value,
      rate: parseFloat(rateSlider.value),
      voice: voiceSelect.value,
      deepl_api_key: deeplKeyInput.value.trim(),
      baidu_api_key: baiduKeyInput.value.trim()
    });
  }

  function showApiKeyRow(model) {
    deeplKeyRow.style.display = model === 'deepl' ? 'block' : 'none';
    baiduKeyRow.style.display = model === 'baidu' ? 'block' : 'none';
  }

  function sendToContent(msg) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, msg).catch(() => {});
    });
  }

  // ====== 事件绑定 ======
  toggle.addEventListener('change', () => {
    saveSettings();
    sendToContent({ type: 'TOGGLE', enabled: toggle.checked });
    statusEl.textContent = toggle.checked ? '✅ 已启用' : '⏹ 已关闭';
  });

  modelSelect.addEventListener('change', () => {
    showApiKeyRow(modelSelect.value);
    saveSettings();
    sendToContent({ type: 'SETTINGS', model: modelSelect.value });
  });

  rateSlider.addEventListener('input', () => {
    rateValue.textContent = `${rateSlider.value}x`;
    saveSettings();
    sendToContent({ type: 'SETTINGS', rate: parseFloat(rateSlider.value) });
  });

  voiceSelect.addEventListener('change', () => {
    saveSettings();
    sendToContent({ type: 'SETTINGS', voice: voiceSelect.value });
  });

  deeplKeyInput.addEventListener('change', saveSettings);
  baiduKeyInput.addEventListener('change', saveSettings);

  // ====== 试听（popup 环境受限，只能用浏览器 TTS）======
  testBtn.addEventListener('click', () => {
    const rate = parseFloat(rateSlider.value);
    const testText = '你好，我是语音助手。这段文字用来测试语速效果。实时翻译使用微软神经网络语音，效果更自然。';
    statusEl.textContent = '⏳ 试听中（浏览器内置语音）...';
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(testText);
    u.lang = 'zh-CN'; u.rate = rate; u.volume = 1.0;
    const voices = speechSynthesis.getVoices();
    const zh = voices.find(v => v.lang === 'zh-CN') || voices.find(v => v.lang.startsWith('zh'));
    if (zh) u.voice = zh;
    u.onend = () => { statusEl.textContent = '✅ 试听结束（实时翻译将使用更自然的神经网络语音）'; };
    speechSynthesis.speak(u);
  });
});
