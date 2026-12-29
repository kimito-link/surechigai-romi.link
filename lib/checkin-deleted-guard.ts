/**
 * 完了画面に出している足あとが、あとから消されたかを見分ける。
 *
 * ★2026-12-29 moto g64y（1.0.6）: 軌跡タブで足あとを消しても、現在地タブには「足あとを残しました」と
 *   消した足あとのシェア用の見本が、開き直すまで残っていた。
 *   記録した直後は、軌跡の一覧（zukan.myTrail）にまだ新しい足あとが入っていないことがある。
 *   そこで「一度一覧に出た足あとが、一覧から消えた」ときだけ消されたとみなす（直後に誤って閉じない）。
 */
export type CheckinTrailWatch = { seen: boolean; deleted: boolean };

export function watchCheckinInTrail(
  locationId: number | null,
  trailIds: readonly number[] | null | undefined,
  seenBefore: boolean,
): CheckinTrailWatch {
  if (locationId == null || locationId <= 0 || !trailIds) return { seen: seenBefore, deleted: false };
  const inTrail = trailIds.includes(locationId);
  if (inTrail) return { seen: true, deleted: false };
  return { seen: seenBefore, deleted: seenBefore };
}
