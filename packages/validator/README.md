# WebGAL 剧本验证器（webgal-validator）

`packages/validator` 是 WebGAL 仓库内的**零依赖静态验证器**：它直接读取游戏目录里的剧本脚本、`config.txt` 与资源文件，在**不启动引擎、不联网、不安装 npm 依赖**的前提下，检查脚本是否正确，并把错误定位到具体文件、行号、错误码与修复建议。

它面向的典型使用场景是 **Agent 直接编辑剧本做游戏**：

```text
编辑 packages/webgal/public/game/scene/*.txt / config.txt / 资源
        ↓
npm run validate
        ↓
按 file:line + code + hint 修复 error，review warning
        ↓
exit code 0 → 可以启动/构建游戏
```

验证器只做静态检查，不执行脚本、不启动浏览器，也不替代实际游玩测试。

---

## 1. 快速开始

在仓库根目录执行：

```bash
# 校验默认游戏目录 packages/webgal/public/game
npm run validate

# 校验指定游戏目录
node packages/validator/cli.mjs ./my-game

# 输出机器可读 JSON（stdout 只有 JSON）
node packages/validator/cli.mjs packages/webgal/public/game --json

# 只关心 error，隐藏 warning 明细
npm run validate -- --quiet

# 查看帮助 / 版本
node packages/validator/cli.mjs --help
node packages/validator/cli.mjs --version
```

`package.json` 已声明 bin `webgal-validate`（如果通过 npm link / workspace bin 暴露，可直接执行 `webgal-validate`）。由于验证器没有第三方依赖，即使仓库还没执行 `yarn install` / `npm install` 也可以直接运行。

### 退出码

| 退出码 | 含义 |
| --- | --- |
| `0` | 没有 error（允许存在 warning）。报告末尾为 `结果: PASS` |
| `1` | 存在 error，验证失败。报告末尾为 `结果: FAIL（存在 error，修复后请重新运行验证）` |
| `2` | 用法错误或 IO 错误：未知选项、参数缺失、游戏目录不存在/不是目录、验证器内部错误。错误信息写到 stderr，不输出报告 |

`--json` 与 `--pretty` 同时出现时以最后出现的为准；`--quiet` 不影响退出码，也不改变 JSON 中的 warning 数量。

---

## 2. CLI 选项

```text
node packages/validator/cli.mjs [gameDir] [选项]
```

| 参数 / 选项 | 说明 |
| --- | --- |
| `gameDir`（位置参数） | 游戏根目录，需包含 `scene/` 与 `config.txt`；省略时默认 `packages/webgal/public/game`（相对仓库根目录解析） |
| `--game <dir>` | 用选项形式指定游戏目录（与位置参数二选一） |
| `--json` | 以 JSON 输出完整报告到 stdout（2 空格缩进），stdout 不混入其他文字 |
| `--pretty` | 以文本格式输出报告（默认） |
| `--quiet` | 文本报告隐藏 warning 明细（汇总仍统计 warning 数量）；不影响退出码 |
| `-h`, `--help` | 打印帮助，退出码 0 |
| `-v`, `--version` | 打印验证器版本，退出码 0 |

不支持 `--no-resources`、`--no-references` 等过滤开关——验证范围始终是完整的静态检查。

---

## 3. 输出格式

### 3.1 文本报告（默认）

每条问题占一行（`ERROR` 为 6 字符，`WARN ` 带一个空格便于对齐），有修复建议时紧随一行 `提示:`：

```text
WebGAL 剧本验证（静态检查）

ERROR scene/start.txt:12 [UNKNOWN_COMMAND] 未识别的命令 "changeBgg"，引擎会把它当作说话人，后面的内容会显示成对话
      提示: 是否想写 "changeBg"？否则请检查命令拼写
WARN  scene/start.txt:20 [UNDEFINED_VARIABLE] 变量 "score" 在 文本插值 中被读取，但没有在剧本或 config.txt 中找到赋值
      提示: 先用 setVar:score=...; 赋值，或在 config.txt 中定义；若它来自 callScene 参数请确认调用时已传入

汇总: 2 个场景 / 25 条语句；1 error(s), 1 warning(s)
结果: FAIL（存在 error，修复后请重新运行验证）
```

`--quiet` 时只打印 error 明细与汇总，例如：

```text
WebGAL 剧本验证（静态检查）

（--quiet 已隐藏 warning 明细）

汇总: 2 个场景 / 25 条语句；0 error(s), 0 warning(s)
结果: PASS
```

### 3.2 JSON 报告（`--json`）

```json
{
  "valid": false,
  "summary": {
    "errors": 1,
    "warnings": 1,
    "scenes": 2,
    "sentences": 25
  },
  "issues": [
    {
      "severity": "error",
      "code": "UNKNOWN_COMMAND",
      "message": "未识别的命令 \"changeBgg\"，引擎会把它当作说话人，后面的内容会显示成对话",
      "file": "scene/start.txt",
      "line": 12,
      "category": "command",
      "command": "changeBgg",
      "hint": "是否想写 \"changeBg\"？否则请检查命令拼写"
    }
  ]
}
```

字段说明：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `valid` | boolean | 当且仅当 `summary.errors === 0` 时为 `true` |
| `summary.errors` | number | error 数量 |
| `summary.warnings` | number | warning 数量 |
| `summary.scenes` | number | 成功读取并解析的场景文件数量 |
| `summary.sentences` | number | 有效语句数：所有场景中非注释、非空行、非多行占位行的语句总数 |
| `issues[].severity` | `"error" \| "warning"` | `error` 使 `valid=false` 且退出码为 1；`warning` 只提示 |
| `issues[].code` | string | 稳定的错误码，见第 5 节 |
| `issues[].message` | string | 中文可读说明，包含实际命令名、文件名、表达式等 |
| `issues[].file` | string | 相对游戏根目录的 POSIX 路径，如 `scene/start.txt`、`config.txt`、`animation/animationTable.json`、`flowchart.json` |
| `issues[].line` | number | 1-based 行号；多行语句报首行行号；文件级问题为 `1` |
| `issues[].category` | string | `syntax` / `command` / `argument` / `resource` / `reference` / `variable` / `config` / `structure` |
| `issues[].command` | string? | 与问题相关的命令名或配置项名（如 `changeBg`、`Title_img`）；结构类问题可能没有该字段 |
| `issues[].hint` | string? | 修复建议；没有建议时可能省略 |

`issues` 的排序是确定的：按 `file`、`line`、severity（error 在前）、`code` 升序排列。

---

## 4. 检查项

验证器的解析规则对齐仓库内真实解析器与 runtime：

- 续行预处理与行号占位：`packages/parser/src/sceneTextPreProcessor.ts`
- 语句 / 命令 / 内容 / 参数切分：`packages/parser/src/scriptParser/`
- 参数字符串转布尔/数字与语音参数识别：`packages/parser/src/scriptParser/argsParser.ts`
- 选择枝选项与条件语法：`packages/webgal/src/Core/gameScripts/choose/index.tsx` 的 `ChooseOption.parse`
- 实际注册的命令白名单：`packages/webgal/src/Core/parser/sceneParser.ts` 的 `SCRIPT_TAG_MAP`

为保持零依赖，验证器在 `src/parser.js` 内实现了等价的轻量解析逻辑，不导入需要构建的 `webgal-parser`。

### 4.1 游戏结构

- 游戏目录必须存在且是目录（否则 CLI 退出码 2）。
- 递归扫描 `scene/**/*.txt`；必须存在 `scene/start.txt`。
- `config.txt` 缺失给出 warning；存在时逐行解析 `配置名:值;` 与 ` -key=value` 选项。
- `flowchart.json` 存在时检查是否为合法 JSON。
- `animation/animationTable.json` 存在时检查 JSON 格式与动画文件是否存在，并用于校验动画引用。

### 4.2 剧本语法与命令

- 续行：以空格开头且以 `|` 或 `-` 开头的行会按引擎规则折叠到上一条语句（`-concat` 例外），行号保持与源文件一致。
- 注释：第一个未被 `\` 转义的分号 `;` 后为注释；整行注释不计入语句数；`\;` 视为内容。
- 命令白名单：只接受 runtime 实际注册的命令（`changeFigureDiff`、`character` 等已支持；`if`、`chooseLabel` 会报未注册）。
- 未知命令启发式：
  - 冒号前是明确拼错的命令名（大小写不一致、编辑距离 ≤ 2、或前缀是命令词根如 `change`/`play`/`set`）→ **error** `UNKNOWN_COMMAND`，尽量给出最接近的命令；
  - 形似命令的 lowerCamel 前缀但无法确定 → warning；
  - 普通说话人名（中文、首字母大写、`alice` 这类普通小写单词）→ 按对话处理，不报错。
- 无冒号的行：默认是连续对话；如果第一个词是命令名会提示 `MISSING_COLON`（避免 `changeBg bg.png;` 被静默当成对话）。
- 命令与冒号之间有空白（如 `changeBg :bg.png;`）会报错，因为引擎会把它当成说话人。
- 必填内容：`changeScene`、`callScene`、`label`、`jumpLabel`、`setVar`、`choose`、`wait`、`getUserInput`、`setTextbox`、`intro`、`pixiPerform`、`unlockCg`、`unlockBgm`、`setAnimation`、`setTempAnimation`、`setComplexAnimation`、`setTransform` 等缺少内容会报 `EMPTY_CONTENT`。
  - `changeBg:`、`changeFigure:`、`changeFigureDiff:`、`miniAvatar:`、`bgm:`、`playEffect:`、`playVideo:` 允许空内容或 `none`（用于清空/停止）。
- `wait` 内容必须是非负数字（毫秒），否则 `INVALID_NUMBER`。
- 参数：重复参数给 `DUPLICATE_ARG` warning；`-when` 空值或括号/引号不匹配给 `INVALID_WHEN`。
- `applyStyle` 在当前 4.7+ runtime 已废弃，给 `DEPRECATED_COMMAND` warning。

### 4.3 资源文件

检查以下引用对应的文件是否真实存在于对应资源目录（目录按 runtime `assetSetter` 规则：`game/background`、`game/figure`、`game/bgm`、`game/vocal`、`game/video`、`game/scene`）：

- `changeBg`、`unlockCg`、`intro -backgroundImage` → `background/`
- `changeFigure`、`changeFigureDiff`、`miniAvatar`、立绘口型/眨眼参数（`-mouthOpen`、`-mouthClose`、`-mouthHalfOpen`、`-eyesOpen`、`-eyesClose`）→ `figure/`
- `bgm`、`unlockBgm` → `bgm/`
- `say -vocal=...` 或 `say ... -xxx.ogg/.mp3/.wav/.opus`、`playEffect` → `vocal/`
- `playVideo` → `video/`
- `config.txt`：`Title_img`、`Landing_img`、`Game_Logo`（`|` 分隔多个）→ `background/`；`Title_bgm` → `bgm/`

以下情况跳过存在性检查：

- 远程地址（包含 `http://` / `https://`）；
- 含 `{变量}` 插值的动态文件名；
- `none`（对允许的含义）与空内容。

资源文件不存在为 **error** `MISSING_RESOURCE`，消息会给出期望的相对路径与引用的命令/参数。

### 4.4 场景、标签与分支引用

- `changeScene` / `callScene` 的目标必须以 `.txt` 结尾（否则 `INVALID_SCENE_TARGET`，因为 runtime `sceneFetcher` 会拒绝非 `.txt`），且文件必须存在于 `scene/`（嵌套子目录可用，如 `chapters/ch1.txt`）；不存在报 `MISSING_SCENE`。
- `label:名字` 定义标签；同一场景内重复定义报 `DUPLICATE_LABEL`（runtime 跳转到最后一个同名标签）。
- `jumpLabel:目标` 必须能在当前场景找到同名标签，否则 `MISSING_LABEL`（runtime 找不到标签时会静默跳过，属于严重流程错误）。
- `choose` 选项目标：
  - 含未转义 `.` 的目标按场景文件处理（检查 `.txt` 与文件存在）；
  - 否则按当前场景标签处理（检查标签存在）。
- `choose` 选项语法：
  - 格式 `(显示条件)[启用条件]->选项文本:跳转目标`，多个选项用 `|` 分隔；
  - 缺少 `:跳转目标` → warning `CHOOSE_OPTION_SYNTAX`（引擎不会崩溃，但点击后不会跳转）；
  - 选项文本为空 → warning `CHOOSE_EMPTY_TEXT`；
  - 多个 `->`、条件括号/引号不匹配、空条件 → error `CHOOSE_CONDITION_SYNTAX`；
  - `->` 前没有 `(...)` / `[...]` → warning（条件会被忽略）；
  - `-defaultChoose` 不是 `1..选项数` 的整数 → warning `CHOOSE_INVALID_DEFAULT`。

### 4.5 变量

- `setVar` 内容必须是 `变量名=表达式`，否则 error `SETVAR_SYNTAX`。
- 同时使用 `-global` 与 `-local` 给 warning `SETVAR_SCOPE_CONFLICT`（runtime 按 `-global` 处理）。
- 变量名不是推荐的 ASCII 标识符（`[A-Za-z_$][A-Za-z0-9_$]*`）给 warning `INVALID_VAR_NAME`（中文/含空格变量名无法用于 `-when`）。
- 变量读取位置：
  - 文本与字符串参数中的 `{变量}` 插值；
  - `-when=<表达式>`；
  - `choose` 的 `(显示条件)` / `[启用条件]`；
  - 变量名以 `$` 开头、带 `.` 的内部状态引用、函数调用名、字符串字面量不参与检查。
- 已知变量来源（项目级合并）：
  - 任意场景中的 `setVar` 变量名；
  - `getUserInput` 的变量名；
  - `callScene` 传入的参数名（作为子场景局部变量）以及 `-writeReturnTo=<变量>` 指定的变量名；
  - `config.txt` 中的所有配置键；
  - `$` 前缀内部变量跳过检查。
- 读取但全项目找不到赋值的变量给 warning `UNDEFINED_VARIABLE`（静态启发式，存在控制流时可能误报/漏报，不会使验证失败）。

### 4.6 配置、动画与 JSON

- `config.txt`：
  - 缺少文件 → warning `CONFIG_MISSING`；
  - 非注释行缺少冒号 → warning `CONFIG_LINE_WITHOUT_COMMAND`；
  - 配置键重复 → warning `CONFIG_DUPLICATE_KEY`；
  - `Title_img` / `Landing_img` / `Game_Logo` / `Title_bgm` 缺少资源参数 → error `CONFIG_MISSING_ARG`；
  - 引用资源不存在 → error `MISSING_RESOURCE`；
  - 读取失败 → error `CONFIG_READ_ERROR`。
- `animation/animationTable.json`：
  - 不存在时跳过所有动画检查；
  - 非法 JSON 或不是字符串数组 → error `INVALID_JSON`；
  - 表内动画缺少 `animation/<name>.json` → warning `MISSING_ANIMATION_FILE`；
  - `setAnimation` 内容、`changeBg` / `changeFigure` / `changeFigureDiff` / `character` / `setTransition` 的 `-enter` / `-exit` 引用了表中不存在的动画 → warning `ANIMATION_NOT_FOUND`。
- `flowchart.json` 存在但不是合法 JSON → error `INVALID_JSON`。

---

## 5. 错误码与警告码

共 33 个稳定错误码。下表的“默认级别”中，`error / warning` 表示按场景判定；`error` 会使 `valid=false`、退出码为 1。

| 错误码 | 默认级别 | category | 含义与修复建议 |
| --- | --- | --- | --- |
| `UNKNOWN_COMMAND` | error（明确拼错/未注册命令）；warning（疑似命令前缀） | command | 冒号前的命令未注册。检查拼写与大小写；`if` / `chooseLabel` 在当前 runtime 未启用，改用 `jumpLabel -when` / `choose` |
| `COMMAND_WHITESPACE` | error（带冒号）；warning（无冒号整行） | command | 命令与冒号之间或命令首尾有空白，引擎不会按命令执行。去掉空白 |
| `MISSING_COLON` | warning | command | 无冒号行以命令名开头，会被当作对话。补上 `命令:内容` |
| `EMPTY_CONTENT` | error | command | 必填内容的命令缺少内容。按 hint 补全内容 |
| `INVALID_NUMBER` | error | argument | `wait` 的时长不是非负数字。改成毫秒数值，如 `wait:1000;` |
| `INVALID_WHEN` | error | argument | `-when` 为空或括号/引号不匹配。检查表达式 |
| `DUPLICATE_ARG` | warning | argument | 同一语句中参数键重复，引擎只读第一个。删除多余项 |
| `CHOOSE_INVALID_DEFAULT` | warning | argument | `-defaultChoose` 不是 `1..选项数` 的整数，快速预览会忽略。改成合法编号或删除 |
| `CHOOSE_OPTION_SYNTAX` | warning | syntax | `choose` 选项缺少 `:跳转目标`。补上场景文件或标签（`场景.txt` / `标签名`） |
| `CHOOSE_EMPTY_TEXT` | warning | syntax | `choose` 选项显示文本为空。在冒号前补文本 |
| `CHOOSE_CONDITION_SYNTAX` | error（不匹配/空条件/多个 `->`）；warning（`->` 前无条件括号） | syntax | `choose` 条件格式错误。格式：`(显示条件)[启用条件]->文本:目标` |
| `SETVAR_SYNTAX` | error | variable | `setVar` 缺少 `=` 或变量名为空。写法：`setVar:变量=值;` |
| `INVALID_VAR_NAME` | warning | variable | 变量名不是推荐标识符。改用字母/下划线开头、仅含字母数字下划线，避免在 `-when` 中失效 |
| `SETVAR_SCOPE_CONFLICT` | warning | variable | 同时使用 `-global` 与 `-local`，按 `-global` 处理。只保留一个 |
| `UNDEFINED_VARIABLE` | warning | variable | 读取的变量在项目中没有赋值。先 `setVar`、在 `config.txt` 定义，或确认 `callScene` 已传入 |
| `MISSING_RESOURCE` | error | resource | 引用的资源文件不存在。检查文件名、扩展名、大小写与资源目录 |
| `ANIMATION_NOT_FOUND` | warning | resource | 引用的动画不在 `animation/animationTable.json`。检查动画名或补充定义 |
| `MISSING_ANIMATION_FILE` | warning | resource | 动画表声明了动画但缺少 `animation/<name>.json`。补充文件或移除声明 |
| `INVALID_JSON` | error | structure / resource | `flowchart.json` 或 `animation/animationTable.json` 不是合法 JSON / 结构不对。修复 JSON |
| `MISSING_SCENE` | error | reference | `changeScene` / `callScene` / `choose` 引用的场景文件不存在。在 `scene/` 下创建或修正文件名 |
| `INVALID_SCENE_TARGET` | error | reference | 场景目标不是 `.txt` 结尾。补上 `.txt` |
| `MISSING_LABEL` | error | reference | `jumpLabel` / `choose` 跳转的标签在当前场景未定义。添加 `label:名字;` 或修正拼写 |
| `DUPLICATE_LABEL` | error | reference | 同一场景内标签重复定义。合并或改名（runtime 会跳到最后一个同名标签） |
| `NO_SCENES` | error | structure | `scene/` 下没有任何 `.txt` 剧本文件。至少创建 `scene/start.txt` |
| `START_SCENE_MISSING` | error | structure | 缺少初始场景 `scene/start.txt`（引擎默认入口） |
| `SCENE_READ_ERROR` | error | structure | 场景文件无法读取。检查文件权限/编码/路径 |
| `CONFIG_MISSING` | warning | config | 缺少 `config.txt`，标题等配置使用默认值。可从模板复制 |
| `CONFIG_READ_ERROR` | error | config | `config.txt` 无法读取 |
| `CONFIG_LINE_WITHOUT_COMMAND` | warning | config | `config.txt` 非注释行缺少冒号或配置名为空，该行被忽略 |
| `CONFIG_DUPLICATE_KEY` | warning | config | 配置键重复，后者覆盖前者 |
| `CONFIG_MISSING_ARG` | error | config | `Title_img` / `Landing_img` / `Game_Logo` / `Title_bgm` 缺少资源文件名 |
| `DEPRECATED_COMMAND` | warning | command | 使用了已废弃的 `applyStyle`（4.7+ 运行时忽略）。改用界面模板或 `userStyleSheet.css` |

---

## 6. 常见错误与修复示例

### 未知命令 / 拼写错误

```text
ERROR scene/start.txt:12 [UNKNOWN_COMMAND] 未识别的命令 "changeBgg"，引擎会把它当作说话人，后面的内容会显示成对话
      提示: 是否想写 "changeBg"？否则请检查命令拼写
```

```text
# 错误
changeBgg:bg.png;
# 正确
changeBg:bg.png -next;
```

### 缺少资源

```text
ERROR scene/start.txt:3 [MISSING_RESOURCE] 找不到资源文件 background/bg.png（changeBg 的内容 引用）
      提示: 确认文件存在且大小写、扩展名一致；默认资源目录为 game/background/
```

把图片放到 `packages/webgal/public/game/background/bg.png`，或把脚本改成实际存在的文件名。

### 跳转目标不存在

```text
ERROR scene/start.txt:8 [MISSING_SCENE] callScene 引用的场景文件 scene/child.txt 不存在
      提示: 在 game/scene/ 下创建 child.txt，或检查文件名拼写/大小写
```

### 变量未赋值

```text
WARN  scene/start.txt:10 [UNDEFINED_VARIABLE] 变量 "score" 在 文本插值 中被读取，但没有在剧本或 config.txt 中找到赋值
      提示: 先用 setVar:score=...; 赋值，或在 config.txt 中定义；若它来自 callScene 参数请确认调用时已传入
```

```text
setVar:score=0;
分数：{score};
```

### `choose` 条件 / 目标写法

```text
# 合法：显示条件 + 启用条件 + 场景/标签混合目标
setVar:ticket=true;
setVar:power=1;
choose:(ticket==true)[power>1]->进入:chapter2.txt|能量不足:power_low -defaultChoose=1;
label:power_low;
...
```

---

## 7. JavaScript API

```js
import {
  validateGame,
  validateScene,
  formatReport,
  ValidatorError,
} from './packages/validator/src/index.js';
```

### `validateGame(gameDir)`

校验整个游戏目录并返回报告对象（结构见 3.2）。目录不存在或不是目录时抛出 `ValidatorError`，其 `code` 为 `'GAME_DIR_NOT_FOUND'`：

```js
try {
  const report = validateGame('packages/webgal/public/game');
  console.log(report.valid, report.summary);
  console.log(formatReport(report, { quiet: false }));
} catch (error) {
  if (error instanceof ValidatorError) {
    console.error(error.code, error.message);
  }
}
```

### `validateScene(rawText, options?)`

校验单段场景脚本文本，用于编辑器/Agent 做即时检查：

```js
const report = validateScene(
  'changeBg:bg.png -next;\nlabel:again;\njumpLabel:again -when=score>0;\n',
  {
    file: 'scene/start.txt', // 报告里显示的文件名，默认 'scene.txt'
    gameDir: 'packages/webgal/public/game', // 可选：提供后额外检查资源/场景文件/动画表/config
  },
);
```

- 不传 `gameDir`：只做单场景静态检查（语法、命令、参数、choose 选项、本场景标签引用、本场景内变量），**不检查**资源文件是否存在、场景目标文件是否存在与动画表；
- 传入 `gameDir`：额外解析该目录的 `config.txt`、`animation/animationTable.json`，检查资源文件、场景目标文件存在性；
- `summary.scenes` 固定为 `1`；无法解析跨场景变量定义，`UNDEFINED_VARIABLE` 仅为 warning。

### `formatReport(report, options?)`

把报告格式化为文本；`options.quiet === true` 时隐藏 warning 明细。返回字符串（不含末尾换行）。

### `ValidatorError`

`validateGame` 的 IO 级错误类型：`error.name === 'ValidatorError'`，`error.code === 'GAME_DIR_NOT_FOUND'`。

---

## 8. 实现结构

```text
packages/validator/
├── cli.mjs                 # 命令行入口（参数解析、退出码、文本/JSON 输出）
├── package.json            # 零依赖；bin: webgal-validate；test 脚本
├── src/
│   ├── index.js            # 对外导出 validateGame / validateScene / formatReport / ValidatorError
│   ├── parser.js           # 续行预处理、语句/参数/choose 解析、命令白名单、表达式变量提取
│   ├── validator.js        # 检查规则与项目模型
│   └── reporter.js         # 文本报告格式化
└── test/
    └── validator.test.mjs  # node:test 测试套件（13 组用例）
```

根目录脚本（`package.json`）：

- `npm run validate` → `node packages/validator/cli.mjs`
- `npm run validator:test` → `node --test packages/validator/test/*.test.mjs`

---

## 9. 测试

```bash
npm run validator:test
# 等价于
node --test packages/validator/test/*.test.mjs
```

测试覆盖：合法最小游戏、未知命令与建议、命令空白与缺冒号、资源/远程/动态插值、场景与标签引用、choose 语法与条件、setVar 作用域与未定义变量、多行续写行号、注释/转义、config 与动画表、缺少 start.txt 与非法 JSON、`validateScene` API、CLI 退出码/JSON/`--quiet`。

当前默认 demo 的基线结果（`npm run validate`）：

```text
汇总: 16 个场景 / 389 条语句；0 error(s), 4 warning(s)
结果: PASS
```

这 4 条 warning 来自上游 demo 自身：

- `scene/demo_changeConfig.txt:7`：`{Debug}` 没有赋值；
- `scene/demo_en.txt:18`、`scene/demo_ja.txt:19`：动画 `l2c` 不在 `animationTable.json`；
- `scene/demo_escape.txt:3`：`choose` 选项没有跳转目标（测试转义用的边缘脚本）。

---

## 10. 局限与设计边界

1. **静态检查，不执行脚本**：不会运行引擎、不会计算变量运行期取值，也不判断分支可达性、死循环、数值溢出等运行期问题。
2. **动态引用跳过**：资源名、场景名、标签名、动画名中包含 `{变量}` 插值时无法静态确定，跳过存在性检查；不会因为未知插值而报资源错误。
3. **不联网**：`http://` / `https://` 资源只跳过检查，不验证可访问性。
4. **不校验未知识别参数名**：引擎脚本参数面较宽且 `callScene` 可向子场景传任意局部变量，因此只检查重复参数、`-when` 语法、`wait` 数字、`defaultChoose` 等明确规则，不对“未知参数”报错，避免误伤合法写法。
5. **命令白名单对应 runtime 4.7**：以 `packages/webgal/src/Core/parser/sceneParser.ts` 的 `SCRIPT_TAG_MAP` 为准；`packages/parser` 里保留但 runtime 未注册的 `if` / `chooseLabel` 会被报错。如果将来 runtime 增删命令，请同步更新 `src/parser.js` 的 `KNOWN_COMMANDS`。
6. **标签是场景局部的**：`jumpLabel` 与 `choose` 的标签目标只在当前场景查找；跨场景跳转请使用 `changeScene` / `callScene` 指向 `.txt`。
7. **变量未定义是 warning 启发式**：项目级合并所有赋值位置；条件分支内赋值、`setVar` 动态拼接、引擎外部注入变量等可能造成误报或漏报，不会阻断验证。
8. **资源仅检查存在性**：不检查图片/音频是否损坏、Live2D/Spine 模型内部结构、`userStyleSheet.css`、模板文件、字体与未引用资源；资源路径大小写敏感（Linux 上按实际文件系统判断）。
9. **动画检查依赖 `animationTable.json`**：没有该文件时不检查动画引用；`setComplexAnimation` 的内置动画、`setTempAnimation` 的内联 JSON 不做名称表校验。
10. **`validateScene` 不支持跨场景分析**：单场景 API 无法获知其他场景的变量/标签/场景文件，跨场景检查请使用 `validateGame` 或传 `gameDir`。
11. **`config.txt` 为可选项**：缺失只报 warning（引擎有默认配置）；但 `scene/start.txt` 缺失为 error，因为引擎默认入口固定为 `start.txt`。
12. **不检查 `scene/` 之外的非引用资源**：如 `template/`、`animation/*.json` 中未被表引用的文件是否合法等。

---

## 11. 与 Agent 工作流集成

仓库根目录的 `AGENTS.md` 约定：Agent 直接编辑 `packages/webgal/public/game/` 下的剧本、`config.txt` 与资源，不经过图形化编辑器；完成前运行 `npm run validate`，修复全部 error 并 review warning。

推荐循环：

```bash
# 1. 编写/修改剧本
# 2. 运行校验
npm run validate
# 3. 按报告修复 error（必要时用 --json 交给脚本处理）
node packages/validator/cli.mjs packages/webgal/public/game --json > validate-report.json
# 4. 再次验证直到 exit code 0
```

`--json` 报告适合 Agent/CI 直接解析：先过滤 `summary.errors`，再按 `file` + `line` 定位修改；`warning` 逐条判断是否需要修复。

相关文档：

- [仓库使用文档（中文）](../../docs/zh-CN/README.md)
- [Agent 创作流程](../../docs/zh-CN/agent-workflow.md)
- [剧本语法指南](../../docs/zh-CN/script-guide.md)
- [命令参考](../../docs/zh-CN/command-reference.md)
- [验证系统专题文档](../../docs/zh-CN/validation.md)

---

## 12. 许可证

MPL-2.0（与 WebGAL 仓库一致）。
