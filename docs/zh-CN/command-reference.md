# 命令参考

本参考按当前仓库实际注册的命令（`packages/webgal/src/Core/parser/sceneParser.ts` 与 `packages/parser/src/config/scriptConfig.ts`）整理。

## 语法总览

```webgal
命令名:语句内容 -参数=值 -开关参数;
```

- 分隔符：英文冒号 `:`，英文分号 `;`，参数前缀为「空格 + `-`」。
- 开关参数不写值即视为 `true`，如 `-left`、`-next`、`-hold`。
- 参数值解析：`true`/`false` → 布尔；数字字符串 → 数字；其余 → 字符串。
- 内容为空或 `none` 对资源类命令表示关闭/移除。
- **未注册的命令名不会报错，而会按对话处理**；验证器会检查命令合法性（对疑似拼写错误的命令名给出错误/警告）。
- 任何语句都可附加 `-next`、`-when=<条件>` 以及演出类的 `-continue`、`-parallel`、`-keep` 等通用参数。

### 通用参数

| 参数 | 适用 | 说明 |
| :-- | :-- | :-- |
| `-next` | 全部 | 立即执行下一条语句 |
| `-when=<表达式>` | 全部 | 条件为真才执行本句 |
| `-notend` | `say` | 文本显示完毕立即执行下一句，不等待点击 |
| `-concat` | `say` | 承接上一句对话文本 |
| `-continue` | 动画/变换 | 续接上一段动画 |
| `-parallel` | 动画/变换 | 与上一段动画并行 |
| `-keep` | 动画/变换 | 动画跨语句保持直到被替换/结束 |
| `-duration=<ms>` | 动画/变换/复杂动画 | 持续时间 |
| `-ease=<name>` | 动画/变换 | 缓动函数 |
| `-target=<id>` | 动画/变换/转场 | 目标对象 id |
| `-transformFrom=current\|default` | 立绘/动画/变换 | 未写属性继承当前值或重置默认 |
| `-writeDefault` | 动画/变换 | 未写属性按默认值写入 |
| `-transform=<JSON>` | `changeBg`/`changeFigure`/`character` | 初始变换/滤镜 |
| `-enter=<name>` / `-exit=<name>` | 立绘/背景/转场 | 入退场动画 |
| `-ignoreDefault` | 立绘/背景/转场 | 忽略默认入退场动画 |
| `-enterDuration=<ms>` / `-exitDuration=<ms>` | 立绘/组合立绘 | 入退场时长 |
| `-id=<string>` | 立绘/背景/效果音 | 对象标识 |
| `-zIndex=<int>` / `-blendMode=<mode>` | 立绘 | 层级 / 混合模式 |
| `-transformFrom` | — | 见上 |

> 约束：JSON 参数必须写在一行内；负数等符号前不要出现「空格 + `-`」以免被当成参数（例如写 `"x":-5` 而不是 `"x": -5`）。虽然 `": -5"` 中 `-` 前有空格，解析器会当作参数切分，必须避免。

---

## 对话与文本

### `say`

对话命令。任何无法识别的命令名都会落到 `say`，因此 `角色名:台词;` 是标准简写。

```webgal
say:你好！ -speaker=艾丽丝;
艾丽丝:你好！;
:旁白内容;
无英文冒号的整行会沿用上一位说话人。;
```

| 参数 | 值 | 说明 |
| :-- | :-- | :-- |
| `-speaker=<名字>` | 字符串 | 说话人；省略时沿用上一位 |
| `-clear` | 布尔 | 清空说话人 |
| `-notend` | 布尔 | 文本播完立即下一步 |
| `-concat` | 布尔 | 与上一句拼接 |
| `-vocal=<文件>` 或 `-<file>.ogg/.mp3/.wav/.opus` | `game/vocal/` 路径 | 播放语音 |
| `-volume=<0-100>` | 数字 | 语音音量 |
| `-fontSize=small\|medium\|large` | 枚举 | 本句字号 |
| `-left` / `-right` / `-center` / `-left13` / `-right13` / `-left14` / `-right14` | 开关 | 指定嘴型同步立绘位置 |
| `-figureId=<id>` | 字符串 | 指定嘴型同步的立绘 id |

内容中的 `|` 用于分行显示。内容为空且说话人为空时对话框不出现；可用 `setTextbox` 隐藏文本框。

### `intro`

全屏片头文字。

```webgal
intro:第一行|第二行|第三行 -fontSize=large -fontColor=rgba(255,255,255,1) -backgroundColor=rgba(0,0,0,1) -backgroundImage=bg.png -animation=slideIn -delayTime=1000 -hold;
```

| 参数 | 值 | 默认 | 说明 |
| :-- | :-- | :-- | :-- |
| `-fontSize` | `small\|medium\|large` | `medium` | 字号 |
| `-fontColor` | CSS 颜色 | 白 | 文字颜色 |
| `-backgroundColor` | CSS 颜色 | 黑 | 背景色 |
| `-backgroundImage` | `background/` 文件 | 空 | 背景图 |
| `-animation` | `fadeIn\|slideIn\|typingEffect\|pixelateEffect\|revealAnimation` | `fadeIn` | 入场动画 |
| `-delayTime` | 毫秒 | 1500 | 每行延迟 |
| `-hold` | 布尔 | false | 显示完等待玩家点击 |
| `-userForward` | 布尔 | false | 玩家点击逐行推进（隐含 hold） |

### `getUserInput`

获取玩家输入并写入变量。

```webgal
getUserInput:player_name -title=你的名字 -buttonText=确认 -defaultValue=旅行者 -rule=^.{1,8}$ -ruleFlag=g -ruleText=请输入1-8个字符 -ruleButtonText=重新输入;
```

语句内容为要写入的变量名。参数：`-title`、`-buttonText`、`-defaultValue`、`-rule`（正则字符串）、`-ruleFlag`、`-ruleText`、`-ruleButtonText`。执行期间阻塞后续演算直到用户确认。

### `showVars`

```webgal
showVars;
```

以 JSON 文本展示当前局部/舞台/全局变量，主要用于调试。

---

## 场景与流程

### `changeScene`

```webgal
changeScene:chapter_02.txt;
```

内容为 `game/scene/` 下的场景路径。成功后不再执行本场景后续语句。目标文件必须存在。

### `callScene`

```webgal
callScene:battle.txt -enemy=史莱姆 -hp=100 -writeReturnTo=result;
```

调用子场景并在其返回后继续。所有参数成为子场景的局部变量。`-writeReturnTo=<变量名>` 接收子场景 `return` 的返回值。目标文件必须存在。

### `return`

```webgal
return;            ; 无返回值
return:胜利;        ; 返回表达式值
return:score+10;   ; 可返回表达式
```

仅在被 `callScene` 调用的子场景中有意义；子场景结束也会隐式返回。

### `label`

```webgal
label:start;
```

定义当前场景内的跳转标签。标签名在同一场景内唯一。

### `jumpLabel`

```webgal
jumpLabel:start;
jumpLabel:good_end -when=score>=10;
```

跳转到当前场景标签。目标标签必须存在。

### `choose`

```webgal
choose:去商店:chapter_01/shop.txt|待在家里:stay_home -defaultChoose=2;
choose:(hasTicket==true)[coins>=5]->买票:ticket|回家:home;
```

内容由 `|` 分隔多个选项，每个选项 `选项文本:目标`。目标含 `.` 视为场景文件（相对 `game/scene/`），否则视为当前场景标签。条件前缀：`(显示条件)`、`[启用条件]`，用 `->` 与正文分隔。`-defaultChoose=<序号>` 用于快速预览选择（从 1 开始）。至少应有两个选项（验证器可能对单选项/空目标报错/警告）。

### `end`

```webgal
end;
```

结束当前游戏，重置舞台并返回标题界面。

---

## 立绘、背景与角色

### `changeBg`

```webgal
changeBg:bg.png;
changeBg:none;
```

内容为 `game/background/` 路径。

| 参数 | 说明 |
| :-- | :-- |
| `-id=<id>` | 多背景目标标识（默认背景目标为 `bg-main`） |
| `-transform=<JSON>` | 初始变换/滤镜 |
| `-enter=<name>` / `-exit=<name>` | 入/退场动画 |
| `-ignoreDefault` | 忽略默认入退场动画 |
| `-duration=<ms>` | 默认入场时长，默认 1500 |
| `-ease=<name>` | 入场缓动 |
| `-unlockname=<名称>` / `-series=<系列>` | 同时收录到 CG 鉴赏 |

### `changeFigure`

```webgal
changeFigure:alice/normal.png -id=alice -left;
changeFigure:none -id=alice;
```

内容为 `game/figure/` 路径（图片、Live2D 模型 JSON、Spine `.skel`/`.json?type=spine`）。

| 参数 | 说明 |
| :-- | :-- |
| `-id=<id>` | 唯一标识；省略时按位置默认 `fig-left`/`fig-right`/`fig-center` 等 |
| `-left`/`-right`/`-left13`/`-right13`/`-left14`/`-right14` | 预设位置 |
| `-transform=<JSON>` | 初始变换/滤镜 |
| `-enter` / `-exit` / `-duration`（默认 300）/ `-enterDuration` / `-exitDuration`（默认 450）/ `-ease` / `-ignoreDefault` | 入退场 |
| `-zIndex=<int>` / `-blendMode=<mode>` | 层级 / 混合模式 |
| `-mouthOpen` / `-mouthHalfOpen` / `-mouthClose` / `-eyesOpen` / `-eyesClose` | 图片口型/眨眼差分（`figure/` 路径） |
| `-motion=<name>` / `-expression=<name>` / `-bounds=左,上,右,下` / `-blink=<JSON>` / `-focus=<JSON>` | Live2D/Spine 参数 |
| `-skin=<name>` | Spine 皮肤 |
| `-clear` / `-none` | 将内容视为空，移除目标 |
| `-animationFlag=<string>` | 图片立绘差分标志（保留字段） |

同路径、同 `id`、同方位且 `bounds` 未变时原地更新参数；改变方位或 `bounds` 会替换并重置旧效果。

### `changeFigureDiff`

```webgal
changeFigureDiff:alice/smile.png -id=alice;
```

只替换立绘图片及本句给出的口型/眨眼差分，保留位置、变换、层级、混合模式、入退场设置与运行中动画。适用于图片立绘；Live2D/Spine 或不存在的立绘会回退/警告。参数：`-id`、位置参数、`-next`、`-continue`、`-when`、口型眨眼差分。

### `character`

```webgal
character:alice -id=alice -left;
character:alice.smile -id=alice -left;
character:alice -components=base,casual,smile -id=alice;
character:none -id=alice;
```

内容为 `game/figure/` 下的角色目录（内含 `figure.json`），可加 `.预设名`；`none` 移除。参数：`-id`、位置参数、`-components=<a,b,c>`、`-transform`、`-transformFrom`、`-enter`/`-exit`/`-duration`/`-enterDuration`/`-exitDuration`/`-ease`、`-zIndex`、`-blendMode`、`-clear`。详见 [script-guide.md 的 character 章节](./script-guide.md#43-组合立绘-character) 与 `figure.json` 说明。

### `miniAvatar`

```webgal
miniAvatar:alice/avatar.png;
miniAvatar:none;
```

内容为 `game/figure/` 路径，显示/关闭对话小头像。

### `unlockCg`

```webgal
unlockCg:chapter_03/date.png -name=第一次约会 -series=角色B -order=1;
```

收录图片到 CG 鉴赏（`game/background/` 路径）。参数：`-name`（缺省用路径）、`-series`、`-order`。

---

## 音频与视频

### `bgm`

```webgal
bgm:theme.mp3 -volume=80 -enter=1500 -unlockname=主题曲 -series=原声;
bgm:none;
```

路径相对 `game/bgm/`。参数：`-volume=0-100`、`-enter=<ms>` 淡入、`-unlockname`、`-series`。同路径重复执行只更新参数。

### `playEffect`

```webgal
playEffect:door.wav -volume=80;
playEffect:rain.wav -id=rain -volume=60;   ; 带 id 可循环/独立叠加
playEffect:none -id=rain;                   ; 停止指定音效
playEffect:none;                            ; 停止无 id 音效
```

路径相对 `game/vocal/`。参数：`-id`、`-volume=0-100`。

### `unlockBgm`

```webgal
unlockBgm:theme.mp3 -name=主题曲 -series=原声;
```

收录音乐到 BGM 鉴赏（`game/bgm/` 路径）。参数：`-name`、`-series`。

### `playVideo`

```webgal
playVideo:op.mp4;
playVideo:op.mp4 -skipOff;
```

路径相对 `game/video/`，全屏播放并临时静音 BGM/语音。`-skipOff` 禁止双击跳过。

---

## 变量与调试

### `setVar`

```webgal
setVar:score=0;
setVar:score=score+10;
setVar:name="小明";
setVar:roll=random(1,6,true);
setVar:persist=1 -global;
setVar:tmp=1 -local;
```

格式 `变量名=值或表达式`。支持数字、布尔、字符串、算术/字符串表达式与 `random()` 函数。参数：`-global`（全局持久）、`-local`（当前调用帧）。`-global` 与 `-local` 同时出现按 `-global` 处理。

### `callSteam`

```webgal
callSteam: -achievementId=ACH_WIN_ONE_GAME;
```

解锁 Steam 成就，仅在 Electron/Steam 环境生效；Web 环境调用无效果。参数：`-achievementId`。

---

## 动画、变换与演出

### `setTransform`

```webgal
setTransform:{"position":{"x":-500},"saturation":0.8} -target=alice -duration=500 -ease=easeOut;
```

内容为变换 JSON。参数：`-target`、`-duration`、`-ease`、`-transformFrom`、`-writeDefault`、`-keep`、`-parallel`、`-continue`。关于目标默认 id：未写 `-id` 的立绘为 `fig-left`/`fig-right`/`fig-center`，背景为 `bg-main`。

### `setTempAnimation`

```webgal
setTempAnimation:[{"duration":0},{"position":{"x":400},"duration":500}] -target=alice;
setTempAnimation:{"version":2,"keyframes":[{"time":0,"position":{"x":-100}},{"time":300,"position":{"x":0}}]} -target=alice -relative;
```

内容为旧版关键帧数组或 Animation v2 JSON 对象。参数：`-target`、`-transformFrom`、`-writeDefault`、`-keep`、`-parallel`、`-continue`、`-relative`、`-inherit`。

### `setAnimation`

```webgal
setAnimation:shake -target=alice;
```

内容为 `game/animation/` 中已注册的动画名（需在 `animationTable.json` 中列出）。参数同 `setTransform`。

### `setComplexAnimation`

```webgal
setComplexAnimation:universalSoftIn -target=fig-center -duration=1000;
```

内容为内置复杂动画名：`universalSoftIn`、`universalSoftOff`。参数：`-target`、`-duration`。

### `setTransition`

```webgal
setTransition: -target=bg-main -enter=shockwaveIn;
setTransition: -target=fig-left -exit=exit-to-right;
```

为指定目标设置默认入/退场动画。参数：`-target`（代码缺省为 `0`，通常应显式写 `bg-main`、`fig-left` 等实际目标 id）、`-enter`、`-exit`、`-ignoreDefault`。

### `filmMode`

```webgal
filmMode:on;
filmMode:none;
```

开关电影模式（上下黑边）。内容 `on` 开启，其他值关闭。

### `setTextbox`

```webgal
setTextbox:hide;
setTextbox:on;
```

内容为 `hide` 时隐藏文本框，否则显示。

### `wait`

```webgal
wait:1000;
wait:2000 -nobreak;
```

内容为等待毫秒数。`-nobreak` 禁止用户点击跳过（自动播放仍等待）。

### `pixiInit`

```webgal
pixiInit;
```

初始化/重置 Pixi 特效环境，通常用于清理当前 `pixiPerform` 特效。

### `pixiPerform`

```webgal
pixiPerform:snow;
pixiPerform:heavySnow;
pixiPerform:rain;
pixiPerform:cherryBlossoms;
```

内容为已注册的 Pixi 演出名（当前内置：`snow`、`heavySnow`、`rain`、`cherryBlossoms`）。

### `setFilter`

```webgal
setFilter:...
```

当前版本为保留的占位命令，执行不产生效果。不要用它实现滤镜；滤镜请使用 `transform` 属性。

### `applyStyle`

```webgal
applyStyle:旧样式->新样式;
```

4.7+ 模块化界面架构中已废弃，执行仅记录警告并被忽略；自定义外观请使用 `game/userStyleSheet.css` 或模板。

---

## 配置文件 `config.txt`

格式：每行 `键:值;`，值中多个条目用 `|` 分隔，也可带参数（如 `-xx=yy`）。配置键会作为全局变量暴露给剧本，可被 `{键名}` 插值引用，也可用 `setVar:键名=新值 -global;` 在运行时覆盖。

| 键 | 类型/取值 | 说明 |
| :-- | :-- | :-- |
| `Game_name` | 字符串 | 游戏名/页面标题 |
| `Game_key` | 字符串（建议 6–10 位唯一） | 存档与数据命名空间 |
| `Title_img` | `background/` 文件 | 标题背景图 |
| `Title_bgm` | `bgm/` 文件 | 标题音乐 |
| `Game_Logo` | `background/` 文件，`|` 分隔 | 标题 Logo 列表 |
| `Landing_img` | `background/` 文件 | 启动落地图（可选） |
| `Enable_Appreciation` | `true`/`false` | 是否启用 CG/BGM 鉴赏 |
| `Enable_Continue` | `true`/`false`，默认 `true` | 标题界面「继续游戏」 |
| `Enable_flowchart` | `true`/`false`，默认 `false` | 是否启用流程图 |
| `Flowchart_Locked_Node_Visibility` | `node`/`all`/`none`，默认 `node` | 未解锁流程节点显示方式 |
| `Default_Language` | `zh_CN`/`zh_TW`/`en`/`ja`/`fr`/`de`/`pt_BR`/`ko` | 首次进入默认界面语言 |
| `Show_panic` | `true`/`false` | 紧急回避功能 |
| `Legacy_Expression_Blend_Mode` | `true`/`false` | Live2D 旧表情混合模式 |
| `Max_line` | 数字 | 文本框最大行数 |
| `Line_height` | 数字（em） | 文本框行高 |
| `Steam_AppID` | 字符串 | Steam 集成（Electron） |
| `Cubism_Memory_Reserved_Size_MB` | 数字 ≥10，默认 32 | Live2D 预留内存 |

完整配置示例：

```webgal
Game_name:我的视觉小说;
Game_key:ab12cd34;
Title_img:title.webp;
Title_bgm:title.mp3;
Game_Logo:logo.webp;
Enable_Appreciation:true;
Enable_Continue:true;
Enable_flowchart:false;
Default_Language:zh_CN;
```

---

## 命令速查表

| 命令 | 内容 | 关键参数 |
| :-- | :-- | :-- |
| `say` | 台词/旁白 | `-speaker` `-notend` `-concat` `-vocal` `-fontSize` `-left/right/center` `-figureId` |
| `intro` | 片头文字 | `-fontSize` `-fontColor` `-backgroundColor` `-backgroundImage` `-animation` `-delayTime` `-hold` `-userForward` |
| `getUserInput` | 变量名 | `-title` `-buttonText` `-defaultValue` `-rule` `-ruleFlag` `-ruleText` `-ruleButtonText` |
| `showVars` | — | — |
| `changeScene` | 场景文件 | 通用参数 |
| `callScene` | 子场景文件 | 自定义参数 `-writeReturnTo` |
| `return` | 返回值表达式（可空） | 通用参数 |
| `label` | 标签名 | 通用参数 |
| `jumpLabel` | 标签名 | `-when` |
| `choose` | 选项列表 | `-defaultChoose` |
| `end` | — | — |
| `changeBg` | 背景图 | `-id` `-transform` `-enter` `-exit` `-duration` `-ease` `-unlockname` `-series` |
| `changeFigure` | 立绘文件 | `-id` 方位 `-transform` `-enter` `-exit` `-duration` `-zIndex` `-blendMode` 差分/Live2D/Spine 参数 |
| `changeFigureDiff` | 立绘差分文件 | `-id` 方位 口型眨眼差分 |
| `character` | 角色目录或`.预设`/`none` | `-id` 方位 `-components` `-transform` `-enter` `-exit` `-zIndex` `-blendMode` `-clear` |
| `miniAvatar` | 头像图 | — |
| `unlockCg` | 图片 | `-name` `-series` `-order` |
| `bgm` | 音乐 | `-volume` `-enter` `-unlockname` `-series` |
| `unlockBgm` | 音乐 | `-name` `-series` |
| `playEffect` | 音效 | `-id` `-volume` |
| `playVideo` | 视频 | `-skipOff` |
| `setVar` | `变量=表达式` | `-global` `-local` |
| `callSteam` | — | `-achievementId` |
| `setTransform` | 变换 JSON | `-target` `-duration` `-ease` `-transformFrom` `-writeDefault` `-keep` `-parallel` `-continue` |
| `setTempAnimation` | 关键帧数组或 v2 JSON | 同 `setTransform` + `-relative` `-inherit` |
| `setAnimation` | 动画名 | 同 `setTransform` |
| `setComplexAnimation` | 内置复杂动画名 | `-target` `-duration` |
| `setTransition` | — | `-target` `-enter` `-exit` `-ignoreDefault` |
| `filmMode` | `on`/`none` | — |
| `setTextbox` | `hide`/`on` | — |
| `wait` | 毫秒 | `-nobreak` |
| `pixiInit` | — | — |
| `pixiPerform` | 特效名 | — |
| `setFilter` | （占位，未生效） | — |
| `applyStyle` | （已废弃，忽略） | — |

> 历史命令 `if`、`chooseLabel` 未在当前版本注册/启用；请分别使用 `-when` 与 `jumpLabel`。`global` 不是命令，是参数说明文档的标题。
