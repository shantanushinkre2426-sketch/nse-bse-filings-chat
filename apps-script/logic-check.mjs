/**
 * Logic check for the Apps Script port.
 *
 * Apps Script only runs inside Google, so the pure functions are loaded into a
 * Node VM with minimal stubs for the Google globals and exercised against the
 * same expectations as the TypeScript engine in `src/lib/analytics.ts`.
 *
 * Run with:  node apps-script/logic-check.mjs
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const sandbox = {
  Utilities: {
    formatDate: (d, tz, fmt) => d.toISOString().slice(0, 10),
    sleep: () => {},
    parseCsv: (t) => t.trim().split('\n').map((r) => r.split(',')),
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: () => '', setProperty: () => {} }) },
  SpreadsheetApp: { getActive: () => ({ getSheetByName: () => null }) },
  console,
};
vm.createContext(sandbox);

const base = new URL('./', import.meta.url).pathname;
for (const f of ['Config.gs', 'Analytics.gs']) {
  vm.runInContext(readFileSync(base + f, 'utf8'), sandbox);
}
// isoDate lives in Sources.gs; provide it directly to avoid pulling in UrlFetchApp.
vm.runInContext(`function isoDate(d){return d.toISOString().slice(0,10)}`, sandbox);

const run = (code) => vm.runInContext(code, sandbox);
let pass = 0, fail = 0;
const check = (name, actual, expected, tol = 1e-9) => {
  const ok = typeof expected === 'number' ? Math.abs(actual - expected) < tol : actual === expected;
  ok ? pass++ : fail++;
  console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${ok ? '' : `  got ${actual}, want ${expected}`}`);
};

console.log('descriptive stats');
check('mean', run('mean([2,4,4,4,5,5,7,9])'), 5);
check('stdev (sample)', run('stdev([2,4,4,4,5,5,7,9])'), 2.138, 0.001);
check('percentileRank mid', run('percentileRank([1,2,3,4,5],3)'), 50);
check('percentileRank top', run('percentileRank([1,2,3,4,5],5)'), 90);
check('zScore zero-variance', run('zScore([10,10,10],10)'), 0);

console.log('\nyear-on-year');
const yoy = run(`toYearOnYear([100,101,102,103,104,105,106,107,108,109,110,111,110]
  .map((v,i)=>({date:'2024-'+String((i%12)+1).padStart(2,'0')+'-28',value:v})),'MONTHLY')`);
check('yoy length', yoy.length, 1);
check('yoy value', yoy[0].value, 10, 1e-6);

console.log('\n52-week window (the repo-rate bug)');
const repo = run(`summarise([
  {date:'2020-05-22',value:4.00},
  {date:'2023-02-08',value:6.50},
  {date:'2025-12-05',value:5.25},
  {date:'2026-06-05',value:5.25}
], getIndicator('IN.REPO.RATE'))`);
check('52w low excludes 2020', repo.low52, 5.25);
check('52w high excludes 2023', repo.high52, 5.25);
check('latest', repo.latest, 5.25);

console.log('\ntraffic lights');
const cpi = run("getIndicator('IN.CPI.YOY')");
check('CPI 3.5% -> green', run(`evaluateStatus({latest:3.5,zScore:0,observations:40},getIndicator('IN.CPI.YOY')).status`), 'green');
check('CPI 5.2% -> amber', run(`evaluateStatus({latest:5.2,zScore:0,observations:40},getIndicator('IN.CPI.YOY')).status`), 'amber');
check('CPI 7.1% -> red',   run(`evaluateStatus({latest:7.1,zScore:0,observations:40},getIndicator('IN.CPI.YOY')).status`), 'red');
check('PMI 58 -> green',   run(`evaluateStatus({latest:58,zScore:0,observations:40},getIndicator('IN.PMI.MFG')).status`), 'green');
check('PMI 48 -> red',     run(`evaluateStatus({latest:48,zScore:0,observations:40},getIndicator('IN.PMI.MFG')).status`), 'red');
check('neutral no thresholds -> grey', run(`evaluateStatus({latest:100,zScore:0,observations:40},getIndicator('CN.SHANGHAI')).status`), 'grey');
check('higher-is-better at norm -> green', run(`evaluateStatus({latest:100,zScore:0,observations:40},getIndicator('IN.SENSEX')).status`), 'green');
check('higher-is-better 2sd low -> red', run(`evaluateStatus({latest:100,zScore:-2.2,observations:40},getIndicator('IN.SENSEX')).status`), 'red');

console.log('\npolarity-aware move colouring');
check('inflation falling = favourable', run(`isFavourableMove(-0.3, POLARITY.LOWER_IS_BETTER)`), true);
check('GDP falling = unfavourable',     run(`isFavourableMove(-0.3, POLARITY.HIGHER_IS_BETTER)`), false);
check('flat = null',                    run(`isFavourableMove(0, POLARITY.LOWER_IS_BETTER)`), null);

console.log('\ncatalogue integrity');
check('unique codes', run('new Set(CATALOGUE.map(i=>i.code)).size'), run('CATALOGUE.length'));
check('all groups declared', run(`CATALOGUE.every(i=>GROUP_ORDER.indexOf(i.group)>=0)`), true);
check('thresholds paired', run(`CATALOGUE.every(i=>(i.green===null)===(i.amber===null))`), true);
check('sources known', run(`CATALOGUE.every(i=>['stooq','worldbank','fred','manual'].indexOf(i.source)>=0)`), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
