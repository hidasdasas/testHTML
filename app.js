/* ==========================================================================
   LMS Kiểm tra Địa lí 10 – Logic tạo đề ngẫu nhiên, ghim câu, đếm giờ, chấm điểm
   ========================================================================== */
(function (root) {
  'use strict';

  var EXAM_DURATION_SEC = 30 * 60;
  var WARN_THRESHOLD_SEC = 120;
  var DEFAULT_PART1_QUOTAS = [3, 3, 4, 3, 2, 3]; // Tổng 18 câu mặc định phân bổ đều cả 6 mục
  var DEFAULT_CONFIG = {
    part1Count: 18,
    part2Count: 4,
    part3Count: 6,
    durationMinutes: 30,
    unlimitedTime: false
  };
  var PRESETS = {
    standard: { part1Count: 18, part2Count: 4, part3Count: 6, durationMinutes: 30, unlimitedTime: false },
    quick: { part1Count: 10, part2Count: 2, part3Count: 3, durationMinutes: 15, unlimitedTime: false },
    full: { part1Count: 75, part2Count: 8, part3Count: 10, durationMinutes: 60, unlimitedTime: false }
  };
  var PART1_POINTS_EACH = 25; // trọng số thô (chuẩn LMS: 18*25 + 4*100 + 6*25 = 1000)
  var PART2_POINTS_MAP = { 0: 0, 1: 10, 2: 25, 3: 50, 4: 100 };
  var PART3_POINTS_EACH = 25;
  var OPTION_LETTERS = ['A', 'B', 'C', 'D'];
  var STMT_LABELS = ['a)', 'b)', 'c)', 'd)'];

  function clampInt(val, min, max, fallback) {
    var n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    n = Math.round(n);
    if (n < min) return min;
    if (n > max) return max;
    return n;
  }

  function getBankLimits(bank) {
    var p1Max = bank && Array.isArray(bank.part1)
      ? bank.part1.reduce(function (sum, sec) { return sum + (Array.isArray(sec.questions) ? sec.questions.length : 0); }, 0)
      : 0;
    var p2Max = bank && Array.isArray(bank.part2) ? bank.part2.length : 0;
    var p3Max = bank && Array.isArray(bank.part3) ? bank.part3.length : 0;
    return { p1Max: p1Max, p2Max: p2Max, p3Max: p3Max };
  }

  function normalizeConfig(raw, bank) {
    var limits = getBankLimits(bank);
    var src = raw || {};
    var part1Count = clampInt(src.part1Count, 0, limits.p1Max, Math.min(DEFAULT_CONFIG.part1Count, limits.p1Max));
    var part2Count = clampInt(src.part2Count, 0, limits.p2Max, Math.min(DEFAULT_CONFIG.part2Count, limits.p2Max));
    var part3Count = clampInt(src.part3Count, 0, limits.p3Max, Math.min(DEFAULT_CONFIG.part3Count, limits.p3Max));
    var durationMinutes = clampInt(src.durationMinutes, 1, 180, DEFAULT_CONFIG.durationMinutes);
    var unlimitedTime = Boolean(src.unlimitedTime);
    return {
      part1Count: part1Count,
      part2Count: part2Count,
      part3Count: part3Count,
      durationMinutes: durationMinutes,
      unlimitedTime: unlimitedTime,
      totalQuestions: part1Count + part2Count + part3Count
    };
  }

  function allocatePart1Quotas(sections, count) {
    var totalAvailable = sections.reduce(function (sum, sec) { return sum + sec.questions.length; }, 0);
    if (count <= 0) return sections.map(function () { return 0; });
    if (count >= totalAvailable) return sections.map(function (sec) { return sec.questions.length; });

    // Giữ nguyên phân bổ chuẩn [3, 3, 4, 3, 2, 3] cho cấu hình mặc định 18 câu
    if (count === 18 && sections.length === DEFAULT_PART1_QUOTAS.length) {
      var fitsDefault = sections.every(function (sec, idx) { return sec.questions.length >= DEFAULT_PART1_QUOTAS[idx]; });
      if (fitsDefault) return DEFAULT_PART1_QUOTAS.slice();
    }

    // Phân bổ theo tỉ lệ số câu mỗi chương (Largest Remainder + ngẫu nhiên khi bằng phần dư)
    var alloc = [];
    var remainders = [];
    var assigned = 0;

    sections.forEach(function (sec, idx) {
      var cap = sec.questions.length;
      var ideal = (count * cap) / totalAvailable;
      var base = Math.min(cap, Math.floor(ideal));
      alloc.push(base);
      assigned += base;
      remainders.push({
        idx: idx,
        rem: ideal - base,
        tie: Math.random(),
        cap: cap
      });
    });

    var left = count - assigned;
    remainders.sort(function (a, b) {
      if (Math.abs(b.rem - a.rem) > 1e-9) return b.rem - a.rem;
      return a.tie - b.tie;
    });

    for (var i = 0; i < remainders.length && left > 0; i++) {
      var entry = remainders[i];
      if (alloc[entry.idx] < entry.cap) {
        alloc[entry.idx]++;
        left--;
      }
    }

    return alloc;
  }

  function toScaledHundredths(rawUnits, rawMax) {
    if (rawMax <= 0) return 0;
    if (rawMax === 1000) return rawUnits;
    return Math.round((rawUnits * 1000) / rawMax);
  }

  function getScaledBreakdown(config) {
    var r1 = config.part1Count * PART1_POINTS_EACH;
    var r2 = config.part2Count * 100;
    var r3 = config.part3Count * PART3_POINTS_EACH;
    var rawMax = r1 + r2 + r3;
    return {
      rawMax: rawMax,
      p1Max: toScaledHundredths(r1, rawMax),
      p2Max: toScaledHundredths(r2, rawMax),
      p3Max: toScaledHundredths(r3, rawMax),
      p1Each: toScaledHundredths(PART1_POINTS_EACH, rawMax),
      p2Each: toScaledHundredths(100, rawMax),
      p3Each: toScaledHundredths(PART3_POINTS_EACH, rawMax),
      p2Levels: {
        1: toScaledHundredths(10, rawMax),
        2: toScaledHundredths(25, rawMax),
        3: toScaledHundredths(50, rawMax),
        4: toScaledHundredths(100, rawMax)
      }
    };
  }

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function formatScore(hundredths) {
    return (hundredths / 100).toFixed(2).replace('.', ',');
  }

  function formatTime(totalSec) {
    var sec = Math.max(0, Math.floor(totalSec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function normalizeShortAnswer(raw) {
    if (typeof raw !== 'string') return { valid: false, value: NaN, normalized: '' };
    var cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
      return { valid: false, value: NaN, normalized: cleaned };
    }
    var num = Number(cleaned);
    if (!Number.isFinite(num)) {
      return { valid: false, value: NaN, normalized: cleaned };
    }
    return { valid: true, value: num, normalized: cleaned };
  }

  function generateSession(bank, rawConfig) {
    if (!bank || !Array.isArray(bank.part1) || !Array.isArray(bank.part2) || !Array.isArray(bank.part3)) {
      throw new Error('Ngân hàng câu hỏi không hợp lệ.');
    }

    var config = normalizeConfig(rawConfig, bank);
    if (config.totalQuestions < 1) {
      throw new Error('Vui lòng chọn ít nhất 1 câu hỏi.');
    }

    var questions = [];
    var displayNum = 1;
    var ranges = {
      1: { start: 0, end: 0, count: 0 },
      2: { start: 0, end: 0, count: 0 },
      3: { start: 0, end: 0, count: 0 }
    };

    // Phần I: rút ngẫu nhiên phân tầng theo tỉ lệ 6 mục đề cương, trộn đáp án A-D
    var p1Quotas = allocatePart1Quotas(bank.part1, config.part1Count);
    var p1Picked = [];
    bank.part1.forEach(function (sec, idx) {
      var quota = p1Quotas[idx] || 0;
      if (quota <= 0) return;
      var chosen = shuffle(sec.questions).slice(0, quota);
      chosen.forEach(function (q) {
        p1Picked.push(q);
      });
    });

    if (p1Picked.length > 0) {
      ranges[1].start = displayNum;
      p1Picked.forEach(function (q) {
        var taggedOpts = q.options.map(function (optText, optIdx) {
          return { text: optText, isCorrect: optIdx === q.correctIndex };
        });
        var shuffledOpts = shuffle(taggedOpts);
        var correctChoiceIndex = shuffledOpts.findIndex(function (o) {
          return o.isCorrect;
        });

        questions.push({
          num: displayNum++,
          part: 1,
          bankId: q.id,
          sectionHeading: q.sectionHeading,
          text: q.text,
          options: shuffledOpts.map(function (o) { return o.text; }),
          correctChoiceIndex: correctChoiceIndex,
          explanation: q.explanation || ''
        });
      });
      ranges[1].end = displayNum - 1;
      ranges[1].count = p1Picked.length;
    }

    // Phần II: rút ngẫu nhiên theo cấu hình, đảo thứ tự 4 ý a, b, c, d trong mỗi câu
    var p2Picked = config.part2Count > 0 ? shuffle(bank.part2).slice(0, config.part2Count) : [];
    if (p2Picked.length > 0) {
      ranges[2].start = displayNum;
      p2Picked.forEach(function (q) {
        var shuffledStmts = shuffle(q.statements).map(function (st, idx) {
          return {
            id: st.id,
            label: STMT_LABELS[idx],
            text: st.text,
            isTrue: Boolean(st.isTrue),
            explanation: st.explanation || ''
          };
        });

        questions.push({
          num: displayNum++,
          part: 2,
          bankId: q.id,
          intro: q.intro,
          paragraphs: q.paragraphs || [],
          table: q.table || null,
          statements: shuffledStmts
        });
      });
      ranges[2].end = displayNum - 1;
      ranges[2].count = p2Picked.length;
    }

    // Phần III: rút ngẫu nhiên câu trả lời ngắn theo cấu hình
    var p3Picked = config.part3Count > 0 ? shuffle(bank.part3).slice(0, config.part3Count) : [];
    if (p3Picked.length > 0) {
      ranges[3].start = displayNum;
      p3Picked.forEach(function (q) {
        questions.push({
          num: displayNum++,
          part: 3,
          bankId: q.id,
          text: q.text,
          table: q.table || null,
          afterText: q.afterText || '',
          displayAnswer: q.displayAnswer,
          numericAnswer: q.numericAnswer,
          unitNote: q.unitNote || '',
          steps: q.steps || []
        });
      });
      ranges[3].end = displayNum - 1;
      ranges[3].count = p3Picked.length;
    }

    var rawMax = ranges[1].count * PART1_POINTS_EACH + ranges[2].count * 100 + ranges[3].count * PART3_POINTS_EACH;

    return {
      questions: questions,
      totalQuestions: questions.length,
      config: config,
      ranges: ranges,
      rawMax: rawMax
    };
  }

  function isQuestionAnsweredState(q, answer) {
    if (q.part === 1) {
      return typeof answer === 'number' ? 'full' : 'none';
    }
    if (q.part === 2) {
      if (!answer || typeof answer !== 'object') return 'none';
      var count = 0;
      for (var i = 0; i < q.statements.length; i++) {
        if (typeof answer[i] === 'boolean') count++;
      }
      if (count === 0) return 'none';
      return count === q.statements.length ? 'full' : 'partial';
    }
    if (q.part === 3) {
      return typeof answer === 'string' && answer.trim().length > 0 ? 'full' : 'none';
    }
    return 'none';
  }

  function gradeExam(session, answers) {
    var rawP1Pts = 0;
    var part1Correct = 0;
    var part1Total = 0;

    var rawP2Pts = 0;
    var part2FullCount = 0;
    var part2StmtCorrect = 0;
    var part2StmtTotal = 0;
    var part2Total = 0;

    var rawP3Pts = 0;
    var part3Correct = 0;
    var part3Total = 0;

    var details = {};

    // First pass: calculate raw weights & max raw points
    var rawMax = 0;
    session.questions.forEach(function (q) {
      if (q.part === 1) rawMax += PART1_POINTS_EACH;
      else if (q.part === 2) rawMax += 100;
      else if (q.part === 3) rawMax += PART3_POINTS_EACH;
    });

    session.questions.forEach(function (q) {
      var ans = answers[q.num];

      if (q.part === 1) {
        part1Total++;
        var isCorrect = typeof ans === 'number' && ans === q.correctChoiceIndex;
        var rawPts = isCorrect ? PART1_POINTS_EACH : 0;
        rawP1Pts += rawPts;
        if (isCorrect) part1Correct++;

        details[q.num] = {
          part: 1,
          rawPoints: rawPts,
          points: toScaledHundredths(rawPts, rawMax),
          maxPoints: toScaledHundredths(PART1_POINTS_EACH, rawMax),
          isFull: isCorrect,
          userAnswer: typeof ans === 'number' ? ans : null
        };
      } else if (q.part === 2) {
        part2Total++;
        var stmtResults = [];
        var correctCount = 0;
        q.statements.forEach(function (st, idx) {
          part2StmtTotal++;
          var userVal = ans && typeof ans[idx] === 'boolean' ? ans[idx] : null;
          var ok = userVal !== null && userVal === st.isTrue;
          if (ok) {
            correctCount++;
            part2StmtCorrect++;
          }
          stmtResults.push({ userVal: userVal, isOk: ok, expected: st.isTrue });
        });
        var rawP2 = PART2_POINTS_MAP[correctCount] || 0;
        rawP2Pts += rawP2;
        if (correctCount === q.statements.length) part2FullCount++;

        details[q.num] = {
          part: 2,
          rawPoints: rawP2,
          points: toScaledHundredths(rawP2, rawMax),
          maxPoints: toScaledHundredths(100, rawMax),
          correctCount: correctCount,
          isFull: correctCount === q.statements.length,
          stmtResults: stmtResults
        };
      } else if (q.part === 3) {
        part3Total++;
        var raw = typeof ans === 'string' ? ans : '';
        var parsed = normalizeShortAnswer(raw);
        var p3Ok = parsed.valid && Math.abs(parsed.value - q.numericAnswer) < 1e-9;
        var rawP3 = p3Ok ? PART3_POINTS_EACH : 0;
        rawP3Pts += rawP3;
        if (p3Ok) part3Correct++;

        details[q.num] = {
          part: 3,
          rawPoints: rawP3,
          points: toScaledHundredths(rawP3, rawMax),
          maxPoints: toScaledHundredths(PART3_POINTS_EACH, rawMax),
          isFull: p3Ok,
          userRaw: raw
        };
      }
    });

    var rawTotal = rawP1Pts + rawP2Pts + rawP3Pts;

    return {
      totalPoints: toScaledHundredths(rawTotal, rawMax),
      maxPoints: rawMax > 0 ? 1000 : 0,
      rawTotal: rawTotal,
      rawMax: rawMax,
      part1: {
        points: toScaledHundredths(rawP1Pts, rawMax),
        maxPoints: toScaledHundredths(part1Total * PART1_POINTS_EACH, rawMax),
        correct: part1Correct,
        total: part1Total
      },
      part2: {
        points: toScaledHundredths(rawP2Pts, rawMax),
        maxPoints: toScaledHundredths(part2Total * 100, rawMax),
        fullCount: part2FullCount,
        total: part2Total,
        stmtCorrect: part2StmtCorrect,
        stmtTotal: part2StmtTotal
      },
      part3: {
        points: toScaledHundredths(rawP3Pts, rawMax),
        maxPoints: toScaledHundredths(part3Total * PART3_POINTS_EACH, rawMax),
        correct: part3Correct,
        total: part3Total
      },
      details: details
    };
  }

  root.LMS_CORE = {
    EXAM_DURATION_SEC: EXAM_DURATION_SEC,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    PRESETS: PRESETS,
    PART1_QUOTAS: DEFAULT_PART1_QUOTAS,
    PART2_COUNT: DEFAULT_CONFIG.part2Count,
    PART3_COUNT: DEFAULT_CONFIG.part3Count,
    PART2_POINTS_MAP: PART2_POINTS_MAP,
    getBankLimits: getBankLimits,
    normalizeConfig: normalizeConfig,
    allocatePart1Quotas: allocatePart1Quotas,
    getScaledBreakdown: getScaledBreakdown,
    toScaledHundredths: toScaledHundredths,
    generateSession: generateSession,
    gradeExam: gradeExam,
    formatScore: formatScore,
    formatTime: formatTime,
    normalizeShortAnswer: normalizeShortAnswer,
    isQuestionAnsweredState: isQuestionAnsweredState
  };

  // Stop here if running outside a browser (e.g. Node verification)
  if (typeof document === 'undefined' || !root.QUESTION_BANK) {
    return;
  }

  // ========================================================================
  // Browser UI Controller
  // ========================================================================
  var state = {
    mode: 'start', // 'start' | 'exam' | 'review'
    config: normalizeConfig(DEFAULT_CONFIG, root.QUESTION_BANK),
    session: null,
    answers: {},
    pinned: {},
    filter: 'all', // 'all' | 'pending' | 'pinned'
    deadline: 0,
    startedAt: 0,
    durationSec: EXAM_DURATION_SEC,
    unlimitedTime: false,
    timerId: null,
    warnedLowTime: false,
    gradeResult: null,
    autoTimeout: false,
    elapsedSec: 0
  };

  var els = {
    startScreen: document.getElementById('start-screen'),
    examScreen: document.getElementById('exam-screen'),
    startBtn: document.getElementById('start-btn'),
    specDuration: document.getElementById('spec-duration'),
    specTotalQuestions: document.getElementById('spec-total-questions'),
    specScale: document.getElementById('spec-scale'),
    cfgP1: document.getElementById('cfg-p1'),
    cfgP2: document.getElementById('cfg-p2'),
    cfgP3: document.getElementById('cfg-p3'),
    cfgMinutes: document.getElementById('cfg-minutes'),
    cfgMinDec: document.getElementById('cfg-min-dec'),
    cfgMinInc: document.getElementById('cfg-min-inc'),
    cfgUnlimited: document.getElementById('cfg-unlimited'),
    cfgError: document.getElementById('cfg-error'),
    cfgP1Hint: document.getElementById('cfg-p1-hint'),
    cfgP2Hint: document.getElementById('cfg-p2-hint'),
    cfgP3Hint: document.getElementById('cfg-p3-hint'),
    tblP1Count: document.getElementById('tbl-p1-count'),
    tblP1Pts: document.getElementById('tbl-p1-pts'),
    tblP2Count: document.getElementById('tbl-p2-count'),
    tblP2Pts: document.getElementById('tbl-p2-pts'),
    tblP3Count: document.getElementById('tbl-p3-count'),
    tblP3Pts: document.getElementById('tbl-p3-pts'),
    presetBtns: Array.prototype.slice.call(document.querySelectorAll('.preset-btn')),
    stepperBtns: Array.prototype.slice.call(document.querySelectorAll('.stepper-btn')),
    modeBadge: document.getElementById('mode-badge'),
    headerAnswered: document.getElementById('header-answered'),
    headerPinned: document.getElementById('header-pinned'),
    headerScorePill: document.getElementById('header-score-pill'),
    timerBox: document.getElementById('timer-box'),
    timerDisplay: document.getElementById('timer-display'),
    headerActionBtn: document.getElementById('header-action-btn'),
    sidebarActionBtn: document.getElementById('sidebar-action-btn'),
    sidebarReviewBtn: document.getElementById('sidebar-review-btn'),
    mobileNavBtn: document.getElementById('mobile-nav-btn'),
    mobileActionBtn: document.getElementById('mobile-action-btn'),
    mobileNavBackdrop: document.getElementById('mobile-nav-backdrop'),
    closeNavDrawerBtn: document.getElementById('close-nav-drawer-btn'),
    navColumn: document.getElementById('nav-column'),
    scoreBanner: document.getElementById('score-banner'),
    questionsContainer: document.getElementById('questions-container'),
    emptyFilterMsg: document.getElementById('empty-filter-msg'),
    emptyFilterText: document.getElementById('empty-filter-text'),
    resetFilterBtn: document.getElementById('reset-filter-btn'),
    navPanelTitle: document.getElementById('nav-panel-title'),
    navPanelSub: document.getElementById('nav-panel-sub'),
    jumpSelect: document.getElementById('jump-select'),
    filterPendingBtn: document.getElementById('filter-pending-btn'),
    filterTabs: Array.prototype.slice.call(document.querySelectorAll('.filter-tab')),
    navGridContainer: document.getElementById('nav-grid-container'),
    navLegend: document.getElementById('nav-legend'),
    confirmModal: document.getElementById('confirm-modal'),
    confirmModalBackdrop: document.getElementById('confirm-modal-backdrop'),
    closeConfirmXBtn: document.getElementById('close-confirm-x-btn'),
    cancelSubmitBtn: document.getElementById('cancel-submit-btn'),
    confirmSubmitBtn: document.getElementById('confirm-submit-btn'),
    dialogDesc: document.getElementById('confirm-dialog-desc'),
    dialogStats: document.getElementById('confirm-dialog-stats'),
    livePolite: document.getElementById('live-polite'),
    liveAssertive: document.getElementById('live-assertive'),
    examMainHeading: document.getElementById('exam-main-heading')
  };

  var targetHighlightTimer = null;
  var lastFocusedBeforeModal = null;

  function announce(msg, urgent) {
    var node = urgent ? els.liveAssertive : els.livePolite;
    if (!node) return;
    node.textContent = '';
    setTimeout(function () {
      node.textContent = msg;
    }, 20);
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function createPinIconSvg() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1z');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return svg;
  }

  function buildDataTable(tableData, idSuffix) {
    var frag = document.createDocumentFragment();
    var region = el('div', 'table-wrapper');
    region.setAttribute('tabindex', '0');
    region.setAttribute('role', 'region');

    var captionId = 'tbl-cap-' + idSuffix;
    region.setAttribute('aria-labelledby', captionId);

    var table = el('table', 'data-table');
    if (tableData.title) {
      var cap = el('caption', null, tableData.title);
      cap.id = captionId;
      table.appendChild(cap);
    } else {
      region.setAttribute('aria-label', 'Bảng số liệu');
    }

    var headerRowsCount = tableData.headerRows || 1;
    var thead = document.createElement('thead');
    var tbody = document.createElement('tbody');

    tableData.rows.forEach(function (row, rIdx) {
      var tr = document.createElement('tr');
      var isHeaderRow = rIdx < headerRowsCount;

      row.forEach(function (cellText, cIdx) {
        if (isHeaderRow) {
          var thCol = el('th', null, cellText);
          thCol.setAttribute('scope', 'col');
          tr.appendChild(thCol);
        } else if (cIdx === 0 && (tableData.boldFirstCol || tableData.leftAlignFirstColData)) {
          var thRow = el('th', null, cellText);
          thRow.setAttribute('scope', 'row');
          tr.appendChild(thRow);
        } else {
          var td = el('td', null, cellText);
          tr.appendChild(td);
        }
      });

      if (isHeaderRow) {
        thead.appendChild(tr);
      } else {
        tbody.appendChild(tr);
      }
    });

    table.appendChild(thead);
    table.appendChild(tbody);
    region.appendChild(table);
    frag.appendChild(region);

    if (tableData.source) {
      var src = el('p', 'table-source', tableData.source);
      frag.appendChild(src);
    }

    return frag;
  }

  function clearTimer() {
    if (state.timerId !== null) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimer() {
    clearTimer();
    var cfg = state.session.config;
    state.startedAt = Date.now();
    state.unlimitedTime = Boolean(cfg.unlimitedTime);
    state.durationSec = cfg.durationMinutes * 60;
    state.deadline = state.startedAt + state.durationSec * 1000;
    state.warnedLowTime = false;
    els.timerBox.classList.remove('timer-warning');

    if (state.unlimitedTime) {
      els.timerBox.setAttribute('aria-label', 'Thời gian đã làm');
      els.timerDisplay.textContent = '00:00';
      state.timerId = setInterval(function () {
        var elapsed = Math.max(0, Math.floor((Date.now() - state.startedAt) / 1000));
        els.timerDisplay.textContent = formatTime(elapsed);
      }, 500);
      return;
    }

    var warnSec = Math.min(WARN_THRESHOLD_SEC, Math.max(10, Math.floor(state.durationSec * 0.2)));
    els.timerBox.setAttribute('aria-label', 'Thời gian còn lại');
    els.timerDisplay.textContent = formatTime(state.durationSec);

    state.timerId = setInterval(function () {
      var remainingMs = state.deadline - Date.now();
      var remainingSec = Math.ceil(remainingMs / 1000);
      if (remainingSec <= 0) {
        els.timerDisplay.textContent = '00:00';
        submitExam({ autoTimeout: true });
        return;
      }
      els.timerDisplay.textContent = formatTime(remainingSec);
      if (remainingSec <= warnSec && !state.warnedLowTime) {
        state.warnedLowTime = true;
        els.timerBox.classList.add('timer-warning');
        announce('Cảnh báo: Sắp hết thời gian làm bài (còn ' + formatTime(remainingSec) + ').', true);
      }
    }, 250);
  }

  function updateStartPreview() {
    var limits = getBankLimits(root.QUESTION_BANK);
    els.cfgP1.max = String(limits.p1Max);
    els.cfgP2.max = String(limits.p2Max);
    els.cfgP3.max = String(limits.p3Max);
    els.cfgP1Hint.textContent = '0–' + limits.p1Max + ' câu';
    els.cfgP2Hint.textContent = '0–' + limits.p2Max + ' câu';
    els.cfgP3Hint.textContent = '0–' + limits.p3Max + ' câu';

    var cfg = state.config;
    var scaled = getScaledBreakdown(cfg);

    els.cfgMinutes.disabled = cfg.unlimitedTime;
    els.cfgMinDec.disabled = cfg.unlimitedTime;
    els.cfgMinInc.disabled = cfg.unlimitedTime;

    els.specDuration.textContent = cfg.unlimitedTime ? 'Không giới hạn' : cfg.durationMinutes + ' phút';
    els.specTotalQuestions.textContent = cfg.totalQuestions + ' câu';
    els.specScale.textContent = cfg.totalQuestions > 0 ? '10,00 điểm' : '0,00 điểm';

    els.tblP1Count.textContent = cfg.part1Count + ' câu';
    els.tblP1Pts.textContent = formatScore(scaled.p1Max) + ' đ';
    els.tblP2Count.textContent = cfg.part2Count + ' câu';
    els.tblP2Pts.textContent = formatScore(scaled.p2Max) + ' đ';
    els.tblP3Count.textContent = cfg.part3Count + ' câu';
    els.tblP3Pts.textContent = formatScore(scaled.p3Max) + ' đ';

    var invalid = cfg.totalQuestions < 1;
    els.cfgError.hidden = !invalid;
    els.startBtn.disabled = invalid;

    els.presetBtns.forEach(function (btn) {
      var p = PRESETS[btn.dataset.preset];
      var match = Boolean(
        p &&
        p.part1Count === cfg.part1Count &&
        p.part2Count === cfg.part2Count &&
        p.part3Count === cfg.part3Count &&
        p.durationMinutes === cfg.durationMinutes &&
        p.unlimitedTime === cfg.unlimitedTime
      );
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', match ? 'true' : 'false');
    });
  }

  function syncConfigFromInputs() {
    state.config = normalizeConfig({
      part1Count: els.cfgP1.value,
      part2Count: els.cfgP2.value,
      part3Count: els.cfgP3.value,
      durationMinutes: els.cfgMinutes.value,
      unlimitedTime: els.cfgUnlimited.checked
    }, root.QUESTION_BANK);
    updateStartPreview();
  }

  function clampConfigInputs() {
    syncConfigFromInputs();
    els.cfgP1.value = String(state.config.part1Count);
    els.cfgP2.value = String(state.config.part2Count);
    els.cfgP3.value = String(state.config.part3Count);
    els.cfgMinutes.value = String(state.config.durationMinutes);
  }

  function applyPreset(presetKey) {
    var preset = PRESETS[presetKey];
    if (!preset) return;
    state.config = normalizeConfig(preset, root.QUESTION_BANK);
    els.cfgP1.value = String(state.config.part1Count);
    els.cfgP2.value = String(state.config.part2Count);
    els.cfgP3.value = String(state.config.part3Count);
    els.cfgMinutes.value = String(state.config.durationMinutes);
    els.cfgUnlimited.checked = state.config.unlimitedTime;
    updateStartPreview();
  }

  function formatRangeText(range) {
    if (!range || range.count <= 0) return '';
    return range.start === range.end ? 'Câu ' + range.start : 'Câu ' + range.start + '–' + range.end;
  }

  function startNewExam() {
    if (state.mode === 'start') {
      clampConfigInputs();
    }
    if (state.config.totalQuestions < 1) {
      updateStartPreview();
      return;
    }

    clearTimer();
    state.mode = 'exam';
    state.session = generateSession(root.QUESTION_BANK, state.config);
    state.answers = {};
    state.pinned = {};
    state.filter = 'all';
    state.gradeResult = null;
    state.autoTimeout = false;
    state.elapsedSec = 0;

    document.title = 'Đang làm bài | Kiểm tra Địa lí 10';
    els.startScreen.hidden = true;
    els.examScreen.hidden = false;
    els.scoreBanner.hidden = true;
    els.scoreBanner.textContent = '';

    els.modeBadge.textContent = 'Đang làm bài';
    els.modeBadge.classList.remove('is-review');
    els.headerActionBtn.textContent = 'Nộp bài';
    els.sidebarActionBtn.textContent = 'Nộp bài';
    els.mobileActionBtn.textContent = 'Nộp bài';
    els.sidebarReviewBtn.hidden = true;
    els.headerScorePill.hidden = true;
    els.headerScorePill.textContent = '';
    els.timerBox.hidden = false;

    closeConfirmSubmit();
    closeMobileDrawer();

    els.navPanelTitle.textContent = 'Khung chọn câu hỏi';
    els.navPanelSub.textContent = 'Chọn số câu để di chuyển nhanh';
    els.filterPendingBtn.textContent = 'Chưa làm';
    els.examMainHeading.textContent = 'Bài kiểm tra Địa lí 10 – ' + state.session.totalQuestions + ' câu hỏi';

    renderQuestions();
    renderNavGrid();
    renderLegend();
    syncFilterButtons();
    updateAllStatuses();
    startTimer();

    window.scrollTo({ top: 0, behavior: 'auto' });
    announce(
      'Đã bắt đầu phiên kiểm tra gồm ' + state.session.totalQuestions + ' câu hỏi, thời gian ' +
        (state.session.config.unlimitedTime ? 'không giới hạn.' : state.session.config.durationMinutes + ' phút.'),
      false
    );
  }

  function returnToStart() {
    clearTimer();
    closeConfirmSubmit();
    closeMobileDrawer();
    state.mode = 'start';
    document.title = 'Kiểm tra ôn tập cuối kì 1 – Địa lí 10';
    els.examScreen.hidden = true;
    els.startScreen.hidden = false;
    updateStartPreview();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function renderPartHeading(title, desc) {
    var box = el('div', 'part-heading');
    box.appendChild(el('h2', null, title));
    if (desc) box.appendChild(el('p', null, desc));
    return box;
  }

  function renderQuestions() {
    var container = els.questionsContainer;
    container.textContent = '';

    var currentPart = 0;
    var isReview = state.mode === 'review';
    var scaled = getScaledBreakdown(state.session.config);
    var ranges = state.session.ranges;

    state.session.questions.forEach(function (q) {
      if (q.part !== currentPart) {
        currentPart = q.part;
        var rangeText = formatRangeText(ranges[currentPart]);
        var pHead;
        if (currentPart === 1) {
          pHead = renderPartHeading(
            'PHẦN I: TRẮC NGHIỆM NHIỀU LỰA CHỌN',
            rangeText + ' · Chọn 1 đáp án đúng (A, B, C hoặc D) · ' +
              formatScore(scaled.p1Each) + ' điểm/câu (' + formatScore(scaled.p1Max) + ' điểm).'
          );
        } else if (currentPart === 2) {
          pHead = renderPartHeading(
            'PHẦN II: TRẮC NGHIỆM ĐÚNG – SAI',
            rangeText + ' · Mỗi câu gồm 4 ý a, b, c, d đã được đảo ngẫu nhiên · Đúng 1 ý: ' +
              formatScore(scaled.p2Levels[1]) + ' đ; 2 ý: ' + formatScore(scaled.p2Levels[2]) +
              ' đ; 3 ý: ' + formatScore(scaled.p2Levels[3]) + ' đ; 4 ý: ' + formatScore(scaled.p2Levels[4]) +
              ' đ (' + formatScore(scaled.p2Max) + ' điểm).'
          );
        } else {
          pHead = renderPartHeading(
            'PHẦN III: TRẢ LỜI NGẮN',
            rangeText + ' · Tính toán và nhập kết quả bằng số · ' +
              formatScore(scaled.p3Each) + ' điểm/câu (' + formatScore(scaled.p3Max) + ' điểm).'
          );
        }
        pHead.dataset.part = String(currentPart);
        container.appendChild(pHead);
      }

      var card = el('article', 'q-card');
      card.id = 'q-card-' + q.num;
      card.dataset.num = String(q.num);
      card.dataset.part = String(q.part);

      // Header row
      var qHeader = el('div', 'q-header');
      var qMeta = el('div', 'q-meta');
      var qTitle = el('h3', 'q-num', 'Câu ' + q.num);
      qTitle.id = 'q-title-' + q.num;
      qTitle.setAttribute('tabindex', '-1');
      qMeta.appendChild(qTitle);

      if (q.part === 1) {
        qMeta.appendChild(el('span', 'q-tag', q.sectionHeading + ' · ' + formatScore(scaled.p1Each) + ' đ'));
      } else if (q.part === 2) {
        qMeta.appendChild(el('span', 'q-tag', 'Đúng – Sai · Tối đa ' + formatScore(scaled.p2Each) + ' đ'));
      } else {
        qMeta.appendChild(el('span', 'q-tag', 'Trả lời ngắn · ' + formatScore(scaled.p3Each) + ' đ'));
      }

      var detail = isReview && state.gradeResult ? state.gradeResult.details[q.num] : null;
      if (detail) {
        var badge = el(
          'span',
          'q-result-badge ' + (detail.isFull ? 'is-ok' : 'is-err'),
          (detail.isFull ? 'Đúng · ' : (detail.points > 0 ? 'Thiếu ý · ' : 'Sai · ')) +
            formatScore(detail.points) + '/' + formatScore(detail.maxPoints) + ' đ'
        );
        qMeta.appendChild(badge);
        card.classList.add(detail.isFull ? 'is-graded-ok' : 'is-graded-err');
      }

      var pinBtn = el('button', 'pin-btn');
      pinBtn.type = 'button';
      pinBtn.dataset.pinNum = String(q.num);
      var isPinned = Boolean(state.pinned[q.num]);
      pinBtn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
      pinBtn.appendChild(createPinIconSvg());
      var pinLabel = el('span', 'pin-btn-text', isPinned ? 'Đã ghim' : 'Ghim câu hỏi');
      pinBtn.appendChild(pinLabel);
      pinBtn.setAttribute('aria-label', (isPinned ? 'Bỏ ghim câu ' : 'Ghim câu ') + q.num);
      if (isPinned) card.classList.add('is-pinned');

      pinBtn.addEventListener('click', function () {
        togglePin(q.num);
      });

      qHeader.appendChild(qMeta);
      qHeader.appendChild(pinBtn);
      card.appendChild(qHeader);

      // Body per part
      if (q.part === 1) {
        renderPart1Body(card, q, detail);
      } else if (q.part === 2) {
        renderPart2Body(card, q, detail);
      } else {
        renderPart3Body(card, q, detail);
      }

      container.appendChild(card);
    });

    applyPaperFilter();
  }

  function renderPart1Body(card, q, detail) {
    var stem = el('div', 'q-stem');
    stem.appendChild(el('p', null, q.text));
    card.appendChild(stem);

    var fieldset = el('fieldset', 'q-fieldset');
    var legend = el('legend', 'visually-hidden', 'Chọn đáp án cho Câu ' + q.num);
    fieldset.appendChild(legend);

    var optList = el('div', 'options-list');
    var currentChoice = state.answers[q.num];
    var isReview = state.mode === 'review';

    q.options.forEach(function (optText, idx) {
      var inputId = 'q' + q.num + '-opt' + idx;
      var label = el('label', 'option-label');
      label.setAttribute('for', inputId);

      var input = document.createElement('input');
      input.type = 'radio';
      input.id = inputId;
      input.name = 'q-' + q.num;
      input.value = String(idx);
      input.checked = currentChoice === idx;
      if (isReview) input.disabled = true;

      var statusTag = null;
      if (isReview) {
        label.classList.add('is-locked');
        if (idx === q.correctChoiceIndex) {
          label.classList.add('is-correct-choice');
          statusTag = el('span', 'option-status', 'Đáp án đúng');
        } else if (currentChoice === idx && idx !== q.correctChoiceIndex) {
          label.classList.add('is-wrong-choice');
          statusTag = el('span', 'option-status', 'Bạn chọn');
        }
      } else if (currentChoice === idx) {
        label.classList.add('is-selected');
      }

      input.addEventListener('change', function () {
        if (state.mode !== 'exam') return;
        state.answers[q.num] = idx;
        var siblingLabels = optList.querySelectorAll('.option-label');
        siblingLabels.forEach(function (lb, sIdx) {
          lb.classList.toggle('is-selected', sIdx === idx);
        });
        updateAllStatuses();
      });

      label.appendChild(input);
      label.appendChild(el('span', 'option-letter', OPTION_LETTERS[idx] + '.'));
      label.appendChild(el('span', 'option-text', optText));
      if (statusTag) label.appendChild(statusTag);
      optList.appendChild(label);
    });

    fieldset.appendChild(optList);
    card.appendChild(fieldset);

    if (isReview && detail) {
      var expBox = el('div', 'answer-explanation');
      var head = el('div', 'answer-explanation-head');
      head.appendChild(document.createTextNode('Đáp án đúng: '));
      head.appendChild(el('span', 'ans-val', OPTION_LETTERS[q.correctChoiceIndex] + '. ' + q.options[q.correctChoiceIndex]));
      expBox.appendChild(head);
      if (q.explanation) {
        expBox.appendChild(el('p', null, q.explanation));
      }
      card.appendChild(expBox);
    }
  }

  function renderPart2Body(card, q, detail) {
    var stem = el('div', 'q-stem');
    stem.appendChild(el('p', null, q.intro));
    card.appendChild(stem);

    if (q.paragraphs && q.paragraphs.length > 0) {
      var passage = el('div', 'q-passage');
      q.paragraphs.forEach(function (p) {
        passage.appendChild(el('p', null, p));
      });
      card.appendChild(passage);
    }

    if (q.table) {
      card.appendChild(buildDataTable(q.table, 'q' + q.num));
    }

    var isReview = state.mode === 'review';
    var tfList = el('div', 'tf-list');
    var ansMap = state.answers[q.num] && typeof state.answers[q.num] === 'object' ? state.answers[q.num] : {};

    q.statements.forEach(function (st, sIdx) {
      var row = el('div', 'tf-row');
      var stResult = detail ? detail.stmtResults[sIdx] : null;
      if (isReview && stResult) {
        row.classList.add(stResult.isOk ? 'is-stmt-ok' : 'is-stmt-err');
      }

      var textWrap = el('div', 'tf-text');
      textWrap.appendChild(el('span', 'tf-label-char', st.label));
      textWrap.appendChild(document.createTextNode(' ' + st.text));
      row.appendChild(textWrap);

      var controls = el('fieldset', 'tf-controls q-fieldset');
      controls.appendChild(el('legend', 'visually-hidden', 'Câu ' + q.num + ' ý ' + st.label));

      [
        { val: true, text: 'Đúng', code: 't' },
        { val: false, text: 'Sai', code: 'f' }
      ].forEach(function (opt) {
        var inputId = 'q' + q.num + '-s' + sIdx + '-' + opt.code;
        var label = el('label', 'tf-choice');
        label.setAttribute('for', inputId);

        var input = document.createElement('input');
        input.type = 'radio';
        input.id = inputId;
        input.name = 'q-' + q.num + '-s' + sIdx;
        input.value = opt.code;
        input.checked = ansMap[sIdx] === opt.val;
        if (isReview) {
          input.disabled = true;
          label.classList.add('is-locked');
        }
        if (ansMap[sIdx] === opt.val) {
          label.classList.add('is-selected');
        }

        input.addEventListener('change', function () {
          if (state.mode !== 'exam') return;
          if (!state.answers[q.num] || typeof state.answers[q.num] !== 'object') {
            state.answers[q.num] = {};
          }
          state.answers[q.num][sIdx] = opt.val;
          var siblings = controls.querySelectorAll('.tf-choice');
          siblings.forEach(function (lb) {
            var r = lb.querySelector('input');
            lb.classList.toggle('is-selected', Boolean(r && r.checked));
          });
          updateAllStatuses();
        });

        label.appendChild(input);
        label.appendChild(document.createTextNode(opt.text));
        controls.appendChild(label);
      });

      row.appendChild(controls);

      if (isReview && stResult) {
        var fb = el('div', 'tf-feedback');
        var tag = el(
          'span',
          'tf-feedback-tag ' + (stResult.isOk ? 'is-ok' : 'is-err'),
          'Đáp án: ' + (st.isTrue ? 'Đúng' : 'Sai') + (stResult.isOk ? ' (Đúng)' : stResult.userVal === null ? ' (Chưa chọn)' : ' (Chưa đúng)')
        );
        fb.appendChild(tag);
        if (st.explanation) {
          fb.appendChild(document.createTextNode('— ' + st.explanation));
        }
        row.appendChild(fb);
      }

      tfList.appendChild(row);
    });

    card.appendChild(tfList);
  }

  function renderPart3Body(card, q, detail) {
    var stem = el('div', 'q-stem');
    stem.appendChild(el('p', null, q.text));
    card.appendChild(stem);

    if (q.table) {
      card.appendChild(buildDataTable(q.table, 'q' + q.num));
    }

    if (q.afterText) {
      var after = el('div', 'q-stem');
      after.appendChild(el('p', null, q.afterText));
      card.appendChild(after);
    }

    var isReview = state.mode === 'review';
    var wrap = el('div', 'short-answer-wrap');
    var inputId = 'q' + q.num + '-input';
    var hintId = 'q' + q.num + '-hint';

    var label = el('label', 'short-answer-label', 'Đáp án của bạn:');
    label.setAttribute('for', inputId);
    var hint = el('span', 'short-answer-hint', 'Nhập kết quả bằng số (ví dụ: 17 hoặc 22,2)');
    hint.id = hintId;

    var input = document.createElement('input');
    input.type = 'text';
    input.id = inputId;
    input.className = 'short-answer-input';
    input.setAttribute('inputmode', 'decimal');
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-describedby', hintId);
    input.value = typeof state.answers[q.num] === 'string' ? state.answers[q.num] : '';
    if (isReview) {
      input.disabled = true;
    }

    input.addEventListener('input', function () {
      if (state.mode !== 'exam') return;
      state.answers[q.num] = input.value;
      updateAllStatuses();
    });

    wrap.appendChild(label);
    wrap.appendChild(hint);
    wrap.appendChild(input);
    card.appendChild(wrap);

    if (isReview && detail) {
      var expBox = el('div', 'answer-explanation');
      var head = el('div', 'answer-explanation-head');
      head.appendChild(document.createTextNode('Đáp án chuẩn: '));
      var ansText = q.displayAnswer + (q.unitNote ? ' ' + q.unitNote : '');
      head.appendChild(el('span', 'ans-val', ansText));
      if (!detail.isFull) {
        var userDisp = detail.userRaw && detail.userRaw.trim() ? detail.userRaw.trim() : '(để trống)';
        head.appendChild(document.createTextNode(' · Bạn nhập: ' + userDisp));
      }
      expBox.appendChild(head);

      if (q.steps && q.steps.length > 0) {
        var ul = el('ul', 'answer-steps');
        q.steps.forEach(function (step) {
          ul.appendChild(el('li', null, step));
        });
        expBox.appendChild(ul);
      }

      card.appendChild(expBox);
    }
  }

  function renderNavGrid() {
    var container = els.navGridContainer;
    container.textContent = '';

    var ranges = state.session.ranges;
    var groups = [
      { label: 'Phần I – ABCD', part: 1 },
      { label: 'Phần II – Đúng/Sai', part: 2 },
      { label: 'Phần III – Trả lời ngắn', part: 3 }
    ];

    groups.forEach(function (grp) {
      var r = ranges[grp.part];
      if (!r || r.count <= 0) return;

      var rangeNums = r.start === r.end ? String(r.start) : r.start + '–' + r.end;
      var gWrap = el('div', 'nav-group');
      gWrap.appendChild(el('div', 'nav-group-label', grp.label + ' (' + rangeNums + ')'));
      var grid = el('div', 'nav-grid');

      state.session.questions.forEach(function (q) {
        if (q.part !== grp.part) return;
        var btn = el('button', 'nav-cell', String(q.num));
        btn.type = 'button';
        btn.dataset.navNum = String(q.num);
        btn.addEventListener('click', function () {
          jumpToQuestion(q.num);
        });
        grid.appendChild(btn);
      });

      gWrap.appendChild(grid);
      container.appendChild(gWrap);
    });
  }

  function renderLegend() {
    var legend = els.navLegend;
    legend.textContent = '';

    var items = state.mode === 'review'
      ? [
          { cls: 'is-ok', text: 'Đủ điểm' },
          { cls: 'is-err', text: 'Sai / thiếu ý' },
          { cls: 'is-pinned', text: 'Đã ghim' }
        ]
      : [
          { cls: '', text: 'Chưa làm' },
          { cls: 'is-partial', text: 'Làm dở' },
          { cls: 'is-answered', text: 'Đã làm' },
          { cls: 'is-pinned', text: 'Đã ghim' }
        ];

    items.forEach(function (it) {
      var li = el('li', 'legend-item');
      li.appendChild(el('span', 'legend-swatch ' + it.cls));
      li.appendChild(document.createTextNode(it.text));
      legend.appendChild(li);
    });
  }

  function getCounts() {
    var full = 0;
    var partial = 0;
    var none = 0;
    var pinned = 0;

    state.session.questions.forEach(function (q) {
      var st = isQuestionAnsweredState(q, state.answers[q.num]);
      if (st === 'full') full++;
      else if (st === 'partial') partial++;
      else none++;
      if (state.pinned[q.num]) pinned++;
    });

    return { full: full, partial: partial, none: none, pinned: pinned, total: state.session.totalQuestions };
  }

  function updateAllStatuses() {
    if (!state.session) return;
    var counts = getCounts();
    els.headerAnswered.textContent = counts.full + '/' + counts.total;
    els.headerPinned.textContent = String(counts.pinned);

    var isReview = state.mode === 'review';
    if (isReview && state.gradeResult) {
      var correctTotal = state.gradeResult.part1.correct + state.gradeResult.part2.fullCount + state.gradeResult.part3.correct;
      els.mobileNavBtn.textContent = 'Xem đáp án (' + correctTotal + '/' + counts.total + ' đúng)';
    } else {
      els.mobileNavBtn.textContent = 'Câu hỏi (' + counts.full + '/' + counts.total + (counts.pinned > 0 ? ' · Ghim ' + counts.pinned : '') + ')';
    }
    var prevJumpVal = els.jumpSelect.value;
    els.jumpSelect.textContent = '';

    state.session.questions.forEach(function (q) {
      var isPinned = Boolean(state.pinned[q.num]);
      var ansState = isQuestionAnsweredState(q, state.answers[q.num]);
      var detail = isReview && state.gradeResult ? state.gradeResult.details[q.num] : null;

      // Update nav cell
      var cell = els.navGridContainer.querySelector('[data-nav-num="' + q.num + '"]');
      if (cell) {
        cell.classList.remove('is-answered', 'is-partial', 'is-ok', 'is-err', 'is-pinned', 'is-dimmed');
        if (isReview && detail) {
          cell.classList.add(detail.isFull ? 'is-ok' : 'is-err');
        } else {
          if (ansState === 'full') cell.classList.add('is-answered');
          else if (ansState === 'partial') cell.classList.add('is-partial');
        }
        if (isPinned) cell.classList.add('is-pinned');

        var statusWord = isReview && detail
          ? (detail.isFull ? 'đủ điểm' : (detail.points > 0 ? 'thiếu ý' : 'sai'))
          : (ansState === 'full' ? 'đã làm' : ansState === 'partial' ? 'làm dở' : 'chưa làm');
        cell.setAttribute('aria-label', 'Câu ' + q.num + ', ' + statusWord + (isPinned ? ', đã ghim' : ''));

        var matchesFilter = questionMatchesFilter(q);
        if (!matchesFilter) cell.classList.add('is-dimmed');
      }

      // Update jump select option
      var partLabel = q.part === 1 ? 'Phần I' : q.part === 2 ? 'Phần II' : 'Phần III';
      var optLabel = 'Câu ' + q.num + ' (' + partLabel + ')';
      var statusParts = [];
      if (isReview && detail) {
        statusParts.push(detail.isFull ? 'Đúng' : (detail.points > 0 ? 'Thiếu ý' : 'Sai'));
      } else if (ansState === 'full') {
        statusParts.push('Đã làm');
      } else if (ansState === 'partial') {
        statusParts.push('Làm dở');
      } else {
        statusParts.push('Chưa làm');
      }
      if (isPinned) statusParts.push('Đã ghim');

      var opt = document.createElement('option');
      opt.value = String(q.num);
      opt.textContent = optLabel + ' — ' + statusParts.join(' · ');
      els.jumpSelect.appendChild(opt);
    });

    if (prevJumpVal && els.jumpSelect.querySelector('option[value="' + prevJumpVal + '"]')) {
      els.jumpSelect.value = prevJumpVal;
    }

    applyPaperFilter();
  }

  function questionMatchesFilter(q) {
    if (state.filter === 'all') return true;
    if (state.filter === 'pinned') return Boolean(state.pinned[q.num]);
    if (state.filter === 'pending') {
      if (state.mode === 'review' && state.gradeResult) {
        return !state.gradeResult.details[q.num].isFull;
      }
      return isQuestionAnsweredState(q, state.answers[q.num]) !== 'full';
    }
    return true;
  }

  function applyPaperFilter() {
    if (!state.session) return;
    var visibleCount = 0;
    var partVisibleCounts = { 1: 0, 2: 0, 3: 0 };

    state.session.questions.forEach(function (q) {
      var card = document.getElementById('q-card-' + q.num);
      if (!card) return;
      var show = questionMatchesFilter(q);
      card.hidden = !show;
      if (show) {
        visibleCount++;
        partVisibleCounts[q.part]++;
      }
    });

    var partHeadings = els.questionsContainer.querySelectorAll('.part-heading');
    partHeadings.forEach(function (ph) {
      var p = Number(ph.dataset.part);
      ph.hidden = partVisibleCounts[p] === 0;
    });

    if (visibleCount === 0) {
      els.emptyFilterMsg.hidden = false;
      if (state.filter === 'pinned') {
        els.emptyFilterText.textContent = 'Chưa có câu hỏi nào được ghim.';
      } else if (state.mode === 'review') {
        els.emptyFilterText.textContent = 'Tất cả câu hỏi đều đạt điểm tối đa.';
      } else {
        els.emptyFilterText.textContent = 'Bạn đã trả lời tất cả câu hỏi.';
      }
    } else {
      els.emptyFilterMsg.hidden = true;
    }
  }

  function setFilter(nextFilter) {
    state.filter = nextFilter;
    syncFilterButtons();
    updateAllStatuses();
    if (window.innerWidth <= 959 && state.mode !== 'start') {
      closeMobileDrawer();
    }
  }

  function syncFilterButtons() {
    els.filterTabs.forEach(function (btn) {
      var active = btn.dataset.filter === state.filter;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function togglePin(num) {
    var next = !state.pinned[num];
    state.pinned[num] = next;

    var card = document.getElementById('q-card-' + num);
    if (card) {
      card.classList.toggle('is-pinned', next);
      var btn = card.querySelector('.pin-btn');
      if (btn) {
        btn.setAttribute('aria-pressed', next ? 'true' : 'false');
        btn.setAttribute('aria-label', (next ? 'Bỏ ghim câu ' : 'Ghim câu ') + num);
        var txt = btn.querySelector('.pin-btn-text');
        if (txt) txt.textContent = next ? 'Đã ghim' : 'Ghim câu hỏi';
      }
    }

    updateAllStatuses();
    announce((next ? 'Đã ghim câu ' : 'Đã bỏ ghim câu ') + num + '.', false);
  }

  function openMobileDrawer() {
    if (!els.navColumn) return;
    els.navColumn.classList.add('is-drawer-open');
    els.mobileNavBackdrop.hidden = false;
    els.mobileNavBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileDrawer() {
    if (!els.navColumn) return;
    els.navColumn.classList.remove('is-drawer-open');
    els.mobileNavBackdrop.hidden = true;
    els.mobileNavBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleMobileDrawer() {
    if (els.navColumn.classList.contains('is-drawer-open')) {
      closeMobileDrawer();
    } else {
      openMobileDrawer();
    }
  }

  function jumpToQuestion(num) {
    if (!state.session) return;
    var q = state.session.questions.find(function (item) { return item.num === num; });
    if (!q) return;

    closeMobileDrawer();

    if (!questionMatchesFilter(q)) {
      state.filter = 'all';
      syncFilterButtons();
      updateAllStatuses();
    }

    els.jumpSelect.value = String(num);

    var card = document.getElementById('q-card-' + num);
    if (!card) return;

    var prevTarget = els.questionsContainer.querySelector('.q-card.is-target');
    if (prevTarget) prevTarget.classList.remove('is-target');
    card.classList.add('is-target');

    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var titleEl = document.getElementById('q-title-' + num);
    if (titleEl) {
      titleEl.focus({ preventScroll: true });
    }

    if (targetHighlightTimer) clearTimeout(targetHighlightTimer);
    targetHighlightTimer = setTimeout(function () {
      card.classList.remove('is-target');
    }, 1800);
  }

  function openConfirmSubmit() {
    if (state.mode !== 'exam') return;
    closeMobileDrawer();

    var counts = getCounts();
    var incomplete = counts.none + counts.partial;

    els.dialogDesc.textContent = incomplete > 0
      ? 'Bạn vẫn còn câu chưa hoàn thành. Bạn có chắc muốn nộp bài ngay bây giờ?'
      : 'Bạn đã trả lời đầy đủ tất cả câu hỏi. Sau khi nộp bài, hệ thống sẽ chấm điểm và hiển thị đáp án chi tiết.';

    els.dialogStats.textContent = '';
    var rows = [
      'Đã hoàn thành: ' + counts.full + '/' + counts.total + ' câu',
      'Chưa làm / làm dở: ' + incomplete + ' câu' + (counts.partial > 0 ? ' (trong đó ' + counts.partial + ' câu Đúng–Sai làm dở)' : ''),
      'Câu đang ghim: ' + counts.pinned + ' câu'
    ];
    rows.forEach(function (t) {
      els.dialogStats.appendChild(el('li', null, t));
    });

    lastFocusedBeforeModal = document.activeElement;
    els.confirmModal.hidden = false;
    if (els.cancelSubmitBtn) {
      els.cancelSubmitBtn.focus();
    }
  }

  function closeConfirmSubmit(restoreFocus) {
    if (!els.confirmModal || els.confirmModal.hidden) return;
    els.confirmModal.hidden = true;
    if (restoreFocus && lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      try {
        lastFocusedBeforeModal.focus();
      } catch (e) {
        // Ignore focus restore error if element is detached/hidden
      }
    }
    lastFocusedBeforeModal = null;
  }

  function renderScoreBanner() {
    var r = state.gradeResult;
    var banner = els.scoreBanner;
    banner.textContent = '';
    banner.hidden = false;

    var top = el('div', 'score-banner-top');
    var left = el('div');
    left.appendChild(el('h2', 'score-banner-title', 'Kết quả bài kiểm tra'));
    var bannerTitle = left.querySelector('h2');
    bannerTitle.id = 'score-banner-title';

    var meta = el('div', 'score-banner-meta');
    meta.appendChild(el('span', null, 'Thời gian làm bài: ' + formatTime(state.elapsedSec)));
    meta.appendChild(el('span', null, 'Số câu đã ghim: ' + getCounts().pinned));
    left.appendChild(meta);

    if (state.autoTimeout) {
      left.appendChild(el('p', 'timeout-note', 'Đã hết thời gian ' + state.session.config.durationMinutes + ' phút. Hệ thống tự động nộp bài và chấm điểm.'));
    }

    var totalBox = el('div', 'score-total-box');
    totalBox.appendChild(el('span', 'score-total-label', 'Tổng điểm'));
    var scoreLine = el('div', 'score-total-num', formatScore(r.totalPoints));
    scoreLine.appendChild(el('span', 'score-total-max', ' / 10,00'));
    totalBox.appendChild(scoreLine);

    top.appendChild(left);
    top.appendChild(totalBox);
    banner.appendChild(top);

    var breakdown = el('div', 'score-breakdown');
    var parts = [];
    if (r.part1.total > 0) {
      parts.push({
        label: 'Phần I – Trắc nghiệm ABCD',
        val: formatScore(r.part1.points) + ' / ' + formatScore(r.part1.maxPoints) + ' đ',
        detail: 'Đúng ' + r.part1.correct + '/' + r.part1.total + ' câu'
      });
    }
    if (r.part2.total > 0) {
      parts.push({
        label: 'Phần II – Đúng / Sai',
        val: formatScore(r.part2.points) + ' / ' + formatScore(r.part2.maxPoints) + ' đ',
        detail: 'Đúng ' + r.part2.stmtCorrect + '/' + r.part2.stmtTotal + ' ý (' + r.part2.fullCount + '/' + r.part2.total + ' câu trọn vẹn)'
      });
    }
    if (r.part3.total > 0) {
      parts.push({
        label: 'Phần III – Trả lời ngắn',
        val: formatScore(r.part3.points) + ' / ' + formatScore(r.part3.maxPoints) + ' đ',
        detail: 'Đúng ' + r.part3.correct + '/' + r.part3.total + ' câu'
      });
    }

    parts.forEach(function (p) {
      var item = el('div', 'score-part-item');
      item.appendChild(el('span', 'score-part-label', p.label));
      item.appendChild(el('strong', 'score-part-val', p.val));
      item.appendChild(el('span', 'score-part-detail', p.detail));
      breakdown.appendChild(item);
    });

    banner.appendChild(breakdown);

    var actions = el('div', 'score-banner-actions');
    var retryBtn = el('button', 'btn btn-primary', 'Làm đề mới (cùng cấu hình)');
    retryBtn.type = 'button';
    retryBtn.addEventListener('click', startNewExam);
    var cfgBtn = el('button', 'btn btn-secondary', 'Đổi cấu hình đề');
    cfgBtn.type = 'button';
    cfgBtn.addEventListener('click', returnToStart);
    actions.appendChild(retryBtn);
    actions.appendChild(cfgBtn);
    banner.appendChild(actions);
  }

  function submitExam(opts) {
    if (state.mode !== 'exam') return;
    clearTimer();
    closeConfirmSubmit(false);
    closeMobileDrawer();

    var autoTimeout = Boolean(opts && opts.autoTimeout);
    state.autoTimeout = autoTimeout;
    var rawElapsed = Math.max(0, Math.round((Date.now() - state.startedAt) / 1000));
    if (state.unlimitedTime) {
      state.elapsedSec = rawElapsed;
    } else {
      state.elapsedSec = autoTimeout ? state.durationSec : Math.min(state.durationSec, rawElapsed);
    }
    state.mode = 'review';
    state.filter = 'all';
    state.gradeResult = gradeExam(state.session, state.answers);

    var formattedTotal = formatScore(state.gradeResult.totalPoints);
    document.title = 'Kết quả: ' + formattedTotal + '/10 | Địa lí 10';
    els.modeBadge.textContent = 'Đã nộp bài – Xem đáp án';
    els.modeBadge.classList.add('is-review');
    els.headerActionBtn.textContent = 'Làm đề mới';
    els.sidebarActionBtn.textContent = 'Làm đề mới';
    els.mobileActionBtn.textContent = 'Làm đề mới';
    els.sidebarReviewBtn.hidden = false;
    els.headerScorePill.textContent = formattedTotal + ' / 10 đ';
    els.headerScorePill.hidden = false;
    els.timerBox.hidden = true;

    els.navPanelTitle.textContent = 'Khung chọn đáp án';
    els.navPanelSub.textContent = 'Chọn số câu để xem đáp án và giải thích';
    els.filterPendingBtn.textContent = 'Chưa đúng';
    els.examMainHeading.textContent = 'Kết quả và đáp án chi tiết bài kiểm tra Địa lí 10';

    renderScoreBanner();
    renderQuestions();
    renderLegend();
    syncFilterButtons();
    updateAllStatuses();

    window.scrollTo({ top: 0, behavior: 'smooth' });
    announce(
      (autoTimeout ? 'Hết giờ, bài đã được tự động nộp. ' : 'Đã nộp bài thành công. ') +
        'Điểm số của bạn là ' + formatScore(state.gradeResult.totalPoints) + ' trên 10,00 điểm.',
      true
    );
  }

  // Event bindings
  els.startBtn.addEventListener('click', startNewExam);

  els.presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyPreset(btn.dataset.preset);
    });
  });

  els.stepperBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.getElementById(btn.dataset.target);
      if (!target || target.disabled) return;
      var step = Number(btn.dataset.step) || 0;
      var min = Number(target.min);
      var max = Number(target.max);
      var current = Number(target.value);
      if (!Number.isFinite(current)) current = min;
      var next = Math.min(max, Math.max(min, Math.round(current + step)));
      target.value = String(next);
      syncConfigFromInputs();
    });
  });

  [els.cfgP1, els.cfgP2, els.cfgP3, els.cfgMinutes].forEach(function (input) {
    input.addEventListener('input', syncConfigFromInputs);
    input.addEventListener('change', clampConfigInputs);
  });

  els.cfgUnlimited.addEventListener('change', function () {
    syncConfigFromInputs();
  });

  updateStartPreview();

  els.headerActionBtn.addEventListener('click', function () {
    if (state.mode === 'exam') openConfirmSubmit();
    else startNewExam();
  });

  els.sidebarActionBtn.addEventListener('click', function () {
    if (state.mode === 'exam') openConfirmSubmit();
    else startNewExam();
  });

  els.mobileActionBtn.addEventListener('click', function () {
    if (state.mode === 'exam') openConfirmSubmit();
    else startNewExam();
  });

  els.mobileNavBtn.addEventListener('click', toggleMobileDrawer);
  els.closeNavDrawerBtn.addEventListener('click', closeMobileDrawer);
  els.mobileNavBackdrop.addEventListener('click', closeMobileDrawer);

  els.sidebarReviewBtn.addEventListener('click', returnToStart);

  els.jumpSelect.addEventListener('change', function () {
    var num = Number(els.jumpSelect.value);
    if (Number.isInteger(num) && num >= 1) {
      jumpToQuestion(num);
    }
  });

  els.filterTabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      setFilter(btn.dataset.filter);
    });
  });

  els.resetFilterBtn.addEventListener('click', function () {
    setFilter('all');
  });

  els.cancelSubmitBtn.addEventListener('click', function () {
    closeConfirmSubmit(true);
  });

  els.closeConfirmXBtn.addEventListener('click', function () {
    closeConfirmSubmit(true);
  });

  els.confirmModalBackdrop.addEventListener('click', function () {
    closeConfirmSubmit(true);
  });

  els.confirmSubmitBtn.addEventListener('click', function () {
    closeConfirmSubmit(false);
    submitExam({ autoTimeout: false });
  });

  document.addEventListener('keydown', function (e) {
    if (!els.confirmModal.hidden) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeConfirmSubmit(true);
        return;
      }
      if (e.key === 'Tab') {
        var focusable = [els.closeConfirmXBtn, els.cancelSubmitBtn, els.confirmSubmitBtn].filter(Boolean);
        if (focusable.length === 0) return;
        var first = focusable[0];
        var last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
      return;
    }

    if (e.key === 'Escape' && els.navColumn.classList.contains('is-drawer-open')) {
      closeMobileDrawer();
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
