/**
 * Web 版: 何も描かない。Web は常に最新が配信されるので更新の「やること」は要らない。
 * ネイティブ用（header-update-todo.tsx）の版確認・Modal・アイコンを Web のチャンクに入れないための分離。
 */
export function HeaderUpdateTodo(_props: { compact?: boolean }) {
  return null;
}

export function useHasPendingStoreUpdate(): boolean {
  return false;
}
