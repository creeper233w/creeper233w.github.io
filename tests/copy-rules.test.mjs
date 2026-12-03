/*
 * [INPUT]: 读取 docs/ 下全部 HTML 与 YAML 源文件
 * [OUTPUT]: 输出文案规则用例：断言页面不含对实现方式的描述
 * [POS]: 仓库纪律测试；与计算核心测试并列，由 npm test 统一运行
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import test from 'node:test';

var BANNED = ['免登录', '无后端', '纯静态', '不需要登录', '安全整数'];
var files = globSync('docs/**/*.{html,yml}', {
  exclude: function (path) {
    return path.includes('_site') || path.includes('superpowers');
  }
});

test('文案规则扫描到源文件', function () {
  assert.ok(files.length > 0, '没有找到任何 docs/ 源文件');
});

// 必须逐个绑定：用 var 时所有测试闭包共享同一个变量，执行时都读最后一个文件。
for (var file of files) {
  test(file + ' 不包含对实现方式的断言', checkFile.bind(null, file));
}

function checkFile(path) {
  var text = readFileSync(path, 'utf8');
  for (var phrase of BANNED) {
    assert.ok(!text.includes(phrase), path + ' 含禁用短语「' + phrase + '」');
  }
}
