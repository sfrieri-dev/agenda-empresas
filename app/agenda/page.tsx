"use client";

import { useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";
import type { EventInput, DateSelectArg, EventClickArg } from "@fullcalendar/core";


export default function AgendaPage() {
  const [events, setEvents] = useState<EventInput[]>([
    { id: "1", title: "Reunión con Empresa A", start: new Date().toISOString().slice(0, 10) },
  ]);

  const initialView = "dayGridMonth";

  const calendarPlugins = useMemo(
    () => [dayGridPlugin, timeGridPlugin, interactionPlugin],
    []
  );

  function handleDateSelect(selectInfo: DateSelectArg) {
    const title = window.prompt("Título del evento:");
    const calendarApi = selectInfo.view.calendar;

    calendarApi.unselect();

    if (!title) return;

    const newEvent: EventInput = {
      id: String(Date.now()),
      title,
      start: selectInfo.startStr,
      end: selectInfo.endStr,
      allDay: selectInfo.allDay,
    };

    setEvents((prev) => [...prev, newEvent]);
  }

  function handleEventClick(clickInfo: EventClickArg) {
    const ok = window.confirm(`¿Eliminar el evento "${clickInfo.event.title}"?`);
    if (!ok) return;

    const id = clickInfo.event.id;
    setEvents((prev) => prev.filter((e) => String(e.id) !== String(id)));
  }

  return (
    <main style={{ padding: 24 }}>
      <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 16 }}>
        Agenda de Empresas
      </h1>

      <div style={{ border: "1px solid #e5e7eb", borderRadius: 12, padding: 12 }}>
        <FullCalendar
          plugins={calendarPlugins}
          initialView={initialView}
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          selectable={true}
          selectMirror={true}
          select={handleDateSelect}
          eventClick={handleEventClick}
          events={events}
          height="auto"
          nowIndicator={true}
          weekends={true}
        />
      </div>

      <p style={{ marginTop: 12, fontSize: 14, opacity: 0.8 }}>
        Tip: seleccione un rango en el calendario para crear un evento. Haga clic en un
        evento para eliminarlo.
      </p>
    </main>
  );
}

