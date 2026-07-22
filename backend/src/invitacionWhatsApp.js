const { query } = require("./db");
const { getWhatsAppGroupForAula } = require("./catalogs");
const { enviarWhatsApp, generateGroupInviteLink } = require("./whatsapp");

async function yaFueInvitado(telefono, aula) {
  const result = await query(
    `SELECT 1 FROM invitaciones_grupo_enviadas WHERE telefono = $1 AND aula = $2 LIMIT 1`,
    [telefono, aula]
  );
  return result.rows.length > 0;
}

async function registrarInvitacion(telefono, aula, ninoId) {
  await query(
    `INSERT INTO invitaciones_grupo_enviadas (telefono, aula, nino_id) VALUES ($1, $2, $3)
     ON CONFLICT (telefono, aula) DO NOTHING`,
    [telefono, aula, ninoId || null]
  );
}

async function enviarInvitacionSiCorresponde(nino) {
  try {
    const telefono = nino.telefonoResponsable;
    const aula = nino.grupo;

    if (!telefono) {
      console.log(`[invitacionWhatsApp] Niño ${nino.id} (${nino.nombre}): sin teléfono de responsable, se omite`);
      return;
    }

    const groupId = await getWhatsAppGroupForAula(aula);
    if (!groupId) {
      console.log(`[invitacionWhatsApp] Niño ${nino.id} (${nino.nombre}): aula "${aula}" no tiene grupo de WhatsApp configurado, se omite`);
      return;
    }

    const yaInvitado = await yaFueInvitado(telefono, aula);
    if (yaInvitado) {
      console.log(`[invitacionWhatsApp] Niño ${nino.id} (${nino.nombre}): el responsable ${telefono} ya fue invitado al aula "${aula}", se omite`);
      return;
    }

    const inviteLink = await generateGroupInviteLink(groupId);
    if (!inviteLink) {
      console.error(`[invitacionWhatsApp] Niño ${nino.id} (${nino.nombre}): no se pudo generar el link de invitación para el grupo ${groupId}`);
      return;
    }

    const mensaje = `👋 ¡Bienvenido/a! Te invitamos a unirte al grupo de WhatsApp de padres del Aula ${aula} para recibir noticias y actualizaciones de tu hijo/a. Únete aquí: ${inviteLink}`;

    const enviado = await enviarWhatsApp(telefono, mensaje, "Invitación grupo");
    if (enviado) {
      await registrarInvitacion(telefono, aula, nino.id);
      console.log(`[invitacionWhatsApp] Invitación enviada exitosamente a ${telefono} para el aula "${aula}" (niño ${nino.id})`);
    } else {
      console.error(`[invitacionWhatsApp] Falló el envío a ${telefono} para el aula "${aula}" (niño ${nino.id})`);
    }
  } catch (err) {
    console.error(`[invitacionWhatsApp] Error inesperado al procesar niño ${nino?.id}:`, err.message);
  }
}

module.exports = { enviarInvitacionSiCorresponde };