import { useRef, useState } from "react";
import { backupFileName, readBackupFile, restoreFrom, toBackupFile } from "./backupFile";
import { useStore } from "./store";
import { track } from "./track";
import { EV } from "./events";
import { cx, Sheet } from "./ui";

/** Save everything to a JSON file, or merge one back in. Works without an account. */
export function FileBackup() {
  const { snapshot, restoreBackup } = useStore();
  const pickRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const save = () => {
    const url = URL.createObjectURL(new Blob([toBackupFile(snapshot())], { type: "application/json" }));
    const a = document.createElement("a");
    track(EV.backup_file_save);
    a.href = url; a.download = backupFileName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg({ ok: true, text: "Backup file saved. Keep it somewhere safe, like your Drive or a chat with yourself." });
  };
  const restore = async (f: File | undefined) => {
    if (!f) return;
    const file = readBackupFile(await f.text());
    if (!file) return setMsg({ ok: false, text: "That file isn't a Gully Scorer backup." });
    const { data, added } = restoreFrom(snapshot(), file);
    track(EV.backup_file_restore);
    restoreBackup(data);
    setMsg({ ok: true, text: added });
  };
  return (
    <div>
      <p className="text-sm font-semibold text-teal">Backup file</p>
      <p className="mt-1 text-xs text-mute">Everything in one file. Restoring never deletes.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={save} className="press min-h-12 rounded-2xl border-2 border-line px-2 text-sm font-semibold text-fg">Save a backup file</button>
        <button onClick={() => pickRef.current?.click()} className="press min-h-12 rounded-2xl border-2 border-line px-2 text-sm font-semibold text-fg">Restore from a file</button>
      </div>
      <input ref={pickRef} type="file" accept="application/json,.json" hidden
        onChange={(e) => { void restore(e.target.files?.[0]); e.target.value = ""; }} />
      {msg && <p className={cx("mt-3 text-sm font-medium", msg.ok ? "text-fg" : "text-out")}>{msg.text}</p>}
    </div>
  );
}

/** Header button that opens the local JSON backup sheet. */
export function AccountButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="press flex min-h-10 items-center rounded-full border border-line bg-key px-3 text-xs font-bold text-fg">Backup</button>
      {open && <Sheet title="Backup" onClose={() => setOpen(false)}><FileBackup /></Sheet>}
    </>
  );
}
