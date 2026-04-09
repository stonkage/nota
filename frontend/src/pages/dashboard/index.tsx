import Head from "next/head";
import { useEffect, useState, useCallback, useRef } from "react";
import { withAuth } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth";
import styles from "./dashboard.module.css";
import { APP_VERSION } from "@/generated/version";

type TextSize = "small" | "medium" | "large";
const TEXT_SIZE_MAP: Record<TextSize, string> = { small: "14px", medium: "16px", large: "18px" };

function applyTextSize(size: TextSize) {
  document.documentElement.style.fontSize = TEXT_SIZE_MAP[size];
  localStorage.setItem("textSize", size);
}

const ACCENT_COLORS: { label: string; color: string; dark: string }[] = [
  { label: "Yellow",  color: "#fbbc04", dark: "#e3a900" },
  { label: "Blue",    color: "#8ab4f8", dark: "#669df6" },
  { label: "Green",   color: "#81c995", dark: "#5bb974" },
  { label: "Red",     color: "#f28b82", dark: "#e66459" },
  { label: "Purple",  color: "#d7aefb", dark: "#c58af9" },
  { label: "Teal",    color: "#a8f0e6", dark: "#7ae8d8" },
  { label: "Pink",    color: "#fdcfe8", dark: "#fcb0d5" },
  { label: "Orange",  color: "#fc9c4a", dark: "#f0801c" },
];

function applyAccentColor(color: string, dark: string) {
  document.documentElement.style.setProperty("--accent", color);
  document.documentElement.style.setProperty("--accent-dark", dark);
  localStorage.setItem("accentColor", color);
  localStorage.setItem("accentDark", dark);
}

async function fireConfetti(type?: "grocery") {
  if (typeof window === "undefined") return;
  const mod = await import("canvas-confetti");
  // canvas-confetti is CJS; webpack wraps as { default: fn } but fallback to mod itself
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fn = (mod as any).default ?? mod;
  if (typeof fn !== "function") return;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fire = fn as any;
  if (type === "grocery" && typeof fire.shapeFromText === "function") {
    const foods = ["🍎", "🥦", "🍋", "🥕", "🍇", "🫐", "🧄", "🥑", "🍓", "🌽"];
    const shapes = foods.map((emoji: string) => fire.shapeFromText({ text: emoji, scalar: 2 }));
    fire({ particleCount: 80, spread: 80, origin: { y: 0.6 }, shapes, scalar: 2 });
  } else {
    fire({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
  }
}

/** Animated close: adds `closing` class, waits for animation, then calls `onDone`. */
function useCloseModal(duration = 200) {
  const [closing, setClosing] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const close = useCallback((onDone: () => void) => {
    setClosing(true);
    timerRef.current = setTimeout(() => {
      setClosing(false);
      onDone();
    }, duration);
  }, [duration]);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); }, []);

  return { closing, close };
}

// ── Types ─────────────────────────────────────────────────────────────────

interface ChecklistItem {
  id?: number;
  text: string;
  checked: boolean;
  position: number;
  category?: string | null;
}

interface ShareInfo {
  user_id: number;
  username: string;
  display_name: string | null;
  can_edit: boolean;
}

interface Item {
  id: number;
  title: string;
  content: string | null;
  item_type: "note" | "list" | "image" | "drawing" | "code" | "richtext" | "grocery";
  color: string;
  pinned: boolean;
  archived: boolean;
  trashed: boolean;
  trashed_at: string | null;
  labels: string[];
  code_language: string | null;
  checklist_items: ChecklistItem[];
  shares: ShareInfo[];
  is_shared_with_me: boolean;
  owner_username: string;
  created_at: string;
  updated_at: string;
}

const CARD_COLORS: Record<string, string> = {
  default: "var(--card-default)",
  yellow:  "#fbbc04",
  blue:    "#8ab4f8",
  green:   "#81c995",
  red:     "#f28b82",
  purple:  "#d7aefb",
  teal:    "#a8f0e6",
  pink:    "#fdcfe8",
  orange:  "#fc9c4a",
};

const LABEL_PALETTE = ["#fbbc04","#f28b82","#81c995","#8ab4f8","#d7aefb","#a8f0e6","#fdcfe8","#fc9c4a"];

const LANG_COLORS: Record<string, string> = {
  javascript: "#f7df1e",
  typescript: "#3178c6",
  python:     "#3572a5",
  bash:       "#4eaa25",
  sql:        "#e38c00",
  json:       "#9aa0a6",
  html:       "#e34c26",
  css:        "#563d7c",
  other:      "#9aa0a6",
};

// ── Types ─────────────────────────────────────────────────────────────────

interface ManagedUser {
  id: number;
  sub: string;
  username: string;
  email: string | null;
  role: string;
  display_name: string | null;
  avatar: string | null;
  created_at: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────

/** Minimal regex-based syntax highlighter — returns an array of {text, cls} tokens. */
function tokenise(code: string, lang: string): { text: string; cls: string }[] {
  const tokens: { text: string; cls: string }[] = [];
  const keywords: Record<string, string[]> = {
    javascript: ["const","let","var","function","return","if","else","for","while","class","import","export","from","default","new","this","typeof","instanceof","true","false","null","undefined","async","await","try","catch","throw"],
    typescript: ["const","let","var","function","return","if","else","for","while","class","import","export","from","default","new","this","typeof","instanceof","true","false","null","undefined","async","await","try","catch","throw","type","interface","extends","implements","enum","as","keyof","readonly"],
    python: ["def","return","if","elif","else","for","while","class","import","from","as","True","False","None","and","or","not","in","is","lambda","try","except","finally","with","yield","pass","break","continue","raise","del","global","nonlocal"],
    bash: ["if","then","else","fi","for","do","done","while","case","esac","function","return","in","echo","exit","export","source","local","readonly","unset"],
    sql: ["SELECT","FROM","WHERE","JOIN","LEFT","RIGHT","INNER","OUTER","ON","AND","OR","NOT","IN","AS","INSERT","INTO","VALUES","UPDATE","SET","DELETE","CREATE","TABLE","INDEX","DROP","ALTER","ADD","COLUMN","PRIMARY","KEY","UNIQUE","NULL","IS","ORDER","BY","GROUP","HAVING","LIMIT","OFFSET","DISTINCT","COUNT","SUM","AVG","MAX","MIN"],
    json: [],
    html: ["html","head","body","div","span","p","a","img","ul","ol","li","input","form","button","script","style","link","meta","title"],
    css: ["color","background","margin","padding","border","display","flex","grid","font","width","height","position","top","left","right","bottom","z-index","opacity","transform","transition"],
  };
  const kws = new Set((keywords[lang] ?? keywords.javascript).map((k) => k.toLowerCase()));

  // Simple token regex: strings, comments, numbers, words, punctuation
  const re = /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?\*\/)|(0x[0-9a-fA-F]+|\b\d+\.?\d*\b)|([a-zA-Z_$][a-zA-Z0-9_$]*)|(\s+)|([\s\S])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    if (m[1]) tokens.push({ text: m[1], cls: "codeStr" });
    else if (m[2]) tokens.push({ text: m[2], cls: "codeCmt" });
    else if (m[3]) tokens.push({ text: m[3], cls: "codeNum" });
    else if (m[4]) tokens.push({ text: m[4], cls: kws.has(m[4].toLowerCase()) ? "codeKw" : "" });
    else tokens.push({ text: m[5] ?? m[6] ?? "", cls: "" });
  }
  return tokens;
}

function resizeImageToBase64(file: File, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) { reject(new Error("no canvas context")); return; }
      const s = Math.min(img.width, img.height);
      const x = (img.width - s) / 2;
      const y = (img.height - s) / 2;
      ctx.drawImage(img, x, y, s, s, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

// ── Dashboard Page ────────────────────────────────────────────────────────

function DashboardPage({ user }: { user: SessionUser }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "notes" | "lists" | string>("all");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [fabOpen, setFabOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const composeClose = useCloseModal(300);
  const editClose = useCloseModal(310);
  const profileClose = useCloseModal(280);
  const settingsClose = useCloseModal(280);
  const fabClose = useCloseModal(220);

  const [cardMenuOpen, setCardMenuOpen] = useState<Item | null>(null);
  const [labelsModalItem, setLabelsModalItem] = useState<Item | null>(null);
  const [labelsModalInput, setLabelsModalInput] = useState("");
  const [labelsModalList, setLabelsModalList] = useState<string[]>([]);
  const [labelColorTarget, setLabelColorTarget] = useState<string | null>(null);
  const [pendingNewLabel, setPendingNewLabel] = useState<string | null>(null);
  const [pendingNewLabelColor, setPendingNewLabelColor] = useState(LABEL_PALETTE[0]);
  const [shareModalItem, setShareModalItem] = useState<Item | null>(null);
  const [allUsers, setAllUsers] = useState<{ id: number; username: string; display_name: string | null }[]>([]);

  // User management (admin)
  const [userList, setUserList] = useState<ManagedUser[]>([]);
  const [userMgmtMsg, setUserMgmtMsg] = useState<{ id: number; ok: boolean; text: string } | null>(null);
  const [userEditOpen, setUserEditOpen] = useState<ManagedUser | null>(null);
  const [userEditRole, setUserEditRole] = useState("");
  const [resetPwValue, setResetPwValue] = useState("");
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [createUserName, setCreateUserName] = useState("");
  const [createUserPw, setCreateUserPw] = useState("");
  const [createUserRole, setCreateUserRole] = useState<"editor" | "viewer" | "admin">("editor");
  const [createUserMsg, setCreateUserMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile state (fetched from /api/me when settings opens)
  const [profile, setProfile] = useState<{
    display_name: string | null;
    avatar: string | null;
    email: string | null;
  } | null>(null);

  // Settings form state
  const [settingDisplayName, setSettingDisplayName] = useState("");
  const [settingEmail, setSettingEmail] = useState("");
  const [settingProfileMsg, setSettingProfileMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [settingCurPw, setSettingCurPw] = useState("");
  const [settingNewPw, setSettingNewPw] = useState("");
  const [settingPwMsg, setSettingPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [settingMinPwLen, setSettingMinPwLen] = useState(8);
  const [settingAutoArchive, setSettingAutoArchive] = useState(false);
  const [settingTrashDays, setSettingTrashDays] = useState(30);
  const [settingCaseInsensitive, setSettingCaseInsensitive] = useState(true);
  const [settingSessionDays, setSettingSessionDays] = useState(30);
  const [settingAdminMsg, setSettingAdminMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // OIDC settings
  const [settingOidcEnabled, setSettingOidcEnabled] = useState(false);
  const [settingOidcProviderUrl, setSettingOidcProviderUrl] = useState("");
  const [settingOidcClientId, setSettingOidcClientId] = useState("");
  const [settingOidcClientSecret, setSettingOidcClientSecret] = useState("");
  const [settingOidcScopes, setSettingOidcScopes] = useState("openid email profile");
  const [settingOidcDisplayName, setSettingOidcDisplayName] = useState("SSO");
  const [settingOidcMsg, setSettingOidcMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [confettiEnabled, setConfettiEnabled] = useState(true);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [visibleTypes, setVisibleTypes] = useState<Set<string>>(new Set(["note", "list", "image", "drawing", "code", "richtext", "grocery"]));
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest" | "az">("newest");
  const [textSize, setTextSize] = useState<TextSize>("medium");
  const [accentColor, setAccentColor] = useState(ACCENT_COLORS[0].color);
  const [backupIncludeTrashed, setBackupIncludeTrashed] = useState(false);
  const [backupIncludeArchived, setBackupIncludeArchived] = useState(true);
  const [backupMsg, setBackupMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Label management (settings)
  const [settingLabels, setSettingLabels] = useState<{ name: string; color: string }[]>([]);
  const [settingLabelNewName, setSettingLabelNewName] = useState("");
  const [settingLabelNewColor, setSettingLabelNewColor] = useState(LABEL_PALETTE[0]);
  const [settingLabelMsg, setSettingLabelMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [settingLabelRenaming, setSettingLabelRenaming] = useState<string | null>(null);
  const [settingLabelRenameValue, setSettingLabelRenameValue] = useState("");
  const [settingLabelRenameColor, setSettingLabelRenameColor] = useState(LABEL_PALETTE[0]);

  // Compose modal
  const [composing, setComposing] = useState(false);
  const [composeType, setComposeType] = useState<"note" | "list" | "image" | "drawing" | "code" | "richtext" | "grocery">("note");
  const [newTitle, setNewTitle] = useState("");
  const [newNote, setNewNote] = useState("");
  const [checklistDraft, setChecklistDraft] = useState<{ text: string; checked: boolean; category?: string | null }[]>([
    { text: "", checked: false },
  ]);
  const [composeLabels, setComposeLabels] = useState<string[]>([]);
  const [composeLabelInput, setComposeLabelInput] = useState("");

  // Edit modal
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editChecklist, setEditChecklist] = useState<{ text: string; checked: boolean; category?: string | null }[]>([]);
  // Refs updated inside setters (not at render time) so saveEdit always reads the
  // latest value even if React hasn't committed the re-render yet
  const editChecklistRef = useRef<{ text: string; checked: boolean; category?: string | null }[]>([]);
  const [groceryQuickAdd, setGroceryQuickAdd] = useState("");
  const [groceryCategories, setGroceryCategories] = useState<string[]>([]);
  const [settingGroceryCategories, setSettingGroceryCategories] = useState<string[]>([]);
  const [settingGroceryCatInput, setSettingGroceryCatInput] = useState("");
  const [settingGroceryCatMsg, setSettingGroceryCatMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const editTitleRef = useRef("");
  const editNoteRef = useRef("");
  const dragIndexRef = useRef<number | null>(null);
  const [editLabels, setEditLabels] = useState<string[]>([]);
  const [editLabelInput, setEditLabelInput] = useState("");

  // Sharing state (for edit modal)
  const [shareInput, setShareInput] = useState("");
  const [shareMsg, setShareMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Label colours
  const [labelColors, setLabelColors] = useState<Record<string, string>>({});

  // Drawing
  const drawingCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const lastDrawPosRef = useRef<{ x: number; y: number } | null>(null);
  const [drawingTool, setDrawingTool] = useState<"pen" | "eraser">("pen");
  const [drawingColor, setDrawingColor] = useState("#202124");
  const [drawingStroke, setDrawingStroke] = useState(3);

  // Code snippet
  const [codeLanguage, setCodeLanguage] = useState("javascript");

  // Rich text editors (uncontrolled — read innerHTML at save time)
  const richtextComposeRef = useRef<HTMLDivElement>(null);
  const richtextEditRef = useRef<HTMLDivElement>(null);

  const canEdit = user.role === "editor" || user.role === "admin";

  // Scroll input into view when keyboard opens on mobile/PWA
  function onInputFocus(e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setTimeout(() => e.target.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
  }

  // ── Drawing canvas helpers ───────────────────────────────────────────────
  function getCanvasPos(canvas: HTMLCanvasElement, e: React.PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  function onDrawStart(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = e.currentTarget;
    canvas.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    lastDrawPosRef.current = getCanvasPos(canvas, e);
  }
  function onDrawMove(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!isDrawingRef.current) return;
    const canvas = e.currentTarget;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pos = getCanvasPos(canvas, e);
    const last = lastDrawPosRef.current!;
    ctx.globalCompositeOperation = drawingTool === "eraser" ? "destination-out" : "source-over";
    ctx.strokeStyle = drawingColor;
    ctx.lineWidth = drawingTool === "eraser" ? drawingStroke * 5 : drawingStroke;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastDrawPosRef.current = pos;
  }
  function onDrawEnd() {
    isDrawingRef.current = false;
    lastDrawPosRef.current = null;
  }
  function clearDrawingCanvas() {
    const canvas = drawingCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  function getDrawingDataUrl(): string {
    return drawingCanvasRef.current?.toDataURL("image/png") ?? "";
  }

  const fetchItems = useCallback(async () => {
    try {
      const res = await fetch("/api/items");
      if (res.ok) setItems((await res.json()) as Item[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void fetchItems(); }, [fetchItems]);

  useEffect(() => {
    fetch("/api/settings/public")
      .then((r) => r.ok ? r.json() : { grocery_categories: [] })
      .then((d: { grocery_categories: string[] }) => setGroceryCategories(d.grocery_categories ?? []))
      .catch(() => {});
  }, []);

  // Fetch profile on mount (for avatar/display name in drawer)
  useEffect(() => {
    fetch("/api/me").then(async (r) => {
      if (r.ok) {
        const data = (await r.json()) as { display_name: string | null; avatar: string | null; email: string | null };
        setProfile(data);
      }
    }).catch(() => { /* ignore */ });
  }, []);

  // Fetch label colours
  useEffect(() => {
    fetch("/api/me/labels")
      .then((r) => r.ok ? r.json() : [])
      .then((data: { name: string; color: string }[]) => {
        const map: Record<string, string> = {};
        data.forEach((l) => { map[l.name] = l.color; });
        setLabelColors(map);
      })
      .catch(() => {});
  }, []);

  // Init drawing canvas when compose switches to drawing; clear richtext when switching to richtext
  useEffect(() => {
    if (composeType === "drawing") {
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (composeType === "richtext" && richtextComposeRef.current) {
      richtextComposeRef.current.innerHTML = "";
    }
  }, [composeType]);

  // Load drawing when editing a drawing note
  useEffect(() => {
    if (editingItem?.item_type === "drawing") {
      const canvas = drawingCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (editingItem.content) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0);
        img.src = editingItem.content;
      }
    }
    if (editingItem?.item_type === "code") {
      setCodeLanguage(editingItem.code_language ?? "javascript");
    }
    if (editingItem?.item_type === "richtext") {
      setTimeout(() => {
        if (richtextEditRef.current) richtextEditRef.current.innerHTML = editingItem.content ?? "";
      }, 0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingItem?.id]);

  // Apply saved preferences on mount
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.setAttribute("data-theme", savedTheme);
    }
    const savedSize = localStorage.getItem("textSize") as TextSize | null;
    if (savedSize && savedSize in TEXT_SIZE_MAP) {
      setTextSize(savedSize);
      document.documentElement.style.fontSize = TEXT_SIZE_MAP[savedSize];
    }
    const savedConfetti = localStorage.getItem("confettiEnabled");
    if (savedConfetti === "false") setConfettiEnabled(false);
    if (localStorage.getItem("hideCompleted") === "true") setHideCompleted(true);
    const savedTypes = localStorage.getItem("visibleTypes");
    if (savedTypes) {
      try { setVisibleTypes(new Set(JSON.parse(savedTypes) as string[])); } catch { /* ignore */ }
    }
    const savedAccent = localStorage.getItem("accentColor");
    const savedDark = localStorage.getItem("accentDark");
    if (savedAccent && savedDark) {
      document.documentElement.style.setProperty("--accent", savedAccent);
      document.documentElement.style.setProperty("--accent-dark", savedDark);
      setAccentColor(savedAccent);
    }
    const savedSort = localStorage.getItem("sortOrder") as "newest" | "oldest" | "az" | null;
    if (savedSort && ["newest", "oldest", "az"].includes(savedSort)) setSortOrder(savedSort);
  }, []);

  function toggleVisibleType(type: string) {
    setVisibleTypes((prev) => {
      const next = new Set(prev);
      if (next.has(type)) {
        if (next.size <= 1) return prev; // keep at least one enabled
        next.delete(type);
      } else {
        next.add(type);
      }
      localStorage.setItem("visibleTypes", JSON.stringify([...next]));
      return next;
    });
  }

  function applyTheme(t: "light" | "dark") {
    setTheme(t);
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("theme", t);
  }

  async function openProfile() {
    setShowProfile(true);
    setDrawerOpen(false);
    setSettingProfileMsg(null);
    try {
      const res = await fetch("/api/me");
      if (res.ok) {
        const data = (await res.json()) as { display_name: string | null; avatar: string | null; email: string | null };
        setProfile(data);
        setSettingDisplayName(data.display_name ?? "");
        setSettingEmail(data.email ?? "");
      }
    } catch { /* ignore */ }
  }

  async function openSettings() {
    setShowSettings(true);
    setDrawerOpen(false);
    setSettingAdminMsg(null);
    setUserMgmtMsg(null);
    setResetPwValue("");
    setCreateUserOpen(false);
    setCreateUserMsg(null);
    setSettingLabelMsg(null);
    setSettingLabelRenaming(null);
    // Fetch user's labels for the label management section
    fetch("/api/me/labels")
      .then((r) => r.ok ? r.json() : [])
      .then((data: { name: string; color: string }[]) => setSettingLabels(data))
      .catch(() => {});
    try {
      if (user.role === "admin") {
        const [sr] = await Promise.all([
          fetch("/api/admin/settings"),
          loadUsers(),
        ]);
        if (sr.ok) {
          const sd = (await sr.json()) as {
            min_password_length: number;
            auto_archive_completed_lists: boolean;
            trash_retention_days: number;
            case_insensitive_usernames: boolean;
            session_lifetime_days: number;
            oidc_enabled: boolean;
            oidc_provider_url: string;
            oidc_client_id: string;
            oidc_client_secret: string;
            oidc_scopes: string;
            oidc_display_name: string;
            grocery_categories: string;
          };
          setSettingMinPwLen(sd.min_password_length);
          setSettingAutoArchive(sd.auto_archive_completed_lists);
          setSettingTrashDays(sd.trash_retention_days);
          setSettingCaseInsensitive(sd.case_insensitive_usernames);
          setSettingSessionDays(sd.session_lifetime_days);
          setSettingOidcEnabled(sd.oidc_enabled);
          setSettingOidcProviderUrl(sd.oidc_provider_url);
          setSettingOidcClientId(sd.oidc_client_id);
          setSettingOidcClientSecret(sd.oidc_client_secret);
          setSettingOidcScopes(sd.oidc_scopes || "openid email profile");
          setSettingOidcDisplayName(sd.oidc_display_name || "SSO");
          setSettingGroceryCategories(sd.grocery_categories ? sd.grocery_categories.split(",").map((c) => c.trim()).filter(Boolean) : []);
          setSettingGroceryCatInput("");
          setSettingGroceryCatMsg(null);
        }
      }
    } catch { /* ignore */ }
  }

  async function saveProfile() {
    setSettingProfileMsg(null);
    const res = await fetch("/api/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ display_name: settingDisplayName || null, email: settingEmail || null }),
    });
    if (res.ok) {
      const data = (await res.json()) as { display_name: string | null; avatar: string | null; email: string | null };
      setProfile(data);
      setSettingProfileMsg({ ok: true, text: "Profile updated." });
    } else {
      setSettingProfileMsg({ ok: false, text: "Failed to update profile." });
    }
  }

  async function savePassword() {
    setSettingPwMsg(null);
    const res = await fetch("/api/auth/password", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ current_password: settingCurPw, new_password: settingNewPw }),
    });
    if (res.status === 204) {
      setSettingPwMsg({ ok: true, text: "Password changed." });
      setSettingCurPw("");
      setSettingNewPw("");
    } else {
      const d = (await res.json()) as { detail?: string };
      setSettingPwMsg({ ok: false, text: d.detail ?? "Failed to change password." });
    }
  }

  async function saveAdminSettings() {
    setSettingAdminMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        min_password_length: settingMinPwLen,
        auto_archive_completed_lists: settingAutoArchive,
        trash_retention_days: settingTrashDays,
        case_insensitive_usernames: settingCaseInsensitive,
        session_lifetime_days: settingSessionDays,
      }),
    });
    if (res.ok) {
      setSettingAdminMsg({ ok: true, text: "Settings saved." });
    } else {
      setSettingAdminMsg({ ok: false, text: "Failed to save." });
    }
  }

  async function saveOidcSettings() {
    setSettingOidcMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        oidc_enabled: settingOidcEnabled,
        oidc_provider_url: settingOidcProviderUrl.trim(),
        oidc_client_id: settingOidcClientId.trim(),
        oidc_client_secret: settingOidcClientSecret,
        oidc_scopes: settingOidcScopes.trim() || "openid email profile",
        oidc_display_name: settingOidcDisplayName.trim() || "SSO",
      }),
    });
    if (res.ok) {
      setSettingOidcMsg({ ok: true, text: "OIDC settings saved." });
    } else {
      setSettingOidcMsg({ ok: false, text: "Failed to save." });
    }
  }

  async function saveGroceryCategories() {
    setSettingGroceryCatMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grocery_categories: settingGroceryCategories.join(",") }),
    });
    if (res.ok) {
      setGroceryCategories(settingGroceryCategories);
      setSettingGroceryCatMsg({ ok: true, text: "Categories saved." });
    } else {
      setSettingGroceryCatMsg({ ok: false, text: "Failed to save." });
    }
  }

  async function loadUsers() {
    const res = await fetch("/api/admin/users");
    if (res.ok) setUserList((await res.json()) as ManagedUser[]);
  }

  async function createUser() {
    setCreateUserMsg(null);
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: createUserName.trim(), password: createUserPw, role: createUserRole }),
    });
    if (res.status === 201) {
      const newUser = (await res.json()) as ManagedUser;
      setUserList((prev) => [...prev, newUser]);
      setCreateUserMsg({ ok: true, text: `User "${newUser.username}" created.` });
      setCreateUserName("");
      setCreateUserPw("");
      setCreateUserRole("editor");
      setCreateUserOpen(false);
    } else {
      const d = (await res.json()) as { detail?: string };
      setCreateUserMsg({ ok: false, text: d.detail ?? "Failed to create user." });
    }
  }

  async function createSettingLabel() {
    const name = settingLabelNewName.trim().toLowerCase();
    if (!name) return;
    setSettingLabelMsg(null);
    const res = await fetch("/api/me/labels", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, color: settingLabelNewColor }),
    });
    if (res.ok) {
      setSettingLabels((prev) => {
        const filtered = prev.filter((l) => l.name !== name);
        return [...filtered, { name, color: settingLabelNewColor }].sort((a, b) => a.name.localeCompare(b.name));
      });
      setLabelColors((prev) => ({ ...prev, [name]: settingLabelNewColor }));
      setSettingLabelNewName("");
      setSettingLabelNewColor(LABEL_PALETTE[0]);
      setSettingLabelMsg({ ok: true, text: `Label "${name}" created.` });
    } else {
      setSettingLabelMsg({ ok: false, text: "Failed to create label." });
    }
  }

  async function deleteSettingLabel(name: string) {
    setSettingLabelMsg(null);
    const res = await fetch(`/api/me/labels/${encodeURIComponent(name)}`, { method: "DELETE" });
    if (res.status === 204) {
      setSettingLabels((prev) => prev.filter((l) => l.name !== name));
      setLabelColors((prev) => { const next = { ...prev }; delete next[name]; return next; });
      setSettingLabelMsg({ ok: true, text: `Label "${name}" deleted.` });
      void fetchItems();
    } else {
      setSettingLabelMsg({ ok: false, text: "Failed to delete label." });
    }
  }

  async function saveSettingLabelRename(oldName: string) {
    const newName = settingLabelRenameValue.trim().toLowerCase();
    if (!newName || newName === oldName) { setSettingLabelRenaming(null); return; }
    setSettingLabelMsg(null);
    const [delRes, putRes] = await Promise.all([
      fetch(`/api/me/labels/${encodeURIComponent(oldName)}`, { method: "DELETE" }),
      fetch("/api/me/labels", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newName, color: settingLabelRenameColor }) }),
    ]);
    if ((delRes.status === 204 || delRes.status === 404) && putRes.ok) {
      setSettingLabels((prev) =>
        prev.map((l) => l.name === oldName ? { name: newName, color: settingLabelRenameColor } : l)
           .sort((a, b) => a.name.localeCompare(b.name))
      );
      setLabelColors((prev) => { const next = { ...prev }; delete next[oldName]; next[newName] = settingLabelRenameColor; return next; });
      setSettingLabelRenaming(null);
      setSettingLabelMsg({ ok: true, text: `Renamed to "${newName}".` });
      void fetchItems();
    } else {
      setSettingLabelMsg({ ok: false, text: "Failed to rename label." });
    }
  }

  async function changeUserRole(id: number, role: string) {
    setUserMgmtMsg(null);
    const res = await fetch(`/api/admin/users/${id}/role`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role }),
    });
    if (res.ok) {
      const updated = (await res.json()) as ManagedUser;
      setUserList((prev) => prev.map((u) => (u.id === id ? updated : u)));
      setUserMgmtMsg({ id, ok: true, text: "Role updated." });
    } else {
      setUserMgmtMsg({ id, ok: false, text: "Failed to update role." });
    }
  }

  async function resetUserPassword(id: number) {
    if (!resetPwValue.trim()) return;
    setUserMgmtMsg(null);
    const res = await fetch(`/api/admin/users/${id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ new_password: resetPwValue }),
    });
    if (res.status === 204) {
      setUserMgmtMsg({ id, ok: true, text: "Password reset." });
      setResetPwValue("");
    } else {
      const d = (await res.json()) as { detail?: string };
      setUserMgmtMsg({ id, ok: false, text: d.detail ?? "Failed." });
    }
  }

  async function deleteUser(id: number) {
    setUserMgmtMsg(null);
    const res = await fetch(`/api/admin/users/${id}`, { method: "DELETE" });
    if (res.status === 204) {
      setUserList((prev) => prev.filter((u) => u.id !== id));
      setUserEditOpen(null);
    } else {
      const d = (await res.json()) as { detail?: string };
      setUserMgmtMsg({ id, ok: false, text: d.detail ?? "Failed." });
    }
  }

  function openUserEdit(u: ManagedUser) {
    setUserEditOpen(u);
    setUserEditRole(u.role);
    setResetPwValue("");
    setUserMgmtMsg(null);
  }

  async function shareItem(itemId: number, username: string) {
    setShareMsg(null);
    const res = await fetch(`/api/items/${itemId}/shares`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username.trim(), can_edit: true }),
    });
    if (res.ok) {
      const share = (await res.json()) as ShareInfo;
      setEditingItem((prev) =>
        prev ? { ...prev, shares: [...(prev.shares ?? []).filter((s) => s.user_id !== share.user_id), share] } : prev
      );
      setItems((prev) =>
        prev.map((i) =>
          i.id === itemId
            ? { ...i, shares: [...(i.shares ?? []).filter((s) => s.user_id !== share.user_id), share] }
            : i
        )
      );
      setShareInput("");
      setShareMsg({ ok: true, text: `Shared with ${share.display_name ?? share.username}` });
      setShareModalItem((prev) => prev ? { ...prev, shares: [...(prev.shares ?? []).filter((s) => s.user_id !== share.user_id), share] } : null);
    } else {
      const d = (await res.json()) as { detail?: string };
      setShareMsg({ ok: false, text: d.detail ?? "Failed to share." });
    }
  }

  async function unshareItem(itemId: number, userId: number) {
    const res = await fetch(`/api/items/${itemId}/shares/${userId}`, { method: "DELETE" });
    if (res.status === 204) {
      setEditingItem((prev) =>
        prev ? { ...prev, shares: (prev.shares ?? []).filter((s) => s.user_id !== userId) } : prev
      );
      setItems((prev) =>
        prev.map((i) =>
          i.id === itemId ? { ...i, shares: (i.shares ?? []).filter((s) => s.user_id !== userId) } : i
        )
      );
    }
  }

  async function pickImageForCompose(file: File) {
    const base64 = await resizeImageToBase64(file, 1200);
    setNewNote(base64);
    setComposeType("image");
  }

  async function uploadAvatar(file: File) {
    const base64 = await resizeImageToBase64(file, 200);
    const res = await fetch("/api/me/avatar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatar: base64 }),
    });
    if (res.ok) {
      const data = (await res.json()) as { display_name: string | null; avatar: string | null; email: string | null };
      setProfile(data);
    }
  }

  function resetCompose() {
    composeClose.close(() => {
      setComposing(false);
      setNewNote("");
      setNewTitle("");
      setComposeType("note");
      setChecklistDraft([{ text: "", checked: false }]);
      setComposeLabels([]);
      setComposeLabelInput("");
      setCodeLanguage("javascript");
      if (richtextComposeRef.current) richtextComposeRef.current.innerHTML = "";
    });
  }

  function openCompose() {
    setComposeType("note");
    setComposing(true);
    setFabOpen(false);
  }

  async function createItem() {
    if (composeType === "note" && !newNote.trim() && !newTitle.trim()) return;
    if (composeType === "image" && !newNote) return;

    let body: Record<string, unknown>;
    if (composeType === "list" || composeType === "grocery") {
      const checklist_items = checklistDraft
        .filter((ci) => ci.text.trim())
        .map((ci, i) => ({ text: ci.text, checked: ci.checked, position: i, category: ci.category ?? null }));
      if (!checklist_items.length && !newTitle.trim()) return;
      body = { title: newTitle, item_type: composeType, labels: composeLabels, checklist_items };
    } else if (composeType === "drawing") {
      const dataUrl = getDrawingDataUrl();
      if (!dataUrl && !newTitle.trim()) return;
      body = { title: newTitle, content: dataUrl, item_type: "drawing", labels: composeLabels };
    } else if (composeType === "code") {
      if (!newNote.trim() && !newTitle.trim()) return;
      body = { title: newTitle, content: newNote, item_type: "code", labels: composeLabels, code_language: codeLanguage };
    } else if (composeType === "richtext") {
      const html = richtextComposeRef.current?.innerHTML ?? "";
      const text = html.replace(/<[^>]*>/g, "").trim();
      if (!text && !newTitle.trim()) return;
      body = { title: newTitle, content: html, item_type: "richtext", labels: composeLabels };
    } else {
      body = { title: newTitle, content: newNote, item_type: composeType, labels: composeLabels };
    }

    const res = await fetch("/api/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const item = (await res.json()) as Item;
      setItems((prev) => [item, ...prev]);
      resetCompose();
    }
  }

  function addComposeLabel() {
    const v = composeLabelInput.trim().toLowerCase();
    if (v && !composeLabels.includes(v)) setComposeLabels((p) => [...p, v]);
    setComposeLabelInput("");
  }

  function addEditLabel() {
    const v = editLabelInput.trim().toLowerCase();
    if (v && !editLabels.includes(v)) setEditLabels((p) => [...p, v]);
    setEditLabelInput("");
  }

  function openEdit(item: Item) {
    setEditingItem(item);
    editTitleRef.current = item.title;
    setEditTitle(item.title);
    editNoteRef.current = item.content ?? "";
    setEditNote(item.content ?? "");
    const cl = item.checklist_items.map((ci) => ({ text: ci.text, checked: ci.checked, category: ci.category }));
    editChecklistRef.current = cl;
    setEditChecklist(cl);
    setEditLabels(item.labels ?? []);
    setEditLabelInput("");
  }

  function openLabelsModal(item: Item) {
    setLabelsModalItem(item);
    setLabelsModalList(item.labels ?? []);
    setLabelsModalInput("");
    setPendingNewLabel(null);
    setPendingNewLabelColor(LABEL_PALETTE[0]);
  }

  async function saveLabels() {
    if (!labelsModalItem) return;
    const res = await fetch(`/api/items/${labelsModalItem.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ labels: labelsModalList }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setLabelsModalItem(null);
    }
  }

  function openShareModal(item: Item) {
    setShareModalItem(item);
    setShareMsg(null);
    fetch("/api/users")
      .then((r) => r.json())
      .then((data) => setAllUsers(data as { id: number; username: string; display_name: string | null }[]))
      .catch(() => setAllUsers([]));
  }

  async function shareNative(item: Item) {
    if (!navigator.share) return;
    const text = (item.item_type === "list" || item.item_type === "grocery")
      ? item.checklist_items.map((ci) => (ci.checked ? "☑" : "☐") + " " + ci.text).join("\n")
      : (item.content ?? "");
    try {
      await navigator.share({ title: item.title || "Nota", text });
    } catch {
      // user cancelled or share not supported
    }
  }

  async function saveEdit() {
    if (!editingItem) return;
    // Read from refs to guarantee latest values even if render hasn't committed yet
    const currentChecklist = editChecklistRef.current;
    const currentTitle = editTitleRef.current;
    const currentNote = editNoteRef.current;
    const snapshot = editingItem;

    let body: Record<string, unknown>;
    if (snapshot.item_type === "list" || snapshot.item_type === "grocery") {
      body = {
        title: currentTitle,
        checklist_items: currentChecklist
          .filter((ci) => ci.text.trim())
          .map((ci, i) => ({ text: ci.text, checked: ci.checked, position: i, category: ci.category ?? null })),
      };
    } else if (snapshot.item_type === "drawing") {
      body = { title: currentTitle, content: getDrawingDataUrl() };
    } else if (snapshot.item_type === "code") {
      body = { title: currentTitle, content: currentNote, code_language: codeLanguage };
    } else if (snapshot.item_type === "richtext") {
      body = { title: currentTitle, content: richtextEditRef.current?.innerHTML ?? "" };
    } else {
      body = { title: currentTitle, content: currentNote };
    }

    // Optimistic update so the card reflects changes immediately
    setItems((prev) => prev.map((i) => {
      if (i.id !== snapshot.id) return i;
      return {
        ...i,
        title: currentTitle,
        content: (snapshot.item_type !== "list" && snapshot.item_type !== "grocery") ? currentNote : i.content,
        checklist_items: (snapshot.item_type === "list" || snapshot.item_type === "grocery")
          ? currentChecklist.filter((ci) => ci.text.trim()).map((ci, idx) => ({
              id: i.checklist_items[idx]?.id,
              text: ci.text,
              checked: ci.checked,
              position: idx,
              category: ci.category,
            }))
          : i.checklist_items,
      };
    }));
    editClose.close(() => setEditingItem(null));

    const res = await fetch(`/api/items/${editingItem.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      void fetchItems();
    }
  }

  async function togglePin(item: Item) {
    const res = await fetch(`/api/items/${item.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pinned: !item.pinned }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    }
  }

  async function deleteItem(id: number) {
    // Move to trash
    const res = await fetch(`/api/items/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: true }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    }
  }

  async function restoreItem(id: number) {
    // Restore from trash
    const res = await fetch(`/api/items/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashed: false }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    }
  }

  async function changeItemColor(id: number, color: string) {
    const res = await fetch(`/api/items/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ color }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      // Keep editingItem in sync if it's the same card
      setEditingItem((prev) => prev?.id === id ? { ...prev, color } : prev);
    }
  }

  async function archiveItem(id: number) {
    const res = await fetch(`/api/items/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: true }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    }
  }

  async function unarchiveItem(id: number) {
    const res = await fetch(`/api/items/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: false }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    }
  }

  async function permanentlyDelete(id: number) {
    const res = await fetch(`/api/items/${id}`, { method: "DELETE" });
    if (res.status === 204) setItems((prev) => prev.filter((i) => i.id !== id));
  }

  async function copyItem(item: Item) {
    const body = (item.item_type === "list" || item.item_type === "grocery")
      ? { title: `${item.title} (copy)`, item_type: item.item_type, labels: item.labels,
          checklist_items: item.checklist_items.map((ci, i) => ({ text: ci.text, checked: false, position: i, category: ci.category ?? null })) }
      : { title: `${item.title} (copy)`, content: item.content, item_type: item.item_type, labels: item.labels };
    const res = await fetch("/api/items", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.ok) {
      const newItem = (await res.json()) as Item;
      setItems((prev) => [newItem, ...prev]);
    }
  }

  async function clearCheckedItems(item: Item) {
    const remaining = item.checklist_items.filter((ci) => !ci.checked);
    const res = await fetch(`/api/items/${item.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        checklist_items: remaining.map((ci, i) => ({ text: ci.text, checked: false, position: i, category: ci.category ?? null })),
      }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setEditingItem((prev) => prev?.id === item.id ? updated : prev);
      // Sync the edit modal checklist state
      const nextCl = updated.checklist_items.map((ci) => ({ text: ci.text, checked: ci.checked, category: ci.category }));
      editChecklistRef.current = nextCl;
      setEditChecklist(nextCl);
    }
  }

  async function emptyTrash() {
    if (!confirm("Permanently delete all items in trash? This cannot be undone.")) return;
    await Promise.all(trashed.map((i) => fetch(`/api/items/${i.id}`, { method: "DELETE" })));
    setItems((prev) => prev.filter((i) => !i.trashed));
  }

  async function downloadBackup() {
    setBackupMsg(null);
    const params = new URLSearchParams({
      include_trashed: String(backupIncludeTrashed),
      include_archived: String(backupIncludeArchived),
    });
    try {
      const res = await fetch(`/api/backup?${params}`);
      if (!res.ok) { setBackupMsg({ ok: false, text: "Backup failed" }); return; }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nota-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setBackupMsg({ ok: true, text: "Backup downloaded" });
    } catch {
      setBackupMsg({ ok: false, text: "Backup failed" });
    }
  }

  async function restoreBackup(file: File) {
    setBackupMsg(null);
    try {
      const text = await file.text();
      const json: unknown = JSON.parse(text);
      const res = await fetch("/api/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      });
      const data = (await res.json()) as { restored?: number; error?: string };
      if (res.ok) {
        setBackupMsg({ ok: true, text: `Restored ${data.restored ?? 0} notes` });
        // Reload items so restored notes appear
        const r = await fetch("/api/items");
        if (r.ok) setItems((await r.json()) as Item[]);
      } else {
        setBackupMsg({ ok: false, text: data.error ?? "Restore failed" });
      }
    } catch {
      setBackupMsg({ ok: false, text: "Invalid backup file" });
    }
  }

  async function toggleChecklistItem(item: Item, index: number) {
    const updatedChecklist = item.checklist_items.map((ci, i) =>
      i === index ? { ...ci, checked: !ci.checked } : ci
    );
    // Optimistic update so the card reflects the change immediately
    setItems((prev) => prev.map((it) =>
      it.id === item.id ? { ...it, checklist_items: updatedChecklist } : it
    ));
    if (confettiEnabled && updatedChecklist.length > 0 && updatedChecklist.every((ci) => ci.checked)) {
      void fireConfetti(item.item_type === "grocery" ? "grocery" : undefined);
    }
    const res = await fetch(`/api/items/${item.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        checklist_items: updatedChecklist.map((ci, i) => ({
          text: ci.text,
          checked: ci.checked,
          position: i,
          category: ci.category ?? null,
        })),
      }),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((it) => (it.id === updated.id ? updated : it)));
    } else {
      // Revert optimistic update on failure
      setItems((prev) => prev.map((it) => (it.id === item.id ? item : it)));
    }
  }

  const activeItems = items.filter((i) => !i.archived && !i.trashed && visibleTypes.has(i.item_type));
  const allLabels = Array.from(new Set(activeItems.flatMap((i) => i.labels ?? [])));
  const trashed = items.filter((i) => i.trashed && visibleTypes.has(i.item_type));
  const archived = items.filter((i) => i.archived && !i.trashed && visibleTypes.has(i.item_type));

  const filtered = activeItems.filter((i) => {
    if (activeFilter === "notes" && i.item_type !== "note") return false;
    if (activeFilter === "lists" && i.item_type !== "list") return false;
    if (activeFilter === "grocery" && i.item_type !== "grocery") return false;
    if (activeFilter === "images" && i.item_type !== "image") return false;
    if (activeFilter === "richtext" && i.item_type !== "richtext") return false;
    if (activeFilter === "drawings" && i.item_type !== "drawing") return false;
    if (activeFilter === "code" && i.item_type !== "code") return false;
    if (
      activeFilter !== "all" &&
      activeFilter !== "notes" &&
      activeFilter !== "lists" &&
      activeFilter !== "images" &&
      activeFilter !== "richtext" &&
      activeFilter !== "drawings" &&
      activeFilter !== "code" &&
      activeFilter !== "grocery" &&
      !(i.labels ?? []).includes(activeFilter)
    )
      return false;
    if (search) {
      const q = search.toLowerCase();
      const text = i.item_type === "richtext"
        ? (i.content ?? "").replace(/<[^>]*>/g, "")
        : (i.content ?? "");
      return i.title.toLowerCase().includes(q) || text.toLowerCase().includes(q);
    }
    return true;
  });

  function sortItems(arr: Item[]) {
    if (sortOrder === "oldest") return [...arr].sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    if (sortOrder === "az") return [...arr].sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    return [...arr].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  const pinned = sortItems(filtered.filter((i) => i.pinned));
  const others = sortItems(filtered.filter((i) => !i.pinned));

  const inTrash = activeFilter === "trash";
  const inArchive = activeFilter === "archive";

  function handleFilterClick(f: string) {
    setActiveFilter(f);
    setDrawerOpen(false);
  }

  return (
    <>
      <Head>
        <title>Nota</title>
      </Head>

      <div className={styles.appLayout}>
        {/* ── Header ── */}
        <header className={styles.header}>
          <button className={styles.hamburger} onClick={() => setDrawerOpen(true)} aria-label="Open menu">
            <IconMenu />
          </button>
          <div className={styles.headerBrand}>
            <svg width="26" height="26" viewBox="0 0 100 100">
              <rect width="100" height="100" rx="22" fill="var(--accent)"/>
              <g transform="translate(50,50) scale(3.0) translate(-12,-12)">
                <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" fill="#202124"/>
              </g>
            </svg>
            <span className={styles.drawerBrandName}>Nota</span>
          </div>
          <div className={styles.searchWrapper}>
            <span className={styles.searchIcon}><IconSearch /></span>
            <input
              type="search"
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={styles.searchInput}
            />
          </div>
        </header>

        {/* ── Drawer overlay ── */}
        {drawerOpen && (
          <div className={`${styles.drawerOverlay} ${drawerOpen ? styles.drawerOverlayVisible : ""}`} onClick={() => setDrawerOpen(false)} />
        )}

        {/* ── Drawer ── */}
        <aside className={`${styles.drawer} ${drawerOpen ? styles.drawerOpen : ""}`}>
          <div className={styles.drawerHeader}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="var(--accent)">
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z" />
            </svg>
            <span className={styles.drawerBrandName}>Nota</span>
          </div>
          <nav>
            <button
              className={`${styles.navBtn} ${activeFilter === "all" ? styles.navActive : ""}`}
              onClick={() => handleFilterClick("all")}
            >
              <IconNotes /> All Notes
            </button>
            {visibleTypes.has("note") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "notes" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("notes")}
              >
                <IconNote /> Text Notes
              </button>
            )}
            {visibleTypes.has("list") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "lists" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("lists")}
              >
                <IconList /> Lists
              </button>
            )}
            {visibleTypes.has("grocery") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "grocery" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("grocery")}
              >
                <IconGrocery /> Grocery
              </button>
            )}
            {visibleTypes.has("image") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "images" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("images")}
              >
                <IconImage /> Images
              </button>
            )}
            {visibleTypes.has("richtext") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "richtext" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("richtext")}
              >
                <IconRichText /> Rich Text
              </button>
            )}
            {visibleTypes.has("drawing") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "drawings" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("drawings")}
              >
                <IconDrawing /> Drawings
              </button>
            )}
            {visibleTypes.has("code") && (
              <button
                className={`${styles.navBtn} ${activeFilter === "code" ? styles.navActive : ""}`}
                onClick={() => handleFilterClick("code")}
              >
                <IconCode /> Code
              </button>
            )}
            {allLabels.length > 0 && (
              <>
                <div className={styles.navDivider}>Labels</div>
                {allLabels.map((l) => (
                  <button
                    key={l}
                    className={`${styles.navBtn} ${activeFilter === l ? styles.navActive : ""}`}
                    onClick={() => handleFilterClick(l)}
                  >
                    <IconLabel /> {l}
                  </button>
                ))}
              </>
            )}
            <div className={styles.navDivider}>More</div>
            <button
              className={`${styles.navBtn} ${activeFilter === "archive" ? styles.navActive : ""}`}
              onClick={() => handleFilterClick("archive")}
            >
              <IconArchive /> Archive
            </button>
            <button
              className={`${styles.navBtn} ${activeFilter === "trash" ? styles.navActive : ""}`}
              onClick={() => handleFilterClick("trash")}
            >
              <IconTrash /> Trash
            </button>
            <button
              className={styles.navBtn}
              onClick={() => void openSettings()}
            >
              <IconSettings /> Settings
            </button>
          </nav>
          <div className={styles.drawerVersion}>v{APP_VERSION}</div>
          <div className={styles.drawerFooter}>
            <button className={styles.avatarBtn} onClick={() => void openProfile()} title="Edit profile">
              <span className={styles.avatar} style={{ overflow: "hidden" }}>
                {profile?.avatar
                  ? <img src={profile.avatar} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  : (profile?.display_name ?? user.username)[0]?.toUpperCase()}
              </span>
            </button>
            <button style={{ background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }} onClick={() => void openProfile()}>
              <div style={{ fontWeight: 500, fontSize: "0.9rem", color: "var(--text-primary)" }}>{profile?.display_name ?? user.username}</div>
              <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem" }}>{user.role}</div>
            </button>
            <a href="/auth/logout" className={styles.logoutBtn} title="Sign out">
              <IconLogout />
            </a>
          </div>
        </aside>

        {/* ── Main ── */}
        <main className={styles.main}>
          {/* Cards */}
          {loading ? (
            <p className={styles.empty}>Loading…</p>
          ) : inTrash ? (
            <>
              {trashed.length > 0 ? (
                <>
                  <div className={styles.trashToolbar}>
                    <p className={styles.trashHint}>Items in trash are deleted permanently when you choose.</p>
                    <button className={styles.btnDanger} onClick={() => void emptyTrash()}>Empty Trash</button>
                  </div>
                  <div className={styles.grid}>
                    {trashed.map((item) => (
                      <NoteCard
                        key={item.id}
                        item={item}
                        canEdit={canEdit}
                        trashed
                        onPin={togglePin}
                        onDelete={permanentlyDelete}
                        onRestore={restoreItem}
                        onEdit={openEdit}
                        onLabelClick={setActiveFilter}
                        hideCompleted={hideCompleted}
                        onToggleCheck={toggleChecklistItem}
                        labelColors={labelColors}
                        onMenu={(item) => setCardMenuOpen(item)}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className={styles.empty}>Trash is empty.</div>
              )}
            </>
          ) : inArchive ? (
            <>
              {archived.length > 0 ? (
                <div className={styles.grid}>
                  {archived.map((item) => (
                    <NoteCard
                      key={item.id}
                      item={item}
                      canEdit={canEdit}
                      archived
                      onPin={togglePin}
                      onDelete={deleteItem}
                      onRestore={unarchiveItem}
                      onEdit={openEdit}
                      onLabelClick={setActiveFilter}
                      onToggleCheck={toggleChecklistItem}
                      onMenu={(item) => setCardMenuOpen(item)}
                    />
                  ))}
                </div>
              ) : (
                <div className={styles.empty}>No archived notes.</div>
              )}
            </>
          ) : (
            <>
              {pinned.length > 0 && (
                <section>
                  <div className={styles.sectionLabel}>Pinned</div>
                  <div className={styles.grid}>
                    {pinned.map((item) => (
                      <NoteCard
                        key={item.id}
                        item={item}
                        canEdit={canEdit}
                        onPin={togglePin}
                        onDelete={deleteItem}
                        onArchive={archiveItem}
                        onEdit={openEdit}
                        onLabelClick={setActiveFilter}
                        hideCompleted={hideCompleted}
                        onToggleCheck={toggleChecklistItem}
                        labelColors={labelColors}
                        onMenu={(item) => setCardMenuOpen(item)}
                      />
                    ))}
                  </div>
                </section>
              )}
              {others.length > 0 && (
                <section>
                  {pinned.length > 0 && <div className={styles.sectionLabel}>Others</div>}
                  <div className={styles.grid}>
                    {others.map((item) => (
                      <NoteCard
                        key={item.id}
                        item={item}
                        canEdit={canEdit}
                        onPin={togglePin}
                        onDelete={deleteItem}
                        onArchive={archiveItem}
                        onEdit={openEdit}
                        onLabelClick={setActiveFilter}
                        hideCompleted={hideCompleted}
                        onToggleCheck={toggleChecklistItem}
                        labelColors={labelColors}
                        onMenu={(item) => setCardMenuOpen(item)}
                      />
                    ))}
                  </div>
                </section>
              )}
              {filtered.length === 0 && (
                <div className={styles.empty}>
                  No notes yet.{" "}
                  {canEdit ? 'Tap "+" to create one.' : "Ask an editor to add notes."}
                </div>
              )}
            </>
          )}
        </main>

        {/* ── FAB ── */}
        {canEdit && !inTrash && !inArchive && (
          <>
            {fabOpen && <div className={styles.fabBackdrop} onClick={() => fabClose.close(() => setFabOpen(false))} />}
            <div className={`${styles.fabGroup}${fabClose.closing ? ` ${styles.fabClosing}` : ""}`}>
              {fabOpen && (
                <>
                  {visibleTypes.has("code") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("code"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconCode /><span className={styles.fabLabel}>Code</span>
                    </button>
                  )}
                  {visibleTypes.has("drawing") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("drawing"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconDrawing /><span className={styles.fabLabel}>Drawing</span>
                    </button>
                  )}
                  {visibleTypes.has("richtext") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("richtext"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconRichText /><span className={styles.fabLabel}>Rich Text</span>
                    </button>
                  )}
                  {visibleTypes.has("image") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("image"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconImage /><span className={styles.fabLabel}>Image</span>
                    </button>
                  )}
                  {visibleTypes.has("list") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("list"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconList /><span className={styles.fabLabel}>List</span>
                    </button>
                  )}
                  {visibleTypes.has("grocery") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("grocery"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconGrocery /><span className={styles.fabLabel}>Grocery</span>
                    </button>
                  )}
                  {visibleTypes.has("note") && (
                    <button className={styles.fabSub} onClick={() => { setComposeType("note"); setComposing(true); fabClose.close(() => setFabOpen(false)); }}>
                      <IconNote /><span className={styles.fabLabel}>Note</span>
                    </button>
                  )}
                </>
              )}
              <button className={`${styles.fab} ${fabOpen ? styles.fabRotated : ""}`} title="New item" onClick={() => {
                if (fabOpen) { fabClose.close(() => setFabOpen(false)); return; }
                if (visibleTypes.size === 1) {
                  const only = [...visibleTypes][0] as "note" | "list" | "image" | "drawing" | "code" | "richtext" | "grocery";
                  setComposeType(only); setComposing(true);
                } else { setFabOpen(true); }
              }}>
                <IconPlus />
              </button>
            </div>
          </>
        )}
      </div>

      {/* ── Profile modal ── */}
      {showProfile && (
        <div className={`${styles.modalOverlay}${profileClose.closing ? ` ${styles.closing}` : ""}`} onClick={() => profileClose.close(() => setShowProfile(false))}>
          <div className={styles.settingsModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.settingsHeader}>
              <h2>Profile</h2>
              <button className={styles.settingsClose} onClick={() => profileClose.close(() => setShowProfile(false))}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>
            <div className={styles.settingsBody}>

              {/* Avatar + name */}
              <div className={styles.settingsSection}>
                <div className={styles.settingsSectionTitle}>Profile</div>
                <div className={styles.avatarUploadRow}>
                  <label className={styles.avatarLarge} title="Click to change photo">
                    {profile?.avatar
                      ? <img src={profile.avatar} alt="" />
                      : (profile?.display_name ?? user.username)[0]?.toUpperCase()}
                    <input type="file" accept="image/*" style={{ display: "none" }}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadAvatar(f); }} />
                  </label>
                  <div>
                    <div className={styles.settingsName}>{profile?.display_name ?? user.username}</div>
                    <div className={styles.settingsMeta}>{user.role}</div>
                    <button className={styles.avatarUploadBtn} style={{ marginTop: "0.5rem" }}
                      onClick={() => document.querySelector<HTMLInputElement>('input[accept="image/*"]')?.click()}>
                      Change photo
                    </button>
                  </div>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Display name</label>
                  <input className={styles.settingsInput} placeholder={user.username}
                    value={settingDisplayName} onChange={(e) => setSettingDisplayName(e.target.value)} />
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Email</label>
                  <input className={styles.settingsInput} type="email" placeholder="you@example.com"
                    value={settingEmail} onChange={(e) => setSettingEmail(e.target.value)} />
                </div>
                {settingProfileMsg && (
                  <p className={`${styles.settingsMsg} ${settingProfileMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{settingProfileMsg.text}</p>
                )}
                <div className={styles.settingsBtnRow}>
                  <button className={styles.btnGhost} onClick={() => profileClose.close(() => setShowProfile(false))}>Cancel</button>
                  <button className={styles.btnAccent} onClick={() => void saveProfile()}>Save</button>
                </div>
              </div>

              {/* Appearance */}
              <div className={styles.settingsSection}>
                <div className={styles.settingsSectionTitle}>Appearance</div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Theme</label>
                  <div className={styles.themeToggle}>
                    <button className={`${styles.themeBtn} ${theme === "dark" ? styles.themeBtnActive : ""}`} onClick={() => applyTheme("dark")}>🌙 Dark</button>
                    <button className={`${styles.themeBtn} ${theme === "light" ? styles.themeBtnActive : ""}`} onClick={() => applyTheme("light")}>☀️ Light</button>
                  </div>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Text size</label>
                  <div className={styles.themeToggle}>
                    {(["small", "medium", "large"] as TextSize[]).map((s) => (
                      <button key={s} className={`${styles.themeBtn} ${textSize === s ? styles.themeBtnActive : ""}`}
                        onClick={() => { setTextSize(s); applyTextSize(s); }}
                        style={{ textTransform: "capitalize" }}>{s}</button>
                    ))}
                  </div>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Accent colour</label>
                  <div className={styles.accentSwatches}>
                    {ACCENT_COLORS.map(({ label, color, dark }) => (
                      <button
                        key={color}
                        title={label}
                        className={`${styles.accentSwatch} ${accentColor === color ? styles.accentSwatchActive : ""}`}
                        style={{ background: color }}
                        onClick={() => { setAccentColor(color); applyAccentColor(color, dark); }}
                      />
                    ))}
                  </div>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsCheckRow}>
                    <input type="checkbox" checked={confettiEnabled}
                      onChange={(e) => { setConfettiEnabled(e.target.checked); localStorage.setItem("confettiEnabled", String(e.target.checked)); }} />
                    <span>Confetti when a list is completed 🎉</span>
                  </label>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsCheckRow}>
                    <input type="checkbox" checked={hideCompleted}
                      onChange={(e) => { setHideCompleted(e.target.checked); localStorage.setItem("hideCompleted", String(e.target.checked)); }} />
                    <span>Hide completed items on cards</span>
                  </label>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Note types</label>
                  <span className={styles.settingsHint}>Show and create only selected types</span>
                  <div className={styles.themeToggle} style={{ flexWrap: "wrap", marginTop: "0.375rem" }}>
                    {(["note", "richtext", "list", "grocery", "image", "drawing", "code"] as const).map((type) => (
                      <button key={type}
                        className={`${styles.themeBtn} ${visibleTypes.has(type) ? styles.themeBtnActive : ""}`}
                        onClick={() => toggleVisibleType(type)}>
                        {{ note: "Text Notes", richtext: "Rich Text", list: "Lists", grocery: "Grocery", image: "Images", drawing: "Drawings", code: "Code" }[type]}
                      </button>
                    ))}
                  </div>
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Default sort order</label>
                  <div className={styles.themeToggle}>
                    {([["newest", "Newest first"], ["oldest", "Oldest first"], ["az", "A–Z"]] as const).map(([v, label]) => (
                      <button key={v}
                        className={`${styles.themeBtn} ${sortOrder === v ? styles.themeBtnActive : ""}`}
                        onClick={() => { setSortOrder(v); localStorage.setItem("sortOrder", v); }}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Change password */}
              <div className={styles.settingsSection}>
                <div className={styles.settingsSectionTitle}>Security</div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Current password</label>
                  <input className={styles.settingsInput} type="password" value={settingCurPw} onChange={(e) => setSettingCurPw(e.target.value)} />
                </div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>New password</label>
                  <input className={styles.settingsInput} type="password" value={settingNewPw} onChange={(e) => setSettingNewPw(e.target.value)} />
                </div>
                {settingPwMsg && (
                  <p className={`${styles.settingsMsg} ${settingPwMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{settingPwMsg.text}</p>
                )}
                <div className={styles.settingsBtnRow}>
                  <button className={styles.btnAccent} onClick={() => void savePassword()} disabled={!settingCurPw || !settingNewPw}>Change Password</button>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ── Settings modal ── */}
      {showSettings && (
        <div className={`${styles.modalOverlay}${settingsClose.closing ? ` ${styles.closing}` : ""}`} onClick={() => settingsClose.close(() => setShowSettings(false))}>
          <div className={styles.settingsModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.settingsHeader}>
              <h2>Settings</h2>
              <button className={styles.settingsClose} onClick={() => settingsClose.close(() => setShowSettings(false))}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>
            <div className={styles.settingsBody}>

              {/* User management — admin only */}
              {user.role === "admin" && (
                <div className={styles.settingsSection}>
                  <div className={styles.settingsSectionTitle}>Users</div>
                  <div className={styles.userList}>
                    {userList.map((u) => (
                      <div key={u.id} className={styles.userRow}>
                        {u.avatar
                          ? <img src={u.avatar} alt="" className={styles.userAvatar} />
                          : <span className={styles.userAvatar}>{(u.display_name ?? u.username)[0]?.toUpperCase()}</span>
                        }
                        <div className={styles.userInfo}>
                          <div className={styles.userRowName}>{u.display_name ?? u.username}</div>
                          <div className={styles.userRowMeta}>{u.email ?? u.sub}</div>
                        </div>
                        <span className={`${styles.roleBadge} ${styles[`role_${u.role}`]}`}>{u.role}</span>
                        <button className={styles.iconBtn} title="Edit user" onClick={() => openUserEdit(u)}>
                          <IconEdit />
                        </button>
                      </div>
                    ))}
                  </div>
                  {/* Create user */}
                  {createUserMsg && (
                    <p className={`${styles.settingsMsg} ${createUserMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{createUserMsg.text}</p>
                  )}
                  {createUserOpen ? (
                    <div className={styles.settingsField} style={{ marginTop: "0.75rem" }}>
                      <label className={styles.settingsLabel}>New user</label>
                      <input className={styles.settingsInput} placeholder="Username" value={createUserName} onChange={(e) => setCreateUserName(e.target.value)} autoFocus />
                      <input className={styles.settingsInput} type="password" placeholder="Password" value={createUserPw} onChange={(e) => setCreateUserPw(e.target.value)} style={{ marginTop: "0.4rem" }} />
                      <div className={styles.themeToggle} style={{ marginTop: "0.5rem" }}>
                        {(["editor", "viewer", "admin"] as const).map((r) => (
                          <button key={r} style={{ textTransform: "capitalize" }}
                            className={`${styles.themeBtn} ${createUserRole === r ? styles.themeBtnActive : ""}`}
                            onClick={() => setCreateUserRole(r)}>{r}</button>
                        ))}
                      </div>
                      <div className={styles.settingsBtnRow} style={{ marginTop: "0.5rem" }}>
                        <button className={styles.btnGhost} onClick={() => { setCreateUserOpen(false); setCreateUserMsg(null); }}>Cancel</button>
                        <button className={styles.btnAccent} disabled={!createUserName.trim() || !createUserPw} onClick={() => void createUser()}>Create</button>
                      </div>
                    </div>
                  ) : (
                    <div className={styles.settingsBtnRow} style={{ marginTop: "0.75rem" }}>
                      <button className={styles.btnAccent} onClick={() => { setCreateUserOpen(true); setCreateUserMsg(null); }}>
                        + Create User
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Labels */}
              <div className={styles.settingsSection}>
                <div className={styles.settingsSectionTitle}>Labels</div>
                <div className={styles.labelMgmtList}>
                  {settingLabels.map((lbl) => (
                    <div key={lbl.name} className={styles.labelMgmtRow}>
                      <span className={styles.labelMgmtDot} style={{ background: lbl.color }} />
                      {settingLabelRenaming === lbl.name ? (
                        <>
                          <input
                            className={styles.labelMgmtRenameInput}
                            value={settingLabelRenameValue}
                            onChange={(e) => setSettingLabelRenameValue(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") void saveSettingLabelRename(lbl.name); if (e.key === "Escape") setSettingLabelRenaming(null); }}
                            autoFocus
                          />
                          <div className={styles.labelMgmtRenamePalette}>
                            {LABEL_PALETTE.map((c) => (
                              <button key={c}
                                className={`${styles.labelColorDot} ${settingLabelRenameColor === c ? styles.labelColorDotActive : ""}`}
                                style={{ background: c, width: "18px", height: "18px" }}
                                onClick={() => setSettingLabelRenameColor(c)} />
                            ))}
                          </div>
                          <button className={styles.btnAccent} style={{ fontSize: "0.75rem", padding: "0.2rem 0.6rem" }} onClick={() => void saveSettingLabelRename(lbl.name)}>Save</button>
                          <button className={styles.btnGhost} style={{ fontSize: "0.75rem", padding: "0.2rem 0.6rem" }} onClick={() => setSettingLabelRenaming(null)}>Cancel</button>
                        </>
                      ) : (
                        <>
                          <span className={styles.labelMgmtName}>{lbl.name}</span>
                          <button className={styles.iconBtn} title="Rename" onClick={() => { setSettingLabelRenaming(lbl.name); setSettingLabelRenameValue(lbl.name); setSettingLabelRenameColor(lbl.color); }}>
                            <IconEdit />
                          </button>
                          <button className={styles.iconBtn} title="Delete" onClick={() => void deleteSettingLabel(lbl.name)}>
                            <IconTrash />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                  {settingLabels.length === 0 && <p className={styles.settingsHint}>No labels yet.</p>}
                </div>
                {/* Create new label */}
                <div className={styles.labelMgmtAddRow}>
                  <input
                    className={styles.labelMgmtAddInput}
                    placeholder="New label name…"
                    value={settingLabelNewName}
                    onChange={(e) => setSettingLabelNewName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") void createSettingLabel(); }}
                  />
                  <div className={styles.labelMgmtRenamePalette}>
                    {LABEL_PALETTE.map((c) => (
                      <button key={c}
                        className={`${styles.labelColorDot} ${settingLabelNewColor === c ? styles.labelColorDotActive : ""}`}
                        style={{ background: c, width: "18px", height: "18px" }}
                        onClick={() => setSettingLabelNewColor(c)} />
                    ))}
                  </div>
                  <button className={styles.btnAccent} style={{ fontSize: "0.8rem", padding: "0.3rem 0.75rem" }} disabled={!settingLabelNewName.trim()} onClick={() => void createSettingLabel()}>Add</button>
                </div>
                {settingLabelMsg && (
                  <p className={`${styles.settingsMsg} ${settingLabelMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{settingLabelMsg.text}</p>
                )}
              </div>

              {/* Behaviour — admin only */}
              {user.role === "admin" && (
                <div className={styles.settingsSection}>
                  <div className={styles.settingsSectionTitle}>Behaviour</div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsCheckRow}>
                      <input type="checkbox" checked={settingAutoArchive} onChange={(e) => setSettingAutoArchive(e.target.checked)} />
                      <span>Auto-archive completed lists</span>
                    </label>
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Trash retention days (0 = keep forever)</label>
                    <input className={styles.settingsInput} type="number" min={0} max={3650} value={settingTrashDays}
                      onChange={(e) => setSettingTrashDays(Math.max(0, Math.min(3650, parseInt(e.target.value) || 0)))} />
                    <span className={styles.settingsHint}>{settingTrashDays === 0 ? "Keep forever" : `Delete after ${settingTrashDays} day${settingTrashDays !== 1 ? "s" : ""}`}</span>
                  </div>
                  {settingAdminMsg && (
                    <p className={`${styles.settingsMsg} ${settingAdminMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{settingAdminMsg.text}</p>
                  )}
                  <div className={styles.settingsBtnRow}>
                    <button className={styles.btnAccent} onClick={() => void saveAdminSettings()}>Save</button>
                  </div>
                </div>
              )}

              {/* Security policy — admin only */}
              {user.role === "admin" && (
                <div className={styles.settingsSection}>
                  <div className={styles.settingsSectionTitle}>Security policy</div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Minimum password length (0 = no minimum)</label>
                    <input className={styles.settingsInput} type="number" min={0} max={128} value={settingMinPwLen}
                      onChange={(e) => setSettingMinPwLen(Math.max(0, Math.min(128, parseInt(e.target.value) || 0)))} />
                    <span className={styles.settingsHint}>{settingMinPwLen === 0 ? "No minimum" : `At least ${settingMinPwLen} characters`}</span>
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsCheckRow}>
                      <input type="checkbox" checked={settingCaseInsensitive} onChange={(e) => setSettingCaseInsensitive(e.target.checked)} />
                      <span>Case-insensitive usernames</span>
                    </label>
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Session lifetime (days)</label>
                    <input className={styles.settingsInput} type="number" min={1} max={365} value={settingSessionDays}
                      onChange={(e) => setSettingSessionDays(Math.max(1, Math.min(365, parseInt(e.target.value) || 30)))} />
                    <span className={styles.settingsHint}>How long users stay logged in (applies on next login)</span>
                  </div>
                </div>
              )}

              {/* OIDC / SSO — admin only */}
              {user.role === "admin" && (
                <div className={styles.settingsSection}>
                  <div className={styles.settingsSectionTitle}>Single Sign-On (OIDC)</div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsCheckRow}>
                      <input type="checkbox" checked={settingOidcEnabled} onChange={(e) => setSettingOidcEnabled(e.target.checked)} />
                      <span>Enable SSO login button</span>
                    </label>
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Button label</label>
                    <input className={styles.settingsInput} placeholder="SSO" value={settingOidcDisplayName}
                      onChange={(e) => setSettingOidcDisplayName(e.target.value)} />
                    <span className={styles.settingsHint}>Shown on the login page as "Sign in with …"</span>
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Provider URL</label>
                    <input className={styles.settingsInput} placeholder="https://auth.example.com/realms/myrealm"
                      value={settingOidcProviderUrl} onChange={(e) => setSettingOidcProviderUrl(e.target.value)} />
                    <span className={styles.settingsHint}>Base URL for OIDC discovery (/.well-known/openid-configuration)</span>
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Client ID</label>
                    <input className={styles.settingsInput} placeholder="nota" value={settingOidcClientId}
                      onChange={(e) => setSettingOidcClientId(e.target.value)} />
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Client secret</label>
                    <input className={styles.settingsInput} type="password" placeholder="••••••••"
                      value={settingOidcClientSecret} onChange={(e) => setSettingOidcClientSecret(e.target.value)} />
                  </div>
                  <div className={styles.settingsField}>
                    <label className={styles.settingsLabel}>Scopes</label>
                    <input className={styles.settingsInput} placeholder="openid email profile"
                      value={settingOidcScopes} onChange={(e) => setSettingOidcScopes(e.target.value)} />
                  </div>
                  {settingOidcMsg && (
                    <p className={`${styles.settingsMsg} ${settingOidcMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{settingOidcMsg.text}</p>
                  )}
                  <div className={styles.settingsBtnRow}>
                    <button className={styles.btnAccent} onClick={() => void saveOidcSettings()}>Save SSO Settings</button>
                  </div>
                </div>
              )}

              {/* Grocery categories — admin only */}
              {user.role === "admin" && (
                <div className={styles.settingsSection}>
                  <div className={styles.settingsSectionTitle}>Grocery Categories</div>
                  <div className={styles.settingsField}>
                    <span className={styles.settingsHint}>Categories available in grocery list dropdowns. Shown to all users.</span>
                  </div>
                  <div className={styles.groceryCatList}>
                    {settingGroceryCategories.map((cat, i) => (
                      <div key={i} className={styles.groceryCatChip}>
                        <span>{cat}</span>
                        <button
                          className={styles.groceryCatChipRemove}
                          onClick={() => setSettingGroceryCategories((prev) => prev.filter((_, j) => j !== i))}
                        >✕</button>
                      </div>
                    ))}
                  </div>
                  <div className={styles.settingsBtnRow} style={{ alignItems: "center" }}>
                    <input
                      className={styles.settingsInput}
                      placeholder="New category…"
                      value={settingGroceryCatInput}
                      onChange={(e) => setSettingGroceryCatInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          const v = settingGroceryCatInput.trim();
                          if (v && !settingGroceryCategories.includes(v)) {
                            setSettingGroceryCategories((prev) => [...prev, v]);
                          }
                          setSettingGroceryCatInput("");
                        }
                      }}
                      style={{ flex: 1 }}
                    />
                    <button
                      className={styles.btnGhost}
                      style={{ flexShrink: 0 }}
                      onClick={() => {
                        const v = settingGroceryCatInput.trim();
                        if (v && !settingGroceryCategories.includes(v)) {
                          setSettingGroceryCategories((prev) => [...prev, v]);
                        }
                        setSettingGroceryCatInput("");
                      }}
                    >Add</button>
                  </div>
                  {settingGroceryCatMsg && (
                    <p className={`${styles.settingsMsg} ${settingGroceryCatMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{settingGroceryCatMsg.text}</p>
                  )}
                  <div className={styles.settingsBtnRow}>
                    <button className={styles.btnAccent} onClick={() => void saveGroceryCategories()}>Save Categories</button>
                  </div>
                </div>
              )}

              {/* Backup & Restore */}
              <div className={styles.settingsSection}>
                <div className={styles.settingsSectionTitle}>Backup &amp; Restore</div>
                <div className={styles.settingsField}>
                  <label className={styles.settingsLabel}>Export options</label>
                  <label className={styles.settingsCheckRow}>
                    <input type="checkbox" checked={backupIncludeArchived} onChange={(e) => setBackupIncludeArchived(e.target.checked)} />
                    <span>Include archived notes</span>
                  </label>
                  <label className={styles.settingsCheckRow} style={{ marginTop: "0.25rem" }}>
                    <input type="checkbox" checked={backupIncludeTrashed} onChange={(e) => setBackupIncludeTrashed(e.target.checked)} />
                    <span>Include trashed notes</span>
                  </label>
                </div>
                <div className={styles.settingsBtnRow}>
                  <button className={styles.btnAccent} onClick={() => void downloadBackup()}>Download Backup</button>
                  <label className={styles.btnGhost} style={{ cursor: "pointer" }}>
                    Restore From File
                    <input type="file" accept=".json,application/json" style={{ display: "none" }}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) void restoreBackup(f); e.target.value = ""; }} />
                  </label>
                </div>
                {backupMsg && (
                  <p className={`${styles.settingsMsg} ${backupMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{backupMsg.text}</p>
                )}
              </div>

              {/* Debug Export — admin only */}
              {user.role === "admin" && (
                <div className={styles.settingsSection}>
                  <div className={styles.settingsSectionTitle}>Debug Export</div>
                  <p className={styles.settingsHint} style={{ marginBottom: "0.75rem" }}>
                    Download a sanitised snapshot of server state, settings, and statistics — paste into a GitHub issue for faster support. No passwords or note content are included.
                  </p>
                  <div className={styles.settingsBtnRow}>
                    <button className={styles.btnAccent} onClick={() => void (async () => {
                      const serverRes = await fetch("/api/admin/debug-export");
                      if (!serverRes.ok) return;
                      const server = (await serverRes.json()) as Record<string, unknown>;
                      const client = {
                        app_version: APP_VERSION,
                        url: window.location.origin,
                        user_agent: navigator.userAgent,
                        viewport: `${window.innerWidth}x${window.innerHeight}`,
                        screen: `${screen.width}x${screen.height}`,
                        pwa: window.matchMedia("(display-mode: standalone)").matches,
                        theme: localStorage.getItem("theme") ?? "system",
                        language: navigator.language,
                      };
                      const s = server.server as Record<string, string>;
                      const stats = server.stats as Record<string, unknown>;
                      const settings = server.settings as Record<string, unknown>;
                      const types = stats.item_types as Record<string, number> ?? {};
                      const md = [
                        "## Nota Debug Report",
                        `**Generated:** ${server.generated_at as string}`,
                        "",
                        "### Client",
                        `| Key | Value |`,
                        `|-----|-------|`,
                        ...Object.entries(client).map(([k, v]) => `| ${k} | ${String(v)} |`),
                        "",
                        "### Server",
                        `| Key | Value |`,
                        `|-----|-------|`,
                        `| uptime | ${s.uptime} |`,
                        `| db_revision | ${s.db_revision} |`,
                        `| python | ${s.python} |`,
                        `| platform | ${s.platform} |`,
                        `| fastapi | ${s.fastapi} |`,
                        `| sqlalchemy | ${s.sqlalchemy} |`,
                        `| alembic | ${s.alembic} |`,
                        `| pydantic | ${s.pydantic} |`,
                        "",
                        "### App Settings",
                        `| Key | Value |`,
                        `|-----|-------|`,
                        ...Object.entries(settings).map(([k, v]) => `| ${k} | ${String(v)} |`),
                        "",
                        "### Statistics",
                        `| Key | Value |`,
                        `|-----|-------|`,
                        `| users | ${stats.users} |`,
                        `| items_total | ${stats.items_total} |`,
                        `| items_active | ${stats.items_active} |`,
                        `| items_archived | ${stats.items_archived} |`,
                        `| items_trashed | ${stats.items_trashed} |`,
                        `| shares | ${stats.shares} |`,
                        ...Object.entries(types).map(([k, v]) => `| type:${k} | ${v} |`),
                        "",
                        "### Issue Description",
                        "<!-- Describe the issue here -->",
                        "",
                        "### Steps to Reproduce",
                        "1. ",
                        "",
                        "### Expected Behaviour",
                        "",
                        "### Actual Behaviour",
                        "",
                      ].join("\n");
                      const blob = new Blob([md], { type: "text/markdown" });
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = `nota-debug-${new Date().toISOString().slice(0, 10)}.md`;
                      a.click();
                      URL.revokeObjectURL(a.href);
                    })()}>Download Debug Report</button>
                  </div>
                </div>
              )}

              {/* Account */}
              <div className={styles.settingsSection}>
                <div className={styles.settingsSectionTitle}>Account</div>
                <p className={styles.settingsHint} style={{ marginBottom: "0.75rem" }}>Signed in as <strong>{user.username}</strong> &middot; <span style={{ textTransform: "capitalize" }}>{user.role}</span></p>
                <a href="/auth/logout" className={styles.btnDanger}>Sign Out</a>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ── User edit popup ── */}
      {userEditOpen && (
        <div className={styles.modalOverlay} style={{ zIndex: 120 }} onClick={() => setUserEditOpen(null)}>
          <div className={styles.userEditModal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.userEditHeader}>
              {userEditOpen.avatar
                ? <img src={userEditOpen.avatar} alt="" className={styles.userEditAvatar} />
                : <span className={styles.userEditAvatar}>{(userEditOpen.display_name ?? userEditOpen.username)[0]?.toUpperCase()}</span>
              }
              <div className={styles.userEditHeaderInfo}>
                <div className={styles.userEditName}>{userEditOpen.display_name ?? userEditOpen.username}</div>
                <div className={styles.userEditSub}>{userEditOpen.email ?? userEditOpen.sub}</div>
              </div>
              <button className={styles.settingsClose} onClick={() => setUserEditOpen(null)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>

            <div className={styles.userEditBody}>
              <div className={styles.settingsField}>
                <label className={styles.settingsLabel}>Role</label>
                <div className={styles.themeToggle}>
                  {(["admin", "editor", "viewer"] as const).map((r) => (
                    <button key={r} style={{ textTransform: "capitalize" }}
                      className={`${styles.themeBtn} ${userEditRole === r ? styles.themeBtnActive : ""}`}
                      onClick={() => setUserEditRole(r)}>{r}</button>
                  ))}
                </div>
              </div>

              <div className={styles.settingsField}>
                <label className={styles.settingsLabel}>Reset password</label>
                <div className={styles.shareInputRow}>
                  <input className={styles.shareInput} type="password" placeholder="New password…"
                    value={resetPwValue} onChange={(e) => setResetPwValue(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && resetPwValue.trim()) void resetUserPassword(userEditOpen.id); }} />
                  <button className={styles.btnAccent} disabled={!resetPwValue.trim()}
                    onClick={() => void resetUserPassword(userEditOpen.id)}>Set</button>
                </div>
              </div>

              {userMgmtMsg?.id === userEditOpen.id && (
                <p className={`${styles.settingsMsg} ${userMgmtMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{userMgmtMsg.text}</p>
              )}

              {userEditOpen.sub !== user.sub && (
                <div className={styles.userEditDanger}>
                  <div className={styles.settingsLabel}>Danger zone</div>
                  <button className={styles.btnDanger} onClick={() => void deleteUser(userEditOpen.id)}>Delete User</button>
                </div>
              )}
            </div>

            <div className={styles.userEditFooter}>
              <button className={styles.btnGhost} onClick={() => setUserEditOpen(null)}>Cancel</button>
              <button className={styles.btnAccent} onClick={() => void changeUserRole(userEditOpen.id, userEditRole)}>Save Role</button>
            </div>
          </div>
        </div>
      )}

      {/* ── Card action drawer ── */}
      {cardMenuOpen && (
        <div className={styles.cardMenuOverlay} onClick={() => setCardMenuOpen(null)}>
          <div className={styles.cardMenuSheet} onClick={(e) => e.stopPropagation()}>
            <div className={styles.cardMenuHandle} />
            <div className={styles.cardMenuTitle}>
              {cardMenuOpen.title || (cardMenuOpen.item_type === "list" ? "List" : cardMenuOpen.item_type === "grocery" ? "Grocery list" : cardMenuOpen.item_type === "richtext" ? "Rich text" : cardMenuOpen.item_type === "code" ? "Code" : cardMenuOpen.item_type === "drawing" ? "Drawing" : "Note")}
            </div>
            <div className={styles.cardMenuMeta}>
              Edited {new Date(cardMenuOpen.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            </div>
            {cardMenuOpen.trashed || cardMenuOpen.archived ? (
              <>
                <button className={styles.cardMenuItem} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); void (item.trashed ? restoreItem : unarchiveItem)(item.id); }}>
                  <IconRestore /> {cardMenuOpen.trashed ? "Restore From Trash" : "Unarchive"}
                </button>
                <button className={`${styles.cardMenuItem} ${styles.cardMenuItemDanger}`} onClick={() => { const id = cardMenuOpen.id; setCardMenuOpen(null); void (cardMenuOpen.trashed ? permanentlyDelete : deleteItem)(id); }}>
                  <IconTrash /> {cardMenuOpen.trashed ? "Delete Permanently" : "Move To Trash"}
                </button>
              </>
            ) : (
              <>
                <button className={`${styles.cardMenuItem} ${cardMenuOpen.pinned ? styles.cardMenuItemActive : ""}`} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); void togglePin(item); }}>
                  <IconPin active={cardMenuOpen.pinned} /> {cardMenuOpen.pinned ? "Unpin" : "Pin"}
                </button>
                <button className={styles.cardMenuItem} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); void copyItem(item); }}>
                  <IconCopy /> Make a Copy
                </button>
                <button className={styles.cardMenuItem} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); openLabelsModal(item); }}>
                  <IconLabel /> Labels
                </button>
                {!cardMenuOpen.is_shared_with_me && (
                  <button className={styles.cardMenuItem} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); openShareModal(item); }}>
                    <IconCollaborate /> Collaborate
                  </button>
                )}
                <button className={styles.cardMenuItem} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); void shareNative(item); }}>
                  <IconShare /> Share
                </button>
                {cardMenuOpen.item_type === "grocery" && cardMenuOpen.checklist_items.some((ci) => ci.checked) && (
                  <button className={styles.cardMenuItem} onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); void clearCheckedItems(item); }}>
                    <IconGrocery /> Clear checked
                  </button>
                )}
                <button className={styles.cardMenuItem} onClick={() => { const id = cardMenuOpen.id; setCardMenuOpen(null); void archiveItem(id); }}>
                  <IconArchive /> Archive
                </button>
                <button className={`${styles.cardMenuItem} ${styles.cardMenuItemDanger}`} onClick={() => { const id = cardMenuOpen.id; setCardMenuOpen(null); void deleteItem(id); }}>
                  <IconTrash /> Move To Trash
                </button>
              </>
            )}
            {/* Background colour */}
            {canEdit && (
              <div className={styles.cardColorRow}>
                <span className={styles.cardColorLabel}>Background</span>
                {(["default","yellow","blue","green","red","purple","teal","pink","orange"] as const).map((c) => (
                  <button
                    key={c}
                    title={c === "default" ? "Default" : c.charAt(0).toUpperCase() + c.slice(1)}
                    className={`${styles.cardColorSwatch} ${cardMenuOpen.color === c ? styles.cardColorSwatchActive : ""}`}
                    style={{ background: CARD_COLORS[c] }}
                    onClick={() => { const item = cardMenuOpen; setCardMenuOpen(null); void changeItemColor(item.id, c); }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Labels modal ── */}
      {labelsModalItem && (
        <div className={styles.modalOverlay} style={{ zIndex: 110 }} onClick={() => { setLabelsModalItem(null); setPendingNewLabel(null); }}>
          <div className={`${styles.settingsModal} ${styles.smallModal}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.settingsHeader}>
              <h2 className={styles.settingsHeaderWithIcon}><IconLabel /> Labels</h2>
              <button className={styles.settingsClose} onClick={() => setLabelsModalItem(null)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>
            <div className={styles.settingsBody}>
              {/* Chips — click to select for colour picking */}
              <div className={styles.labelRow}>
                {labelsModalList.map((l) => (
                  <span
                    key={l}
                    className={`${styles.labelChip} ${labelColorTarget === l ? styles.labelChipSelected : ""}`}
                    style={{ background: labelColors[l] ?? "var(--accent)", color: "#202124" }}
                    onClick={() => setLabelColorTarget((p) => p === l ? null : l)}
                  >
                    {l}
                    <button onClick={(e) => { e.stopPropagation(); setLabelsModalList((p) => p.filter((x) => x !== l)); if (labelColorTarget === l) setLabelColorTarget(null); }}>✕</button>
                  </span>
                ))}
              </div>

              {/* Colour picker — shown when a label is selected */}
              {labelColorTarget && labelsModalList.includes(labelColorTarget) && (
                <div className={styles.labelColorPickerPanel}>
                  <span className={styles.labelColorPickerHint}>Colour for <strong>{labelColorTarget}</strong></span>
                  <div className={styles.labelColorPicker}>
                    {LABEL_PALETTE.map((c) => (
                      <button key={c}
                        className={`${styles.labelColorDot} ${(labelColors[labelColorTarget] ?? LABEL_PALETTE[0]) === c ? styles.labelColorDotActive : ""}`}
                        style={{ background: c }}
                        onClick={() => {
                          setLabelColors((prev) => ({ ...prev, [labelColorTarget]: c }));
                          void fetch("/api/me/labels", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: labelColorTarget, color: c }) });
                        }} />
                    ))}
                  </div>
                </div>
              )}

              {/* Pending new label — colour picker before adding */}
              {pendingNewLabel && (
                <div className={styles.pendingLabelPicker}>
                  <span className={styles.pendingLabelPickerHint}>Choose colour for <strong>{pendingNewLabel}</strong></span>
                  <div className={styles.labelColorPicker}>
                    {LABEL_PALETTE.map((c) => (
                      <button key={c}
                        className={`${styles.labelColorDot} ${pendingNewLabelColor === c ? styles.labelColorDotActive : ""}`}
                        style={{ background: c }}
                        onClick={() => setPendingNewLabelColor(c)} />
                    ))}
                  </div>
                  <div className={styles.pendingLabelPickerActions}>
                    <button className={styles.btnGhost} onClick={() => setPendingNewLabel(null)}>Cancel</button>
                    <button className={styles.btnAccent} onClick={() => {
                      setLabelsModalList((p) => [...p, pendingNewLabel]);
                      setLabelColors((prev) => ({ ...prev, [pendingNewLabel]: pendingNewLabelColor }));
                      void fetch("/api/me/labels", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: pendingNewLabel, color: pendingNewLabelColor }) });
                      setPendingNewLabel(null);
                      setPendingNewLabelColor(LABEL_PALETTE[0]);
                    }}>Add</button>
                  </div>
                </div>
              )}

              {/* Add label input */}
              {!pendingNewLabel && (
              <div className={styles.labelInputRow}>
                <input
                  className={styles.labelInput}
                  placeholder="Add label…"
                  value={labelsModalInput}
                  onChange={(e) => setLabelsModalInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const v = labelsModalInput.trim().toLowerCase();
                      if (!v || labelsModalList.includes(v)) { setLabelsModalInput(""); return; }
                      if (labelColors[v] !== undefined) {
                        setLabelsModalList((p) => [...p, v]);
                        setLabelsModalInput("");
                      } else {
                        setPendingNewLabel(v);
                        setPendingNewLabelColor(LABEL_PALETTE[0]);
                        setLabelsModalInput("");
                      }
                    }
                  }}
                  autoFocus
                />
                {labelsModalInput.trim() && (
                  <button className={styles.labelAddBtn} onClick={() => {
                    const v = labelsModalInput.trim().toLowerCase();
                    if (!v || labelsModalList.includes(v)) { setLabelsModalInput(""); return; }
                    if (labelColors[v] !== undefined) {
                      setLabelsModalList((p) => [...p, v]);
                      setLabelsModalInput("");
                    } else {
                      setPendingNewLabel(v);
                      setPendingNewLabelColor(LABEL_PALETTE[0]);
                      setLabelsModalInput("");
                    }
                  }}>+</button>
                )}
              </div>
              )}

              {/* Existing label suggestions */}
              {(() => {
                const q = labelsModalInput.trim().toLowerCase();
                const suggestions = [...new Set(items.flatMap((i) => i.labels))]
                  .filter((l) => !labelsModalList.includes(l) && (q === "" || l.includes(q)))
                  .sort();
                return suggestions.length > 0 ? (
                  <div className={styles.labelSuggestions}>
                    {suggestions.map((l) => (
                      <button key={l} className={styles.labelSuggestionChip}
                        style={labelColors[l] ? { background: labelColors[l], color: "#202124", borderColor: labelColors[l] } : undefined}
                        onClick={() => { setLabelsModalList((p) => [...p, l]); setLabelsModalInput(""); }}>
                        {l}
                      </button>
                    ))}
                  </div>
                ) : null;
              })()}

              <div className={styles.settingsBtnRow}>
                <button className={styles.btnGhost} onClick={() => { setLabelsModalItem(null); setLabelColorTarget(null); setPendingNewLabel(null); }}>Cancel</button>
                <button className={styles.btnAccent} onClick={() => void saveLabels()}>Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Share modal ── */}
      {shareModalItem && (
        <div className={styles.modalOverlay} style={{ zIndex: 110 }} onClick={() => setShareModalItem(null)}>
          <div className={`${styles.settingsModal} ${styles.smallModal}`} onClick={(e) => e.stopPropagation()}>
            <div className={styles.settingsHeader}>
              <h2 className={styles.settingsHeaderWithIcon}><IconCollaborate /> Collaborate</h2>
              <button className={styles.settingsClose} onClick={() => setShareModalItem(null)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>
              </button>
            </div>
            <div className={styles.settingsBody}>
              <div className={styles.collaboratorChips}>
                {allUsers.map((u) => {
                  const isShared = shareModalItem.shares.some((s) => s.user_id === u.id);
                  return (
                    <button
                      key={u.id}
                      className={`${styles.collaboratorChip} ${isShared ? styles.collaboratorChipActive : styles.collaboratorChipInactive}`}
                      onClick={() => {
                        if (isShared) {
                          void unshareItem(shareModalItem.id, u.id);
                          setShareModalItem((prev) => prev ? { ...prev, shares: prev.shares.filter((x) => x.user_id !== u.id) } : null);
                        } else {
                          void shareItem(shareModalItem.id, u.username);
                          setShareModalItem((prev) => prev ? { ...prev, shares: [...prev.shares, { user_id: u.id, username: u.username, display_name: u.display_name, can_edit: true }] } : null);
                        }
                      }}
                    >
                      {u.display_name ?? u.username}
                      {isShared && (
                        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>
                      )}
                    </button>
                  );
                })}
                {allUsers.length === 0 && <span className={styles.collaboratorEmpty}>No other users</span>}
              </div>
              {shareMsg && (
                <p className={`${styles.settingsMsg} ${shareMsg.ok ? styles.settingsMsgOk : styles.settingsMsgErr}`}>{shareMsg.text}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Compose modal ── */}
      {composing && (
        <div className={`${styles.composeOverlay}${composeClose.closing ? ` ${styles.closing}` : ""}`}>
          <div className={styles.composeSheet}>
            <div className={styles.composeBody}>
              <input
                className={styles.titleInput}
                placeholder="Title (optional)"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                autoFocus={composeType !== "image"}
              />
              {composeType === "note" ? (
                <textarea className={styles.contentInput} placeholder="Take a note…" value={newNote}
                  onChange={(e) => setNewNote(e.target.value)} rows={4} />
              ) : composeType === "list" ? (
                <div className={styles.checklistCompose}>
                  {checklistDraft.map((ci, i) => (
                    <div key={i} className={styles.checklistRow}>
                      <input type="checkbox" checked={ci.checked}
                        onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, checked: e.target.checked } : x))} />
                      <input className={styles.checklistInput} placeholder="List item" value={ci.text}
                        onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, text: e.target.value } : x))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); setChecklistDraft((d) => [...d, { text: "", checked: false }]); }
                          if (e.key === "Backspace" && !ci.text && checklistDraft.length > 1) { e.preventDefault(); setChecklistDraft((d) => d.filter((_, j) => j !== i)); }
                        }}
                        autoFocus={i === checklistDraft.length - 1 && i > 0} />
                      {checklistDraft.length > 1 && (
                        <button className={styles.checklistRemove} onClick={() => setChecklistDraft((d) => d.filter((_, j) => j !== i))}>✕</button>
                      )}
                    </div>
                  ))}
                  <button className={styles.btnGhost} style={{ fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
                    onClick={() => setChecklistDraft((d) => [...d, { text: "", checked: false }])}>+ Add item</button>
                </div>
              ) : composeType === "grocery" ? (
                <div className={styles.checklistCompose}>
                  {checklistDraft.map((ci, i) => (
                    <div key={i} className={styles.checklistRow}>
                      <input type="checkbox" checked={ci.checked}
                        onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, checked: e.target.checked } : x))} />
                      <input className={styles.checklistInput} placeholder="Item" value={ci.text}
                        onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, text: e.target.value } : x))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") { e.preventDefault(); setChecklistDraft((d) => [...d, { text: "", checked: false, category: ci.category }]); }
                          if (e.key === "Backspace" && !ci.text && checklistDraft.length > 1) { e.preventDefault(); setChecklistDraft((d) => d.filter((_, j) => j !== i)); }
                        }}
                        autoFocus={i === checklistDraft.length - 1 && i > 0} />
                      {groceryCategories.length > 0 && (
                        <select
                          className={styles.groceryCategorySelect}
                          value={ci.category ?? ""}
                          onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, category: e.target.value || null } : x))}
                        >
                          <option value="">No category</option>
                          {groceryCategories.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      )}
                      {checklistDraft.length > 1 && (
                        <button className={styles.checklistRemove} onClick={() => setChecklistDraft((d) => d.filter((_, j) => j !== i))}>✕</button>
                      )}
                    </div>
                  ))}
                  <button className={styles.btnGhost} style={{ fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
                    onClick={() => setChecklistDraft((d) => [...d, { text: "", checked: false }])}>+ Add item</button>
                </div>
              ) : composeType === "drawing" ? (
                <div className={styles.drawingArea}>
                  <div className={styles.drawingToolbar}>
                    <button className={`${styles.drawingToolBtn} ${drawingTool === "pen" ? styles.drawingToolActive : ""}`} onClick={() => setDrawingTool("pen")} title="Pen"><IconPen /></button>
                    <button className={`${styles.drawingToolBtn} ${drawingTool === "eraser" ? styles.drawingToolActive : ""}`} onClick={() => setDrawingTool("eraser")} title="Eraser"><IconEraser /></button>
                    <div className={styles.drawingColors}>
                      {["#202124","#f28b82","#fbbc04","#81c995","#8ab4f8","#d7aefb","#ffffff"].map((c) => (
                        <button key={c} className={`${styles.drawingColorDot} ${drawingColor === c ? styles.drawingColorDotActive : ""}`}
                          style={{ background: c }} onClick={() => { setDrawingColor(c); setDrawingTool("pen"); }} />
                      ))}
                    </div>
                    <input type="range" min={1} max={20} value={drawingStroke} onChange={(e) => setDrawingStroke(Number(e.target.value))} className={styles.drawingStrokeSlider} title="Stroke size" />
                    <button className={styles.btnGhost} style={{ fontSize: "0.75rem", padding: "0.2rem 0.5rem" }} onClick={clearDrawingCanvas}>Clear</button>
                  </div>
                  <canvas ref={drawingCanvasRef} width={600} height={400} className={styles.drawingCanvas}
                    onPointerDown={onDrawStart} onPointerMove={onDrawMove} onPointerUp={onDrawEnd} onPointerLeave={onDrawEnd} />
                </div>
              ) : composeType === "code" ? (
                <div className={styles.codeArea}>
                  <select className={styles.codeLanguageSelect} value={codeLanguage} onChange={(e) => setCodeLanguage(e.target.value)}>
                    <option value="javascript">JavaScript</option>
                    <option value="typescript">TypeScript</option>
                    <option value="python">Python</option>
                    <option value="bash">Bash</option>
                    <option value="sql">SQL</option>
                    <option value="json">JSON</option>
                    <option value="html">HTML</option>
                    <option value="css">CSS</option>
                    <option value="other">Other</option>
                  </select>
                  <textarea className={styles.codeInput} placeholder="// Enter code here…" value={newNote}
                    onChange={(e) => setNewNote(e.target.value)} rows={8} spellCheck={false} autoCapitalize="none" />
                </div>
              ) : composeType === "richtext" ? (
                <div className={styles.richtextArea}>
                  <div className={styles.richtextToolbar}>
                    <button type="button" className={styles.richtextToolBtn} title="Bold" onMouseDown={(e) => { e.preventDefault(); document.execCommand("bold", false); }}><strong>B</strong></button>
                    <button type="button" className={styles.richtextToolBtn} title="Italic" onMouseDown={(e) => { e.preventDefault(); document.execCommand("italic", false); }}><em>I</em></button>
                    <button type="button" className={styles.richtextToolBtn} title="Underline" onMouseDown={(e) => { e.preventDefault(); document.execCommand("underline", false); }}><u>U</u></button>
                    <span className={styles.richtextToolSep} />
                    <button type="button" className={styles.richtextToolBtn} title="Bullet list" onMouseDown={(e) => { e.preventDefault(); document.execCommand("insertUnorderedList", false); }}>• —</button>
                    <button type="button" className={styles.richtextToolBtn} title="Numbered list" onMouseDown={(e) => { e.preventDefault(); document.execCommand("insertOrderedList", false); }}>1.</button>
                  </div>
                  <div ref={richtextComposeRef} className={styles.richtextEditor} contentEditable suppressContentEditableWarning data-placeholder="Start typing…" />
                </div>
              ) : (
                <div className={styles.imageUploadArea}>
                  {newNote ? (
                    <div className={styles.imagePreviewWrap}>
                      <img src={newNote} alt="Preview" className={styles.imagePreview} />
                      <button className={styles.imageRemoveBtn} onClick={() => setNewNote("")}>✕</button>
                    </div>
                  ) : (
                    <label className={styles.imageDropZone}>
                      <svg viewBox="0 0 24 24" width="40" height="40" fill="currentColor" style={{ opacity: 0.4 }}>
                        <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
                      </svg>
                      <span>Tap to choose a photo</span>
                      <input type="file" accept="image/*" style={{ display: "none" }}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) void pickImageForCompose(f); }} />
                    </label>
                  )}
                </div>
              )}
            </div>
            <div className={styles.composeFooter}>
              <div className={styles.composeActions}>
                <button className={styles.btnGhost} onClick={resetCompose}>Close</button>
                <button className={styles.btnAccent} onClick={() => void createItem()}>Save</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Edit modal ── */}
      {editingItem && (() => {
        const editBg = editingItem.color !== "default" ? (CARD_COLORS[editingItem.color] ?? undefined) : undefined;
        return (
        <div className={`${styles.composeOverlay} ${styles.editOverlay}${editClose.closing ? ` ${styles.closing}` : ""}`}>
          <div className={styles.composeSheet} style={editBg ? { background: editBg } : undefined}>
            <div className={styles.editHeader} style={editBg ? { background: editBg } : undefined}>
              <button className={styles.editHeaderBack} onClick={() => void saveEdit()} title="Save and go back">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
              </button>
              <span className={styles.editHeaderTitle}>
                {editingItem.item_type === "list" ? "Edit list" : editingItem.item_type === "grocery" ? "Edit grocery list" : editingItem.item_type === "drawing" ? "Edit drawing" : editingItem.item_type === "code" ? "Edit code" : editingItem.item_type === "richtext" ? "Edit rich text" : "Edit note"}
              </span>
              <button className={styles.hamburger} onClick={() => setCardMenuOpen(editingItem)} title="Actions">
                <IconMoreVert />
              </button>
            </div>
            <div className={styles.composeBody}>
              <input
                className={styles.titleInput}
                placeholder="Title"
                value={editTitle}
                onChange={(e) => { editTitleRef.current = e.target.value; setEditTitle(e.target.value); }}
                onFocus={onInputFocus}
                autoFocus
              />
              {editingItem.item_type === "note" ? (
                <textarea
                  className={styles.contentInput}
                  placeholder="Note…"
                  value={editNote}
                  onChange={(e) => { editNoteRef.current = e.target.value; setEditNote(e.target.value); }}
                  onFocus={onInputFocus}
                  rows={5}
                />
              ) : editingItem.item_type === "drawing" ? (
                <div className={styles.drawingArea}>
                  <div className={styles.drawingToolbar}>
                    <button className={`${styles.drawingToolBtn} ${drawingTool === "pen" ? styles.drawingToolActive : ""}`} onClick={() => setDrawingTool("pen")} title="Pen"><IconPen /></button>
                    <button className={`${styles.drawingToolBtn} ${drawingTool === "eraser" ? styles.drawingToolActive : ""}`} onClick={() => setDrawingTool("eraser")} title="Eraser"><IconEraser /></button>
                    <div className={styles.drawingColors}>
                      {["#202124","#f28b82","#fbbc04","#81c995","#8ab4f8","#d7aefb","#ffffff"].map((c) => (
                        <button key={c} className={`${styles.drawingColorDot} ${drawingColor === c ? styles.drawingColorDotActive : ""}`}
                          style={{ background: c }} onClick={() => { setDrawingColor(c); setDrawingTool("pen"); }} />
                      ))}
                    </div>
                    <input type="range" min={1} max={20} value={drawingStroke} onChange={(e) => setDrawingStroke(Number(e.target.value))} className={styles.drawingStrokeSlider} title="Stroke size" />
                    <button className={styles.btnGhost} style={{ fontSize: "0.75rem", padding: "0.2rem 0.5rem" }} onClick={clearDrawingCanvas}>Clear</button>
                  </div>
                  <canvas ref={drawingCanvasRef} width={600} height={400} className={styles.drawingCanvas}
                    onPointerDown={onDrawStart} onPointerMove={onDrawMove} onPointerUp={onDrawEnd} onPointerLeave={onDrawEnd} />
                </div>
              ) : editingItem.item_type === "code" ? (
                <div className={styles.codeArea}>
                  <select className={styles.codeLanguageSelect} value={codeLanguage} onChange={(e) => setCodeLanguage(e.target.value)}>
                    <option value="javascript">JavaScript</option>
                    <option value="typescript">TypeScript</option>
                    <option value="python">Python</option>
                    <option value="bash">Bash</option>
                    <option value="sql">SQL</option>
                    <option value="json">JSON</option>
                    <option value="html">HTML</option>
                    <option value="css">CSS</option>
                    <option value="other">Other</option>
                  </select>
                  <textarea className={styles.codeInput} placeholder="// Enter code here…"
                    value={editNote}
                    onChange={(e) => { editNoteRef.current = e.target.value; setEditNote(e.target.value); }}
                    onFocus={onInputFocus}
                    rows={10} spellCheck={false} autoCapitalize="none" />
                </div>
              ) : editingItem.item_type === "richtext" ? (
                <div className={styles.richtextArea}>
                  <div className={styles.richtextToolbar}>
                    <button type="button" className={styles.richtextToolBtn} title="Bold" onMouseDown={(e) => { e.preventDefault(); document.execCommand("bold", false); }}><strong>B</strong></button>
                    <button type="button" className={styles.richtextToolBtn} title="Italic" onMouseDown={(e) => { e.preventDefault(); document.execCommand("italic", false); }}><em>I</em></button>
                    <button type="button" className={styles.richtextToolBtn} title="Underline" onMouseDown={(e) => { e.preventDefault(); document.execCommand("underline", false); }}><u>U</u></button>
                    <span className={styles.richtextToolSep} />
                    <button type="button" className={styles.richtextToolBtn} title="Bullet list" onMouseDown={(e) => { e.preventDefault(); document.execCommand("insertUnorderedList", false); }}>• —</button>
                    <button type="button" className={styles.richtextToolBtn} title="Numbered list" onMouseDown={(e) => { e.preventDefault(); document.execCommand("insertOrderedList", false); }}>1.</button>
                  </div>
                  <div ref={richtextEditRef} className={styles.richtextEditor} contentEditable suppressContentEditableWarning data-placeholder="Start typing…" />
                </div>
              ) : editingItem.item_type === "grocery" ? (
                <div className={styles.checklistCompose}>
                  {editChecklist.map((ci, i) => (
                    <div
                      key={i}
                      className={styles.checklistRow}
                      draggable
                      onDragStart={() => { dragIndexRef.current = i; }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        const over = i;
                        const from = dragIndexRef.current;
                        if (from === null || from === over) return;
                        setEditChecklist((d) => {
                          const next = [...d];
                          const [moved] = next.splice(from, 1);
                          next.splice(over, 0, moved);
                          editChecklistRef.current = next;
                          dragIndexRef.current = over;
                          return next;
                        });
                      }}
                      onDragEnd={() => { dragIndexRef.current = null; }}
                    >
                      <span className={styles.dragHandle} title="Drag to reorder">⠿</span>
                      <input
                        type="checkbox"
                        checked={ci.checked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const next = editChecklist.map((x, j) => (j === i ? { ...x, checked } : x));
                          editChecklistRef.current = next;
                          setEditChecklist(next);
                          if (checked && confettiEnabled && next.length > 0 && next.every((ci) => ci.checked)) {
                            void fireConfetti("grocery");
                          }
                        }}
                      />
                      <input
                        className={`${styles.checklistInput}${ci.checked ? ` ${styles.checklistInputChecked}` : ""}`}
                        value={ci.text}
                        onFocus={onInputFocus}
                        onChange={(e) => {
                          const text = e.target.value;
                          setEditChecklist((d) => {
                            const next = d.map((x, j) => (j === i ? { ...x, text } : x));
                            editChecklistRef.current = next;
                            return next;
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            setEditChecklist((d) => { const next = [...d, { text: "", checked: false, category: ci.category }]; editChecklistRef.current = next; return next; });
                          }
                          if (e.key === "Backspace" && !ci.text && editChecklist.length > 1) {
                            e.preventDefault();
                            setEditChecklist((d) => { const next = d.filter((_, j) => j !== i); editChecklistRef.current = next; return next; });
                          }
                        }}
                      />
                      {groceryCategories.length > 0 && (
                        <select
                          className={styles.groceryCategorySelect}
                          value={ci.category ?? ""}
                          onChange={(e) => {
                            const category = e.target.value || null;
                            setEditChecklist((d) => {
                              const next = d.map((x, j) => (j === i ? { ...x, category } : x));
                              editChecklistRef.current = next;
                              return next;
                            });
                          }}
                        >
                          <option value="">No category</option>
                          {groceryCategories.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      )}
                      {editChecklist.length > 1 && (
                        <button
                          className={styles.checklistRemove}
                          onClick={() => setEditChecklist((d) => { const next = d.filter((_, j) => j !== i); editChecklistRef.current = next; return next; })}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                  <div className={styles.groceryQuickAddBar}>
                    <input
                      className={styles.groceryQuickAddInput}
                      value={groceryQuickAdd}
                      placeholder="Add item…"
                      onChange={(e) => setGroceryQuickAdd(e.target.value)}
                      onFocus={onInputFocus}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && groceryQuickAdd.trim()) {
                          e.preventDefault();
                          const text = groceryQuickAdd.trim();
                          setGroceryQuickAdd("");
                          setEditChecklist((d) => {
                            const next = [...d, { text, checked: false, category: null }];
                            editChecklistRef.current = next;
                            return next;
                          });
                        }
                      }}
                    />
                    <button
                      className={styles.groceryQuickAddBtn}
                      disabled={!groceryQuickAdd.trim()}
                      onClick={() => {
                        const text = groceryQuickAdd.trim();
                        if (!text) return;
                        setGroceryQuickAdd("");
                        setEditChecklist((d) => {
                          const next = [...d, { text, checked: false, category: null }];
                          editChecklistRef.current = next;
                          return next;
                        });
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
              ) : (
                <div className={styles.checklistCompose}>
                  {editChecklist.map((ci, i) => (
                    <div
                      key={i}
                      className={styles.checklistRow}
                      draggable
                      onDragStart={() => { dragIndexRef.current = i; }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        const over = i;
                        const from = dragIndexRef.current;
                        if (from === null || from === over) return;
                        setEditChecklist((d) => {
                          const next = [...d];
                          const [moved] = next.splice(from, 1);
                          next.splice(over, 0, moved);
                          editChecklistRef.current = next;
                          dragIndexRef.current = over;
                          return next;
                        });
                      }}
                      onDragEnd={() => { dragIndexRef.current = null; }}
                    >
                      <span className={styles.dragHandle} title="Drag to reorder">⠿</span>
                      <input
                        type="checkbox"
                        checked={ci.checked}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          const next = editChecklist.map((x, j) => (j === i ? { ...x, checked } : x));
                          editChecklistRef.current = next;
                          setEditChecklist(next);
                          if (checked && confettiEnabled && next.length > 0 && next.every((ci) => ci.checked)) {
                            void fireConfetti();
                          }
                        }}
                      />
                      <input
                        className={`${styles.checklistInput}${ci.checked ? ` ${styles.checklistInputChecked}` : ""}`}
                        value={ci.text}
                        onFocus={onInputFocus}
                        onChange={(e) => {
                          const text = e.target.value;
                          setEditChecklist((d) => {
                            const next = d.map((x, j) => (j === i ? { ...x, text } : x));
                            editChecklistRef.current = next;
                            return next;
                          });
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            setEditChecklist((d) => { const next = [...d, { text: "", checked: false }]; editChecklistRef.current = next; return next; });
                          }
                          if (e.key === "Backspace" && !ci.text && editChecklist.length > 1) {
                            e.preventDefault();
                            setEditChecklist((d) => { const next = d.filter((_, j) => j !== i); editChecklistRef.current = next; return next; });
                          }
                        }}
                      />
                      {editChecklist.length > 1 && (
                        <button
                          className={styles.checklistRemove}
                          onClick={() => setEditChecklist((d) => { const next = d.filter((_, j) => j !== i); editChecklistRef.current = next; return next; })}
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    className={styles.btnGhost}
                    style={{ fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
                    onClick={() => setEditChecklist((d) => { const next = [...d, { text: "", checked: false }]; editChecklistRef.current = next; return next; })}
                  >
                    + Add item
                  </button>
                </div>
              )}
            </div>
            <div className={styles.composeFooter}>
              <span className={styles.editedDate}>
                Edited {new Date(editingItem.updated_at).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
              </span>
              {editingItem.item_type === "grocery" && editChecklist.some((ci) => ci.checked) && (
                <button className={styles.btnGhost} style={{ fontSize: "0.8rem", marginTop: "0.5rem" }}
                  onClick={() => void clearCheckedItems(editingItem)}>
                  Clear checked
                </button>
              )}
              {editingItem.is_shared_with_me && (
                <p className={styles.sharedBadge} style={{ marginTop: "0.25rem" }}>Shared by {editingItem.owner_username}</p>
              )}
            </div>
          </div>
        </div>
        );
      })()}
    </>
  );
}

// ── Icons ─────────────────────────────────────────────────────────────────

function IconMenu() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
      <path d="M3 18h18v-2H3v2zm0-5h18v-2H3v2zm0-7v2h18V6H3z" />
    </svg>
  );
}

function IconMoreVert() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
      <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
    </svg>
  );
}

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
      <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">
      <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
    </svg>
  );
}

function IconPin({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      {active ? (
        <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
      ) : (
        <path d="M17 4v2h-1v6l2 2v2h-5v6h-2v-6H6v-2l2-2V6H7V4h10zm-5 11.17L10.83 14H8.92l-.92-.92V8h8v5.08l-.92.92H13.17z" />
      )}
    </svg>
  );
}

function IconTrash() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12 1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4z" />
    </svg>
  );
}

function IconEdit() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" />
    </svg>
  );
}

function IconLabel() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7v10c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16z" />
    </svg>
  );
}

function IconShare() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/>
    </svg>
  );
}

function IconCollaborate() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/>
    </svg>
  );
}

function IconCopy() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
    </svg>
  );
}

function IconDrawing() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M17.75 7a2.25 2.25 0 0 0-3.18 0L3 18.57V21h2.43l11.57-11.57A2.25 2.25 0 0 0 17.75 7zm-1.06 3.18-1.06-1.06 1.06-1.06 1.06 1.06-1.06 1.06zM5 19H3v-2l9.04-9.04 2 2L5 19z"/>
    </svg>
  );
}

function IconCode() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M9.4 16.6 4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0 4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/>
    </svg>
  );
}

function IconRichText() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M5 17v2h14v-2H5zm4.5-4.2h5l.9 2.2h2.1L12.75 4h-1.5L6.5 15h2.1l.9-2.2zM12 5.98 13.87 11h-3.74L12 5.98z"/>
    </svg>
  );
}

function IconPen() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
    </svg>
  );
}

function IconEraser() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
      <path d="m16.24 3.56 4.243 4.243-7.07 7.07-4.243-4.242 7.07-7.07zm-14.14 14.14 3.18-3.18 4.243 4.243-1.768 1.768H2.1v-2.83z"/>
    </svg>
  );
}

function IconNotes() {
  return (
    // Stacked-notes / "all notes" icon
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M3 5v14c0 1.1.9 2 2 2h11v-2H5V5H3zm4-2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7.83L17.17 3H9c-1.1 0-2 .9-2 2zm9 0l3 3h-3V3z"/>
    </svg>
  );
}

function IconNote() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.89 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z" />
    </svg>
  );
}

function IconList() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z" />
    </svg>
  );
}

function IconGrocery() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M7 18c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm10 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zM7.17 14.17l.03.03H17c.75 0 1.41-.41 1.75-1.03l3.24-5.88A1 1 0 0 0 21.12 6H5.21L4.27 4H1v2h2l3.6 7.59L5.25 16c-.16.28-.25.61-.25.96C5 18.1 5.9 19 7 19h14v-2H7.42a.17.17 0 0 1-.25-.17z"/>
    </svg>
  );
}

function IconLogout() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
      <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5-5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" />
    </svg>
  );
}

function IconSettings() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a6.97 6.97 0 0 0-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
    </svg>
  );
}

function IconImage() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
    </svg>
  );
}

function IconArchive() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5L6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z"/>
    </svg>
  );
}

function IconRestore() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M13 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-7-7v4l5-5-5-5v4z" />
    </svg>
  );
}

// ── Note Card ─────────────────────────────────────────────────────────────

function NoteCard({
  item,
  canEdit,
  trashed = false,
  archived = false,
  hideCompleted = false,
  labelColors = {},
  onPin,
  onDelete,
  onArchive,
  onRestore,
  onEdit,
  onLabelClick,
  onToggleCheck,
  onMenu,
}: {
  item: Item;
  canEdit: boolean;
  trashed?: boolean;
  archived?: boolean;
  hideCompleted?: boolean;
  labelColors?: Record<string, string>;
  onPin: (item: Item) => void;
  onDelete: (id: number) => void;
  onArchive?: (id: number) => void;
  onRestore?: (id: number) => void;
  onEdit: (item: Item) => void;
  onLabelClick: (label: string) => void;
  onToggleCheck: (item: Item, index: number) => void;
  onMenu: (item: Item) => void;
}) {
  const bg = CARD_COLORS[item.color] ?? CARD_COLORS.default;

  return (
    <article
      className={styles.card}
      style={{ background: bg, opacity: trashed ? 0.75 : 1 }}
      onClick={() => !trashed && canEdit && onEdit(item)}
    >
      {canEdit && (
        <button
          className={styles.cardMenuBtn}
          title="Actions"
          onClick={(e) => { e.stopPropagation(); onMenu(item); }}
        >
          <IconMoreVert />
        </button>
      )}
      {item.title && <h3 className={styles.cardTitle}>{item.title}</h3>}
      {item.item_type === "image" && item.content && (
        <img src={item.content} alt={item.title || "image"} className={styles.cardImage} />
      )}
      {item.item_type === "drawing" && item.content && (
        <img src={item.content} alt={item.title || "drawing"} className={styles.cardImage} />
      )}
      {item.item_type === "richtext" && item.content && (
        <div className={styles.cardRichContent} dangerouslySetInnerHTML={{ __html: item.content.slice(0, 600) }} />
      )}
      {item.item_type === "code" && item.content && (
        <div className={styles.cardCodeBlock}>
          {item.code_language && (
            <div className={styles.cardCodeLangRow}>
              <span className={styles.cardCodeLangChip}>{item.code_language.toUpperCase()}</span>
            </div>
          )}
          <pre className={styles.cardCodePre}>
            {tokenise(item.content.slice(0, 300), item.code_language ?? "javascript").map((t, i) =>
              t.cls ? <span key={i} className={styles[t.cls as keyof typeof styles]}>{t.text}</span> : t.text
            )}
            {item.content.length > 300 ? "…" : ""}
          </pre>
        </div>
      )}
      {item.item_type !== "image" && item.item_type !== "drawing" && item.item_type !== "code" && item.item_type !== "richtext" && item.item_type !== "grocery" && item.content && (
        <p className={styles.cardContent}>{item.content}</p>
      )}
      {item.item_type === "list" && item.checklist_items.length > 0 && (
        <ul className={styles.checklist}>
          {item.checklist_items.filter((ci) => !hideCompleted || !ci.checked).map((ci, i) => (
            <li
              key={i}
              className={`${styles.checklistCardItem} ${ci.checked ? styles.checked : ""}`}
              onDoubleClick={(e) => { e.stopPropagation(); if (canEdit) onToggleCheck(item, item.checklist_items.indexOf(ci)); }}
            >
              <span className={styles.checkboxIcon}>
                {ci.checked ? (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                    <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                    <path d="M19 5v14H5V5h14m0-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" />
                  </svg>
                )}
              </span>
              <span>{ci.text}</span>
            </li>
          ))}
        </ul>
      )}
      {item.item_type === "grocery" && item.checklist_items.length > 0 && (() => {
        // Build category groups: uncategorized first, then alphabetical categories
        const groups = new Map<string, ChecklistItem[]>();
        [...item.checklist_items]
          .sort((a, b) => Number(a.checked) - Number(b.checked))
          .forEach((ci) => {
            const key = ci.category?.trim() || "";
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key)!.push(ci);
          });
        const sortedKeys = ["", ...Array.from(groups.keys()).filter((k) => k !== "").sort()];
        return (
          <ul className={styles.checklist}>
            {sortedKeys.flatMap((cat) => {
              const citems = (groups.get(cat) ?? []).filter((ci) => !hideCompleted || !ci.checked);
              if (!citems.length) return [];
              return [
                cat ? <li key={`cat-${cat}`} className={styles.groceryCatHeader}>{cat}</li> : null,
                ...citems.map((ci, i) => (
                  <li
                    key={`${cat}-${i}`}
                    className={`${styles.checklistCardItem} ${ci.checked ? styles.checked : ""}`}
                  >
                    <span
                      className={`${styles.checkboxIcon} ${styles.checkboxIconTappable}`}
                      onClick={(e) => { e.stopPropagation(); if (canEdit) onToggleCheck(item, item.checklist_items.indexOf(ci)); }}
                    >
                      {ci.checked ? (
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                          <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                          <path d="M19 5v14H5V5h14m0-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" />
                        </svg>
                      )}
                    </span>
                    <span>{ci.text}</span>
                  </li>
                )),
              ].filter(Boolean);
            })}
          </ul>
        );
      })()}
      {item.is_shared_with_me && (
        <div className={styles.sharedBadge}>Shared by {item.owner_username}</div>
      )}
      {!item.is_shared_with_me && item.shares?.length > 0 && (
        <div className={styles.sharedBadge}>Shared with {item.shares.length} user{item.shares.length !== 1 ? "s" : ""}</div>
      )}
      {item.labels?.length > 0 && (
        <div className={styles.cardLabelRow}>
          {item.labels.map((l) => (
            <span
              key={l}
              className={`${styles.labelChip} ${styles.labelChipClickable}`}
              style={labelColors[l] ? { background: labelColors[l], color: "#202124" } : undefined}
              onClick={(e) => { e.stopPropagation(); onLabelClick(l); }}
            >
              {l}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

export default withAuth(DashboardPage);
