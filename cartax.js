// 자동차세 계산 — 확인일 2026-12-06, 출처: 지방세법 127·128·150·151조, 시행령 122·125조 (국가법령정보센터)
var RULES = {
  ccRate: { biz: [[1000, 18], [1600, 18], [2000, 19], [2500, 19], [Infinity, 24]], own: [[1000, 80], [1600, 140], [Infinity, 200]] }, // 127조①1호 cc당 원
  other: { biz: 20000, own: 100000 }, // 127조①3호 그 밖의 승용(전기·수소차 등) 연세액
  rate: 0.05,   // 128조③ 연납 이자율 = 시행령 125조⑥ 100분의 5 (2024-12-31 개정, 기한 없음)
  edu: 0.3      // 151조①7호 지방교육세 = 비영업용 승용 자동차세액의 30%
};
var floor10 = function (n) { return Math.floor(n / 10 + 1e-9) * 10; }; // shortcut: 위택스 10원 미만 절사 관행(가정), 고지서와 10원 차이 가능
var leap = function (y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; };
function daysAfter(y, m, d) { return Math.round((Date.UTC(y, 11, 31) - Date.UTC(y, m - 1, d)) / 864e5); } // 기한 다음 날~12/31 일수

// 시행령 122조②: 등록월 1~6월이면 과세연도-연도+1, 7~12월이면 1기분 과세연도-연도, 2기분 +1
function carAge(regY, regM, taxY) { var b = taxY - regY; return regM <= 6 ? [b + 1, b + 1] : [b, b + 1]; }

// o = { kind:'cc'|'other', biz:bool, cc, regY, regM, taxY }
function carTax(o) {
  var use = o.biz ? 'biz' : 'own', A;
  if (o.kind === 'other') A = RULES.other[use];
  else { var t = RULES.ccRate[use]; for (var i = 0; i < t.length; i++) if (o.cc <= t[i][0]) { A = o.cc * t[i][1]; break; } }
  var age = carAge(o.regY, o.regM, o.taxY), cut = [0, 0];
  var half = [A / 2, A / 2];
  if (o.kind === 'cc' && !o.biz) // 127조①2호: 비영업용 배기량 승용만 차령 경감, n은 2~12
    half = age.map(function (n, k) { var m = Math.min(Math.max(n, 2), 12); cut[k] = (m - 2) * 5; return A / 2 - A / 2 * 0.05 * (m - 2); });
  half = half.map(floor10);
  var tax = half[0] + half[1], eduRate = o.biz ? 0 : RULES.edu;
  var edu = function (v) { return floor10(v * eduRate); };
  var total = tax + edu(half[0]) + edu(half[1]);
  var y = o.taxY, den = leap(y) ? 366 : 365;
  // 128조③ 연납 4개 시기. pay = 그해 자동차세+교육세 총부담(6·9월은 1기분 정상 납부 포함)
  function prepay(label, base, ratio, before) {
    var ded = base * ratio * RULES.rate, cur = floor10(base - ded);
    var pay = before + cur + edu(cur);
    return { label: label, ded: base - cur, pay: pay, save: total - pay };
  }
  var first = half[0] + edu(half[0]);
  var plans = [
    prepay('1월 (1/16~1/31)', tax, daysAfter(y, 1, 31) / den, 0),
    prepay('3월 (3/16~3/31)', tax, daysAfter(y, 3, 31) / den, 0),
    prepay('6월 (6/16~6/30)', half[1], 1, first),
    prepay('9월 (9/16~9/30)', half[1], daysAfter(y, 9, 30) / 184, first)
  ];
  return { annualBase: A, age: age, cut: cut, half: half, tax: tax, edu: total - tax, total: total, plans: plans, small: total < 100000 };
}
if (typeof module !== 'undefined') module.exports = { carTax: carTax, carAge: carAge };

// 검증: node cartax.js
if (typeof require !== 'undefined' && require.main === module) {
  var a = require('assert'), x, base = { kind: 'cc', biz: false, taxY: 2027 };
  var c = function (p) { return carTax(Object.assign({}, base, p)); };
  // 1) 2,000cc 신차: 400,000 + 교육세 120,000 = 520,000
  x = c({ cc: 2000, regY: 2026, regM: 3 }); a.deepStrictEqual([x.tax, x.edu, x.total], [400000, 120000, 520000]);
  // 2) 1,998cc: 399,600 + 119,880 = 519,480
  x = c({ cc: 1998, regY: 2026, regM: 3 }); a.strictEqual(x.total, 519480);
  // 경계: 1,000cc 80원, 1,001cc 140원, 1,600cc 140원, 1,601cc 200원
  a.strictEqual(c({ cc: 1000, regY: 2026, regM: 1 }).tax, 80000); a.strictEqual(c({ cc: 1001, regY: 2026, regM: 1 }).tax, 140140);
  a.strictEqual(c({ cc: 1600, regY: 2026, regM: 1 }).tax, 224000); a.strictEqual(c({ cc: 1601, regY: 2026, regM: 1 }).tax, 320200);
  // 3) 2021년 3월 등록 → 2027 차령 7, 25% 경감: 300,000 + 90,000 = 390,000
  x = c({ cc: 2000, regY: 2021, regM: 3 }); a.deepStrictEqual(x.age, [7, 7]); a.strictEqual(x.total, 390000);
  // 4) 2021년 8월 등록 → 1기분 차령 6(20%) 160,000, 2기분 7(25%) 150,000 → 310,000 + 93,000
  x = c({ cc: 2000, regY: 2021, regM: 8 }); a.deepStrictEqual(x.half, [160000, 150000]); a.strictEqual(x.total, 403000);
  // 5) 2010년 등록: 12년 넘으면 12년으로 보고 50% 경감 → 260,000
  a.strictEqual(c({ cc: 2000, regY: 2010, regM: 5 }).total, 260000);
  // 2025년 12월 등록: 1기분 차령 2(경감 없음) 200,000, 2기분 차령 3(5%) 190,000 → 390,000 + 117,000
  a.strictEqual(c({ cc: 2000, regY: 2025, regM: 12 }).total, 507000);
  // 6) 전기차(그 밖의 승용) 비영업: 100,000 + 30,000, 차령 경감 없음
  x = c({ kind: 'other', regY: 2015, regM: 1 }); a.deepStrictEqual([x.tax, x.edu, x.total], [100000, 30000, 130000]);
  // 영업용 2,000cc: 19원, 교육세 없음
  x = c({ biz: true, cc: 2000, regY: 2015, regM: 1 }); a.deepStrictEqual([x.tax, x.edu], [38000, 0]);
  // 7) 1월 연납 2,000cc 신차: 400,000×334/365×5% = 18,301.4 → 381,690 + 114,500 = 496,190 (절감 23,810)
  x = c({ cc: 2000, regY: 2026, regM: 3 }); a.strictEqual(x.plans[0].pay, 496190); a.strictEqual(x.plans[0].save, 23810);
  // 3월: 275/365×5% → 400,000-15,068.4 = 384,931.5 → 384,930 + 115,470 = 500,400
  a.strictEqual(x.plans[1].pay, 500400);
  // 6월: 1기분 260,000 정상 + 2기분 200,000×0.95=190,000 + 57,000 = 507,000
  a.strictEqual(x.plans[2].pay, 507000);
  // 9월: 2기분 × 92/184 × 5% = 2.5% → 195,000 + 58,500 + 260,000 = 513,500
  a.strictEqual(x.plans[3].pay, 513500);
  // 실효 공제율 약 4.575% (110 정부민원안내 '약 4.57%'와 일치)
  a.ok(Math.abs(18301.37 / 400000 - 0.04575) < 1e-4);
  // 윤년 2028: 2/1~12/31 = 335일, 분모 366
  x = carTax({ kind: 'cc', biz: false, cc: 2000, regY: 2027, regM: 3, taxY: 2028 }); a.strictEqual(x.plans[0].ded, 400000 - floor10(400000 - 400000 * 335 / 366 * 0.05));
  // 연세액 10만원 미만이면 1·3월만 연납 가능 표시
  a.strictEqual(c({ cc: 998, regY: 2010, regM: 1 }).small, true);
  console.log('ok 자동차세 검증 통과');
}
