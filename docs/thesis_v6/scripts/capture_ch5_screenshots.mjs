import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const THESIS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(THESIS_DIR, '..', '..');
const OUT_DIR = path.join(THESIS_DIR, 'screenshots_ch5');
const BASE_URL = process.env.APP_URL || 'http://localhost:3000';
const PASSWORD = 'ChangeMeDevPassword@2026';
const ONLY_ARG = process.argv.find((a) => a.startsWith('--only='))?.slice(7) || '';
const ONLY_SET = ONLY_ARG ? new Set(ONLY_ARG.split(',').map((s) => s.trim()).filter(Boolean)) : null;
const shouldCapture = (name) => !ONLY_SET || ONLY_SET.has(name) || ONLY_SET.has(name.replace('.png', ''));

const playwrightEntry = pathToFileURL(
  path.join(REPO_ROOT, 'school-eval-web', 'node_modules', 'playwright', 'index.mjs')
).href;
const { chromium } = await import(playwrightEntry);

fs.mkdirSync(OUT_DIR, { recursive: true });

async function settle(page, extraMs = 800) {
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(extraMs);
}

async function createCtx(browser, { colorMode = 'light' } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    locale: 'ar-YE',
  });
  await context.addInitScript((mode) => {
    try {
      window.localStorage.setItem('app_theme', mode);
    } catch {}
  }, colorMode);
  return context;
}

async function loginAs(page, identifier, password = PASSWORD) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await settle(page, 600);

  const userInput = page.locator(
    'input[name="username"], input[name="login"], input[name="email"], input[type="email"], input[type="text"]'
  ).first();
  const passInput = page.locator('input[type="password"]').first();

  await userInput.waitFor({ state: 'visible', timeout: 15000 });
  await userInput.fill(identifier);
  await passInput.fill(password);

  const submitBtn = page.locator('button[type="submit"]').first();
  await Promise.all([
    page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 25000 }).catch(() => {}),
    submitBtn.click(),
  ]);
  await settle(page, 1200);

  const currentUrl = page.url();
  if (currentUrl.includes('/login')) {
    const errText = await page.locator('[role="alert"], .text-red-600, .text-red-500').first().textContent().catch(() => '');
    throw new Error(`Login failed for ${identifier}. Still at ${currentUrl}. Error: ${errText}`);
  }
  console.log(`  [login] ${identifier} -> ${currentUrl}`);
}

const results = [];
async function saveShot(page, filename, { fullPage = false } = {}) {
  const outPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: outPath, fullPage, animations: 'disabled' });
  const stat = fs.statSync(outPath);
  results.push({ filename, bytes: stat.size, path: outPath });
  console.log(`  [shot] ${filename} (${Math.round(stat.size / 1024)} KB)`);
}

async function gotoAndSettle(page, route, extraMs = 1000) {
  await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await settle(page, extraMs);
}

const browser = await chromium.launch({ headless: true, channel: 'chrome' }).catch(() =>
  chromium.launch({ headless: true, channel: 'msedge' })
);

try {
  // ------------------------------------------------------------------
  // 1) Login screen (unauthenticated)
  // ------------------------------------------------------------------
  if (!ONLY_SET) {
  console.log('\n=== [1/6] Public Login ===');
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await gotoAndSettle(page, '/login', 900);
    await saveShot(page, 'fig_5_01_login.png');
    await ctx.close();
  }

  // ------------------------------------------------------------------
  // 2) Admin Portal (fig_5_02, fig_5_03, fig_5_04)
  // ------------------------------------------------------------------
  console.log('\n=== [2/6] Admin Portal ===');
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'admin');

    await gotoAndSettle(page, '/admin/dashboard', 1200);
    await saveShot(page, 'fig_5_02_admin_dashboard.png');

    await gotoAndSettle(page, '/admin/users', 1200);
    await saveShot(page, 'fig_5_03_admin_schools_users.png');

    await gotoAndSettle(page, '/admin/backup', 1200);
    await saveShot(page, 'fig_5_04_admin_audit_backup.png');

    await ctx.close();
  }

  // ------------------------------------------------------------------
  // 3) Standards Portal (fig_5_05, fig_5_06)
  // ------------------------------------------------------------------
  console.log('\n=== [3/6] Standards Portal ===');
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'standards_manager_ministry');

    await gotoAndSettle(page, '/standards/versions', 1200);
    await saveShot(page, 'fig_5_05_standards_versions.png');

    await gotoAndSettle(page, '/standards/workspace', 1400);
    // If a draft/active version button exists on workspace or audit-lock, keep the richest view
    const bodyText = await page.locator('body').innerText().catch(() => '');
    if (bodyText.length < 200) {
      await gotoAndSettle(page, '/standards/audit-lock', 1200);
    }
    await saveShot(page, 'fig_5_06_standards_workspace_lock.png');

    await ctx.close();
  }

  // ------------------------------------------------------------------
  // 4) Supervision Portal (fig_5_07 .. fig_5_11)
  // ------------------------------------------------------------------
  console.log('\n=== [4/6] Supervision Portal ===');
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'supervisor_ministry');

    await gotoAndSettle(page, '/supervision/dashboard', 1200);
    await saveShot(page, 'fig_5_07_supervision_dashboard.png');

    await gotoAndSettle(page, '/supervision/cycles', 1200);
    await saveShot(page, 'fig_5_08_supervision_cycles.png');

    await gotoAndSettle(page, '/supervision/completion-tracker', 1200);
    await saveShot(page, 'fig_5_09_supervision_completion_tracker.png');

    // fig_5_10: Open a school submission under review / needing completion (prefer Baghdad, else Farouq, else Rasheed)
    await gotoAndSettle(page, '/supervision/submissions', 1300);
    let openedSchool = null;
    for (const candidate of ['بغداد', 'الفاروق', 'الرشيد', 'السعيد']) {
      const row = page.locator('tr, [role="row"]').filter({ hasText: candidate }).first();
      if (await row.count()) {
        const actionBtn = row.locator('button, a').filter({ hasText: /فحص|مراجعة|عرض|فتح|استعراض|دخول/ }).first();
        if (await actionBtn.count()) {
          await actionBtn.click();
          await settle(page, 1200);
          openedSchool = candidate;
          break;
        }
        await row.click().catch(() => {});
        await settle(page, 1200);
        const tabVisible = await page.getByRole('tab', { name: /الفحص والقرار/ }).count();
        if (tabVisible) {
          openedSchool = candidate;
          break;
        }
      }
    }
    console.log(`  [fig_5_10] opened school submission: ${openedSchool ?? 'default list'}`);

    const decisionTab = page.locator('button, [role="tab"]').filter({ hasText: /الفحص والقرار/ }).first();
    if (await decisionTab.count()) {
      await decisionTab.click();
      await settle(page, 1200);
      // Scroll slightly if needed so the close button / decision section is visible
      const closeBtn = page.locator('button').filter({ hasText: /إغلاق طلب الاستكمال|إنهاء المراجعة/ }).first();
      if (await closeBtn.count()) {
        await closeBtn.scrollIntoViewIfNeeded().catch(() => {});
        await page.waitForTimeout(400);
        console.log('  [fig_5_10] close completion button is visible!');
      } else {
        console.log('  [fig_5_10] close button not found for this school, checking supervisor_taiz later if needed.');
      }
    }
    await saveShot(page, 'fig_5_10_supervision_decision_close.png');

    await gotoAndSettle(page, '/supervision/reports', 1500);
    await saveShot(page, 'fig_5_11_supervision_central_reports.png');

    await ctx.close();
  }

  // If supervisor_taiz has UnderReview school 6 (الفاروق) or Resolved school 3 (بغداد) with clearer decision tab, verify
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'supervisor_taiz');
    await gotoAndSettle(page, '/supervision/submissions', 1300);
    const rowsText = await page.locator('body').innerText().catch(() => '');
    if (rowsText.includes('الفاروق')) {
      const row = page.locator('tr').filter({ hasText: 'الفاروق' }).first();
      const actionBtn = row.locator('button, a').filter({ hasText: /فحص|مراجعة|عرض|فتح|استعراض/ }).first();
      if (await actionBtn.count()) {
        await actionBtn.click();
        await settle(page, 1200);
        const decisionTab = page.locator('button, [role="tab"]').filter({ hasText: /الفحص والقرار/ }).first();
        if (await decisionTab.count()) {
          await decisionTab.click();
          await settle(page, 1200);
          const closeBtn = page.locator('button').filter({ hasText: /إغلاق طلب الاستكمال|إنهاء المراجعة/ }).first();
          if (await closeBtn.count()) {
            await closeBtn.scrollIntoViewIfNeeded().catch(() => {});
            await page.waitForTimeout(400);
            console.log('  [fig_5_10] UPDATED via supervisor_taiz -> الفاروق (close button visible!)');
            await saveShot(page, 'fig_5_10_supervision_decision_close.png');
          }
        }
      }
    }
    await ctx.close();
  }

  // ------------------------------------------------------------------
  // 5) Evaluator Portal (School 8 + School 3 for history + Notifications + Dark mode)
  // ------------------------------------------------------------------
  console.log('\n=== [5/6] Evaluator Portal ===');
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'evaluator_school_8');

    // fig_5_12: Evaluator dashboard
    await gotoAndSettle(page, '/evaluator/dashboard', 1200);
    await saveShot(page, 'fig_5_12_evaluator_dashboard.png');

    // fig_5_13: Rubric assessment tree
    await gotoAndSettle(page, '/evaluator/rubric-assessment', 1400);
    await saveShot(page, 'fig_5_13_evaluator_rubric_tree.png');

    // fig_5_14: AI Evidence Inspector with cached missing_details expanded (STD-02-2 / 3-1-2)
    await gotoAndSettle(page, '/evaluator/ai-assistant', 1400);
    const inspectorTab = page.locator('button, [role="tab"]').filter({ hasText: /فحص الشواهد الذكي/ }).first();
    if (await inspectorTab.count()) {
      await inspectorTab.click();
      await settle(page, 1200);
    }
    // Prefer STD-02-2 / 3-1-2 row (non_compliant 28% with missing details)
    const targetRow = page.locator('tr, div').filter({ hasText: /STD-02-2|3-1-2/ }).filter({ has: page.locator('button', { hasText: /عرض النتيجة/ }) }).last();
    let clickedView = false;
    if (await targetRow.count()) {
      const viewBtn = targetRow.locator('button').filter({ hasText: /عرض النتيجة/ }).first();
      if (await viewBtn.count()) {
        await viewBtn.scrollIntoViewIfNeeded().catch(() => {});
        await viewBtn.click();
        await settle(page, 1200);
        clickedView = true;
        console.log('  [fig_5_14] expanded STD-02-2 cached AI result');
      }
    }
    if (!clickedView) {
      const anyViewBtn = page.locator('button').filter({ hasText: /عرض النتيجة/ }).first();
      if (await anyViewBtn.count()) {
        await anyViewBtn.scrollIntoViewIfNeeded().catch(() => {});
        await anyViewBtn.click();
        await settle(page, 1200);
        console.log('  [fig_5_14] expanded first cached AI result');
      }
    }
    // Scroll slightly so the expanded result card (with missing elements) is prominently framed
    const missingHeading = page.locator('*').filter({ hasText: /النواقص|العناصر المفقودة|المقترح استكمالها/ }).last();
    if (await missingHeading.count()) {
      await missingHeading.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(400);
    }
    await saveShot(page, 'fig_5_14_evaluator_evidences_ai.png');

    // fig_5_15: Improvement plan (full width, collapsed cycle plans panel)
    await gotoAndSettle(page, '/evaluator/improvement-plan', 1400);
    await saveShot(page, 'fig_5_15_evaluator_improvement_plan.png');

    // fig_5_17: Reports hub (PDF / Excel / ZIP)
    await gotoAndSettle(page, '/evaluator/reports', 1300);
    await saveShot(page, 'fig_5_17_evaluator_reports_hub.png');

    // fig_5_19: Notifications log page + drawer open (using evaluator_school_3 which has 2 real notifications)
    await ctx.close();
  }
  }

  if (shouldCapture('fig_5_19_notifications_drawer_log.png') || shouldCapture('fig_5_19')) {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'evaluator_school_3');
    await gotoAndSettle(page, '/evaluator/notifications', 1300);
    const bellBtn = page.locator('button[title*="التنبيهات"], button[title*="الإشعارات"]').first();
    if (await bellBtn.count()) {
      await bellBtn.click();
      await settle(page, 900);
      console.log('  [fig_5_19] notification drawer opened (evaluator_school_3)');
    } else {
      console.log('  [fig_5_19] WARNING: bell button not found');
    }
    await saveShot(page, 'fig_5_19_notifications_drawer_log.png');
    await ctx.close();
  }

  if (shouldCapture('fig_5_20_dark_mode_theme.png') || shouldCapture('fig_5_20')) {
    // fig_5_20: Dark theme mode in a fresh dark context
    const ctx = await createCtx(browser, { colorMode: 'dark' });
    const page = await ctx.newPage();
    await loginAs(page, 'evaluator_school_8');
    await gotoAndSettle(page, '/evaluator/dashboard', 1300);
    const themeAttr = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
    console.log(`  [fig_5_20] data-theme = ${themeAttr}`);
    await saveShot(page, 'fig_5_20_dark_mode_theme.png');
    await ctx.close();
  }

  if (!ONLY_SET) {
  // fig_5_16: School 3 (Baghdad) completion request history tab
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'evaluator_school_3');
    await gotoAndSettle(page, '/evaluator/completion-request', 1300);
    const prevTab = page.locator('button, [role="tab"]').filter({ hasText: /طلبات الاستكمال السابقة/ }).first();
    if (await prevTab.count()) {
      await prevTab.click();
      await settle(page, 1200);
      console.log('  [fig_5_16] opened طلبات الاستكمال السابقة tab');
    }
    await saveShot(page, 'fig_5_16_evaluator_completion_history.png');
    await ctx.close();
  }

  // ------------------------------------------------------------------
  // 6) Principal Portal (fig_5_18)
  // ------------------------------------------------------------------
  console.log('\n=== [6/6] Principal Portal ===');
  {
    const ctx = await createCtx(browser);
    const page = await ctx.newPage();
    await loginAs(page, 'principal_school_8');
    await gotoAndSettle(page, '/principal/review', 1400);
    await saveShot(page, 'fig_5_18_principal_audit_hub.png');
    await ctx.close();
  }
  }

  console.log('\n=== SUMMARY ===');
  console.log(`Captured ${results.length} screenshots into ${OUT_DIR}`);
  const unique = new Map();
  for (const r of results) unique.set(r.filename, r);
  const bad = [...unique.values()].filter((r) => r.bytes < 30 * 1024);
  if (bad.length > 0) {
    console.error('WARNING: Some screenshots are < 30KB:', bad);
  }
} finally {
  await browser.close();
}
