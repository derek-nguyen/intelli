export const labels = {
  overview:'Overview', all:'All notes', favorites:'Favorites', recent:'Recently viewed', updated:'Recently updated'
};
export type View = keyof typeof labels;
export const defaults = {
  view:'overview' as View, folder:'', q:'', type:'', topic:'', since:'', sort:'', offset:0,
};
export const initial = {
  ...defaults, open:[] as string[], recent:[] as string[], viewed:[] as string[], selected:'', y:0, previewY:0, origin:'',
};
const sessionKey = 'intelli.reader.tab.v1';
const favoritesKey = 'intelli.reader.stars.v1';
export const validId = (id:string)=>/^(?:[a-f0-9]{64}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(id);
function keys(value:unknown): string[] {
  return Array.isArray(value) ? value.filter(v=>typeof v==='string' && /^[a-f0-9]{24}$/.test(v)) : [];
}
export function resume(): typeof initial {
  try {
    const data = JSON.parse(sessionStorage.getItem(sessionKey) ?? 'null');
    if (!data || !Object.hasOwn(labels,data.view) || !Array.isArray(data.open) ||
      !data.open.every((v:unknown)=>typeof v==='string') ||
      Object.entries(initial).some(([k,v])=>typeof data[k]!==typeof v)) return initial;
    return {...data, recent:keys(data.recent), viewed:keys(data.viewed)};
  } catch { return initial; }
}
export function preferences() {
  try { return keys(JSON.parse(localStorage.getItem(favoritesKey) ?? '[]')); }
  catch { return []; }
}
export function saveFavorites(values:string[]) {
  try { localStorage.setItem(favoritesKey,JSON.stringify(values)); return true; }
  catch { return false; }
}
export function remember(state: typeof initial | null) {
  try {
    if (state) sessionStorage.setItem(sessionKey, JSON.stringify(state));
    else sessionStorage.removeItem(sessionKey);
  } catch { /* Private browsing can disable storage. Keep the open page usable. */ }
}
