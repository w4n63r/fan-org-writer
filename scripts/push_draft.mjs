#!/usr/bin/env node
import fs from 'node:fs';
import { checkDraftImages } from './image_probe.mjs';

const ALLOWED_TYPES = new Set([
  'heading', 'paragraph', 'quote', 'timeline', 'aside', 'image', 'gallery', 'divider',
]);
const SPECIAL_CARD_TYPES = new Set(['timeline', 'aside']);
const WATERMARKED_HOSTS = [
  'gettyimages.', 'alamy.', 'shutterstock.', 'istockphoto.', 'dreamstime.', '123rf.',
  'depositphotos.', 'visualchina.', 'vcg.com', 'quanjing.com', 'veer.com', 'agefotostock.',
  'imago-images.', 'rexfeatures.', 'corbisimages.',
];
const BANNED_HEADINGS = new Set([
  '简介', '组织简介', '起源', '起源与发展', '发展历程', '文化', '文化特色', '看台文化',
  '组织架构', '组织运作模式', '标志性事件', '争议', '争议与冲突', '影响', '影响力', '结语', '结尾', '总结',
]);
const SOURCE_LEAKS = [
  /维基百科(?:列出|配图|显示|记述)/u,
  /按.{1,18}词条的?记述/u,
  /(?:英文|外文|中文)资料(?:另有说法|显示|称|记载)/u,
  /这里只写.{1,20}不写成定论/u,
  /[（(]\s*(?:维基百科配图|图源网络|图片来源)/u,
];
const AI_CLICHES = [
  '精神图腾', '精神内核', '浓墨重彩', '绿茵长河', '总而言之', '综上所述', '毋庸置疑',
  '书写传奇', '书写了属于', '不可磨灭的印记', '令人动容', '不仅.+更是', '质的飞跃', '深远的历史意义',
];
const FUZZY_ATTRIBUTION = [
  /多方(?:研究|资料|来源)表明/u,
  /(?:许多|不少|很多)(?:球迷|人|学者)(?:认为|表示|指出)/u,
  /(?:外界|人们)普遍认为/u,
  /专家指出/u,
];
const CONTRAST_TICS = /(?:不是.{1,18}而是|与其说.{1,18}不如说|看似.{1,16}实则)/gu;
const PREACHY_ENDINGS = /(?:这正是.{1,18}(?:底色|缩影|写照|魅力)|历史的车轮|在绿茵场上继续)/u;
const JAPANESE_CALQUES = [
  /球迷有志/u,
  /赞否两论/u,
  /(?:无|的|高喊)\s*chant\b/iu,
];

function measureCjkWidth(text = '') {
  let u = 0;
  for (const ch of String(text || '').trim()) u += /[\u0000-\u00ff]/.test(ch) ? 0.55 : 1;
  return Math.round(u * 10) / 10;
}

function isWatermarked(url = '') {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return WATERMARKED_HOSTS.some((bad) => h === bad || h.endsWith(`.${bad}`) || h.includes(bad));
  } catch { return false; }
}

function validateDraft(doc) {
  const errors = [];
  const warnings = [];
  if (!doc || typeof doc !== 'object') return { errors: ['JSON 根节点必须是对象'], warnings, stats: {} };

  const name = String(doc.name || '').trim();
  const enName = String(doc.enName || '').trim();
  const title = String(doc.articleTitle || '').trim();
  if (!name && !enName) errors.push('缺少 name / enName');
  if (!title) warnings.push('缺少 articleTitle（建议：球队+组织 —— 4~9字定性语）');
  else {
    const w = measureCjkWidth(title);
    if (w > 24) warnings.push(`articleTitle 等效宽度 ${w} > 24，详情页可能单行截断`);
    if (!/[—–：:-]/.test(title)) warnings.push('articleTitle 建议包含 ` —— ` 以适配小程序双行卡片拆分');
  }
  if (doc.coverUrl && isWatermarked(doc.coverUrl)) errors.push(`coverUrl 命中水印图库域名: ${doc.coverUrl}`);

  const blocks = Array.isArray(doc.contentBlocks) ? doc.contentBlocks : [];
  if (!blocks.length) errors.push('contentBlocks 不能为空');

  let textChars = 0;
  let imageCount = 0;
  let placeholderCount = 0;
  let headingCount = 0;
  let boldCount = 0;
  let contrastTicCount = 0;
  let notableCount = 0;
  const cardCounts = { timeline: 0, aside: 0, pull: 0 };
  let prevWasSpecial = false;
  const coverKey = String(doc.coverUrl || doc.coverPath || '').trim();
  const seenMedia = new Set();
  let cornerQuoteCount = 0;
  let chapterParas = 0;
  let currentChapter = '开篇';
  const overloadedChapters = [];
  let consecutiveImages = 0;

  blocks.forEach((b, i) => {
    const idx = `#${i + 1}`;
    if (!b || !ALLOWED_TYPES.has(b.type)) {
      errors.push(`${idx} 不支持的块类型 "${b?.type}"`);
      return;
    }
    const isSpecial = SPECIAL_CARD_TYPES.has(b.type) || (b.type === 'quote' && b.variant === 'pull');
    if (isSpecial && prevWasSpecial) {
      warnings.push(`${idx} 与上一块连续出现特殊视觉卡片，建议中间至少穿插 1 段正文防止卡片摞卡片`);
    }
    prevWasSpecial = isSpecial;

    const txt = String(b.text || '').trim();
    const cap = String(b.caption || '').trim();
    if (b.type === 'heading' && b.level !== 3) {
      if (chapterParas > 10) overloadedChapters.push(`「${currentChapter}」(${chapterParas}段)`);
      currentChapter = txt || idx;
      chapterParas = 0;
    }
    if (b.type === 'paragraph') chapterParas++;
    if (b.type === 'timeline') {
      cardCounts.timeline++;
      if (!Array.isArray(b.items) || b.items.length < 2) errors.push(`${idx} timeline 至少需要 2 个时间节点`);
      if (b.title && /(?:[二三四五六七八九十百]|\d+)十年/u.test(String(b.title))) {
        warnings.push(`${idx} 时间轴标题「${b.title}」疑似全篇复读年表；仅在替代复杂单一多年事件文字墙时保留，否则建议删除`);
      }
    }
    if (b.type === 'aside') {
      cardCounts.aside++;
      if (!txt) errors.push(`${idx} aside 背景注缺少 text`);
    }
    if (b.type === 'quote' && b.variant === 'pull') cardCounts.pull++;
    if (b.type === 'heading') {
      headingCount++;
      if (BANNED_HEADINGS.has(txt)) errors.push(`${idx} 禁用机械百科小标题「${txt}」`);
    }
    if (b.type === 'paragraph') {
      textChars += txt.length;
      if (txt.length > 210) warnings.push(`${idx} 段落偏长（${txt.length} 字，建议 <= 175 字）`);
      boldCount += (txt.match(/\*\*[^*]+\*\*/g) || []).length;
    }
    if (b.type === 'quote' && txt.includes('【待补配图】')) placeholderCount++;
    if (b.type === 'image') {
      imageCount++;
      consecutiveImages++;
      if (consecutiveImages === 3) {
        warnings.push(`${idx} 连续出现 3 张及以上单图，建议把强关联的两张合并进 gallery 双图画廊或中间穿插正文`);
      }
      const mKey = String(b.url || b.relPath || '').trim();
      if (b.url && isWatermarked(b.url)) errors.push(`${idx} 图片命中水印图库域名: ${b.url}`);
      if (mKey && coverKey && mKey === coverKey) errors.push(`${idx} 正文配图与封面 Logo 重复，封面必须用纯徽标或留空`);
      if (mKey) {
        if (seenMedia.has(mKey)) errors.push(`${idx} 正文出现重复图片: ${mKey}`);
        seenMedia.add(mKey);
      }
    } else {
      consecutiveImages = 0;
    }
    if (b.type === 'gallery' && Array.isArray(b.images)) {
      imageCount += b.images.length;
      for (const im of b.images) {
        const mKey = String(im?.url || im?.relPath || '').trim();
        if (im?.url && isWatermarked(im.url)) errors.push(`${idx} 画廊图命中水印域名: ${im.url}`);
        if (mKey && coverKey && mKey === coverKey) errors.push(`${idx} 画廊图与封面 Logo 重复`);
        if (mKey) {
          if (seenMedia.has(mKey)) errors.push(`${idx} 画廊出现重复图片: ${mKey}`);
          seenMedia.add(mKey);
        }
      }
    }
    for (const checkStr of [txt, cap].filter(Boolean)) {
      cornerQuoteCount += (checkStr.match(/[「」]/g) || []).length;
      const hitLeaks = new Set();
      for (const re of SOURCE_LEAKS) {
        const m = checkStr.match(re);
        if (m && !hitLeaks.has(m[0])) {
          hitLeaks.add(m[0]);
          errors.push(`${idx} 泄露资料源口癖: "${m[0]}"`);
        }
      }
      for (const kw of AI_CLICHES) {
        const m = checkStr.match(new RegExp(kw, 'u'));
        if (m) warnings.push(`${idx} 疑似 AI 套话（${kw}）: "${m[0].slice(0, 36)}"`);
      }
      for (const re of FUZZY_ATTRIBUTION) {
        const m = checkStr.match(re);
        if (m) warnings.push(`${idx} 模糊归因（建议写具体媒体/人物或删除）: "${m[0]}"`);
      }
      const pm = checkStr.match(PREACHY_ENDINGS);
      if (pm) warnings.push(`${idx} 疑似段尾金句点题癖: "${pm[0]}"`);
      for (const re of JAPANESE_CALQUES) {
        const jm = checkStr.match(re);
        if (jm) warnings.push(`${idx} 疑似外语直译/混夹词（请改地道简体中文）: "${jm[0]}"`);
      }
      contrastTicCount += (checkStr.match(CONTRAST_TICS) || []).length;
      notableCount += (checkStr.match(/值得注意的是/gu) || []).length;
    }
  });

  if (headingCount > 0 && chapterParas > 10) overloadedChapters.push(`「${currentChapter}」(${chapterParas}段)`);
  if (headingCount > 0 && overloadedChapters.length) warnings.push(`单章正文段数过多，易成大杂烩：${overloadedChapters.join('、')}（建议单章 <= 10 段）`);
  if (cornerQuoteCount > 0) warnings.push(`检测到 ${cornerQuoteCount} 个直角引号「」，全站规范请统一改为中文弯引号“”`);
  if (blocks.length >= 24 && imageCount + placeholderCount < 5) warnings.push(`长文配图偏少（图+占位共 ${imageCount + placeholderCount} 处，建议为关键事件定向补齐至 5~9 处）`);
  if (contrastTicCount >= 2) warnings.push(`伪对立句式偏密（共 ${contrastTicCount} 处“不是…而是/与其说…不如说/看似…实则”，建议全篇 <= 1 处）`);
  if (notableCount >= 2) warnings.push(`高频出现「值得注意的是」（${notableCount} 处，建议删除多余过渡）`);

  if (blocks.length < 14) warnings.push(`总块数偏少（${blocks.length} 块，推荐 24~44 块）`);
  if (blocks.length > 50) warnings.push(`总块数偏多（${blocks.length} 块，推荐 24~44 块防维基堆砌）`);
  if (headingCount > 4) warnings.push(`章节标题偏多（${headingCount} 个，建议 0~4 个叙事幕）`);
  if (cardCounts.timeline > 1) warnings.push(`时间轴偏多（${cardCounts.timeline} 个，全篇最多 1 个）`);
  if (cardCounts.aside > 2) warnings.push(`背景注卡片偏多（${cardCounts.aside} 个，建议 <= 2 个）`);
  if (cardCounts.pull > 2) warnings.push(`看台宣言大引语偏多（${cardCounts.pull} 个，建议 0~2 个）`);
  if (boldCount > 6) warnings.push(`加粗偏密（${boldCount} 处，建议 <= 5 处保持阅读克制）`);
  if (!Array.isArray(doc.sources) || !doc.sources.length) warnings.push('未附带 sources 事实出处 URL 列表');

  return { errors, warnings, stats: { blocks: blocks.length, textChars, imageCount, placeholderCount, headingCount, cards: cardCounts, headlineWidth: measureCjkWidth(title) } };
}

function getEnvConfig() {
  const base = (process.env.FAN_ORG_API_BASE || '').replace(/\/+$/, '');
  const token = (process.env.FAN_ORG_WEBHOOK_TOKEN || '').trim();
  if (!base || !token) {
    console.error('缺少环境变量 FAN_ORG_API_BASE 或 FAN_ORG_WEBHOOK_TOKEN');
    process.exit(2);
  }
  return { base, token };
}

async function cmdList(query = '') {
  const { base, token } = getEnvConfig();
  const url = `${base}/api/fan-orgs/webhook/list${query ? `?q=${encodeURIComponent(query)}` : ''}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const json = await res.json();
  if (!res.ok) { console.error('请求失败:', res.status, json?.message || json); process.exit(1); }
  const items = json?.data?.items || [];
  console.log(`共 ${items.length} 条记录：`);
  for (const it of items) {
    console.log(`- #${it.id} [${it.isVisible ? '已上线' : '草稿'}] ${it.name}${it.enName ? ` (${it.enName})` : ''} | ${it.teamName || '-'} | ${it.blockCount}块 | ${it.articleTitle || '-'}`);
  }
}

async function runValidation(doc, checkImages = false) {
  const report = validateDraft(doc);
  if (checkImages) {
    const imgRes = await checkDraftImages(doc);
    report.stats.probedImages = imgRes.total;
    report.stats.failedProbeImages = imgRes.failed.length;
    for (const f of imgRes.failed) {
      report.errors.push(`图片实测失败 ${f.slot} (${f.reason}): ${f.url}`);
    }
    const coverProbe = imgRes.results.find((r) => r.ok && r.slot === 'coverUrl(Logo)' && r.width > 0 && r.height > 0);
    if (coverProbe && coverProbe.width / coverProbe.height > 1.65) {
      report.warnings.push(`coverUrl 实测为宽幅横图 (${coverProbe.width}x${coverProbe.height})，疑似现场照而非纯徽标 Logo，请换纯徽标或留空`);
    }
  }
  return report;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

async function cmdPush(file, args) {
  const doc = readJson(file);
  const report = await runValidation(doc, args.includes('--check-images'));
  printReport(report);
  if (report.errors.length && !args.includes('--force')) {
    console.error('\n校验未通过，请修正以上错误后再推送（或使用 --force 强行推送）。');
    process.exit(1);
  }
  const { base, token } = getEnvConfig();
  const payload = {
    ...doc,
    dryRun: args.includes('--dry-run') || doc.dryRun === true,
    allowDuplicateDraft: args.includes('--allow-duplicate') || doc.allowDuplicateDraft === true,
  };
  const res = await fetch(`${base}/api/fan-orgs/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  console.log('\n服务端响应:', JSON.stringify(json, null, 2));
  if (!res.ok) process.exit(1);
}

function printReport({ errors, warnings, stats }) {
  console.log('校验摘要:', JSON.stringify(stats));
  if (errors.length) console.log('硬错误:\n' + errors.map((e) => `  [ERR] ${e}`).join('\n'));
  if (warnings.length) console.log('优化建议:\n' + warnings.map((w) => `  [WARN] ${w}`).join('\n'));
  if (!errors.length && !warnings.length) console.log('全部检查通过！');
}

const [, , cmd, target, ...rest] = process.argv;
if (cmd === 'list') await cmdList(target || '');
else if (cmd === 'validate' && target) {
  const report = await runValidation(readJson(target), rest.includes('--check-images'));
  printReport(report);
  if (report.errors.length) process.exit(1);
} else if (cmd === 'push' && target) await cmdPush(target, rest);
else {
  console.log('用法:\n  node scripts/push_draft.mjs list [关键词]\n  node scripts/push_draft.mjs validate <draft.json> [--check-images]\n  node scripts/push_draft.mjs push <draft.json> [--check-images] [--dry-run] [--allow-duplicate] [--force]');
  process.exit(1);
}
