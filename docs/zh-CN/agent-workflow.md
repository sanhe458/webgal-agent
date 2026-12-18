# Agent 创作流程

本文说明 Agent 如何在不依赖任何图形化编辑器的情况下，仅通过编辑剧本与资源完成一个 WebGAL 游戏。

## 1. 创作对象与边界

- **游戏根目录**：`packages/webgal/public/game/`。这是 Agent 唯一需要常规编辑的区域。
- **入口**：`scene/start.txt` 必须存在，是游戏启动时加载的第一个场景。
- **不需要/不使用 WebGAL Terre**：本 fork 去掉了用户可视化制作游戏的环节，不引入编辑器服务端，也不要求生成编辑器工程文件。剧本 `.txt` 与资源就是唯一事实来源。
- **引擎源码**（`packages/webgal/src`、`packages/parser/src`）通常不改。只有任务明确要求扩展引擎能力时才修改，并同步更新验证器与文档。

## 2. 游戏目录

```text
game/
├── config.txt                 # 游戏基本信息（必需）
├── scene/
│   ├── start.txt              # 入口场景（必需）
│   └── ...                    # 其他场景，可分子目录，如 chapter_01/part_02.txt
├── background/                # changeBg、Title_img、Game_Logo、intro backgroundImage 等
├── figure/                    # changeFigure、miniAvatar、character 组合立绘目录
├── animation/                 # 自定义动画 JSON（setAnimation 用）
│   └── animationTable.json    # 已启用动画名列表
├── bgm/                       # bgm、Title_bgm
├── vocal/                     # 语音、playEffect 音效
├── video/                     # playVideo
├── tex/                       # pixi 特效纹理（可选）
├── template/                  # UI 模板（可选，默认模板已随仓库提供）
├── flowchart.json             # 流程图（可选）
└── userStyleSheet.css         # 全局 CSS（可选）
```

资源路径规则：

- 剧本中只写相对各自目录的文件名/子路径，例如 `changeBg:chapter1/room.png;` 对应 `game/background/chapter1/room.png`；不要写 `game/background/...`。
- `changeFigure:alice/smile.png` 对应 `game/figure/alice/smile.png`。
- `bgm:theme.mp3` 对应 `game/bgm/theme.mp3`。
- `playEffect:door.wav` 和语音参数（`-v1.ogg`、`-vocal=xxx.mp3`）对应 `game/vocal/`。
- `playVideo:op.mp4` 对应 `game/video/op.mp4`。
- `http://` 或 `https://` 开头的地址按远程资源处理，不检查本地文件。
- 组合立绘 `game/figure/<角色目录>/figure.json` 内的 `components[].src` 相对于该角色目录。

## 3. 从零制作游戏的步骤

### 第 1 步：检查现有工程

先读：

1. `game/config.txt`：标题、标题图、标题音乐、语言、功能开关。
2. `game/scene/start.txt`：当前入口。最小可用示例：

   ```webgal
   ; game/scene/start.txt
   changeBg:bg.png -next;
   changeFigure:stand.png -left -next;
   旁白:故事开始了。;
   ```

3. `game/scene/` 下的演示剧本（如 `demo_zh_cn.txt`、`demo_performs.txt`、`demo_test_flow_control.txt`），它们是实际可运行语法示例。
4. `packages/validator` 的检查项（见 [validation.md](./validation.md)）。

### 第 2 步：设计剧情与场景拆分

推荐先写一份简短结构设计（可直接放在回复中，不一定落盘）：

- 入口与主线：`start.txt` 负责标题/语言选择或直接进入第一章。
- 章节拆分：每个可独立跳转的单元一个 `.txt`，命名使用小写字母、数字、下划线，避免空格与中文路径带来的转义问题。
- 分支：同一文件内短分支用 `label` + `jumpLabel`；跨文件长分支用 `changeScene`；可复用小剧情用 `callScene`。
- 变量：需要跨场景保留的剧情状态用普通变量（默认作用域随存档）；需要跨存档/多周目的元数据用 `-global`；子场景临时参数用 `callScene` 传参 + `-local`。
- 资源清单：列出每个场景需要的背景、立绘、BGM、语音、音效，并确保文件真实存在。

### 第 3 步：编辑 `config.txt`

每行 `键:值;`，多值用 `|` 分隔。常用配置：

```webgal
Game_name:我的游戏;
Game_key:a1b2c3d4;
Title_img:title.webp;
Title_bgm:title.mp3;
Game_Logo:logo.webp;
Enable_Appreciation:true;
Enable_Continue:true;
Enable_flowchart:false;
Default_Language:zh_CN;
```

完整字段见 [command-reference.md 的“配置文件 config.txt”](./command-reference.md#配置文件-configtxt)。

注意：

- `Game_key` 是本地存储/存档的命名空间，建议 6–10 位唯一字符，不要与别的游戏重复。
- `Title_img`、`Title_bgm`、`Game_Logo` 引用的文件必须存在于 `background/`、`bgm/`、`background/`。

### 第 4 步：编写剧本

核心写法：

```webgal
; 场景 1：开场
changeBg:classroom/day.png -next;
changeFigure:alice/normal.png -id=alice -left -next;
bgm:daily.mp3 -volume=80;

旁白:放学后的教室安静得只能听见风扇声。;
艾丽丝:你终于来了。;

; 对话中插入演出
艾丽丝:等一下—— -notend;
changeFigure:alice/surprised.png -id=alice -left -next;
艾丽丝:你身后那是什么？ -concat;

; 选择与变量
setVar:trust=0;
choose:相信她:trust_route|保持沉默:silent_route;

label:trust_route;
setVar:trust=trust+1;
艾丽丝:谢谢你。;
jumpLabel:common_end;

label:silent_route;
艾丽丝:……是吗。;
jumpLabel:common_end;

label:common_end;
changeScene:chapter_02.txt -when=trust>=1;
changeScene:chapter_02_bad.txt;
```

写作时遵循：

- 每条语句独立成行，以 `;` 结束。
- 对话行写成 `说话人:台词;`；旁白可不写冒号（沿用上一位说话人），或用 `:台词;` 清空说话人并显示旁白。
- 需要转义文本中的 `:` `;` `|` `,` `.` 时前面加 `\`，如 `\:`、`\;`。
- 复杂 JSON（`transform`、`setTransform`、`setTempAnimation`）必须写在同一行，JSON 内部用双引号；参数解析以“空格 + `-`”切分，因此 JSON 内不要出现 ` -` 形式的片段。
- 多行语句：续行以空白开头且去掉空白后以 `-` 或 `|` 开头；中间不能有空行；分号只能写在最后一行。

更完整语法与全部命令见 [script-guide.md](./script-guide.md) 和 [command-reference.md](./command-reference.md)。

### 第 5 步：准备资源

- 背景/立绘/标题图：常见浏览器图片格式（推荐 `webp`/`png`/`jpg`）。立绘建议透明 `png`/`webp`。
- BGM/语音/音效：`mp3`、`wav`、`ogg`、`opus` 等。语音可直接用参数 `-v1.wav` 或 `-vocal=v1.wav` 挂在对话上。
- 视频：`mp4` 等浏览器可播放格式。
- 组合立绘：在 `game/figure/<name>/figure.json` 中用 `components` 与 `presets` 定义部件图与表情预设，所有 `src` 必须存在于该角色目录内。
- Live2D/Spine：需要对应运行时依赖资源（模型、贴图、动作文件等），且路径指向模型入口文件；非必要不使用，以免增加资源与兼容风险。
- 自定义动画：将动画 JSON 放入 `game/animation/`，并在 `animationTable.json` 的数组中加入动画名（不含 `.json`）。也可直接用 `setTempAnimation` 内联关键帧，无需额外文件。
- 文件命名建议只用 ASCII、数字、下划线、连字符与点；不要依赖大小写差异（部署环境可能大小写敏感）。

### 第 6 步：运行验证

```bash
npm run validate
```

- 默认校验 `packages/webgal/public/game`。
- 校验其他目录：`node packages/validator/cli.mjs path/to/game`。
- 需要接入自动流程时用 `--json` 解析结构化报告，或 `--quiet` 只保留错误。
- 退出码：`0` 无 error；`1` 有 error；`2` 用法/IO 错误。
- 先清理所有 `error`；`warning` 建议修复或说明原因。

验证通过后仍要人工/AI 再检查静态分析覆盖不到的内容：

- 角色/场景逻辑是否连贯，所有分支是否都能结束或跳转。
- 变量是否在读取前被赋值；条件表达式是否使用了 `==` 而不是 `=`。
- 进入新场景前是否需要清理舞台状态（背景、立绘、BGM、文本框）。
- 文本是否有错别字、变量拼写错误。

详见 [validation.md](./validation.md)。

### 第 7 步：本地预览

```bash
corepack enable    # 首次需要
yarn install
yarn dev
```

- Vite 默认监听 `3000` 端口，打开浏览器即可从 `start.txt` 试玩。
- 只改了剧本/资源时，刷新页面即可；修改了 `packages/parser` 或引擎源码时才需要重新构建/重启。
- `yarn dev` 会先执行 `parser:build` 再启动 `webgal` 的 Vite 开发服务器。

### 第 8 步：构建与发布

```bash
yarn build
```

- 产物位于 `packages/webgal/dist/`，包含引擎与 `game/` 资源，可部署到任意静态站点。
- 发布前再次运行 `npm run validate`，确保 `exit code 0`。
- 若使用 PWA/缓存，更新资源后注意版本与缓存刷新。

### 第 9 步：迭代修改

建议每次修改遵循同一闭环：

```text
改剧本/资源 → npm run validate → 看报告逐条修复 → 本地预览关键分支 → 再验证
```

## 4. 常用创作模式

### 线性章节

`start.txt` 末尾 `changeScene:chapter_02.txt;`，每章一个文件。场景切换前主动清理不再需要的立绘/BGM：

```webgal
changeFigure:none -id=alice -next;
bgm:none -next;
changeBg:chapter2/room.png -next;
changeScene:chapter_02.txt;
```

### 同场景分支

```webgal
choose:去天台:roof|去图书馆:library;
label:roof;
jumpLabel:merge;
label:library;
jumpLabel:merge;
label:merge;
```

每个分支结尾必须 `jumpLabel` 或 `changeScene` 或 `end`，否则会顺序落入下一个分支。

### 可复用子场景（带参数与返回值）

父场景：

```webgal
callScene:battle.txt -enemy=史莱姆 -hp=100 -writeReturnTo=result;
战斗结果：{result};
```

子场景 `battle.txt`：

```webgal
{enemy}:HP={hp};
return:胜利;
```

- `callScene` 的自定义参数在子场景中作为局部变量可读；`-local` 写入的变量也属于当前调用帧。
- `-writeReturnTo=<变量名>` 把子场景 `return:值;` 的返回值写回父场景指定变量；不写则返回值忽略。
- 子场景自然运行到末尾等价于 `return`。

### 条件与变量

```webgal
setVar:hasTicket=true;
setVar:coins=10;
jumpLabel:buy -when=coins>=3;
coins 不够：{coins};
end;
label:buy;
setVar:coins=coins-3;
```

- 条件相等用 `==`；字符串比较需要双引号：`name=="小明"`。
- `-when` 可加在任意语句后，只有条件为真才执行该语句。

### 语言分流

若需要多语言剧本，在入口按引擎当前语言跳转：

```webgal
setVar:lang=($userData.optionData.language);
changeScene:start_zh_cn.txt -when=lang==0;
changeScene:start_en.txt -when=lang==1;
changeScene:start_ja.txt -when=lang==2;
changeScene:start_zh_cn.txt;
```

语言值：`0` 简中、`1` 英文、`2` 日文、`3` 法文、`4` 德文、`5` 繁中、`6` 葡语（巴西）、`7` 韩文。

## 5. 验收清单

交付前逐项确认：

- [ ] `npm run validate` 退出码为 `0`，报告无 error。
- [ ] `game/scene/start.txt` 存在，所有 `changeScene` / `callScene` / `choose` 指向的场景文件存在。
- [ ] 所有 `background/`、`figure/`、`bgm/`、`vocal/`、`video/` 引用文件存在，且大小写与磁盘一致。
- [ ] 所有 `jumpLabel` / `choose` 标签目标在目标场景中存在；同场景标签不重复。
- [ ] 每个 `choose` 选项格式合法：`选项文本:目标`，条件前缀格式正确，目标不是空。
- [ ] 所有条件使用 `==` 而不是 `=`；字符串比较有双引号。
- [ ] 关键变量先 `setVar` 再读取；跨存档数据显式加 `-global`。
- [ ] 每个分支最终有 `jumpLabel` / `changeScene` / `end`，不会意外顺序执行。
- [ ] 场景切换前按需清理背景、立绘、BGM、文本框（`setTextbox:on` / `hide`）。
- [ ] `config.txt` 的 `Game_name`、`Game_key`、`Title_img`、`Title_bgm` 正确，引用资源存在。
- [ ] JSON 参数（`transform`、`setTransform`、`setTempAnimation`、`choose` 条件等）是合法 JSON/表达式且写在同一行。
- [ ] 至少通过一次本地预览走通主线和每个分支。
