// Reads your public GitHub data and saves it to profile/data/github.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN set: skipping fetch. Cards will use sample data.');
  process.exit(0);
}
const login = process.env.GITHUB_USER || cfg.username;

async function gql(query, variables) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error(JSON.stringify(j.errors || j));
  return j.data;
}

const base = await gql(
  `query($login:String!){ user(login:$login){
    createdAt followers{totalCount}
    pullRequests{totalCount} issues{totalCount}
    repositories(ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false,first:100,orderBy:{field:PUSHED_AT,direction:DESC}){
      totalCount
      nodes{ stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){ edges{ size node{ name } } } }
    }
  } }`,
  { login }
);
const u = base.user;
const created = new Date(u.createdAt);
const now = new Date();
const calendar = [];
let commits = 0;
for (let y = created.getUTCFullYear(); y <= now.getUTCFullYear(); y++) {
  const from = new Date(Math.max(created.getTime(), Date.UTC(y, 0, 1)));
  const to = new Date(Math.min(now.getTime(), Date.UTC(y, 11, 31, 23, 59, 59)));
  const d = await gql(
    `query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
      contributionsCollection(from:$from,to:$to){
        totalCommitContributions
        contributionCalendar{ weeks{ contributionDays{ date contributionCount } } }
      } } }`,
    { login, from: from.toISOString(), to: to.toISOString() }
  );
  const c = d.user.contributionsCollection;
  commits += c.totalCommitContributions;
  for (const w of c.contributionCalendar.weeks)
    for (const day of w.contributionDays) calendar.push({ date: day.date, count: day.contributionCount });
}
const seen = new Map();
for (const d of calendar) seen.set(d.date, d.count);
const flat = [...seen].map(([date, count]) => ({ date, count })).sort((a, b) => a.date.localeCompare(b.date));

const langs = {};
let stars = 0;
for (const r of u.repositories.nodes) {
  stars += r.stargazerCount;
  for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] || 0) + e.size;
}
const out = {
  login,
  fetchedAt: now.toISOString(),
  stats: {
    commits,
    prs: u.pullRequests.totalCount,
    issues: u.issues.totalCount,
    stars,
    repos: u.repositories.totalCount,
    followers: u.followers.totalCount,
    total: flat.reduce((s, d) => s + d.count, 0),
  },
  calendar: flat,
  languages: Object.entries(langs).map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size),
};
fs.mkdirSync(path.join(ROOT, 'data'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/github.json'), JSON.stringify(out));
console.log(`Saved data for ${login}: ${out.stats.total} contributions, ${out.stats.repos} repos.`);
