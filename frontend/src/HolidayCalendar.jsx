/**
 * Prérequis — installer les dépendances :
 * npm install react-big-calendar date-fns lucide-react
 */

import React, { useEffect, useState, useCallback } from "react";
import { Calendar, dateFnsLocalizer, Views } from "react-big-calendar";
import { format, parse, startOfWeek, getDay } from "date-fns";
import { fr } from "date-fns/locale";

import "react-big-calendar/lib/css/react-big-calendar.css";

import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  LayoutGrid,
  List,
  Calendar as CalIcon,
  WifiOff,
} from "lucide-react";

/* ─────────────────────────────────────────────
   PALETTE SRM
───────────────────────────────────────────── */
const PRIMARY_GREEN = "#1CB05E";
const PRIMARY_BLUE = "#0B5AA5";
const PANNE_RED = "#DC2626";

/* ─────────────────────────────────────────────
   DATE-FNS LOCALIZER
───────────────────────────────────────────── */
const locales = { fr };

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: (date) => startOfWeek(date, { locale: fr }),
  getDay,
  locales,
});

/* ─────────────────────────────────────────────
   COLORS
───────────────────────────────────────────── */
const TYPE_COLORS = {
  national: {
    bg: PRIMARY_BLUE,
    light: "#EAF4FF",
    text: "#0B5AA5",
  },
  religieux: {
    bg: PRIMARY_GREEN,
    light: "#EAFBF3",
    text: "#15803D",
  },
  regional: {
    bg: PRIMARY_GREEN,
    light: "#ECFDF5",
    text: "#047857",
  },
  international: {
    bg: PRIMARY_BLUE,
    light: "#EFF6FF",
    text: "#1D4ED8",
  },
  élevé: {
    bg: PRIMARY_BLUE,
    light: "#EAF4FF",
    text: "#0B5AA5",
  },
  moyen: {
    bg: PRIMARY_GREEN,
    light: "#F0FDF4",
    text: "#166534",
  },
  faible: {
    bg: PRIMARY_BLUE,
    light: "#DBEAFE",
    text: "#1E40AF",
  },
  panne: {
    bg: PANNE_RED,
    light: "#FEE2E2",
    text: "#991B1B",
  },
  default: {
    bg: PRIMARY_GREEN,
    light: "#ECFDF5",
    text: "#047857",
  },
};

const getColor = (item) => {
  if (!item) return TYPE_COLORS.default;

  if (item.type === "panne_reseau") {
    return TYPE_COLORS.panne;
  }

  const key = item.impact_niveau
    ? item.impact_niveau.toLowerCase().trim()
    : (item.type || "").toLowerCase().trim();

  return TYPE_COLORS[key] || TYPE_COLORS.default;
};

/* ─────────────────────────────────────────────
   CALENDAR CSS
───────────────────────────────────────────── */
const CALENDAR_STYLES = `
  .srm-calendar .rbc-calendar {
    background: transparent;
  }

  .srm-calendar .rbc-month-view {
    border: 1px solid rgba(0,0,0,0.07);
    border-radius: 14px;
    overflow: hidden;
    background: #fff;
  }

  .srm-calendar .rbc-header {
    background: #fafafa;
    border-bottom: 1px solid rgba(0,0,0,0.07);
    padding: 10px 6px;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 12px;
    font-weight: 600;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.6px;
  }

  .srm-calendar .rbc-header + .rbc-header {
    border-left: 1px solid rgba(0,0,0,0.06);
  }

  .srm-calendar .rbc-month-row {
    border-top: 1px solid rgba(0,0,0,0.05);
  }

  .srm-calendar .rbc-day-bg + .rbc-day-bg {
    border-left: 1px solid rgba(0,0,0,0.05);
  }

  .srm-calendar .rbc-off-range-bg {
    background: #fafbfc;
  }

  .srm-calendar .rbc-today {
    background: #EAFBF3 !important;
  }

  .srm-calendar .rbc-date-cell {
    padding: 6px 10px 2px;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 13px;
    font-weight: 500;
    color: #475569;
  }

  .srm-calendar .rbc-date-cell.rbc-now {
    color: ${PRIMARY_GREEN};
    font-weight: 700;
  }

  .srm-calendar .rbc-date-cell > a {
    color: inherit;
    text-decoration: none;
  }

  .srm-calendar .rbc-row-content {
    min-height: 70px;
  }

  .srm-calendar .rbc-show-more {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 11px;
    color: ${PRIMARY_BLUE};
    font-weight: 600;
    padding: 0 8px;
    background: transparent;
  }

  .srm-calendar .rbc-event {
    border-radius: 6px !important;
    border: none !important;
    padding: 2px 8px !important;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 11.5px;
    font-weight: 500;
    box-shadow: none !important;
  }

  .srm-calendar .rbc-event:focus {
    outline: none;
  }

  .srm-calendar .rbc-event-label {
    display: none;
  }

  .srm-calendar .rbc-time-view {
    border: 1px solid rgba(0,0,0,0.07);
    border-radius: 14px;
    background: #fff;
    display: flex;
    flex-direction: column;
  }

  .srm-calendar .rbc-time-header {
    border-bottom: 1px solid rgba(0,0,0,0.07);
    background: #fafafa;
    flex-shrink: 0;
  }

  .srm-calendar .rbc-time-header-content {
    border-left: 1px solid rgba(0,0,0,0.06);
  }

  .srm-calendar .rbc-time-header-gutter {
    background: #fafafa;
    border-right: 1px solid rgba(0,0,0,0.07);
  }

  .srm-calendar .rbc-header {
    border-bottom: none;
  }

  .srm-calendar .rbc-allday-cell {
    padding: 4px 0;
    min-height: 32px;
  }

  .srm-calendar .rbc-row.rbc-allday-row {
    min-height: 32px;
  }

  .srm-calendar .rbc-time-content {
    border-top: 1px solid rgba(0,0,0,0.07);
    overflow-y: auto;
    flex: 1;
  }

  .srm-calendar .rbc-time-content::-webkit-scrollbar {
    width: 5px;
  }

  .srm-calendar .rbc-time-content::-webkit-scrollbar-thumb {
    background: #e2e8f0;
    border-radius: 10px;
  }

  .srm-calendar .rbc-time-column {
    border-left: 1px solid rgba(0,0,0,0.05);
  }

  .srm-calendar .rbc-timeslot-group {
    border-bottom: 1px solid rgba(0,0,0,0.04);
    min-height: 40px;
  }

  .srm-calendar .rbc-time-slot {
    border-top: none;
  }

  .srm-calendar .rbc-time-gutter .rbc-timeslot-group {
    border-right: 1px solid rgba(0,0,0,0.07);
  }

  .srm-calendar .rbc-label {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 11px;
    color: #94a3b8;
    padding: 0 8px;
  }

  .srm-calendar .rbc-current-time-indicator {
    background: ${PRIMARY_GREEN};
    height: 2px;
  }

  .srm-calendar .rbc-time-view .rbc-today {
    background: #EAFBF3 !important;
  }

  .srm-calendar .rbc-day-slot .rbc-time-slot {
    border-top: 1px solid rgba(0,0,0,0.03);
  }

  .srm-calendar .rbc-agenda-view {
    border: 1px solid rgba(0,0,0,0.07);
    border-radius: 14px;
    overflow: hidden;
    background: #fff;
  }

  .srm-calendar .rbc-agenda-view table {
    border: none;
    width: 100%;
  }

  .srm-calendar .rbc-agenda-view table thead {
    background: #fafafa;
  }

  .srm-calendar .rbc-agenda-view table thead th {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 11.5px;
    font-weight: 600;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    padding: 10px 14px;
    border-bottom: 1px solid rgba(0,0,0,0.07);
  }

  .srm-calendar .rbc-agenda-view .rbc-agenda-date-cell,
  .srm-calendar .rbc-agenda-view .rbc-agenda-time-cell,
  .srm-calendar .rbc-agenda-view .rbc-agenda-event-cell {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 13px;
    padding: 10px 14px;
    border-bottom: 1px solid rgba(0,0,0,0.05);
    vertical-align: middle;
  }

  .srm-calendar .rbc-agenda-view .rbc-agenda-date-cell {
    color: #FFF;
    font-weight: 700;
    white-space: nowrap;
  }

  .srm-calendar .rbc-agenda-view .rbc-agenda-time-cell {
    color: #fff;
    white-space: nowrap;
  }

  .srm-calendar .rbc-agenda-event-cell {
    width: 100%;
  }

  .srm-calendar .rbc-agenda-empty {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 13.5px;
    color: #94a3b8;
    padding: 40px;
    text-align: center;
  }
`;

/* ─────────────────────────────────────────────
   BUTTON STYLE
───────────────────────────────────────────── */
const navBtnStyle = {
  width: "34px",
  height: "34px",
  borderRadius: "8px",
  border: "1px solid rgba(0,0,0,0.08)",
  background: "transparent",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  cursor: "pointer",
  color: "#64748b",
  transition: "background 0.15s",
  flexShrink: 0,
};

/* ─────────────────────────────────────────────
   TOOLBAR
───────────────────────────────────────────── */
const CustomToolbar = ({ date, onNavigate, onView, view }) => {
  const views = [
    {
      key: Views.MONTH,
      label: "Mois",
      icon: LayoutGrid,
    },
    {
      key: Views.WEEK,
      label: "Semaine",
      icon: CalendarDays,
    },
    {
      key: Views.AGENDA,
      label: "Agenda",
      icon: List,
    },
  ];

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: "16px",
        gap: "12px",
        flexWrap: "wrap",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <button
          onClick={() => onNavigate("PREV")}
          style={navBtnStyle}
        >
          <ChevronLeft size={16} />
        </button>

        <span
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontSize: "17px",
            fontWeight: 700,
            color: "#1e293b",
            minWidth: "200px",
            textAlign: "center",
            textTransform: "capitalize",
          }}
        >
          {format(
            date,
            view === Views.WEEK
              ? "'Semaine du' d MMMM yyyy"
              : "MMMM yyyy",
            { locale: fr }
          )}
        </span>

        <button
          onClick={() => onNavigate("NEXT")}
          style={navBtnStyle}
        >
          <ChevronRight size={16} />
        </button>

        <button
          onClick={() => onNavigate("TODAY")}
          style={{
            ...navBtnStyle,
            padding: "0 14px",
            width: "auto",
            fontSize: "12.5px",
            fontWeight: 600,
            color: PRIMARY_GREEN,
            border: `1.5px solid ${PRIMARY_GREEN}`,
            borderRadius: "8px",
            marginLeft: "4px",
          }}
        >
          Aujourd'hui
        </button>
      </div>

      <div
        style={{
          display: "flex",
          background: "#f8fafc",
          border: "1px solid rgba(0,0,0,0.08)",
          borderRadius: "10px",
          padding: "3px",
          gap: "2px",
        }}
      >
        {views.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => onView(key)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 13px",
              borderRadius: "7px",
              border: "none",
              cursor: "pointer",
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontSize: "12.5px",
              fontWeight: 500,
              transition: "all 0.15s",
              background: view === key ? "#fff" : "transparent",
              color: view === key ? PRIMARY_BLUE : "#64748b",
              boxShadow: view === key ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
            }}
          >
            <Icon size={13} />
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ─────────────────────────────────────────────
   EVENT COMPONENT
───────────────────────────────────────────── */
const CustomEvent = ({ event }) => {
  const isPanne = event.resource?.type === "panne_reseau";
  
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "5px",
        overflow: "hidden",
      }}
    >
      {isPanne ? (
        <WifiOff size={10} style={{ flexShrink: 0, opacity: 0.85 }} />
      ) : (
        <span
          style={{
            width: "6px",
            height: "6px",
            borderRadius: "50%",
            background: "#fff",
            opacity: 0.85,
            flexShrink: 0,
          }}
        />
      )}

      <span
        style={{
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          fontSize: "11.5px",
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {event.title}
      </span>
    </div>
  );
};

/* ─────────────────────────────────────────────
   MODAL
───────────────────────────────────────────── */
const EventDetailModal = ({ event, onClose }) => {
  if (!event) return null;

  const item = event.resource;
  const color = getColor(item);
  const isPanne = item?.type === "panne_reseau";
  const isEvent = item?.impact_niveau !== undefined;

  // Debug log
  console.log("Modal opened for:", { item, isPanne, isEvent });

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15,23,42,0.4)",
        backdropFilter: "blur(3px)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "#fff",
          borderRadius: "16px",
          padding: "28px",
          width: "360px",
          boxShadow: "0 20px 60px rgba(0,0,0,0.15)",
          fontFamily: "'Plus Jakarta Sans', sans-serif",
        }}
      >
        <span
          style={{
            display: "inline-block",
            background: color.light,
            color: color.text,
            fontSize: "11px",
            fontWeight: 600,
            padding: "3px 10px",
            borderRadius: "20px",
            marginBottom: "14px",
            textTransform: "capitalize",
          }}
        >
          {isPanne 
            ? "🚨 Panne Réseau" 
            : isEvent
              ? `Événement · Impact ${item.impact_niveau}`
              : item?.type || "Jour férié"}
        </span>

        <h2
          style={{
            fontSize: "18px",
            fontWeight: 700,
            color: "#1e293b",
            margin: "0 0 6px",
          }}
        >
          {item?.nom || item?.titre || "Sans titre"}
        </h2>

        <p
          style={{
            fontSize: "13px",
            color: color.text,
            fontWeight: 600,
            margin: "0 0 12px",
          }}
        >
          <CalIcon
            size={13}
            style={{
              verticalAlign: "-1px",
              marginRight: "5px",
            }}
          />

          {isPanne
            ? `${format(
                new Date(item.date_evenement),
                "EEEE d MMMM yyyy",
                { locale: fr }
              )}${item.heure_debut ? ` · ${item.heure_debut}` : ''}`
            : isEvent
              ? `Du ${format(
                  new Date(item.date_debut),
                  "dd/MM/yyyy"
                )} au ${format(
                  new Date(item.date_fin),
                  "dd/MM/yyyy"
                )}`
              : format(
                  new Date(item.date_ferie),
                  "EEEE d MMMM yyyy",
                  { locale: fr }
                )}
        </p>

        {isPanne && item?.localisation && (
          <p
            style={{
              fontSize: "13px",
              color: "#64748b",
              margin: "0 0 12px",
              display: "flex",
              alignItems: "center",
              gap: "6px",
            }}
          >
            📍 {item.localisation}
          </p>
        )}

        {(item?.description || item?.cause) && (
          <p
            style={{
              fontSize: "13.5px",
              color: "#64748b",
              lineHeight: 1.6,
              margin: "0 0 20px",
            }}
          >
            {item.description || item.cause}
          </p>
        )}

        {isPanne && item?.solution && (
          <div
            style={{
              background: "#F0FDF4",
              padding: "10px",
              borderRadius: "8px",
              marginBottom: "20px",
            }}
          >
            <p
              style={{
                fontSize: "11px",
                fontWeight: 600,
                color: PRIMARY_GREEN,
                margin: "0 0 4px",
              }}
            >
              ✅ Solution proposée
            </p>
            <p
              style={{
                fontSize: "12px",
                color: "#166534",
                margin: 0,
              }}
            >
              {item.solution}
            </p>
          </div>
        )}

        <button
          onClick={onClose}
          style={{
            width: "100%",
            padding: "10px",
            borderRadius: "9px",
            border: "none",
            background: color.bg,
            color: "#fff",
            fontSize: "13.5px",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Fermer
        </button>
      </div>
    </div>
  );
};


/* ─────────────────────────────────────────────
   MAIN COMPONENT
───────────────────────────────────────────── */
export default function HolidayCalendar() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [currentView, setCurrentView] = useState(Views.MONTH);
  
  const MONTHS_FR = {
    janv: 0,
    janv_: 0,
    fevr: 1,
    févr: 1,
    fevr_: 1,
    févr_: 1,
    mars: 2,
    avr: 3,
    avr_: 3,
    mai: 4,
    juin: 5,
    juil: 6,
    juil_: 6,
    aout: 7,
    août: 7,
    sept: 8,
    sept_: 8,
    oct: 9,
    nov: 10,
    nov_: 10,
    dec: 11,
    déc: 11,
    dec_: 11,
    déc_: 11,
  };

  const parseHolidayDate = (str) => {
    if (!str) return new Date();

    const parts = str.toLowerCase().trim().split(" ");
    const day = parseInt(parts[0]);

    let monthRaw = parts[1]?.replace(".", "");
    const month = MONTHS_FR[monthRaw] ?? MONTHS_FR[parts[1]];

    if ((!month && month !== 0) || isNaN(day)) return new Date();

    return new Date(2026, month, day);
  };

  useEffect(() => {
    // Fonction pour parser les dates correctement
    const parseDate = (dateString) => {
      if (!dateString) return new Date();
      // Si c'est déjà un objet Date
      if (dateString instanceof Date) return dateString;
      // Si c'est une string, créer un objet Date
      const date = new Date(dateString);
      // Vérifier si la date est valide
      if (isNaN(date.getTime())) {
        console.warn("Invalid date:", dateString);
        return new Date();
      }
      return date;
    };

    Promise.all([
      fetch("/holidays_2026.json")
        .then((res) => res.json())
        .catch(err => {
          console.error("Error fetching holidays:", err);
          return [];
        }),
      fetch("http://localhost:8000/evenements")
        .then((res) => res.json())
        .catch(err => {
          console.error("Error fetching evenements:", err);
          return { data: [] };
        }),
      fetch("http://localhost:8000/pannes")
        .then((res) => res.json())
        .catch(err => {
          console.error("Error fetching pannes:", err);
          return { data: [] };
        }),
    ])
      .then(([holidaysData, evenementsRes, pannesRes]) => {
        // Gérer le cas où holidaysData est un objet avec une propriété data
        const holidaysArray = Array.isArray(holidaysData) 
          ? holidaysData 
          : (holidaysData?.data || []);
        
        const evenementsData = evenementsRes.data || [];
        const pannesData = pannesRes.data || [];

        console.log("Pannes data received:", pannesData);

        const mappedHolidays = holidaysArray.map((h, index) => {
          const date = parseHolidayDate(h.date);
          console.log("Holiday:", h.title, h.date, date);
          
          return {
            id: `h-${index}`,
            title: `🎉 ${h.title}`,
            start: date,
            end: date,
            allDay: true,
            resource: { ...h, type: "jour_ferie" },
          };
        });
        
        const mappedEvenements = evenementsData.map((e) => ({
          id: `e-${e.id}`,
          title: `📅 ${e.nom}`,
          start: parseDate(e.date_debut),
          end: parseDate(e.date_fin),
          allDay: true,
          resource: { ...e, type: "evenement" },
        }));

        const mappedPannes = pannesData.map((p, index) => {
          const eventDate = parseDate(p.date_evenement);
          console.log(`Mapping panne ${index}:`, {
            original: p,
            parsedDate: eventDate,
            title: p.titre || p.nom || "Panne réseau"
          });
          
          return {
            id: `p-${p.id || index}`,
            title: `⚠️ ${p.titre || p.nom || "Panne réseau"}`,
            start: eventDate,
            end: eventDate,
            allDay: false, // Les pannes ne sont pas toute la journée
            resource: { ...p, type: "panne_reseau" },
          };
        });

        const allEvents = [...mappedHolidays, ...mappedEvenements, ...mappedPannes];
        console.log("Total events:", allEvents.length);
        console.log("Pannes events:", mappedPannes.length);
        console.log("All events:", allEvents);

        setEvents(allEvents);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Error in Promise.all:", err);
        setLoading(false);
      });
  }, []);

  const eventStyleGetter = useCallback(
    (event) => {
      const color = getColor(event.resource);
      const isAgenda = currentView === Views.AGENDA;
      
      return {
        style: {
          backgroundColor: isAgenda ? "#0B5AA5" : color.bg,
          color: "#fff",
          borderRadius: "6px",
          border: "none",
          padding: "2px 8px",
          fontSize: "11.5px",
        },
      };
    },
    [currentView]
  );

  // Debug: Afficher le nombre d'événements par type
  useEffect(() => {
    const holidays = events.filter(e => e.resource?.type === "jour_ferie");
    const evenements = events.filter(e => e.resource?.type === "evenement");
    const pannes = events.filter(e => e.resource?.type === "panne_reseau");
    console.log("Events breakdown:", { holidays: holidays.length, evenements: evenements.length, pannes: pannes.length });
  }, [events]);

  return (
    <div
      style={{
        padding: "24px",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        background: "#f8fafc",
        fontFamily: "'Plus Jakarta Sans', sans-serif",
      }}
    >
      <style>{CALENDAR_STYLES}</style>

      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: "22px",
              fontWeight: 700,
              color: "#1e293b",
              margin: "0 0 4px",
            }}
          >
            Calendrier National & Événements
          </h1>

          <p
            style={{
              fontSize: "13.5px",
              color: "#64748b",
              margin: 0,
            }}
          >
            {events.length} éléments planifiés
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: "8px",
            flexWrap: "wrap",
          }}
        >
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "#EAF4FF",
              color: PRIMARY_BLUE,
              fontSize: "11.5px",
              fontWeight: 600,
              padding: "4px 11px",
              borderRadius: "20px",
            }}
          >
            <span
              style={{
                width: "7px",
                height: "7px",
                borderRadius: "50%",
                background: PRIMARY_BLUE,
              }}
            />
            Jours Fériés
          </span>

          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "#EAFBF3",
              color: PRIMARY_GREEN,
              fontSize: "11.5px",
              fontWeight: 600,
              padding: "4px 11px",
              borderRadius: "20px",
            }}
          >
            <span
              style={{
                width: "7px",
                height: "7px",
                borderRadius: "50%",
                background: PRIMARY_GREEN,
              }}
            />
            Événements
          </span>

          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              background: "#FEE2E2",
              color: PANNE_RED,
              fontSize: "11.5px",
              fontWeight: 600,
              padding: "4px 11px",
              borderRadius: "20px",
            }}
          >
            <WifiOff size={11} />
            Pannes Réseau
          </span>
        </div>
      </div>

      <div
        className="srm-calendar"
        style={{
          flex: 1,
          minHeight: 0,
        }}
      >
        {loading ? (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: "400px",
              background: "#fff",
              borderRadius: "14px",
              border: "1px solid rgba(0,0,0,0.07)",
            }}
          >
            <p
              style={{
                fontSize: "13px",
                color: "#94a3b8",
              }}
            >
              Chargement...
            </p>
          </div>
        ) : (
          <Calendar
            localizer={localizer}
            events={events}
            view={currentView}
            onView={setCurrentView}
            date={currentDate}
            onNavigate={setCurrentDate}
            views={[Views.MONTH, Views.WEEK, Views.AGENDA]}
            style={{
              height: "100%",
              minHeight: "560px",
            }}
            culture="fr"
            length={365}
            messages={{
              month: "Mois",
              week: "Semaine",
              agenda: "Agenda",
              today: "Aujourd'hui",
              previous: "Précédent",
              next: "Suivant",
              date: "Date",
              time: "Heure",
              event: "Événement",
              showMore: (count) => `+${count} autres`,
              noEventsInRange: "Aucun élément.",
              allDay: "Journée",
            }}
            components={{
              toolbar: CustomToolbar,
              event: CustomEvent,
            }}
            eventPropGetter={eventStyleGetter}
            onSelectEvent={(event) => setSelectedEvent(event)}
            popup
          />
        )}
      </div>

      {selectedEvent && (
        <EventDetailModal
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
        />
      )}
    </div>
  );
}