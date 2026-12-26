# AI-Slop-SillyTavern-Headend

[<kbd>汉文</kbd>](#汉文) [<kbd>English</kbd>](#english)

## 汉文

顾名思义，这是一个人工智能拉的史（AI SLOP），也是 [SillyTavern](https://docs.sillytavern.app/) 的一个前端。目前，我们（我和我的大语言模型朋友们）只完成了整个项目的约15%😠。但我们 100% 遵守了原代码（真的吗？），并且选用了[终末地设计技能](https://github.com/hhikr/endfield-ui-skill)和[命运2风格](https://www.bungie.net/7/zh-chs/Destiny)来美化界面并重新安排了设置菜单。

### 项目层次

```text
.
├── index.html              壳标记：主页界面、轨道启动页根节点、设置插槽与内联 SVG 符号
├── shell.css               壳样式：布局、Endfield 主题、设置浮窗与响应式规则
├── shell.js                壳行为：浮窗管理、设置分支、概览与启动页交接
├── splash.css              启动页样式与进入 / 返回过渡
├── splash.js               启动页 canvas 场景、木星自转、HUD 控件与挂载生命周期
└── assets/
    ├── endfield/           Endfield UI 样式表、Saira 字体及其许可证文件
    ├── europa-surface.png  主页背景图
    ├── sillytavern-orbit-mark-final.png  轨道品牌标识
    ├── splash-scene.png    启动页地形与空间站美术图
    └── splash-jupiter-map.js  以 data URI 提供的木星贴图（用于 canvas 投影）
```

#### 层次结构

- **入口页面（`index.html`）**：单页入口，加载壳样式、启动页样式与两个脚本；包含静态壳 DOM 与 SVG 图标精灵。
- **壳层（`shell.css` + `shell.js`）**：控制主页界面、两个设置浮窗（AI 响应配置与 API 连接）及其分支 / 概览视图。在壳暴露的范围内保留与 SillyTavern 兼容的原生 ID 与顺序。
- **启动页层（`splash.css` + `splash.js`）**：全屏开场序列，包含动态木星与空间站 canvas、HUD 控件，以及启动页与主页之间的可逆过渡。
- **资源（`assets/`）**：静态图片、木星贴图包，以及随附的 Endfield / Saira 资源与许可证文件。

## English

As the name said, this is AI SLOP and a headend for [SillyTavern](https://docs.sillytavern.app/).At the moment, we (me and my LLM friends) only have created about 15% of the whole project😠.But we are 100% following the original code(really?), even though I chose the [endfield-ui-skill](https://github.com/hhikr/endfield-ui-skill) and [style of Destiny 2](https://www.bungie.net/7/en/Destiny) to polished it and rearranged the setting menu.

### Project layout

```text
.
├── index.html              Shell markup: home surface, orbital splash root, settings slots and inline SVG symbols
├── shell.css               Shell styling: layout, Endfield theme, floating settings windows and responsive rules
├── shell.js                Shell behavior: floating-window management, settings branches, overview and splash hand-off
├── splash.css              Splash screen styling and enter / return transitions
├── splash.js               Splash screen canvas scene, Jupiter rotation, HUD controls and mount lifecycle
└── assets/
    ├── endfield/           Endfield UI stylesheet, Saira font and their license files
    ├── europa-surface.png  Home background image
    ├── sillytavern-orbit-mark-final.png  Orbit brand mark
    ├── splash-scene.png    Splash screen terrain and station artwork
    └── splash-jupiter-map.js  Jupiter texture as a data URI for canvas projection
```

#### Layers

- **Entry page (`index.html`)**: single-page entry that loads the shell styles, splash styles and both scripts; contains the static shell DOM and SVG icon sprite.
- **Shell layer (`shell.css` + `shell.js`)**: controls the home surface, the two floating settings windows (AI response configuration and API connection), and their branch / overview views. Native SillyTavern-compatible IDs and ordering are preserved where the shell exposes them.
- **Splash layer (`splash.css` + `splash.js`)**: full-screen opening sequence with an animated Jupiter and station canvas, HUD controls, and a reversible transition between the splash and the home surface.
- **Assets (`assets/`)**: static images, the Jupiter texture bundle and bundled Endfield / Saira resources with their license files.
