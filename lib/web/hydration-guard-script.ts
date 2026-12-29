/**
 * ★2026-12-29: 書き出したページと違う URL で開かれたとき（Vercel の「どのパスも index.html」の受け皿で
 *   /u/<slug>・/zukan/<県>・/e/<id> などを開いたとき）は、hydration をせずに描き直す。
 *   書き出しの HTML はトップ（または [slug] の型だけ）の中身なので、そのまま hydration すると必ず
 *   React の #418（中身の食い違い）になり、作り直しになる。最初から描き直せば同じ結果でエラーが出ない。
 *   Expo は bodyNodes の最後で `globalThis.__EXPO_ROUTER_HYDRATE__=true` を書くので、先に読み取り専用にしておく。
 *   pathname が分からないときは何もしない（今までどおり hydration）。
 */
export function hydrationGuardScript(renderedPathname: string | undefined): string | null {
  if (!renderedPathname) return null;
  return `(function(){try{var r=${JSON.stringify(renderedPathname)};var p=location.pathname;try{p=decodeURIComponent(p)}catch(e){}p=p.replace(/\.html$/,"");if(p.length>1&&p.charAt(p.length-1)==="/")p=p.slice(0,-1);if(p==="/index")p="/";if(r.indexOf("[")===-1&&r===p)return;Object.defineProperty(globalThis,"__EXPO_ROUTER_HYDRATE__",{configurable:true,get:function(){return false},set:function(){}})}catch(e){}})();`;
}
