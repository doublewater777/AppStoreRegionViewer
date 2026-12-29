# App Store Region Viewer（App Store 跨区直达）

一个轻量级 Chrome / Edge（Manifest V3）浏览器扩展：**点击什么地区的 App Store 链接，就显示什么地区**，防止在中国大陆直连环境下被苹果 CDN（`302 → /cn`）强制踢回中国区。

## 核心特性

- **点哪区看哪区（防 302 跳回中国区）**：使用 MV3 `declarativeNetRequest` 在请求发出前拦截 `apps.apple.com` / `itunes.apple.com` 的 App 与开发者链接，完整保留原始链接里的国家代码（如 `/us/`、`/jp/`、`/hk/`、`/cn/`）。
- **免改代理规则，直连秒开**：直接调用苹果官方公开只读接口（`itunes.apple.com/lookup` + 官方评论 RSS + `mzstatic` 原图），不依赖给 `apple.com` 配海外代理。
- **一键自由切区 & 多区上架探测**：顶部支持 29 个常见区及任意 ISO 国家代码一键切换，并自动并发检测 `US / CN / HK / TW / JP / KR / GB` 上架状态与本地价格；当前区未上架时自动提示可用地区。
- **完整商店体验**：
  - 高清截图横向预览（iPhone / iPad 切换、全屏灯箱、键盘 `←`/`→`/`Esc` 翻页、原图直开）
  - 对应地区最新文字评论与好评/中差评筛选
  - 点击开发者查看该地区全部上架 App
  - 顶部支持直接粘贴链接、App ID、Bundle ID 或关键词跨区搜索
  - 一键复制当前区链接 / App ID / Bundle ID，或带绕过参数打开苹果原网页

## 安装方法（Chrome / Edge / Arc / Brave）

1. 下载或克隆本仓库到本地。
2. 浏览器地址栏打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
3. 开启右上角 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择本仓库根目录即可。
5. 直接打开任意外区链接（例如 `https://apps.apple.com/us/app/id6779983641`）测试效果。

## 权限说明

- `declarativeNetRequest`：仅用于拦截 `apps.apple.com` / `itunes.apple.com` 主页面跳转并保留地区参数。
- `storage`：本地保存开关状态与无地区链接的默认地区（不上传任何数据）。
- `tabs`：弹窗一键读取当前标签页的 App Store 链接并打开跨区浏览页。
- `host_permissions`：仅访问 `apps.apple.com`、`itunes.apple.com` 及苹果官方图片 CDN `*.mzstatic.com`。

## 目录结构

```text
.
├── manifest.json   # MV3 扩展清单
├── background.js   # declarativeNetRequest 动态拦截规则与开关
├── regions.js      # 国家/地区配置与链接/ID/Bundle 解析
├── viewer.html     # 跨区详情页 / 搜索页 / 开发者页
├── viewer.css      # Apple 风格自适应亮/暗色样式
├── viewer.js       # 跨区数据拉取、多区探测、评论筛选与灯箱
├── popup.html      # 工具栏弹窗
├── popup.js        # 开关控制与快速跳转
└── icons/          # 扩展图标（16 / 48 / 128）
```
