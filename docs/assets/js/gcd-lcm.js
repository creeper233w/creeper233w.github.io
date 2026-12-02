/*
 * [INPUT]: 导入 gcd-core.js 与 motion.js，并读取 pages/HandMakeGcdLcm.html 中的计算器元素
 * [OUTPUT]: 输出校验提示、数字滚动、复制动作、步骤表及可打断的逐行呈现
 * [POS]: 计算器的 DOM 适配器；全部算术都在 gcd-core.js 中，动效降级判断在 motion.js
 * [PROTOCOL]: Update this header on change, then check AGENTS.md
 */

import { computeGcdLcm, formatNumber, parseInput } from './gcd-core.js';
import { prefersReducedMotion } from './motion.js';

var form = document.getElementById('gcd-form');

if (form) {
  var firstInput = document.getElementById('num1');
  var secondInput = document.getElementById('num2');
  var errorBox = document.getElementById('form-error');
  var gcdOutput = document.getElementById('gcd');
  var lcmOutput = document.getElementById('lcm');
  var resultNote = document.getElementById('result-note');
  var resultPanel = document.getElementById('result-panel');
  var resultActions = resultPanel.querySelector('.result-actions');
  var copyButton = document.getElementById('copy');
  var copyStatus = document.getElementById('copy-status');
  var stepsPanel = document.getElementById('steps-panel');
  var stepsNote = document.getElementById('steps-note');
  var stepsBody = document.getElementById('steps-body');
  var clearButton = document.getElementById('clear');
  var exampleButton = document.getElementById('example');
  var hasResult = false;
  var renderGeneration = 0;
  var reduceMotion = prefersReducedMotion();
  var STEP_DELAY_MAX = 120;
  var STEP_DELAY_MIN = 45;
  var STEP_DELAY_TOTAL = 900;

  function clearFeedback() {
    errorBox.textContent = '';
    firstInput.removeAttribute('aria-invalid');
    secondInput.removeAttribute('aria-invalid');
    copyStatus.textContent = '';
  }

  function showError(message, input, note) {
    resetResults(note || '输入有误，结果已清空。');
    clearFeedback();
    errorBox.textContent = message;
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  }

  function resetResults(message) {
    hasResult = false;
    renderGeneration += 1;
    resultPanel.classList.remove('is-revealing');
    gcdOutput.textContent = '-';
    lcmOutput.textContent = '-';
    resultNote.textContent = message;
    copyButton.disabled = true;
    copyStatus.textContent = '';
    stepsPanel.hidden = true;
    stepsBody.replaceChildren();
    stepsNote.textContent = '';
  }

  function readField(input, label) {
    var parsed = parseInput(input.value);

    if (parsed.ok) {
      return parsed;
    }

    var messages = {
      empty: '请填写' + label + '。',
      digits: label + '只能包含数字，不要小数点、逗号或符号。',
      range: label + '超出安全整数范围，请不超过 9,007,199,254,740,991。'
    };

    return { ok: false, message: messages[parsed.reason], input: input };
  }

  function renderSteps(result) {
    stepsBody.replaceChildren();
    var rowCount = result.steps.length + 1;
    var stagger = Math.max(STEP_DELAY_MIN, Math.min(STEP_DELAY_MAX, STEP_DELAY_TOTAL / rowCount));

    result.steps.forEach(function (step, index) {
      var row = document.createElement('tr');
      var factor = document.createElement('td');
      var left = document.createElement('td');
      var right = document.createElement('td');

      factor.className = 'factor';
      factor.textContent = formatNumber(step.factor);
      left.textContent = formatNumber(step.a);
      right.textContent = formatNumber(step.b);
      row.style.setProperty('--step-delay', (index * stagger) + 'ms');

      row.append(factor, left, right);
      stepsBody.append(row);

      if (reduceMotion) {
        row.classList.add('is-in');
      } else {
        requestAnimationFrame(function () {
          row.classList.add('is-in');
        });
      }
    });

    var restRow = document.createElement('tr');
    restRow.className = 'rest';
    var restLabel = document.createElement('td');
    var restLeft = document.createElement('td');
    var restRight = document.createElement('td');

    restLabel.textContent = '余下';
    restLeft.textContent = formatNumber(result.restA);
    restRight.textContent = formatNumber(result.restB);
    restRow.style.setProperty('--step-delay', ((rowCount - 1) * stagger) + 'ms');
    restRow.append(restLabel, restLeft, restRight);
    stepsBody.append(restRow);

    if (reduceMotion) {
      restRow.classList.add('is-in');
    } else {
      requestAnimationFrame(function () {
        restRow.classList.add('is-in');
      });
    }

    return { total: rowCount, stagger: stagger };
  }

  function revealReadings(timing) {
    var readings = resultPanel.querySelectorAll('.reading');
    var baseDelay = timing ? timing.total * timing.stagger + 160 : 80;

    resultPanel.classList.remove('is-revealing');
    void resultPanel.offsetWidth;

    readings.forEach(function (reading, index) {
      reading.style.animationDelay = (baseDelay + index * 90) + 'ms';
    });
    resultNote.style.animationDelay = (baseDelay + readings.length * 90 + 40) + 'ms';
    resultActions.style.animationDelay = (baseDelay + readings.length * 90 + 80) + 'ms';
    resultPanel.classList.add('is-revealing');
  }

  function buildNote(result, first, second) {
    var a = formatNumber(first);
    var b = formatNumber(second);

    if (result.kind === 'both-zero') {
      return '0 和 0：按本站约定，GCD 和 LCM 都记为 0。';
    }

    if (result.kind === 'zero') {
      var nonzero = first === 0 ? second : first;
      return '0 和 ' + formatNumber(nonzero) + '：最大公约数是 ' + formatNumber(nonzero) + '，最小公倍数是 0。';
    }

    if (result.kind === 'coprime') {
      return a + ' 和 ' + b + ' 互质，最大公约数是 1。';
    }

    if (result.kind === 'large') {
      return a + ' 和 ' + b + ' 的数字较大，质因数步骤省略；GCD 和 LCM 已直接算出。';
    }

    var factors = result.steps.map(function (step) {
      return formatNumber(step.factor);
    });

    return a + ' 和 ' + b + ' 的公共质因数是 ' + factors.join('、') + '。';
  }

  /*
   * 滚动计数。renderGeneration 让旧动画自己退出：
   * 结果被重置或重算时递增，仍在飞行中的 rAF 回调发现代数不符即停手，
   * 否则它会在「输入已改动」之后把旧结果写回来。
   */
  function rollNumber(output, target, generation) {
    if (reduceMotion) {
      output.textContent = formatNumber(target);
      return;
    }

    var start = performance.now();
    var duration = 220;

    function frame(now) {
      if (generation !== renderGeneration) {
        return;
      }

      var t = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      output.textContent = formatNumber(Math.round(target * eased));

      if (t < 1) {
        requestAnimationFrame(frame);
      }
    }

    output.textContent = formatNumber(0);
    requestAnimationFrame(frame);
  }

  function render(result, first, second) {
    hasResult = true;
    renderGeneration += 1;
    rollNumber(gcdOutput, result.gcd, renderGeneration);
    rollNumber(lcmOutput, result.lcm, renderGeneration);
    resultNote.textContent = buildNote(result, first, second);
    copyButton.disabled = false;
    copyStatus.textContent = '';

    var timing = null;
    if (result.steps.length > 0) {
      stepsPanel.hidden = false;
      stepsNote.textContent = '从最小的公共质因数开始，每次同时除以它，直到两数互质。';
      timing = renderSteps(result);
    } else {
      stepsPanel.hidden = true;
      stepsBody.replaceChildren();
      stepsNote.textContent = '';
    }

    revealReadings(timing);
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearFeedback();

    var first = readField(firstInput, '第一个数');
    if (!first.ok) {
      showError(first.message, first.input);
      return;
    }

    var second = readField(secondInput, '第二个数');
    if (!second.ok) {
      showError(second.message, second.input);
      return;
    }

    var result = computeGcdLcm(first.value, second.value);
    if (!result.ok) {
      showError('最小公倍数超出安全整数范围，换一组小一点的数。', null, '这组输入暂时算不了。');
      return;
    }

    render(result, first.value, second.value);
  });

  [firstInput, secondInput].forEach(function (input) {
    input.addEventListener('input', function () {
      clearFeedback();
      if (hasResult) {
        resetResults('输入已改动，按“计算”更新结果。');
      }
    });
  });

  clearButton.addEventListener('click', function () {
    form.reset();
    clearFeedback();
    resetResults('输入两个数，结果会显示在这里。');
    firstInput.focus();
  });

  exampleButton.addEventListener('click', function () {
    firstInput.value = '12';
    secondInput.value = '18';
    form.requestSubmit();
  });

  copyButton.addEventListener('click', function () {
    if (!hasResult) {
      return;
    }

    var text = 'GCD ' + gcdOutput.textContent + ' / LCM ' + lcmOutput.textContent;

    function markCopied(message) {
      copyStatus.textContent = message;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        markCopied('已复制。');
      }).catch(function () {
        fallbackCopy(text);
      });
      return;
    }

    fallbackCopy(text);

    function fallbackCopy(value) {
      var area = document.createElement('textarea');
      area.value = value;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();

      var copied = false;
      try {
        copied = document.execCommand('copy');
      } catch (error) {
        copied = false;
      }

      area.remove();
      markCopied(copied ? '已复制。' : '没有复制成功，请手动选中结果。');
    }
  });
}
