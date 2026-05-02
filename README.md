# YouTube CN Voice

一款 Chrome / Edge 浏览器扩展，实现 **实时捕获 YouTube 英文字幕、翻译成中文并朗读** 的功能。

---

## ✨ 功能特性

- **实时字幕捕获** – 兼容 YouTube SPA 页面切换。
- **Google 翻译**（无需 API Key）实现英文→中文翻译。
- **浏览器内置 TTS** – 自动选择系统中效果最好的中文语音（Edge 默认提供神经网络语音，如 `晓晓 (Neural)`）。
- **可调语速**，支持自定义朗读速度。
- **简洁 UI** – 开关实时翻译、选择语音、调节速度。
- **智能暂停/恢复** – 视频暂停、结束或字幕消失时自动停止朗读。

---

## 📦 安装步骤（Chrome / Edge）

1. **下载扩展压缩包**（本仓库最新 Release 中的 `youtube-cn-voice.zip`）。
2. 打开浏览器扩展管理页面：
   - Chrome: `chrome://extensions/`
   - Edge:   `edge://extensions/`
3. 打开 **开发者模式**（页面右上角开关）。
4. 点击 **加载已解压的扩展**，选择解压后的文件夹（该文件夹应包含 `manifest.json、content.js、popup/、styles.css` 等文件）。
5. 扩展图标会出现在地址栏右侧。
6. 打开任意带 **英文字幕（CC）** 的 YouTube 视频。
7. 点击扩展图标，勾选 **“启用实时翻译”**。
8. 如需更改语音或语速，可在弹窗中选择系统可用的中文语音（Edge 中会出现神经网络语音）并调节速度滑块。
9. 播放视频后，即可听到实时翻译的中文朗读。

---

## 🛠️ 开发 / 打包新版本

1. 克隆或下载源码。
2. 进行代码修改（例如优化翻译逻辑、添加 UI 元素等）。
3. 在扩展根目录（`youtube-cn-voice`）执行以下命令提交并打标签：
   ```bash
   git add .
   git commit -m "Your change description"
   # 创建标签
   git tag -a v1.0.1 -m "Release v1.0.1 – 描述本次更新内容"
   git push origin master --tags
   ```
4. 生成可分发的 ZIP 包（PowerShell 示例）：
   ```powershell
   Compress-Archive -Path * -DestinationPath youtube-cn-voice.zip
   ```
   将生成的 `youtube-cn-voice.zip` 上传为 GitHub Release 的资产（Release 页面点击 **Attach binaries** 上传）。

---

## 📢 版本信息

| 版本 | Tag | 描述 |
|------|-----|------|
| 1.0.0 | `v1.0.0` | 初始公开发布 – 实时字幕捕获、Google 翻译、浏览器 TTS、UI 控件。
| 1.0.1 | `v1.0.1` | （示例）修复重复朗读问题，改进字幕提取兼容性。

---

如有任何问题或功能需求，欢迎在 **Issues** 区提交反馈。祝使用愉快 🎉
