import { useEffect, useState, type FormEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowLeft, Plus } from "lucide-react";

export function InsurerSettings({ canCreate, onBack }: { canCreate: boolean; onBack: () => void }) {
  const [names, setNames] = useState<string[] | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    void invoke<string[]>("list_insurers")
      .then(items => { if (active) setNames(items); })
      .catch(message => { if (active) setError(String(message)); });
    return () => { active = false; };
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || saving || !canCreate || !names) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      setNames(await invoke<string[]>("create_insurer", { name: name.trim() }));
      setName("");
      setNotice("Pojišťovna byla založena.");
    } catch (message) {
      setError(String(message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page payment-settings-page">
      <header className="page-header">
        <div><small>Nastavení</small><h1>Pojišťovny</h1></div>
        <button onClick={onBack}><ArrowLeft /> Zpět na nastavení</button>
      </header>
      {canCreate && <form className="payment-settings-form" onSubmit={create}>
        <label className="wide">Název pojišťovny
          <input required maxLength={200} disabled={saving || !names} value={name}
            onChange={event => { setName(event.target.value); setNotice(""); setError(""); }} />
        </label>
        <footer className="form-actions wide">
          <button type="submit" className="primary" disabled={!name.trim() || saving}>
            <Plus /> {saving ? "Ukládám…" : "Založit pojišťovnu"}
          </button>
        </footer>
      </form>}
      {error && <div role="alert" className="message error">{error}</div>}
      {notice && <div role="status" className="message success">{notice}</div>}
      <h2>Seznam pojišťoven</h2>
      {!names && !error && <p>Načítám pojišťovny…</p>}
      {names?.length === 0 && <p>Zatím není evidována žádná pojišťovna.</p>}
      {names && names.length > 0 && <div className="table-wrap">
        <table>
          <thead><tr><th>Název pojišťovny</th></tr></thead>
          <tbody>{[...names].sort(new Intl.Collator("cs").compare).map(item =>
            <tr key={item}><td>{item}</td></tr>
          )}</tbody>
        </table>
      </div>}
    </div>
  );
}
