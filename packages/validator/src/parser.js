/**
 * WebGAL 剧本静态解析工具。
 *
 * 这里的解析规则与 packages/parser/src 下的真实解析器保持一致，但刻意不依赖任何
 * 第三方包，方便在未安装依赖（没有 yarn install / node_modules）的仓库里直接运行。
 * 主要对齐点：
 * - sceneTextPreProcessor 的续行折叠与占位行（保证行号与源文件一致）
 * - scriptParser 的注释/命令/content/参数切分
 * - argsParser 的参数类型与语音参数识别
 * - ChooseOption.parse 的分支选择语法
 */

/**
 * 当前 WebGAL runtime 实际注册的脚本命令（来自
 * packages/webgal/src/Core/parser/sceneParser.ts 的 SCRIPT_TAG_MAP）。
 *
 * 注意：packages/parser/src/config/scriptConfig.ts 里还留有 if / chooseLabel，
 * 但 runtime 的 SCRIPT_TAG_MAP 已把它们注释掉，所以写进剧本时不会生效。
 */
export const KNOWN_COMMANDS = Object.freeze([
  'say',
  'changeBg',
  'changeFigure',
  'changeFigureDiff',
  'character',
  'bgm',
  'playVideo',
  'pixiPerform',
  'pixiInit',
  'intro',
  'miniAvatar',
  'changeScene',
  'choose',
  'end',
  'setComplexAnimation',
  'setFilter',
  'label',
  'jumpLabel',
  'setVar',
  'callScene',
  'showVars',
  'unlockCg',
  'unlockBgm',
  'filmMode',
  'setTextbox',
  'setAnimation',
  'playEffect',
  'setTempAnimation',
  '__commment',
  'setTransform',
  'setTransition',
  'getUserInput',
  'applyStyle',
  'wait',
  'callSteam',
  'return',
]);

export const KNOWN_COMMAND_SET = new Set(KNOWN_COMMANDS);

/** 引擎内部使用的注释占位命令，不参与“命令拼写建议” */
export const INTERNAL_COMMANDS = new Set(['__commment']);

export const WEBGAL_LINE_BREAK_MARK = ';_WEBGAL_LINE_BREAK_';

export const ARG_LIST = [
  'achievementId',
  'animation',
  'animationFlag',
  'backgroundColor',
  'backgroundImage',
  'blendMode',
  'blink',
  'bounds',
  'buttonText',
  'clear',
  'components',
  'concat',
  'continue',
  'defaultChoose',
  'defaultValue',
  'delayTime',
  'duration',
  'ease',
  'enter',
  'enterDuration',
  'exit',
  'exitDuration',
  'expression',
  'figureId',
  'focus',
  'fontColor',
  'fontSize',
  'global',
  'hold',
  'id',
  'ignoreDefault',
  'inherit',
  'keep',
  'local',
  'motion',
  'name',
  'next',
  'nobreak',
  'notend',
  'order',
  'parallel',
  'relative',
  'rule',
  'ruleButtonText',
  'ruleFlag',
  'ruleText',
  'series',
  'skin',
  'skipOff',
  'speaker',
  'target',
  'title',
  'transform',
  'transformFrom',
  'unlockname',
  'userForward',
  'vocal',
  'volume',
  'when',
  'zIndex',
];

/** 按字符切分，忽略被反斜杠转义的当前分隔符（与引擎的 (?<!\\) 规则一致） */
export function splitUnescaped(input, separator) {
  const parts = [];
  let current = '';
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '\\' && i + 1 < input.length) {
      current += char + input[i + 1];
      i++;
      continue;
    }
    if (char === separator) {
      parts.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

/**
 * 与 packages/parser/src/sceneTextPreProcessor.ts 相同的两遍预处理，
 * 把续行合并到首行，并用占位行保证总行数不变。
 */
export function preprocessSceneText(sceneText) {
  let lines = String(sceneText).replaceAll('\r', '').split('\n');
  lines = passOne(lines);
  lines = passTwo(lines);
  return lines;
}

function passOne(lines) {
  const processedLines = [];
  let lastLineIsMultiline = false;
  for (const line of lines) {
    const canBeMultiline = line.startsWith(' ') && (line.trimStart().startsWith('|') || line.trimStart().startsWith('-'));
    let shouldNotBeMultiline = false;
    if (!lastLineIsMultiline && line.trim() === '') {
      shouldNotBeMultiline = true;
    }
    if (line.indexOf('-concat') !== -1) {
      shouldNotBeMultiline = true;
    }
    const thisLineIsMultiline = processedLines.length > 0 && canBeMultiline && !shouldNotBeMultiline;
    if (thisLineIsMultiline) {
      processedLines[processedLines.length - 1] += '\\';
    }
    processedLines.push(line);
    lastLineIsMultiline = thisLineIsMultiline;
  }
  return processedLines;
}

function passTwo(lines) {
  const processedLines = [];
  let currentMultilineContent = null;
  let placeHolderLines = [];

  const concat = (line) => {
    let trimmed = line.trim();
    if (trimmed.startsWith('-')) {
      trimmed = ' ' + trimmed;
    }
    currentMultilineContent = currentMultilineContent + trimmed;
    placeHolderLines.push(WEBGAL_LINE_BREAK_MARK + line);
  };

  const flushMultiline = () => {
    processedLines.push(currentMultilineContent, ...placeHolderLines);
    placeHolderLines = [];
    currentMultilineContent = null;
  };

  for (const line of lines) {
    if (line.endsWith('\\')) {
      const trueLine = line.slice(0, -1);
      if (currentMultilineContent === null) {
        currentMultilineContent = trueLine;
      } else {
        concat(trueLine);
      }
      continue;
    }
    if (currentMultilineContent !== null) {
      concat(line);
      flushMultiline();
      continue;
    }
    processedLines.push(line);
  }
  if (currentMultilineContent !== null) {
    flushMultiline();
  }
  return processedLines;
}

export function isLineBreakPlaceholder(line) {
  return line.startsWith(WEBGAL_LINE_BREAK_MARK);
}

/**
 * 对齐 packages/parser/src/scriptParser/argsParser.ts
 * @returns {Array<{key: string, value: string|boolean|number}>}
 */
export function parseArgs(argsRaw) {
  const result = [];
  const rawArgsList = argsRaw.split(' -').filter((e) => e !== '');
  for (const rawArg of rawArgsList) {
    const equalSignIndex = rawArg.indexOf('=');
    let argName = rawArg.slice(0, equalSignIndex).trim();
    let argValue = equalSignIndex >= 0 ? rawArg.slice(equalSignIndex + 1).trim() : undefined;
    if (equalSignIndex < 0) {
      argName = rawArg.trim();
      argValue = undefined;
    }
    // 与引擎一致：形如 -vocal.wav / -a.mp3 的位置参数会被识别为语音
    if (argName.toLowerCase().match(/.ogg|.mp3|.wav|.opus/)) {
      result.push({ key: 'vocal', value: rawArg });
      continue;
    }
    if (argName === 'vocal' && argValue !== undefined) {
      result.push({ key: 'vocal', value: argValue });
      continue;
    }
    if (argValue === undefined) {
      result.push({ key: argName, value: true });
    } else if (argValue === 'true' || argValue === 'false') {
      result.push({ key: argName, value: argValue === 'true' });
    } else if (!isNaN(Number(argValue))) {
      result.push({ key: argName, value: Number(argValue) });
    } else {
      result.push({ key: argName, value: argValue });
    }
  }
  return result;
}

/**
 * 解析单条语句（对应 scriptParser.ts）
 * @param {string} rawLine 未经注释剥离的原始语句行
 * @param {number} lineNumber 1-based 行号
 */
export function parseSceneLine(rawLine, lineNumber) {
  // 与引擎一致：只有被反斜杠转义的分号不算注释分隔符
  const commentSplit = splitUnescaped(rawLine, ';');
  let codePart = commentSplit[0];
  codePart = codePart.replaceAll('\\;', ';');
  const inlineComment = commentSplit.slice(1).join(';').trim();
  const base = {
    line: lineNumber,
    raw: rawLine,
    inlineComment,
    args: [],
    isComment: false,
    isLineBreakHolder: isLineBreakPlaceholder(rawLine),
  };

  if (codePart.trim() === '') {
    return {
      ...base,
      command: 'comment',
      commandRaw: 'comment',
      commandKnown: true,
      hadColon: false,
      content: inlineComment,
      isComment: true,
    };
  }

  let commandRaw;
  let command;
  let commandKnown;
  let hadColon;
  let newSentenceRaw;
  let speaker;

  const colonIndex = codePart.indexOf(':');
  if (colonIndex === -1) {
    commandRaw = codePart;
    hadColon = false;
    if (KNOWN_COMMAND_SET.has(commandRaw)) {
      command = commandRaw;
      commandKnown = true;
      newSentenceRaw = codePart;
    } else {
      command = 'say';
      commandKnown = false;
      newSentenceRaw = codePart;
    }
  } else {
    commandRaw = codePart.slice(0, colonIndex);
    hadColon = true;
    newSentenceRaw = codePart.slice(colonIndex + 1);
    if (KNOWN_COMMAND_SET.has(commandRaw)) {
      command = commandRaw;
      commandKnown = true;
    } else {
      command = 'say';
      commandKnown = false;
      if (commandRaw !== 'say') {
        speaker = commandRaw;
      }
    }
  }

  const args = [];
  const argsIndex = newSentenceRaw.indexOf(' -');
  let contentRaw = newSentenceRaw;
  let argsRaw = '';
  if (argsIndex !== -1) {
    argsRaw = newSentenceRaw.slice(argsIndex);
    contentRaw = newSentenceRaw.slice(0, argsIndex);
    args.push(...parseArgs(argsRaw));
  }
  contentRaw = contentRaw.trim();

  return {
    ...base,
    command,
    commandRaw: commandRaw.trim(),
    rawCommandRaw: commandRaw,
    commandKnown,
    hadColon,
    speaker,
    content: contentRaw,
    args,
    rawCode: codePart,
    rawArgs: argsRaw,
  };
}

export function parseSceneText(rawText) {
  const text = String(rawText).replace(/^\uFEFF/, '');
  const processedLines = preprocessSceneText(text);
  const statements = processedLines.map((line, index) => parseSceneLine(line, index + 1));
  return { lines: processedLines, statements };
}

/**
 * 对齐 choose/index.tsx 中的 ChooseOption.parse
 * 格式：(显示条件)[启用条件]->文本:跳转目标
 */
export function parseChooseOption(optionRaw) {
  const option = optionRaw.trim();
  const arrowParts = option.split('->');
  const conditionPart = arrowParts.length > 1 ? arrowParts[0] : null;
  const mainPart = arrowParts.length > 1 ? arrowParts[1] : arrowParts[0];
  const mainNodes = splitUnescaped(mainPart, ':');
  const text = mainNodes[0] ?? '';
  const jump = mainNodes[1];
  let showCondition;
  let enableCondition;
  if (conditionPart !== null) {
    const showMatch = conditionPart.match(/\((.*)\)/);
    if (showMatch) showCondition = showMatch[1];
    const enableMatch = conditionPart.match(/\[(.*)\]/);
    if (enableMatch) enableCondition = enableMatch[1];
  }
  return {
    raw: option,
    text,
    jump,
    showCondition,
    enableCondition,
    conditionPart,
    arrowParts,
    mainNodes,
  };
}

export function parseChooseContent(content) {
  return splitUnescaped(content, '|').map((part) => parseChooseOption(part));
}

/** 去掉参数前后的引号字符串，供条件表达式变量分析使用 */
function stripQuotedStrings(input) {
  let out = '';
  let quote = null;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ' ';
      continue;
    }
    out += ch;
  }
  return out;
}

const EXPRESSION_KEYWORDS = new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity']);

/**
 * 从 when / choose 条件这类表达式中提取被读取的变量名。
 * 仅做静态启发式：跳过字符串、数字、函数调用名、$ 开头或带点的内部变量。
 */
export function extractExpressionVariables(expression) {
  if (!expression) return [];
  let cleaned = stripQuotedStrings(String(expression));
  cleaned = cleaned.replace(/\b\d+(?:\.\d+)?\b/g, ' ');
  const vars = [];
  const re = /[$A-Za-z_][$A-Za-z0-9_.]*/g;
  let match;
  while ((match = re.exec(cleaned)) !== null) {
    const token = match[0];
    const rest = cleaned.slice(re.lastIndex);
    if (/^\s*\(/.test(rest)) continue; // 函数调用
    if (token.startsWith('$')) continue;
    if (token.includes('.')) continue;
    if (EXPRESSION_KEYWORDS.has(token)) continue;
    vars.push(token);
  }
  return vars;
}

/** 提取未被转义的 {var} 变量插值引用 */
export function extractInterpolationVariables(text) {
  if (typeof text !== 'string') return [];
  const vars = [];
  const re = /(?<!\\)\{(.*?)\}/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    const name = match[1];
    // 只把形如 {变量名} 的花括号当作插值；
    // JSON 参数里的 {"position":...} 不是变量插值，避免误报。
    if (!name || name.startsWith('$') || name.includes('.')) continue;
    if (!/^[A-Za-z_$\u0080-\uFFFF][A-Za-z0-9_$\u0080-\uFFFF]*$/.test(name)) continue;
    vars.push(name);
  }
  return vars;
}

/** 基础括号配对检查，用于 -when 与 choose 条件 */
export function isBalancedExpression(expression) {
  const input = stripQuotedStrings(String(expression));
  const stack = [];
  const pairs = { '(': ')', '[': ']', '{': '}' };
  const closing = new Set([')', ']', '}']);
  for (const ch of input) {
    if (pairs[ch]) {
      stack.push(pairs[ch]);
    } else if (closing.has(ch)) {
      if (stack.pop() !== ch) return false;
    }
  }
  return stack.length === 0;
}
