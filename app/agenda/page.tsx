"use client";

import { useEffect, useMemo, useState } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import interactionPlugin from "@fullcalendar/interaction";

type MeetingType = "TESORERIA" | "ACOMPANAMIENTO";

type Appointment = {
  id: string;
  company: string;
  meetingTitle: string;
  meetingType: MeetingType;
  start: string; // ISO UTC
  end: string;   // ISO UTC
  notes?: string;
  createdAt: string; // ISO UTC
};

const STORAGE_KEY = "agenda_empresas_v2";

// ---------- Utilidades ----------
function uid() {
  return `${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function meetingTypeLabel(t: MeetingType) {
  return t === "TESORERIA" ? "Tesorería" : "Acompañamiento";
}

function toLocalInputValue(d: Date) {
  // "YYYY-MM-DDTHH:mm" en hora local del navegador
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  const hh = pad(d.getHours());
  const mi = pad(d.getMinutes());
  return `${yyyy}-${mm}-${dd}T${hh}:${mi}`;
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function normalizeCompany(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

function validateRange(startISO: string, endISO: string) {
  const s = new Date(startISO);
  const e = new Date(endISO);
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return "Debe indicar inicio y fin válidos.";
  if (!(s < e)) return "La hora de inicio debe ser menor a la hora de fin.";
  return null;
}

function hasOverlapSameCompany(all: Appointment[], candidate: Appointment, ignoreId?: string) {
  const cStart = new Date(candidate.start).getTime();
  const cEnd = new Date(candidate.end).getTime();

  return all.some((a) => {
    if (ignoreId && a.id === ignoreId) return false;
    if (a.company !== candidate.company) return false;

    const aStart = new Date(a.start).getTime();
    const aEnd = new Date(a.end).getTime();

    // solapamiento: aStart < cEnd && aEnd > cStart
    return aStart < cEnd && aEnd > cStart;
  });
}

// ---------- Página ----------
export default function AgendaPage() {
  // Datos “guardados” (snapshot) y datos “en edición”
  const [savedAppointments, setSavedAppointments] = useState<Appointment[]>([]);
  const [draftAppointments, setDraftAppointments] = useState<Appointment[]>([]);
  const [dirty, setDirty] = useState(false);

  // Empresas gestionadas por panel (también se guardan al presionar Guardar)
  const [savedCompanies, setSavedCompanies] = useState<string[]>([]);
  const [draftCompanies, setDraftCompanies] = useState<string[]>([]);

  // Panel: crear empresa
  const [newCompany, setNewCompany] = useState("");

  // Panel: crear evento
  const [company, setCompany] = useState("");
  const [meetingTitle, setMeetingTitle] = useState("");
  const [meetingType, setMeetingType] = useState<MeetingType>("TESORERIA");
  const [start, setStart] = useState(""); // datetime-local
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");

  // Filtros
  const [filterCompany, setFilterCompany] = useState<string>("__ALL__");
  const [filterType, setFilterType] = useState<MeetingType | "__ALL__">("__ALL__");

  // Cargar desde localStorage (solo al iniciar)
  useEffect(() => {
    const raw = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;

    const parsed = safeParse<{ companies?: string[]; appointments?: Appointment[] }>(raw, {});
    const initCompanies = Array.isArray(parsed.companies) ? parsed.companies : [];
    const initAppointments = Array.isArray(parsed.appointments) ? parsed.appointments : [];

    setSavedCompanies(initCompanies);
    setDraftCompanies(initCompanies);

    setSavedAppointments(initAppointments);
    setDraftAppointments(initAppointments);

    // Setear empresa por defecto si existe
    if (initCompanies.length > 0) setCompany(initCompanies[0]);
  }, []);

  // Empresas disponibles (draft)
  const companies = useMemo(() => {
    return [...draftCompanies].sort((a, b) => a.localeCompare(b));
  }, [draftCompanies]);

  // Eventos visibles según filtros (draft)
  const visibleAppointments = useMemo(() => {
    return draftAppointments.filter((a) => {
      const okCompany = filterCompany === "__ALL__" ? true : a.company === filterCompany;
      const okType = filterType === "__ALL__" ? true : a.meetingType === filterType;
      return okCompany && okType;
    });
  }, [draftAppointments, filterCompany, filterType]);

  const events = useMemo(() => {
    return visibleAppointments.map((a) => ({
      id: a.id,
      title: `[${meetingTypeLabel(a.meetingType)}] ${a.company} — ${a.meetingTitle}`,
      start: a.start,
      end: a.end,
      extendedProps: {
        company: a.company,
        meetingType: a.meetingType,
        notes: a.notes ?? "",
      },
    }));
  }, [visibleAppointments]);

  function markDirty() {
    if (!dirty) setDirty(true);
  }

  // -------- Panel Empresa --------
  function addCompany() {
    const c = normalizeCompany(newCompany);
    if (!c) return alert("Debe indicar el nombre de la empresa.");
    if (draftCompanies.some((x) => x.toLowerCase() === c.toLowerCase())) {
      return alert("Esa empresa ya existe.");
    }

    const next = [...draftCompanies, c];
    setDraftCompanies(next);
    setNewCompany("");
    setCompany(c); // selecciona automáticamente
    markDirty();
  }

  function removeCompany(name: string) {
    const hasEvents = draftAppointments.some((a) => a.company === name);
    const ok = confirm(
      hasEvents
        ? "Esta empresa tiene eventos asociados. Si elimina la empresa, también se eliminarán sus eventos (en esta edición). ¿Desea continuar?"
        : "¿Desea eliminar esta empresa?"
    );
    if (!ok) return;

    setDraftCompanies((prev) => prev.filter((x) => x !== name));
    setDraftAppointments((prev) => prev.filter((a) => a.company !== name));

    // Ajustar selección si era la actual
    if (company === name) setCompany("");
    if (filterCompany === name) setFilterCompany("__ALL__");

    markDirty();
  }

  // -------- Panel Evento --------
  function createAppointmentFromForm() {
    if (!company) return alert("Debe seleccionar una empresa.");
    if (!meetingTitle.trim()) return alert("Debe indicar el nombre de la reunión.");
    if (!start || !end) return alert("Debe indicar inicio y fin.");

    const startISO = new Date(start).toISOString();
    const endISO = new Date(end).toISOString();

    const err = validateRange(startISO, endISO);
    if (err) return alert(err);

    const candidate: Appointment = {
      id: uid(),
      company,
      meetingTitle: meetingTitle.trim(),
      meetingType,
      start: startISO,
      end: endISO,
      notes: notes.trim() ? notes.trim() : undefined,
      createdAt: new Date().toISOString(),
    };

    if (hasOverlapSameCompany(draftAppointments, candidate)) {
      return alert("Existe un choque con otra cita de la misma empresa. Seleccione otro horario.");
    }

    setDraftAppointments((prev) => [...prev, candidate]);
    setMeetingTitle("");
    setNotes("");
    markDirty();
  }

  function deleteAppointment(id: string) {
    setDraftAppointments((prev) => prev.filter((a) => a.id !== id));
    markDirty();
  }

  // -------- Guardar / Descartar --------
  function saveChanges() {
    // Normalizar y ordenar (opcional pero ayuda)
    const cleanCompanies = [...new Set(draftCompanies.map(normalizeCompany))].filter(Boolean);
    cleanCompanies.sort((a, b) => a.localeCompare(b));

    // Validación final: que todos los eventos pertenezcan a empresas existentes
    const invalid = draftAppointments.find((a) => !cleanCompanies.includes(a.company));
    if (invalid) {
      return alert(`Existe un evento con empresa inválida: "${invalid.company}". Corrija antes de guardar.`);
    }

    // Validación final de choques (por seguridad)
    for (const a of draftAppointments) {
      if (hasOverlapSameCompany(draftAppointments, a, a.id)) {
        return alert(
          `Se detectó un choque en "${a.company}" alrededor de ${new Date(a.start).toLocaleString()}. Corrija antes de guardar.`
        );
      }
    }

    const payload = { companies: cleanCompanies, appointments: draftAppointments };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));

    setSavedCompanies(cleanCompanies);
    setSavedAppointments(draftAppointments);

    setDirty(false);
    alert("Cambios guardados correctamente.");
  }

  function discardChanges() {
    const ok = confirm("¿Desea descartar los cambios no guardados y volver a la última versión guardada?");
    if (!ok) return;

    setDraftCompanies(savedCompanies);
    setDraftAppointments(savedAppointments);
    setDirty(false);
  }

  // -------- UI --------
  return (
    <div style={{ padding: 16, maxWidth: 1200, margin: "0 auto" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>
          Agenda por Empresa (Tesorería / Acompañamiento)
        </h1>

        <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center" }}>
          {dirty ? (
            <span style={{ fontSize: 12, fontWeight: 700 }}>Cambios sin guardar</span>
          ) : (
            <span style={{ fontSize: 12 }}>Sin cambios pendientes</span>
          )}

          <button
            onClick={saveChanges}
            disabled={!dirty}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #111827",
              background: dirty ? "#111827" : "#9ca3af",
              color: "white",
              cursor: dirty ? "pointer" : "not-allowed",
              fontWeight: 700,
            }}
          >
            Guardar cambios
          </button>

          <button
            onClick={discardChanges}
            disabled={!dirty}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #d1d5db",
              background: "white",
              cursor: dirty ? "pointer" : "not-allowed",
              fontWeight: 700,
              opacity: dirty ? 1 : 0.5,
            }}
          >
            Descartar cambios
          </button>
        </div>
      </div>

      {/* Panel Empresas */}
      <div
        style={{
          marginTop: 14,
          padding: 12,
          border: "1px solid #e5e7eb",
          borderRadius: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Empresas</h2>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10, alignItems: "end" }}>
          <div style={{ minWidth: 320, flex: 1 }}>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Crear empresa</label>
            <input
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="Ej: Oh Honey"
              style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }}
            />
          </div>

          <button
            onClick={addCompany}
            style={{
              padding: "10px 14px",
              borderRadius: 10,
              border: "1px solid #111827",
              background: "#111827",
              color: "white",
              cursor: "pointer",
              fontWeight: 700,
              height: 42,
            }}
          >
            Agregar empresa
          </button>
        </div>

        <div style={{ marginTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
          {companies.length === 0 ? (
            <span style={{ fontSize: 12 }}>No hay empresas registradas.</span>
          ) : (
            companies.map((c) => (
              <div
                key={c}
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  border: "1px solid #e5e7eb",
                  borderRadius: 999,
                  padding: "6px 10px",
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 700 }}>{c}</span>
                <button
                  onClick={() => removeCompany(c)}
                  style={{
                    border: "1px solid #d1d5db",
                    background: "white",
                    borderRadius: 999,
                    padding: "2px 8px",
                    cursor: "pointer",
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  Eliminar
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Panel Evento */}
      <div
        style={{
          marginTop: 14,
          padding: 12,
          border: "1px solid #e5e7eb",
          borderRadius: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Crear evento</h2>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.1fr 1.1fr 0.8fr 0.9fr 0.9fr",
            gap: 10,
            alignItems: "end",
            marginTop: 10,
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Empresa</label>
            <select
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }}
            >
              <option value="">Seleccione</option>
              {companies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Reunión</label>
            <input
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Ej: Revisión flujo de caja"
              style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Tipo</label>
            <select
              value={meetingType}
              onChange={(e) => setMeetingType(e.target.value as MeetingType)}
              style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }}
            >
              <option value="TESORERIA">Tesorería</option>
              <option value="ACOMPANAMIENTO">Acompañamiento</option>
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Inicio</label>
            <input
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Fin</label>
            <input
              type="datetime-local"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #d1d5db" }}
            />
          </div>

          <div style={{ gridColumn: "1 / -1" }}>
            <label style={{ display: "block", fontSize: 12, marginBottom: 6 }}>Notas (opcional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observaciones, links, agenda, responsables..."
              style={{
                width: "100%",
                padding: 10,
                borderRadius: 10,
                border: "1px solid #d1d5db",
                minHeight: 70,
                resize: "vertical",
              }}
            />
          </div>

          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10 }}>
            <button
              onClick={createAppointmentFromForm}
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                border: "1px solid #111827",
                background: "#111827",
                color: "white",
                cursor: "pointer",
                fontWeight: 700,
              }}
            >
              Agregar evento (pendiente de guardar)
            </button>

            <span style={{ fontSize: 12, alignSelf: "center" }}>
              Nota: los cambios solo se consolidan cuando presiona <b>Guardar cambios</b>.
            </span>
          </div>
        </div>
      </div>

      {/* Filtros */}
      <div
        style={{
          marginTop: 14,
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
          padding: 12,
          border: "1px solid #e5e7eb",
          borderRadius: 12,
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 800 }}>Filtro empresa:</span>
          <select
            value={filterCompany}
            onChange={(e) => setFilterCompany(e.target.value)}
            style={{ padding: 8, borderRadius: 10, border: "1px solid #d1d5db" }}
          >
            <option value="__ALL__">Todas</option>
            {companies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 12, fontWeight: 800 }}>Filtro tipo:</span>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as any)}
            style={{ padding: 8, borderRadius: 10, border: "1px solid #d1d5db" }}
          >
            <option value="__ALL__">Todos</option>
            <option value="TESORERIA">Tesorería</option>
            <option value="ACOMPANAMIENTO">Acompañamiento</option>
          </select>
        </div>

        <div style={{ marginLeft: "auto", fontSize: 12 }}>
          <b>Eventos visibles:</b> {visibleAppointments.length} &nbsp;|&nbsp; <b>Total en edición:</b>{" "}
          {draftAppointments.length}
        </div>
      </div>

      {/* Calendario */}
      <div style={{ marginTop: 14, padding: 12, border: "1px solid #e5e7eb", borderRadius: 12 }}>
        <FullCalendar
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: "dayGridMonth,timeGridWeek,timeGridDay",
          }}
          height="auto"
          events={events}
          selectable
          selectMirror
          select={(arg) => {
            // Atajo: seleccionar en el calendario -> prellenar inicio/fin en panel
            setStart(toLocalInputValue(arg.start));
            setEnd(toLocalInputValue(arg.end));
          }}
          eventClick={(info) => {
            const ev: any = info.event;
            const c = ev.extendedProps.company as string;
            const t = ev.extendedProps.meetingType as MeetingType;
            const n = (ev.extendedProps.notes as string) || "";

            const detail =
              `Empresa: ${c}\n` +
              `Tipo: ${meetingTypeLabel(t)}\n` +
              `Título: ${ev.title}\n` +
              `Inicio: ${ev.start?.toLocaleString()}\n` +
              `Fin: ${ev.end?.toLocaleString()}\n` +
              (n ? `\nNotas:\n${n}\n` : "");

            const ok = confirm(`${detail}\n¿Desea eliminar este evento (pendiente de guardar)?`);
            if (ok) deleteAppointment(ev.id);
          }}
        />
      </div>
    </div>
  );
}
