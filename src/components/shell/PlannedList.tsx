"use client";

import {
  DndContext,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { IonIcon } from "@/lib/caka-admin";
import { SharedImage } from "@/features/preview/SharedImage";
import { mergeGrid } from "@/features/planner/mergeGrid";
import type { GridItem, PlannedKind } from "@/features/planner/types";
import { useWorkspace } from "@/features/planner/store";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useIsCompact } from "@/hooks/useIsCompact";
import { AddPostIcon, RemoveIcon, TrashIcon } from "./PlanIcons";
import { BottomSheet } from "./BottomSheet";
import { PopupMenu, popupMenuStyles as pop, type PopupAnchor } from "./PopupMenu";
import sideStyles from "./AppSidebar.module.css";
import styles from "./PlannedList.module.css";
import shell from "./Shell.module.css";

const RAIL_TRASH_ID = "__rail-trash__";

const railCollision: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const trash = hits.find((hit) => hit.id === RAIL_TRASH_ID);
  if (trash) return [trash];
  return closestCenter(args).filter((hit) => hit.id !== RAIL_TRASH_ID);
};

const KIND_OPTIONS: { value: PlannedKind; label: string }[] = [
  { value: "image", label: "Post" },
  { value: "carousel", label: "Carousel" },
  { value: "reel", label: "Reel" },
];

function kindLabel(kind: GridItem["kind"]) {
  if (kind === "reel") return "Reel";
  if (kind === "carousel") return "Carousel";
  if (kind === "video") return "Video";
  return "Post";
}

function toPlannedKind(kind: GridItem["kind"]): PlannedKind {
  if (kind === "carousel" || kind === "reel") return kind;
  return "image";
}

type MenuState = {
  id: string;
  anchor: PopupAnchor;
};

function statusLabel(item: GridItem) {
  if (item.source === "planned") return "Planned";
  if (item.pinned) return "Pinned";
  return "Published";
}

function SortableRow({
  item,
  menuOpen,
  onOpenMenu,
}: {
  item: GridItem;
  menuOpen: boolean;
  onOpenMenu: (id: string, rect: DOMRect) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const type = kindLabel(item.kind);
  const status = statusLabel(item);
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.7 : 1,
    zIndex: isDragging ? 2 : undefined,
  };

  const onClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (isDragging) return;
    onOpenMenu(item.id, event.currentTarget.getBoundingClientRect());
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={styles.itemWrap}
      data-dragging={isDragging || undefined}
      {...attributes}
      {...listeners}
      onClick={onClick}
    >
      <div
        className={styles.item}
        data-active={menuOpen || undefined}
        data-planned={item.source === "planned" || undefined}
        role="button"
        tabIndex={-1}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-label={`${type}, ${status}, options`}
      >
        <SharedImage image={item.image} alt="" className={styles.thumb} />
        <div className={styles.meta}>
          <span className={styles.name}>{type}</span>
          <span className={styles.status} data-planned={item.source === "planned" || undefined}>
            {status}
          </span>
        </div>
        <IonIcon name="ellipsis-horizontal-outline" />
      </div>
    </li>
  );
}

function SortableRailTile({ item }: { item: GridItem }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const style = {
    transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
    transition,
    opacity: isDragging ? 0.85 : 1,
    zIndex: isDragging ? 2 : undefined,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={styles.railItem}
      data-dragging={isDragging || undefined}
      {...attributes}
      {...listeners}
    >
      <SharedImage image={item.image} alt="" className={styles.railThumb} />
      {item.pinned ?
        <span className={styles.railPin} aria-hidden />
      : item.kind === "reel" || item.kind === "video" ?
        <span className={styles.railBadge} aria-hidden />
      : item.kind === "carousel" ?
        <span className={styles.railLayers} aria-hidden />
      : null}
    </li>
  );
}

/** Add square ↔ trash while dragging ↔ X after drop (confirm remove). */
function RailAddTrash({
  onAdd,
  dragging,
  pendingId,
  onConfirmRemove,
  onClearPending,
}: {
  onAdd: () => void;
  dragging: boolean;
  pendingId: string | null;
  onConfirmRemove: () => void;
  onClearPending: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: RAIL_TRASH_ID });
  const mode = pendingId ? "confirm" : dragging ? "trash" : "add";

  useEffect(() => {
    if (!pendingId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClearPending();
    };
    window.addEventListener("keydown", onKey);
    const timer = window.setTimeout(onClearPending, 4000);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
    };
  }, [pendingId, onClearPending]);

  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`${sideStyles.railIcon} ${sideStyles.railAdd}`}
      data-mode={mode}
      data-over={(dragging && isOver) || undefined}
      aria-label={
        mode === "confirm" ? "Confirm remove" : mode === "trash" ? "Drop to remove" : "Add content"
      }
      onClick={() => {
        if (mode === "confirm") {
          onConfirmRemove();
          return;
        }
        if (mode === "trash") return;
        onAdd();
      }}
    >
      <span key={mode} className={`${shell.swap} ${sideStyles.railSwap}`}>
        {mode === "confirm" ?
          <RemoveIcon />
        : mode === "trash" ?
          <TrashIcon />
        : <AddPostIcon />}
      </span>
    </button>
  );
}

function ItemOptionsBody({
  item,
  onClose,
}: {
  item: GridItem;
  onClose: () => void;
}) {
  const { setItemKind, setItemPinned, removeGridItem } = useWorkspace();
  const kind = toPlannedKind(item.kind);

  return (
    <>
      <p className={pop.sectionTitle}>Type</p>
      {KIND_OPTIONS.map((option) => {
        const selected = kind === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="menuitemradio"
            aria-checked={selected}
            className={pop.item}
            data-active={selected || undefined}
            onClick={() => {
              setItemKind(item.id, option.value);
              onClose();
            }}
          >
            <span>{option.label}</span>
            {selected ? <IonIcon name="checkmark-outline" /> : null}
          </button>
        );
      })}
      <div className={pop.sep} role="separator" />
      <button
        type="button"
        role="menuitem"
        className={pop.item}
        onClick={() => {
          setItemPinned(item.id, !item.pinned);
          onClose();
        }}
      >
        <span>{item.pinned ? "Unpin" : "Pin"}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        className={`${pop.item} ${pop.itemDanger}`}
        onClick={() => {
          void removeGridItem(item.id);
          onClose();
        }}
      >
        <span>Remove</span>
      </button>
    </>
  );
}

function ItemOptionsMenu({
  item,
  open,
  anchor,
  onClose,
}: {
  item: GridItem;
  open: boolean;
  anchor: PopupAnchor | null;
  onClose: () => void;
}) {
  const compact = useIsCompact();

  if (compact) {
    return (
      <BottomSheet open={open} onClose={onClose} title="Post options">
        <ItemOptionsBody item={item} onClose={onClose} />
      </BottomSheet>
    );
  }

  return (
    <PopupMenu open={open} onClose={onClose} anchor={anchor} ariaLabel="Post options">
      <ItemOptionsBody item={item} onClose={onClose} />
    </PopupMenu>
  );
}

/** Sidebar Content list - full DnD; order drives the preview grid. */
export function PlannedList({
  variant = "list",
  onAdd,
}: {
  variant?: "list" | "rail";
  /** Rail only - add picker when the square isn’t in trash/confirm mode. */
  onAdd?: () => void;
}) {
  const { planned, snapshot, gridOrder, reorderGrid, removeGridItem } = useWorkspace();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const items = mergeGrid(snapshot?.fields.media.value, planned, "posts", gridOrder);
  const [menu, setMenu] = useState<MenuState | null>(null);
  /** Kept after close so BottomSheet / PopupMenu can finish their exit animation. */
  const [menuItem, setMenuItem] = useState<GridItem | null>(null);
  const [railDragging, setRailDragging] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const skipClick = useRef(false);

  useEffect(() => {
    if (!menu) return;
    const item = items.find((i) => i.id === menu.id);
    if (item) setMenuItem(item);
  }, [menu, items]);

  const closeMenu = useCallback(() => setMenu(null), []);
  const clearPending = useCallback(() => setPendingDeleteId(null), []);

  const confirmPending = useCallback(() => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    void removeGridItem(id);
  }, [pendingDeleteId, removeGridItem]);

  useEffect(() => {
    if (pendingDeleteId && !items.some((i) => i.id === pendingDeleteId)) {
      setPendingDeleteId(null);
    }
  }, [items, pendingDeleteId]);

  const openMenu = useCallback((id: string, rect: DOMRect) => {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    const pad = 12;
    const gap = 6;
    const top = Math.min(rect.bottom + gap, window.innerHeight - pad - 120);
    const left = Math.min(rect.left, window.innerWidth - pad - 200);
    setMenu({
      id,
      anchor: { top: Math.max(pad, top), left: Math.max(pad, left) },
    });
  }, []);

  if (items.length === 0) {
    if (variant === "rail") return null;
    return <p className={shell.muted}>No content yet. Connect a profile or add a post.</p>;
  }

  const onDragStart = (_event: DragStartEvent) => {
    skipClick.current = true;
    setMenu(null);
    if (variant === "rail") {
      setPendingDeleteId(null);
      setRailDragging(true);
    }
  };

  const onDragEnd = (event: DragEndEvent) => {
    skipClick.current = true;
    window.setTimeout(() => {
      skipClick.current = false;
    }, 0);
    setRailDragging(false);

    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    if (variant === "rail" && overId === RAIL_TRASH_ID) {
      setPendingDeleteId(activeId);
      return;
    }

    if (active.id === over.id) return;
    const activeItem = items.find((i) => i.id === activeId);
    const overItem = items.find((i) => i.id === overId);
    if (!activeItem || !overItem) return;
    if (Boolean(activeItem.pinned) !== Boolean(overItem.pinned)) return;

    const pinnedIds = items.filter((i) => i.pinned).map((i) => i.id);
    const restIds = items.filter((i) => !i.pinned).map((i) => i.id);
    if (activeItem.pinned) {
      const oldIndex = pinnedIds.indexOf(activeId);
      const newIndex = pinnedIds.indexOf(overId);
      if (oldIndex < 0 || newIndex < 0) return;
      reorderGrid([...arrayMove(pinnedIds, oldIndex, newIndex), ...restIds]);
      return;
    }
    const oldIndex = restIds.indexOf(activeId);
    const newIndex = restIds.indexOf(overId);
    if (oldIndex < 0 || newIndex < 0) return;
    reorderGrid([...pinnedIds, ...arrayMove(restIds, oldIndex, newIndex)]);
  };

  const onDragCancel = () => {
    skipClick.current = true;
    window.setTimeout(() => {
      skipClick.current = false;
    }, 0);
    setRailDragging(false);
  };

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={variant === "rail" ? railCollision : closestCenter}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          {variant === "rail" ?
            <div className={styles.railColumn}>
              {onAdd ?
                <RailAddTrash
                  onAdd={onAdd}
                  dragging={railDragging}
                  pendingId={pendingDeleteId}
                  onConfirmRemove={confirmPending}
                  onClearPending={clearPending}
                />
              : null}
              <ul className={styles.railList} aria-label="Content order">
                {items.map((item) => (
                  <SortableRailTile key={item.id} item={item} />
                ))}
              </ul>
            </div>
          : <ul className={styles.list} aria-label="Content order">
              {items.map((item) => (
                <SortableRow
                  key={item.id}
                  item={item}
                  menuOpen={menu?.id === item.id}
                  onOpenMenu={openMenu}
                />
              ))}
            </ul>
          }
        </SortableContext>
      </DndContext>

      {menuItem ?
        <ItemOptionsMenu
          item={menuItem}
          open={menu != null}
          anchor={menu?.anchor ?? null}
          onClose={closeMenu}
        />
      : null}
    </>
  );
}
