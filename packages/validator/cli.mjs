#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatReport, validateGame, ValidatorError } from './src/index.js';

const REPO_ROOT = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DEFAULT_GAME_DIR = path.join(REPO_ROOT, 'packages', 'webgal', 'public', 'game');

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const HELP_TEXT = `WebGAL 剧本验证器

用法:
  node packages/validator/cli.mjs [gameDir] [选项]
  npm run validate -- [gameDir] [选项]

参数:
  gameDir               游戏根目录（包含 scene/ 与 config.txt）。默认:
                        packages/webgal/public/game

选项:
  --json                以 JSON 格式输出完整报告（stdout 只有 JSON）
  --pretty              以文本格式输出报告（默认）
  --quiet               文本报告不显示 warning 明细（不影响退出码）
  --game <dir>          用选项形式指定游戏目录
  -h, --help            显示本帮助
  -v, --version         显示版本号

退出码:
  0  没有 error（允许存在 warning）
  1  存在 error，验证失败
  2  用法错误或 IO 错误（目录不存在、不可读等）

示例:
  npm run validate
  node packages/validator/cli.mjs packages/webgal/public/game --json
  node packages/validator/cli.mjs ./my-game --quiet
`;

function usageError(message) {
  process.stderr.write(`用法错误: ${message}\n`);
  process.stderr.write('运行 node packages/validator/cli.mjs --help 查看帮助\n');
  process.exit(2);
}

function parseArgv(argv) {
  let gameDir = null;
  let json = false;
  let quiet = false;
  let help = false;
  let version = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--pretty') {
      json = false;
    } else if (arg === '--quiet') {
      quiet = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--version' || arg === '-v') {
      version = true;
    } else if (arg === '--game') {
      const next = argv[++i];
      if (next === undefined) usageError('--game 需要一个目录参数');
      if (gameDir !== null) usageError('只能指定一个游戏目录');
      gameDir = next;
    } else if (arg.startsWith('--game=')) {
      if (gameDir !== null) usageError('只能指定一个游戏目录');
      const value = arg.slice('--game='.length);
      if (value === '') usageError('--game= 需要一个目录参数');
      gameDir = value;
    } else if (arg.startsWith('-')) {
      usageError(`未知选项 ${arg}`);
    } else {
      if (gameDir !== null) usageError('只能指定一个游戏目录');
      gameDir = arg;
    }
  }
  return { gameDir, json, quiet, help, version };
}

function main() {
  const options = parseArgv(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(HELP_TEXT);
    process.exit(0);
  }
  if (options.version) {
    process.stdout.write(`${readVersion()}\n`);
    process.exit(0);
  }
  const target = options.gameDir ? path.resolve(options.gameDir) : DEFAULT_GAME_DIR;
  let report;
  try {
    report = validateGame(target);
  } catch (error) {
    if (error instanceof ValidatorError) {
      process.stderr.write(`验证无法开始: ${error.message}\n`);
    } else {
      process.stderr.write(`验证器内部错误: ${error && error.stack ? error.stack : error}\n`);
    }
    process.exit(2);
  }
  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(report, { quiet: options.quiet })}\n`);
  }
  process.exit(report.valid ? 0 : 1);
}

main();
