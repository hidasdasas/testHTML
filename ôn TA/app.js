/* ==========================================================================
   LMS Kiểm tra Tiếng Anh 10 – Logic tạo đề, Reading giữ đoạn văn, chấm 2 đáp án & tự luận
   ========================================================================== */
(function (root) {
  'use strict';

  var WARN_THRESHOLD_SEC = 120;
  var DEFAULT_CONFIG = {
    part1Count: 20,
    part2Count: 10,
    part3Count: 6,
    part4Count: 4,
    durationMinutes: 45,
    unlimitedTime: false
  };
  var PRESETS = {
    standard: { part1Count: 20, part2Count: 10, part3Count: 6, part4Count: 4, durationMinutes: 45, unlimitedTime: false },
    mid: { part1Count: 16, part2Count: 8, part3Count: 4, part4Count: 2, durationMinutes: 30, unlimitedTime: false },
    quick: { part1Count: 10, part2Count: 5, part3Count: 3, part4Count: 2, durationMinutes: 20, unlimitedTime: false },
    full: { part1Count: 67, part2Count: 37, part3Count: 21, part4Count: 23, durationMinutes: 90, unlimitedTime: false }
  };
  var OPTION_LETTERS = ['A', 'B', 'C', 'D'];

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

  function clampInt(val, min, max, fallback) {
    var n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    n = Math.round(n);
    if (n < min) return min;
    if (n > max) return max;
    return n;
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

  function normalizeEnglishText(raw) {
    if (typeof raw !== 'string') return '';
    var s = raw
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .toLowerCase()
      .trim();

    // Strip trailing sentence punctuation
    s = s.replace(/[.!?]+$/g, '').trim();

    // Safe contractions expansion (preserves possessives like people's / Lan's)
    s = s
      .replace(/\bit's\b/g, 'it is')
      .replace(/\bthat's\b/g, 'that is')
      .replace(/\bthere's\b/g, 'there is')
      .replace(/\bwhat's\b/g, 'what is')
      .replace(/\bi'm\b/g, 'i am')
      .replace(/\bi've\b/g, 'i have')
      .replace(/\bwe've\b/g, 'we have')
      .replace(/\bthey've\b/g, 'they have')
      .replace(/\byou've\b/g, 'you have')
      .replace(/\bwe're\b/g, 'we are')
      .replace(/\bthey're\b/g, 'they are')
      .replace(/\byou're\b/g, 'you are')
      .replace(/\bcan't\b/g, 'cannot')
      .replace(/\bwon't\b/g, 'will not')
      .replace(/\b(is|are|was|were|do|does|did|have|has|had|would|could|should)n't\b/g, '$1 not');

    // Title abbreviations & UK/US spelling normalization
    s = s
      .replace(/\bmr\./g, 'mr')
      .replace(/\bmrs\./g, 'mrs')
      .replace(/\bms\./g, 'ms')
      .replace(/\borganise\b/g, 'organize')
      .replace(/\borganised\b/g, 'organized')
      .replace(/\brealised\b/g, 'realized')
      .replace(/\brealise\b/g, 'realize')
      .replace(/\bprogrammes\b/g, 'programs')
      .replace(/\bprogramme\b/g, 'program')
      .replace(/\btravelling\b/g, 'traveling')
      .replace(/\bfavourite\b/g, 'favorite')
      .replace(/\bhonour\b/g, 'honor')
      .replace(/\bcolour\b/g, 'color');

    // Clean whitespace around commas and collapse spaces
    s = s.replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim();
    return s;
  }

  function getBankLimits(bank) {
    var p1Max = bank && Array.isArray(bank.part1)
      ? bank.part1.reduce(function (sum, sec) { return sum + (Array.isArray(sec.questions) ? sec.questions.length : 0); }, 0)
      : 0;
    var p2Max = bank && Array.isArray(bank.part2)
      ? bank.part2.reduce(function (sum, p) { return sum + (Array.isArray(p.questions) ? p.questions.length : 0); }, 0)
      : 0;
    var p3Max = bank && Array.isArray(bank.part3)
      ? bank.part3.reduce(function (sum, sec) { return sum + (Array.isArray(sec.questions) ? sec.questions.length : 0); }, 0)
      : 0;
    var p4Max = bank && Array.isArray(bank.part4)
      ? bank.part4.reduce(function (sum, sec) { return sum + (Array.isArray(sec.questions) ? sec.questions.length : 0); }, 0)
      : 0;
    return { p1Max: p1Max, p2Max: p2Max, p3Max: p3Max, p4Max: p4Max };
  }

  function normalizeConfig(raw, bank) {
    var limits = getBankLimits(bank);
    var src = raw || {};
    var part1Count = clampInt(src.part1Count, 0, limits.p1Max, Math.min(DEFAULT_CONFIG.part1Count, limits.p1Max));
    var part2Count = clampInt(src.part2Count, 0, limits.p2Max, Math.min(DEFAULT_CONFIG.part2Count, limits.p2Max));
    var part3Count = clampInt(src.part3Count, 0, limits.p3Max, Math.min(DEFAULT_CONFIG.part3Count, limits.p3Max));
    var part4Count = clampInt(src.part4Count, 0, limits.p4Max, Math.min(DEFAULT_CONFIG.part4Count, limits.p4Max));
    var durationMinutes = clampInt(src.durationMinutes, 1, 180, DEFAULT_CONFIG.durationMinutes);
    var unlimitedTime = Boolean(src.unlimitedTime);
    return {
      part1Count: part1Count,
      part2Count: part2Count,
      part3Count: part3Count,
      part4Count: part4Count,
      durationMinutes: durationMinutes,
      unlimitedTime: unlimitedTime,
      totalQuestions: part1Count + part2Count + part3Count + part4Count
    };
  }

  function allocateQuotas(sections, count) {
    var totalAvailable = sections.reduce(function (sum, sec) { return sum + sec.questions.length; }, 0);
    if (count <= 0) return sections.map(function () { return 0; });
    if (count >= totalAvailable) return sections.map(function (sec) { return sec.questions.length; });

    var alloc = [];
    var remainders = [];
    var assigned = 0;

    sections.forEach(function (sec, idx) {
      var cap = sec.questions.length;
      var ideal = (count * cap) / totalAvailable;
      var base = Math.min(cap, Math.floor(ideal));
      alloc.push(base);
      assigned += base;
      remainders.push({ idx: idx, rem: ideal - base, tie: Math.random(), cap: cap });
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

  function toScaledHundredths(earnedUnits, totalUnits) {
    if (totalUnits <= 0) return 0;
    return Math.round((earnedUnits * 1000) / totalUnits);
  }

  function mapMcqQuestion(q, num, part, extra) {
    var tagged = q.options.map(function (text, idx) {
      var pos = q.acceptedIndices.indexOf(idx);
      return {
        text: text,
        isPrimary: pos === 0,
        isAccepted: pos !== -1
      };
    });
    var finalOpts = q.noShuffleOptions ? tagged : shuffle(tagged);
    var acceptedChoiceIndices = [];
    var primaryChoiceIndex = 0;

    finalOpts.forEach(function (o, i) {
      if (o.isPrimary) primaryChoiceIndex = i;
      if (o.isAccepted) acceptedChoiceIndices.push(i);
    });
    // Ensure primary is always first in acceptedChoiceIndices
    acceptedChoiceIndices.sort(function (a, b) {
      return (a === primaryChoiceIndex ? -1 : b === primaryChoiceIndex ? 1 : a - b);
    });

    var out = {
      num: num,
      part: part,
      bankId: q.id,
      sectionHeading: q.sectionHeading || '',
      instruction: q.instruction || '',
      textHtml: q.textHtml || '',
      utterances: q.utterances || null,
      letterFrame: q.letterFrame || null,
      options: finalOpts.map(function (o) { return o.text; }),
      primaryChoiceIndex: primaryChoiceIndex,
      acceptedChoiceIndices: acceptedChoiceIndices,
      explanation: q.explanation || ''
    };
    if (extra) {
      Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    }
    return out;
  }

  function generateSession(bank, rawConfig) {
    if (!bank || !Array.isArray(bank.part1) || !Array.isArray(bank.part2) || !Array.isArray(bank.part3) || !Array.isArray(bank.part4)) {
      throw new Error('Ngân hàng câu hỏi Tiếng Anh không hợp lệ.');
    }
    var config = normalizeConfig(rawConfig, bank);
    if (config.totalQuestions < 1) {
      throw new Error('Vui lòng chọn ít nhất 1 câu hỏi.');
    }

    var questions = [];
    var passages = {};
    var displayNum = 1;
    var ranges = {
      1: { start: 0, end: 0, count: 0 },
      2: { start: 0, end: 0, count: 0 },
      3: { start: 0, end: 0, count: 0 },
      4: { start: 0, end: 0, count: 0 }
    };

    // Part I: stratified proportional draw across 5 subsections
    var p1Quotas = allocateQuotas(bank.part1, config.part1Count);
    var p1Picked = [];
    bank.part1.forEach(function (sec, idx) {
      var qCount = p1Quotas[idx] || 0;
      if (qCount <= 0) return;
      shuffle(sec.questions).slice(0, qCount).forEach(function (q) {
        p1Picked.push(q);
      });
    });
    if (p1Picked.length > 0) {
      ranges[1].start = displayNum;
      p1Picked.forEach(function (q) {
        questions.push(mapMcqQuestion(q, displayNum++, 1));
      });
      ranges[1].end = displayNum - 1;
      ranges[1].count = p1Picked.length;
    }

    // Part II: Reading passages kept contiguous and sequential
    if (config.part2Count > 0) {
      var shuffledPassages = shuffle(bank.part2);
      var remaining = config.part2Count;
      ranges[2].start = displayNum;
      for (var pIdx = 0; pIdx < shuffledPassages.length && remaining > 0; pIdx++) {
        var passage = shuffledPassages[pIdx];
        var take = Math.min(remaining, passage.questions.length);
        passages[passage.id] = {
          id: passage.id,
          title: passage.title,
          instruction: passage.instruction,
          paragraphsHtml: passage.paragraphsHtml
        };
        for (var qIdx = 0; qIdx < take; qIdx++) {
          questions.push(mapMcqQuestion(passage.questions[qIdx], displayNum++, 2, {
            passageId: passage.id,
            sectionHeading: passage.title
          }));
        }
        remaining -= take;
      }
      ranges[2].end = displayNum - 1;
      ranges[2].count = config.part2Count - remaining;
    }

    // Part III: Word Form & Verb Form
    var p3Quotas = allocateQuotas(bank.part3, config.part3Count);
    var p3Picked = [];
    bank.part3.forEach(function (sec, idx) {
      var qCount = p3Quotas[idx] || 0;
      if (qCount <= 0) return;
      shuffle(sec.questions).slice(0, qCount).forEach(function (q) {
        p3Picked.push(Object.assign({ subSection: sec.heading }, q));
      });
    });
    if (p3Picked.length > 0) {
      ranges[3].start = displayNum;
      p3Picked.forEach(function (q) {
        questions.push({
          num: displayNum++,
          part: 3,
          bankId: q.id,
          subSection: q.subSection,
          text: q.text,
          rootWord: q.rootWord || '',
          acceptedAnswers: q.acceptedAnswers.slice(),
          explanation: q.explanation || ''
        });
      });
      ranges[3].end = displayNum - 1;
      ranges[3].count = p3Picked.length;
    }

    // Part IV: Rewrite & Sentence Building
    var p4Quotas = allocateQuotas(bank.part4, config.part4Count);
    var p4Picked = [];
    bank.part4.forEach(function (sec, idx) {
      var qCount = p4Quotas[idx] || 0;
      if (qCount <= 0) return;
      shuffle(sec.questions).slice(0, qCount).forEach(function (q) {
        p4Picked.push(Object.assign({ subSection: sec.heading }, q));
      });
    });
    if (p4Picked.length > 0) {
      ranges[4].start = displayNum;
      p4Picked.forEach(function (q) {
        questions.push({
          num: displayNum++,
          part: 4,
          bankId: q.id,
          subSection: q.subSection,
          prompt: q.prompt,
          starter: q.starter || '',
          cue: q.cue || '',
          acceptedAnswers: q.acceptedAnswers.slice(),
          explanation: q.explanation || ''
        });
      });
      ranges[4].end = displayNum - 1;
      ranges[4].count = p4Picked.length;
    }

    return {
      questions: questions,
      passages: passages,
      totalQuestions: questions.length,
      config: config,
      ranges: ranges
    };
  }

  function isQuestionAnsweredState(q, answer) {
    if (q.part === 1 || q.part === 2) {
      return typeof answer === 'number' ? 'full' : 'none';
    }
    return typeof answer === 'string' && answer.trim().length > 0 ? 'full' : 'none';
  }

  function checkWrittenAnswer(q, userRaw) {
    var raw = typeof userRaw === 'string' ? userRaw : '';
    var normUser = normalizeEnglishText(raw);
    if (!normUser) return false;

    var acceptedNorms = q.acceptedAnswers.map(normalizeEnglishText);
    if (acceptedNorms.indexOf(normUser) !== -1) return true;

    // For Rewrite items with a starter prefix, also allow typing only the continuation
    if (q.starter) {
      var combined = normalizeEnglishText(q.starter + ' ' + raw);
      if (acceptedNorms.indexOf(combined) !== -1) return true;
    }
    return false;
  }

  function gradeExam(session, answers) {
    var stats = {
      1: { correct: 0, total: 0 },
      2: { correct: 0, total: 0 },
      3: { correct: 0, total: 0 },
      4: { correct: 0, total: 0 }
    };
    var totalCorrect = 0;
    var totalQ = session.questions.length;
    var details = {};

    session.questions.forEach(function (q) {
      var ans = answers[q.num];
      stats[q.part].total++;
      var isOk = false;

      if (q.part === 1 || q.part === 2) {
        isOk = typeof ans === 'number' && q.acceptedChoiceIndices.indexOf(ans) !== -1;
        details[q.num] = {
          part: q.part,
          isFull: isOk,
          isAltAccepted: isOk && ans !== q.primaryChoiceIndex,
          userAnswer: typeof ans === 'number' ? ans : null,
          points: toScaledHundredths(isOk ? 1 : 0, totalQ),
          maxPoints: toScaledHundredths(1, totalQ)
        };
      } else {
        var raw = typeof ans === 'string' ? ans : '';
        isOk = checkWrittenAnswer(q, raw);
        details[q.num] = {
          part: q.part,
          isFull: isOk,
          userRaw: raw,
          points: toScaledHundredths(isOk ? 1 : 0, totalQ),
          maxPoints: toScaledHundredths(1, totalQ)
        };
      }

      if (isOk) {
        stats[q.part].correct++;
        totalCorrect++;
      }
    });

    return {
      totalPoints: toScaledHundredths(totalCorrect, totalQ),
      maxPoints: totalQ > 0 ? 1000 : 0,
      totalCorrect: totalCorrect,
      totalQuestions: totalQ,
      part1: {
        correct: stats[1].correct,
        total: stats[1].total,
        points: toScaledHundredths(stats[1].correct, totalQ),
        maxPoints: toScaledHundredths(stats[1].total, totalQ)
      },
      part2: {
        correct: stats[2].correct,
        total: stats[2].total,
        points: toScaledHundredths(stats[2].correct, totalQ),
        maxPoints: toScaledHundredths(stats[2].total, totalQ)
      },
      part3: {
        correct: stats[3].correct,
        total: stats[3].total,
        points: toScaledHundredths(stats[3].correct, totalQ),
        maxPoints: toScaledHundredths(stats[3].total, totalQ)
      },
      part4: {
        correct: stats[4].correct,
        total: stats[4].total,
        points: toScaledHundredths(stats[4].correct, totalQ),
        maxPoints: toScaledHundredths(stats[4].total, totalQ)
      },
      details: details
    };
  }

  root.ENGLISH_LMS_CORE = {
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    PRESETS: PRESETS,
    getBankLimits: getBankLimits,
    normalizeConfig: normalizeConfig,
    allocateQuotas: allocateQuotas,
    normalizeEnglishText: normalizeEnglishText,
    checkWrittenAnswer: checkWrittenAnswer,
    generateSession: generateSession,
    gradeExam: gradeExam,
    toScaledHundredths: toScaledHundredths,
    formatScore: formatScore,
    formatTime: formatTime,
    isQuestionAnsweredState: isQuestionAnsweredState
  };

  if (typeof document === 'undefined' || !root.ENGLISH_BANK) {
    return;
  }

  // ========================================================================
  // Browser UI Controller
  // ========================================================================
  var state = {
    mode: 'start',
    config: normalizeConfig(DEFAULT_CONFIG, root.ENGLISH_BANK),
    session: null,
    answers: {},
    pinned: {},
    filter: 'all',
    deadline: 0,
    startedAt: 0,
    durationSec: DEFAULT_CONFIG.durationMinutes * 60,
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
    cfgP4: document.getElementById('cfg-p4'),
    cfgMinutes: document.getElementById('cfg-minutes'),
    cfgMinDec: document.getElementById('cfg-min-dec'),
    cfgMinInc: document.getElementById('cfg-min-inc'),
    cfgUnlimited: document.getElementById('cfg-unlimited'),
    cfgError: document.getElementById('cfg-error'),
    cfgP1Hint: document.getElementById('cfg-p1-hint'),
    cfgP2Hint: document.getElementById('cfg-p2-hint'),
    cfgP3Hint: document.getElementById('cfg-p3-hint'),
    cfgP4Hint: document.getElementById('cfg-p4-hint'),
    tblP1Count: document.getElementById('tbl-p1-count'),
    tblP1Pts: document.getElementById('tbl-p1-pts'),
    tblP2Count: document.getElementById('tbl-p2-count'),
    tblP2Pts: document.getElementById('tbl-p2-pts'),
    tblP3Count: document.getElementById('tbl-p3-count'),
    tblP3Pts: document.getElementById('tbl-p3-pts'),
    tblP4Count: document.getElementById('tbl-p4-count'),
    tblP4Pts: document.getElementById('tbl-p4-pts'),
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
    setTimeout(function () { node.textContent = msg; }, 20);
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
      var remainingSec = Math.ceil((state.deadline - Date.now()) / 1000);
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
    var limits = getBankLimits(root.ENGLISH_BANK);
    els.cfgP1.max = String(limits.p1Max);
    els.cfgP2.max = String(limits.p2Max);
    els.cfgP3.max = String(limits.p3Max);
    els.cfgP4.max = String(limits.p4Max);
    els.cfgP1Hint.textContent = '0–' + limits.p1Max + ' câu';
    els.cfgP2Hint.textContent = '0–' + limits.p2Max + ' câu';
    els.cfgP3Hint.textContent = '0–' + limits.p3Max + ' câu';
    els.cfgP4Hint.textContent = '0–' + limits.p4Max + ' câu';

    var cfg = state.config;
    var tot = cfg.totalQuestions;

    els.cfgMinutes.disabled = cfg.unlimitedTime;
    els.cfgMinDec.disabled = cfg.unlimitedTime;
    els.cfgMinInc.disabled = cfg.unlimitedTime;

    els.specDuration.textContent = cfg.unlimitedTime ? 'Không giới hạn' : cfg.durationMinutes + ' phút';
    els.specTotalQuestions.textContent = tot + ' câu';
    els.specScale.textContent = tot > 0 ? '10,00 điểm' : '0,00 điểm';

    els.tblP1Count.textContent = cfg.part1Count + ' câu';
    els.tblP1Pts.textContent = formatScore(toScaledHundredths(cfg.part1Count, tot)) + ' đ';
    els.tblP2Count.textContent = cfg.part2Count + ' câu';
    els.tblP2Pts.textContent = formatScore(toScaledHundredths(cfg.part2Count, tot)) + ' đ';
    els.tblP3Count.textContent = cfg.part3Count + ' câu';
    els.tblP3Pts.textContent = formatScore(toScaledHundredths(cfg.part3Count, tot)) + ' đ';
    els.tblP4Count.textContent = cfg.part4Count + ' câu';
    els.tblP4Pts.textContent = formatScore(toScaledHundredths(cfg.part4Count, tot)) + ' đ';

    var invalid = tot < 1;
    els.cfgError.hidden = !invalid;
    els.startBtn.disabled = invalid;

    els.presetBtns.forEach(function (btn) {
      var p = PRESETS[btn.dataset.preset];
      var match = Boolean(
        p &&
        p.part1Count === cfg.part1Count &&
        p.part2Count === cfg.part2Count &&
        p.part3Count === cfg.part3Count &&
        p.part4Count === cfg.part4Count &&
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
      part4Count: els.cfgP4.value,
      durationMinutes: els.cfgMinutes.value,
      unlimitedTime: els.cfgUnlimited.checked
    }, root.ENGLISH_BANK);
    updateStartPreview();
  }

  function clampConfigInputs() {
    syncConfigFromInputs();
    els.cfgP1.value = String(state.config.part1Count);
    els.cfgP2.value = String(state.config.part2Count);
    els.cfgP3.value = String(state.config.part3Count);
    els.cfgP4.value = String(state.config.part4Count);
    els.cfgMinutes.value = String(state.config.durationMinutes);
  }

  function applyPreset(key) {
    var p = PRESETS[key];
    if (!p) return;
    state.config = normalizeConfig(p, root.ENGLISH_BANK);
    els.cfgP1.value = String(state.config.part1Count);
    els.cfgP2.value = String(state.config.part2Count);
    els.cfgP3.value = String(state.config.part3Count);
    els.cfgP4.value = String(state.config.part4Count);
    els.cfgMinutes.value = String(state.config.durationMinutes);
    els.cfgUnlimited.checked = state.config.unlimitedTime;
    updateStartPreview();
  }

  function formatRangeText(range) {
    if (!range || range.count <= 0) return '';
    return range.start === range.end ? 'Câu ' + range.start : 'Câu ' + range.start + '–' + range.end;
  }

  function startNewExam() {
    if (state.mode === 'start') clampConfigInputs();
    if (state.config.totalQuestions < 1) {
      updateStartPreview();
      return;
    }

    clearTimer();
    state.mode = 'exam';
    state.session = generateSession(root.ENGLISH_BANK, state.config);
    state.answers = {};
    state.pinned = {};
    state.filter = 'all';
    state.gradeResult = null;
    state.autoTimeout = false;
    state.elapsedSec = 0;

    document.title = 'Đang làm bài | Kiểm tra Tiếng Anh 10';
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

    closeConfirmSubmit(false);
    closeMobileDrawer();

    els.navPanelTitle.textContent = 'Khung chọn câu hỏi';
    els.navPanelSub.textContent = 'Chọn số câu để di chuyển nhanh';
    els.filterPendingBtn.textContent = 'Chưa làm';
    els.examMainHeading.textContent = 'Bài kiểm tra Tiếng Anh 10 – ' + state.session.totalQuestions + ' câu hỏi';

    renderQuestions();
    renderNavGrid();
    renderLegend();
    syncFilterButtons();
    updateAllStatuses();
    startTimer();

    window.scrollTo({ top: 0, behavior: 'auto' });
    announce(
      'Đã bắt đầu bài kiểm tra Tiếng Anh 10 gồm ' + state.session.totalQuestions + ' câu hỏi, thời gian ' +
        (state.session.config.unlimitedTime ? 'không giới hạn.' : state.session.config.durationMinutes + ' phút.'),
      false
    );
  }

  function returnToStart() {
    clearTimer();
    closeConfirmSubmit(false);
    closeMobileDrawer();
    state.mode = 'start';
    document.title = 'Kiểm tra ôn tập cuối kì 1 – Tiếng Anh 10';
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

  function renderReadingPassage(passage) {
    var box = el('section', 'reading-passage-box');
    box.dataset.passageId = passage.id;
    box.setAttribute('aria-label', 'Đoạn văn đọc hiểu: ' + passage.title);
    if (passage.instruction) {
      box.appendChild(el('p', 'reading-passage-inst', passage.instruction));
    }
    box.appendChild(el('h3', 'reading-passage-title', passage.title));
    var body = el('div', 'reading-passage-body');
    passage.paragraphsHtml.forEach(function (html) {
      var p = document.createElement('p');
      p.innerHTML = html;
      body.appendChild(p);
    });
    box.appendChild(body);
    return box;
  }

  function renderQuestions() {
    var container = els.questionsContainer;
    container.textContent = '';

    var currentPart = 0;
    var lastPassageId = null;
    var isReview = state.mode === 'review';
    var tot = state.session.totalQuestions;
    var ranges = state.session.ranges;
    var ptsEachStr = formatScore(toScaledHundredths(1, tot));

    state.session.questions.forEach(function (q) {
      if (q.part !== currentPart) {
        currentPart = q.part;
        lastPassageId = null;
        var rangeText = formatRangeText(ranges[currentPart]);
        var partPtsStr = formatScore(toScaledHundredths(ranges[currentPart].count, tot));
        var pHead;
        if (currentPart === 1) {
          pHead = renderPartHeading(
            'PHẦN I: TRẮC NGHIỆM TỪ VỰNG, NGỮ PHÁP & SẮP XẾP',
            rangeText + ' · Chọn 1 đáp án đúng (A, B, C hoặc D) · ~' + ptsEachStr + ' đ/câu (' + partPtsStr + ' đ).'
          );
        } else if (currentPart === 2) {
          pHead = renderPartHeading(
            'PHẦN II: ĐỌC HIỂU (READING)',
            rangeText + ' · Đọc đoạn văn / thông báo và chọn đáp án đúng · ~' + ptsEachStr + ' đ/câu (' + partPtsStr + ' đ).'
          );
        } else if (currentPart === 3) {
          pHead = renderPartHeading(
            'PHẦN III: TỰ LUẬN ĐIỀN TỪ (WORD FORM & VERB FORM)',
            rangeText + ' · Điền dạng đúng của từ hoặc động từ trong ngoặc · ~' + ptsEachStr + ' đ/câu (' + partPtsStr + ' đ).'
          );
        } else {
          pHead = renderPartHeading(
            'PHẦN IV: TỰ LUẬN VIẾT CÂU (REWRITE & SENTENCE BUILDING)',
            rangeText + ' · Viết lại câu không đổi nghĩa hoặc hoàn thành câu từ gợi ý · ~' + ptsEachStr + ' đ/câu (' + partPtsStr + ' đ).'
          );
        }
        pHead.dataset.part = String(currentPart);
        container.appendChild(pHead);
      }

      if (q.part === 2 && q.passageId && q.passageId !== lastPassageId) {
        lastPassageId = q.passageId;
        container.appendChild(renderReadingPassage(state.session.passages[q.passageId]));
      }

      var card = el('article', 'q-card');
      card.id = 'q-card-' + q.num;
      card.dataset.num = String(q.num);
      card.dataset.part = String(q.part);
      if (q.passageId) card.dataset.passageId = q.passageId;

      var qHeader = el('div', 'q-header');
      var qMeta = el('div', 'q-meta');
      var qTitle = el('h3', 'q-num', 'Câu ' + q.num);
      qTitle.id = 'q-title-' + q.num;
      qTitle.setAttribute('tabindex', '-1');
      qMeta.appendChild(qTitle);

      var tagLabel = q.part === 1 ? q.sectionHeading : q.part === 2 ? 'Reading' : q.subSection;
      qMeta.appendChild(el('span', 'q-tag', tagLabel + ' · ~' + ptsEachStr + ' đ'));

      if ((q.part === 1 || q.part === 2) && q.acceptedChoiceIndices.length > 1) {
        qMeta.appendChild(el('span', 'dual-badge', 'Chấp nhận 2 đáp án'));
      } else if ((q.part === 3 || q.part === 4) && q.acceptedAnswers.length > 1) {
        qMeta.appendChild(el('span', 'dual-badge', 'Nhiều cách đúng'));
      }

      var detail = isReview && state.gradeResult ? state.gradeResult.details[q.num] : null;
      if (detail) {
        var badgeText = detail.isFull
          ? (detail.isAltAccepted ? 'Đúng (Đ/A chấp nhận thêm)' : 'Đúng')
          : 'Chưa đúng';
        var badge = el('span', 'q-result-badge ' + (detail.isFull ? 'is-ok' : 'is-err'), badgeText);
        qMeta.appendChild(badge);
        card.classList.add(detail.isFull ? 'is-graded-ok' : 'is-graded-err');
      }

      var pinBtn = el('button', 'pin-btn');
      pinBtn.type = 'button';
      pinBtn.dataset.pinNum = String(q.num);
      var isPinned = Boolean(state.pinned[q.num]);
      pinBtn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
      pinBtn.appendChild(createPinIconSvg());
      pinBtn.appendChild(el('span', 'pin-btn-text', isPinned ? 'Đã ghim' : 'Ghim câu hỏi'));
      pinBtn.setAttribute('aria-label', (isPinned ? 'Bỏ ghim câu ' : 'Ghim câu ') + q.num);
      if (isPinned) card.classList.add('is-pinned');
      pinBtn.addEventListener('click', function () { togglePin(q.num); });

      qHeader.appendChild(qMeta);
      qHeader.appendChild(pinBtn);
      card.appendChild(qHeader);

      if (q.part === 1 || q.part === 2) {
        renderMcqBody(card, q, detail);
      } else if (q.part === 3) {
        renderPart3Body(card, q, detail);
      } else {
        renderPart4Body(card, q, detail);
      }

      container.appendChild(card);
    });

    applyPaperFilter();
  }

  function renderMcqBody(card, q, detail) {
    if (q.instruction) {
      card.appendChild(el('p', 'q-instruction', q.instruction));
    }
    var stem = el('div', 'q-stem');
    var p = document.createElement('p');
    p.innerHTML = q.textHtml;
    stem.appendChild(p);
    card.appendChild(stem);

    if (q.utterances && q.utterances.length > 0) {
      var box = el('div', 'q-passage');
      if (q.letterFrame && q.letterFrame.greeting) {
        box.appendChild(el('p', 'letter-greeting', q.letterFrame.greeting));
      }
      q.utterances.forEach(function (line) {
        box.appendChild(el('p', 'utterance-item', line));
      });
      if (q.letterFrame && q.letterFrame.closing) {
        box.appendChild(el('p', 'letter-closing', q.letterFrame.closing));
      }
      card.appendChild(box);
    }

    var fieldset = el('fieldset', 'q-fieldset');
    fieldset.appendChild(el('legend', 'visually-hidden', 'Chọn đáp án cho Câu ' + q.num));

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
      var isPrimary = idx === q.primaryChoiceIndex;
      var isAccepted = q.acceptedChoiceIndices.indexOf(idx) !== -1;

      if (isReview) {
        label.classList.add('is-locked');
        if (isPrimary) {
          label.classList.add('is-correct-choice');
          statusTag = el('span', 'option-status', q.acceptedChoiceIndices.length > 1 ? 'Đáp án chính' : 'Đáp án đúng');
        } else if (isAccepted) {
          label.classList.add('is-alt-choice');
          statusTag = el('span', 'option-status', 'Chấp nhận thêm');
        } else if (currentChoice === idx) {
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
      head.appendChild(el('span', 'ans-val', OPTION_LETTERS[q.primaryChoiceIndex] + '. ' + q.options[q.primaryChoiceIndex]));
      if (q.acceptedChoiceIndices.length > 1) {
        q.acceptedChoiceIndices.slice(1).forEach(function (altIdx) {
          head.appendChild(document.createTextNode(' · Chấp nhận thêm: '));
          head.appendChild(el('span', 'ans-alt', OPTION_LETTERS[altIdx] + '. ' + q.options[altIdx]));
        });
      }
      expBox.appendChild(head);
      if (q.explanation) {
        expBox.appendChild(el('p', 'answer-exp-text', q.explanation));
      }
      card.appendChild(expBox);
    }
  }

  function renderPart3Body(card, q, detail) {
    var stem = el('div', 'q-stem');
    stem.appendChild(el('p', null, q.text));
    card.appendChild(stem);

    var isReview = state.mode === 'review';
    var wrap = el('div', 'essay-wrap');
    var inputId = 'q' + q.num + '-input';
    var hintId = 'q' + q.num + '-hint';

    var label = el('label', 'essay-label', 'Từ / cụm động từ cần điền:');
    label.setAttribute('for', inputId);
    var hint = el('span', 'essay-hint', 'Gõ phần từ điền vào chỗ trống (không phân biệt chữ hoa/thường)' + (q.rootWord ? ' · Từ gốc: ' + q.rootWord : ''));
    hint.id = hintId;

    var input = document.createElement('input');
    input.type = 'text';
    input.id = inputId;
    input.className = 'essay-input';
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('aria-describedby', hintId);
    input.value = typeof state.answers[q.num] === 'string' ? state.answers[q.num] : '';
    if (isReview) input.disabled = true;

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
      renderWrittenFeedback(card, q, detail);
    }
  }

  function renderPart4Body(card, q, detail) {
    var stem = el('div', 'q-stem');
    stem.appendChild(el('p', null, q.prompt));
    card.appendChild(stem);

    var isReview = state.mode === 'review';
    var wrap = el('div', 'essay-wrap');
    var inputId = 'q' + q.num + '-input';
    var hintId = 'q' + q.num + '-hint';

    if (q.starter || q.cue) {
      var metaRow = el('div', 'essay-meta-row');
      if (q.starter) {
        metaRow.appendChild(document.createTextNode('Gợi ý mở đầu: '));
        metaRow.appendChild(el('span', 'essay-starter-pill', q.starter + ' ...'));
      }
      if (q.cue) {
        metaRow.appendChild(document.createTextNode('Từ nối gợi ý: '));
        metaRow.appendChild(el('span', 'essay-starter-pill', q.cue));
      }
      wrap.appendChild(metaRow);
    }

    var label = el('label', 'essay-label', 'Câu trả lời của bạn:');
    label.setAttribute('for', inputId);
    var hint = el(
      'span',
      'essay-hint',
      q.starter
        ? 'Bạn có thể gõ cả câu bắt đầu bằng "' + q.starter + '" HOẶC chỉ gõ phần viết tiếp đều được chấm đúng.'
        : 'Gõ câu hoàn chỉnh bằng tiếng Anh (chấp nhận cả dạng viết tắt/đầy đủ).'
    );
    hint.id = hintId;

    var textarea = document.createElement('textarea');
    textarea.id = inputId;
    textarea.className = 'essay-textarea';
    textarea.rows = 2;
    textarea.setAttribute('autocomplete', 'off');
    textarea.setAttribute('spellcheck', 'false');
    textarea.setAttribute('aria-describedby', hintId);
    textarea.value = typeof state.answers[q.num] === 'string' ? state.answers[q.num] : '';
    if (isReview) textarea.disabled = true;

    textarea.addEventListener('input', function () {
      if (state.mode !== 'exam') return;
      state.answers[q.num] = textarea.value;
      updateAllStatuses();
    });

    wrap.appendChild(label);
    wrap.appendChild(hint);
    wrap.appendChild(textarea);
    card.appendChild(wrap);

    if (isReview && detail) {
      renderWrittenFeedback(card, q, detail);
    }
  }

  function renderWrittenFeedback(card, q, detail) {
    var expBox = el('div', 'answer-explanation');
    var head = el('div', 'answer-explanation-head');
    head.appendChild(document.createTextNode('Đáp án chuẩn: '));
    head.appendChild(el('span', 'ans-val', q.acceptedAnswers[0]));
    if (!detail.isFull) {
      var userDisp = detail.userRaw && detail.userRaw.trim() ? detail.userRaw.trim() : '(để trống)';
      head.appendChild(document.createTextNode(' · Bạn nhập: ' + userDisp));
    }
    expBox.appendChild(head);

    if (q.acceptedAnswers.length > 1) {
      var ul = el('ul', 'answer-alts-list');
      q.acceptedAnswers.slice(1).forEach(function (alt) {
        ul.appendChild(el('li', null, 'Chấp nhận thêm: ' + alt));
      });
      expBox.appendChild(ul);
    }

    if (q.explanation) {
      expBox.appendChild(el('p', 'answer-exp-text', q.explanation));
    }
    card.appendChild(expBox);
  }

  function renderNavGrid() {
    var container = els.navGridContainer;
    container.textContent = '';

    var ranges = state.session.ranges;
    var groups = [
      { label: 'Phần I – Trắc nghiệm', part: 1 },
      { label: 'Phần II – Đọc hiểu', part: 2 },
      { label: 'Phần III – Điền từ', part: 3 },
      { label: 'Phần IV – Viết câu', part: 4 }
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
        btn.addEventListener('click', function () { jumpToQuestion(q.num); });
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
          { cls: 'is-ok', text: 'Đúng' },
          { cls: 'is-err', text: 'Chưa đúng' },
          { cls: 'is-pinned', text: 'Đã ghim' }
        ]
      : [
          { cls: '', text: 'Chưa làm' },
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
    var none = 0;
    var pinned = 0;
    state.session.questions.forEach(function (q) {
      if (isQuestionAnsweredState(q, state.answers[q.num]) === 'full') full++;
      else none++;
      if (state.pinned[q.num]) pinned++;
    });
    return { full: full, none: none, pinned: pinned, total: state.session.totalQuestions };
  }

  function updateAllStatuses() {
    if (!state.session) return;
    var counts = getCounts();
    els.headerAnswered.textContent = counts.full + '/' + counts.total;
    els.headerPinned.textContent = String(counts.pinned);

    var isReview = state.mode === 'review';
    if (isReview && state.gradeResult) {
      els.mobileNavBtn.textContent = 'Xem đáp án (' + state.gradeResult.totalCorrect + '/' + counts.total + ' đúng)';
    } else {
      els.mobileNavBtn.textContent = 'Câu hỏi (' + counts.full + '/' + counts.total + (counts.pinned > 0 ? ' · Ghim ' + counts.pinned : '') + ')';
    }

    var prevJumpVal = els.jumpSelect.value;
    els.jumpSelect.textContent = '';

    state.session.questions.forEach(function (q) {
      var isPinned = Boolean(state.pinned[q.num]);
      var ansState = isQuestionAnsweredState(q, state.answers[q.num]);
      var detail = isReview && state.gradeResult ? state.gradeResult.details[q.num] : null;

      var cell = els.navGridContainer.querySelector('[data-nav-num="' + q.num + '"]');
      if (cell) {
        cell.classList.remove('is-answered', 'is-ok', 'is-err', 'is-pinned', 'is-dimmed');
        if (isReview && detail) {
          cell.classList.add(detail.isFull ? 'is-ok' : 'is-err');
        } else if (ansState === 'full') {
          cell.classList.add('is-answered');
        }
        if (isPinned) cell.classList.add('is-pinned');

        var statusWord = isReview && detail
          ? (detail.isFull ? 'đúng' : 'chưa đúng')
          : (ansState === 'full' ? 'đã làm' : 'chưa làm');
        cell.setAttribute('aria-label', 'Câu ' + q.num + ', ' + statusWord + (isPinned ? ', đã ghim' : ''));

        if (!questionMatchesFilter(q)) cell.classList.add('is-dimmed');
      }

      var partLabel = q.part === 1 ? 'Phần I' : q.part === 2 ? 'Reading' : q.part === 3 ? 'Điền từ' : 'Viết câu';
      var statusParts = [];
      if (isReview && detail) statusParts.push(detail.isFull ? 'Đúng' : 'Chưa đúng');
      else statusParts.push(ansState === 'full' ? 'Đã làm' : 'Chưa làm');
      if (isPinned) statusParts.push('Đã ghim');

      var opt = document.createElement('option');
      opt.value = String(q.num);
      opt.textContent = 'Câu ' + q.num + ' (' + partLabel + ') — ' + statusParts.join(' · ');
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
    var partVisible = { 1: 0, 2: 0, 3: 0, 4: 0 };
    var passageVisible = {};

    state.session.questions.forEach(function (q) {
      var card = document.getElementById('q-card-' + q.num);
      if (!card) return;
      var show = questionMatchesFilter(q);
      card.hidden = !show;
      if (show) {
        visibleCount++;
        partVisible[q.part]++;
        if (q.passageId) passageVisible[q.passageId] = true;
      }
    });

    els.questionsContainer.querySelectorAll('.part-heading').forEach(function (ph) {
      ph.hidden = partVisible[Number(ph.dataset.part)] === 0;
    });

    // Keep reading passage visible whenever at least 1 of its questions is visible
    els.questionsContainer.querySelectorAll('.reading-passage-box').forEach(function (pb) {
      pb.hidden = !passageVisible[pb.dataset.passageId];
    });

    if (visibleCount === 0) {
      els.emptyFilterMsg.hidden = false;
      if (state.filter === 'pinned') {
        els.emptyFilterText.textContent = 'Chưa có câu hỏi nào được ghim.';
      } else if (state.mode === 'review') {
        els.emptyFilterText.textContent = 'Tất cả câu hỏi đều đúng!';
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
    els.navColumn.classList.add('is-drawer-open');
    els.mobileNavBackdrop.hidden = false;
    els.mobileNavBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMobileDrawer() {
    els.navColumn.classList.remove('is-drawer-open');
    els.mobileNavBackdrop.hidden = true;
    els.mobileNavBtn.setAttribute('aria-expanded', 'false');
  }

  function toggleMobileDrawer() {
    if (els.navColumn.classList.contains('is-drawer-open')) closeMobileDrawer();
    else openMobileDrawer();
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
    var prev = els.questionsContainer.querySelector('.q-card.is-target');
    if (prev) prev.classList.remove('is-target');
    card.classList.add('is-target');
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    var titleEl = document.getElementById('q-title-' + num);
    if (titleEl) titleEl.focus({ preventScroll: true });
    if (targetHighlightTimer) clearTimeout(targetHighlightTimer);
    targetHighlightTimer = setTimeout(function () { card.classList.remove('is-target'); }, 1800);
  }

  function openConfirmSubmit() {
    if (state.mode !== 'exam') return;
    closeMobileDrawer();
    var counts = getCounts();
    els.dialogDesc.textContent = counts.none > 0
      ? 'Bạn vẫn còn câu chưa hoàn thành. Bạn có chắc muốn nộp bài ngay bây giờ?'
      : 'Bạn đã trả lời đầy đủ tất cả câu hỏi. Sau khi nộp bài, hệ thống sẽ chấm điểm và hiển thị đáp án chi tiết.';
    els.dialogStats.textContent = '';
    [
      'Đã hoàn thành: ' + counts.full + '/' + counts.total + ' câu',
      'Chưa làm: ' + counts.none + ' câu',
      'Câu đang ghim: ' + counts.pinned + ' câu'
    ].forEach(function (t) { els.dialogStats.appendChild(el('li', null, t)); });
    lastFocusedBeforeModal = document.activeElement;
    els.confirmModal.hidden = false;
    els.cancelSubmitBtn.focus();
  }

  function closeConfirmSubmit(restoreFocus) {
    if (!els.confirmModal || els.confirmModal.hidden) return;
    els.confirmModal.hidden = true;
    if (restoreFocus && lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      try { lastFocusedBeforeModal.focus(); } catch (e) {}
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
    var title = el('h2', 'score-banner-title', 'Kết quả bài kiểm tra');
    title.id = 'score-banner-title';
    left.appendChild(title);

    var meta = el('div', 'score-banner-meta');
    meta.appendChild(el('span', null, 'Thời gian làm bài: ' + formatTime(state.elapsedSec)));
    meta.appendChild(el('span', null, 'Đúng: ' + r.totalCorrect + '/' + r.totalQuestions + ' câu'));
    meta.appendChild(el('span', null, 'Đã ghim: ' + getCounts().pinned));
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
    [
      { label: 'Phần I – Trắc nghiệm', data: r.part1 },
      { label: 'Phần II – Đọc hiểu', data: r.part2 },
      { label: 'Phần III – Điền từ', data: r.part3 },
      { label: 'Phần IV – Viết câu', data: r.part4 }
    ].forEach(function (entry) {
      if (entry.data.total <= 0) return;
      var item = el('div', 'score-part-item');
      item.appendChild(el('span', 'score-part-label', entry.label));
      item.appendChild(el('strong', 'score-part-val', formatScore(entry.data.points) + ' / ' + formatScore(entry.data.maxPoints) + ' đ'));
      item.appendChild(el('span', 'score-part-detail', 'Đúng ' + entry.data.correct + '/' + entry.data.total + ' câu'));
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
    state.elapsedSec = state.unlimitedTime ? rawElapsed : (autoTimeout ? state.durationSec : Math.min(state.durationSec, rawElapsed));
    state.mode = 'review';
    state.filter = 'all';
    state.gradeResult = gradeExam(state.session, state.answers);

    var formattedTotal = formatScore(state.gradeResult.totalPoints);
    document.title = 'Kết quả: ' + formattedTotal + '/10 | Tiếng Anh 10';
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
    els.examMainHeading.textContent = 'Kết quả và đáp án chi tiết bài kiểm tra Tiếng Anh 10';

    renderScoreBanner();
    renderQuestions();
    renderLegend();
    syncFilterButtons();
    updateAllStatuses();

    window.scrollTo({ top: 0, behavior: 'smooth' });
    announce(
      (autoTimeout ? 'Hết giờ, bài đã được tự động nộp. ' : 'Đã nộp bài thành công. ') +
        'Điểm số của bạn là ' + formattedTotal + ' trên 10,00 điểm.',
      true
    );
  }

  // Bindings
  els.startBtn.addEventListener('click', startNewExam);
  els.presetBtns.forEach(function (btn) {
    btn.addEventListener('click', function () { applyPreset(btn.dataset.preset); });
  });
  els.stepperBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.getElementById(btn.dataset.target);
      if (!target || target.disabled) return;
      var step = Number(btn.dataset.step) || 0;
      var min = Number(target.min);
      var max = Number(target.max);
      var cur = Number(target.value);
      if (!Number.isFinite(cur)) cur = min;
      target.value = String(Math.min(max, Math.max(min, Math.round(cur + step))));
      syncConfigFromInputs();
    });
  });
  [els.cfgP1, els.cfgP2, els.cfgP3, els.cfgP4, els.cfgMinutes].forEach(function (input) {
    input.addEventListener('input', syncConfigFromInputs);
    input.addEventListener('change', clampConfigInputs);
  });
  els.cfgUnlimited.addEventListener('change', syncConfigFromInputs);

  [els.headerActionBtn, els.sidebarActionBtn, els.mobileActionBtn].forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (state.mode === 'exam') openConfirmSubmit();
      else startNewExam();
    });
  });

  els.mobileNavBtn.addEventListener('click', toggleMobileDrawer);
  els.closeNavDrawerBtn.addEventListener('click', closeMobileDrawer);
  els.mobileNavBackdrop.addEventListener('click', closeMobileDrawer);
  els.sidebarReviewBtn.addEventListener('click', returnToStart);
  els.jumpSelect.addEventListener('change', function () {
    var num = Number(els.jumpSelect.value);
    if (Number.isInteger(num) && num >= 1) jumpToQuestion(num);
  });
  els.filterTabs.forEach(function (btn) {
    btn.addEventListener('click', function () { setFilter(btn.dataset.filter); });
  });
  els.resetFilterBtn.addEventListener('click', function () { setFilter('all'); });

  els.cancelSubmitBtn.addEventListener('click', function () { closeConfirmSubmit(true); });
  els.closeConfirmXBtn.addEventListener('click', function () { closeConfirmSubmit(true); });
  els.confirmModalBackdrop.addEventListener('click', function () { closeConfirmSubmit(true); });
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

  updateStartPreview();
})(typeof window !== 'undefined' ? window : globalThis);
