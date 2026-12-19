const Paciente = require("../models/Paciente");

const limpiar = (valor) =>
  valor === undefined || valor === null ? "" : String(valor).trim();

/**
 * Repara fichas antiguas/de invitados que quedaron sin usuario.
 * Regla del consultorio: usuario = cédula (o email) y contraseña = cédula.
 */
const repararUsuariosPacientes = async () => {
  const pacientes = await Paciente.find({
    $or: [
      { usuario: { $exists: false } },
      { usuario: null },
      { usuario: { $regex: /^\s*$/ } },
    ],
  });

  let reparados = 0;

  for (const paciente of pacientes) {
    const dni = limpiar(paciente.dni);
    const email = limpiar(paciente.email);
    const telefono = limpiar(paciente.telefono);
    const usuario = dni || email;

    if (!usuario) continue;

    const password = dni || telefono || usuario;
    const passwordAnterior = paciente.password;

    try {
      paciente.usuario = usuario;
      paciente.password = password;
      paciente.updated_at = new Date();
      await paciente.save();
      reparados += 1;
    } catch (error) {
      console.error(
        `No se pudo reparar el usuario del paciente ${paciente._id}:`,
        error.message
      );

      // Si la contraseña choca con el índice único, al menos completar usuario
      // conservando la contraseña anterior.
      try {
        paciente.usuario = usuario;
        paciente.password = passwordAnterior;
        paciente.updated_at = new Date();
        await paciente.save();
        reparados += 1;
      } catch (errorUsuario) {
        console.error(
          `No se pudo completar el usuario del paciente ${paciente._id}:`,
          errorUsuario.message
        );
      }
    }
  }

  if (reparados > 0) {
    console.log(
      `Usuarios de pacientes reparados automáticamente: ${reparados}`
    );
  }

  return reparados;
};

module.exports = {
  repararUsuariosPacientes,
};
