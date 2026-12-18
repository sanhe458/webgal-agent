# 常见错误与修复

本文按“现象 / 验证器错误码 → 原因 → 修复”整理 Agent 写 WebGAL 剧本时最常遇到的问题。验证器输出的 `file:line [CODE] message` 与 `提示` 是最直接的定位依据；完整错误码见 [validation.md](./validation.md#4-错误码总表)。

## 1. 命令与语法类

### 1.1 拼写错误或大小写错误（`UNKNOWN_COMMAND`）

**现象**：写成了 `changebackground:bg.png;`、`setVars:a=1;`、`ChangeBg:bg.png;`，验证器报 `UNKNOWN_COMMAND`，游戏里该行被当成 `说话人:台词` 显示出来。

**原因**：命令区分大小写，且未注册的命令会回退为对话；`changebackground` 的冒号前会被当作说话人。

**修复**：

```webgal
; 错误
ChangeBg:bg.png;
changebackground:bg.png;

; 正确
changeBg:bg.png;
```

按 [command-reference.md](./command-reference.md) 的命令列表核对拼写（如 `changeFigure`、`changeScene`、`setVar`、`changeFigureDiff`）。

### 1.2 使用未启用命令 `if` / `chooseLabel`（`UNKNOWN_COMMAND`）

**原因**：这两个命令只在解析器配置里遗留，运行时并未注册。

**修复**：用 `-when` 与 `jumpLabel`/`choose` 替代：

```webgal
; 错误
if:score>10;
chooseLabel:good:bad;

; 正确
jumpLabel:good -when=score>10;
jumpLabel:bad;
```

### 1.3 命令与冒号之间有空格（`COMMAND_WHITESPACE`）

```webgal
; 错误：冒号前有空格，整行会被当成说话人 "changeBg " 的对话
changeBg :bg.png;

; 正确
changeBg:bg.png;
```

### 1.4 使用中文冒号（通常不报错，但行为错误）

```webgal
; 错误：整行成为没有说话人的对话文本，不是命令
背景:changeBg:bg.png;
; 同样：这不是“旁白”说话，而是普通对话内容（若此前有说话人则可能错误延续）
旁白：你好;

; 正确：命令和说话人都必须使用英文冒号
changeBg:bg.png;
旁白:你好;
```

**排查**：检查输入法是否切到中文标点。验证器若提示 `UNKNOWN_COMMAND`/`MISSING_COLON`，优先检查冒号。

### 1.5 命令缺少冒号（`MISSING_COLON`）

```webgal
; 警告：以命令名开头但没有冒号，引擎按对话处理
changeBg bg.png;

; 正确
changeBg:bg.png;
```

### 1.6 必填内容为空（`EMPTY_CONTENT`）

如 `label:;`、`jumpLabel:;`、`setAnimation: -target=alice;`、`setTempAnimation:;`、`setTransform:;`。补全内容；资源类命令如 `changeBg:none;` 是合法关闭写法，但 `unlockCg`、`unlockBgm` 不能为空。

### 1.7 注释把参数吞掉或分号位置不对

```webgal
; 错误：-next 写在分号后，成为注释，不会生效
changeBg:bg.png; 立即切换 -next;

; 正确
changeBg:bg.png -next; 立即切换
```

规范：**参数写在分号前**，注释写在分号后。

### 1.8 多行语句写法错误

续行必须**以空白开头**，且 `trimStart()` 后以 `-` 或 `|` 开头；中间不能有空行；分号/注释只能放最后一行；含 `-concat` 的行不参与自动续写。

```webgal
; ✅ 正确
changeFigure:stand.png
  -left
  -id=alice
  -next;

; ❌ 错误：续行没有缩进
changeFigure:stand.png
-left;
```

### 1.9 文本中的语法符号未转义

`:`、`;`、`|`、`,`、`.` 在特定位置有语法含义。显示为普通文字时加 `\`：

```webgal
; 可能被解析成命令/说话人/选项分隔
方法: A:B;

; 更安全
旁白:方法\: A\:B;
; 或
方法：A：B;
```

常见陷阱：文本拓展语法的 CSS 分号需写成 `\;`：`[文字](style=color:red\;)`。

### 1.10 JSON 参数被空格加 `-` 截断

参数按「空格 + `-`」切分。JSON 里负数如果写成 `"x": -500`，` -500` 会被当作一个参数，导致 JSON 不完整：

```webgal
; 危险
setTransform:{"position":{"x": -500}} -target=alice -duration=500;

; 正确：去掉冒号后的空格
setTransform:{"position":{"x":-500}} -target=alice -duration=500;
```

同理，JSON 内字符串值避免出现 ` -` 片段；整个 JSON 必须写在同一行（或使用多行续行规则，但不推荐）。

## 2. 资源类

### 2.1 找不到资源文件（`MISSING_RESOURCE`）

**原因**：

1. 文件未放入对应目录；
2. 剧本中多写了 `game/background/` 等前缀；
3. 扩展名/大小写不一致（`Bg.PNG` vs `bg.png`，部署到 Linux 服务器会暴露）；
4. 目录用错：`changeBg` 去 `background/`，`changeFigure` 去 `figure/`，`bgm` 去 `bgm/`，`playEffect`/语音去 `vocal/`，`playVideo` 去 `video/`。

**修复**：

```webgal
; 错误：带了目录前缀
changeBg:game/background/room.png;
; 正确：文件位于 game/background/room.png
changeBg:room.png;
```

补充文件，或修正路径大小写。若使用动态路径 `changeBg:{bgName}.png;`，验证器会跳过存在性检查，但运行时仍须保证文件存在。

### 2.2 远程资源不被检查

`changeBg:https://example.com/bg.png;` 可运行但验证器会跳过。生成可离线/可发布游戏时建议下载到本地对应目录。

### 2.3 立绘/背景没有出现或关不掉

- 路径错或文件不存在（先看 `MISSING_RESOURCE`）。
- 立绘用了 `-id=alice`，后续 `changeFigure:none` 忘记带 `-id=alice` 或方位，导致关错目标。
- 没有加 `-next` 且当前语句被阻塞/演出未结束。
- 切换场景后旧立绘仍存在——场景切换不会清舞台，需显式 `changeFigure:none -id=alice -next;`。
- 目标 id 弄错：未写 `-id` 的立绘默认 id 是 `fig-left` / `fig-right` / `fig-center`；`setTransform` 等命令的 `-target` 必须与之一致。

```webgal
changeFigure:alice/normal.png -id=alice -left -next;
setTransform:{"position":{"x":-100}} -target=alice -duration=500 -next;
changeFigure:none -id=alice -next;
```

### 2.4 组合立绘（`character`）没有显示

- 内容应是 `figure/` 下的**角色目录**（目录内有 `figure.json`），不是单个图片路径。
- `figure.json` 中 `components[].src` 必须相对角色目录且文件存在；`presets` 引用的部件名必须在 `components` 中定义。
- `.预设名` 若不存在或为空，会回退到默认显示并告警；`-components` 优先于 `.预设名`。
- 注意验证器当前只检查引用文件存在性，不深入校验 `figure.json` 内部结构，需要自行核对。

## 3. 场景、分支与标签

### 3.1 场景文件不存在（`MISSING_SCENE` / `INVALID_SCENE_TARGET`）

- `changeScene` / `callScene` 的内容必须是以 `.txt` 结尾且存在于 `game/scene/` 的相对路径：

```webgal
; 错误
changeScene:chapter2;
changeScene:章节2.txt;

; 正确
changeScene:chapter2.txt;
changeScene:chapter_02/part_01.txt;
```

- 首尾多余空格会导致找不到文件（验证器会提示去掉空白）。
- `choose` 目标中如果包含 `.` 会被当作场景文件，例如 `choose:继续:chapter2` 是去找标签 `chapter2`，而 `choose:继续:chapter2.txt` 是找场景文件。

### 3.2 标签不存在（`MISSING_LABEL`）

`jumpLabel` 只能在**当前场景**内跳转。要跳到别的场景文件请用 `changeScene`/`callScene`。

```webgal
; 错误：目标在另一个场景文件里
jumpLabel:ending;

; 正确：本场景定义标签
label:ending;
end;
```

常见原因：标签名拼写/大小写不一致、首尾空格、把标签写在了别的场景、或 `choose` 目标写成标签名但本场景没有该标签。

### 3.3 标签重复（`DUPLICATE_LABEL`）

同一场景文件里不能有两个同名 `label`。改名，或删除多余的定义（引擎会跳到最后一个同名标签，行为易错）。

### 3.4 选错了分支/两个分支都执行

**原因**：每个分支结尾没有跳转，程序顺序执行落入下一个分支。

```webgal
; 错误
choose:A:a|B:b;
label:a;
A 内容。;
label:b;
B 内容。;
; 选了 A 会继续执行 B 内容

; 正确
choose:A:a|B:b;
label:a;
A 内容。;
jumpLabel:end;
label:b;
B 内容。;
label:end;
```

### 3.5 `choose` 选项格式问题

- `CHOOSE_OPTION_SYNTAX`：某个选项缺少 `:跳转目标`（例如只写 `choose:继续;` 或误用多个冒号没有转义）。
- `CHOOSE_EMPTY_TEXT`：冒号前没有选项文本，如 `choose::label_a;`。
- `CHOOSE_CONDITION_SYNTAX`：条件前缀格式错误。正确格式为：

```webgal
choose:(显示条件)[启用条件]->选项文本:目标|无条件选项:other;
```

条件必须用英文圆括号/方括号；一个选项最多一个 `->`；不需要条件时不要写 `->`。

- `CHOOSE_INVALID_DEFAULT`：`-defaultChoose` 超出选项数量或不是正整数（从 1 开始）。
- 选项文本中的英文冒号、`|` 需要转义（`\:`、`\|`），或改用中文标点。

### 3.6 子场景 `callScene` 返回值没拿到

- 父场景需要写 `-writeReturnTo=<变量名>`。
- 子场景要写 `return:值;`（有冒号）；只写 `return;` 表示空返回值。
- 传参 `callScene:battle.txt -hp=100;` 后，子场景直接读 `{hp}`；在子场景写 `setVar:hp=...;` 默认修改的是舞台变量（会带回父场景），若只想临时修改用 `-local`。

## 4. 变量与条件

### 4.1 `setVar` 格式错误（`SETVAR_SYNTAX`）

必须写变量名和等号：

```webgal
; 错误
setVar:score;
setVar: = 10;
setVar score=10;

; 正确
setVar:score=10;
setVar:score = score + 1;
```

### 4.2 条件不生效或行为异常

- 条件里比较相等必须用 `==`，不是 `=`：

```webgal
; 错误：-when 中单个 = 不是相等比较
jumpLabel:good -when=score=10;

; 正确
jumpLabel:good -when=score==10;
```

- 字符串必须加英文双引号：`-when=name=="小明"`。
- `-when` 缺少表达式（写成 `-when;`）或括号不平衡会报 `INVALID_WHEN`。
- 变量名不要用中文/空格；`INVALID_VAR_NAME` 提示的变量名无法在 `-when` 表达式中可靠使用。
- 条件判断依赖的变量需要先赋值；未赋值读取会得到 `{变量名}` 或未定义，验证器报 `UNDEFINED_VARIABLE` warning。

### 4.3 变量作用域混淆

```webgal
setVar:seen=true -global;   ; 跨存档/周目全局
setVar:temp=1 -local;       ; 仅当前 callScene 调用帧
setVar:score=0;             ; 舞台变量，随剧情与存档保留
```

同时写 `-global` 和 `-local` 会产生 `SETVAR_SCOPE_CONFLICT` warning，并以 `-global` 为准。

### 4.4 读取未定义变量（`UNDEFINED_VARIABLE`）

先用 `setVar` 赋值，或在 `config.txt` 定义，或确认 `callScene` 调用处传入了该参数。注意验证器是全局集合判断，某些跨场景/子场景动态变量可能被误报，需结合逻辑确认。

### 4.5 `getUserInput` 拿不到值

- 内容是**变量名**，不是提示文本：`getUserInput:player_name -title=你的名字;`
- 后续用 `{player_name}` 读取；注意拼写一致。

## 5. 配置与动画

### 5.1 `config.txt` 问题

- `CONFIG_MISSING`：缺 `config.txt`（warning），游戏会使用默认标题/资源；建议补齐。
- `CONFIG_MISSING_ARG`：`Title_img:`、`Title_bgm:`、`Game_Logo:` 后没有写文件名。
- `CONFIG_DUPLICATE_KEY`：同一配置键写了两遍，后者覆盖前者。
- `Title_img` 引用文件必须在 `background/`，`Title_bgm` 在 `bgm/`；`Game_Logo` 多个用 `|` 分隔且都在 `background/`。
- 配置键会作为全局变量暴露，可在剧本中用 `{键名}` 读；也可用 `setVar:Game_name=新标题 -global;` 运行时改标题。

### 5.2 动画找不到（`ANIMATION_NOT_FOUND` / `MISSING_ANIMATION_FILE`）

- `setAnimation:shake -target=...` 的动画名必须在 `game/animation/animationTable.json` 数组中，并且 `game/animation/shake.json` 存在。
- `changeBg`/`changeFigure`/`changeFigureDiff`/`character`/`setTransition` 的 `-enter`/`-exit` 动画名也要在表中。
- 只想临时写动画可用 `setTempAnimation`，不依赖表与文件。
- 删除动画后记得同步从 `animationTable.json` 移除，避免 `MISSING_ANIMATION_FILE`。

### 5.3 `setAnimation` / `setTransform` 无效或没有动画

- 检查 `-target` 是否与立绘 `-id`（或默认 `fig-left`/`fig-right`/`fig-center`、背景 `bg-main`）一致。
- 检查 JSON 是否因「空格 + `-`」被参数切分破坏（见 1.10）。
- 需要连续动画可用 `-continue`/`-parallel`/`-keep`；同一目标后写的动画会替换先写的动画。
- `setTransform` / `setTempAnimation` 的参数名大小写敏感（`position`、`rotation`、`scale` 等）。

### 5.4 `pixiPerform` 没效果

当前内置名称固定为 `snow`、`heavySnow`、`rain`、`cherryBlossoms`；写错名字不会报错但不会播放。用 `pixiInit;` 重置/清理。

## 6. 运行时与预览

### 6.1 验证通过但页面打不开或白屏

1. 确认是在仓库根目录执行 `yarn install` 后 `yarn dev`（首次需 `corepack enable` 或已有 Yarn 1.x）。
2. 确认 `packages/webgal/public/game/scene/start.txt` 存在且内容可解析。
3. 打开浏览器开发者工具查看控制台错误：常见为资源 404（路径/大小写/缺文件）或 JSON 写错。
4. 修改了引擎/解析器源码后需要重新 `yarn dev` 或 `yarn build`。

### 6.2 修改剧本后页面没变化

- 刷新页面；若仍是旧内容，检查是否改错文件/目录（应改 `packages/webgal/public/game/`）。
- 清浏览器缓存或强制刷新；发布环境注意 Service Worker/缓存。

### 6.3 对话框不出现 / 文本错位

- `setTextbox:hide;` 后忘了 `setTextbox:on -next;`。
- 文本内容与说话人均为空。
- 对话被 `-concat` 接到上一句；或 `-notend` 链式演出没有以正常对话结束。
- 台词含未转义的 `;` 被截断：用 `\;`。

### 6.4 剧情跳转后背景/立绘/音乐残留

场景切换不会自动清舞台。在 `changeScene` 前清理：

```webgal
changeFigure:none -id=alice -next;
changeBg:none -next;
bgm:none -next;
setTextbox:on -next;
changeScene:next.txt;
```

## 7. 排错顺序建议

1. 运行 `npm run validate`，先按 `file:line` 从第一条 **ERROR** 开始修，改完重跑（后面的错误有时是前面语法错误引发的连锁误报）。
2. 逐条看 **WARN**：`UNDEFINED_VARIABLE`、`ANIMATION_NOT_FOUND` 往往是真实问题；`UNKNOWN_COMMAND` 若确实是英文说话人名可忽略。
3. 静态检查无 error 后，在浏览器里走通主线与每个分支，重点看资源加载、target 动画、变量条件、子场景返回。
4. 若报告与预期不符，确认修改的是 `packages/webgal/public/game` 下的文件，或运行 `node packages/validator/cli.mjs <你的目录> --json` 查看结构化明细。
