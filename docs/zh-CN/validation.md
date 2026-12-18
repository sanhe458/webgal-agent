# 验证系统

仓库内置一个**零依赖**的静态验证器 `packages/validator`，用于在不启动浏览器、不安装 npm 依赖的情况下检查 WebGAL 游戏工程（`scene/`、`config.txt`、资源引用、动画表、流程图等），并给出精确到文件与行号的错误/警告与修复提示。

验证器只做静态检查，不会执行剧本，也不会验证运行期变量取值、条件分支可达性或真实演出效果。验证器包的完整检查项、示例与 API 说明另见 [`packages/validator/README.md`](../../packages/validator/README.md)。

## 1. 运行方式

### CLI

```bash
# 校验默认游戏目录 packages/webgal/public/game
npm run validate

# 显式指定任意游戏目录
node packages/validator/cli.mjs packages/webgal/public/game
node packages/validator/cli.mjs ./path/to/game --json

# 把目录作为选项传入
npm run validate -- --game ./path/to/game --quiet
```

要求 Node.js ≥ 20（仓库 `engines` 要求）；不需要 `yarn install`，也不依赖第三方包。

### 选项

| 选项 | 说明 |
| :-- | :-- |
| `[gameDir]` / `--game <dir>` / `--game=<dir>` | 游戏根目录（含 `scene/`、`config.txt`）。默认 `packages/webgal/public/game` |
| `--json` | stdout 只输出 JSON 报告（2 空格缩进，不混入其他文字） |
| `--pretty` | 输出文本报告（默认） |
| `--quiet` | 仅在文本模式隐藏 warning 明细（不影响退出码与汇总中的 warning 计数，也不改变 `--json` 输出） |
| `-h`, `--help` | 显示帮助 |
| `-v`, `--version` | 显示验证器版本 |

### 退出码

| 退出码 | 含义 |
| :-- | :-- |
| `0` | 没有 error（`valid: true`；允许存在 warning） |
| `1` | 存在至少一个 error（`valid: false`） |
| `2` | 用法错误或 IO/启动错误：目录不存在、目标不是目录等（消息写到 stderr） |

### 文本报告格式

```text
WebGAL 剧本验证（静态检查）

ERROR scene/start.txt:12 [MISSING_RESOURCE] 找不到资源文件 background/room.png（changeBg 的内容 引用）
      提示: 确认文件存在且大小写、扩展名一致；默认资源目录为 game/background/
WARN  scene/start.txt:3 [UNDEFINED_VARIABLE] 变量 "score" 在 文本插值 中被读取，但没有在剧本或 config.txt 中找到赋值
      提示: 先用 setVar:score=...; 赋值，或在 config.txt 中定义；若它来自 callScene 参数请确认调用时已传入

汇总: 16 个场景 / 389 条语句；1 error(s), 1 warning(s)
结果: FAIL（存在 error，修复后请重新运行验证）
```

- 每条明细一行：`ERROR|WARN  <file>:<line> [<CODE>] <message>`；有 `hint` 时下一行输出 `提示: ...`。
- 结尾汇总包含场景数、语句数、error 与 warning 数量以及 `PASS`/`FAIL`。
- issue 排序：按 `file`、`line`、严重程度（error 在前）、`code` 排序。

### JSON 报告

```bash
node packages/validator/cli.mjs packages/webgal/public/game --json > report.json
```

结构：

```json
{
  "valid": false,
  "summary": {
    "errors": 1,
    "warnings": 1,
    "scenes": 16,
    "sentences": 389
  },
  "issues": [
    {
      "severity": "error",
      "code": "MISSING_RESOURCE",
      "message": "找不到资源文件 background/room.png（changeBg 的内容 引用）",
      "file": "scene/start.txt",
      "line": 12,
      "category": "resource",
      "command": "changeBg",
      "hint": "确认文件存在且大小写、扩展名一致；默认资源目录为 game/background/"
    }
  ]
}
```

字段说明：

| 字段 | 说明 |
| :-- | :-- |
| `valid` | `errors === 0` |
| `summary.errors` / `summary.warnings` | error / warning 数量 |
| `summary.scenes` / `summary.sentences` | 已检查场景数与有效语句数（不含注释行与多行续写占位行） |
| `issues[].severity` | `"error"` 或 `"warning"` |
| `issues[].code` | 稳定的问题代码，便于自动处理 |
| `issues[].message` | 中文可读说明 |
| `issues[].file` | 相对游戏目录的文件路径（POSIX 分隔符），如 `scene/start.txt`、`config.txt`、`animation/animationTable.json`、`flowchart.json` |
| `issues[].line` | 1 起始行号；多行语句报首行 |
| `issues[].category` | `syntax` / `command` / `argument` / `resource` / `reference` / `variable` / `config` / `structure` |
| `issues[].command` | 相关命令名（可选） |
| `issues[].hint` | 修复提示（可选） |

注意：`valid` 仍为 `true` 时也会包含 warnings。`issues` 按 `file`、`line`、`severity`（error 在前）、`code` 排序。默认演示游戏的实测结果为 16 个场景 / 389 条语句、0 error / 4 warning、退出码 0（其中 `demo_changeConfig.txt:7` 未定义变量 `Debug`、`demo_en.txt:18` 与 `demo_ja.txt:19` 的动画 `l2c` 不在动画表、`demo_escape.txt:3` 的 choose 缺跳转目标，均为上游演示自身的可忽略警告）。

## 2. 编程 API

```js
import {
  validateGame,
  validateScene,
  formatReport,
  ValidatorError,
} from './packages/validator/src/index.js';

// 校验整个游戏目录；目录不存在或不是目录时抛出 ValidatorError（code: GAME_DIR_NOT_FOUND）
const report = validateGame('packages/webgal/public/game');
console.log(report.valid, report.summary, report.issues);

// 校验单段场景文本
const sceneReport = validateScene('changeBg:bg.png;\n', {
  file: 'scene/demo.txt',
  // 可选：提供 gameDir 时额外检查资源存在性、场景文件引用、config.txt 与动画表
  gameDir: 'packages/webgal/public/game',
});

// 文本报告
console.log(formatReport(report, { quiet: true }));
```

- `validateGame(gameDir, options = {}) → Report`
  - `gameDir` 必填；目录不存在/不可读时抛 `ValidatorError`。
  - 读取并检查 `config.txt`、`animation/animationTable.json`、`flowchart.json`，递归扫描 `scene/**/*.txt`，要求存在 `scene/start.txt`。
- `validateScene(rawText, options = {}) → Report`
  - `options.file`：报告中显示的文件名，默认 `scene.txt`。
  - `options.gameDir`：可选；提供时执行 config/动画表/资源/场景存在性检查，否则只做语法、命令、参数、变量与场景内标签引用检查。
  - 单场景模式下几乎不读取磁盘（未提供 `gameDir` 时仅解析文本）；`summary.scenes` 固定为 `1`，默认 `file` 为 `scene.txt`，不能跨场景分析。
- `formatReport(report, { quiet?: boolean }) → string`
- `ValidatorError`：`name = 'ValidatorError'`，带 `code`（如 `GAME_DIR_NOT_FOUND`）。

也可以直接运行验证器自带测试：

```bash
npm run validator:test
```

## 3. 检查范围

### 3.1 结构与文件

- `game/scene/` 下递归扫描所有 `.txt` 场景文件；没有场景文件报 `NO_SCENES`。
- 必须存在 `scene/start.txt`，否则报 `START_SCENE_MISSING`。
- 场景文件不可读报 `SCENE_READ_ERROR`。
- `config.txt` 缺失只报 warning（`CONFIG_MISSING`）；不可读报 error。
- `flowchart.json`、`animation/animationTable.json` 应为合法 JSON；animationTable 必须是字符串数组。

### 3.2 解析一致性

验证器内置了一份与 `packages/parser/src` 真实解析器对齐的解析逻辑（不依赖第三方包）：

- 与 `sceneTextPreProcessor` 一致的多行续写折叠、占位行与行号保留（报告行号与源文件一致）；
- 与 `scriptParser` 一致的 `;` 注释切分（支持 `\;` 转义）、命令/内容切分、参数切分；
- 与 `argsParser` 一致的参数类型转换（`true`/`false`、数字、字符串）及语音参数识别（`-xxx.ogg/.mp3/.wav/.opus`）；
- 与 `ChooseOption.parse` 一致的选项条件前缀 `(显示)[启用]->文本:目标` 解析；
- 与 `changeScene` 的 `split('/')` 等行为保持语义一致。

### 3.3 命令检查

- 以运行时 `SCRIPT_TAG_MAP` 注册的命令白名单为准（见 [command-reference.md](./command-reference.md)）；命令**区分大小写**。
- 未注册命令但在语法上像命令前缀（如 `changebackground`、`setVars`）会报 `UNKNOWN_COMMAND`，并尽量给出最近命令建议；英文人名形式的说话人（含内部大写等）会降级为 warning 以减少误报。
- 冒号前有空白（如 `changeBg :bg.png;`）时引擎会把前缀当说话人，验证器报 `COMMAND_WHITESPACE`。
- 缺少冒号且以已知命令开头的行报 `MISSING_COLON`（warning）。
- 历史未启用命令 `if`、`chooseLabel` 报 `UNKNOWN_COMMAND` error 并提示替代写法（`-when`、`jumpLabel`、`choose`）。
- `applyStyle` 报 `DEPRECATED_COMMAND` warning（4.7+ 已废弃）。
- 必填内容命令内容为空报 `EMPTY_CONTENT`。
- `wait` 内容必须为非负数字，否则 `INVALID_NUMBER`。
- 重复参数报 `DUPLICATE_ARG` warning（引擎只取第一个值）。

### 3.4 参数与变量

- `-when`：必须带表达式且括号/引号平衡（`INVALID_WHEN`）；提取表达式中的变量参与未定义变量检查。
- `setVar`：必须为 `变量名=表达式`（`SETVAR_SYNTAX`）；变量名不满足 `^[A-Za-z_$][A-Za-z0-9_$]*$` 时 warning `INVALID_VAR_NAME`；同时使用 `-global` 与 `-local` 报 `SETVAR_SCOPE_CONFLICT` warning。
- `getUserInput` 的内容变量名与 `callScene` 的参数名/`-writeReturnTo` 值视为已定义变量；`config.txt` 的所有键也视为已知变量。
- 文本插值 `{name}`、字符串参数中的 `{name}` 以及 `-when` / `choose` 条件里引用的变量，如果从未在剧本或 `config.txt` 中出现赋值，报 `UNDEFINED_VARIABLE` warning。

### 3.5 选项 `choose`

- 解析由未转义 `|` 分隔的选项，检查条件前缀、多个 `->`、括号/引号平衡、空 `(显示条件)`/`[启用条件]`（`CHOOSE_CONDITION_SYNTAX`）。
- 缺少 `:跳转目标` 报 `CHOOSE_OPTION_SYNTAX` warning；空显示文本报 `CHOOSE_EMPTY_TEXT` warning；`-defaultChoose` 不是 1..选项数 的整数报 `CHOOSE_INVALID_DEFAULT` warning。
- 记录每个选项目标：目标含未转义 `.` 按场景文件检查，否则按当前场景标签检查。

### 3.6 资源引用

以下引用会检查对应目录下文件是否存在（严格匹配大小写；`http://`/`https://` 与包含 `{变量}` 的动态路径跳过）：

- `changeBg` → `background/`
- `changeFigure` / `changeFigureDiff` / `miniAvatar` → `figure/`
- `bgm` / `unlockBgm` → `bgm/`
- `playEffect` → `vocal/`
- `playVideo` → `video/`
- `unlockCg` → `background/`
- `say -vocal=<file>`（或 `-<file>.ogg|.mp3|.wav|.opus`）→ `vocal/`
- `changeFigure` / `changeFigureDiff` 的 `-mouthOpen` / `-mouthClose` / `-mouthHalfOpen` / `-eyesOpen` / `-eyesClose` → `figure/`
- `intro -backgroundImage=<file>` → `background/`
- `config.txt` 的 `Title_img`、`Landing_img`、`Game_Logo`（多值）→ `background/`；`Title_bgm` → `bgm/`
- `changeScene` / `callScene` 的目标必须是存在的 `scene/*.txt`（`INVALID_SCENE_TARGET` / `MISSING_SCENE`）；`choose` 中含 `.` 的目标同样按场景检查。

### 3.7 标签与动画

- `label` 重复定义报 `DUPLICATE_LABEL` error。
- `jumpLabel` 与 `choose` 的标签目标必须在当前场景定义（`MISSING_LABEL`）；首尾空白导致不匹配会给出专门提示。
- 若存在 `animation/animationTable.json`：其声明的每个动画名都应有 `animation/<name>.json`（`MISSING_ANIMATION_FILE` warning）；`setAnimation` 的内容以及 `changeBg`/`changeFigure`/`changeFigureDiff`/`character`/`setTransition` 的 `-enter`/`-exit` 若不在表中报 `ANIMATION_NOT_FOUND` warning。

### 3.8 配置文件

- 缺冒号/配置名为空：`CONFIG_LINE_WITHOUT_COMMAND` warning。
- 重复配置键：`CONFIG_DUPLICATE_KEY` warning。
- 资源类配置缺少参数：`CONFIG_MISSING_ARG` error。
- `config.txt` 无法读取：`CONFIG_READ_ERROR` error。

## 4. 错误码总表

| 代码 | 默认级别 | 类别 | 说明 |
| :-- | :-- | :-- | :-- |
| `NO_SCENES` | error | structure | `scene/` 下没有 `.txt` 场景 |
| `START_SCENE_MISSING` | error | structure | 缺少 `scene/start.txt` |
| `SCENE_READ_ERROR` | error | structure | 场景文件读取失败 |
| `CONFIG_READ_ERROR` | error | config | `config.txt` 读取失败 |
| `CONFIG_MISSING` | warning | config | 缺少 `config.txt` |
| `CONFIG_LINE_WITHOUT_COMMAND` | warning | config | 配置行缺少冒号/配置名为空 |
| `CONFIG_DUPLICATE_KEY` | warning | config | 配置键重复 |
| `CONFIG_MISSING_ARG` | error | config | 资源类配置缺少文件名 |
| `INVALID_JSON` | error | resource/structure | `animationTable.json` 或 `flowchart.json` 非法 JSON/结构 |
| `MISSING_ANIMATION_FILE` | warning | resource | 动画表中的动画缺少定义文件 |
| `UNKNOWN_COMMAND` | error（部分 warning） | command | 未识别/未启用命令（英文人名式前缀可能 warning） |
| `COMMAND_WHITESPACE` | error（部分 warning） | command | 命令与冒号间空白/命令前后空白 |
| `MISSING_COLON` | warning | command | 以命令名开头的行缺少冒号 |
| `DEPRECATED_COMMAND` | warning | command | `applyStyle` 已废弃 |
| `EMPTY_CONTENT` | error | command | 必填内容命令为空 |
| `INVALID_NUMBER` | error | argument | `wait` 时长非法 |
| `DUPLICATE_ARG` | warning | argument | 参数重复 |
| `INVALID_WHEN` | error | argument | `-when` 缺少表达式或括号/引号不平衡 |
| `SETVAR_SYNTAX` | error | variable | `setVar` 缺少 `=` 或变量名为空 |
| `INVALID_VAR_NAME` | warning | variable | 变量名不是推荐标识符 |
| `SETVAR_SCOPE_CONFLICT` | warning | variable | `-global` 与 `-local` 同时使用 |
| `UNDEFINED_VARIABLE` | warning | variable | 读取了未在剧本/config 中赋值的变量 |
| `CHOOSE_OPTION_SYNTAX` | warning | syntax | 选项缺少 `:跳转目标` |
| `CHOOSE_EMPTY_TEXT` | warning | syntax | 选项显示文本为空 |
| `CHOOSE_CONDITION_SYNTAX` | error / warning | syntax | 条件前缀括号/引号/`->` 格式错误或缺少条件 |
| `CHOOSE_INVALID_DEFAULT` | warning | argument | `-defaultChoose` 超出范围或非整数 |
| `MISSING_RESOURCE` | error | resource | 资源文件不存在 |
| `ANIMATION_NOT_FOUND` | warning | resource | 引用的动画名不在 `animationTable.json` |
| `INVALID_SCENE_TARGET` | error | reference | 场景目标不是 `.txt` |
| `MISSING_SCENE` | error | reference | 场景文件不存在（含首尾空白提示） |
| `MISSING_LABEL` | error | reference | 当前场景找不到目标标签 |
| `DUPLICATE_LABEL` | error | reference | 同一场景标签重复定义 |

`ValidatorError`（直接调用 API 时抛出，不出现在报告中）：`GAME_DIR_NOT_FOUND`（目录不存在或不是目录；CLI 映射为退出码 2）。

## 5. 当前局限（静态检查不覆盖的内容）

- **不执行剧本**：不判断条件真假、分支可达性、死循环、变量运行期类型/取值，也不模拟场景切换后的舞台继承；仅做静态检查。
- **动态内容跳过**：包含 `{变量}` 插值的资源路径、场景目标与标签不做存在性检查；`$` 开头或带点的内部变量不参与 `UNDEFINED_VARIABLE` 检查。
- **变量作用域是项目级合并集合**：只要在任意场景或 `config.txt` 中出现赋值（`setVar`、`getUserInput`、`callScene` 参数、`-writeReturnTo`、config 键），就视为已定义；不逐调用点验证局部变量对应关系，分支赋值可能造成误报或漏报，因此 `UNDEFINED_VARIABLE` 是启发式 warning。
- **不校验未知参数名**：例如 `callScene` 允许传入任意自定义局部变量参数，验证器不会因参数名不在常用列表中报错。
- **不解析 `transform` / `setTempAnimation` 等 JSON 参数的内部结构**（仅做语法层面的内容存在性等检查）；动画定义文件内容与 `figure.json` 的结构也不检查，只检查被引用文件是否存在。
- **不检查资源内容**：只检查文件是否存在，不验证图片能否解码、音频/视频格式、大小写在不同部署环境下的行为；远程 `http(s)://` 资源不联网检查，直接跳过。
- **动画引用检查依赖 `animation/animationTable.json`**：该文件不存在时跳过 `ANIMATION_NOT_FOUND` 检查；`MISSING_ANIMATION_FILE` 也只在表存在时检查表中声明项。
- **标签只在当前场景内检查**：`jumpLabel` / 无点号的 `choose` 目标必须在本场景定义；跨场景跳转请使用场景文件目标。
- **不检查模板/自定义 UI、Live2D/Spine 模型内部文件依赖、Pixi 自定义演出是否注册**。
- 对于全中文/自然语言对话，验证器尽力避免误报；但以英文命令样式开头的旁白仍可能被 `UNKNOWN_COMMAND`/`MISSING_COLON` 提示，请根据 `hint` 甄别；上游自带的 `demo_escape.txt` 等演示警告可忽略。

## 6. 推荐闭环

```text
编辑 game/scene/*.txt 或 config.txt
        ↓
npm run validate（或 node packages/validator/cli.mjs <dir> --json）
        ↓
按 ERROR 的 file:line + code + hint 修复
        ↓
逐条审查 WARNING（确认是否真实问题）
        ↓
npm run validate 退出码为 0 → 本地预览验证剧情分支
```

在自动流程中可解析 `--json` 报告的 `valid` 与 `issues`，只对 `severity === "error"` 阻断提交，同时把 warnings 汇报给用户。
