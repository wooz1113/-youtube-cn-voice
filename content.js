// YouTube CN Voice v2.3 - 恢复翻译 + 优化语音选择

let isEnabled = false;
let currentModel = 'google';
let currentRate = 1.0;
let currentVoiceName = 'auto';
let lastSpokenText = '';
let lastSpokenTime = 0;
const DEBOUNCE_MS = 2500;

// ====== 语音初始化 ======
let cachedZhVoice = null;

function loadVoices() {
  const voices = speechSynthesis.getVoices();
  cachedZhVoice = voices.find(v => v.lang === 'zh-CN') ||
                  voices.find(v => v.lang.startsWith('zh')) || null;
  console.log(`[YouTube CN Voice] 可用中文语音: ${cachedZhVoice?.name || '无'}`);
}

if (speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = loadVoices;
setTimeout(() => loadVoices(), 1000); // Edge 延迟加载语音，稍等一下

// ====== 设置 ======
chrome.storage.local.get(['enabled', 'model', 'rate', 'voice'], (result) => {
  isEnabled = !!result.enabled;
  currentModel = result.model || 'google';
  currentRate = result.rate ?? 1.0;
  currentVoiceName = result.voice || 'auto';
  console.log('[YouTube CN Voice v2.3] 配置:', { enabled: isEnabled, model: currentModel, rate: currentRate, voice: currentVoiceName });
});

// ====== 朗读（固定使用 zh-CN 语音）======
function speakChinese(text) {
  speechSynthesis.cancel();
  
  // Edge 浏览器会优先自动使用神经网络语音（如果可用）
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = currentRate;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;
  
  if (cachedZhVoice) utterance.voice = cachedZhVoice;
  
  speechSynthesis.speak(utterance);
}

function stopSpeaking() {
  speechSynthesis.cancel();
}

// ====== 翻译（Google 翻译 API）======
async function translateText(text) {
  try {
    if (currentModel === 'google') {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-CN&dt=t&q=${encodeURIComponent(text)}`;
      const res = await fetch(url);
      if (!res.ok) return '⚠️ 翻译失败';
      const data = await res.json();
      // Google Translate API 返回: [[["中文", "EN", "", ""], [[["中文"]]
      const result = data[0] || [];
      return Array.isArray(result) ? result.map(item => Array.isArray(item) ? item[0] : '').join('') : '⚠️ 翻译格式异常';
    }
    return text; // 其他模型回退
  } catch (e) {
    console.warn('[YouTube CN Voice] 翻译失败:', e);
    return '⚠️ 翻译失败';
  }
}

// ====== 字幕提取（多选择器）======
function getCurrentCaptionText() {
  // Edge 和 Chrome 的字幕 DOM 结构不同
  const selectors = [
    // 通用选择器
    '.ytp-caption-segment',           // 最常见
    '.caption-visual-line',           // 备选
    '[class*="caption"] span',        // 通用匹配
    '#caption-window-0 .ytp-caption-segment',
    
    // Edge 特有（字幕在 iframe 内）
    '#videoElement caption-text',
    'slot::part(caption-container) span',
    
    // Chrome 特有
    '#caption-window-1 caption-text',
  ];

  for (const selector of selectors) {
    try {
      // 先查当前页面
      const els = document.querySelectorAll(selector);
      if (els && els.length > 0) {
        const text = Array.from(els).map(el => el.textContent?.trim()).filter(t => t && t.length > 0).join(' ');
        if (text && text.length > 2) return text;
      }
    } catch (e) {
      // CSS 选择器无效，跳过
    }
    
    // 如果页面内没找到，查 iframe
    const iFrames = document.querySelectorAll('iframe');
    for (const iframe of iFrames) {
      try {
        const doc = iframe.contentDocument || iframe.contentWindow.document;
        if (!doc) continue;
        const els = doc.querySelectorAll(selector);
        if (els && els.length > 0) {
          const text = Array.from(els).map(el => el.textContent?.trim()).filter(t => t && t.length > 0).join(' ');
          if (text && text.length > 2) return text;
        }
      } catch (e) {
        // iframe 跨域，无法访问
      }
    }
  }
  return '';
}

// ====== 消息监听（popup → content）======
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'TOGGLE') {
    isEnabled = msg.enabled;
    console.log(`[YouTube CN Voice] 启用状态: ${isEnabled}`);
  }
  if (msg.type === 'SETTINGS') {
    if (msg.model) currentModel = msg.model;
    if (msg.rate) currentRate = msg.rate;
    if (msg.voice) currentVoiceName = msg.voice;
  }
});

// ====== 主循环（每秒检查）======
let lastVideoUrl = '';
let lastCaptionText = '';
let checkCount = 0;

function checkCaptions() {
  if (!isEnabled) return;
  
  checkCount++;
  
  // 每 100 次检查刷新一次状态
  if (checkCount % 100 === 0) {
    const video = document.querySelector('video');
    if (video) {
      console.log(`[YouTube CN Voice] 视频状态: ${video.paused ? '暂停' : '播放'}, 当前时间: ${video.currentTime}s`);
    }
  }
}

setInterval(() => {
  if (!isEnabled) return;
  
  const video = document.querySelector('video');
  if (!video || video.paused) {
    lastCaptionText = '';  // 如果暂停，重置字幕缓存
    return;
  }
  
  const text = getCurrentCaptionText();
  if (!text || text === lastCaptionText) return;
  
  // 连续 3 次检测到相同文本，才认为是有效字幕
  // 避免误触发
  if (lastCaptionText === text) {
    // 文本相同，忽略（可能不是有效字幕，而是 UI 文字）
    return;
  }
  
  // 防抖 & 去重：只有在文本真正变化且上一次朗读已过去 debounce 时间才朗读
  const now = Date.now();
  if (now - lastSpokenTime < DEBOUNCE_MS) return; // 防抖
  if (text === lastSpokenText) return; // 与上一次朗读完全相同则跳过

  lastSpokenText = text;
  lastSpokenTime = now;

  console.log(`[YouTube CN Voice] 检测到字幕: "${text.slice(0, 50)}..."`);
  // 重置无效字幕缓存，确保下次能检测新字幕
  lastCaptionText = '';

  translateText(text).then(chineseText => {
    if (chineseText && chineseText !== text && chineseText !== '⚠️ 翻译失败' && isEnabled) {
      console.log(`[YouTube CN Voice] 翻译结果: "${chineseText.slice(0, 50)}..."`);
      speakChinese(chineseText);
    } else {
      console.warn('[YouTube CN Voice] 跳过翻译/朗读:', { text: text.slice(0, 50), result: chineseText?.slice(0, 50), reason: chineseText === text ? '未翻译' : (chineseText === '⚠️ 翻译失败' ? '翻译失败' : '未启用') });
    }
  }).catch(e => {
    console.error('[YouTube CN Voice] 翻译过程出错:', e);
  });

  // 字幕消失后重置
  setTimeout(() => {
    const current = getCurrentCaptionText();
    if (!current || current.trim().length === 0) {
      lastCaptionText = '';
    }
  }, 3000);
}, 500);  // 每 0.5 秒检查一次
// ====== 事件监听 ======
function attachVideoListeners() {
  const video = document.querySelector('video');
  if (!video) return;
  
  // Chrome 和 Edge 的 event listeners 方式不同
  video.addEventListener('pause', () => { 
    stopSpeaking(); 
    lastCaptionText = '';
    console.log('[YouTube CN Voice] 视频暂停'); 
  });
  video.addEventListener('ended', () => { 
    stopSpeaking(); 
    lastCaptionText = '';
    console.log('[YouTube CN Voice] 视频结束'); 
  });
  video.addEventListener('play', () => { 
    lastCaptionText = '';
    console.log('[YouTube CN Voice] 视频播放'); 
  });
}

// 页面加载完成后初始化
if (document.readyState === 'complete') {
  // 先等 1 秒，确保 DOM 加载完成
  setTimeout(() => {
    attachVideoListeners();
    console.log('[YouTube CN Voice] 页面已加载');
  }, 1000);
} else {
  window.addEventListener('load', () => {
    setTimeout(() => {
      attachVideoListeners();
      console.log('[YouTube CN Voice] load 事件触发');
    }, 1000);
  });
}

// YouTube SPA 导航处理
window.addEventListener('yt-navigate-finish', () => {
  console.log('[YouTube CN Voice] YouTube 导航事件触发');
  setTimeout(() => {
    attachVideoListeners();
    lastCaptionText = '';
    lastSpokenText = '';
    lastSpokenTime = 0;
    stopSpeaking();
  }, 2000);
});

console.log('[YouTube CN Voice v2.3] content script 启动');
