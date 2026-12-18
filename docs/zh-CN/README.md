# WebGAL Agent 创作指南

本仓库是基于 [OpenWebGAL/WebGAL](https://github.com/OpenWebGAL/WebGAL) 的 fork，面向 **AI Agent 直接创作游戏** 的场景：

- **不包含面向用户的可视化编辑器（WebGAL Terre）**，也不要求用户学习或操作编辑器。
- Agent 只需要编辑 `packages/webgal/public/game/` 下的剧本、配置与资源，就能完成一个可运行、可发布的视觉小说游戏。
- 仓库附带零依赖的静态验证器 `packages/validator`，可以检查剧本是否合法并指出具体文件、行号、错误码与修复建议。

> 文档中的路径均相对于仓库根目录。游戏根目录默认是 `packages/webgal/public/game`，下文简称 **`game/`**。

## 快速开始（Agent 最短闭环）

1. **看现有工程**：`game/config.txt`、`game/scene/start.txt` 以及 `game/scene/` 中的演示剧本。
2. **编辑剧本**：从 `game/scene/start.txt` 开始写，或新建场景文件后用 `changeScene` / `callScene` 引用。
3. **放置资源**：把图片、音乐、语音、视频分别放进 `game/background/`、`game/figure/`、`game/bgm/`、`game/vocal/`、`game/video/`。
4. **运行验证**：

   ```bash
   npm run validate
   # 或指定任意游戏目录
   node packages/validator/cli.mjs packages/webgal/public/game
   # 机器可读报告
   node packages/validator/cli.mjs packages/webgal/public/game --json
   ```

   退出码 `0` 表示没有 error；`1` 表示存在 error（缺少 `start.txt` 也属于 error）；`2` 表示用法或 IO 错误（如游戏目录不存在）。所有 error 必须修复后再交付。
5. **本地预览**：

   ```bash
   corepack enable        # 首次使用，确保有 yarn 1.x
   yarn install
   yarn dev               # 启动 Vite 开发服务器，默认 http://localhost:3000
   ```

6. **构建发布**：

   ```bash
   yarn build             # 产物在 packages/webgal/dist，可直接部署为静态站点
   ```

## 文档索引

| 文档 | 内容 |
| :-- | :-- |
| [agent-workflow.md](./agent-workflow.md) | Agent 如何从零到一制作游戏：目录结构、创作流程、资源准备、运行/构建、验收清单 |
| [script-guide.md](./script-guide.md) | WebGAL 剧本语法完整指南：语句、对话、场景、分支、变量、资源、角色、动画与演出 |
| [command-reference.md](./command-reference.md) | 全部内置命令与参数的速查与说明 |
| [validation.md](./validation.md) | 验证系统：安装/调用方式、报告格式、检查项、错误码 |
| [troubleshooting.md](./troubleshooting.md) | 常见错误、原因与修复方法 |
| [../../packages/validator/README.md](../../packages/validator/README.md) | 验证器模块 API、完整错误码与实现说明 |

## 核心约定

- **入口剧本固定为 `game/scene/start.txt`**，不可重命名或删除；游戏启动后从它开始执行。
- **剧本按行解析**：一行一条语句；续行以空白开头且去掉空白后以 `-` 或 `|` 开头。规范写法是每条语句以英文分号 `;` 结束，分号后为注释。
- **命令格式**：`命令名:内容 -参数=值 -开关参数;`。英文冒号 `:` 分隔命令与内容，分号 `;` 结束语句，空格加 `-` 开始参数。
- **未识别的“命令名”会按对话处理**：`角色名:台词;` 中的 `角色名` 成为说话人；没有英文冒号的整行是沿用上一说话人的旁白/对话。
- **资源路径**相对于对应资源目录书写，不要带 `game/background/` 前缀；如 `changeBg:bg.png;` 指 `game/background/bg.png`。`http://` / `https://` 开头的远程资源不参与本地文件存在性检查。
- **`none` 表示关闭对象**：`changeBg:none;`、`changeFigure:none;`、`bgm:none;` 等。
- **`-next` 立即执行下一条语句**；不加时由剧情演出节奏决定。可加在任何语句后。
- **变量使用 `{}` 插值**：如 `setVar:name=小明;` 后写 `{name}:你好！;`。
- **场景跳转不会自动清空舞台**：背景、立绘、BGM 会带入下一场景，需要时先显式 `changeBg:none;`、`changeFigure:none;`、`bgm:none;`。
- **验证器是静态检查**：它不执行脚本，因此变量运行期取值、条件分支是否可达等问题需要人工/AI 推理或实际运行确认。

## 仓库结构（与创作相关）

```text
.
├── docs/zh-CN/                     # 本套 Agent 使用文档
├── packages/validator/             # 零依赖剧本验证器（CLI + API）
├── packages/parser/                # WebGAL 剧本解析器（引擎与验证器共用的语法依据）
├── packages/webgal/
│   ├── public/game/                # ★ 游戏工程根目录（Agent 主要编辑区域）
│   │   ├── config.txt              # 游戏标题、标题图/音乐、语言等配置
│   │   ├── scene/                  # 剧本（.txt），入口为 start.txt
│   │   ├── background/             # 背景图、标题图、Logo
│   │   ├── figure/                 # 立绘图片、Live2D/Spine 模型、组合立绘目录
│   │   ├── animation/              # 自定义动画 JSON 与 animationTable.json
│   │   ├── bgm/                    # 背景音乐
│   │   ├── vocal/                  # 配音/音效
│   │   ├── video/                  # 视频
│   │   ├── template/               # UI 模板（一般不需要改）
│   │   ├── flowchart.json          # 流程图数据（可选）
│   │   └── userStyleSheet.css      # 全局自定义样式（可选）
│   ├── src/                        # 引擎源码（除非明确需要，Agent 无需修改）
│   └── dist/                       # 构建产物（yarn build 后生成）
└── package.json                    # 根脚本：dev / build / validate 等
```
