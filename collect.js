#!/usr/bin/env node
/* Reads the hiring systems of all employers in companies.txt and writes one small list per country.
   usage: node list/collect.js [folder for the lists] [folder with places.js, engine.js, match.js]
   Only openings that the employers publish themselves are read; job boards and people's data are not. */
'use strict';
const fs = require('fs'), path = require('path');
const OUT = process.argv[2] || 'jobs', LIB = process.argv[3] || path.join(__dirname, '..', 'assets');
for (const f of ['places', 'engine', 'match']) (0, eval)(fs.readFileSync(path.join(LIB, f + '.js'), 'utf8'));
const { Engine, Match, Places } = globalThis, DAY = 864e5, HOME = 'PK', LANDS = Engine.LANDS;
const boards = fs.readFileSync(path.join(__dirname, 'companies.txt'), 'utf8').split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#');
const pause = ms => new Promise(ok => setTimeout(ok, ms));

Engine.init(async url => {
  if (/boards-api\.greenhouse\.io.*\/jobs$/.test(url)) url += '?content=true';
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'job-hunter-list/1.0', Accept: 'application/json, application/rss+xml, */*' }, signal: AbortSignal.timeout(60e3) });
    return { status: r.status, body: await r.text() };
  } catch (e) { return { status: 0, body: e.message }; }
});

/** The parts of a description that the app's filters look at; the full text stays on the employer's page. */
const SAYS = /remote|anywhere|worldwide|based in|located in|reside|authori[sz]|eligib|right to work|visa|sponsor|relocat|time ?zone|years?|selenium|cypress|playwright|appium|postman|jira|test cases?|regression|automat|api|agile|scrum|software|night shift|overlap|hours|\b(EST|EDT|PST|PDT|CET|GMT|UTC|[ap]m)\b/i, FIRST = /must|only|authori[sz]|eligib|sponsor|visa|anywhere|worldwide|based in|reside|years/i;
function gist(j, most) {
  const skills = Match.need ? Match.need(j).skills : [], lines = [];
  const said = j.body.split(/\n|(?<=[.!?;])\s+/).map(s => s.trim()).filter(t => t.length > 8 && SAYS.test(t));
  let n = 0;
  for (const t of said.filter(t => FIRST.test(t)).concat(said.filter(t => !FIRST.test(t)))) { if (n > most) break; lines.push(t.slice(0, 220)); n += Math.min(220, t.length); }
  return (lines.join('\n') + (skills.length ? '\n' + skills.join(', ') : '')).slice(0, most + 500).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '');
}
/* A public file must not become a list of addresses: it only says that the ad names one, and the app reads it from the ad. */
function row(j) {
  const o = { i: j.id, t: j.title, c: j.company, l: j.loc, u: j.url, v: j.via, b: gist(j, j.codes.includes(HOME) || j.worldwide || Engine.TESTY.test(j.title) ? 900 : 250) };
  if (j.codes.length) o.k = j.codes; if (j.regions.length) o.r = j.regions; if (j.worldwide) o.w = 1;
  if (j.mode) o.m = j.mode; if (j.type) o.y = j.type; if (j.level) o.e = j.level;
  if (j.posted) o.p = Math.round(j.posted / 1000); if (j.sal) { o.s = j.sal; if (j.salYear) o.a = Math.round(j.salYear); if (j.pay) o.g = j.pay; }
  const z = Engine.reach(j, HOME), n = Match.yearsOf(j.body); if (z !== 'unknown') o.z = z[0]; if (n) o.n = n;
  if (j.email) o.x = 1; if (j.check) o.h = j.check;
  return o;
}
/** Which lists a job belongs in: each of the seven countries it names, "remote" when people in the home country can take it, and "other" for any further place. */
function lists(j) {
  const land = c => Places.byCode[c].region;
  // "Europe" without a country counts for each European list too.
  const to = LANDS.filter(c => j.codes.includes(c) || !j.codes.length && j.regions.includes(land(c)));
  if (!j.codes.includes(HOME) && (j.mode === 'remote' || j.worldwide) && Engine.reach(j, HOME) === 'yes') to.push('remote');
  if (!to.length || j.regions.length || j.codes.some(c => !LANDS.includes(c))) to.push('other');
  return to;
}

(async () => {
  const byHost = {}, files = {}, failed = [], seen = new Set(), now = Date.now(); let read = 0, all = 0;
  boards.forEach(b => { const t = b.split(':')[0]; (byHost[t] = byHost[t] || []).push(b); });
  LANDS.concat('remote', 'other').forEach(c => { files[c] = []; });
  const load = f => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch (e) { return null; } }, before = load('index.json') || {}, silent = {};
  await Promise.all(Object.keys(byHost).map(async t => {
    const queue = byHost[t], many = t === 'wk' || t === 'js' ? 1 : 4;
    await Promise.all(Array.from({ length: many }, async () => {
      while (queue.length) {
        const b = queue.shift();
        for (let n = 1; n <= 5; n++) {
          try {
            const jobs = await Engine.readBoard(b); read++; all += jobs.length;
            for (const j of jobs) {
              const max = j.codes.includes(HOME) ? 365 : 90;
              if (!j.url || !j.title || j.posted && now - j.posted > max * DAY || Engine.distrust(j)) continue;
              const to = lists(j);
              const id = j.id + '|' + j.loc; if (seen.has(id)) continue; seen.add(id);
              const r = row(j); to.forEach(c => files[c].push(r));
            }
            break;
          } catch (e) {
            if (n === 5 || e.status === 404) { failed.push(b.split('|')[0] + ' ' + e.message); silent[b.split('|')[0]] = (before.silent || {})[b.split('|')[0]] || now; break; }
            await pause((e.status === 429 ? 5000 : 1500) * n);
          }
        }
        if (many === 1) await pause(700);
      }
    }));
  }));
  // A broken run must not replace a good list with a poor one.
  if (read < boards.length * 0.8) { console.error('Only ' + read + ' of ' + boards.length + ' employers answered; the lists stay as they are.\n' + failed.join('\n')); process.exit(1); }
  // An employer that does not answer keeps its earlier jobs for two days.
  const keep = Object.keys(silent).filter(b => now - silent[b] < 2 * DAY).map(b => 'ats:' + b + ':');
  if (keep.length) for (const c in files) ((load(c + '.json') || {}).jobs || []).forEach(r => { if (keep.some(k => r.i.startsWith(k))) files[c].push(r); });
  for (const c of Object.keys(files)) if (c !== 'PK' && c !== 'remote') files[c + '-qa'] = files[c].filter(r => Engine.TESTY.test(r.t));
  fs.mkdirSync(OUT, { recursive: true });
  const size = {};
  for (const c in files) { files[c].sort((a, b) => (b.p || 0) - (a.p || 0)); fs.writeFileSync(path.join(OUT, c + '.json'), JSON.stringify({ at: now, jobs: files[c] })); size[c] = files[c].length; }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ at: now, employers: boards.length, answered: read, read: all, lists: size, failed, silent }, null, 1));
  console.log(read + ' of ' + boards.length + ' employers, ' + all + ' openings read; kept', size); if (failed.length) console.log('No answer:\n' + failed.join('\n'));
})();
