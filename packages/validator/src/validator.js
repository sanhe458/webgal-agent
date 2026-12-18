import fs from 'node:fs';
import path from 'node:path';
import {
  INTERNAL_COMMANDS,
  KNOWN_COMMANDS,
  KNOWN_COMMAND_SET,
  extractExpressionVariables,
  extractInterpolationVariables,
  isBalancedExpression,
  parseChooseContent,
  parseArgs,
  parseSceneText,
} from './parser.js';

export class ValidatorError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ValidatorError';
    this.code = code;
  }
}

const SEVERITY_RANK = { error: 0, warning: 1 };

const FOLDER_BY_RESOURCE_TYPE = {
  background: 'background',
  figure: 'figure',
  bgm: 'bgm',
  vocal: 'vocal',
  video: 'video',
  scene: 'scene',
};

/** 内容就是资源文件名的命令 */
const CONTENT_RESOURCE_MAP = {
  changeBg: { type: 'background', allowNone: true },
  changeFigure: { type: 'figure', allowNone: true },
  changeFigureDiff: { type: 'figure', allowNone: true },
  miniAvatar: { type: 'figure', allowNone: true },
  bgm: { type: 'bgm', allowNone: true },
  playVideo: { type: 'video', allowNone: true },
  playEffect: { type: 'vocal', allowNone: true },
  unlockCg: { type: 'background', allowNone: false },
  unlockBgm: { type: 'bgm', allowNone: false },
};

const FIGURE_ASSOCIATED_ASSET_ARGS = ['mouthOpen', 'mouthClose', 'mouthHalfOpen', 'eyesOpen', 'eyesClose'];

/** 必须提供非空 content 的命令 */
const REQUIRED_CONTENT_COMMANDS = new Set([
  'unlockCg',
  'unlockBgm',
  'intro',
  'pixiPerform',
  'changeScene',
  'callScene',
  'label',
  'jumpLabel',
  'setVar',
  'choose',
  'wait',
  'getUserInput',
  'setTextbox',
  'setAnimation',
  'setTempAnimation',
  'setComplexAnimation',
  'setTransform',
]);

const CONTENT_HINTS = {
  changeBg: 'changeBg:背景文件名 -next;',
  changeFigure: 'changeFigure:立绘文件名 -left -next;',
  changeFigureDiff: 'changeFigureDiff:差分立绘文件名 -next;',
  bgm: 'bgm:音乐文件名;（用 bgm:none; 停止音乐）',
  playVideo: 'playVideo:视频文件名;',
  playEffect: 'playEffect:音效文件名;',
  unlockCg: 'unlockCg:背景文件名 -name=CG名称;',
  unlockBgm: 'unlockBgm:音乐文件名 -name=音乐名称;',
  miniAvatar: 'miniAvatar:头像文件名;（用 miniAvatar:none; 关闭）',
  intro: 'intro:黑屏文字;',
  pixiPerform: 'pixiPerform:特效名;',
  changeScene: 'changeScene:下一个场景.txt;',
  callScene: 'callScene:子场景.txt;',
  label: 'label:标签名;',
  jumpLabel: 'jumpLabel:标签名;',
  setVar: 'setVar:变量名=值;',
  choose: 'choose:选项文本:场景.txt|另一个选项:标签名;',
  wait: 'wait:1000;',
  getUserInput: 'getUserInput:变量名 -title=标题;',
  setTextbox: 'setTextbox:hide; 或 setTextbox:on -next;',
  setAnimation: 'setAnimation:动画名 -target=fig-left -next;',
  setTempAnimation: 'setTempAnimation:{"name":"...","keyframes":[...]};',
  setComplexAnimation: 'setComplexAnimation:内置动画名 -target=0 -duration=500;',
  setTransform: 'setTransform:{"position":{"x":0,"y":0}} -target=bg-main -duration=500;',
  setTransition: 'setTransition -target=0 -enter=动画名;',
  setFilter: 'setFilter:滤镜名;',
};

const CONFIG_ASSET_KEYS = {
  Title_img: { type: 'background', multiple: false },
  Landing_img: { type: 'background', multiple: false },
  Game_Logo: { type: 'background', multiple: true },
  Title_bgm: { type: 'bgm', multiple: false },
};

const COMMAND_STEMS = new Set(KNOWN_COMMANDS.map((cmd) => (cmd.match(/^[a-z]+/) || [cmd])[0]));
for (const stem of ['say', 'change', 'character', 'bgm', 'play', 'pixi', 'intro', 'mini', 'choose', 'end', 'set', 'label', 'jump', 'call', 'show', 'unlock', 'film', 'apply', 'wait', 'get', 'return']) {
  COMMAND_STEMS.add(stem);
}

const AMBIGUOUS_NATURAL_COMMANDS = new Set(['say', 'end', 'wait', 'label', 'bgm', 'choose', 'intro', 'return']);

const ANIMATION_PREFIX_COMMANDS = new Set(['changeBg', 'changeFigure', 'changeFigureDiff', 'character', 'setTransition']);

const UNSUPPORTED_COMMANDS = {
  if: '当前 WebGAL runtime 未启用 if 命令；条件执行请使用 jumpLabel:标签 -when=条件 或 choose 的 (显示条件)[启用条件]',
  chooseLabel: '当前 WebGAL runtime 未启用 chooseLabel 命令；分支跳转请使用 choose:文本:标签名',
};

function addIssue(ctx, issue) {
  const normalized = {
    severity: issue.severity === 'warning' ? 'warning' : 'error',
    code: issue.code,
    message: issue.message,
    file: toPosix(issue.file),
    line: Number.isInteger(issue.line) && issue.line > 0 ? issue.line : 1,
    category: issue.category,
  };
  if (issue.command) normalized.command = issue.command;
  if (issue.hint) normalized.hint = issue.hint;
  ctx.issues.push(normalized);
}

function toPosix(file) {
  return String(file).split(path.sep).join('/');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const prev = new Array(b.length + 1).fill(0).map((_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, last + cost);
      last = temp;
    }
  }
  return prev[b.length];
}

function findNearestCommand(rawPrefix) {
  const lower = rawPrefix.toLowerCase();
  for (const known of KNOWN_COMMANDS) {
    if (INTERNAL_COMMANDS.has(known)) continue;
    if (known.toLowerCase() === lower) {
      return { name: known, distance: 0 };
    }
  }
  let best = null;
  for (const known of KNOWN_COMMANDS) {
    if (INTERNAL_COMMANDS.has(known)) continue;
    const distance = levenshtein(lower, known.toLowerCase());
    if (best === null || distance < best.distance) {
      best = { name: known, distance };
    }
  }
  return best;
}

function isDynamicName(name) {
  return /(?<!\\)\{[^}]*\}/.test(name);
}

function isRemoteUrl(name) {
  return /https?:\/\//i.test(name);
}

function createContext(options = {}) {
  return {
    gameDir: options.gameDir ? path.resolve(options.gameDir) : null,
    options,
    issues: [],
    scenes: new Map(),
    sceneRefs: [],
    labelRefs: [],
    resourceRefs: [],
    animationRefs: [],
    variableUses: [],
    knownVars: new Set(),
    configKeys: new Map(),
    animationNames: null,
    standalone: Boolean(options.standalone),
  };
}

function listSceneFiles(sceneDir) {
  const result = [];
  const walk = (dir, prefix) => {
    if (!fs.existsSync(dir)) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(path.join(dir, entry.name), rel);
      } else if (entry.isFile() && entry.name.endsWith('.txt')) {
        result.push(rel);
      }
    }
  };
  walk(sceneDir, '');
  return result;
}

function validateArgsAndVariables(ctx, st, sceneFile) {
  const seenKeys = new Map();
  for (const arg of st.args) {
    if (arg.key === undefined || arg.key === '') continue;
    if (seenKeys.has(arg.key)) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'DUPLICATE_ARG',
        message: `参数 -${arg.key} 重复出现，引擎只会读取第一个值`,
        file: sceneFile,
        line: st.line,
        category: 'argument',
        command: st.command,
        hint: `删除多余的 -${arg.key}，或合并为一个`,
      });
    } else {
      seenKeys.set(arg.key, st.line);
    }
  }

  // -when 条件
  const whenArg = st.args.find((arg) => arg.key === 'when');
  if (whenArg) {
    const expression = typeof whenArg.value === 'string' ? whenArg.value : String(whenArg.value);
    if (whenArg.value === true || expression.trim() === '') {
      addIssue(ctx, {
        severity: 'error',
        code: 'INVALID_WHEN',
        message: '参数 -when 缺少条件表达式',
        file: sceneFile,
        line: st.line,
        category: 'argument',
        command: st.command,
        hint: '写法示例：-when=varScore>1 或 -when=varHasTicket==true',
      });
    } else if (!isBalancedExpression(expression)) {
      addIssue(ctx, {
        severity: 'error',
        code: 'INVALID_WHEN',
        message: `-when 条件表达式括号不匹配或引号未闭合："${expression}"`,
        file: sceneFile,
        line: st.line,
        category: 'argument',
        command: st.command,
        hint: '检查括号、引号，并确保表达式完整',
      });
    } else {
      for (const name of extractExpressionVariables(expression)) {
        ctx.variableUses.push({ name, file: sceneFile, line: st.line, source: '-when 条件', command: st.command });
      }
    }
  }

  // {var} 插值：content 与字符串参数值
  for (const name of extractInterpolationVariables(st.content)) {
    ctx.variableUses.push({ name, file: sceneFile, line: st.line, source: '文本插值', command: st.command });
  }
  for (const arg of st.args) {
    if (typeof arg.value !== 'string') continue;
    for (const name of extractInterpolationVariables(arg.value)) {
      ctx.variableUses.push({
        name,
        file: sceneFile,
        line: st.line,
        source: `参数 -${arg.key} 的插值`,
        command: st.command,
      });
    }
  }
}

function validateCommandAndSyntax(ctx, st, sceneFile) {
  const rawPrefix = st.rawCommandRaw !== undefined ? st.rawCommandRaw : st.commandRaw;
  const command = st.command;

  if (!st.commandKnown) {
    const trimmedPrefix = rawPrefix.trim();
    const trimmedKnown = KNOWN_COMMAND_SET.has(trimmedPrefix) && trimmedPrefix !== rawPrefix;
    if (trimmedKnown) {
      addIssue(ctx, {
        severity: 'error',
        code: 'COMMAND_WHITESPACE',
        message: `命令 "${trimmedPrefix}" 与冒号之间有空白，引擎会把 "${rawPrefix}" 当作说话人，内容不会作为命令执行`,
        file: sceneFile,
        line: st.line,
        category: 'command',
        command: trimmedPrefix,
        hint: `去掉命令前后的空白：${trimmedPrefix}:...`,
      });
    } else if (st.hadColon) {
      const isIdentifier = /^[A-Za-z_][A-Za-z0-9_]*$/.test(rawPrefix);
      if (isIdentifier) {
        const nearest = findNearestCommand(rawPrefix);
        const caseMatch = nearest && nearest.distance === 0 && nearest.name !== rawPrefix;
        const lowerCamel = /^[a-z][A-Za-z0-9_]*$/.test(rawPrefix);
        const firstWord = (rawPrefix.match(/^[a-z]+/) || [''])[0];
        const firstWordIsStem = COMMAND_STEMS.has(firstWord);
        const hasInnerUppercase = /[a-z][A-Z]/.test(rawPrefix);
        if (Object.prototype.hasOwnProperty.call(UNSUPPORTED_COMMANDS, rawPrefix)) {
          addIssue(ctx, {
            severity: 'error',
            code: 'UNKNOWN_COMMAND',
            message: `命令 "${rawPrefix}" 在当前 WebGAL runtime 中未注册，不会生效`,
            file: sceneFile,
            line: st.line,
            category: 'command',
            command: rawPrefix,
            hint: UNSUPPORTED_COMMANDS[rawPrefix],
          });
        } else if (caseMatch) {
          addIssue(ctx, {
            severity: 'error',
            code: 'UNKNOWN_COMMAND',
            message: `未识别的命令 "${rawPrefix}"（命令区分大小写），引擎会把它当作说话人`,
            file: sceneFile,
            line: st.line,
            category: 'command',
            command: rawPrefix,
            hint: `是否想写 "${nearest.name}"？`,
          });
        } else if (lowerCamel && firstWordIsStem) {
          addIssue(ctx, {
            severity: 'error',
            code: 'UNKNOWN_COMMAND',
            message: `未识别的命令 "${rawPrefix}"，引擎会把它当作说话人，后面的内容会显示成对话`,
            file: sceneFile,
            line: st.line,
            category: 'command',
            command: rawPrefix,
            hint: nearest && nearest.name ? `是否想写 "${nearest.name}"？否则请检查命令拼写` : '检查命令拼写',
          });
        } else if (lowerCamel && nearest && nearest.distance <= 2) {
          addIssue(ctx, {
            severity: 'error',
            code: 'UNKNOWN_COMMAND',
            message: `未识别的命令 "${rawPrefix}"，引擎会把它当作说话人，后面的内容会显示成对话`,
            file: sceneFile,
            line: st.line,
            category: 'command',
            command: rawPrefix,
            hint: `是否想写 "${nearest.name}"？`,
          });
        } else if (lowerCamel && hasInnerUppercase) {
          addIssue(ctx, {
            severity: 'warning',
            code: 'UNKNOWN_COMMAND',
            message: `未识别的命令前缀 "${rawPrefix}"，引擎会把它当作说话人；若这是命令则可能是拼写错误，若是英文说话人名可忽略`,
            file: sceneFile,
            line: st.line,
            category: 'command',
            command: rawPrefix,
            hint: nearest && nearest.name && nearest.distance <= 5 ? `最接近的命令是 "${nearest.name}"` : undefined,
          });
        }
      }
    } else {
      // 没有冒号的行：默认是连续对话；若去掉空白后恰好是命令，提示空白问题
      if (KNOWN_COMMAND_SET.has(trimmedPrefix) && trimmedPrefix !== rawPrefix) {
        addIssue(ctx, {
          severity: 'warning',
          code: 'COMMAND_WHITESPACE',
          message: `"${rawPrefix.trim()}" 前后有空白，引擎会把整行当作对话文本`,
          file: sceneFile,
          line: st.line,
          category: 'command',
          command: trimmedPrefix,
          hint: '去掉首尾空白，或补上冒号写成命令形式',
        });
      } else if (st.speaker !== undefined) {
        // 由 commandParser 生成的 speaker 已包含在默认 say 中，这里不会走到
      } else {
        const firstToken = st.content.split(/\s+/)[0] || '';
        if (firstToken && KNOWN_COMMAND_SET.has(firstToken) && !AMBIGUOUS_NATURAL_COMMANDS.has(firstToken)) {
          addIssue(ctx, {
            severity: 'warning',
            code: 'MISSING_COLON',
            message: `第 ${st.line} 行以命令 "${firstToken}" 开头但没有冒号，引擎会把整行当作对话内容`,
            file: sceneFile,
            line: st.line,
            category: 'command',
            command: firstToken,
            hint: `命令需要写成 "${firstToken}:内容"，例如 ${CONTENT_HINTS[firstToken] || `${firstToken}:...`}`,
          });
        }
      }
    }
  }

  if (command === 'applyStyle') {
    addIssue(ctx, {
      severity: 'warning',
      code: 'DEPRECATED_COMMAND',
      message: 'applyStyle 在 4.7+ 界面模板架构下已废弃，运行时会被忽略',
      file: sceneFile,
      line: st.line,
      category: 'command',
      command,
      hint: '改用界面模板或 userStyleSheet.css',
    });
  }

  // 必填内容
  if (REQUIRED_CONTENT_COMMANDS.has(command) && st.content === '') {
    addIssue(ctx, {
      severity: 'error',
      code: 'EMPTY_CONTENT',
      message: `命令 "${command}" 缺少必填内容`,
      file: sceneFile,
      line: st.line,
      category: 'command',
      command,
      hint: CONTENT_HINTS[command] ? `写法示例：${CONTENT_HINTS[command]}` : undefined,
    });
  }

  if (command === 'wait' && st.content !== '') {
    const duration = Number(st.content);
    if (!Number.isFinite(duration) || duration < 0) {
      addIssue(ctx, {
        severity: 'error',
        code: 'INVALID_NUMBER',
        message: `wait 的时长必须是非负数字（毫秒），当前为 "${st.content}"`,
        file: sceneFile,
        line: st.line,
        category: 'argument',
        command,
        hint: '写法示例：wait:1000; 表示等待 1 秒',
      });
    }
  }

  if (command === 'setVar' && st.content !== '') {
    const hasEqual = st.content.includes('=');
    if (!hasEqual) {
      addIssue(ctx, {
        severity: 'error',
        code: 'SETVAR_SYNTAX',
        message: `setVar 需要 "变量名=表达式" 形式，当前内容 "${st.content}" 中没有 "="`,
        file: sceneFile,
        line: st.line,
        category: 'variable',
        command,
        hint: CONTENT_HINTS.setVar,
      });
    } else {
      const equalIndex = st.content.indexOf('=');
      const key = st.content.slice(0, equalIndex).trim();
      if (key === '') {
        addIssue(ctx, {
          severity: 'error',
          code: 'SETVAR_SYNTAX',
          message: 'setVar 的变量名为空',
          file: sceneFile,
          line: st.line,
          category: 'variable',
          command,
          hint: CONTENT_HINTS.setVar,
        });
      } else {
        ctx.knownVars.add(key);
        if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
          addIssue(ctx, {
            severity: 'warning',
            code: 'INVALID_VAR_NAME',
            message: `变量名 "${key}" 不是推荐标识符（字母/下划线开头，仅含字母、数字、下划线）`,
            file: sceneFile,
            line: st.line,
            category: 'variable',
            command,
            hint: '中文或含空格的变量名无法在 -when 条件中使用',
          });
        }
      }
    }
    const isGlobal = st.args.find((arg) => arg.key === 'global');
    const isLocal = st.args.find((arg) => arg.key === 'local');
    if (isGlobal && isGlobal.value === true && isLocal && isLocal.value === true) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'SETVAR_SCOPE_CONFLICT',
        message: 'setVar 同时使用了 -global 与 -local，引擎会按 -global 处理',
        file: sceneFile,
        line: st.line,
        category: 'variable',
        command,
        hint: '只保留一个作用域参数',
      });
    }
  }

  if (command === 'getUserInput' && st.content !== '') {
    const key = st.content.trim();
    ctx.knownVars.add(key);
    if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'INVALID_VAR_NAME',
        message: `getUserInput 的变量名 "${key}" 不是推荐标识符`,
        file: sceneFile,
        line: st.line,
        category: 'variable',
        command,
        hint: '推荐使用字母/下划线开头、仅含字母数字下划线的变量名',
      });
    }
  }

  // callScene 参数会成为子场景局部变量；-writeReturnTo 定义父场景变量
  if (command === 'callScene') {
    for (const arg of st.args) {
      if (arg.key) ctx.knownVars.add(arg.key);
      if (arg.key === 'writeReturnTo' && typeof arg.value === 'string' && arg.value.trim() !== '') {
        ctx.knownVars.add(arg.value.trim());
      }
    }
  }

  // 资源引用
  const resourceConfig = CONTENT_RESOURCE_MAP[command];
  if (resourceConfig && st.content !== '') {
    const isNone = st.content === 'none';
    if (!(isNone && resourceConfig.allowNone)) {
      ctx.resourceRefs.push({
        type: resourceConfig.type,
        name: st.content,
        file: sceneFile,
        line: st.line,
        command,
        argKey: null,
      });
    }
  }

  if (command === 'say') {
    for (const arg of st.args) {
      if (arg.key === 'vocal' && typeof arg.value === 'string' && arg.value !== '' && arg.value !== 'none') {
        ctx.resourceRefs.push({
          type: 'vocal',
          name: arg.value,
          file: sceneFile,
          line: st.line,
          command,
          argKey: 'vocal',
        });
      }
    }
  }

  if (command === 'changeFigure' || command === 'changeFigureDiff') {
    for (const key of FIGURE_ASSOCIATED_ASSET_ARGS) {
      const arg = st.args.find((item) => item.key === key);
      if (arg && typeof arg.value === 'string' && arg.value.trim() !== '' && arg.value !== 'none') {
        ctx.resourceRefs.push({
          type: 'figure',
          name: arg.value,
          file: sceneFile,
          line: st.line,
          command,
          argKey: key,
        });
      }
    }
  }

  if (command === 'intro') {
    const bgArg = st.args.find((arg) => arg.key === 'backgroundImage');
    if (bgArg && typeof bgArg.value === 'string' && bgArg.value.trim() !== '' && bgArg.value !== 'none') {
      ctx.resourceRefs.push({
        type: 'background',
        name: bgArg.value,
        file: sceneFile,
        line: st.line,
        command,
        argKey: 'backgroundImage',
      });
    }
  }

  // 场景 / 标签引用
  if (command === 'changeScene' || command === 'callScene') {
    if (st.content !== '') {
      ctx.sceneRefs.push({
        jump: st.content,
        file: sceneFile,
        line: st.line,
        command,
        source: command,
      });
    }
  }

  if (command === 'jumpLabel' && st.content !== '') {
    ctx.labelRefs.push({
      label: st.content,
      sceneKey: ctx.currentSceneKey,
      file: sceneFile,
      line: st.line,
      command,
      source: 'jumpLabel',
    });
  }

  if (command === 'label' && st.content !== '') {
    ctx.currentScene.labelDefs.push({ name: st.content, line: st.line });
  }

  if (command === 'choose' && st.content !== '') {
    const options = parseChooseContent(st.content);
    const defaultChooseArg = st.args.find((arg) => arg.key === 'defaultChoose');
    if (defaultChooseArg) {
      const value = defaultChooseArg.value;
      if (
        typeof value !== 'number' ||
        !Number.isInteger(value) ||
        value < 1 ||
        value > options.length
      ) {
        addIssue(ctx, {
          severity: 'warning',
          code: 'CHOOSE_INVALID_DEFAULT',
          message: `-defaultChoose 必须是 1 到 ${options.length} 之间的整数，当前为 ${JSON.stringify(value)}`,
          file: sceneFile,
          line: st.line,
          category: 'argument',
          command,
          hint: '快速预览时无效的 defaultChoose 会被忽略；去掉该参数或改成合法编号',
        });
      }
    }

    options.forEach((option, index) => {
      const optionIndex = index + 1;
      if (option.arrowParts.length > 2) {
        addIssue(ctx, {
          severity: 'error',
          code: 'CHOOSE_CONDITION_SYNTAX',
          message: `choose 第 ${optionIndex} 个选项中出现多个 "->"：${option.raw}`,
          file: sceneFile,
          line: st.line,
          category: 'syntax',
          command,
          hint: '格式为 (显示条件)[启用条件]->文本:跳转目标，条件部分只能有一个 "->"',
        });
      }
    const missingJump = option.jump === undefined || option.jump.trim() === '';
    const missingText = option.text.trim() === '';
    if (missingJump) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'CHOOSE_OPTION_SYNTAX',
        message: `choose 第 ${optionIndex} 个选项缺少 ":跳转目标"，点击后不会跳转到场景或标签：${option.raw === '' ? '(空选项)' : option.raw}`,
        file: sceneFile,
        line: st.line,
        category: 'syntax',
        command,
        hint: '格式：选项文本:场景.txt 或 选项文本:标签名；可用 | 分隔多个选项。若确实不需要跳转可忽略此提示',
      });
      } else if (missingText) {
        addIssue(ctx, {
          severity: 'warning',
          code: 'CHOOSE_EMPTY_TEXT',
          message: `choose 第 ${optionIndex} 个选项的显示文本为空`,
          file: sceneFile,
          line: st.line,
          category: 'syntax',
          command,
          hint: '在冒号前补上选项文本',
        });
      }
      if (option.conditionPart !== null) {
        const conditionPart = option.conditionPart;
        if (!isBalancedExpression(conditionPart)) {
          addIssue(ctx, {
            severity: 'error',
            code: 'CHOOSE_CONDITION_SYNTAX',
            message: `choose 第 ${optionIndex} 个选项的条件括号不匹配：${conditionPart}`,
            file: sceneFile,
            line: st.line,
            category: 'syntax',
            command,
            hint: '显示条件写在圆括号内 (变量==值)，启用条件写在方括号内 [变量>值]',
          });
        } else if (option.showCondition === undefined && option.enableCondition === undefined) {
          addIssue(ctx, {
            severity: 'warning',
            code: 'CHOOSE_CONDITION_SYNTAX',
            message: `choose 第 ${optionIndex} 个选项的 "->" 前没有 (显示条件) 或 [启用条件]，条件部分会被当作无效前缀忽略`,
            file: sceneFile,
            line: st.line,
            category: 'syntax',
            command,
            hint: '格式为 (显示条件)[启用条件]->文本:跳转目标；若不需要条件，去掉 "->" 前的部分',
          });
        }
        for (const [condName, condValue] of [
          ['(显示条件)', option.showCondition],
          ['[启用条件]', option.enableCondition],
        ]) {
          if (condValue === undefined) continue;
          if (condValue.trim() === '') {
            addIssue(ctx, {
              severity: 'error',
              code: 'CHOOSE_CONDITION_SYNTAX',
              message: `choose 第 ${optionIndex} 个选项的${condName}为空`,
              file: sceneFile,
              line: st.line,
              category: 'syntax',
              command,
              hint: '在条件括号内写入条件表达式，例如 (varScore>1)',
            });
            continue;
          }
          if (!isBalancedExpression(condValue)) {
            addIssue(ctx, {
              severity: 'error',
              code: 'CHOOSE_CONDITION_SYNTAX',
              message: `choose 第 ${optionIndex} 个选项的${condName}括号/引号不匹配：${condValue}`,
              file: sceneFile,
              line: st.line,
              category: 'syntax',
              command,
              hint: '检查条件表达式中的括号与引号',
            });
          } else {
            for (const name of extractExpressionVariables(condValue)) {
              ctx.variableUses.push({
                name,
                file: sceneFile,
                line: st.line,
                source: `choose ${condName}`,
                command,
              });
            }
          }
        }
      }
      if (!missingJump) {
        ctx.labelRefs.push({
          label: option.jump,
          sceneKey: ctx.currentSceneKey,
          file: sceneFile,
          line: st.line,
          command: 'choose',
          source: `choose 第 ${optionIndex} 个选项`,
        });
      }
    });
  }

  // 动画引用（只有在 animationTable.json 可用时检查）
  if (ctx.animationNames) {
    const animRefs = [];
    if (command === 'setAnimation' && st.content !== '') {
      animRefs.push({ name: st.content, source: 'setAnimation 的内容' });
    }
    if (ANIMATION_PREFIX_COMMANDS.has(command)) {
      for (const key of ['enter', 'exit']) {
        const arg = st.args.find((item) => item.key === key);
        if (arg && typeof arg.value === 'string' && arg.value.trim() !== '' && arg.value !== 'none') {
          animRefs.push({ name: arg.value, source: `-${key} 参数` });
        }
      }
    }
    for (const ref of animRefs) {
      if (isDynamicName(ref.name)) continue;
      if (!ctx.animationNames.has(ref.name)) {
        addIssue(ctx, {
          severity: 'warning',
          code: 'ANIMATION_NOT_FOUND',
          message: `${command} 引用的动画 "${ref.name}"（来自 ${ref.source}）不在 animation/animationTable.json 中`,
          file: sceneFile,
          line: st.line,
          category: 'resource',
          command,
          hint: '检查动画名拼写，或把动画加入 game/animation/animationTable.json',
        });
      }
    }
  }
}

function processSceneText(ctx, sceneKey, displayFile, rawText) {
  const parsed = parseSceneText(rawText);
  const scene = {
    key: sceneKey,
    file: displayFile,
    statements: parsed.statements,
    sentences: [],
    labelDefs: [],
    labels: new Set(),
    labelFirstLine: new Map(),
  };
  ctx.scenes.set(sceneKey, scene);
  ctx.currentSceneKey = sceneKey;
  ctx.currentScene = scene;

  for (const st of parsed.statements) {
    if (st.isLineBreakHolder) continue;
    if (st.isComment) continue;
    scene.sentences.push(st);
    ctx.currentSceneKey = sceneKey;
    ctx.currentScene = scene;
    validateCommandAndSyntax(ctx, st, displayFile);
    validateArgsAndVariables(ctx, st, displayFile);
  }
  ctx.currentSceneKey = undefined;
  ctx.currentScene = undefined;
  return scene;
}

function checkResourceRefs(ctx) {
  if (!ctx.gameDir) return;
  for (const ref of ctx.resourceRefs) {
    if (!ref.name) continue;
    if (isRemoteUrl(ref.name) || isDynamicName(ref.name)) continue;
    const folder = FOLDER_BY_RESOURCE_TYPE[ref.type];
    if (!folder) continue;
    const abs = path.join(ctx.gameDir, folder, ref.name);
    if (fs.existsSync(abs)) continue;
    const where = ref.argKey ? `参数 -${ref.argKey}` : `${ref.command} 的内容`;
    addIssue(ctx, {
      severity: 'error',
      code: 'MISSING_RESOURCE',
      message: `找不到资源文件 ${folder}/${ref.name}（${where} 引用）`,
      file: ref.file,
      line: ref.line,
      category: 'resource',
      command: ref.command,
      hint: `确认文件存在且大小写、扩展名一致；默认资源目录为 game/${folder}/`,
    });
  }
}

function checkSceneRef(ctx, ref) {
  const jump = ref.jump;
  if (!jump || isDynamicName(jump)) return;
  if (!jump.endsWith('.txt')) {
    addIssue(ctx, {
      severity: 'error',
      code: 'INVALID_SCENE_TARGET',
      message: `${ref.command} 的场景目标 "${jump}" 必须以 .txt 结尾`,
      file: ref.file,
      line: ref.line,
      category: 'reference',
      command: ref.command,
      hint: '场景文件引用的写法示例：changeScene:Chapter-2.txt;',
    });
    return;
  }
  const sceneDir = ctx.gameDir ? path.join(ctx.gameDir, 'scene') : null;
  if (sceneDir) {
    const targetAbs = path.join(sceneDir, jump);
    if (fs.existsSync(targetAbs)) return;
    if (jump.trim() !== jump && fs.existsSync(path.join(sceneDir, jump.trim()))) {
      addIssue(ctx, {
        severity: 'error',
        code: 'MISSING_SCENE',
        message: `${ref.command} 引用的场景 "${jump}" 首尾有空白，实际找不到该文件`,
        file: ref.file,
        line: ref.line,
        category: 'reference',
        command: ref.command,
        hint: `去掉目标两端的空白：${jump.trim()}`,
      });
      return;
    }
    addIssue(ctx, {
      severity: 'error',
      code: 'MISSING_SCENE',
      message: `${ref.command} 引用的场景文件 scene/${jump} 不存在`,
      file: ref.file,
      line: ref.line,
      category: 'reference',
      command: ref.command,
      hint: `在 game/scene/ 下创建 ${jump}，或检查文件名拼写/大小写`,
    });
  }
}

function checkLabelRef(ctx, ref) {
  const label = ref.label;
  if (!label || isDynamicName(label)) return;
  if (ref.command === 'choose' && /(?<!\\)\./.test(label)) {
    // choose 的跳转目标带未转义的 "." 时，引擎按场景文件处理
    checkSceneRef(ctx, { ...ref, jump: label });
    return;
  }
  const scene = ctx.scenes.get(ref.sceneKey);
  if (!scene) return;
  if (scene.labels.has(label)) return;
  if (label.trim() !== label && scene.labels.has(label.trim())) {
    addIssue(ctx, {
      severity: 'error',
      code: 'MISSING_LABEL',
      message: `${ref.source} 跳转的标签 "${label}" 首尾有空白，场景 ${scene.file} 中找不到该标签`,
      file: ref.file,
      line: ref.line,
      category: 'reference',
      command: ref.command,
      hint: `去掉标签两端的空白：${label.trim()}`,
    });
    return;
  }
  addIssue(ctx, {
    severity: 'error',
    code: 'MISSING_LABEL',
    message: `${ref.source} 跳转的标签 "${label}" 在场景 ${scene.file} 中未定义`,
    file: ref.file,
    line: ref.line,
    category: 'reference',
    command: ref.command,
    hint: `在当前场景添加 label:${label};，或改成跳转到场景文件（如 ${label}.txt）`,
  });
}

function evaluateReferences(ctx) {
  for (const scene of ctx.scenes.values()) {
    for (const def of scene.labelDefs) {
      if (scene.labels.has(def.name)) {
        addIssue(ctx, {
          severity: 'error',
          code: 'DUPLICATE_LABEL',
          message: `标签 "${def.name}" 在场景 ${scene.file} 中重复定义，引擎会跳到最后一个同名标签`,
          file: scene.file,
          line: def.line,
          category: 'reference',
          command: 'label',
          hint: `首次定义在第 ${scene.labelFirstLine.get(def.name)} 行；请合并或改名`,
        });
      } else {
        scene.labels.add(def.name);
        scene.labelFirstLine.set(def.name, def.line);
      }
    }
  }

  if (ctx.gameDir) {
    for (const ref of ctx.sceneRefs) checkSceneRef(ctx, ref);
  }
  for (const ref of ctx.labelRefs) {
    // choose 的目标可能带 "."，在 checkLabelRef 中分流
    checkLabelRef(ctx, ref);
  }
}

function checkUndefinedVariables(ctx) {
  const seen = new Set();
  for (const use of ctx.variableUses) {
    if (!use.name || ctx.knownVars.has(use.name)) continue;
    const key = `${use.file}|${use.line}|${use.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    addIssue(ctx, {
      severity: 'warning',
      code: 'UNDEFINED_VARIABLE',
      message: `变量 "${use.name}" 在 ${use.source} 中被读取，但没有在剧本或 config.txt 中找到赋值`,
      file: use.file,
      line: use.line,
      category: 'variable',
      command: use.command,
      hint: `先用 setVar:${use.name}=...; 赋值，或在 config.txt 中定义；若它来自 callScene 参数请确认调用时已传入`,
    });
  }
}

function parseConfigText(ctx, text) {
  const lines = String(text).replace(/^\uFEFF/, '').replaceAll('\r', '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNumber = i + 1;
    const noComment = rawLine.split(';')[0];
    if (noComment.trim() === '') continue;
    const match = /\s*:\s*/.exec(noComment);
    if (!match) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'CONFIG_LINE_WITHOUT_COMMAND',
        message: `config.txt 第 ${lineNumber} 行缺少冒号，无法解析为配置项：${rawLine.trim()}`,
        file: 'config.txt',
        line: lineNumber,
        category: 'config',
        hint: '配置写法：配置名:值;',
      });
      continue;
    }
    const command = noComment.slice(0, match.index).trim();
    if (command === '') {
      addIssue(ctx, {
        severity: 'warning',
        code: 'CONFIG_LINE_WITHOUT_COMMAND',
        message: `config.txt 第 ${lineNumber} 行的配置名为空`,
        file: 'config.txt',
        line: lineNumber,
        category: 'config',
      });
      continue;
    }
    let rest = noComment.slice(match.index + match[0].length);
    const optionsIndex = rest.search(/ -/);
    let argsPart = rest;
    if (optionsIndex !== -1) {
      const optionsRaw = rest.slice(optionsIndex);
      parseArgs(optionsRaw);
      argsPart = rest.slice(0, optionsIndex);
    }
    const args = argsPart.split('|').map((arg) => arg.trim()).filter((arg) => arg !== '');

    if (ctx.configKeys.has(command)) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'CONFIG_DUPLICATE_KEY',
        message: `config.txt 中配置项 "${command}" 重复定义，后面的值会覆盖前面的值`,
        file: 'config.txt',
        line: lineNumber,
        category: 'config',
        command,
        hint: `首次定义在 config.txt 第 ${ctx.configKeys.get(command)} 行`,
      });
    } else {
      ctx.configKeys.set(command, lineNumber);
    }
    ctx.knownVars.add(command);

    const assetConfig = CONFIG_ASSET_KEYS[command];
    if (assetConfig) {
      if (args.length === 0) {
        addIssue(ctx, {
          severity: 'error',
          code: 'CONFIG_MISSING_ARG',
          message: `config.txt 的配置项 ${command} 缺少资源文件名`,
          file: 'config.txt',
          line: lineNumber,
          category: 'config',
          command,
          hint: command === 'Game_Logo' ? '可写多个文件名，用 | 分隔' : '在冒号后写资源文件名',
        });
      } else {
        const values = assetConfig.multiple ? args : [args[0]];
        for (const value of values) {
          ctx.resourceRefs.push({
            type: assetConfig.type,
            name: value,
            file: 'config.txt',
            line: lineNumber,
            command,
            argKey: null,
          });
        }
      }
    }
  }
}

function processConfig(ctx) {
  const configPath = path.join(ctx.gameDir, 'config.txt');
  if (!fs.existsSync(configPath)) {
    addIssue(ctx, {
      severity: 'warning',
      code: 'CONFIG_MISSING',
      message: '缺少 config.txt，游戏标题、标题图片等配置将使用默认值',
      file: 'config.txt',
      line: 1,
      category: 'config',
      hint: '从 packages/webgal/public/game/config.txt 复制一份并按需修改',
    });
    return;
  }
  let text;
  try {
    text = fs.readFileSync(configPath, 'utf8');
  } catch (error) {
    addIssue(ctx, {
      severity: 'error',
      code: 'CONFIG_READ_ERROR',
      message: `无法读取 config.txt：${error.message}`,
      file: 'config.txt',
      line: 1,
      category: 'config',
    });
    return;
  }
  parseConfigText(ctx, text);
}

function processAnimationTable(ctx) {
  const tablePath = path.join(ctx.gameDir, 'animation', 'animationTable.json');
  if (!fs.existsSync(tablePath)) return;
  let data;
  try {
    data = JSON.parse(fs.readFileSync(tablePath, 'utf8'));
  } catch (error) {
    addIssue(ctx, {
      severity: 'error',
      code: 'INVALID_JSON',
      message: `animation/animationTable.json 不是合法的 JSON：${error.message}`,
      file: 'animation/animationTable.json',
      line: 1,
      category: 'resource',
      hint: 'animationTable.json 应为动画名称字符串数组，例如 ["enter-from-left","shake"]',
    });
    return;
  }
  if (!Array.isArray(data) || data.some((item) => typeof item !== 'string')) {
    addIssue(ctx, {
      severity: 'error',
      code: 'INVALID_JSON',
      message: 'animation/animationTable.json 应为动画名称字符串数组',
      file: 'animation/animationTable.json',
      line: 1,
      category: 'resource',
    });
    return;
  }
  ctx.animationNames = new Set(data);
  for (const animationName of data) {
    const animationFile = path.join(ctx.gameDir, 'animation', `${animationName}.json`);
    if (!fs.existsSync(animationFile)) {
      addIssue(ctx, {
        severity: 'warning',
        code: 'MISSING_ANIMATION_FILE',
        message: `animationTable.json 声明了动画 "${animationName}"，但缺少 animation/${animationName}.json`,
        file: 'animation/animationTable.json',
        line: 1,
        category: 'resource',
        hint: '补充动画定义文件，或从 animationTable.json 中移除该名称',
      });
    }
  }
}

function processFlowchart(ctx) {
  const flowchartPath = path.join(ctx.gameDir, 'flowchart.json');
  if (!fs.existsSync(flowchartPath)) return;
  try {
    JSON.parse(fs.readFileSync(flowchartPath, 'utf8'));
  } catch (error) {
    addIssue(ctx, {
      severity: 'error',
      code: 'INVALID_JSON',
      message: `flowchart.json 不是合法的 JSON：${error.message}`,
      file: 'flowchart.json',
      line: 1,
      category: 'structure',
      hint: '检查括号、逗号与引号；若不使用流程图功能可删除该文件',
    });
  }
}

function buildReport(ctx) {
  const issues = [...ctx.issues].sort((a, b) => {
    if (a.file !== b.file) return a.file < b.file ? -1 : 1;
    if (a.line !== b.line) return a.line - b.line;
    if (SEVERITY_RANK[a.severity] !== SEVERITY_RANK[b.severity]) {
      return SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
    }
    return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
  });
  const errors = issues.filter((issue) => issue.severity === 'error').length;
  const warnings = issues.filter((issue) => issue.severity === 'warning').length;
  let sentences = 0;
  for (const scene of ctx.scenes.values()) {
    sentences += scene.sentences.length;
  }
  return {
    valid: errors === 0,
    summary: {
      errors,
      warnings,
      scenes: ctx.scenes.size,
      sentences,
    },
    issues,
  };
}

/**
 * 校验整个游戏目录（包含 scene/、config.txt、动画表等）
 * @param {string} gameDir 游戏根目录，例如 packages/webgal/public/game
 * @param {{gameDir?: string}} [options] 保留参数
 */
export function validateGame(gameDir, options = {}) {
  const resolved = path.resolve(String(gameDir ?? ''));
  let stat;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new ValidatorError('GAME_DIR_NOT_FOUND', `游戏目录不存在：${resolved}`);
  }
  if (!stat.isDirectory()) {
    throw new ValidatorError('GAME_DIR_NOT_FOUND', `目标不是目录：${resolved}`);
  }
  const ctx = createContext({ ...options, gameDir: resolved, standalone: false });

  processConfig(ctx);
  processAnimationTable(ctx);
  processFlowchart(ctx);

  const sceneDir = path.join(resolved, 'scene');
  const sceneFiles = listSceneFiles(sceneDir);
  if (sceneFiles.length === 0) {
    addIssue(ctx, {
      severity: 'error',
      code: 'NO_SCENES',
      message: 'game/scene/ 下没有找到任何 .txt 剧本文件',
      file: 'scene/start.txt',
      line: 1,
      category: 'structure',
      hint: '至少创建一个 scene/start.txt 作为初始场景',
    });
  }
  if (!sceneFiles.includes('start.txt')) {
    addIssue(ctx, {
      severity: 'error',
      code: 'START_SCENE_MISSING',
      message: '缺少初始场景 scene/start.txt（引擎默认从 start.txt 开始运行）',
      file: 'scene/start.txt',
      line: 1,
      category: 'structure',
      hint: '创建 scene/start.txt，或在其中用 changeScene 跳转到其他场景',
    });
  }

  for (const sceneKey of sceneFiles) {
    const displayFile = `scene/${sceneKey}`;
    let rawText;
    try {
      rawText = fs.readFileSync(path.join(sceneDir, sceneKey), 'utf8');
    } catch (error) {
      addIssue(ctx, {
        severity: 'error',
        code: 'SCENE_READ_ERROR',
        message: `无法读取场景文件 ${displayFile}：${error.message}`,
        file: displayFile,
        line: 1,
        category: 'structure',
      });
      continue;
    }
    processSceneText(ctx, sceneKey, displayFile, rawText);
  }

  evaluateReferences(ctx);
  checkResourceRefs(ctx);
  checkUndefinedVariables(ctx);
  return buildReport(ctx);
}

/**
 * 校验单段场景脚本文本（不读取游戏目录时，仅检查语法/命令/选项/标签引用）。
 * @param {string} rawText 场景文件内容
 * @param {{file?: string, gameDir?: string}} [options]
 *   file 用于报告中的文件名；提供 gameDir 时额外检查资源、场景文件与动画表。
 */
export function validateScene(rawText, options = {}) {
  const displayFile = options.file ?? 'scene.txt';
  const ctx = createContext({ ...options, standalone: true });
  if (ctx.gameDir) {
    processConfig(ctx);
    processAnimationTable(ctx);
  }
  processSceneText(ctx, displayFile, displayFile, String(rawText));
  evaluateReferences(ctx);
  checkResourceRefs(ctx);
  checkUndefinedVariables(ctx);
  return buildReport(ctx);
}
