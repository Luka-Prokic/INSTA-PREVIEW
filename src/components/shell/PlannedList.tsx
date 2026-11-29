"use client";

import {
  DndContext,
  MouseSensor,
  TouchSensor,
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
  type PointerEvent as ReactPointerEvent,
} from "react";
import { flushSync } from "react-dom";
import { useIsCompact } from "@/hooks/useIsCompact";
import { AddPostIcon, RemoveIcon, TrashIcon } from "./PlanIcons";
import { BottomSheet } from "./BottomSheet";
import { PopupMenu, popupMenuStyles as pop, type PopupAnchor } from "./PopupMenu";
import sideStyles from "./AppSidebar.module.css";
import styles from "./PlannedList.module.css";
import shell from "./Shell.module.css";

const RAIL_TRASH_ID = "__rail-trash__";
/** Must match TouchSensor activationConstraint.delay. */
const LONG_PRESS_MS = 320;
const LONG_PRESS_TOLERANCE = 8;

/** Arm reorder jiggle when hold completes — before any drag movement. */
function useLongPressArm(
  id: string,
  onArm: (id: string) => void,
  onCancel: (id: string) => void,
) {
  const timerRef = useRef(0);
  const originRef = useRef<{ x: number; y: number } | null>(null);
  const armedRef = useRef(false);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      armedRef.current = false;
      originRef.current = { x: event.clientX, y: event.clientY };
      if (timerRef.current) window.clearTimeout(timerRef.current);

      const teardown = () => {
        if (timerRef.current) {
          window.clearTimeout(timerRef.current);
          timerRef.current = 0;
        }
        originRef.current = null;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        const wasArmed = armedRef.current;
        armedRef.current = false;
        // After arm, movement belongs to DnD — cancel on release only if drag never started.
        if (wasArmed) onCancel(id);
      };

      timerRef.current = window.setTimeout(() => {
        timerRef.current = 0;
        armedRef.current = true;
        onArm(id);
      }, LONG_PRESS_MS);

      const onMove = (ev: PointerEvent) => {
        if (armedRef.current) return;
        const origin = originRef.current;
        if (!origin) return;
        if (Math.hypot(ev.clientX - origin.x, ev.clientY - origin.y) > LONG_PRESS_TOLERANCE) {
          teardown();
        }
      };

      const onUp = () => teardown();

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    [id, onArm, onCancel],
  );

  return { onPointerDown };
}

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
  armed,
  onOpenMenu,
  onLongPressArm,
  onLongPressCancel,
}: {
  item: GridItem;
  menuOpen: boolean;
  armed: boolean;
  onOpenMenu: (id: string, rect: DOMRect) => void;
  onLongPressArm: (id: string) => void;
  onLongPressCancel: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const { onPointerDown: onLongPressDown } = useLongPressArm(
    item.id,
    onLongPressArm,
    onLongPressCancel,
  );
  const type = kindLabel(item.kind);
  const status = statusLabel(item);
  const lifted = isDragging || armed;
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.7 : 1,
    zIndex: lifted ? 2 : undefined,
  };

  const onClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (isDragging || armed) return;
    onOpenMenu(item.id, event.currentTarget.getBoundingClientRect());
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={styles.itemWrap}
      data-dragging={lifted || undefined}
      {...attributes}
      {...listeners}
      onPointerDown={(event) => {
        onLongPressDown(event);
        listeners?.onPointerDown?.(event as never);
      }}
      onClick={onClick}
    >
      <div className={styles.jiggleTilt}>
        <div className={styles.jiggleX}>
          <div className={styles.jiggleY}>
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
          </div>
        </div>
      </div>
    </li>
  );
}

function SortableRailTile({
  item,
  armed,
  onLongPressArm,
  onLongPressCancel,
}: {
  item: GridItem;
  armed: boolean;
  onLongPressArm: (id: string) => void;
  onLongPressCancel: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });
  const { onPointerDown: onLongPressDown } = useLongPressArm(
    item.id,
    onLongPressArm,
    onLongPressCancel,
  );
  const lifted = isDragging || armed;
  const style = {
    transform: transform ? `translate3d(0, ${transform.y}px, 0)` : undefined,
    transition,
    opacity: isDragging ? 0.85 : 1,
    zIndex: lifted ? 2 : undefined,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={styles.railItem}
      data-dragging={lifted || undefined}
      {...attributes}
      {...listeners}
      onPointerDown={(event) => {
        onLongPressDown(event);
        listeners?.onPointerDown?.(event as never);
      }}
    >
      <div className={styles.jiggleTilt}>
        <div className={styles.jiggleX}>
          <div className={styles.jiggleY}>
            <SharedImage image={item.image} alt="" className={styles.railThumb} />
            {item.pinned ?
              <span className={styles.railPin} aria-hidden />
            : item.kind === "reel" || item.kind === "video" ?
              <span className={styles.railBadge} aria-hidden />
            : item.kind === "carousel" ?
              <span className={styles.railLayers} aria-hidden />
            : null}
          </div>
        </div>
      </div>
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
  // Mouse: short drag distance. Touch: long-press so vertical scroll still works.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: LONG_PRESS_MS, tolerance: LONG_PRESS_TOLERANCE },
    }),
  );
  const items = mergeGrid(snapshot?.fields.media.value, planned, "posts", gridOrder);
  const [menu, setMenu] = useState<MenuState | null>(null);
  /** Kept after close so BottomSheet / PopupMenu can finish their exit animation. */
  const [menuItem, setMenuItem] = useState<GridItem | null>(null);
  /** Reorder jiggle — armed on long-press, kept through drag. */
  const [jiggle, setJiggle] = useState(false);
  const [armedId, setArmedId] = useState<string | null>(null);
  const dragActiveRef = useRef(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const skipClick = useRef(false);

  const armLongPress = useCallback((id: string) => {
    flushSync(() => {
      setJiggle(true);
      setArmedId(id);
    });
    try {
      navigator.vibrate?.(12);
    } catch {
      // ignore
    }
  }, []);

  const cancelLongPress = useCallback((id: string) => {
    // Let onDragStart win if activation lands in the same frame as pointerup.
    window.requestAnimationFrame(() => {
      if (dragActiveRef.current) return;
      setJiggle(false);
      setArmedId((cur) => (cur === id ? null : cur));
    });
  }, []);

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

  const onDragStart = (event: DragStartEvent) => {
    skipClick.current = true;
    setMenu(null);
    dragActiveRef.current = true;
    flushSync(() => {
      setJiggle(true);
      setArmedId(String(event.active.id));
      if (variant === "rail") setPendingDeleteId(null);
    });
  };

  const onDragEnd = (event: DragEndEvent) => {
    // Touch synthesizes a click after drag ends - hold the guard briefly.
    skipClick.current = true;
    window.setTimeout(() => {
      skipClick.current = false;
    }, 400);
    dragActiveRef.current = false;
    setJiggle(false);
    setArmedId(null);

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
    }, 400);
    dragActiveRef.current = false;
    setJiggle(false);
    setArmedId(null);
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
                  dragging={jiggle}
                  pendingId={pendingDeleteId}
                  onConfirmRemove={confirmPending}
                  onClearPending={clearPending}
                />
              : null}
              <ul
                className={styles.railList}
                aria-label="Content order"
                data-jiggle={jiggle || undefined}
              >
                {items.map((item) => (
                  <SortableRailTile
                    key={item.id}
                    item={item}
                    armed={armedId === item.id}
                    onLongPressArm={armLongPress}
                    onLongPressCancel={cancelLongPress}
                  />
                ))}
              </ul>
            </div>
          : <ul
              className={styles.list}
              aria-label="Content order"
              data-jiggle={jiggle || undefined}
            >
              {items.map((item) => (
                <SortableRow
                  key={item.id}
                  item={item}
                  menuOpen={menu?.id === item.id}
                  armed={armedId === item.id}
                  onOpenMenu={openMenu}
                  onLongPressArm={armLongPress}
                  onLongPressCancel={cancelLongPress}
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
