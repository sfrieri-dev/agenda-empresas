"use client";

import { useEffect, useRef } from "react";

type Props = {
  events: any[];
  onSelect: (arg: any) => void;
  onEventClick: (arg: any) => void;
};

export default function CalendarClient({ events, onSelect, onEventClick }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!rootRef.current) return;

    const F = (window as any).FullCalendar;
    if (!F || typeof F.Calendar !== "function") {
      console.warn("FullCalendar global not found. Ensure CDN scripts are loaded in layout.");
      return;
    }

    const plugins = [] as any[];
    if ((window as any).FullCalendarDayGrid) plugins.push((window as any).FullCalendarDayGrid);
    if ((window as any).FullCalendarTimeGrid) plugins.push((window as any).FullCalendarTimeGrid);
    if ((window as any).FullCalendarInteraction) plugins.push((window as any).FullCalendarInteraction);

    const calendar = new F.Calendar(rootRef.current, {
      plugins,
      initialView: "timeGridWeek",
      headerToolbar: { left: "prev,next today", center: "title", right: "dayGridMonth,timeGridWeek,timeGridDay" },
      height: "auto",
      events,
      selectable: true,
      selectMirror: true,
      select: (arg: any) => onSelect(arg),
      eventClick: (info: any) => onEventClick(info),
    });

    calendar.render();

    return () => calendar.destroy();
  }, [events, onSelect, onEventClick]);

  return <div ref={rootRef} />;
}
