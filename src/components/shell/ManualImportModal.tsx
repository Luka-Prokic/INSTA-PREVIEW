"use client";

import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Highlight, ImageRef, ManualOverrides } from "@/features/import/types";
import { putBlob } from "@/features/planner/persistence";
import { useWorkspace } from "@/features/planner/store";
import { SharedImage } from "@/features/preview/SharedImage";
import { useForwardWheelScroll } from "@/hooks/useForwardWheelScroll";
import { useIsCompact } from "@/hooks/useIsCompact";
import { usePresence } from "@/hooks/usePresence";
import styles from "./AddMediaModal.module.css";
import { BottomSheet } from "./BottomSheet";
import sheetStyles from "./BottomSheet.module.css";
import editStyles from "./ManualImportModal.module.css";
import motion from "./ModalMotion.module.css";
import shell from "./Shell.module.css";

function FileUpload({
  label,
  file,
  onPick,
  inputRef,
}: {
  label: string;
  file: File | null;
  onPick: (file: File | null) => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  const [drop, setDrop] = useState(false);

  return (
    <div className={`${shell.field} ${styles.mediaField}`}>
      <span>{label}</span>
      {file ?
        <div className={styles.selected}>
          <div className={styles.meta}>
            <p className={styles.fileName}>{file.name}</p>
            <div className={styles.actions}>
              <button type="button" className={styles.linkBtn} onClick={() => inputRef.current?.click()}>
                Replace
              </button>
              <button type="button" className={styles.linkBtn} onClick={() => onPick(null)}>
                Remove
              </button>
            </div>
          </div>
        </div>
      : <button
          type="button"
          className={styles.upload}
          data-drop={drop || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDrop(true);
          }}
          onDragLeave={() => setDrop(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDrop(false);
            onPick(event.dataTransfer.files?.[0] ?? null);
          }}
        >
          <span className={styles.uploadLabel}>Upload image</span>
          <span className={styles.uploadHint}>Drop a file here, or choose one</span>
        </button>
      }
      <input
        ref={inputRef}
        className={styles.file}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          onPick(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function seedHighlights(manual: ManualOverrides, imported: Highlight[] | undefined): Highlight[] {
  if (manual.highlights) return manual.highlights.map((h) => ({ ...h }));
  return (imported ?? []).map((h) => ({ ...h }));
}

function SortableHighlightRow({
  highlight,
  onReplaceCover,
  onTitleChange,
  onRemove,
}: {
  highlight: Highlight;
  onReplaceCover: (id: string, file: File) => void;
  onTitleChange: (id: string, title: string) => void;
  onRemove: (id: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: highlight.id,
  });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.72 : 1,
    zIndex: isDragging ? 2 : undefined,
  };

  return (
    <li ref={setNodeRef} style={style} className={editStyles.highlightRow} data-dragging={isDragging || undefined}>
      <button
        type="button"
        className={editStyles.highlightHandle}
        aria-label={`Reorder ${highlight.title || "highlight"}`}
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <button
        type="button"
        className={editStyles.highlightCoverBtn}
        aria-label="Replace cover"
        onClick={() => inputRef.current?.click()}
      >
        <SharedImage image={highlight.cover} alt="" className={editStyles.highlightCover} />
        <span className={editStyles.highlightEditLabel} aria-hidden>
          Edit
        </span>
      </button>
      <input
        ref={inputRef}
        className={styles.file}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onReplaceCover(highlight.id, file);
          e.target.value = "";
        }}
      />
      <input
        className={editStyles.highlightTitle}
        value={highlight.title}
        onChange={(e) => onTitleChange(highlight.id, e.target.value)}
        aria-label="Highlight name"
      />
      <button type="button" className={styles.linkBtn} onClick={() => onRemove(highlight.id)}>
        Remove
      </button>
    </li>
  );
}

export function ManualImportModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { manual, setManual, snapshot } = useWorkspace();
  const compact = useIsCompact();
  const presence = usePresence(open && !compact);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onWheel = useForwardWheelScroll(scrollRef);
  const avatarRef = useRef<HTMLInputElement>(null);
  const highlightRef = useRef<HTMLInputElement>(null);
  const pendingCovers = useRef<Map<string, File>>(new Map());
  const objectUrls = useRef<Set<string>>(new Set());
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [website, setWebsite] = useState("");
  const [category, setCategory] = useState("");
  const [verified, setVerified] = useState(false);
  const [hasStory, setHasStory] = useState(false);
  const [posts, setPosts] = useState("");
  const [followers, setFollowers] = useState("");
  const [following, setFollowing] = useState("");
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [highlightTitle, setHighlightTitle] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [highlightFile, setHighlightFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  const revokeSessionUrls = () => {
    for (const url of objectUrls.current) URL.revokeObjectURL(url);
    objectUrls.current.clear();
    pendingCovers.current.clear();
  };

  useEffect(() => {
    if (!open) return;
    revokeSessionUrls();
    const f = snapshot?.fields;
    const count = (manualVal: number | undefined, field: { value?: number } | undefined) =>
      manualVal !== undefined ? String(manualVal) : field?.value !== undefined ? String(field.value) : "";

    setDisplayName(manual.displayName ?? f?.displayName.value ?? "");
    setBio(manual.bio ?? f?.bio.value ?? "");
    setWebsite(manual.website ?? f?.website.value ?? "");
    setCategory(manual.category ?? f?.category.value ?? "");
    setVerified(manual.verified ?? f?.verified.value ?? false);
    setHasStory(manual.hasStory ?? snapshot?.hasStory ?? false);
    setPosts(count(manual.posts, f?.posts));
    setFollowers(count(manual.followers, f?.followers));
    setFollowing(count(manual.following, f?.following));
    setHighlights(seedHighlights(manual, f?.highlights.value));
    setHighlightTitle("");
    setAvatarFile(null);
    setHighlightFile(null);
    setDraftError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset only when dialog opens
  }, [open]);

  useEffect(() => {
    if (compact || !presence.mounted) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !presence.closing) onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [compact, presence.mounted, presence.closing, onOpenChange]);

  useEffect(() => {
    if (open) return;
    revokeSessionUrls();
  }, [open]);

  const updateHighlightTitle = (id: string, title: string) => {
    setHighlights((list) => list.map((h) => (h.id === id ? { ...h, title } : h)));
  };

  const removeHighlight = (id: string) => {
    setHighlights((list) => {
      const doomed = list.find((h) => h.id === id);
      if (doomed?.cover.kind === "remote" && objectUrls.current.has(doomed.cover.url)) {
        URL.revokeObjectURL(doomed.cover.url);
        objectUrls.current.delete(doomed.cover.url);
      }
      pendingCovers.current.delete(id);
      return list.filter((h) => h.id !== id);
    });
  };

  const replaceHighlightCover = (id: string, file: File) => {
    const url = URL.createObjectURL(file);
    objectUrls.current.add(url);
    pendingCovers.current.set(id, file);
    setHighlights((list) =>
      list.map((h) => {
        if (h.id !== id) return h;
        if (h.cover.kind === "remote" && objectUrls.current.has(h.cover.url)) {
          URL.revokeObjectURL(h.cover.url);
          objectUrls.current.delete(h.cover.url);
        }
        return { ...h, cover: { kind: "remote", url } satisfies ImageRef };
      }),
    );
  };

  const addHighlight = () => {
    const title = highlightTitle.trim();
    if (!title) {
      setDraftError("Name the highlight first.");
      return;
    }
    if (!highlightFile) {
      setDraftError("Add a cover image.");
      return;
    }
    const id = `hl-${crypto.randomUUID()}`;
    const url = URL.createObjectURL(highlightFile);
    objectUrls.current.add(url);
    pendingCovers.current.set(id, highlightFile);
    setHighlights((list) => [
      ...list,
      { id, title, cover: { kind: "remote", url } satisfies ImageRef },
    ]);
    setHighlightTitle("");
    setHighlightFile(null);
    setDraftError(null);
  };

  const onHighlightDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setHighlights((list) => {
      const oldIndex = list.findIndex((h) => h.id === active.id);
      const newIndex = list.findIndex((h) => h.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return list;
      return arrayMove(list, oldIndex, newIndex);
    });
  };

  const save = async () => {
    setBusy(true);
    setDraftError(null);
    try {
      // Flush an unfinished draft row if both fields are filled.
      let list = highlights;
      if (highlightFile && highlightTitle.trim()) {
        const id = `hl-${crypto.randomUUID()}`;
        const url = URL.createObjectURL(highlightFile);
        objectUrls.current.add(url);
        pendingCovers.current.set(id, highlightFile);
        list = [...list, { id, title: highlightTitle.trim(), cover: { kind: "remote", url } }];
      }

      const patch: ManualOverrides = { ...manual };
      if (displayName.trim()) patch.displayName = displayName.trim();
      if (bio.trim()) patch.bio = bio.trim();
      if (website.trim()) patch.website = website.trim();
      if (category.trim()) patch.category = category.trim();
      patch.verified = verified;
      patch.hasStory = hasStory;
      if (posts.trim()) patch.posts = Number(posts.replace(/,/g, ""));
      if (followers.trim()) patch.followers = Number(followers.replace(/,/g, ""));
      if (following.trim()) patch.following = Number(following.replace(/,/g, ""));

      if (avatarFile) {
        const key = await putBlob(`manual-avatar-${Date.now()}`, avatarFile);
        patch.avatar = { kind: "blob", key };
      }

      const nextHighlights: Highlight[] = [];
      for (const h of list) {
        const pending = pendingCovers.current.get(h.id);
        if (pending) {
          const key = await putBlob(`manual-hl-${h.id}`, pending);
          if (h.cover.kind === "remote" && objectUrls.current.has(h.cover.url)) {
            URL.revokeObjectURL(h.cover.url);
            objectUrls.current.delete(h.cover.url);
          }
          pendingCovers.current.delete(h.id);
          nextHighlights.push({
            id: h.id,
            title: h.title.trim() || h.title,
            cover: { kind: "blob", key },
          });
        } else {
          nextHighlights.push({
            ...h,
            title: h.title.trim() || h.title,
          });
        }
      }

      patch.highlights = nextHighlights;
      setManual(patch);
      onOpenChange(false);
    } finally {
      setBusy(false);
    }
  };

  const canAddDraft = Boolean(highlightTitle.trim() && highlightFile);

  const cancelBtn = (
    <button type="button" className={shell.modalSecondary} onClick={() => onOpenChange(false)}>
      Cancel
    </button>
  );
  const saveBtn = (
    <button type="button" className={shell.modalPrimary} onClick={() => void save()} disabled={busy}>
      {busy ? "Saving…" : "Save"}
    </button>
  );

  const body = (
    <div className={shell.modalBody}>
      <section className={shell.modalSection}>
        <p className={shell.modalSectionTitle}>Profile</p>
        <div className={shell.modalRow}>
          <label className={shell.field}>
            Display name
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </label>
          <label className={shell.field}>
            Category
            <input value={category} onChange={(e) => setCategory(e.target.value)} />
          </label>
        </div>
        <label className={shell.field}>
          Bio
          <input value={bio} onChange={(e) => setBio(e.target.value)} />
        </label>
        <label className={shell.field}>
          Website
          <input value={website} onChange={(e) => setWebsite(e.target.value)} />
        </label>
        <div className={shell.modalSwitchRow}>
          Verified badge
          <button
            type="button"
            className={shell.switch}
            data-on={verified || undefined}
            aria-pressed={verified}
            onClick={() => setVerified((v) => !v)}
          />
        </div>
      </section>

      <section className={shell.modalSection}>
        <p className={shell.modalSectionTitle}>Counts</p>
        <div className={shell.modalRow}>
          <label className={shell.field}>
            Posts
            <input value={posts} onChange={(e) => setPosts(e.target.value)} inputMode="numeric" />
          </label>
          <label className={shell.field}>
            Followers
            <input value={followers} onChange={(e) => setFollowers(e.target.value)} inputMode="numeric" />
          </label>
          <label className={shell.field}>
            Following
            <input value={following} onChange={(e) => setFollowing(e.target.value)} inputMode="numeric" />
          </label>
        </div>
      </section>

      <section className={shell.modalSection}>
        <p className={shell.modalSectionTitle}>Photo</p>
        <FileUpload label="Profile photo" file={avatarFile} onPick={setAvatarFile} inputRef={avatarRef} />
        <div className={shell.modalSwitchRow}>
          Story ring
          <button
            type="button"
            className={shell.switch}
            data-on={hasStory || undefined}
            aria-pressed={hasStory}
            onClick={() => setHasStory((v) => !v)}
          />
        </div>
      </section>

      <section className={shell.modalSection}>
        <p className={shell.modalSectionTitle}>Highlights</p>
        {highlights.length ?
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onHighlightDragEnd}>
            <SortableContext items={highlights.map((h) => h.id)} strategy={verticalListSortingStrategy}>
              <ul className={editStyles.highlightList} aria-label="Highlight order">
                {highlights.map((h) => (
                  <SortableHighlightRow
                    key={h.id}
                    highlight={h}
                    onReplaceCover={replaceHighlightCover}
                    onTitleChange={updateHighlightTitle}
                    onRemove={removeHighlight}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        : <p className={editStyles.highlightEmpty}>No highlights yet - add as many as you need below.</p>
        }

        <div className={editStyles.highlightDraft}>
          <p className={editStyles.highlightDraftTitle}>New highlight</p>
          <label className={shell.field}>
            Name
            <input
              value={highlightTitle}
              onChange={(e) => {
                setHighlightTitle(e.target.value);
                if (draftError) setDraftError(null);
              }}
              placeholder="New highlight"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addHighlight();
                }
              }}
            />
          </label>
          <FileUpload
            label="Cover"
            file={highlightFile}
            onPick={(file) => {
              setHighlightFile(file);
              if (draftError) setDraftError(null);
            }}
            inputRef={highlightRef}
          />
          {draftError ?
            <p className={shell.modalError} role="alert">
              {draftError}
            </p>
          : null}
          <button
            type="button"
            className={shell.modalSecondary}
            disabled={!canAddDraft || busy}
            onClick={addHighlight}
          >
            Add to list
          </button>
        </div>
      </section>
    </div>
  );

  if (compact) {
    return (
      <BottomSheet
        open={open}
        onClose={() => onOpenChange(false)}
        size="fullscreen"
        header={
          <div className={sheetStyles.headerBar}>
            <div className={sheetStyles.headerBarStart}>{cancelBtn}</div>
            <h2 className={sheetStyles.headerTitleCenter} id="manual-title">
              Edit profile
            </h2>
            <div className={sheetStyles.headerBarEnd}>{saveBtn}</div>
          </div>
        }
      >
        {body}
      </BottomSheet>
    );
  }

  if (!presence.mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`${shell.modalBackdrop} ${presence.closing ? motion.backdropClosing : motion.backdrop}`}
      role="presentation"
      onWheel={onWheel}
      onClick={() => {
        if (!presence.closing) onOpenChange(false);
      }}
    >
      <div
        className={`${shell.modalCard} ${shell.modalCardWide} ${presence.closing ? motion.dialogClosing : motion.dialog}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="manual-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className={shell.modalHeader}>
          <h2 id="manual-title">Edit profile</h2>
          <div className={shell.modalHeaderActions}>
            {cancelBtn}
            {saveBtn}
          </div>
        </header>

        <div ref={scrollRef} className={shell.modalPad} data-modal-scroll data-scroll>
          {body}
        </div>
      </div>
    </div>,
    document.body,
  );
}
