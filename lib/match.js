/* Everything about the person and the job together: skills, experience, follow-ups, reposts, the ready email. No UI in here. */
(function (g) {
  const DAY = 864e5;
  /* Name shown, then the ways it is written. A plain word is matched whole; capitals matter only in a /…/ without "i". */
  const SKILLS = [
    ['Selenium'], ['Playwright'], ['Cypress'], ['Appium'], ['WebdriverIO', 'webdriver\\.?io'], ['Puppeteer'], ['Katalon'], ['TestComplete'], ['Ranorex'], ['Robot Framework'], ['Cucumber'], ['BDD', 'bdd|behaviou?r[- ]driven'], ['Gherkin'], ['TestNG'], ['JUnit'], ['Pytest', 'py\\.?test'], ['Mocha'], ['Jest'], ['Espresso'], ['XCUITest'], ['BrowserStack', 'browser ?stack'], ['Sauce Labs', 'sauce ?labs'],
    ['Postman'], ['REST Assured', 'rest[- ]?assured'], ['SoapUI', 'soap ?ui'], ['Swagger', 'swagger|openapi'], ['JMeter', 'j-?meter'], ['k6'], ['LoadRunner', 'load ?runner'], ['Gatling'], ['Locust'], ['TestRail', 'test ?rail'], ['Zephyr'], ['Xray', 'x-?ray(?= (test|for jira|jira))'], ['qTest'], ['Charles Proxy'], ['Burp Suite', 'burp( suite)?'], ['OWASP'],
    ['Manual testing', 'manual(ly)?( and automat\\w+| \\/ automat\\w+| software| qa)? test\\w*'], ['Test automation', 'test automation|automat(ed|ion|ing) (qa |software |regression |functional |ui |api |e2e |end-to-end )?(test\\w*|framework\\w*|script\\w*|suite\\w*)|qa automation'], ['API testing', 'api[s]? (and \\w+ )?(test\\w*|automation|validation)|test\\w* (of )?(restful |rest )?apis?'], ['Regression testing', 'regression'], ['Performance testing', '(performance|load|stress)( and \\w+| \\/ \\w+|,? \\w+,?)? test\\w*'], ['Security testing', '(security|penetration) test\\w*|pentest\\w*'], ['Mobile testing', 'mobile (app\\w* )?(test\\w*|qa|automation)'], ['UI testing', '(ui|gui|front-?end) (test\\w*|automation)'], ['Usability testing', 'usability test\\w*'], ['Accessibility testing', 'accessibility( test\\w*)?|wcag'], ['Integration testing', 'integration test\\w*'], ['Smoke testing', 'smoke( and sanity)? test\\w*|sanity test\\w*'], ['UAT', 'uat|user acceptance'], ['Exploratory testing', 'exploratory'], ['Test cases', 'test[- ]cases?|test scenarios?'], ['Test plans', 'test (plan\\w*|strateg\\w+)'], ['Bug tracking', '(bug|defect|issue)[- ](track\\w*|report\\w*|triage|management|life ?cycle)'], ['SDLC', 'sdlc|software development life ?cycle'], ['STLC', 'stlc|software testing life ?cycle'], ['ISTQB'],
    ['Java'], ['JavaScript', 'java ?script|es6'], ['TypeScript', 'type ?script'], ['Python'], ['C#', 'c#|c sharp'], ['.NET', '\\.net|dotnet|asp\\.net'], ['C++', 'c\\+\\+'], ['PHP'], ['Ruby', 'ruby( on rails)?'], ['Go', /\bGolang\b|\bGo(?= (?:developer|engineer|language|programming))|(?:, |\/|\()Go(?=,|\/|\)|\.| and | or )/], ['Rust', /\bRust\b/], ['Kotlin'], ['Swift', /\bSwift\b/], ['Scala', /\bScala\b/], ['Groovy'], ['Dart'], ['Bash', 'bash|shell script\\w*'],
    ['React', /\bReact(?:\.?[jJ][sS])?\b(?! Native)|\breact\.?js\b/], ['React Native', 'react native'], ['Angular', 'angular(js)?'], ['Vue', 'vue(\\.?js)?'], ['Next.js', 'next\\.?js'], ['Node.js', 'node(\\.?js)?'], ['Express', /\bExpress(?:\.?js)\b/i], ['Django'], ['Flask'], ['FastAPI', 'fast ?api'], ['Laravel'], ['Spring', /\bSpring(?: Boot)?\b(?! (?:20|semester|break))/], ['Flutter'], ['HTML', 'html5?'], ['CSS', 'css3?'], ['Tailwind'], ['Redux'], ['WordPress'], ['Shopify'], ['Unity', /\bUnity(?:3D)?\b/], ['Android', 'android'], ['iOS', /\biOS\b/],
    ['SQL', 'sql'], ['MySQL'], ['PostgreSQL', 'postgres(ql)?'], ['SQL Server', '(ms |microsoft )?sql server|t-?sql'], ['Oracle'], ['MongoDB', 'mongo(db)?'], ['Redis'], ['Elasticsearch', 'elastic ?search'], ['Firebase'], ['Snowflake'], ['BigQuery', 'big ?query'], ['Kafka'], ['RabbitMQ', 'rabbit ?mq'], ['Spark', /\b(?:Apache |Py)?Spark\b/], ['Airflow'], ['dbt', /\bdbt\b/], ['Tableau'], ['Power BI', 'power ?bi'], ['Excel', /\b(?:MS |Microsoft )?Excel\b/],
    ['REST APIs', 'rest(ful)?[- ]?(apis?|services?|web services?)'], ['GraphQL'], ['gRPC'], ['SOAP', /\bSOAP\b/], ['Microservices', 'micro-?services?'],
    ['Git', 'git'], ['GitHub', 'git ?hub( actions)?'], ['GitLab', 'git ?lab'], ['Bitbucket'], ['CI/CD', 'ci ?\\/ ?cd|continuous (integration|delivery|deployment)'], ['Jenkins'], ['CircleCI', 'circle ?ci'], ['Azure DevOps', 'azure devops'], ['Docker', 'docker|containeri[sz]ation'], ['Kubernetes', 'kubernetes|k8s'], ['Terraform'], ['Ansible'], ['Helm', /\bHelm\b/], ['Linux', 'linux|unix'], ['AWS', 'aws|amazon web services'], ['Azure', 'azure(?! devops)'], ['Google Cloud', 'gcp|google cloud'], ['Datadog'], ['Grafana'], ['Kibana'], ['Splunk'], ['Prometheus'], ['New Relic'],
    ['Agile', 'agile'], ['Scrum'], ['Kanban'], ['Jira'], ['Confluence'], ['Trello'], ['Asana', /\bAsana\b/], ['Salesforce'], ['SAP', /\bSAP\b/], ['ServiceNow', 'service ?now'], ['Figma'], ['Adobe XD'], ['Photoshop'],
    ['Machine learning', 'machine learning|ml'], ['LLMs', 'llms?|large language models?'], ['AI tools', 'copilot|chatgpt|claude code|cursor (ai|ide)'], ['TensorFlow'], ['PyTorch'], ['Pandas'], ['Data analysis', 'data analy\\w+'], ['ETL', 'etl'], ['Payments', 'payment (systems?|gateways?|processing)|fintech'], ['E-commerce', 'e-?commerce'], ['HIPAA'], ['SaaS', 'saas']
  ].map(([name, re]) => {
    const plain = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return { name, re: re instanceof RegExp ? re : new RegExp('(?<![\\w+#.])(?:' + (re || plain) + ')(?![\\w+#])', 'i') };
  });
  const NAMES = SKILLS.map(s => s.name), byLower = new Map(NAMES.map(n => [n.toLowerCase(), n]));
  function skillsOf(t) { t = String(t || ''); return SKILLS.filter(s => s.re.test(t)).map(s => s.name); }
  /** One skill as the person typed it, under the name used here when there is one. */
  function skillName(s) { s = s.trim(); const f = skillsOf(s); return byLower.get(s.toLowerCase()) || (f.length === 1 ? f[0] : s); }
  /** Years of experience a text asks for or states. Of "5+ years in QA, 2+ with Java" it is the 5; of "3-5 years" the 3. */
  function yearsOf(t) {
    let best = 0;
    for (const m of String(t || '').matchAll(/(\d{1,2})(?:\.\d)?\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b([^.\n]{0,60})/gi)) {
      const n = +m[1], near = t.slice(Math.max(0, m.index - 40), m.index) + m[2];
      if (n >= 1 && n <= 20 && /experien|work(?:ing|ed)?|testing|\bqa\b|develop|hands-on/i.test(near) && !/\bold\b|\bage\b|founded|history|we have|our (?:team|company)/i.test(near)) best = Math.max(best, n);
    }
    return best;
  }
  /** What a job asks for. Saved copies carry a short text only, so what was found in the full one is kept with them. */
  const needs = new Map();
  function need(j) {
    if (j.need) return j.need;
    const k = j.id + '|' + j.body.length; let n = needs.get(k);
    if (!n) {
      if (needs.size > 4000) needs.clear();
      n = { skills: skillsOf(j.title + '\n' + j.body + '\n' + (j.tags || []).join(', ')), years: yearsOf(j.body) };
      needs.set(k, n);
    }
    return n;
  }
  /** Null when the listing names too few skills for a percentage to mean anything. */
  function score(me, j) {
    if (!me || !me.skills || !me.skills.length) return null;
    const n = need(j); if (n.skills.length < 3) return null;
    const mine = new Set(me.skills.map(s => s.toLowerCase())), text = (' ' + j.body + ' ').toLowerCase();
    const have = n.skills.filter(s => mine.has(s.toLowerCase())), missing = n.skills.filter(s => !mine.has(s.toLowerCase()));
    // Skills the person typed that are not in the dictionary count when the listing names them.
    const own = me.skills.filter(s => !byLower.has(s.toLowerCase()) && s.length > 2 && text.includes(s.toLowerCase()));
    return { pct: Math.round(100 * (have.length + own.length) / (n.skills.length + own.length)), have: have.concat(own), missing, years: n.years, short: !!(n.years && me.years && n.years > me.years) };
  }

  /* ---------- reposted and stale openings ---------- */
  /** Keeps, for each employer and title: first seen, latest posting date, times reposted, last seen. */
  function remember(hist, jobs) {
    const now = Date.now();
    for (const j of jobs) {
      if (j.kind !== 'job') continue;
      const k = g.Engine.jobKey(j), h = hist[k];
      if (!h) { hist[k] = [j.posted ? Math.min(j.posted, now) : now, j.posted || 0, 0, now]; continue; }
      if (j.posted && h[1] && j.posted - h[1] > 3 * DAY) h[2]++;
      if (j.posted) { h[1] = Math.max(h[1], j.posted); h[0] = Math.min(h[0], j.posted); }
      h[3] = now;
    }
    const ks = Object.keys(hist);
    if (ks.length > 3000) ks.sort((a, b) => hist[a][3] - hist[b][3]).slice(0, ks.length - 3000).forEach(k => { delete hist[k]; });
    return hist;
  }
  function ghost(hist, j) {
    if (j.kind !== 'job') return '';
    const h = hist[g.Engine.jobKey(j)], first = Math.min(h ? h[0] : Date.now(), j.posted || Date.now()), months = Math.floor((Date.now() - first) / (30 * DAY));
    if (h && h[2] >= 2) return 'Reposted ' + h[2] + ' times';
    return months >= 3 ? 'Open for ' + months + ' months' : '';
  }

  /* ---------- applications ---------- */
  const due = applied => Object.values(applied).filter(j => j.follow && j.follow <= Date.now() && !j.closed && (j.stage || 'applied') !== 'rejected' && j.stage !== 'offer').sort((a, b) => a.follow - b.follow);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  /** A ready application or follow-up. It says only what the person entered and what the job asks for. */
  function letter(me, j, again) {
    me = me || {}; const s = score(me, j), have = (s ? s.have : []).slice(0, 6), post = j.kind === 'post';
    const role = post && j.src !== 'hn' ? '' : j.title.replace(/\s+/g, ' ').slice(0, 90), what = role ? 'the ' + role + ' role' : 'the role in your post', team = !post && j.company ? 'Hello ' + j.company + ' team,' : 'Hello,';
    const sign = ['Regards,', me.name, me.phone, me.link].filter(Boolean).join('\n');
    if (again) return { subject: 'Following up: ' + (role || 'my application') + (me.name ? ', ' + me.name : ''), body: [team, 'I applied for ' + what + (again.at ? ' on ' + new Date(again.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '') + ' and I am still interested. Could you tell me where my application stands?', 'I can send anything else you need.', sign].join('\n\n') };
    const about = [me.years ? 'I have ' + me.years + (me.years === 1 ? ' year' : ' years') + ' of experience' + (have.length ? ', including ' + list(have) : '') + '.' : have.length ? 'I have worked with ' + list(have) + '.' : ''].filter(Boolean);
    return { subject: 'Application: ' + (role || 'the role you posted') + (me.name ? ', ' + me.name : ''), body: [team, 'I would like to apply for ' + what + '.'].concat(about, 'My CV is attached. I would be glad to talk about how I can help.', sign).join('\n\n') };
  }
  /* ---------- searches and the week ---------- */
  const FIELDS = f => Object.keys(g.Engine.DEF).filter(k => k !== 'off' && k !== 'home').map(k => f[k] === undefined ? g.Engine.DEF[k] : f[k]);
  const sameSearch = (a, b) => JSON.stringify(FIELDS(a)) === JSON.stringify(FIELDS(b));
  /** What decides which jobs come in. A search that was never run has no "new" jobs yet, only unread ones. */
  const seedKey = f => JSON.stringify([f.keywords, f.countries, f.region, f.modes, f.levels, f.types, f.openOnly, f.worldwide]);
  const channel = a => a.how === 'email' ? 'Email' : a.direct ? 'Company sites' : a.via || ((g.Engine.SOURCES.find(s => s.id === a.src) || {}).name || 'Other');
  /** Applications and answers since a moment, and which way of applying brought the answers. */
  function week(applied, since) {
    const all = Object.values(applied), first = a => (a.log || []).find(l => l.s !== 'applied'), at = (a, s) => (a.log || []).some(l => l.s === s && l.at >= since), by = {};
    for (const a of all) { const c = by[channel(a)] = by[channel(a)] || { name: channel(a), sent: 0, answers: 0, good: 0 }; c.sent++; if (first(a)) c.answers++; if ((a.log || []).some(l => l.s === 'interview' || l.s === 'offer')) c.good++; }
    return { sent: all.filter(a => a.savedAt >= since).length, interview: all.filter(a => at(a, 'interview')).length, offer: all.filter(a => at(a, 'offer')).length, rejected: all.filter(a => at(a, 'rejected')).length, total: all.length, by: Object.values(by).sort((a, b) => b.good - a.good || b.answers - a.answers || b.sent - a.sent) };
  }
  /** The skills that most of these jobs name. */
  function demand(jobs, me) {
    const n = {}, mine = new Set(((me || {}).skills || []).map(s => s.toLowerCase())); let of = 0;
    for (const j of jobs) { const k = need(j).skills; if (k.length < 3) continue; of++; k.forEach(s => { n[s] = (n[s] || 0) + 1; }); }
    return { of, top: Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, c]) => ({ name, pct: Math.round(100 * c / of), have: mine.has(name.toLowerCase()) })) };
  }
  g.Match = { sameSearch, seedKey, week, demand, NAMES, skillsOf, skillName, yearsOf, need, score, remember, ghost, due, letter };
})(typeof window === 'undefined' ? globalThis : window);
