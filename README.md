# App Store Region Viewer（App Store 跨区直达）

一个轻量级 **在线网页 + Chrome / Edge（Manifest V3）浏览器扩展**：**点击什么地区的 App Store 链接，就显示什么地区**，防止在中国大陆直连环境下被苹果 CDN（`302 → /cn`）强制踢回中国区。

## ⚡ 免插件在线网页版（改前缀直达，手机/电脑通用）

- **在线地址**：https://appstore-region.panyang20020203.workers.dev
- **玩法 1（前面加前缀）**：在任意 Apple 链接前面加上本站前缀
  `https://appstore-region.panyang20020203.workers.dev/https://apps.apple.com/us/app/id6779983641`
- **玩法 2（直接替换域名）**：把 `apps.apple.com` 换成本站域名
  `https://appstore-region.panyang20020203.workers.dev/us/app/id6779983641`

网页版服务端代码位于 [`web/`](./web)，可一键部署到自己的 Cloudflare Workers 免费额度（每天 10 万次请求）。

## 核心特性（v1.1.0）

- **点哪区看哪区（防 302 跳回中国区）**：使用 MV3 `declarativeNetRequest` 在请求发出前拦截 `apps.apple.com` / `itunes.apple.com` 的 App 与开发者链接，完整保留原始链接里的国家代码（如 `/us/`、`/jp/`、`/hk/`、`/cn/`）。
- **免改代理规则，直连秒开**：直接调用苹果官方跨区接口与 `X-Apple-Store-Front` 店面协议，不依赖给 `apple.com` 配海外代理。
- **💎 完整内购与订阅档位**：直接展示当前地区所有内购项目与订阅价格，自动识别周订 / 月订 / 年订 / 终身买断 / 额度包，自动折算月均价与人民币参考价。
- **🌏 各区价格横向对比（实时汇率）**：一键对比 **11 个主流与常见低价区**（美 / 中 / 港 / 台 / 日 / 韩 / 英 / 新 / 土 / 印 / 尼）的 **App 本体下载价** 与 **同一内购 SKU 跨区价格**，按实时汇率折合 `¥ CNY` 或 `$ USD` 从低到高排序，自动标注最低价与比美区省多少 %。
- **一键自由切区 & 完整商店信息**：
  - 29 个常见区及任意 ISO 国家代码一键切换，当前区未上架时自动提示已上架地区
  - 副标题（Subtitle）、完整版本迭代历史（Version History）
  - 1–5★ 星级分布直方图 + 对应地区最新文字评论（支持按好评/中差评筛选）
  - 高清截图横向预览（iPhone / iPad 切换、全屏灯箱、键盘 `←`/`→`/`Esc` 翻页）
  - 顶部支持直接粘贴链接、App ID、Bundle ID 或关键词跨区搜索

## 安装方法（Chrome / Edge / Arc / Brave）

1. 在 [Releases](https://github.com/doublewater777/AppStoreRegionViewer/releases) 下载最新 `AppStoreRegionViewer-v1.1.0.zip` 并解压（或直接克隆本仓库）。
2. 浏览器地址栏打开 `chrome://extensions`（Edge 为 `edge://extensions`）。
3. 开启右上角 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择解压后的文件夹即可。
5. 直接打开任意外区链接（例如 `https://apps.apple.com/us/app/id6779983641`）测试效果。

## 权限说明

- `declarativeNetRequest`：仅用于拦截 `apps.apple.com` / `itunes.apple.com` 主页面跳转并保留地区参数。
- `storage`：本地保存开关状态、默认地区与汇率缓存（12 小时），不上传任何个人数据。
- `tabs`：弹窗一键读取当前标签页的 App Store 链接并打开跨区浏览页。
- `host_permissions`：仅访问 `apps.apple.com`、`itunes.apple.com`、`*.mzstatic.com` 与汇率接口 `open.er-api.com`。
