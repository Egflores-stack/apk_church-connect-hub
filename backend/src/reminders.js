const { google } = require("googleapis");
const { query } = require("./db");

const DAILY_REFRESH_HOUR = 6;

function addDays(date, amount) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + amount);
  return copy;
}

function isValidDate(date) {
  return date instanceof Date && !Number.isNaN(date.getTime());
}

function parseBirthdayDate(fechaCumpleanos) {
  if (!fechaCumpleanos) {
    return null;
  }

  if (fechaCumpleanos instanceof Date) {
    return isValidDate(fechaCumpleanos) ? fechaCumpleanos : null;
  }

  if (typeof fechaCumpleanos === "string") {
    const normalized = fechaCumpleanos.trim().slice(0, 10);
    const parsed = new Date(`${normalized}T00:00:00`);
    return isValidDate(parsed) ? parsed : null;
  }

  return null;
}

function nextBirthdayDate(fechaCumpleanos) {
  const source = parseBirthdayDate(fechaCumpleanos);
  if (!source) {
    return null;
  }

  const today = new Date();
  const next = new Date(today.getFullYear(), source.getMonth(), source.getDate());

  if (next < new Date(today.getFullYear(), today.getMonth(), today.getDate())) {
    next.setFullYear(today.getFullYear() + 1);
  }

  return next;
}

function formatDate(date) {
  if (!isValidDate(date)) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

function daysUntil(date) {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((end - start) / 86400000);
}

async function getNotificationSettings() {
  const result = await query("SELECT * FROM notification_settings WHERE id = 1");
  const row = result.rows[0];

  return {
    appEnabled: row.app_enabled,
    wasenderEnabled: row.wasender_enabled,
    googleCalendarEnabled: row.google_calendar_enabled,
    daysBefore: row.days_before,
    googleCalendarId: row.google_calendar_id || "",
    googleServiceAccountJson: row.google_service_account_json || "",
    wasenderBaseUrl: row.wasender_base_url || "",
    wasenderApiKey: row.wasender_api_key || "",
    coordinatorPhone: row.coordinator_phone || "",
    telefonoEncargadoArtes: row.telefono_encargado_artes || "",
  };
}

async function updateNotificationSettings(payload) {
  await query(
    `UPDATE notification_settings
     SET
       app_enabled = $1,
       google_calendar_enabled = $2,
       days_before = $3,
       google_calendar_id = $4,
       google_service_account_json = $5,
       wasender_enabled = $6,
       wasender_base_url = $7,
       wasender_api_key = $8,
       coordinator_phone = $9,
       telefono_encargado_artes = $10,
       updated_at = NOW()
     WHERE id = 1`,
    [
      Boolean(payload.appEnabled),
      Boolean(payload.googleCalendarEnabled),
      Number(payload.daysBefore || 7),
      payload.googleCalendarId || null,
      payload.googleServiceAccountJson || null,
      Boolean(payload.wasenderEnabled),
      payload.wasenderBaseUrl || "https://www.wasenderapi.com",
      payload.wasenderApiKey || null,
      payload.coordinatorPhone || null,
      payload.telefonoEncargadoArtes || null,
    ],
  );

  await recalculateAppBirthdayNotifications();
  return getNotificationSettings();
}

async function getBirthdayPeople() {
  const [users, maestros, ninos, miembrosFormacion] = await Promise.all([
    query(
      `SELECT u.id, u.nombre, u.email, u.fecha_cumpleanos, s.telefono, s.cargo
       FROM users u
       LEFT JOIN staff s ON u.email = s.email OR u.nombre = s.nombre
       WHERE u.estado = 'activo' AND u.fecha_cumpleanos IS NOT NULL`,
    ),
    query(
      `SELECT id, nombre, email, fecha_cumpleanos, grupo, telefono
       FROM maestros
       WHERE estado = 'activo' AND fecha_cumpleanos IS NOT NULL`,
    ),
    query(
      `SELECT id, nombre, fecha_nacimiento as fecha_cumpleanos, grupo
       FROM ninos
       WHERE estado = 'activo' AND fecha_nacimiento IS NOT NULL`,
    ),
    query(
      `SELECT id, nombre, email, fecha_nacimiento as fecha_cumpleanos, telefono
       FROM miembros_formacion
       WHERE estado = 'activo' AND fecha_nacimiento IS NOT NULL`,
    ),
  ]);

  return [
    ...users.rows.map((row) => ({
      entityType: "staff",
      entityId: row.id,
      nombre: row.nombre,
      email: row.email,
      fechaCumpleanos: row.fecha_cumpleanos,
      grupo: null,
      telefono: row.telefono,
      cargo: row.cargo || null,
    })),
    ...maestros.rows.map((row) => ({
      entityType: "maestro",
      entityId: row.id,
      nombre: row.nombre,
      email: row.email,
      fechaCumpleanos: row.fecha_cumpleanos,
      grupo: row.grupo,
      telefono: row.telefono,
    })),
    ...ninos.rows.map((row) => ({
      entityType: "nino",
      entityId: row.id,
      nombre: row.nombre,
      email: null,
      fechaCumpleanos: row.fecha_cumpleanos,
      grupo: row.grupo,
      telefono: null,
    })),
    ...miembrosFormacion.rows.map((row) => ({
      entityType: "maestro_formacion",
      entityId: row.id,
      nombre: row.nombre,
      email: row.email,
      fechaCumpleanos: row.fecha_cumpleanos,
      grupo: null,
      telefono: row.telefono,
    })),
  ];
}

async function listUpcomingBirthdays(daysAhead = 30, requestingUser = null) {
  let people = await getBirthdayPeople();
  const maxDate = addDays(new Date(), Number(daysAhead));

  if (requestingUser) {
    const role = (requestingUser.role || "").trim().toLowerCase();
    if (role === "maestro") {
      // Perfil Maestro: debe ver únicamente los cumpleaños próximos de los NIÑOS de su aula/grupo asignado
      const maestroAula = requestingUser.aula;
      people = people.filter(
        (person) =>
          person.entityType === "nino" &&
          person.grupo &&
          maestroAula &&
          person.grupo.trim().toLowerCase() === maestroAula.trim().toLowerCase()
      );
    }
  }

  return people
    .map((person) => {
      const next = nextBirthdayDate(person.fechaCumpleanos);
      if (!next) {
        return null;
      }

      return {
        ...person,
        nextBirthday: formatDate(next),
        daysUntil: daysUntil(next),
      };
    })
    .filter(Boolean)
    .filter((person) => new Date(`${person.nextBirthday}T00:00:00`) <= maxDate)
    .sort((a, b) => a.daysUntil - b.daysUntil || a.nombre.localeCompare(b.nombre));
}

function buildNotificationTitle(person) {
  return person.daysUntil === 0 ? `Hoy cumple ${person.nombre}` : `Cumpleanos proximo: ${person.nombre}`;
}

function buildNotificationMessage(person) {
  let roleLabel = "Staff";
  if (person.entityType === "nino") {
    roleLabel = "niño/a";
  } else if (person.entityType === "maestro") {
    roleLabel = "maestro";
  } else if (person.cargo) {
    roleLabel = person.cargo;
  }

  const isChildOrMaestro = person.entityType === "nino" || person.entityType === "maestro";
  const showAula = isChildOrMaestro && person.grupo;

  if (person.daysUntil === 0) {
    return showAula
      ? `${person.nombre} (${roleLabel} del aula ${person.grupo}) esta de cumpleanos hoy.`
      : `${person.nombre} (${roleLabel}) esta de cumpleanos hoy.`;
  }

  const dayLabel = person.daysUntil === 1 ? "manana" : `en ${person.daysUntil} dias`;
  return showAula
    ? `${person.nombre} (${roleLabel} del aula ${person.grupo}) cumple ${dayLabel}.`
    : `${person.nombre} (${roleLabel}) cumple ${dayLabel}.`;
}

async function recalculateAppBirthdayNotifications() {
  const settings = await getNotificationSettings();

  if (!settings.appEnabled) {
    await query("DELETE FROM app_notifications WHERE type = 'birthday'");
    return { created: 0, cleared: true };
  }

  const birthdays = await listUpcomingBirthdays(settings.daysBefore);

  await query("DELETE FROM app_notifications WHERE type = 'birthday'");

  for (const person of birthdays) {
    await query(
      `INSERT INTO app_notifications (
         type,
         entity_type,
         entity_id,
         title,
         message,
         trigger_date,
         birthday_date,
         days_until,
         metadata,
         updated_at
       ) VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, $6, $7, $8::jsonb, NOW())`,
      [
        "birthday",
        person.entityType,
        person.entityId,
        buildNotificationTitle(person),
        buildNotificationMessage(person),
        person.nextBirthday,
        person.daysUntil,
        JSON.stringify({
          nombre: person.nombre,
          grupo: person.grupo,
          email: person.email,
          nextBirthday: person.nextBirthday,
          cargo: person.cargo || null,
        }),
      ],
    );
  }

  return { created: birthdays.length, cleared: false };
}

async function listAppNotifications(limit = 6) {
  const result = await query(
    `SELECT
       id,
       type,
       entity_type,
       entity_id,
       title,
       message,
       trigger_date,
       birthday_date,
       days_until,
       metadata,
       created_at,
       updated_at
     FROM app_notifications
     WHERE birthday_date >= CURRENT_DATE
     ORDER BY days_until ASC, birthday_date ASC, created_at DESC
     LIMIT $1`,
    [limit],
  );

  return result.rows.map((row) => ({
    id: row.id,
    type: row.type,
    entityType: row.entity_type,
    entityId: row.entity_id,
    title: row.title,
    message: row.message,
    triggerDate: row.trigger_date,
    birthdayDate: row.birthday_date,
    daysUntil: row.days_until,
    metadata: row.metadata || {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

function getGoogleAuth(settings) {
  if (!settings.googleServiceAccountJson || !settings.googleCalendarId) {
    throw new Error("Falta configuracion de Google Calendar.");
  }

  const credentials = JSON.parse(settings.googleServiceAccountJson);
  return new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ["https://www.googleapis.com/auth/calendar"],
  });
}

async function syncBirthdayCalendarEvents() {
  const settings = await getNotificationSettings();

  if (!settings.googleCalendarEnabled) {
    throw new Error("Google Calendar esta deshabilitado en configuracion.");
  }

  const auth = getGoogleAuth(settings);
  const calendar = google.calendar({ version: "v3", auth });
  const birthdays = await getBirthdayPeople();
  const currentYear = new Date().getFullYear();
  let synced = 0;

  for (const birthday of birthdays) {
    const parsedBirthday = parseBirthdayDate(birthday.fechaCumpleanos);
    if (!parsedBirthday) {
      continue;
    }

    const monthDay = formatDate(parsedBirthday).slice(5, 10);
    const startDate = `${currentYear}-${monthDay}`;
    const end = new Date(`${startDate}T00:00:00`);
    end.setDate(end.getDate() + 1);
    const endDate = formatDate(end);

    const titlePrefix = birthday.entityType === "maestro" ? "Cumpleanos Maestro" : "Cumpleanos Staff";
    const eventBody = {
      summary: `${titlePrefix}: ${birthday.nombre}`,
      description: birthday.grupo ? `Aula: ${birthday.grupo}` : "Staff de iglesia",
      start: { date: startDate },
      end: { date: endDate },
      recurrence: ["RRULE:FREQ=YEARLY"],
    };

    const existing = await query(
      `SELECT calendar_event_id
       FROM calendar_birthday_events
       WHERE entity_type = $1 AND entity_id = $2`,
      [birthday.entityType, birthday.entityId],
    );

    if (existing.rows[0]?.calendar_event_id) {
      await calendar.events.update({
        calendarId: settings.googleCalendarId,
        eventId: existing.rows[0].calendar_event_id,
        requestBody: eventBody,
      });
    } else {
      const created = await calendar.events.insert({
        calendarId: settings.googleCalendarId,
        requestBody: eventBody,
      });

      await query(
        `INSERT INTO calendar_birthday_events (entity_type, entity_id, calendar_event_id, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (entity_type, entity_id)
         DO UPDATE SET calendar_event_id = EXCLUDED.calendar_event_id, updated_at = NOW()`,
        [birthday.entityType, birthday.entityId, created.data.id],
      );
    }

    synced += 1;
  }

  return { synced };
}

async function checkClassroomTransitions() {
  try {
    const settings = await getNotificationSettings();
    if (!settings.appEnabled) return;

    const result = await query(
      `SELECT id, nombre, fecha_nacimiento, grupo, grupo_trabajo, turno, responsable, telefono_responsable
       FROM ninos
       WHERE estado = 'activo'`
    );
    
    const today = new Date();
    const todayMonth = today.getMonth();
    const todayDate = today.getDate();

    for (const nino of result.rows) {
      const dob = new Date(nino.fecha_nacimiento);
      if (dob.getMonth() === todayMonth && dob.getDate() === todayDate) {
        const newAge = today.getFullYear() - dob.getFullYear();
        let oldClass = nino.grupo;
        let newClass = null;

        if (newAge === 7 && oldClass === "3-6") {
          newClass = "7-9";
        } else if (newAge === 10 && oldClass === "7-9") {
          newClass = "10-12";
        } else if (newAge === 13 && oldClass === "10-12") {
          newClass = "Graduado / Adolescentes";
        }

        if (newClass) {
          const isGraduated = newAge >= 13;

          if (isGraduated) {
            // Mark as graduated (inactive with note)
            await query(
              "UPDATE ninos SET estado = 'inactivo', grupo = $1 WHERE id = $2",
              [newClass, nino.id]
            );
          } else {
            // Update classroom
            await query(
              "UPDATE ninos SET grupo = $1 WHERE id = $2",
              [newClass, nino.id]
            );
          }

          const title = isGraduated ? `Egreso del ministerio: ${nino.nombre}` : `Cambio de aula: ${nino.nombre}`;
          const message = isGraduated
            ? `El niño(a) ${nino.nombre} cumplió ${newAge} años hoy y ha egresado del ministerio.`
            : `El niño(a) ${nino.nombre} cumplió ${newAge} años hoy y fue movido automáticamente del aula ${oldClass} al aula ${newClass}.`;
          
          await query(
            `INSERT INTO app_notifications (
               type,
               entity_type,
               entity_id,
               title,
               message,
               trigger_date,
               birthday_date,
               days_until,
               metadata,
               updated_at
             ) VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, $6, 0, $7::jsonb, NOW())
             ON CONFLICT (type, entity_type, entity_id, trigger_date) DO NOTHING`,
            [
              "classroom_change",
              "nino",
              nino.id,
              title,
              message,
              nino.fecha_nacimiento,
              JSON.stringify({
                nombre: nino.nombre,
                oldClass,
                newClass,
                newAge,
                graduated: isGraduated
              })
            ]
          );

          if (settings.wasenderEnabled) {
            try {
              const { calcularGrupoDeTurno, getCoordinadoresByGrupo } = require("./coordinadores");
              const grupoTurno = await calcularGrupoDeTurno(new Date());
              const coordinadoresGrupo = await getCoordinadoresByGrupo(grupoTurno);
              const { notifyClassroomChange } = require("./wasender");
              for (const coord of coordinadoresGrupo) {
                await notifyClassroomChange(nino, oldClass, newClass, coord.telefono);
              }

              // Also notify teachers if possible (requires fetching their phones)
              const teachersResult = await query(
                "SELECT nombre, telefono FROM maestros WHERE grupo IN ($1, $2) AND estado = 'activo'",
                [oldClass, newClass]
              );
              const { sendWhatsApp } = require("./wasender");
              for (const teacher of teachersResult.rows) {
                if (teacher.telefono) {
                  await sendWhatsApp(teacher.telefono, message);
                }
              }
            } catch (notifyErr) {
              console.error("[reminders] WhatsApp notification failed:", notifyErr.message);
            }
          }

          console.log(`[reminders] Child ${nino.nombre} (ID: ${nino.id}) moved from ${oldClass} to ${newClass} due to age ${newAge}.`);
        }
      }
    }
  } catch (err) {
    console.error("[reminders] Error en checkClassroomTransitions:", err.message);
  }
}

async function checkEventReminders() {
  try {
    const settings = await getNotificationSettings();
    if (!settings.wasenderEnabled) return;

    const { notifyEventReminder } = require("./wasender");

    // Get active events in the next 7 days
    const eventsRes = await query(
      `SELECT * FROM eventos
       WHERE estado = 'activo'
       AND fecha >= CURRENT_DATE
       AND fecha <= CURRENT_DATE + INTERVAL '7 days'`
    );

    for (const evento of eventsRes.rows) {
      const eventDate = new Date(evento.fecha);
      const daysLeft = daysUntil(eventDate);

      if (daysLeft === 7 || daysLeft === 1) {
        const inscripcionesRes = await query(
          "SELECT * FROM evento_inscripciones WHERE evento_id = $1",
          [evento.id]
        );

        for (const insc of inscripcionesRes.rows) {
          if (insc.telefono_responsable) {
            await notifyEventReminder(
              { ...insc, nombreNino: insc.nombre_nino, telefonoResponsable: insc.telefono_responsable },
              { ...evento, inversion: Number(evento.inversion) },
              daysLeft
            );
          }
        }
      }
    }
  } catch (err) {
    console.error("[reminders] Error en checkEventReminders:", err.message);
  }
}

async function runDailyNotifications() {
  try {
    const birthdayResult = await recalculateAppBirthdayNotifications();
    console.log(`[reminders] Recordatorios de cumpleaños recalculados: ${birthdayResult.created}`);

    await checkClassroomTransitions();
    console.log(`[reminders] Verificación de cambios de aula completada.`);

    await checkEventReminders();
    console.log(`[reminders] Verificación de recordatorios de eventos completada.`);

    const settings = await getNotificationSettings();
    if (settings.wasenderEnabled) {
      const { notifyBirthdayToEncargadoArtes, notifyBirthdayNinoToMaestros, notifyBirthdayNinoToGroup } = require("./wasender");
      const { getWhatsAppGroupForAula } = require("./catalogs");
      
      const today = new Date();
      const todayMonth = today.getMonth();
      const todayDate = today.getDate();
      const BIRTHDAY_DAILY_LIMIT = 10;
      let messagesSent = 0;

      // Declare staffResult and maestrosResult at the outer function level to avoid block scoping reference errors
      let maestrosResult = { rows: [] };
      let staffResult = { rows: [] };

      // ── FLUJO 1A: Cumpleaños de Maestro, Staff o Coordinador → Encargado de Felicitación (rotación mensual) ──
      const { calcularEncargadoDeTurno } = require("./felicitacion");
      const encargadoTurno = await calcularEncargadoDeTurno(new Date());
      const telefonoEncargado = encargadoTurno ? encargadoTurno.telefono : null;

      if (telefonoEncargado) {
        maestrosResult = await query(
          `SELECT id, nombre, telefono, email, fecha_cumpleanos, grupo, es_coordinador_ninos, foto_url
           FROM maestros 
           WHERE estado = 'activo' AND fecha_cumpleanos IS NOT NULL`
        );
        for (const m of maestrosResult.rows) {
          if (messagesSent >= BIRTHDAY_DAILY_LIMIT) break;
          if (m.fecha_cumpleanos) {
            const mDob = new Date(m.fecha_cumpleanos);
            if (mDob.getMonth() === todayMonth && mDob.getDate() === todayDate) {
              const tipo = m.es_coordinador_ninos ? "Coordinador" : "Maestro";
              const yaEnviado = await checkNotificacionEnviada(m.id, 'staff', telefonoEncargado);
              if (yaEnviado) {
                console.log(`[reminders] Cumpleaños de ${tipo} ${m.nombre} ya notificado al Encargado. Saltando.`);
                continue;
              }
              const sent = await notifyBirthdayToEncargadoArtes(m, tipo, telefonoEncargado);
              if (sent) {
                messagesSent++;
                await marcarNotificacionEnviada(m.id, 'staff', telefonoEncargado);
              }
            }
          }
        }

        // Staff birthdays from users table (admin/supervisor/digitador/visualizador accounts)
        staffResult = await query(
          `SELECT u.id, u.nombre, s.telefono, u.email, u.fecha_cumpleanos
           FROM users u
           LEFT JOIN staff s ON u.email = s.email OR u.nombre = s.nombre
           WHERE u.estado = 'activo' AND u.fecha_cumpleanos IS NOT NULL`
        );
        for (const s of staffResult.rows) {
          if (messagesSent >= BIRTHDAY_DAILY_LIMIT) break;
          if (s.fecha_cumpleanos) {
            const sDob = new Date(s.fecha_cumpleanos);
            if (sDob.getMonth() === todayMonth && sDob.getDate() === todayDate) {
              const yaEnviado = await checkNotificacionEnviada(s.id, 'staff', telefonoEncargado);
              if (yaEnviado) {
                console.log(`[reminders] Cumpleaños de Staff ${s.nombre} ya notificado al Encargado. Saltando.`);
                continue;
              }
              const sent = await notifyBirthdayToEncargadoArtes(s, "Staff", telefonoEncargado);
              if (sent) {
                messagesSent++;
                await marcarNotificacionEnviada(s.id, 'staff', telefonoEncargado);
              }
            }
          }
        }
        // Also check the staff table directly for people who might not have a user account
        const directStaffResult = await query(
          `SELECT id, nombre, telefono, fecha_cumpleanos, cargo, foto_url
           FROM staff
           WHERE estado = 'activo' AND fecha_cumpleanos IS NOT NULL
           AND NOT EXISTS (
             SELECT 1 FROM users u
             WHERE (u.email = staff.email OR u.nombre = staff.nombre)
             AND u.estado = 'activo'
           )`
        );
        for (const s of directStaffResult.rows) {
          if (messagesSent >= BIRTHDAY_DAILY_LIMIT) break;
          if (s.fecha_cumpleanos) {
            const sDob = new Date(s.fecha_cumpleanos);
            if (sDob.getMonth() === todayMonth && sDob.getDate() === todayDate) {
              const yaEnviado = await checkNotificacionEnviada(s.id, 'staff', telefonoEncargado);
              if (yaEnviado) {
                console.log(`[reminders] Cumpleaños de Staff ${s.nombre} ya notificado al Encargado. Saltando.`);
                continue;
              }
              const sent = await notifyBirthdayToEncargadoArtes(s, "Staff", telefonoEncargado);
              if (sent) {
                messagesSent++;
                await marcarNotificacionEnviada(s.id, 'staff', telefonoEncargado);
              }
            }
          }
        }

        // ── FLUJO 1A-EXT: Cumpleaños de Miembro de Formación Cristiana → Encargado de Felicitación ──
        const miembrosFormacionResult = await query(
          `SELECT id, nombre, telefono, email, fecha_nacimiento as fecha_cumpleanos
           FROM miembros_formacion
           WHERE estado = 'activo' AND fecha_nacimiento IS NOT NULL`
        );
        for (const mf of miembrosFormacionResult.rows) {
          if (messagesSent >= BIRTHDAY_DAILY_LIMIT) break;
          if (mf.fecha_cumpleanos) {
            const mfDob = new Date(mf.fecha_cumpleanos);
            if (mfDob.getMonth() === todayMonth && mfDob.getDate() === todayDate) {
              const yaEnviado = await checkNotificacionEnviada(mf.id, 'staff', telefonoEncargado);
              if (yaEnviado) {
                console.log(`[reminders] Cumpleaños de Maestro Formación ${mf.nombre} ya notificado al Encargado. Saltando.`);
                continue;
              }
              const sent = await notifyBirthdayToEncargadoArtes(mf, "Maestro Formación", telefonoEncargado);
              if (sent) {
                messagesSent++;
                await marcarNotificacionEnviada(mf.id, 'staff', telefonoEncargado);
              }
            }
          }
        }
      } else {
        console.log("[reminders] No hay encargado de felicitación configurado para este mes. Saltando notificaciones de cumpleaños de maestros/staff.");
      }

      // ── FLUJO 1B: Cumpleaños de Niño → Grupo de WhatsApp de Padres del Aula ──
      const ninosResult = await query(
        `SELECT id, nombre, fecha_nacimiento, grupo, foto_url
         FROM ninos
         WHERE estado = 'activo' AND fecha_nacimiento IS NOT NULL`
      );
      for (const n of ninosResult.rows) {
        if (messagesSent >= BIRTHDAY_DAILY_LIMIT) break;
        if (n.fecha_nacimiento) {
          const nDob = new Date(n.fecha_nacimiento);
          if (nDob.getMonth() === todayMonth && nDob.getDate() === todayDate && n.grupo) {
            // Get the WhatsApp group ID for this child's classroom
            const groupJid = await getWhatsAppGroupForAula(n.grupo);
            if (!groupJid) {
              console.warn(`[reminders] Niño ${n.nombre} (aula ${n.grupo}): No hay grupo de WhatsApp configurado para esta aula. Saltando.`);
              continue;
            }
            const yaEnviado = await checkNotificacionEnviada(n.id, 'nino', groupJid);
            if (yaEnviado) {
              console.log(`[reminders] Cumpleaños de ${n.nombre} ya notificado al grupo ${groupJid}. Saltando.`);
              continue;
            }
            const sent = await notifyBirthdayNinoToGroup(n, groupJid);
            if (sent) {
              messagesSent++;
              await marcarNotificacionEnviada(n.id, 'nino', groupJid);
            }
          }
        }
      }

      // ── PUSH: Cumpleaños de Niños → Maestros del aula + Coordinadores ──
      try {
        const { enviarPush, getUsuarioIdsByGrupo } = require("./push");
        for (const n of ninosResult.rows) {
          if (n.fecha_nacimiento) {
            const nDob = new Date(n.fecha_nacimiento);
            if (nDob.getMonth() === todayMonth && nDob.getDate() === todayDate && n.grupo) {
              const recipientIds = await getUsuarioIdsByGrupo(n.grupo);
              for (const rid of recipientIds) {
                await enviarPush(rid, `🎂 Cumpleaños: ${n.nombre}`, `${n.nombre} del aula ${n.grupo} cumple años hoy. No olvides felicitarle!`);
              }
            }
          }
        }
      } catch (pushErr) {
        console.error("[reminders] Error enviando push de cumpleaños de niños:", pushErr.message);
      }

      // ── PUSH: Cumpleaños de Staff/Maestro → Admin/Supervisor ──
      try {
        const { enviarPush } = require("./push");
        const encargadoResult = await query(
          "SELECT id FROM users WHERE (role = 'admin' OR role = 'supervisor') AND estado = 'activo'"
        );
        // Staff birthday push
        for (const s of staffResult.rows) {
          if (s.fecha_cumpleanos) {
            const sDob = new Date(s.fecha_cumpleanos);
            if (sDob.getMonth() === todayMonth && sDob.getDate() === todayDate) {
              for (const enc of encargadoResult.rows) {
                await enviarPush(enc.id, `🎂 Cumpleaños Staff: ${s.nombre}`, `${s.nombre} (Staff) cumple años hoy. Prepara su arte de felicitación.`);
              }
            }
          }
        }
        // Maestro birthday push
        for (const m of maestrosResult.rows) {
          if (m.fecha_cumpleanos) {
            const mDob = new Date(m.fecha_cumpleanos);
            if (mDob.getMonth() === todayMonth && mDob.getDate() === todayDate) {
              for (const enc of encargadoResult.rows) {
                const tipo = m.es_coordinador_ninos ? "Coordinador" : "Maestro";
                await enviarPush(enc.id, `🎂 Cumpleaños ${tipo}: ${m.nombre}`, `${m.nombre} (${tipo} del aula ${m.grupo || "N/A"}) cumple años hoy.`);
              }
            }
          }
        }
        // Maestro Formación birthday push
        const miembrosFormacionResult = await query(
          `SELECT id, nombre, fecha_nacimiento as fecha_cumpleanos
           FROM miembros_formacion
           WHERE estado = 'activo' AND fecha_nacimiento IS NOT NULL`
        );
        for (const mf of miembrosFormacionResult.rows) {
          if (mf.fecha_cumpleanos) {
            const mfDob = new Date(mf.fecha_cumpleanos);
            if (mfDob.getMonth() === todayMonth && mfDob.getDate() === todayDate) {
              for (const enc of encargadoResult.rows) {
                await enviarPush(enc.id, `🎂 Cumpleaños Maestro Formación: ${mf.nombre}`, `${mf.nombre} (Maestro Formación) cumple años hoy. Prepara su arte de felicitación.`);
              }
            }
          }
        }
      } catch (pushErr) {
        console.error("[reminders] Error enviando push de cumpleaños de staff/maestro:", pushErr.message);
      }

      console.log(`[reminders] Cumpleaños WhatsApp: ${messagesSent} mensajes enviados (límite: ${BIRTHDAY_DAILY_LIMIT})`);
    }
  } catch (error) {
    console.error("[reminders] Error en ejecución de notificaciones diarias:", error);
  }
}

function getDelayUntilNextRun(now = new Date()) {
  const next = new Date(now);
  next.setHours(DAILY_REFRESH_HOUR, 0, 0, 0);

  if (next <= now) {
    next.setDate(next.getDate() + 1);
  }

  return next.getTime() - now.getTime();
}

function scheduleDailyBirthdayReminderRefresh() {
  let timeoutId = null;

  const runAndSchedule = async () => {
    try {
      await runDailyNotifications();
    } catch (error) {
      console.error("[reminders] Error en runDailyNotifications:", error.message);
    } finally {
      const delay = getDelayUntilNextRun();
      timeoutId = setTimeout(runAndSchedule, delay);
    }
  };

  // NO ejecutar inmediatamente al arrancar: programar primera ejecución para las 6 AM
  const initialDelay = getDelayUntilNextRun();
  timeoutId = setTimeout(runAndSchedule, initialDelay);

  return () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  };
}

async function checkNotificacionEnviada(personaId, tipoPersona, destinatarioTelefono) {
  const result = await query(
    "SELECT 1 FROM notificaciones_cumpleanos_enviadas WHERE persona_id = $1 AND tipo_persona = $2 AND fecha = CURRENT_DATE AND destinatario_telefono = $3",
    [personaId, tipoPersona, destinatarioTelefono]
  );
  return result.rows.length > 0;
}

async function marcarNotificacionEnviada(personaId, tipoPersona, destinatarioTelefono) {
  await query(
    "INSERT INTO notificaciones_cumpleanos_enviadas (persona_id, tipo_persona, fecha, destinatario_telefono) VALUES ($1, $2, CURRENT_DATE, $3) ON CONFLICT DO NOTHING",
    [personaId, tipoPersona, destinatarioTelefono]
  );
}

module.exports = {
  getNotificationSettings,
  updateNotificationSettings,
  listUpcomingBirthdays,
  recalculateAppBirthdayNotifications,
  listAppNotifications,
  syncBirthdayCalendarEvents,
  scheduleDailyBirthdayReminderRefresh,
  checkClassroomTransitions,
  runDailyNotifications,
};
