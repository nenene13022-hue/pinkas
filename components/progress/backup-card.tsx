"use client";

import { useRef, useState } from "react";
import { Copy, Download, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { packBackup, readAll, unpackBackup } from "@/lib/backup";

/** Copy or download all progress, and restore it on another device. */
export function BackupCard() {
  const [code, setCode] = useState("");
  const [paste, setPaste] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  // A checked backup waiting for "yes": restoring overwrites what is on this device.
  const [pending, setPending] = useState<Record<string, string> | null>(null);
  const file = useRef<HTMLInputElement>(null);

  function make() {
    try {
      const packed = packBackup(readAll(localStorage));
      setCode(packed);
      return packed;
    } catch {
      setMessage({ ok: false, text: "הדפדפן לא מאפשר לקרוא את הנתונים השמורים." });
      return "";
    }
  }

  async function copy() {
    const packed = make();
    if (!packed) return;
    try {
      await navigator.clipboard.writeText(packed);
      setMessage({ ok: true, text: "הקוד הועתק. שמרו אותו בהודעה לעצמכם או בפתקים." });
    } catch {
      setMessage({ ok: true, text: "סמנו את הקוד שמופיע למטה והעתיקו אותו." });
    }
  }

  function download() {
    const packed = make();
    if (!packed) return;
    const url = URL.createObjectURL(new Blob([packed], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `pinkas-backup-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage({ ok: true, text: "קובץ הגיבוי ירד למכשיר." });
  }

  function restore(text: string) {
    try {
      setPending(unpackBackup(text));
      setMessage(null);
    } catch (error) {
      setPending(null);
      setMessage({ ok: false, text: error instanceof Error ? error.message : "השחזור נכשל." });
    }
  }

  function confirmRestore() {
    if (!pending) return;
    try {
      for (const [key, value] of Object.entries(pending)) localStorage.setItem(key, value);
      setMessage({ ok: true, text: `שוחזרו ${Object.keys(pending).length} פריטים. הדף נטען מחדש.` });
      setPending(null);
      setTimeout(() => window.location.reload(), 900);
    } catch {
      setMessage({ ok: false, text: "הדפדפן לא מאפשר לשמור את הנתונים." });
    }
  }

  return (
    <section className="space-y-3 rounded-3xl border bg-card p-5 shadow-soft">
      <h2 className="text-lg font-bold">גיבוי ושחזור</h2>
      <p className="text-sm text-muted-foreground">
        ההתקדמות נשמרת רק בדפדפן הזה. לפני החלפת טלפון או ניקוי נתונים, שמרו גיבוי, ושחזרו אותו במכשיר החדש.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-11" onClick={copy}>
          <Copy />
          העתקת קוד גיבוי
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={download}>
          <Download />
          הורדת קובץ
        </Button>
      </div>
      {code ? (
        <textarea readOnly value={code} rows={3} dir="ltr" className="w-full rounded-xl border bg-background p-2 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      ) : null}
      <div className="space-y-2 border-t pt-3">
        <label htmlFor="restore" className="block text-sm font-medium">
          שחזור: הדביקו כאן קוד גיבוי
        </label>
        <textarea id="restore" value={paste} onChange={(e) => setPaste(e.target.value)} rows={3} dir="ltr" className="w-full rounded-xl border bg-background p-2 text-base" placeholder="PINKAS1:..." />
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" className="h-11" disabled={!paste.trim()} onClick={() => restore(paste)}>
            שחזור מהקוד
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => file.current?.click()}>
            <Upload />
            שחזור מקובץ
          </Button>
          <input
            ref={file}
            type="file"
            accept=".txt,text/plain"
            className="hidden"
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              if (picked) restore(await picked.text());
              e.target.value = "";
            }}
          />
        </div>
        <p className="text-xs text-muted-foreground">השחזור מחליף את ההתקדמות שבמכשיר הזה בזו שבגיבוי.</p>
        {pending ? (
          <div className="rounded-2xl border border-primary/40 bg-background p-4" role="alertdialog" aria-label="אישור שחזור">
            <p className="font-semibold">לשחזר את הגיבוי?</p>
            <p className="mt-1 text-sm text-muted-foreground">
              ההתקדמות שבמכשיר הזה תוחלף בזו שבגיבוי. אי אפשר לבטל את זה אחר כך.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" className="h-11" onClick={confirmRestore}>
                כן, לשחזר
              </Button>
              <Button type="button" variant="outline" className="h-11" onClick={() => setPending(null)}>
                ביטול
              </Button>
            </div>
          </div>
        ) : null}
      </div>
      {message ? (
        <p role="status" className={message.ok ? "text-sm text-success" : "text-sm text-destructive"}>
          {message.text}
        </p>
      ) : null}
    </section>
  );
}
