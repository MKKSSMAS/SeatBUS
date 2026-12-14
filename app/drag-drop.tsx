"use client";
import {
  DndContext,
  DragEndEvent,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  DragOverlay,
  closestCenter,
} from "@dnd-kit/core";
import { useState } from "react";
export function DragBoard({
  children,
  onDrop,
}: {
  children: React.ReactNode;
  onDrop: (source: string, target: string) => void;
}) {
  const [active, setActive] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 6 },
    }),
    useSensor(KeyboardSensor),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={() => setActive(true)}
      onDragCancel={() => setActive(false)}
      onDragEnd={(e: DragEndEvent) => {
        setActive(false);
        if (e.over) onDrop(String(e.active.id), String(e.over.id));
      }}
    >
      {children}
      <DragOverlay>
        {active ? (
          <div className="drag-overlay">↔ Pindahkan peserta</div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
export function DragTile({
  id,
  target,
  enabled = true,
  children,
  className = "",
}: {
  id: string;
  target: string;
  enabled?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const drag = useDraggable({ id, disabled: !enabled });
  const drop = useDroppable({ id: target });
  return (
    <div
      ref={drop.setNodeRef}
      className={`drag-tile ${className} ${drop.isOver ? "drop-hover" : ""}`}
    >
      <div
        ref={drag.setNodeRef}
        {...drag.listeners}
        {...drag.attributes}
        tabIndex={enabled ? 0 : -1}
        aria-label={
          enabled
            ? "Geser peserta. Tekan spasi untuk mulai, panah untuk memilih, spasi untuk melepas."
            : undefined
        }
        style={{ opacity: drag.isDragging ? 0.35 : 1 }}
      >
        {children}
      </div>
    </div>
  );
}
export function DropZone({
  id,
  children,
  className = "",
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={`${className} ${isOver ? "drop-hover" : ""}`}
    >
      {children}
    </div>
  );
}
