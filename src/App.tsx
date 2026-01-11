import { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

type Phase = "idle" | "running" | "paused" | "done";

type Preset = {
  id: string;
  name: string;
  seconds: number;
  emoji?: string;
};

type ImportItem = {
  id?: string;
  name?: string;
  university?: string;
  학교?: string;
  minutes?: number;
  timeMinutes?: number;
  시간?: number;
  seconds?: number;
  emoji?: string;
  icon?: string;
};

const STORAGE_KEY = "essay_timer_presets_v2";

const DEFAULT_PRESETS: Preset[] = [
];

function formatHMS(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hh > 0 ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}

function formatDuration(seconds: number) {
  const totalMin = Math.round(seconds / 60);
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return mm === 0 ? `${hh}:00` : `${hh}:${String(mm).padStart(2, "0")}`;
}

function beep() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.value = 0.06;
    o.start();
    setTimeout(() => {
      o.stop();
      ctx.close();
    }, 180);
  } catch {}
}

function vibrate(ms: number) {
  if ("vibrate" in navigator) (navigator as any).vibrate(ms);
}

function sanitizeId(raw: string) {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9가-힣-_]/g, "");
}

function mergeById(base: Preset[], incoming: Preset[]) {
  const map = new Map<string, Preset>();
  base.forEach((p) => map.set(p.id, p));
  incoming.forEach((p) => map.set(p.id, p));
  return Array.from(map.values());
}

function normalizeImport(items: ImportItem[]): Preset[] {
  const out: Preset[] = [];
  for (const it of items) {
    const name = String(it.name ?? it.university ?? it.학교 ?? "").trim();
    if (!name) continue;

    const minutesVal = it.minutes ?? it.timeMinutes ?? it.시간;
    const secondsVal = it.seconds;

    const seconds =
      typeof secondsVal === "number"
        ? Math.floor(secondsVal)
        : typeof minutesVal === "number"
          ? Math.floor(minutesVal * 60)
          : NaN;

    if (!Number.isFinite(seconds) || seconds <= 0) continue;

    const idRaw = String(it.id ?? name);
    const id = sanitizeId(idRaw) || sanitizeId(name) || String(Date.now());

    const emoji = String(it.emoji ?? it.icon ?? "").trim();

    out.push({
      id,
      name,
      seconds,
      emoji: emoji || undefined,
    });
  }
  return out;
}

function parseCSV(text: string): Preset[] {
  const lines = text
    .replace(/\r/g, "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return [];

  let startIdx = 0;
  const first = lines[0].toLowerCase();
  if (first.includes("학교") || first.includes("name") || first.includes("university") || first.includes("시간") || first.includes("minutes")) {
    startIdx = 1;
  }

  const items: ImportItem[] = [];
  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    if (cols.length < 2) continue;
    const name = cols[0];
    const minutes = Number(cols[1]);
    const emoji = cols[2] ?? "";
    if (!name || !Number.isFinite(minutes)) continue;
    items.push({ name, minutes, emoji });
  }
  return normalizeImport(items);
}

function getExt(filename: string) {
  const m = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

export default function App() {
  const [presets, setPresets] = useState<Preset[]>(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PRESETS;
    try {
      const saved = JSON.parse(raw) as Preset[];
      if (!Array.isArray(saved)) return DEFAULT_PRESETS;
      const safe = saved.filter(
        (p) => p && typeof p.id === "string" && typeof p.name === "string" && typeof p.seconds === "number"
      );
      return mergeById(DEFAULT_PRESETS, safe);
    } catch {
      return DEFAULT_PRESETS;
    }
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
  }, [presets]);

  const [phase, setPhase] = useState<Phase>("idle");
  const [label, setLabel] = useState<string>("");
  const [total, setTotal] = useState<number>(0);
  const [left, setLeft] = useState<number>(0);

  const endMsRef = useRef<number | null>(null);
  const notified5Ref = useRef(false);

  const [importError, setImportError] = useState<string>("");
  const [toast, setToast] = useState<string>("");

  const progress = useMemo(() => {
    if (total <= 0) return 0;
    return Math.min(1, Math.max(0, (total - left) / total));
  }, [total, left]);

  const R = 84;
  const C = 2 * Math.PI * R;
  const dash = C * (1 - progress);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (phase !== "running") return;

    const t = window.setInterval(() => {
      if (endMsRef.current === null) return;
      const msLeft = endMsRef.current - performance.now();
      const next = Math.max(0, Math.ceil(msLeft / 1000));

      setLeft(next);

      if (!notified5Ref.current && next <= 300 && next > 0) {
        notified5Ref.current = true;
        beep();
        vibrate(120);
      }

      if (next === 0) {
        setPhase("done");
        beep();
        beep();
        beep();
        vibrate(300);
        endMsRef.current = null;
      }
    }, 200);

    return () => window.clearInterval(t);
  }, [phase]);

  const startPreset = (name: string, seconds: number) => {
    setLabel(name);
    setTotal(seconds);
    setLeft(seconds);
    setPhase("running");
    notified5Ref.current = false;
    endMsRef.current = performance.now() + seconds * 1000;
    beep();
  };

  const pause = () => {
    if (phase !== "running") return;
    setPhase("paused");
    endMsRef.current = null;
  };

  const resume = () => {
    if (phase !== "paused") return;
    setPhase("running");
    endMsRef.current = performance.now() + left * 1000;
  };

  const resetTimer = () => {
    setPhase("idle");
    setLabel("");
    setTotal(0);
    setLeft(0);
    endMsRef.current = null;
    notified5Ref.current = false;
  };

  const resetPresetsToDefault = () => {
    setPresets(DEFAULT_PRESETS);
    setToast("기본 프리셋으로 초기화했어요");
  };

  const exportJSON = () => {
    const exportItems = presets.map((p) => ({
      id: p.id,
      name: p.name,
      minutes: Math.round(p.seconds / 60),
      emoji: p.emoji ?? "",
    }));

    const blob = new Blob([JSON.stringify(exportItems, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "presets.json";
    a.click();
    URL.revokeObjectURL(url);
    setToast("presets.json을 저장했어요");
  };

  const exportCSV = () => {
    const rows = [
      ["학교", "시간(분)", "이모지(선택)"].join(","),
      ...presets.map((p) => [p.name, String(Math.round(p.seconds / 60)), (p.emoji ?? "")].join(",")),
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "presets.csv";
    a.click();
    URL.revokeObjectURL(url);
    setToast("presets.csv를 저장했어요");
  };

  const onImportFile: React.ChangeEventHandler<HTMLInputElement> = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setImportError("");
      const text = await file.text();
      const ext = getExt(file.name);
      let imported: Preset[] = [];

      if (ext === "csv") {
        imported = parseCSV(text);
      } else if (ext === "json") {
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed)) {
          throw new Error("JSON은 배열([]) 형태여야 해요. 예시 파일을 참고해 주세요.");
        }
        imported = normalizeImport(parsed as ImportItem[]);
      } else {
        try {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed)) imported = normalizeImport(parsed as ImportItem[]);
        } catch {
          imported = parseCSV(text);
        }
      }

      if (imported.length === 0) {
        throw new Error("가져올 항목이 없어요. (학교명/시간(분) 형식 확인)");
      }

      setPresets((prev) => mergeById(prev, imported));
      setToast(`불러오기 완료: ${imported.length}개 반영`);
    } catch (err: any) {
      setImportError(err?.message ?? "파일을 읽는 중 오류가 발생했습니다.");
    } finally {
      e.target.value = "";
    }
  };

  const fullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {}
  };

  return (
    <div className="wrap">
      <header className="header">
        <div>
          <h1>논술 타이머</h1>
          <p>대학 버튼 클릭 → 즉시 시작 · 진행률 원형 표시 · 5분 전/종료 알림</p>
        </div>
        <button className="btn ghost" onClick={fullscreen}>전체화면</button>
      </header>

      <div className="toolbar">
        <label className="btn ghost fileBtn">
          설정 불러오기 (CSV/JSON)
          <input type="file" accept=".csv,.json,application/json,text/csv" onChange={onImportFile} />
        </label>

        <button className="btn ghost" onClick={exportCSV}>CSV 내보내기</button>
        <button className="btn ghost" onClick={exportJSON}>JSON 내보내기</button>
        <button className="btn danger" onClick={resetPresetsToDefault}>프리셋 초기화</button>

        {importError ? <span className="error">{importError}</span> : null}
      </div>

      {toast ? <div className="toast">{toast}</div> : null}

      <div className="buttons">
        {presets.map((p) => (
          <button
            key={p.id}
            className="uniBtn"
            onClick={() => startPreset(p.name, p.seconds)}
            aria-label={`${p.name} 시작`}
          >
            <div className="uniEmoji">{p.emoji ?? "🎯"}</div>
            <div className="uniName">{p.name}</div>
            <div className="uniTime">{formatDuration(p.seconds)}</div>
          </button>
        ))}
      </div>

      <section className="card">
        <div className="topRow">
          <div className="title">
            {label ? (
              <>
                <span className="chip">{label}</span>
                <span className={`phase ${phase}`}>{phase.toUpperCase()}</span>
              </>
            ) : (
              <span className="muted">대학을 선택하면 타이머가 시작돼요</span>
            )}
          </div>
          <div className="miniMuted">{total > 0 ? `총 ${Math.round(total / 60)}분` : ""}</div>
        </div>

        <div className="ringBox">
          <svg width="220" height="220" viewBox="0 0 220 220" className="ring" role="img" aria-label="진행률">
            <circle className="ringBg" cx="110" cy="110" r={R} />
            <circle className="ringFg" cx="110" cy="110" r={R} strokeDasharray={C} strokeDashoffset={dash} />
          </svg>

          <div className="center">
            <div className="time">{formatHMS(left)}</div>
            <div className="sub">{total > 0 ? `${Math.round(progress * 100)}% 진행` : ""}</div>
            <div className="hint">{phase === "running" ? "5분 전 알림 1회" : ""}</div>
          </div>
        </div>

        <div className="controls">
          {phase === "running" && (
            <button className="btn" onClick={pause}>일시정지</button>
          )}
          {phase === "paused" && (
            <button className="btn primary" onClick={resume}>재개</button>
          )}
          {(phase === "running" || phase === "paused" || phase === "done") && (
            <button className="btn ghost" onClick={resetTimer}>리셋</button>
          )}
        </div>
      </section>

      <footer className="footer">
        <div className="muted">
          <strong>CSV 예시</strong>: <code>학교,시간(분),이모지</code> / <code>고려대,120,🎓</code><br/>
          <strong>JSON 예시</strong>: <code>{'[{"name":"고려대","minutes":120,"emoji":"🎓"}]'}</code><br/>
          업로드 후 바로 목록에 반영되고, 같은 PC/브라우저에서는 자동 저장돼요.
        </div>
      </footer>
    </div>
  );
}
