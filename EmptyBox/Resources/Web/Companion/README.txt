# Empty Box · 陪伴版 PWA

这是一个纯静态手机网页 App：

- 不需要你的电脑一直开着；
- 不需要服务器；
- 安卓 / iPhone 都能用；
- 每个朋友用自己的 DeepSeek API Key；
- 聊天记录只存在朋友自己的手机里；
- 默认没有语音。

## 本地预览

在这个文件夹里运行：

```text
python -m http.server 8790
```

然后浏览器打开：

```text
http://127.0.0.1:8790/
```

第一次会要求填：

- 你的名字；
- Load 的喜好（可留空）；
- DeepSeek API Key。

填完就能选 Load / 左见 / 林创聊天。

## 发给朋友

把整个 `pwa` 文件夹压缩成 zip 发给朋友，让他们解压后：

1. 把文件夹上传到任意静态网站托管；
2. 或者由你统一部署一个网址，把网址发给朋友。

朋友手机打开网址后：

1. 填自己的名字和 Key；
2. 浏览器菜单 → **添加到主屏幕**；
3. 以后从主屏幕打开，像 App 一样。

## 部署（推荐）

### 方案 A：Netlify Drop

1. 打开 https://app.netlify.com/drop
2. 把 `pwa` 文件夹拖进去；
3. 得到一个 `https://...netlify.app` 网址。

### 方案 B：Cloudflare Pages

1. 登录 Cloudflare Pages；
2. 上传 `pwa` 文件夹；
3. 得到一个 `https://...pages.dev` 网址。

### 方案 C：GitHub Pages

把 `pwa` 文件夹内容推到仓库，开启 Pages。

> PWA 的“添加到主屏幕”和 Service Worker 需要 **HTTPS** 或 localhost。  
> 所以不要用普通 HTTP 的局域网地址给手机装，最好部署到上面的 HTTPS 托管。

## 数据

浏览器 localStorage：

```text
eb_profile_v1   名字、喜好、API Key、模型设置
eb_chats_v1     三个角色各自的聊天记录
```

- API Key 只存在当前浏览器；
- 清除浏览器数据会清空资料和聊天；
- 换手机不会自动同步；
- 不要把带 Key 的浏览器借给别人。

## 文件

```text
index.html
styles.css
app.js
manifest.webmanifest
sw.js
icon-192.png
icon-512.png
sprites/
```

## 注意

- 这是同人二创，不是官方 App；
- 聊天内容由 DeepSeek 生成；
- 不包含任何人的 API Key；
- 默认没有语音，避免产生额外费用。
