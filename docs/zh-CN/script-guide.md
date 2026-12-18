# 剧本语法指南

WebGAL 剧本是纯文本文件，约定使用 `.txt` 扩展名，放在 `game/scene/` 下。本文覆盖编写游戏需要的全部语法与常用演出能力；每个命令的完整参数表见 [command-reference.md](./command-reference.md)。

## 1. 解析模型与基础写法

### 1.1 一行一条语句

引擎按行解析剧本，每一行通常是一条语句。规范格式：

```webgal
命令名:语句内容 -参数=值 -开关参数; 这是行内注释
```

- **英文冒号 `:`** 分隔命令名与内容，只取第一个未转义的冒号。
- **英文分号 `;`** 结束语句。分号之后的内容是注释，不会执行。虽然引擎按行切分，一行没有 `;` 时通常也能解析，但**规范写法要求每条语句以 `;` 结束**，以免注释、续行、转义出现歧义。
- **只有分号的行是单行注释**：`; 这是一条注释`。
- **空白行**会被当作注释跳过。

### 1.2 多行语句

一条语句过长时可以拆成多行。续行必须满足：

- 行首以空白字符开头；
- 去掉空白后的第一个字符是 `-` 或 `|`。

```webgal
changeFigure:stand.webp
  -left
  -id=fig1
  -next;
```

等价于 `changeFigure:stand.webp -left -id=fig1 -next;`。

注意：

- 分号/行内注释只能写在最后一行。
- 空行会终止多行语句。
- 含 `-concat` 的行不会作为多行续接。
- 行尾写 `\` 可以强制续行（可绕过上述限制）。
- 以「空格 + `-`」开头的对白会被误认为续行；对白以破折号开头时不要保留行首空格。

### 1.3 转义

以下符号是语法符号，作为普通文本显示时在符号前加反斜杠：

| 原符号 | 写法 |
| :-- | :-- |
| `:` | `\:` |
| `,` | `\,` |
| `.` | `\.` |
| `;` | `\;` |
| `|` | `\|` |

```webgal
intro:我会显示出来：\:\,\.\;不信你看看 -hold;
WebGAL:这里的\:\;只是普通文字;
choose:我会显示出来\:看看:nextLabel;
```

注意文本拓展语法中写 CSS 时，CSS 的分号要写成 `\;`：

```webgal
WebGAL:这是[红色文字](style=color:red\;);
```

### 1.4 `none` 关键字

资源类命令中，语句内容为空或写 `none` 表示关闭/移除该对象：

```webgal
changeBg:none;
changeFigure:none;
bgm:none;
```

### 1.5 对话的简写

WebGAL 的 `say` 是最常用的命令，支持三种写法：

```webgal
; 1. 显式命令
say:你好，世界！ -speaker=艾丽丝;

; 2. 说话人简写：第一个英文冒号前不是已知命令时，整段作为说话人
艾丽丝:你好，世界！;

; 3. 无英文冒号的整行：沿用上一位说话人，内容就是整行文本
这是没有指定说话人的旁白或台词。;

; 4. 行首就是英文冒号：清空说话人，显示为旁白
:这是旁白。;
```

- 同一场景中，上一句的说话人会延续到下一句，直到出现新的说话人、`-clear` 或清空说话人。
- 对话内容可用 `|` 强制分行显示。
- 未识别的“命令名”都会按对话处理，例如 `旁白:内容;`。因此**自定义命令名不存在**；如果需要动作描述，请用旁白对话而不是编造命令。

### 1.6 通用参数

以下参数可加在语句末尾，用空格隔开：

| 参数 | 说明 |
| :-- | :-- |
| `-next` | 立即执行下一条语句，不等待本句演出结束。可与多条语句组合实现并行演出。 |
| `-when=<条件>` | 仅当条件为真时执行本语句。可用在所有语句上。 |
| `-notend` | 用于对话：文本显示完毕后立即继续下一条语句，不等玩家点击。 |
| `-concat` | 用于对话：把本句接到上一句对话之后（常用于在对话过程中插入演出）。 |
| `-clear` | 用于对话或立绘：清空说话人/清除目标。 |
| `-continue` | 演出类命令：在前一段演出后继续追加，而非替换（动画/变换）。 |
| `-parallel` | 演出类命令：与上一段动画并行执行。 |
| `-keep` | 演出类命令：动画跨语句持续，不被下一条普通语句打断，直到被新动画替换或结束。 |
| `-duration=<毫秒>` | 演出持续时间。 |
| `-ease=<缓动>` | 缓动函数，如 `linear`、`easeIn`、`easeOut`、`easeInOut`、`bounceOut`、`circIn` 等。 |

示例：在对话中切换立绘

```webgal
艾丽丝:等一下—— -notend;
changeFigure:alice/surprised.png -id=alice -left -next;
艾丽丝:你身后那是什么？ -concat;
```

`-when` 示例：

```webgal
setVar:coin=10;
jumpLabel:buy -when=coin>=3;
changeScene:bad_end.txt -when=mood=="sad";
```

## 2. 场景、分支与流程

### 2.1 入口与切换场景

游戏从 `game/scene/start.txt` 开始。切换场景：

```webgal
changeScene:chapter_02.txt;
```

- 场景路径相对 `game/scene/`，可带子目录：`changeScene:chapter_01/part_02.txt;`。
- `changeScene` 成功后，当前场景后续语句不会执行。
- **切换场景不会清空舞台**：背景、立绘、BGM、文本框状态会保留到新场景。需要时先清理：

```webgal
changeFigure:none -next;
changeBg:none -next;
bgm:none -next;
setTextbox:on -next;
changeScene:chapter_02.txt;
```

### 2.2 标签跳转

同一场景内跳转：

```webgal
jumpLabel:label_b;

label:label_a;
艾丽丝:这是 A 分支。;
jumpLabel:end;

label:label_b;
艾丽丝:这是 B 分支。;

label:end;
艾丽丝:剧情汇合。;
```

- `label:<名称>;` 定义标签，`jumpLabel:<名称>;` 跳转。
- 标签名在**同一场景内唯一**；`jumpLabel` 的目标必须在当前场景存在。
- 条件跳转：`jumpLabel:target -when=cond;`。
- 顺序执行：如果没有在分支结尾跳走，会继续执行下面分支的语句，所以每个分支结尾都要显式 `jumpLabel` / `changeScene` / `end`。

### 2.3 选项分支

```webgal
choose:去商店:chapter_01/shop.txt|待在家里:stay_home;

label:stay_home;
艾丽丝:那就在家吧。;
```

- 多个选项用 `|` 分隔，格式为 `选项文本:目标`。
- **目标是场景文件还是标签由是否包含 `.` 决定**：含英文点号（如 `chapter_01/shop.txt`）按场景文件处理；否则按当前场景内的标签处理。
- 玩家选择后暂停解除；跳场景则不再执行当前场景后续语句，跳标签则从标签处继续。
- 条件显示/启用：

```webgal
choose:(hasTicket==true)->出示门票:ticket|(doorPower>0)[doorPower>1]->强行开门:force|回家:home;
```

  - `(条件)` 控制该选项是否**显示**；
  - `[条件]` 控制该选项是否**可点击**；
  - `->` 分隔条件前缀和选项正文；条件表达式写法与 `-when` 相同。
- `-defaultChoose=<序号>`：快速预览/默认选择时使用的选项序号（从 1 开始）。
- 无条件前缀、无条件的选项始终显示且可点击。
- 选项文本中如需使用 `:`、`|`、`->` 等，按转义规则处理或避免使用。

### 2.4 调用子场景与返回

```webgal
; 父场景
callScene:battle.txt -enemy=史莱姆 -hp=100 -writeReturnTo=result;
战斗结束：{result};
```

```webgal
; battle.txt
{enemy}:HP={hp};
setVar:hp=hp-10 -local;
return:胜利;
```

- `callScene` 执行完子场景后返回父场景原位置继续执行。
- 传给 `callScene` 的任意参数（`-enemy=史莱姆`、`-hp=100`）在子场景中成为**局部变量**，可直接用 `{enemy}`、`{hp}` 读取或在表达式中使用。
- 子场景中用 `-local` 写入的变量只在本次调用帧内有效，返回后消失。
- `return:表达式;` 提前返回并携带返回值；`return;` 返回空值；子场景自然结束也会返回。
- `-writeReturnTo=<变量名>` 会把返回值写入父场景的该变量；不写则忽略返回值。
- `callScene` 后父场景后续语句在子场景返回后继续执行。子场景同样不会自动清空舞台。

### 2.5 结束游戏

```webgal
end;
```

结束当前游戏流程并回到标题等结束流程。适合放在坏结局或终章末尾。

## 3. 变量与条件

### 3.1 设置与读取变量

```webgal
setVar:score=0;
setVar:name=小明;
setVar:hasKey=true;
setVar:score=score+10;
setVar:ratio=random();
setVar:roll=random(5,10);
setVar:floatRoll=random(5,10,true);
```

- 支持数字（含负号、小数、科学计数法）、布尔值 `true`/`false`、字符串以及表达式。
- 未定义变量在文本插值中保留为 `{变量名}`；在表达式中按未定义处理，建议使用前先赋值。
- 随机数：`random([lower=0],[upper=1],[floating])`。
- 变量插值：在任何文本内容中写 `{变量名}`，例如：

```webgal
setVar:playerName=旅行者;
{playerName}:欢迎来到这个世界！;
```

- 内置只读数据可通过 `$` 前缀访问，例如 `{$stage.bgm.volume}`、`$userData.optionData.language`。

### 3.2 变量作用域

| 作用域 | 写法 | 生效范围 |
| :-- | :-- | :-- |
| 舞台/普通变量 | 默认（`setVar:a=1;`） | 当前场景流程，随存档保存与恢复；切换场景后仍保留；新周目/新存档重置 |
| 全局/长效变量 | `setVar:a=1 -global;` | 整个游戏所有存档与周目共享，除非玩家清除全部数据 |
| 局部变量 | `-local` 或在 `callScene` 子场景中 | 当前 `callScene` 调用帧，返回父场景即销毁，优先级最高 |

变量查找顺序：局部变量 → 舞台变量 → 全局变量。同时写 `-global` 与 `-local` 时按 `-global` 处理（会有警告）。

示例：

```webgal
setVar:sawTrueEnd=true -global;
jumpLabel:true_end -when=sawTrueEnd==true;
```

### 3.3 条件表达式

- 相等使用 `==`，不要使用 `=`（`=` 是赋值）。
- 支持比较运算 `>`、`<`、`>=`、`<=`、`!=`、逻辑运算与括号。
- 字符串比较需使用英文双引号：`name=="小明"`。
- 条件可加在任意语句的 `-when=` 后，也可用于 `choose` 的 `(show)`/`[enable]` 前缀。

```webgal
setVar:route=alice;
jumpLabel:alice_route -when=route=="alice";
choose:(hasTicket==true)[coins>=5]->买票:ticket|回家:home;
```

### 3.4 获取用户输入

```webgal
getUserInput:player_name -title=您叫什么名字 -buttonText=确认 -defaultValue=旅行者 -rule=^.{1,8}$ -ruleText=请输入1-8个字符;
{player_name}:出发吧！;
```

- 输入结果写入语句内容指定的变量（上例为 `player_name`）。
- 常用参数：`-title` 提示文本、`-buttonText` 按钮文字、`-defaultValue` 默认值、`-rule` 正则校验、`-ruleFlag` 正则标志、`-ruleText` 校验失败提示、`-ruleButtonText` 重新输入按钮文字。

### 3.5 显示变量（调试）

```webgal
showVars;
```

在调试面板/界面中查看当前变量（用于开发期排查）。

## 4. 场景画面与资源命令

### 4.1 背景 `changeBg`

```webgal
changeBg:classroom/day.png;
changeBg:night.png -transform={"brightness":0.6,"blur":2};
changeBg:none;
```

- 无背景时表示入场，有背景时替换，内容为空/`none` 时退场。
- 路径相对 `game/background/`。
- 常用参数：`-enter` / `-exit` 入场/退场动画名，`-duration`（默认入场 1500ms）、`-ease`、`-transform`、`-ignoreDefault`、`-unlockname`（CG 鉴赏名称）、`-series`（CG 系列）、`-id`（多背景目标）。
- 同一路径且 `id` 不变时不会重复触发入退场动画。

### 4.2 立绘 `changeFigure` / `changeFigureDiff`

```webgal
; 放置/替换/退场
changeFigure:alice/normal.png -id=alice -left;
changeFigure:alice/smile.png -id=alice -left;
changeFigure:none -id=alice;

; 只替换表情差分，保留变换、动画与位置
changeFigure:alice/normal.png -id=alice -left;
changeFigureDiff:alice/smile.png -id=alice;
```

- 路径相对 `game/figure/`，支持图片、Live2D（`.json`/`.model3.json`）、Spine（`.skel` 或 `.json?type=spine`）。
- 方位参数：`-left`、`-right`、`-left13`、`-right13`、`-left14`、`-right14`，默认居中。未写 `-id` 时按方位使用 `fig-left` / `fig-right` / `fig-center` 等默认 id（可被 `-target` 引用）。
- 常用参数：
  - `-transform=<JSON>`：初始变换与滤镜；
  - `-enter` / `-exit` / `-duration` / `-enterDuration` / `-exitDuration` / `-ease` / `-ignoreDefault`；
  - `-zIndex`、`-blendMode`（如 `add`）；
  - 图片口型眨眼差分：`-mouthOpen`、`-mouthHalfOpen`、`-mouthClose`、`-eyesOpen`、`-eyesClose`（路径相对 `game/figure/`）；
  - Live2D：`-motion`、`-expression`、`-bounds=-300,0,300,0`、`-blink=<JSON>`、`-focus=<JSON>`；
  - Spine：`-motion`（动画名）、`-skin`。
- 同一路径、同一 `id` 更新动作/表情时，请保持原方位（如始终 `-left`）；改变方位会被视为替换并重置旧效果。
- `changeFigureDiff` 只替换图片与口型眨眼图，保留变换、位置、层级、混合模式与入退场设置；不适用于 Live2D/Spine。

### 4.3 组合立绘 `character`

组合立绘由 `game/figure/<角色目录>/figure.json` 定义，按部件叠加，可在同一槽位原地切换表情预设。

```webgal
character:alice -id=alice -left;
character:alice.smile -id=alice -left;   ; 原地切换 smile 预设，保留位置与效果
character:alice -id=alice -components=base,casual,smile;
character:none -id=alice;
```

`figure.json` 示例：

```json
{
  "version": 1,
  "canvas": { "width": 1200, "height": 2000 },
  "components": [
    { "name": "base", "src": "body/base.png", "x": 0, "y": 0 },
    { "name": "uniform", "src": "outfit/uniform.png", "x": 120, "y": 420 },
    { "name": "calm", "src": "face/calm.png", "x": 430, "y": 210 },
    { "name": "smile", "src": "face/smile.png", "x": 430, "y": 210 }
  ],
  "presets": {
    "normal": ["base", "uniform", "calm"],
    "smile": ["base", "uniform", "smile"]
  }
}
```

- 部件按从底到顶排列；`presets` 值为部件名数组。
- 部件 `src` 相对当前角色目录，不能越出角色目录；支持 `png/webp/jpg/jpeg/avif/bmp/svg`。
- 部件可选字段：`x`、`y`、`width`、`height`、`scale`、`scaleX`、`scaleY`、`rotation`。
- 参数与 `changeFigure` 大部分相同：`-id`、方位、`-transform`、`-transformFrom`、`-enter`、`-exit`、`-duration`、`-zIndex`、`-blendMode`、`-clear`、`-components`。
- `character` 与 `changeFigure` 共用舞台槽位/`id` 命名；`character:none` 只关闭组合立绘，`changeFigure:none` 只关闭普通立绘。

### 4.4 头像 `miniAvatar`

```webgal
miniAvatar:alice/avatar.png;
miniAvatar:none;
```

路径相对 `game/figure/`，显示/关闭对话小头像。

### 4.5 背景音乐 `bgm`

```webgal
bgm:theme.mp3 -volume=80 -enter=1500;
bgm:theme.mp3 -volume=40;     ; 同曲目时只调整参数，不中断播放
bgm:none;                      ; 停止
```

- 路径相对 `game/bgm/`。
- 参数：`-volume`（0–100）、`-enter`（淡入毫秒）、`-unlockname`（音乐鉴赏名称）、`-series`（系列，配合 `unlockname`）。
- 同路径再次执行只更新参数而不重新开始播放。

### 4.6 音效 `playEffect`

```webgal
playEffect:door.wav -volume=80;
playEffect:ding.wav -id=bell;
```

路径相对 `game/vocal/`。参数：`-volume`、`-id`（用于标识/停止）。默认带 `-next` 立即继续。

### 4.7 语音

语音放在 `game/vocal/`，可直接作为参数挂在对话上：

```webgal
艾丽丝:你好！ -v1.ogg;
; 或显式写法
艾丽丝:你好！ -vocal=v1.ogg -volume=90;
```

对话常用参数还包括：`-speaker=<名字>`、`-clear`（清空说话人）、`-fontSize=small|medium|large`、`-left` / `-right` / `-center` / `-left13` / `-right13` / `-left14` / `-right14`（对话同步嘴型的目标位置）、`-figureId=<id>`（指定嘴型同步的立绘 id）、`-concat`、`-notend`。

### 4.8 视频 `playVideo`

```webgal
playVideo:op.mp4;
playVideo:op.mp4 -skipOff;
```

路径相对 `game/video/`。`-skipOff` 禁止跳过视频。播放视频会阻塞后续剧情直到结束/跳过。

### 4.9 CG / 音乐鉴赏解锁

```webgal
unlockCg:cg01.png -name=初次相遇 -series=主线 -order=1;
unlockBgm:theme.mp3 -name=主题曲 -series=原声;
```

- `unlockCg` 内容路径相对 `game/background/`；`unlockBgm` 相对 `game/bgm/`。
- 需在 `config.txt` 中 `Enable_Appreciation:true;` 才能在鉴赏中展示。
- 也常配合 `changeBg:cg01.png -unlockname=... -series=...;` 自动解锁。

### 4.10 片头文字 `intro`

```webgal
intro:第一行|第二行|第三行 -fontSize=large -fontColor=rgba(48,135,206,1) -backgroundColor=rgba(22,22,22,0.8) -backgroundImage=bg.png -animation=slideIn -delayTime=1000;
```

- `|` 分隔多行文字。
- 参数：`-fontSize=small|medium|large`、`-fontColor`、`-backgroundColor`、`-backgroundImage`（`game/background/`）、`-animation`（`fadeIn` / `slideIn` / `typingEffect` / `pixelateEffect` / `revealAnimation`）、`-delayTime`（每行延迟毫秒，默认 1500）、`-hold`（保持到点击）、`-userForward`（玩家点击推进每行）。
- 多行文字也支持以 `|` 开头的续行写法。

## 5. 演出、动画与变换

### 5.1 变换与效果 `setTransform`

对指定目标应用单段变换/滤镜过渡：

```webgal
changeFigure:alice/normal.png -id=alice;
setTransform:{"position":{"x":-500},"saturation":0.8} -target=alice -duration=500;
setTransform:{"brightness":0.5,"contrast":1.2} -target=alice -duration=500;
```

- `-target=<id>`：立绘 id（默认 `fig-left`/`fig-right`/`fig-center`）、背景 id（如 `bg-main`，见 `setTransition` 示例）或组合立绘 id。未写 id 的立绘默认目标为 `fig-<方位>`。
- `-duration=<毫秒>`、`-ease=<缓动>`；
- `-transformFrom=current|default`：未写出的属性保持当前值还是重置默认；
- `-writeDefault`：把未写出的属性以默认值写入；
- `-keep`：动画跨语句持续直到被替换/结束；
- `-next`：立即执行下一条；`-parallel`：与上一条动画并行；`-continue`：接续上一条动画。

### 5.2 变换属性（`transform` JSON）

`transform` / `setTransform` / `setTempAnimation` 等使用统一的变换 JSON：

```json
{
  "position": { "x": 0, "y": 0 },
  "rotation": 0,
  "scale": { "x": 1, "y": 1 },
  "alpha": 1,
  "blur": 0,
  "brightness": 1,
  "contrast": 1,
  "saturation": 1,
  "gamma": 1,
  "colorRed": 255,
  "colorGreen": 255,
  "colorBlue": 255
}
```

常用字段：

| 字段 | 默认值 | 说明 |
| :-- | :-- | :-- |
| `position` | `{"x":0,"y":0}` | 位置，单位画布像素（x 向右，y 向下） |
| `rotation` | `0` | 旋转，弧度，顺时针为正 |
| `scale` | `{"x":1,"y":1}` | 缩放 |
| `alpha` | `1` | 透明度 0–1 |
| `blur` | `0` | 模糊，画布像素 |
| `brightness` / `contrast` / `saturation` / `gamma` | `1` | 颜色调整 |
| `colorRed` / `colorGreen` / `colorBlue` | `255` | 色调分量 0–255 |
| `bloom` / `bloomBlur` / `bloomBrightness` / `bloomThreshold` | `0` / `0` / `1` / `0` | 泛光滤镜 |
| `bevel` / `bevelThickness` / `bevelRotation` / `bevelSoftness` | `0` | 倒角滤镜 |
| `bloom` 之外的滤镜属性（如神光、点阵、故障、老电影、RGB 分离、冲击波、反射等） | — | 见 `packages/webgal/src/Core/controller/stage/pixi` 中的滤镜实现 |

通常只需写要修改的字段；未写字段按 `-transformFrom` 决定继承当前值或重置默认。滤镜只有在相关参数都回到默认值时才会关闭，长流程中注意显式复原。

### 5.3 临时多段动画 `setTempAnimation`

直接在剧本中写关键帧数组（旧格式，每帧 `duration` 表示距上一帧的时长，单位毫秒）：

```webgal
changeFigure:alice/normal.png -id=alice;
setTempAnimation:[{"duration":0},{"position":{"x":400},"duration":500},{"position":{"y":50},"duration":300}] -target=alice;
```

- 第一帧通常 `duration:0`，用于设置动画起点。
- 每帧的 `ease` 决定从上一帧到本帧的缓动。
- 参数：`-target`、`-transformFrom`、`-writeDefault`、`-keep`、`-parallel`、`-continue`、`-relative`、`-inherit`。

新版动画格式（Animation v2，v4.6.6+）使用 `time`（从动画开始的绝对毫秒数）与 `keyframes`：

```webgal
setTempAnimation:{"version":2,"keyframes":[{"time":0,"position":{"x":-100}},{"time":300,"position":{"x":100},"ease":"easeOut"},{"time":600,"position":{"x":0}}]} -target=alice -relative;
```

- `relative` 默认 `true`：`position`、`rotation`、`blur` 等与当前值相加，`scale` 相乘，其余属性直接取关键帧值；`relativeCalc` 可按属性覆盖计算方式（`add` / `multiply` / `multiplyWithZeroFallback` / `absolute`）。
- `inherit` 默认 `true`：未写出的属性保持不动；`false` 时取当前状态值。
- 相同 `time` 的多帧构成跳变。
- 也可把 v2 JSON 存为 `game/animation/<name>.json` 并用 `setAnimation:<name>` 复用。启用动画需把名称加入 `game/animation/animationTable.json` 数组。

### 5.4 预设动画 `setAnimation`

```webgal
setAnimation:shake -target=alice;
```

从 `game/animation/` 读取已注册动画（`animationTable.json` 中的名称）。仓库自带一批预设，如 `enter-from-left`、`enter-from-right`、`enter-from-bottom`、`exit`、`shake`、`shockwaveIn`、`shockwaveOut`、`move-front-and-back`、`oldFilm`、`dotFilm`、`glitchFilm`、`godrayFilm`、`reflectionFilm`、`rgbFilm`、`blur` 等，具体以 `game/animation/animationTable.json` 为准。参数同 `setTempAnimation`（不含 relative/inherit 的语句写法）。

### 5.5 复杂动画 `setComplexAnimation`

```webgal
setComplexAnimation:universalSoftIn -target=fig-center -duration=1000;
setComplexAnimation:universalSoftOff -target=fig-center -duration=1000;
```

内置：`universalSoftIn`（透明度淡入）、`universalSoftOff`（透明度淡出）。参数：`-target`、`-duration`。

### 5.6 背景转场 `setTransition`

```webgal
setTransition: -target=bg-main -enter=shockwaveIn;
setTransition: -target=bg-main -exit=shockwaveOut;
```

对目标（默认背景 `bg-main`，也常用于 `fig-left` 等立绘目标）单独设置默认入场/退场动画。参数：`-target`、`-enter`、`-exit`、`-ignoreDefault`。

### 5.7 滤镜与画面模式

```webgal
filmMode:on;
filmMode:none;

pixiInit;
pixiPerform:snow;
pixiInit;          ; 清理/重置特效
```

- `filmMode:on` 开启电影模式（上下黑边），`filmMode:none` 关闭。
- `pixiInit;` 初始化/重置 Pixi 特效环境；`pixiPerform:<name>;` 播放内置特效，当前可用：`snow`、`heavySnow`、`rain`、`cherryBlossoms`。清理特效用 `pixiInit` 或 `pixiPerform` 对应卸载流程。
- `setFilter` 与 `applyStyle` 在当前版本（4.7）中是保留但未生效/已废弃的命令（执行不会改变画面，部分会输出警告）。不要依赖它们实现效果；需要滤镜请用 `transform` / `setTransform` 中的滤镜属性，需要改 UI 请编辑 `game/userStyleSheet.css` 或模板。

### 5.8 文本框与等待

```webgal
setTextbox:hide;   ; 隐藏文本框
setTextbox:on;     ; 显示文本框
wait:1000;         ; 等待 1000 毫秒
wait:2000 -nobreak; ; 等待期间禁止用户点击跳过
```

- `setTextbox` 内容非 `hide` 即视为显示（推荐写 `on`）。
- `wait` 的 `-nobreak` 只限制用户点击；自动播放仍会等完。

## 6. 资源与配置补充

### 6.1 配置文件 `config.txt`

`game/config.txt` 每行 `键:值;`，多值用 `|` 分隔。除固定键外，配置值也会成为全局变量，可在剧本中用 `{键名}` 读取，也可用 `setVar:键名=新值 -global;` 运行时修改（如修改标题 `Game_name`、标题背景 `Title_img`）。

常用键：

| 键 | 说明 |
| :-- | :-- |
| `Game_name` | 游戏名称（同时作为页面标题） |
| `Game_key` | 游戏识别码，建议 6–10 位唯一字符，用于存档/全局变量隔离 |
| `Title_img` | 标题背景图，位于 `background/` |
| `Title_bgm` | 标题音乐，位于 `bgm/` |
| `Game_Logo` | 标题 Logo，可多个用 `|` 分隔，位于 `background/` |
| `Landing_img` | 启动落地图（可选） |
| `Enable_Appreciation` | 是否启用 CG/BGM 鉴赏 |
| `Enable_Continue` | 是否显示「继续游戏」，默认 `true` |
| `Enable_flowchart` | 是否启用流程图，默认 `false` |
| `Flowchart_Locked_Node_Visibility` | 未解锁节点显示方式：`node` / `all` / `none` |
| `Default_Language` | 首次进入默认界面语言：`zh_CN`、`zh_TW`、`en`、`ja`、`fr`、`de`、`pt_BR`、`ko` |
| `Show_panic` | 是否启用紧急回避 |
| `Legacy_Expression_Blend_Mode` | Live2D 旧表情混合模式 |
| `Max_line` / `Line_height` | 文本框最大行数与行高（em） |
| `Steam_AppID` | Steam 集成，仅 Electron 构建有效 |
| `Cubism_Memory_Reserved_Size_MB` | Live2D 预留内存，默认 32，需 ≥10 |

### 6.2 内置变量与语言分流

引擎界面语言可通过 `$userData.optionData.language` 读取（0 简中、1 英文、2 日文、3 法文、4 德文、5 繁中、6 葡语（巴西）、7 韩文）：

```webgal
setVar:lang=($userData.optionData.language);
changeScene:start_zh_cn.txt -when=lang==0;
changeScene:start_en.txt -when=lang==1;
changeScene:start_ja.txt -when=lang==2;
changeScene:start_zh_cn.txt;
```

### 6.3 流程图与自定义 UI（可选进阶）

- 流程图默认关闭；启用后在 `game/flowchart.json` 中配置节点（结构参考引擎 `flowchart` 类型与演示数据），普通剧本无需关心。
- UI 自定义通过 `game/template/`（模板 JSON、屏幕资源）与 `game/userStyleSheet.css` 完成；`packages/create-webgal-ui` 提供自定义 Screen 模板脚手架。若任务没有明确要求，Agent 应优先使用默认模板，只写剧本。
- 自定义动画文件、Live2D/Spine 资源配置可参考官方文档或 `dev-docs/`，但必须保证验证器检查通过且资源真实存在。

## 7. 常见语法陷阱

1. **中文冒号不是命令分隔符**：`旁白：你好;` 会被当成一整句对话内容，而不是说话人 `旁白` + 内容 `你好`。说话人必须用英文 `:`：`旁白:你好;`。
2. **分号/注释位置**：`changeBg:bg.png ; 注释` 中分号前有空格没问题；但 `changeBg:bg.png; 注释 -next;` 中的 `-next` 会被注释掉，不生效。
3. **JSON 内空格加 `-`**：参数解析在“空格 + `-`”处切分，JSON 中如 `"x": -5` 没问题（`-` 前不是空格紧跟键值？JSON 中 `: -5` 的 `-` 前是空格！会被误判为参数！）。**负数在 JSON 中建议写成 `"x":-5`（冒号后不留空格）**，避免 ` -5` 被当作参数。
4. **`=` 与 `==`**：条件中写 `-when=score=1` 是错误/非预期比较，应写 `-when=score==1`。
5. **字符串条件要引号**：`-when=name==小明` 不是合法字符串比较，应写 `-when=name=="小明"`。
6. **分支结尾不跳转**：会导致顺序落入下一个分支。
7. **切换场景不清理舞台**：旧背景/立绘/BGM 会保留。
8. **资源路径带目录前缀**：剧本中写 `changeBg:bg.png`，不是 `changeBg:game/background/bg.png`。
9. **`choose` 目标带点才当场景**：`choose:A:chapter2.txt|B:label_b`；标签名不要包含 `.`。
10. **`target` 找不到**：未写 `-id` 的立绘默认 id 是 `fig-left`/`fig-right`/`fig-center`；写了 `-id=alice` 后必须用 `-target=alice`。
