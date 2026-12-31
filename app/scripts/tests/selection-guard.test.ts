/**
 * حارس: الأزرار والواجهة ما بتتحددش كنص، والخانات والمحرر بيتحددوا.
 *
 * المشكلة اللي الحارس ده بيحمي منها: لمسة بطيئة على زرار بقت تحدد نص الزرار
 * وتفتح منيو Copy/Share بدل ما تنفّذ الأمر — على تليفون حقيقي ده بيحصل أكتر.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// التعليقات بتتشال قبل التحليل، وإلا بتلزق في قايمة المحدِّدات وتبوّظ المطابقة.
const css = readFileSync(path.resolve('src/index.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** كل بلوكات CSS: (المحدِّدات، الجسم). */
function blocks(): Array<{ selectors: string; body: string }> {
  const found: Array<{ selectors: string; body: string }> = [];
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(css))) {
    found.push({ selectors: match[1].trim(), body: match[2] });
  }
  return found;
}

function blockWith(selector: string, declaration: RegExp): boolean {
  return blocks().some((block) => {
    const hasSelector = block.selectors
      .split(',')
      .map((part) => part.trim())
      .some((part) => part === selector);
    return hasSelector && declaration.test(block.body);
  });
}

const all = blocks();

// 1) الواجهة: ممنوع تحديد.
for (const selector of ['button', "[role='button']", 'nav', 'header', '.app-chrome']) {
  assert.ok(
    blockWith(selector, /-webkit-user-select:\s*none/) && blockWith(selector, /(^|[^-])user-select:\s*none/),
    `${selector}: لازم user-select: none مع البادئة`
  );
}

// 2) الخانات والمحرر: التحديد لازم يفضل شغال.
for (const selector of ['input', 'textarea', "[contenteditable='true']", '.selectable']) {
  assert.ok(
    blockWith(selector, /(^|[^-])user-select:\s*text/),
    `${selector}: لازم يفضل يقبل التحديد`
  );
}

// 3) ممنوع قاعدة عامة تمنع التحديد في التطبيق كله.
assert.ok(
  !all.some((block) => block.selectors === '*' && /user-select:\s*none/.test(block.body)),
  'ممنوع * { user-select: none } — ده بيمنع تحديد النصوص كلها'
);

console.log('selection guard: 3/3 — الأزرار مش نص، والخانات بتتحدد');
console.log('SELECTION_GUARD_OK');
