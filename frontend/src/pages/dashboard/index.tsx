import Head from "next/head";
import { useEffect, useState, useCallback } from "react";
import { withAuth } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth";
import styles from "./dashboard.module.css";

// ── Types ─────────────────────────────────────────────────────────────────

interface ChecklistItem {
  id?: number;
  text: string;
  checked: boolean;
  position: number;
}

interface Item {
  id: number;
  title: string;
  content: string | null;
  item_type: "note" | "list";
  color: string;
  pinned: boolean;
  archived: boolean;
  labels: string[];
  checklist_items: ChecklistItem[];
  created_at: string;
  updated_at: string;
}

const CARD_COLORS: Record<string, string> = {
  default: "#2d2e30",
  red: "#5c2b29",
  orange: "#614a19",
  yellow: "#635d19",
  green: "#1e3a1f",
  teal: "#1e3a35",
  blue: "#1a237e",
  purple: "#3b1f5e",
  pink: "#5c1f3b",
  brown: "#4b2c2c",
  grey: "#3c3f41",
};

// ── Dashboard Page ────────────────────────────────────────────────────────

function DashboardPage({ user }: { user: SessionUser }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [newNote, setNewNote] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [composing, setComposing] = useState(false);
  const [composeType, setComposeType] = useState<"note" | "list">("note");
  const [checklistDraft, setChecklistDraft] = useState<{ text: string; checked: boolean }[]>([{ text: "", checked: false }]);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "notes" | "lists" | string>("all");
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editNote, setEditNote] = useState("");
  const [editChecklist, setEditChecklist] = useState<{ text: string; checked: boolean }[]>([]);
  const [editLabels, setEditLabels] = useState<string[]>([]);
  const [editLabelInput, setEditLabelInput] = useState("");
  const [composeLabelInput, setComposeLabelInput] = useState("");
  const [composeLabels, setComposeLabels] = useState<string[]>([]);

  const canEdit = user.role === "editor" || user.role === "admin";

  const fetchItems = useCallback(async () => {
    try {
      const res = await fetch("/api/items");
      if (res.ok) {
        const data = (await res.json()) as Item[];
        setItems(data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  function resetCompose() {
    setComposing(false);
    setNewNote("");
    setNewTitle("");
    setComposeType("note");
    setChecklistDraft([{ text: "", checked: false }]);
    setComposeLabels([]);
    setComposeLabelInput("");
  }

  async function createItem() {
    const body =
      composeType === "list"
        ? {
            title: newTitle,
            item_type: "list" as const,
            checklist_items: checklistDraft
              .filter((ci) => ci.text.trim())
              .map((ci, i) => ({ text: ci.text, checked: ci.checked, position: i })),
          }
        : { title: newTitle, content: newNote, item_type: "note" as const };
    (body as Record<string, unknown>).labels = composeLabels;

    if (composeType === "note" && !newNote.trim() && !newTitle.trim()) return;
    if (composeType === "list" && !(body as { checklist_items: unknown[] }).checklist_items.length && !newTitle.trim()) return;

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
    setEditTitle(item.title);
    setEditNote(item.content ?? "");
    setEditChecklist(item.checklist_items.map((ci) => ({ text: ci.text, checked: ci.checked })));
    setEditLabels(item.labels ?? []);
    setEditLabelInput("");
  }

  async function saveEdit() {
    if (!editingItem) return;
    const body =
      editingItem.item_type === "list"
        ? {
            title: editTitle,
            checklist_items: editChecklist
              .filter((ci) => ci.text.trim())
              .map((ci, i) => ({ text: ci.text, checked: ci.checked, position: i })),
          }
        : { title: editTitle, content: editNote };
    (body as Record<string, unknown>).labels = editLabels;

    const res = await fetch(`/api/items/${editingItem.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      const updated = (await res.json()) as Item;
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
      setEditingItem(null);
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
    const res = await fetch(`/api/items/${id}`, { method: "DELETE" });
    if (res.status === 204) {
      setItems((prev) => prev.filter((i) => i.id !== id));
    }
  }

  const allLabels = Array.from(new Set(items.flatMap((i) => i.labels ?? [])));

  const filtered = items.filter((i) => {
    if (i.archived) return false;
    if (activeFilter === "notes" && i.item_type !== "note") return false;
    if (activeFilter === "lists" && i.item_type !== "list") return false;
    if (activeFilter !== "all" && activeFilter !== "notes" && activeFilter !== "lists") {
      if (!(i.labels ?? []).includes(activeFilter)) return false;
    }
    if (search) {
      const q = search.toLowerCase();
      return i.title.toLowerCase().includes(q) || (i.content ?? "").toLowerCase().includes(q);
    }
    return true;
  });
  const pinned = filtered.filter((i) => i.pinned);
  const others = filtered.filter((i) => !i.pinned);

  return (
    <>
      <Head>
        <title>Dashboard — KeepClone</title>
      </Head>

      <div className={styles.layout}>
        {/* ── Sidebar ── */}
        <aside className={styles.sidebar}>
          <div className={styles.logo}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="var(--accent)">
              <path d="M9 21c0 .55.45 1 1 1h4c.55 0 1-.45 1-1v-1H9v1zm3-19C8.14 2 5 5.14 5 9c0 2.38 1.19 4.47 3 5.74V17c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-2.26c1.81-1.27 3-3.36 3-5.74 0-3.86-3.14-7-7-7z" />
            </svg>
            <span>KeepClone</span>
          </div>
          <nav>
            <button className={`${styles.navBtn} ${activeFilter === "all" ? styles.navActive : ""}`} onClick={() => setActiveFilter("all")}>All notes</button>
            <button className={`${styles.navBtn} ${activeFilter === "notes" ? styles.navActive : ""}`} onClick={() => setActiveFilter("notes")}>Notes</button>
            <button className={`${styles.navBtn} ${activeFilter === "lists" ? styles.navActive : ""}`} onClick={() => setActiveFilter("lists")}>Lists</button>
            {allLabels.length > 0 && (
              <>
                <div className={styles.navDivider}>Labels</div>
                {allLabels.map((l) => (
                  <button key={l} className={`${styles.navBtn} ${activeFilter === l ? styles.navActive : ""}`} onClick={() => setActiveFilter(l)}>
                    <IconLabel /> {l}
                  </button>
                ))}
              </>
            )}
          </nav>
          <div className={styles.sidebarUser}>
            <span className={styles.avatar}>{user.username[0]?.toUpperCase()}</span>
            <div>
              <div style={{ fontWeight: 500 }}>{user.username}</div>
              <div style={{ color: "var(--text-secondary)", fontSize: "0.75rem" }}>{user.role}</div>
            </div>
            <a href="/auth/logout" className={styles.logout} title="Sign out"><IconLogout /></a>
          </div>
        </aside>

        {/* ── Main ── */}
        <main className={styles.main}>
          {/* Search */}
          <div className={styles.searchBar}>
            <input
              type="search"
              placeholder="Search notes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={styles.searchInput}
            />
          </div>

          {/* Filter strip (visible on mobile where sidebar nav is hidden) */}
          <div className={styles.filterStrip}>
            {(["all", "notes", "lists"] as const).map((f) => (
              <button key={f} className={`${styles.filterChip} ${activeFilter === f ? styles.filterChipActive : ""}`} onClick={() => setActiveFilter(f)}>
                {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
            {allLabels.map((l) => (
              <button key={l} className={`${styles.filterChip} ${activeFilter === l ? styles.filterChipActive : ""}`} onClick={() => setActiveFilter(l)}>
                {l}
              </button>
            ))}
          </div>

          {/* Compose */}
          {canEdit && (
            <div className={styles.compose}>
              {composing ? (
                <>
                  <input
                    className={styles.titleInput}
                    placeholder="Title"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    autoFocus
                  />
                  {/* Type toggle */}
                  <div className={styles.typeTabs}>
                    <button
                      className={composeType === "note" ? styles.typeTabActive : styles.typeTab}
                      onClick={() => setComposeType("note")}
                    >Note</button>
                    <button
                      className={composeType === "list" ? styles.typeTabActive : styles.typeTab}
                      onClick={() => setComposeType("list")}
                    >List</button>
                  </div>
                  {composeType === "note" ? (
                    <textarea
                      className={styles.contentInput}
                      placeholder="Take a note…"
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      rows={3}
                    />
                  ) : (
                    <div className={styles.checklistCompose}>
                      {checklistDraft.map((ci, i) => (
                        <div key={i} className={styles.checklistRow}>
                          <input
                            type="checkbox"
                            checked={ci.checked}
                            onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, checked: e.target.checked } : x))}
                          />
                          <input
                            className={styles.checklistInput}
                            placeholder="List item"
                            value={ci.text}
                            onChange={(e) => setChecklistDraft((d) => d.map((x, j) => j === i ? { ...x, text: e.target.value } : x))}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") { e.preventDefault(); setChecklistDraft((d) => [...d, { text: "", checked: false }]); }
                              if (e.key === "Backspace" && !ci.text && checklistDraft.length > 1) {
                                e.preventDefault();
                                setChecklistDraft((d) => d.filter((_, j) => j !== i));
                              }
                            }}
                            autoFocus={i === checklistDraft.length - 1 && i > 0}
                          />
                          {checklistDraft.length > 1 && (
                            <button className={styles.checklistRemove} onClick={() => setChecklistDraft((d) => d.filter((_, j) => j !== i))}>✕</button>
                          )}
                        </div>
                      ))}
                      <button className={styles.btnGhost} style={{ fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
                        onClick={() => setChecklistDraft((d) => [...d, { text: "", checked: false }])}>
                        + Add item
                      </button>
                    </div>
                  )}
                  <div className={styles.labelRow}>
                    {composeLabels.map((l) => (
                      <span key={l} className={styles.labelChip}>{l}<button onClick={() => setComposeLabels((p) => p.filter((x) => x !== l))}>✕</button></span>
                    ))}
                    <div className={styles.labelInputRow}>
                      <input
                        className={styles.labelInput}
                        placeholder="Add label…"
                        value={composeLabelInput}
                        onChange={(e) => setComposeLabelInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addComposeLabel(); } }}
                      />
                      {composeLabelInput.trim() && (
                        <button className={styles.labelAddBtn} onClick={addComposeLabel}>+</button>
                      )}
                    </div>
                  </div>
                  <div className={styles.composeActions}>
                    <button className={styles.btnGhost} onClick={resetCompose}>Close</button>
                    <button className={styles.btnAccent} onClick={() => void createItem()}>Save</button>
                  </div>
                </>
              ) : (
                <div className={styles.composePlaceholder}>
                  <span onClick={() => { setComposing(true); setComposeType("note"); }}>Take a note…</span>
                  <button className={styles.composeListBtn} title="New list"
                    onClick={() => { setComposing(true); setComposeType("list"); }}>
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                      <path d="M3 13h2v-2H3v2zm0 4h2v-2H3v2zm0-8h2V7H3v2zm4 4h14v-2H7v2zm0 4h14v-2H7v2zM7 7v2h14V7H7z"/>
                    </svg>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Notes grid */}
          {loading ? (
            <p style={{ color: "var(--text-secondary)", padding: "2rem 0" }}>Loading…</p>
          ) : (
            <>
              {pinned.length > 0 && (
                <section>
                  <h2 className={styles.sectionLabel}>Pinned</h2>
                  <div className={styles.grid}>
                    {pinned.map((item) => (
                      <NoteCard
                        key={item.id}
                        item={item}
                        canEdit={canEdit}
                        onPin={togglePin}
                        onDelete={deleteItem}
                        onEdit={openEdit}
                        onLabelClick={setActiveFilter}
                      />
                    ))}
                  </div>
                </section>
              )}
              {others.length > 0 && (
                <section>
                  {pinned.length > 0 && <h2 className={styles.sectionLabel}>Others</h2>}
                  <div className={styles.grid}>
                    {others.map((item) => (
                      <NoteCard
                        key={item.id}
                        item={item}
                        canEdit={canEdit}
                        onPin={togglePin}
                        onDelete={deleteItem}
                        onEdit={openEdit}
                        onLabelClick={setActiveFilter}
                      />
                    ))}
                  </div>
                </section>
              )}
              {filtered.length === 0 && (
                <div className={styles.empty}>
                  <p>No notes yet. {canEdit ? "Create one above!" : "Ask an editor to add notes."}</p>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* ── Edit modal ── */}
      {editingItem && (
        <div className={styles.modalOverlay} onClick={() => setEditingItem(null)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <input
              className={styles.titleInput}
              placeholder="Title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              autoFocus
            />
            {editingItem.item_type === "note" ? (
              <textarea
                className={styles.contentInput}
                placeholder="Note…"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                rows={5}
              />
            ) : (
              <div className={styles.checklistCompose}>
                {editChecklist.map((ci, i) => (
                  <div key={i} className={styles.checklistRow}>
                    <input
                      type="checkbox"
                      checked={ci.checked}
                      onChange={(e) => setEditChecklist((d) => d.map((x, j) => j === i ? { ...x, checked: e.target.checked } : x))}
                    />
                    <input
                      className={styles.checklistInput}
                      value={ci.text}
                      onChange={(e) => setEditChecklist((d) => d.map((x, j) => j === i ? { ...x, text: e.target.value } : x))}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") { e.preventDefault(); setEditChecklist((d) => [...d, { text: "", checked: false }]); }
                        if (e.key === "Backspace" && !ci.text && editChecklist.length > 1) {
                          e.preventDefault();
                          setEditChecklist((d) => d.filter((_, j) => j !== i));
                        }
                      }}
                    />
                    {editChecklist.length > 1 && (
                      <button className={styles.checklistRemove} onClick={() => setEditChecklist((d) => d.filter((_, j) => j !== i))}>✕</button>
                    )}
                  </div>
                ))}
                <button className={styles.btnGhost} style={{ fontSize: "0.8rem", padding: "0.25rem 0.5rem" }}
                  onClick={() => setEditChecklist((d) => [...d, { text: "", checked: false }])}>
                  + Add item
                </button>
              </div>
            )}
            <div className={styles.labelRow}>
              {editLabels.map((l) => (
                <span key={l} className={styles.labelChip}>{l}<button onClick={() => setEditLabels((p) => p.filter((x) => x !== l))}>✕</button></span>
              ))}
              <div className={styles.labelInputRow}>
                <input
                  className={styles.labelInput}
                  placeholder="Add label…"
                  value={editLabelInput}
                  onChange={(e) => setEditLabelInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addEditLabel(); } }}
                />
                {editLabelInput.trim() && (
                  <button className={styles.labelAddBtn} onClick={addEditLabel}>+</button>
                )}
              </div>
            </div>
            <div className={styles.composeActions}>
              <button className={styles.btnGhost} onClick={() => setEditingItem(null)}>Cancel</button>
              <button className={styles.btnAccent} onClick={() => void saveEdit()}>Save</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ── Icons ─────────────────────────────────────────────────────────────────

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

function IconLabel() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style={{ flexShrink: 0 }}>
      <path d="M17.63 5.84C17.27 5.33 16.67 5 16 5L5 5.01C3.9 5.01 3 5.9 3 7v10c0 1.1.9 1.99 2 1.99L16 19c.67 0 1.27-.33 1.63-.84L22 12l-4.37-6.16z"/>
    </svg>
  );
}

function IconEdit() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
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

// ── Note Card ─────────────────────────────────────────────────────────────

function NoteCard({
  item,
  canEdit,
  onPin,
  onDelete,
  onEdit,
  onLabelClick,
}: {
  item: Item;
  canEdit: boolean;
  onPin: (item: Item) => void;
  onDelete: (id: number) => void;
  onEdit: (item: Item) => void;
  onLabelClick: (label: string) => void;
}) {
  const bg = CARD_COLORS[item.color] ?? CARD_COLORS.default;

  return (
    <article className={styles.card} style={{ background: bg }}>
      {item.title && <h3 className={styles.cardTitle}>{item.title}</h3>}
      {item.content && <p className={styles.cardContent}>{item.content}</p>}
      {item.item_type === "list" && item.checklist_items.length > 0 && (
        <ul className={styles.checklist}>
          {item.checklist_items.map((ci, i) => (
            <li key={i} className={ci.checked ? styles.checked : ""}>
              {ci.text}
            </li>
          ))}
        </ul>
      )}
      {item.labels?.length > 0 && (
        <div className={styles.cardLabelRow}>
          {item.labels.map((l) => (
            <span key={l} className={`${styles.labelChip} ${styles.labelChipClickable}`} onClick={(e) => { e.stopPropagation(); onLabelClick(l); }}>{l}</span>
          ))}
        </div>
      )}
      {canEdit && (
        <div className={styles.cardActions}>
          <button
            className={styles.iconBtn}
            title="Edit"
            onClick={(e) => { e.stopPropagation(); onEdit(item); }}
          >
            <IconEdit />
          </button>
          <button
            className={`${styles.iconBtn} ${item.pinned ? styles.iconBtnActive : ""}`}
            title={item.pinned ? "Unpin" : "Pin"}
            onClick={(e) => { e.stopPropagation(); onPin(item); }}
          >
            <IconPin active={item.pinned} />
          </button>
          <button
            className={styles.iconBtn}
            title="Delete"
            onClick={(e) => { e.stopPropagation(); onDelete(item.id); }}
          >
            <IconTrash />
          </button>
        </div>
      )}
    </article>
  );
}

export default withAuth(DashboardPage);
