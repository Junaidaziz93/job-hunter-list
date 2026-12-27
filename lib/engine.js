/* Job engine: reads public job feeds, normalises them, filters, de-duplicates. No UI in here. */
(function (g) {
  const H = 3600e3, DAY = 24 * H;
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '-', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', hellip: '…', bull: '•', middot: '·' };
  const unent = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') { const n = /x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1); try { return String.fromCodePoint(n); } catch (x) { return ''; } }
    return ENT[e.toLowerCase()] || m;
  });
  const text = html => unent(String(html || '').replace(/<(br|\/p|\/li|\/h\d|\/div|\/tr)\b[^>]*>/gi, '\n').replace(/<li[^>]*>/gi, '• ').replace(/<[^>]+>/g, ' ')).replace(/[ \t]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  const norm = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim();
  const arr = x => Array.isArray(x) ? x : x ? [x] : [];
  const httpUrl = u => /^https?:\/\//i.test(u || '') ? u : '';
  const day = ms => Math.floor((Date.now() - ms) / DAY);

  /* ---------- field detection ---------- */
  function findEmail(raw) {
    const t = raw.replace(/\s*[\[({<]\s*at\s*[\])}>]\s*/gi, '@').replace(/\s*[\[({<]\s*dot\s*[\])}>]\s*/gi, '.');
    const re = /[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
    let m;
    while ((m = re.exec(t))) {
      const near = t.slice(Math.max(0, m.index - 160), m.index + m[0].length + 80);
      if (/accommodat|disabilit|privacy|gdpr|unsubscribe|fraud|scam|phish|impersonat|data protection/i.test(near)) continue;
      if (/^(no-?reply|privacy|legal|press|abuse|support|accommodat)/i.test(m[0]) || /\.(png|jpe?g|gif|svg)$/i.test(m[0])) continue;
      if (/apply|application|send|resume|résumé|\bcv\b|e-?mail|contact|reach|write|interested|portfolio|bewerb/i.test(near)) return m[0];
    }
    return '';
  }
  function modeOf(hint, loc, title, body) {
    const s = [hint, loc, title].join(' ');
    if (/hybrid/i.test(s)) return 'hybrid';
    if (/remote|anywhere|work from home|\bwfh\b|home.?office/i.test(s)) return 'remote';
    if (/on-?\s?site|in-?office|in-?person/i.test(s)) return 'onsite';
    if (/\bhybrid (work|role|position|model|schedule|working)|\d days? (a|per) week in (the|our) office/i.test(body || '')) return 'hybrid';
    return '';
  }
  function typeOf(s) {
    s = norm(arr(s).join(' '));
    if (/intern|trainee|werkstudent/.test(s)) return 'internship';
    if (/part time|parttime|teilzeit/.test(s)) return 'parttime';
    if (/contract|freelance|temporary|fixed term|befristet/.test(s)) return 'contract';
    if (/full time|fulltime|permanent|vollzeit|festanstellung/.test(s)) return 'fulltime';
    return '';
  }
  function levelOf(hint, title) {
    const f = s => /\b(intern|internship|trainee|werkstudent)\b/i.test(s) ? 'intern' : /\b(director|vp|vice president|head of|chief|cto|executive)\b/i.test(s) ? 'director'
      : /\b(lead|principal|staff|manager)\b/i.test(s) ? 'lead' : /\b(senior|sr|expert)\b/i.test(s) ? 'senior' : /\b(junior|jr|entry|graduate|associate)\b/i.test(s) ? 'entry' : /\bmid/i.test(s) ? 'mid' : '';
    return f(title || '') || f(arr(hint).join(' '));
  }
  /** True when the text offers visa or relocation help and is not turning it down. */
  function sponsors(t) {
    for (const m of String(t || '').matchAll(/visa sponsor\w*|sponsor(?:ship|s)?[^.]{0,25}visas?|visa support|relocation (?:support|assistance|package)/gi)) {
      const near = t.slice(Math.max(0, m.index - 70), m.index + m[0].length + 40);
      if (!/\bnot\b|\bno\b|n.t\b|unable|cannot|without|unavailable/i.test(near)) return true;
    }
    return false;
  }
  const LAND = '(?:the )?(?:US|USA|U\\.S\\.A?\\.?|United States|UK|United Kingdom|EU|EEA|European Union|Europe|Canada|Australia|Germany|India|Philippines|Latin America|LATAM|Brazil|Mexico|North America)\\b';
  const TIED = new RegExp('(?:must|need to|required to|should|only)[^.\\n]{0,45}(?:based|reside|residing|located|live|living|resident)[^.\\n]{0,25}\\b(?:in|within|of) ' + LAND + '|(?:authori[sz]ed|authori[sz]ation|eligible|eligibility|right|permit) to work[^.\\n]{0,25}\\bin ' + LAND + '|(?:US|U\\.S\\.) (?:citizens?|citizenship|persons?)\\b|(?:candidates|applicants)[^.\\n]{0,20}\\b(?:in|from) ' + LAND + ' only');
  const ANYWHERE = /(?:work|working|hire|hiring|remote|remotely|apply|candidates?|applicants?|based|located)[^.\n]{0,40}(?:anywhere in the world|from anywhere(?! in (?:the )?[A-Z])|worldwide|any country|globally)/i;
  /** Can someone living in `home` apply to this remote or hybrid job? 'yes', 'no' or 'unknown' (the listing does not say). */
  function reach(j, home) {
    const key = home + j.body.length; if (j.rk === key) return j.rv;
    const c = Places.byCode[home]; let v;
    if (j.codes.includes(home)) v = 'yes';
    else if (j.mode === 'hybrid') v = sponsors(j.body) ? 'yes' : 'no';
    else if (TIED.test(j.body)) v = 'no';
    else if (j.worldwide || (!j.codes.length && j.regions.includes(c.region))) v = 'yes';
    else if (j.codes.length || j.regions.length) v = 'no';
    else v = ANYWHERE.test(j.body) ? 'yes' : 'unknown';
    j.rk = key; j.rv = v; return v;
  }
  const num = x => { const n = Math.round(+x); return n > 0 ? n : 0; };
  function money(min, max, cur, per) {
    min = num(min); max = num(max);
    if (!min && !max) return '';
    const f = n => n >= 1000 ? Math.round(n / 1000) + 'K' : String(n);
    const c = { USD: '$', EUR: '€', GBP: '£' }[cur] || (cur ? cur + ' ' : '');
    return (min && max && min !== max ? c + f(min) + ' - ' + c + f(max) : c + f(max || min)) + (per ? '/' + per : '');
  }
  const PER = p => /hour/i.test(p) ? 'hr' : /month/i.test(p) ? 'mo' : /week/i.test(p) ? 'wk' : /day|dai/i.test(p) ? 'day' : 'yr';
  const yearly = (n, per) => num(n) * ({ hr: 2080, day: 260, wk: 52, mo: 12 }[per] || 1);

  function job(src, o) {
    const loc = (o.loc || '').replace(/\s+/g, ' ').trim();
    let pl = Places.parse(loc);
    // "Asia" with "(India, Remote)" in the title means India, not all of Asia.
    if (!pl.codes.length && o.kind !== 'post') { const t = Places.parse(o.title); if (t.codes.length) pl = { codes: t.codes, regions: [], worldwide: false }; }
    if (/\bts\/sci\b|security clearance|secret clearance/i.test(o.title)) pl = { codes: ['US'], regions: [], worldwide: false };
    const per = o.per || 'yr';
    const mode = o.mode || modeOf(o.modeHint, loc, o.title, '');
    const j = {
      id: (src.prefix || src.id) + ':' + (o.id || o.url), src: src.id, kind: o.kind || 'job', direct: !!src.direct,
      title: unent(o.title || '').replace(/\s+/g, ' ').trim(), company: unent(o.company || '').trim(), logo: httpUrl(o.logo),
      loc: loc || (mode === 'remote' ? 'Remote' : ''), codes: o.codes || pl.codes, regions: pl.regions,
      worldwide: pl.worldwide || !!o.worldwide,
      mode, type: o.type || typeOf(o.typeHint), level: levelOf(o.levelHint, o.title),
      sal: o.sal || money(o.min, o.max, o.cur, per), salYear: yearly(o.max || o.min, per), cur: o.cur || '', pay: num(o.min) || num(o.max) ? { min: num(o.min), max: num(o.max), cur: o.cur || '', per } : null,
      posted: o.posted || 0, expires: o.expires || 0, url: httpUrl(o.url), via: o.via || '',
      desc: o.desc || '', tags: arr(o.tags).map(String).slice(0, 12), check: o.check || null, lazy: o.lazy || null
    };
    // Reading the text of 19,000 descriptions takes a phone many seconds, so it is done only for jobs that get looked at.
    later(j, 'body', () => text(j.desc));
    if (o.email !== undefined) j.email = o.email; else later(j, 'email', () => findEmail(j.body));
    if (!mode) later(j, 'mode', () => modeOf('', '', '', j.body));
    return j;
  }
  /** A field worked out on first use and then kept as a plain value. */
  function later(o, key, make) {
    const keep = value => Object.defineProperty(o, key, { value, writable: true, enumerable: true, configurable: true });
    Object.defineProperty(o, key, { enumerable: true, configurable: true, get() { const v = make(); keep(v); return v; }, set: keep });
  }
  const iso = s => { const n = Date.parse(s); return isNaN(n) ? 0 : n; };
  const utc = s => iso(/[zZ]|[+-]\d\d:?\d\d$/.test(s || '') ? s : String(s || '').replace(' ', 'T') + 'Z');

  /* ---------- network ---------- */
  let http = null; // (url, headers, body) -> Promise<{status, body}>
  /** The phone's own words for a failed request, such as "UnknownHostException". */
  const why = r => r.body ? ' (' + String(r.body).slice(0, 90) + ')' : '';
  async function getJSON(url, headers) {
    let r = await http(url, headers);
    for (let n = 1; n < 4 && r.status === 429 && !headers && !/workable/.test(url); n++) { await pause(2500 * n); r = await http(url); }
    if (r.status !== 200) { const e = new Error(r.status === 429 ? 'Busy, try later' : r.status ? 'HTTP ' + r.status : 'No connection' + why(r)); e.status = r.status; throw e; }
    return JSON.parse(r.body);
  }
  const pause = ms => new Promise(ok => setTimeout(ok, ms));
  const settle = async ps => {
    const rs = await Promise.allSettled(ps);
    if (rs.length && rs.every(r => r.status === 'rejected')) throw rs[0].reason;
    return rs.filter(r => r.status === 'fulfilled').flatMap(r => r.value);
  };
  const q = encodeURIComponent;

  /* ---------- sources ---------- */
  const BOARDS = g.JOB_BOARDS || [];
  /** Reads many employers' boards, handing over what has arrived so far now and then. */
  async function employers(src, list, ctx, again) {
    const all = [...new Set(list)], jobs = [], lost = [], done = new Set(); let good = 0, why = null, told = Date.now();
    const read = async (b, last) => {
      try { jobs.push(...await board(src, b)); good++; done.add(b); } catch (e) { why = e; if (!last && !e.status) lost.push(b); throw e; }
      if (ctx.part && Date.now() - told > 1500) { told = Date.now(); ctx.part(jobs.slice()); }
    };
    // Workable now and then answers 429: read its boards one after another, and wait a little before asking again.
    const slow = async list => { for (const b of list) for (let n = 0; n < 4; n++) try { await read(b); break; } catch (e) { if (e.status !== 429 || n === 3) break; await pause(2500 * (n + 1)); } }, wk = b => b.startsWith('wk:');
    await Promise.allSettled(all.filter(b => !wk(b)).map(b => read(b)).concat(slow(all.filter(wk))));
    // No answer at all is often one lost packet on mobile data: ask those once more.
    if (again || good) await Promise.allSettled(lost.splice(0).map(b => read(b, true)));
    src.failed = all.filter(b => !done.has(b)).map(b => b.split('|')[0]);
    src.answered = good + ' of ' + all.length + ' employers answered' + (good < all.length && why ? '; last error: ' + why.message : '');
    if (!good && all.length) throw why || new Error('No connection');
    return jobs;
  }
  /* The ready list: a public repository reads the same hiring systems of far more employers every few hours and keeps one small file per country. */
  const LIST = 'https://raw.githubusercontent.com/Junaidaziz93/job-hunter-list/lists/jobs/', LANDS = ['PK', 'US', 'GB', 'CA', 'AU', 'DE', 'NL'], TESTY = /\b(s?qa|qc|uat|sdet|test|tests|testers?|testing|quality)\b/i;
  /** One line of a ready file back into a job. Its text holds only what the filters need; the whole description is read when the job is opened. */
  function unpack(src, r) {
    const j = { id: r.i, src: src.id, kind: 'job', direct: true, title: r.t, company: r.c, logo: '', loc: r.l || '', codes: r.k || [], regions: r.r || [], worldwide: !!r.w, mode: r.m || '', type: r.y || '', level: r.e || '',
      sal: r.s || '', salYear: r.a || 0, cur: r.g ? r.g.cur : '', pay: r.g || null, posted: (r.p || 0) * 1000, expires: 0, url: httpUrl(r.u), via: r.v || '', desc: '', body: r.b || '', email: '', mailed: !!r.x, tags: [], check: r.h || null, lazy: /greenhouse|smartrecruiters/.test(r.h || '') ? r.h : 'board', list: true };
    j.rk = 'PK' + j.body.length; j.rv = { y: 'yes', n: 'no' }[r.z] || 'unknown'; j.yk = j.body.length; j.years = r.n || 0;
    return j;
  }
  const files = new Map();
  async function ready(src, names, part) {
    const read = async n => {
      const old = files.get(n); if (old && Date.now() - old.read < 40 * 60e3) return old;
      const d = await getJSON(LIST + n + '.json');
      if (!d || !Array.isArray(d.jobs) || Date.now() - d.at > DAY) throw new Error('The ready list is old');
      const f = { read: Date.now(), at: d.at, jobs: d.jobs }; files.set(n, f); return f;
    };
    const out = [], seen = new Set(); let at = Infinity;
    await Promise.all(names.map(async n => { const f = await read(n); at = Math.min(at, f.at); for (const r of f.jobs) { const k = r.i + '|' + r.l; if (!seen.has(k)) { seen.add(k); out.push(unpack(src, r)); } } if (part) part(out.slice()); }));
    src.failed = []; src.seen = names.length ? at : 0; src.answered = names.length ? 'ready list of ' + new Date(at).toISOString().slice(0, 16) + 'Z (' + names.join(', ') + ')' : 'not needed for these places';
    return out;
  }
  /** The files that can hold a match for this search. Testing jobs have files of their own, a hundredth of the size. */
  function lists(ctx) {
    const some = ctx.countries.length || ctx.region, s = !ctx.inDesc && ctx.keywords.every(k => TESTY.test(k)) ? '-qa' : '';
    const out = LANDS.slice(1).filter(c => !some || ctx.countries.includes(c) || Places.byCode[c].region === ctx.region);
    if (some ? ctx.region || !ctx.openOnly || ctx.countries.some(c => !LANDS.includes(c)) : true) out.push('other');
    return out.map(c => c + s);
  }
  const SOURCES = [
    { id: 'ats', name: 'Company career pages, Pakistan first', direct: true, ttl: 45 * 60e3, note: 'Straight from employers’ own hiring systems: those hiring in Pakistan and the ones you added',
      async load(ctx) {
        const mine = ctx.boards || [];
        if (ctx.home === 'PK') try {
          const got = await ready(this, ['PK', 'remote']), { answered, seen } = this;
          if (!mine.length) return got;
          if (ctx.part) ctx.part(got);
          const own = await employers(this, mine, ctx, true).catch(() => []); this.answered = answered + '; your own companies: ' + this.answered; this.seen = seen;
          const ids = new Set(own.map(j => j.id)); return own.concat(got.filter(j => !ids.has(j.id)));
        } catch (e) { /* no list: the phone reads the employers itself, as before */ }
        this.seen = 0; return employers(this, mine.concat(g.JOB_BOARDS_HOME || []), ctx, true);
      } },
    // 150 large employers are most of the download, so they come last and are read again only every three hours.
    { id: 'atsw', prefix: 'ats', name: 'Company career pages worldwide', direct: true, late: true, ttl: 3 * H, note: 'More than 700 employers in the USA, UK, Canada, Australia, Germany, the Netherlands and elsewhere',
      files: lists,
      async load(ctx) {
        const names = lists(ctx);
        // The check with the app closed takes only the small files.
        if (ctx.home === 'PK' && (!ctx.light || names.every(n => n.endsWith('-qa')))) try { return await ready(this, names, ctx.part); } catch (e) { this.seen = 0; }
        const home = new Set((ctx.boards || []).concat(g.JOB_BOARDS_HOME || [])); return ctx.light ? [] : employers(this, BOARDS.filter(b => !home.has(b)), ctx, false);
      } },
    { id: 'himalayas', name: 'Himalayas', ttl: 15 * 60e3, home: 'https://himalayas.app', byQuery: true,
      async load(ctx) {
        const more = {};
        const one = async (k, p) => {
          // With "only jobs I can apply to" on, asking for the home country gives all of those, worldwide ones included.
          const at = ctx.openOnly ? ctx.home : ctx.countries.length === 1 && !ctx.region ? ctx.countries[0] : '', c = at ? '&country=' + q(Places.byCode[at].name) : '';
          const d = await getJSON('https://himalayas.app/jobs/api/search?sort=recent&ai_training=hide&q=' + q(k) + c + '&page=' + p);
          more[k + p] = arr(d.jobs).length === 20;
          return arr(d.jobs).map(j => job(this, {
            id: j.guid, title: j.title, company: j.companyName, logo: j.companyLogo, mode: 'remote',
            loc: arr(j.locationRestrictions).map(l => l.name || l).map(n => n === 'Georgia' ? 'Georgia (country)' : n).join(', ') || 'Worldwide',
            typeHint: j.employmentType, levelHint: j.seniority, min: j.minSalary, max: j.maxSalary, cur: j.currency, per: PER(j.salaryPeriod),
            posted: ms(j.pubDate), expires: ms(j.expiryDate), url: j.applicationLink || j.guid, desc: j.description || j.excerpt, tags: j.categories,
            check: himCheck(j.guid)
          }));
        };
        // Its search takes words literally: "QA Engineer" misses "Quality Assurance Engineer".
        const ks = ctx.keywords.slice(0, 12); if (ks.some(k => /\b(s?qa|tester|test|sdet)\b/i.test(k)) && !ks.some(k => /quality assurance/i.test(k))) ks.push('quality assurance');
        const todo = ks.map(k => [k, 1]), out = []; let good = 0, why = null; const most = ks.length;
        // Three at a time: the site shares one limit among everyone who asks without a key.
        await Promise.all([0, 1, 2].map(async () => {
          while (todo.length) { const [k, p] = todo.shift(); try { out.push(...await one(k, p)); good++; if (more[k + p] && p < 4) todo.push([k, p + 1]); if (ctx.part) ctx.part(out.slice()); } catch (e) { why = e; } }
        }));
        this.answered = why ? good + ' searches answered; last error: ' + why.message : good + ' searches for ' + most + ' keywords';
        if (!good) throw why;
        const seen = new Set(); return out.filter(j => !seen.has(j.id) && seen.add(j.id));
      } },
    { id: 'remotive', name: 'Remotive', ttl: 6 * H, home: 'https://remotive.com', persist: true,
      async load() {
        const d = await getJSON('https://remotive.com/api/remote-jobs');
        return d.jobs.map(j => job(this, { id: j.id, title: j.title, company: j.company_name, logo: j.company_logo, mode: 'remote', loc: j.candidate_required_location, typeHint: String(j.job_type).replace('_', ' '), sal: j.salary, posted: utc(j.publication_date), url: j.url, desc: j.description, tags: j.tags }));
      } },
    { id: 'remoteok', name: 'Remote OK', ttl: 20 * 60e3, home: 'https://remoteok.com',
      async load() {
        const d = await getJSON('https://remoteok.com/api');
        return d.filter(j => j.id && j.position).map(j => job(this, { id: j.id, title: j.position, company: j.company, logo: j.company_logo || j.logo, mode: 'remote', loc: j.location, min: j.salary_min, max: j.salary_max, cur: 'USD', posted: iso(j.date), url: j.url, desc: j.description, tags: j.tags }));
      } },
    { id: 'arbeitnow', late: true, name: 'Arbeitnow', ttl: 20 * 60e3, home: 'https://www.arbeitnow.com',
      async load() {
        return settle([1, 2, 3].map(async p => {
          const d = await getJSON('https://www.arbeitnow.com/api/job-board-api?page=' + p);
          return d.data.map(j => job(this, { id: j.slug, title: j.title, company: j.company_name, mode: j.remote ? 'remote' : '', loc: j.location, typeHint: j.job_types, levelHint: j.job_types, posted: j.created_at * 1000, url: j.url, desc: j.description, tags: j.tags }));
        }));
      } },
    { id: 'jobicy', name: 'Jobicy', ttl: H, home: 'https://jobicy.com', byQuery: true,
      async load(ctx) {
        const tags = [...new Set(ctx.keywords.map(k => core(k)[0]).filter(Boolean))].slice(0, 4);
        return settle([''].concat(tags).map(async t => {
          let d;
          try { d = await getJSON('https://jobicy.com/api/v2/remote-jobs?count=100' + (t ? '&tag=' + q(t) : '')); }
          catch (e) { if (e.status === 404) return []; throw e; }
          return arr(d.jobs).map(j => job(this, { id: j.id, title: j.jobTitle, company: j.companyName, logo: j.companyLogo, mode: 'remote', loc: j.jobGeo, typeHint: j.jobType, levelHint: j.jobLevel, min: j.salaryMin || j.annualSalaryMin, max: j.salaryMax || j.annualSalaryMax, cur: j.salaryCurrency, per: PER(j.salaryPeriod || ''), posted: utc(j.pubDate), url: j.url, desc: j.jobDescription || j.jobExcerpt, tags: j.jobIndustry }));
        }));
      } },
    { id: 'wwr', name: 'We Work Remotely', ttl: 30 * 60e3, home: 'https://weworkremotely.com',
      async load() {
        const r = await http('https://weworkremotely.com/remote-jobs.rss');
        if (r.status !== 200) throw new Error(r.status ? 'HTTP ' + r.status : 'No connection');
        return [...r.body.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
          const tag = n => { const x = m[1].match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')); return x ? unent(x[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')).trim() : ''; };
          const t = tag('title'), i = t.indexOf(':'), logo = m[1].match(/<media:content[^>]*url="([^"]+)"/);
          return job(this, { id: tag('guid') || tag('link'), title: i > 0 ? t.slice(i + 1) : t, company: i > 0 ? t.slice(0, i) : '', logo: logo && unent(logo[1]), mode: 'remote', loc: tag('region'), typeHint: tag('type'), posted: iso(tag('pubDate')), expires: iso(tag('expires_at')), url: tag('link'), desc: tag('description'), tags: [tag('category')].filter(Boolean) });
        });
      } },
    { id: 'jsearch', name: 'LinkedIn + Indeed (JSearch)', key: 'jsearch', ttl: 3 * H, home: 'https://www.openwebninja.com/api/jsearch', byQuery: true,
      note: 'LinkedIn, Indeed, Glassdoor and other portals, through Google for Jobs. Needs your own free key.',
      async load(ctx) {
        const k = ctx.keys.jsearch, cs = ctx.countries.length ? ctx.countries.slice(0, 2) : [''];
        const kw = ctx.keywords.slice(0, 8).join(' OR ');
        const dp = ctx.days <= 1 ? 'today' : ctx.days <= 3 ? '3days' : ctx.days <= 7 ? 'week' : 'month';
        return settle(cs.map(async c => {
          const u = 'https://api.openwebninja.com/jsearch/search?query=' + q(kw + (c ? ' in ' + Places.byCode[c].name : '')) + '&num_pages=1&date_posted=' + dp + (c ? '&country=' + c.toLowerCase() : '') + (ctx.modes.length === 1 && ctx.modes[0] === 'remote' ? '&work_from_home=true' : '');
          const d = await getJSON(u, { 'x-api-key': k });
          return arr(d.data && d.data.jobs || d.data).map(j => job(this, {
            id: j.job_id, title: j.job_title, company: j.employer_name, logo: j.employer_logo, via: j.job_publisher,
            mode: j.job_is_remote ? 'remote' : '', loc: j.job_location || [j.job_city, j.job_state, j.job_country].filter(Boolean).join(', '),
            codes: Places.byCode[j.job_country] ? [j.job_country] : undefined, typeHint: j.job_employment_type, min: j.job_min_salary, max: j.job_max_salary, per: PER(j.job_salary_period || ''),
            posted: iso(j.job_posted_at_datetime_utc) || num(j.job_posted_at_timestamp) * 1000, expires: iso(j.job_offer_expiration_datetime_utc), url: j.job_apply_link, desc: esc(j.job_description).replace(/\n/g, '<br>')
          }));
        }));
      } },
    { id: 'adzuna', name: 'Adzuna', key: 'adzuna', ttl: H, home: 'https://www.adzuna.com', byQuery: true,
      note: '19 countries, on-site and hybrid included. Needs your own free key (not available for Pakistan).',
      async load(ctx) {
        const OK = ['GB', 'US', 'AT', 'AU', 'BE', 'BR', 'CA', 'CH', 'DE', 'ES', 'FR', 'IN', 'IT', 'MX', 'NL', 'NZ', 'PL', 'SG', 'ZA'];
        const cs = (ctx.countries.length ? ctx.countries.filter(c => OK.includes(c)) : ['US', 'GB']).slice(0, 3);
        if (!cs.length) return [];
        const [id, key] = String(ctx.keys.adzuna).split(':');
        return settle(cs.flatMap(c => ctx.keywords.slice(0, 5).map(async k => {
          const d = await getJSON('https://api.adzuna.com/v1/api/jobs/' + c.toLowerCase() + '/search/1?app_id=' + q(id.trim()) + '&app_key=' + q((key || '').trim()) + '&results_per_page=50&sort_by=date&max_days_old=' + Math.min(ctx.days, 60) + '&title_only=' + q(k));
          return arr(d.results).map(j => job(this, { id: j.id, title: text(j.title), company: j.company && j.company.display_name, loc: j.location && j.location.display_name, codes: [c], typeHint: [j.contract_time, j.contract_type].join(' ').replace('_', ' '), min: j.salary_is_predicted === '1' ? 0 : j.salary_min, max: j.salary_is_predicted === '1' ? 0 : j.salary_max, posted: iso(j.created), url: j.redirect_url, desc: j.description }));
        })));
      } },
    { id: 'hn', late: true, name: 'Hacker News “Who is hiring?”', posts: true, ttl: 30 * 60e3, home: 'https://news.ycombinator.com/submitted?id=whoishiring',
      note: 'Founders and hiring managers writing directly',
      async load() {
        const s = await getJSON('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=9');
        const th = s.hits.filter(h => /who is hiring/i.test(h.title)).slice(0, 2);
        return settle(th.map(async t => {
          const first = await getJSON('https://hn.algolia.com/api/v1/search_by_date?tags=comment,story_' + t.objectID + '&hitsPerPage=1000');
          return first.hits.filter(h => String(h.parent_id) === String(t.objectID) && h.comment_text).map(h => hnPost(this, h)).filter(Boolean);
        }));
      } },
    { id: 'mastodon', late: true, name: 'Mastodon hiring posts', posts: true, ttl: 15 * 60e3, home: 'https://mastodon.social/tags/hiring',
      async load() {
        return settle(['hiring', 'fedihire', 'nowhiring'].map(async t => {
          const d = await getJSON('https://mastodon.social/api/v1/timelines/tag/' + t + '?limit=40');
          return d.filter(p => !p.account.bot && /(we.?re|we are|is|are|now) (now |currently |actively )?(hiring|recruiting|looking for)|join (us|our team)|open (role|position)|job opening|apply (here|now|by|at|via)|vacancy/i.test(text(p.content)) && !/fedihired|getfedihired|open ?to ?work|looking for (a |new )?(job|work|role)/i.test(text(p.content))).map(p => post(this, { id: p.id, author: p.account.display_name || p.account.username, logo: p.account.avatar_static, posted: iso(p.created_at), url: p.url, desc: p.content }));
        }));
      } }
  ];
  const ms = x => typeof x === 'number' ? (x < 1e12 ? x * 1000 : x) : iso(x);
  const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function himCheck(guid) {
    const m = String(guid).match(/companies\/([^/]+)\/jobs\/([^/?#]+)/);
    return m ? 'https://himalayas.app/jobs/api/companies/' + m[1] + '/jobs/' + m[2] : null;
  }
  function post(src, o) {
    const b = text(o.desc);
    const j = job(src, Object.assign({ kind: 'post', title: o.title || b.split('\n')[0].slice(0, 110), company: o.author, loc: o.loc || '' }, o));
    if (!o.loc) { const p = Places.parse(b.slice(0, 600)); j.codes = p.codes; j.regions = p.regions; j.worldwide = p.worldwide; }
    j.mode = j.mode || (/\bremote\b/i.test(b.slice(0, 600)) ? 'remote' : '');
    return j;
  }
  function hnPost(src, h) {
    const html = h.comment_text, first = text(html.split(/<p>/i)[0]);
    const parts = first.split('|').map(s => s.trim()).filter(Boolean);
    if (parts.length < 2 || /seeking (work|freelanc)|for hire|open to work/i.test(first)) return null; // the thread's own format is "Company | Role | Location | ..."
    const places = parts.slice(1).filter(p => { const x = Places.parse(p); return p.length < 90 && (x.codes.length || x.worldwide || /remote|on-?site|hybrid/i.test(p)); });
    const role = parts.slice(1).find(p => /engineer|develop|design|manager|lead|founding|analyst|scientist|sdet|\bqa\b|test|architect|devops|sre|product|head|researcher|operations/i.test(p) && !/^https?:/.test(p));
    return post(src, { id: h.objectID, author: parts[0].replace(/\s*\(?https?:\S+\)?/, ''), title: role || parts.slice(1).join(' | ').slice(0, 110), loc: places.join(', '), modeHint: first, typeHint: first, posted: h.created_at_i * 1000, url: 'https://news.ycombinator.com/item?id=' + h.objectID, desc: html });
  }

  const hourly = new Map();
  async function getText(url) {
    const x = await http(url);
    if (x.status !== 200) { const e = new Error(x.status ? 'HTTP ' + x.status : 'No connection' + why(x)); e.status = x.status; throw e; }
    return x.body;
  }
  /* Company boards: "gh:stripe", "lever:spotify", "ashby:ramp", optionally "|Display name" */
  async function board(src, spec) {
    const [ref, label] = spec.split('|'), [t, slug] = ref.split(':'), nice = slug.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), name = label || nice;
    if (t === 'gh') {
      const base = 'https://boards-api.greenhouse.io/v1/boards/' + slug + '/jobs';
      const d = await getJSON(base);
      return d.jobs.map(j => job(src, { id: ref + ':' + j.id, title: j.title, company: label || (j.company_name || nice).trim(), loc: j.location && j.location.name, posted: iso(j.first_published || j.updated_at), url: j.absolute_url, email: j.content ? undefined : '', check: base + '/' + j.id, lazy: j.content ? null : base + '/' + j.id, desc: unent(j.content || ''), via: 'Greenhouse' }));
    }
    if (t === 'lever') {
      const d = await getJSON('https://api.lever.co/v0/postings/' + slug + '?mode=json');
      return d.map(j => job(src, { id: ref + ':' + j.id, title: j.text, company: name, mode: { remote: 'remote', hybrid: 'hybrid', 'on-site': 'onsite', onsite: 'onsite' }[j.workplaceType], loc: arr(j.categories.allLocations).join(' · ') || j.categories.location, codes: Places.byCode[j.country] ? [...new Set([j.country, ...Places.parse(arr(j.categories.allLocations).join(' ')).codes])] : undefined, typeHint: j.categories.commitment, min: j.salaryRange && j.salaryRange.min, max: j.salaryRange && j.salaryRange.max, cur: j.salaryRange && j.salaryRange.currency, per: PER(j.salaryRange && j.salaryRange.interval || ''), posted: j.createdAt, url: j.hostedUrl, desc: (j.description || '') + arr(j.lists).map(l => '<h3>' + l.text + '</h3><ul>' + l.content + '</ul>').join('') + (j.additional || ''), check: 'https://api.lever.co/v0/postings/' + slug + '/' + j.id, via: 'Lever' }));
    }
    if (t === 'ashby') {
      const u = 'https://api.ashbyhq.com/posting-api/job-board/' + slug + '?includeCompensation=true';
      const d = await getJSON(u);
      return d.jobs.filter(j => j.isListed !== false).map(j => job(src, { id: ref + ':' + j.id, title: j.title, company: name, mode: { Remote: 'remote', Hybrid: 'hybrid', OnSite: 'onsite' }[j.workplaceType] || (j.isRemote ? 'remote' : ''), loc: [j.location].concat(arr(j.secondaryLocations).map(l => l.location)).filter(Boolean).join(' · '), typeHint: String(j.employmentType).replace(/([a-z])([A-Z])/g, '$1 $2'), sal: j.compensation && j.compensation.compensationTierSummary, posted: iso(j.publishedAt), url: j.jobUrl, desc: j.descriptionHtml, via: 'Ashby' }));
    }
    if (t === 'wk') {
      const d = await getJSON('https://apply.workable.com/api/v1/widget/accounts/' + slug + '?details=true');
      return arr(d.jobs).map(j => {
        const places = arr(j.locations).filter(l => !l.hidden).map(l => [l.city, l.country].filter(Boolean).join(', '));
        const codes = [...new Set(arr(j.locations).map(l => l.countryCode).filter(c => Places.byCode[c]))];
        return job(src, { id: ref + ':' + j.shortcode, title: j.title, company: label || d.name || nice, mode: j.telecommuting ? 'remote' : '', loc: places.join(' · ') || [j.city, j.country].filter(Boolean).join(', '), codes: codes.length ? codes : undefined, typeHint: j.employment_type, levelHint: j.experience, posted: iso(j.published_on), url: j.url, desc: j.description, via: 'Workable' });
      });
    }
    if (t === 'js') { // JobScore allows one read an hour per employer
      const old = hourly.get(ref); if (old && Date.now() - old.at < 65 * 60e3) return old.jobs;
      const d = await getJSON('https://careers.jobscore.com/jobs/' + slug + '/feed.json');
      const jobs = d.jobs.map(j => job(src, { id: ref + ':' + j.id, title: j.title, company: label || j.company_name, modeHint: /^\s*(hybrid|remote|fully|yes)/i.test(j.remote || '') ? j.remote.split('|')[0] : '', loc: [j.city, j.country && Places.byCode[j.country] ? Places.byCode[j.country].name : j.country].filter(Boolean).join(', ') || j.location, typeHint: j.job_type, posted: iso(j.opened_date), url: j.detail_url, desc: j.description, via: 'JobScore' }));
      hourly.set(ref, { at: Date.now(), jobs }); return jobs;
    }
    if (t === 'bz') {
      const d = await getJSON('https://' + slug + '.breezy.hr/json');
      return d.map(j => {
        const L = arr(j.locations && j.locations.length ? j.locations : j.location);
        return job(src, { id: ref + ':' + j.id, title: j.name, company: name, mode: L.some(l => l.is_remote) ? 'remote' : '', loc: L.map(l => [l.city, l.country && l.country.name].filter(Boolean).join(', ') || l.name).join(' · '), typeHint: j.type && j.type.name, sal: j.salary, posted: iso(j.published_date), url: j.url, via: 'Breezy' });
      });
    }
    if (t === 'sr') { // "Company@pk" reads one country only
      const [co, cc] = slug.split('@'), base = 'https://api.smartrecruiters.com/v1/companies/' + co + '/postings';
      const d = await getJSON(base + '?limit=100' + (cc ? '&country=' + cc : ''));
      return d.content.map(j => { const l = j.location || {}, code = String(l.country || '').toUpperCase(); return job(src, { id: ref + ':' + j.id, title: j.name, company: label || j.company.name, mode: l.remote ? 'remote' : l.hybrid ? 'hybrid' : '', loc: [l.city, Places.byCode[code] ? Places.byCode[code].name : code].filter(Boolean).join(', '), typeHint: j.typeOfEmployment && j.typeOfEmployment.label, levelHint: j.experienceLevel && j.experienceLevel.label, posted: iso(j.releasedDate), url: 'https://jobs.smartrecruiters.com/' + j.company.identifier + '/' + j.id, check: base + '/' + j.id, lazy: base + '/' + j.id, via: 'SmartRecruiters' }); });
    }
    if (t === 'tt') {
      const x = await getText('https://' + slug + '.teamtailor.com/jobs.rss');
      return [...x.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
        const all = n => [...m[1].matchAll(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>', 'g'))].map(k => unent(k[1]).trim()), rs = all('remoteStatus')[0] || '', cities = all('tt:city'), lands = all('tt:country');
        return job(src, { id: ref + ':' + (all('guid')[0] || all('link')[0]), title: all('title')[0], company: name, mode: /fully/i.test(rs) ? 'remote' : /hybrid/i.test(rs) ? 'hybrid' : '', loc: cities.map((c, i) => [c, lands[i]].filter(Boolean).join(', ')).join(' · '), posted: iso(all('pubDate')[0]), url: all('link')[0], desc: all('description')[0], via: 'Teamtailor' });
      });
    }
    if (t === 'zoho') { // the public page carries its openings as JSON; Zoho gives no posting date
      const m = ((await getText('https://' + slug + '.zohorecruit.com/jobs/Careers')).match(/<input[^>]*id="jobs"[^>]*>/) || [''])[0].match(/value="([^"]*)"/);
      if (!m) throw new Error('Page changed');
      return JSON.parse(unent(m[1])).filter(j => j.Publish !== false).map(j => job(src, { id: ref + ':' + j.id, title: j.Posting_Title || j.Job_Opening_Name, company: name, mode: j.Remote_Job ? 'remote' : '', loc: [j.City, j.Country].filter(Boolean).join(', '), typeHint: j.Job_Type, posted: iso(j.Date_Opened), url: 'https://' + slug + '.zohorecruit.com/jobs/Careers/' + j.id, desc: j.Job_Description, via: 'Zoho Recruit' }));
    }
    if (t === 'jazz') {
      const host = 'https://' + slug + '.applytojob.com', x = await getText(host + '/apply/jobs'), seen = new Set();
      return [...x.matchAll(/<tr id="row_job_(\d{4})(\d\d)(\d\d)\d*_[^"]*"[\s\S]*?<\/tr>/g)].map(m => {
        const a = m[0].match(/<a[^>]*href="([^"?]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/), td = m[0].split(/<td[^>]*>/);
        if (!a || seen.has(a[1])) return null; seen.add(a[1]);
        return job(src, { id: ref + ':' + a[1], title: text(a[2]), company: name, loc: [...new Set(text(td[td.length - 1]).split(/,\s*/))].join(', '), posted: iso(m[1] + '-' + m[2] + '-' + m[3]), url: host + a[1], via: 'JazzHR' });
      }).filter(Boolean);
    }
    throw new Error('Unknown board type');
  }

  /* ---------- keyword matching ---------- */
  const SYN = [['qa', 'quality assurance', 'quality engineer', 'quality analyst', 'sdet', 'tester', 'testing', 'test', 'tests', 'sqa', 'quality engineering', 'qc', 'quality control'], ['developer', 'engineer', 'dev', 'programmer', 'entwickler'], ['frontend', 'front end', 'front-end'], ['backend', 'back end', 'back-end'], ['fullstack', 'full stack', 'full-stack'], ['javascript', 'js'], ['typescript', 'ts'], ['golang', 'go'], ['node', 'nodejs', 'node.js'], ['react', 'reactjs', 'react.js'], ['ml', 'machine learning'], ['ai', 'artificial intelligence'], ['ux', 'user experience'], ['ui', 'user interface'], ['devops', 'sre', 'site reliability', 'platform engineer'], ['automation', 'automated'], ['hr', 'human resources', 'people operations'], ['software', 'web', 'application']].map(s => s.map(norm));
  const PHRASES = [['quality assurance', 'qa'], ['front end', 'frontend'], ['back end', 'backend'], ['full stack', 'fullstack'], ['machine learning', 'ml'], ['artificial intelligence', 'ai'], ['user experience', 'ux'], ['user interface', 'ui'], ['human resources', 'hr'], ['site reliability', 'sre']];
  const SOFT = new Set('senior sr junior jr lead principal staff mid entry level intern i ii iii remote hybrid onsite job jobs the a of and for in engineer developer analyst specialist software automation manual associate expert'.split(' '));
  function toks(k) { let s = ' ' + norm(k) + ' '; PHRASES.forEach(([a, b]) => { s = s.replace(' ' + a + ' ', ' ' + b + ' '); }); return s.trim().split(' ').filter(Boolean); }
  /** The words that must be present; the rest only improve the ranking. */
  function core(k) { const t = toks(k), c = t.filter(x => !SOFT.has(x)); if (c.length) return c; const d = t.filter(x => !/^(senior|sr|junior|jr|lead|principal|staff|mid|entry|level|i|ii|iii|remote|hybrid|onsite|jobs?|the|a|of|and|for|in)$/.test(x)); return d.length ? d : t; }
  const alts = t => { const s = SYN.find(x => x.includes(t)); return s || [t]; };
  const has = (hay, t) => alts(t).some(a => hay.includes(' ' + a + ' '));
  const TECH = /software|automation|sdet|engineer|developer|web|mobile|app|api|cloud|data|platform|quality assurance|\bs?qa\b/;
  function matcher(keywords, inDesc, home) {
    const ks = keywords.map(k => ({ k, all: toks(k), core: core(k), tech: /software|automation|engineer|developer|\bs?qa\b|sdet/i.test(k) })).filter(x => x.all.length);
    return j => {
      if (!ks.length) return { score: 1, hit: '' };
      const title = ' ' + norm(j.title) + ' ', tags = ' ' + norm(j.tags.join(' ')) + ' ';
      const extra = j.kind === 'post' || inDesc ? ' ' + norm(j.body) + ' ' : '';
      let best = 0, hit = '';
      for (const x of ks) {
        let s = 0;
        if (x.core.every(t => has(title, t))) s = 60 + 40 * x.all.filter(t => has(title, t)).length / x.all.length;
        else if (x.core.some(t => has(title, t)) && x.core.every(t => has(title, t) || has(tags, t))) s = 45;
        else if (extra && x.core.every(t => j.kind === 'post' ? alts(t).filter(a => !/^(test|tests|testing|web|go|application)$/.test(a)).some(a => extra.includes(' ' + a + ' ')) : extra.includes(' ' + t + ' '))) s = 25;
        if (s && title.includes(' ' + norm(x.k) + ' ')) s += 15;
        // "Test technician (metal)" is not a software tester
        if (s >= 45 && x.core.some(t => alts(t).includes('qa')) && !TECH.test(title) && !TECH.test(tags)) s = x.tech ? 0 : 30;
        if (s && x.tech && x.core.some(t => alts(t).includes('qa')) && /food|manufactur|\bgmp\b|construction|clinical|weld|warehouse|laborator|chemi|pharma|supplier|linguistic|translat/.test(title)) s = 0;
        // Security testing and factory quality control are other professions.
        if (s && x.core.some(t => alts(t).includes('qa')) && (/penetration|pentest/.test(title) && !/penetration|pentest|security/i.test(x.k) || / qc | quality control /.test(title) && !TECH.test(title))) s = 0;
        // "Test engineer" is also a hardware trade: without a software word in the title, the description must show software testing.
        if (s >= 45 && x.core.some(t => alts(t).includes('qa')) && !/software|automation|sdet|\bs?qa\b|web|mobile|\bapi\b|\bapp\b|manual test|user acceptance|\buat\b/.test(title)) {
          const signs = new Set((j.body.toLowerCase().match(/selenium|cypress|playwright|appium|postman|jira|test cases?|regression|test automation|automated test|\bapis?\b|software|ci\/cd|agile|scrum|web app/g) || []));
          // Some lists carry no description; then an employer in the user's own country gets the benefit of the doubt.
          if (j.body ? signs.size < 3 : !/quality assurance/.test(title) && !(j.direct && j.codes.includes(home))) s = 0;
        }
        if (s > best) { best = s; hit = x.k; }
      }
      return { score: best, hit };
    };
  }

  /* ---------- trust ---------- */
  const SCAM = [/registration fee|processing fee|security deposit|refundable deposit|pay (a|the) (small )?fee|training fee/i, /(earn|make) (up to )?[$₹£€]?\s?\d[\d,]* ?(per|a|\/) ?day.{0,60}(from home|no experience)/i, /(whatsapp|telegram) (only|us|me|number|at|\+?\d)/i, /no experience (needed|required).{0,80}(earn|\$\d)/i, /(data entry|typing) (job )?from home/i, /wire transfer|gift cards?|cash a check/i];
  const PLACEHOLDER = /ai task creation|ai (trainer|training|rater|annotator)\b|profit share|launch your own|talent (pool|community|network|pipeline)|general (application|interest)|future (opportunit|opening|role)|expression of interest|speculative|spontaneous application|initiativbewerbung|don.?t see (a|the|your)|\btest job\b|evergreen|interested in joining|join our (team|talent)/i;
  function distrust(j) {
    if (!j.url || !j.title) return 'incomplete';
    if (j.kind === 'job' && !j.company) return 'no company named';
    if (!j.posted && !j.direct) return 'no posting date';
    if (PLACEHOLDER.test(j.title)) return 'placeholder, not a real opening';
    if (!j.direct && SCAM.some(r => r.test(j.body))) return 'scam wording';
    return '';
  }

  /* ---------- filter + dedupe ---------- */
  /** The same employer under small spelling differences: "Acme Inc." and "ACME (Pvt) Ltd" are both "acme". */
  const firm = s => { let n = norm(s), o; do { o = n; n = n.replace(/ (inc|llc|ltd|limited|pvt|private|gmbh|corp|corporation|co|plc)$/, ''); } while (n !== o); return n; };
  const jobKey = j => j.jk || (j.jk = firm(j.company) + '|' + norm(j.title));
  /** What employers' own pages say about who can apply; it overrides a job board's "anywhere". */
  function ownWord(jobs, home, fits) {
    const m = new Map();
    for (const j of jobs) if (j.direct && fits(j).score) { const k = jobKey(j), v = reach(j, home); if (m.get(k) !== 'yes') m.set(k, v); }
    return m;
  }
  const DEF = { keywords: [], exclude: [], countries: [], region: '', city: '', worldwide: true, modes: [], days: 30, types: [], levels: [], minSalary: 0, salaryOnly: false, emailOnly: false, directOnly: false, company: '', home: 'PK', openOnly: true, inDesc: false, visa: false, hideGhost: false, sort: 'first', off: [] };
  /** Many employers never write "full-time" because it goes without saying; other types are always named. */
  const typeFits = (j, types) => types.includes(j.type || 'fulltime');
  /** A title without a level is judged by the years the text asks for, and passes when it names none. */
  function levelFits(j, levels) {
    if (j.level) return levels.includes(j.level);
    if (j.yk !== j.body.length) { j.yk = j.body.length; j.years = g.Match ? g.Match.yearsOf(j.body) : 0; }
    return !j.years || levels.some(l => l === 'intern' ? false : l === 'entry' ? j.years <= 2 : l === 'mid' ? j.years >= 2 && j.years <= 5 : j.years >= 5);
  }
  /** Why a job is outside the filters, in the reader's words. */
  function misses(j, f) {
    const out = [], T = { fulltime: 'Full-time', parttime: 'Part-time', contract: 'Contract', internship: 'Internship' }, L = { intern: 'Internship', entry: 'Entry level', mid: 'Mid level', senior: 'Senior', lead: 'Lead level', director: 'Director level' }, M = { remote: 'Remote', hybrid: 'Hybrid' };
    if (f.city && !norm(j.loc).includes(norm(f.city))) out.push('Not in ' + f.city);
    if (f.modes.length && f.modes.length < 3 && !f.modes.includes(j.mode || 'onsite')) out.push(M[j.mode] || 'On-site');
    if (f.types.length && !typeFits(j, f.types)) out.push(T[j.type]);
    if (f.levels.length && !levelFits(j, f.levels)) out.push(L[j.level] || j.years + '+ years');
    if ((f.salaryOnly || f.minSalary) && !j.sal) out.push('No salary shown'); else if (f.minSalary && !(j.salYear >= f.minSalary)) out.push('Lower salary');
    if (f.emailOnly && !j.email && !j.mailed) out.push('No email to apply');
    if (f.directOnly && !j.direct) out.push('From a job board');
    if (f.visa && !sponsors(j.body)) out.push('No word on visa help');
    if (f.company && !norm(j.company).includes(norm(f.company))) out.push('Another company');
    if (j.posted && Date.now() - j.posted > f.days * DAY) out.push('Older');
    return out;
  }
  const NEXT = ['US', 'GB', 'CA'];
  /** The order of the feed: the user's own country (or the places they chose), remote work open to them, then USA, UK and Canada, then the rest. */
  function tier(j, f) {
    const here = f.countries.length || f.region ? f.countries.some(c => j.codes.includes(c)) || !!f.region && (j.regions.includes(f.region) || j.codes.some(c => Places.byCode[c].region === f.region)) : j.codes.includes(f.home);
    return here ? 0 : j.mode === 'remote' && reach(j, f.home) === 'yes' ? 1 : j.codes.some(c => NEXT.includes(c)) ? 2 : 3;
  }
  function filter(jobs, f, opt) {
    f = Object.assign({}, DEF, f); opt = opt || {};
    const match = matcher(f.keywords, f.inDesc, f.home), mk = JSON.stringify([f.keywords, f.inDesc, f.home]); let own = null; const now = Date.now(), ex = f.exclude.map(norm).filter(Boolean), out = [];
    // The keyword check is the slow part and gives the same answer until the words or the text change.
    const fits = j => { if (j.mk !== mk || j.md !== (j.desc || '').length) { j.mk = mk; j.md = (j.desc || '').length; j.mr = match(j); } return j.mr; };
    const drop = { closed: 0, old: 0, untrusted: 0, duplicate: 0, unreachable: 0, unsaid: 0 };
    for (const j of jobs) {
      if (f.off.includes(j.src) || opt.blocked && opt.blocked.has(firm(j.company))) continue;
      const m = fits(j); if (!m.score) continue;
      const t = ' ' + norm(j.title + ' ' + j.company) + ' ';
      if (ex.some(e => t.includes(' ' + e + ' '))) continue;
      if (f.company && !norm(j.company).includes(norm(f.company))) continue;
      if (f.countries.length || f.region) {
        // A country and a region together mean either of them.
        const near = f.countries.some(c => j.codes.includes(c) || (!j.codes.length && j.regions.includes(Places.byCode[c].region)))
          || (f.region && (j.regions.includes(f.region) || j.codes.some(c => Places.byCode[c].region === f.region)));
        const wide = j.worldwide || j.mode === 'remote' && !j.codes.length && !j.regions.length && (!f.openOnly || reach(j, f.home) !== 'no');
        if (!near && !(f.worldwide && wide)) continue;
      }
      if (f.city && !norm(j.loc).includes(norm(f.city))) continue;
      if (f.modes.length && f.modes.length < 3 && !f.modes.includes(j.mode || (j.kind === 'job' ? 'onsite' : 'x'))) continue;
      if (f.types.length && !typeFits(j, f.types)) continue;
      if (f.levels.length && !levelFits(j, f.levels)) continue;
      if (f.salaryOnly && !j.sal) continue;
      if (f.minSalary && !(j.salYear >= f.minSalary)) continue;
      if (f.emailOnly && !j.email && !j.mailed) continue;
      if (f.directOnly && !j.direct) continue;
      if (f.visa && !sponsors(j.body)) continue;
      if (j.expires && j.expires < now || opt.closed && opt.closed.has(j.id)) { drop.closed++; continue; }
      // The default month does not hide an opening that an employer in the user's own country still lists itself.
      const max = f.days >= 30 && j.direct && j.codes.includes(f.home) ? Math.max(365, f.days) : f.days;
      if (!j.posted && f.days < 30 || j.posted && now - j.posted > max * DAY) { drop.old++; continue; }
      if (distrust(j)) { drop.untrusted++; continue; }
      if (f.openOnly && (j.mode === 'remote' || j.mode === 'hybrid')) { let v = reach(j, f.home); if (v === 'yes' && !j.direct && (own = own || ownWord(jobs, f.home, fits)).get(jobKey(j)) === 'no') v = 'no'; if (v !== 'yes') { drop[v === 'no' ? 'unreachable' : 'unsaid']++; continue; } }
      out.push(Object.assign({ score: m.score, hit: m.hit }, j));
    }
    out.sort((a, b) => b.direct - a.direct || b.posted - a.posted);
    const seen = new Map(), uniq = [];
    for (const j of out) {
      const k = j.kind === 'post' ? j.url : jobKey(j);
      if (seen.has(k)) { const o = seen.get(k); if (o.locs.indexOf(j.loc) < 0) o.locs.push(j.loc); if (!o.email) o.email = j.email; drop.duplicate++; continue; }
      j.locs = [j.loc]; seen.set(k, j); uniq.push(j);
    }
    if (f.sort === 'first') uniq.forEach(j => { j.tier = tier(j, f); });
    const by = { first: (a, b) => a.tier - b.tier || b.posted - a.posted, recent: (a, b) => b.posted - a.posted, relevant: (a, b) => b.score - a.score || b.posted - a.posted, salary: (a, b) => b.salYear - a.salYear || b.posted - a.posted };
    uniq.sort(by[f.sort] || by.recent);
    return { jobs: uniq, drop };
  }

  /* ---------- loading ---------- */
  const cache = new Map(), running = new Map();
  let store = null;
  async function load(f, keys, boards, opt) {
    f = Object.assign({}, DEF, f); opt = opt || {};
    const ctx = { keywords: f.keywords.length ? f.keywords : ['software engineer'], countries: f.countries, modes: f.modes, days: f.days, keys: keys || {}, boards: boards || [], light: !!opt.light, openOnly: f.openOnly, home: f.home, region: f.region, inDesc: f.inDesc };
    const status = {}, tell = (s, jobs) => { if (opt.onUpdate) opt.onUpdate(s.id, jobs, status); };
    const use = SOURCES.filter(s => !f.off.includes(s.id) && (!s.key || ctx.keys[s.key]));
    const one = async s => {
      const ck = s.id + (s.byQuery ? JSON.stringify([ctx.keywords, s.key || !ctx.openOnly ? [ctx.countries, ctx.region] : ctx.home, s.key ? ctx.modes : 0, s.key ? ctx.days : 0, s.key && ctx.keys[s.key]]) : s.direct ? ctx.home + ctx.boards.join() + ctx.light + (s.files ? s.files(ctx) : '') : '');
      let c = cache.get(ck);
      if (!c && s.persist && store) { try { c = JSON.parse(store.getItem('cache:' + s.id)); } catch (e) { c = null; } }
      // A manual refresh re-reads the source, except where its owner limits how often we may ask.
      const ttl = opt.force && !s.key && !s.persist && !s.late ? 5 * 60e3 : s.ttl;
      if (!c || Date.now() - c.at > ttl) {
        try {
          // A second search started meanwhile waits for the same answer instead of asking again.
          let run = running.get(ck);
          if (!run) {
            run = { parts: [] }; running.set(ck, run);
            run.done = (async () => { try { const v = { jobs: await s.load(Object.assign({ part: jobs => run.parts.forEach(p => p(jobs)) }, ctx)), at: Date.now(), seen: s.seen }; cache.set(ck, v); return v; } finally { running.delete(ck); } })();
          }
          run.parts.push(jobs => { status[s.id] = { count: jobs.length, at: Date.now(), part: true }; tell(s, jobs); });
          c = await run.done;
          if (s.persist && store) try { store.setItem('cache:' + s.id, JSON.stringify(c)); } catch (e) { /* full: memory cache is enough */ }
        } catch (e) {
          // Without a connection the last copy stays for a day; every job shows when it was last seen open.
          const old = !e.status && c && Date.now() - c.at < DAY ? c : null;
          status[s.id] = old ? { error: e.message || 'Failed', at: old.at, count: old.jobs.length } : { error: e.message || 'Failed' }; if (!old) cache.delete(ck);
          return tell(s, old ? old.jobs : []);
        }
      }
      status[s.id] = { count: c.jobs.length, at: c.seen || c.at }; tell(s, c.jobs);
    };
    // The sources that matter most to the user go first; the big ones start when those are in, or after ten seconds.
    const first = Promise.all(use.filter(s => !s.late).map(one));
    await Promise.race([first, new Promise(ok => setTimeout(ok, 10e3))]);
    if (opt.onFirst) opt.onFirst();
    await Promise.all([first].concat(use.filter(s => s.late).map(one)));
    return status;
  }
  /** Asks the source whether a job is still open: 'open', 'closed' or 'unknown'. */
  async function verify(j) {
    if (!j.check) return 'unknown';
    try {
      const r = await http(j.check);
      return r.status === 200 ? 'open' : r.status === 404 || r.status === 410 ? 'closed' : 'unknown';
    } catch (e) { return 'unknown'; }
  }
  async function details(j) {
    if (!j.lazy || j.desc) return j;
    if (j.lazy === 'board') { // this system shows its jobs only all together
      const x = j.id.split(':').slice(1, 3).join(':'), own = (await board(SOURCES[0], x + '|' + j.company)).find(o => o.id === j.id);
      if (!own) { const e = new Error('Not listed any more'); e.status = 404; throw e; }
      j.lazy = null; j.desc = own.desc; if (own.desc) { j.body = own.body; j.email = own.email; } return j;
    }
    const d = await getJSON(j.lazy);
    j.desc = d.jobAd ? Object.values(d.jobAd.sections || {}).filter(s => s && s.text).map(s => '<h3>' + esc(s.title) + '</h3>' + s.text).join('') : unent(d.content); j.body = text(j.desc); j.email = findEmail(j.body); j.mode = j.mode || modeOf('', '', '', j.body);
    return j;
  }
  /** Searches that LinkedIn, X and Indeed only allow on their own pages. */
  function outside(f) {
    f = Object.assign({}, DEF, f);
    const ks = f.keywords.length ? f.keywords : ['software engineer'], or = ks.slice(0, 5).map(k => '"' + k + '"').join(' OR ');
    const place = f.countries[0] ? Places.byCode[f.countries[0]].name : f.region || '';
    const tpr = { 1: 'r86400', 3: 'r259200', 7: 'r604800' }[f.days] || 'r2592000';
    const wt = f.modes.map(m => ({ onsite: 1, remote: 2, hybrid: 3 }[m])).join('%2C');
    const IND = { GB: 'uk.', IN: 'in.', PK: 'pk.', AE: 'ae.', CA: 'ca.', DE: 'de.', SA: 'sa.', AU: 'au.', SG: 'sg.', FR: 'fr.', NL: 'nl.', IE: 'ie.', QA: 'qa.' }[f.countries[0]] || 'www.';
    const tbs = f.days <= 1 ? 'qdr:d' : f.days <= 7 ? 'qdr:w' : 'qdr:m';
    return {
      jobs: [
        { id: 'in', name: 'LinkedIn Jobs', url: 'https://www.linkedin.com/jobs/search/?keywords=' + q(or) + '&location=' + q(place || 'Worldwide') + '&f_TPR=' + tpr + (wt ? '&f_WT=' + wt : '') + '&sortBy=DD' },
        { id: 'ID', name: 'Indeed', url: 'https://' + IND + 'indeed.com/jobs?q=' + q('(' + or + ')') + '&l=' + (f.modes.length === 1 && f.modes[0] === 'remote' ? 'Remote' : q(f.city || '')) + '&sort=date&fromage=' + Math.min(f.days, 14) },
        { id: 'G', name: 'Google Jobs', url: 'https://www.google.com/search?udm=8&q=' + q(ks[0] + ' jobs ' + (f.modes.includes('remote') ? 'remote ' : '') + place) }
      ].concat(f.countries.includes('PK') ? [{ id: 'R', name: 'Rozee.pk', url: 'https://www.rozee.pk/job/jsearch/q/' + q(ks[0]) }] : []),
      posts: [
        { id: 'in', name: 'LinkedIn posts', note: 'No login needed (through Google)', url: 'https://www.google.com/search?tbs=' + tbs + '&q=' + q('site:linkedin.com/posts ("hiring" OR "we are looking for") (' + or + ') ' + place) },
        { id: 'x', name: 'X (Twitter) posts', note: 'X asks you to log in', url: 'https://x.com/search?f=live&q=' + q('("hiring" OR "looking for") (' + or + ') ' + place + ' -filter:replies') },
        { id: 'in', name: 'LinkedIn posts, live', note: 'LinkedIn asks you to log in', url: 'https://www.linkedin.com/search/results/content/?sortBy=%22date_posted%22&keywords=' + q('hiring ' + ks[0] + ' ' + place) }
      ]
    };
  }
  /* ---------- people ---------- */
  const PEOPLE = {
    countries: ['PK', 'US', 'CA', 'GB', 'IT', 'AU', 'DE', 'NL', 'NZ', 'SG'],
    roles: {
      recruiter: { name: 'Recruiters', words: ['recruiter', 'talent acquisition'], ask: 'technical recruiter or talent acquisition specialist who hires for software companies' },
      founder: { name: 'Founders', words: ['founder', 'co-founder', 'CEO'], also: 'software', ask: 'founder or co-founder of a software or IT company' },
      tester: { name: 'Testers and SDETs', words: ['QA engineer', 'SDET', 'software tester', 'SQA engineer'], ask: 'software tester, QA engineer or SDET at a software company' },
      senior: { name: 'QA leads and heads', words: ['QA lead', 'QA manager', 'head of QA', 'director of quality engineering'], ask: 'QA lead, QA manager or head of quality engineering at a software company' }
    }
  };
  /** LinkedIn shows people only on its own pages, so these open the same search there or on Google. */
  function peopleLinks(role, code) {
    const R = PEOPLE.roles[role], land = Places.byCode[code].name, or = R.words.map(w => '"' + w + '"').join(' OR '), sub = { PK: 'pk.', CA: 'ca.', GB: 'uk.', IT: 'it.', AU: 'au.', DE: 'de.', NL: 'nl.', NZ: 'nz.', SG: 'sg.' }[code] || 'www.';
    return [
      { id: 'G', name: R.name + ' in ' + land, note: 'LinkedIn profiles through Google, no login', url: 'https://www.google.com/search?q=' + q('site:' + sub + 'linkedin.com/in (' + or + ') ' + (R.also ? R.also + ' ' : '') + (code === 'US' ? '"United States"' : land)) },
      { id: 'in', name: 'Search inside LinkedIn', note: 'LinkedIn asks you to log in', url: 'https://www.linkedin.com/search/results/people/?origin=GLOBAL_SEARCH_HEADER&keywords=' + q(R.words[0] + ' ' + (R.also ? R.also + ' ' : '') + land) }
    ];
  }
  /** Public LinkedIn profiles from Exa's people index, with the user's own key. */
  async function findPeople(role, code, key) {
    const land = Places.byCode[code].name;
    const r = await http('https://api.exa.ai/search', { 'x-api-key': key, 'Content-Type': 'application/json' }, JSON.stringify({ query: PEOPLE.roles[role].ask + ', based in ' + land, category: 'people', type: 'auto', numResults: 25, contents: { text: { maxCharacters: 600 } } }));
    if (r.status !== 200) { const e = new Error(r.status === 401 || r.status === 403 ? 'Exa did not accept the key' : r.status === 402 || r.status === 429 ? 'The free Exa limit is used up for now' : r.status ? 'Exa answered with error ' + r.status : 'No connection'); throw e; }
    return pickPeople(JSON.parse(r.body).results, code);
  }
  function pickPeople(results, code) {
    const seen = new Set();
    return arr(results).map(p => {
      const m = String(p.url || '').match(/^https?:\/\/(?:([a-z]{2,3})\.)?linkedin\.com\/in\/([^/?#]+)/i); if (!m || seen.has(m[2].toLowerCase())) return null;
      const about = text(p.text || arr(p.highlights).join(' ')), title = unent(p.title || '').replace(/\s*[|–-]\s*LinkedIn.*$/i, ''), cut = title.search(/\s[-–|]\s/);
      const where = Places.parse(about.slice(0, 400) + ' ' + title).codes, sub = { uk: 'GB' }[m[1]] || String(m[1] || '').toUpperCase();
      // Only people who are visibly in the chosen country; nobody is shown on a guess.
      if (Places.byCode[sub] ? sub !== code : !where.includes(code) || where[0] !== code && where.length > 2) return null;
      seen.add(m[2].toLowerCase());
      return { name: (cut > 0 ? title.slice(0, cut) : title || p.author || m[2]).trim(), head: cut > 0 ? title.slice(cut).replace(/^\s*[-–|]\s*/, '') : '', about: about.slice(0, 220), url: 'https://www.linkedin.com/in/' + m[2], code };
    }).filter(Boolean);
  }
  g.Engine = { tier, LANDS, TESTY, SOURCES, PEOPLE, peopleLinks, findPeople, pickPeople, reach, sponsors, DEF, load, filter, verify, details, outside, text, esc, norm, matcher, findEmail, distrust, day, firm, jobKey, misses, readBoard: spec => board(SOURCES[0], spec), init(fn, st) { http = fn; store = st || null; } };
})(typeof window === 'undefined' ? globalThis : window);
