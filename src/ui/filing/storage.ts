const key = 'filing-desk:workspace:v2';
let widgetState = null;
try { widgetState = JSON.parse(localStorage.getItem(key) ?? 'null'); } catch {}
window.openai = {
  widgetState,
  async setWidgetState(next) {
    this.widgetState = next;
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch (err) { document.getElementById('local-save-error')!.hidden = false; throw err; }
  }
};
