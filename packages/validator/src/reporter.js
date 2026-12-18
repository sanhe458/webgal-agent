/**
 * 把校验报告格式化为人类可读的文本。
 * @param {ReturnType<import('./validator.js').validateGame>} report
 * @param {{quiet?: boolean}} [options] quiet 为 true 时隐藏 warning 明细
 */
export function formatReport(report, options = {}) {
  const quiet = Boolean(options.quiet);
  const lines = [];
  lines.push('WebGAL 剧本验证（静态检查）');
  lines.push('');

  const issues = quiet ? report.issues.filter((issue) => issue.severity === 'error') : report.issues;
  if (issues.length === 0) {
    if (report.issues.length > 0 && quiet) {
      lines.push('（--quiet 已隐藏 warning 明细）');
      lines.push('');
    }
  } else {
    for (const issue of issues) {
      const label = issue.severity === 'error' ? 'ERROR' : 'WARN ';
      lines.push(`${label} ${issue.file}:${issue.line} [${issue.code}] ${issue.message}`);
      if (issue.hint) {
        lines.push(`      提示: ${issue.hint}`);
      }
    }
    lines.push('');
  }

  const { errors, warnings, scenes, sentences } = report.summary;
  lines.push(`汇总: ${scenes} 个场景 / ${sentences} 条语句；${errors} error(s), ${warnings} warning(s)`);
  if (report.valid) {
    lines.push('结果: PASS');
  } else {
    lines.push('结果: FAIL（存在 error，修复后请重新运行验证）');
  }
  return lines.join('\n');
}
