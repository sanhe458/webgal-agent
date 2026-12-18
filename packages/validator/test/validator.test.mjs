import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatReport, validateGame, validateScene } from '../src/index.js';

const CLI = fileURLToPath(new URL('../cli.mjs', import.meta.url));

function makeGame(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'webgal-validator-'));
  const defaultFiles = {
    'config.txt': 'Game_name:测试游戏;\nGame_key:test-key;\n',
    'scene/start.txt': 'changeBg:bg.png -next;\nlabel:start;\nsay:你好;\n',
    'background/bg.png': '',
  };
  const merged = { ...defaultFiles, ...files };
  for (const [rel, content] of Object.entries(merged)) {
    if (content === null) continue;
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return dir;
}

function codes(report) {
  return report.issues.map((issue) => issue.code);
}

function findIssue(report, code) {
  return report.issues.find((issue) => issue.code === code);
}

test('合法的最小游戏通过验证', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'changeBg:bg.png -next;',
      'setVar:score=0;',
      'label:again;',
      'changeFigure:hero.png -left -next;',
      'say:Hello -vocal=voice.wav;',
      'choose:继续:next.txt|重来:again;',
      'jumpLabel:again -when=score<1;',
    ].join('\n'),
    'scene/next.txt': 'end;\n',
    'figure/hero.png': '',
    'vocal/voice.wav': '',
  });
  const report = validateGame(dir);
  assert.equal(report.valid, true);
  assert.equal(report.summary.errors, 0);
  assert.equal(report.summary.warnings, 0);
  assert.equal(report.summary.scenes, 2);
  assert.equal(report.summary.sentences, 8);
  assert.deepEqual(report.issues, []);
  assert.match(formatReport(report), /结果: PASS/);
});

test('未知命令与拼写建议', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'changeBgg:bg.png;',
      'playvideo:movie.mp4;',
      'ChangeBg:bg.png;',
      'END:;',
      'narrator:旁白;',
      'alice:hello;',
    ].join('\n'),
  });
  const report = validateGame(dir);
  const unknown = report.issues.filter((issue) => issue.code === 'UNKNOWN_COMMAND');
  assert.equal(unknown.length, 4);
  const changeBgg = unknown.find((issue) => issue.command === 'changeBgg');
  assert.equal(changeBgg.severity, 'error');
  assert.match(changeBgg.hint, /changeBg/);
  const playvideo = unknown.find((issue) => issue.command === 'playvideo');
  assert.equal(playvideo.severity, 'error');
  assert.match(playvideo.hint, /playVideo/);
  const changeBgCase = unknown.find((issue) => issue.command === 'ChangeBg');
  assert.equal(changeBgCase.severity, 'error');
  assert.match(changeBgCase.hint, /changeBg/);
  const endCase = unknown.find((issue) => issue.command === 'END');
  assert.equal(endCase.severity, 'error');
  assert.match(endCase.hint, /"end"/);
  assert.equal(unknown.some((issue) => issue.command === 'narrator'), false);
  assert.equal(unknown.some((issue) => issue.command === 'alice'), false);
});

test('命令空白与缺少冒号提示', () => {
  const dir = makeGame({
    'scene/start.txt': ['changeBg :bg.png;', 'changeFigure hero.png -left;'].join('\n'),
  });
  const report = validateGame(dir);
  assert.equal(findIssue(report, 'COMMAND_WHITESPACE').severity, 'error');
  const missingColon = findIssue(report, 'MISSING_COLON');
  assert.equal(missingColon.severity, 'warning');
  assert.equal(missingColon.line, 2);
  assert.match(missingColon.hint, /changeFigure:/);
});

test('资源存在性检查、远程地址和动态插值', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'changeBg:missing.png;',
      'changeBg:https://example.com/remote.png;',
      'setVar:bgName=bg.png;',
      'changeBg:{bgName};',
      'changeFigure:none;',
      'say:line -vocal=missing.wav;',
      'changeFigure:hero.png -mouthOpen=missing-mouth.png;',
      'unlockCg:none -name=none;',
    ].join('\n'),
    'figure/hero.png': '',
  });
  const report = validateGame(dir);
  const missing = report.issues.filter((issue) => issue.code === 'MISSING_RESOURCE');
  assert.equal(missing.length, 4);
  assert.ok(missing.some((issue) => issue.message.includes('background/missing.png')));
  assert.ok(missing.some((issue) => issue.message.includes('vocal/missing.wav')));
  assert.ok(missing.some((issue) => issue.message.includes('figure/missing-mouth.png')));
  assert.ok(missing.some((issue) => issue.message.includes('background/none')));
  assert.equal(missing.every((issue) => issue.severity === 'error'), true);
  assert.equal(findIssue(report, 'UNDEFINED_VARIABLE'), undefined);
});

test('场景、标签与 choose 跳转引用', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'changeScene:missing.txt;',
      'changeScene:no-extension;',
      'callScene:child.txt;',
      'jumpLabel:nowhere;',
      'label:dup;',
      'label:dup;',
      'choose:去场景:target.txt|去标签:dup|坏标签:not-there;',
    ].join('\n'),
    'scene/child.txt': 'end;\n',
    'scene/target.txt': 'end;\n',
  });
  const report = validateGame(dir);
  const missingScene = report.issues.filter((issue) => issue.code === 'MISSING_SCENE');
  assert.equal(missingScene.length, 1);
  assert.match(missingScene[0].message, /scene\/missing\.txt/);
  assert.equal(findIssue(report, 'INVALID_SCENE_TARGET').line, 2);
  const missingLabel = report.issues.filter((issue) => issue.code === 'MISSING_LABEL');
  assert.equal(missingLabel.length, 2);
  assert.ok(missingLabel.some((issue) => issue.message.includes('nowhere')));
  assert.ok(missingLabel.some((issue) => issue.message.includes('not-there')));
  const duplicate = findIssue(report, 'DUPLICATE_LABEL');
  assert.equal(duplicate.line, 6);
  assert.match(duplicate.hint, /第 5 行/);
});

test('choose 选项与条件语法', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'setVar:flag=true;',
      'choose:(flag==true)[flag]->A:start|B:start;',
      'choose:(flag==true->A:start;',
      'choose:没有目标;',
      'choose:甲:start -defaultChoose=9;',
      'choose:甲->A:start;',
      'choose:甲:start->A:start->B:start;',
      'choose::start;',
    ].join('\n'),
  });
  const report = validateGame(dir);
  const condErrors = report.issues.filter(
    (issue) => issue.code === 'CHOOSE_CONDITION_SYNTAX' && issue.severity === 'error',
  );
  assert.ok(condErrors.length >= 1);
  assert.equal(
    report.issues.some(
      (issue) => issue.code === 'CHOOSE_CONDITION_SYNTAX' && issue.severity === 'warning',
    ),
    true,
  );
  const missingJump = report.issues.filter((issue) => issue.code === 'CHOOSE_OPTION_SYNTAX');
  assert.equal(missingJump.length, 1);
  assert.equal(missingJump[0].severity, 'warning');
  assert.equal(findIssue(report, 'CHOOSE_INVALID_DEFAULT').severity, 'warning');
  assert.equal(report.issues.some((issue) => issue.code === 'CHOOSE_EMPTY_TEXT'), true);
  assert.equal(report.issues.some((issue) => issue.code === 'CHOOSE_CONDITION_SYNTAX' && issue.message.includes('多个 "->"')), true);
});

test('setVar 语法、作用域与未定义变量', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'setVar:noEqual;',
      'setVar:=1;',
      'setVar:ok=1 -global -local;',
      'setVar:中文变量=2;',
      'say:{missing} -when=ghost>0;',
      'choose:(unknownFlag==true)->A:start;',
      'setVar:local=3;',
      'callScene:child.txt -arg=1;',
    ].join('\n'),
    'scene/child.txt': 'say:{arg};\n',
  });
  const report = validateGame(dir);
  assert.equal(report.issues.filter((issue) => issue.code === 'SETVAR_SYNTAX').length, 2);
  assert.equal(findIssue(report, 'SETVAR_SCOPE_CONFLICT').severity, 'warning');
  assert.equal(report.issues.filter((issue) => issue.code === 'INVALID_VAR_NAME').length, 1);
  const undefinedVars = report.issues.filter((issue) => issue.code === 'UNDEFINED_VARIABLE');
  assert.deepEqual(undefinedVars.map((issue) => issue.message.match(/变量 "([^"]+)"/)[1]).sort(), [
    'ghost',
    'missing',
    'unknownFlag',
  ]);
});

test('多行续写保留原始行号并检查参数', () => {
  const dir = makeGame({
    'scene/start.txt': [
      'changeFigure:hero.png -left',
      '  -next',
      '  -id=hero;',
      'say:多行对话',
      '  -vocal=missing.wav;',
    ].join('\n'),
    'figure/hero.png': '',
  });
  const report = validateGame(dir);
  const missing = findIssue(report, 'MISSING_RESOURCE');
  assert.ok(missing);
  assert.equal(missing.line, 4);
  assert.equal(report.summary.sentences, 2);
});

test('注释、转义分号与连续对话不产生误报', () => {
  const dir = makeGame({
    'scene/start.txt': [
      '; 整行注释',
      'say:分号\\;不是注释; 这是行内注释',
      '连续对话没有冒号;',
      ':无名旁白;',
      'WebGAL:普通对话;',
    ].join('\n'),
  });
  const report = validateGame(dir);
  assert.equal(report.valid, true);
  assert.equal(report.summary.errors, 0);
  assert.equal(report.summary.warnings, 0);
  assert.equal(report.summary.sentences, 4);
});

test('config.txt 与动画表检查', () => {
  const dir = makeGame({
    'config.txt': [
      'Game_name:测试;',
      'Game_name:重复;',
      'Title_img:missing-title.png;',
      'Title_bgm:;',
      'Game_Logo:logo1.png|logo2.png;',
      '坏行没有冒号;',
    ].join('\n'),
    'animation/animationTable.json': '["shake","broken"]',
    'animation/shake.json': '{}',
    'scene/start.txt': 'setAnimation:shake -next;\nsetAnimation:nope -next;\nchangeBg:bg.png -enter=nope -next;\n',
  });
  const report = validateGame(dir);
  const missingResources = report.issues.filter((issue) => issue.code === 'MISSING_RESOURCE');
  assert.equal(missingResources.length, 3);
  assert.ok(missingResources.some((issue) => issue.message.includes('background/missing-title.png')));
  assert.ok(missingResources.some((issue) => issue.message.includes('background/logo1.png')));
  assert.ok(missingResources.some((issue) => issue.message.includes('background/logo2.png')));
  assert.equal(findIssue(report, 'CONFIG_DUPLICATE_KEY').line, 2);
  assert.equal(findIssue(report, 'CONFIG_MISSING_ARG').command, 'Title_bgm');
  assert.equal(findIssue(report, 'CONFIG_LINE_WITHOUT_COMMAND').line, 6);
  assert.equal(findIssue(report, 'MISSING_ANIMATION_FILE').message.includes('broken'), true);
  const animWarnings = report.issues.filter((issue) => issue.code === 'ANIMATION_NOT_FOUND');
  assert.equal(animWarnings.length, 2);
  assert.equal(animWarnings.every((issue) => issue.severity === 'warning'), true);
});

test('缺少 start.txt / 场景目录与非法 JSON', () => {
  const dir = makeGame({
    'scene/start.txt': null,
    'scene/other.txt': 'end;\n',
    'flowchart.json': '{bad json',
    'config.txt': null,
  });
  const report = validateGame(dir);
  assert.equal(report.valid, false);
  assert.ok(findIssue(report, 'START_SCENE_MISSING'));
  assert.ok(findIssue(report, 'CONFIG_MISSING'));
  assert.ok(findIssue(report, 'INVALID_JSON'));

  const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'webgal-validator-empty-'));
  const emptyReport = validateGame(emptyDir);
  assert.ok(findIssue(emptyReport, 'NO_SCENES'));
  assert.ok(findIssue(emptyReport, 'START_SCENE_MISSING'));
});

test('validateScene 单场景 API 与格式化报告', () => {
  const raw = 'changeBg:bg.png -next;\nlabel:a;\njumpLabel:b;\n';
  const standalone = validateScene(raw, { file: 'scene/start.txt' });
  assert.equal(standalone.valid, false);
  assert.equal(standalone.summary.scenes, 1);
  assert.equal(findIssue(standalone, 'MISSING_LABEL').line, 3);
  // 不提供 gameDir 时不检查资源文件是否存在
  assert.equal(findIssue(standalone, 'MISSING_RESOURCE'), undefined);

  const dir = makeGame({});
  const withGame = validateScene('changeBg:missing.png;\n', { file: 'scene/start.txt', gameDir: dir });
  assert.ok(findIssue(withGame, 'MISSING_RESOURCE'));
  const text = formatReport(withGame, { quiet: true });
  assert.match(text, /ERROR scene\/start\.txt:1 \[MISSING_RESOURCE\]/);
});

test('CLI 退出码、JSON 与 --quiet 输出', () => {
  const validDir = makeGame({});
  const ok = spawnSync(process.execPath, [CLI, validDir], { encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /结果: PASS/);

  const badDir = makeGame({ 'scene/start.txt': 'changeBg:missing.png;\n' });
  const fail = spawnSync(process.execPath, [CLI, badDir, '--json'], { encoding: 'utf8' });
  assert.equal(fail.status, 1);
  const json = JSON.parse(fail.stdout);
  assert.equal(json.valid, false);
  assert.equal(json.summary.errors, 1);
  assert.equal(json.issues[0].code, 'MISSING_RESOURCE');
  assert.equal(json.issues[0].file, 'scene/start.txt');
  assert.equal(json.issues[0].line, 1);

  const warnDir = makeGame({
    'scene/start.txt': 'setVar:x=1;\nsay:{unknown};\n',
  });
  const quiet = spawnSync(process.execPath, [CLI, warnDir, '--quiet'], { encoding: 'utf8' });
  assert.equal(quiet.status, 0);
  assert.doesNotMatch(quiet.stdout, /WARN/);
  assert.match(quiet.stdout, /1 warning\(s\)/);

  const missing = spawnSync(process.execPath, [CLI, path.join(validDir, 'nope')], { encoding: 'utf8' });
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /游戏目录不存在/);

  const help = spawnSync(process.execPath, [CLI, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /退出码/);
});
