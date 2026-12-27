# Company job list
Open jobs that employers publish on their own hiring systems (Greenhouse, Lever, Ashby, Workable and others), collected every three hours. The newest list is in the [`lists`](../../tree/lists/jobs) branch, one file per country. Each entry has the title, place, date and a link to the employer's own page; the full text stays there. An employer that wants to be left out can open an issue.

`companies.txt` holds the employers, `collect.js` reads them: `node collect.js jobs lib`.
