/** follow-target.mjs — 本番の追従先を見る・固定する・main に戻す(正本は scripts/lib/follow-target.mjs)。
 *  見る:   node scripts/follow-target.mjs
 *  固定:   node scripts/follow-target.mjs --pin known-good/<版> --reason "<なぜ戻すか>"
 *  再開:   node scripts/follow-target.mjs --resume
 *  決める: node scripts/follow-target.mjs --resolve   (deploy-vercel.yml が使う。main か固定先のタグを1行で出す)
 *  固定・再開は follow-target.json を書き換えるだけ。PR でマージすると、本番がその版に入れ替わる。 */
import { execFileSync } from 'node:child_process';
import { readFollowTarget, pinFollowTarget, resumeFollowTarget, pinVersion, REVERT_FLOOR } from './lib/follow-target.mjs';

const args = process.argv.slice(2);
const value = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

try {
  if (args.includes('--resolve')) {
    console.log(readFollowTarget().ref);
  } else if (args.includes('--resume')) {
    console.log(JSON.stringify(resumeFollowTarget('.')));
  } else if (value('--pin')) {
    const ref = value('--pin');
    pinVersion(ref);
    // タグが実在するか・下限より前でないかは git で確かめる(無いタグに固定するとデプロイが止まる)。
    try { git('rev-parse', '--verify', `refs/tags/${ref}^{commit}`); }
    catch { throw new Error(`タグ ${ref} がありません(git fetch --tags で取ってから)。`); }
    if (REVERT_FLOOR) {
      try { git('merge-base', '--is-ancestor', REVERT_FLOOR, `refs/tags/${ref}`); }
      catch { throw new Error(`${REVERT_FLOOR} より前へは戻せません(DB の形が変わったため、古い版は今の DB を読めません)。`); }
    }
    console.log(JSON.stringify(pinFollowTarget('.', ref, value('--reason'))));
  } else {
    console.log(JSON.stringify(readFollowTarget()));
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
