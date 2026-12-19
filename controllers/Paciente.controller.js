const Doctor = require("../models/Doctor");
const Paciente = require("../models/Paciente");
const Turno = require("../models/Turno");
const mongoose = require("mongoose");

const CAMPOS_PACIENTE = [
    "nombre",
    "usuario",
    "edad",
    "fechaNacimiento",
    "email",
    "dni",
    "password",
    "obraSocial",
    "telefono",
    "direccion",
    "localidad",
    "provincia",
    "nacimiento",
    "pais",
    "estado",
    "motivoBaja",
    "observaciones",
];

const ESCAPAR_REGEX = (valor = "") =>
    String(valor).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const limpiarTexto = (valor = "") =>
    valor === undefined || valor === null ? "" : String(valor).trim();

const normalizarNombre = (valor = "") =>
    limpiarTexto(valor).replace(/\s+/g, " ");

const normalizarFecha = (valor) => {
    if (valor === undefined || valor === null || valor === "") {
        return { valida: true, valor: undefined };
    }

    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) {
        return { valida: false, valor: undefined };
    }

    return { valida: true, valor: fecha };
};

const buscarUsuarioDuplicado = (usuario, idExcluir) => {
    const filtro = {
        usuario: new RegExp(`^${ESCAPAR_REGEX(usuario)}$`, "i"),
    };

    if (idExcluir) {
        filtro._id = { $ne: idExcluir };
    }

    return Paciente.findOne(filtro);
};

const getPacientes = async (req, res) => {
  try {
    const pacientes = await Paciente.find();
    res.json(pacientes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const eliminarDoctorDePaciente = async (req, res) => {
  try {
    const { id } = req.params; // ID del paciente desde los parámetros de la URL
    const { idDoctor } = req.body; // ID del doctor a eliminar

    // Buscar el paciente por ID
    const paciente = await Paciente.findById(id);
    const doctor = await Doctor.findById(idDoctor);
    // Verificar si el doctor existe
    if (!doctor) {
      return res.status(404).json({ message: "Doctor no encontrado" });
    }

    // Verificar si el paciente existe
    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado" });
    }

    // Eliminar el doctor de la lista de doctores asignados al paciente
    paciente.doctoresAsignados = paciente.doctoresAsignados.filter(
      (doctorId) => doctorId.toString() !== idDoctor
    );

    // Eliminar el paciente de la lista de pacientes asignados al doctor
    doctor.pacientes = doctor.pacientes.filter(
      (pacienteId) => pacienteId.toString() !== id
    );

    // Guardar los cambios en la base de datos
    await paciente.save();
    await doctor.save();

    res.json({ message: "Doctor eliminado del paciente", ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

const eliminarNotasDelPaciente = async (req, res) => {
  try {
    const { id } = req.params; // ID del paciente desde los parámetros de la URL
    const { idNota } = req.body; // ID de la nota a eliminar

    // Buscar el paciente por ID
    const paciente = await Paciente.findById(id);

    // Verificar si el paciente existe
    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado" });
    }

    // Eliminar la nota del paciente
    paciente.notas = paciente.notas.filter(
      (nota) => nota._id.toString() !== idNota
    );

    // Guardar los cambios en la base de datos
    await paciente.save();

    res.json({ message: "Nota eliminada del paciente", ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

const editarNotaDelPaciente = async (req, res) => {
  try {
    const { id } = req.params; // ID del paciente
    const { idNota, nota } = req.body; // ID de la nota y nuevo texto

    if (!idNota || !nota) {
      return res.status(400).json({ message: "Faltan datos", ok: false });
    }

    const paciente = await Paciente.findById(id);

    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado", ok: false });
    }

    const notaObj = paciente.notas.id(idNota);

    if (!notaObj) {
      return res.status(404).json({ message: "Nota no encontrada", ok: false });
    }

    notaObj.nota = nota;

    await paciente.save();

    res.json({ message: "Nota editada correctamente", ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

const agregarNotasAlPaciente = async (req, res) => {
  try {
    const { id } = req.params; // ID del paciente desde los parámetros de la URL
    const { nota, author } = req.body; // Nota a agregar

    // Buscar el paciente por ID
    const paciente = await Paciente.findById(id);

    // Verificar si el paciente existe
    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado" });
    }

    // Agregar la nota al paciente
    paciente.notas.push({ nota, author });

    // Guardar los cambios en la base de datos
    await paciente.save();

    res.json({ message: "Nota agregada al paciente", ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

const updatePaciente = async (req, res) => {
  try {
    const paciente = await Paciente.findById(req.params.id);

    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado", ok: false });
    }

    const body = req.body || {};
    const datos = {};

    CAMPOS_PACIENTE.forEach((campo) => {
      if (body[campo] !== undefined && body[campo] !== null) {
        datos[campo] = body[campo];
      }
    });

    Object.keys(datos).forEach((campo) => {
      if (typeof datos[campo] === "string") {
        datos[campo] = datos[campo].trim();
      }
    });

    if (datos.nombre !== undefined) {
      datos.nombre = normalizarNombre(datos.nombre);
      if (!datos.nombre) {
        return res.status(400).json({
          message: "El nombre del paciente es obligatorio.",
          ok: false,
        });
      }
    }

    const dniAnterior = limpiarTexto(paciente.dni);
    const dni = datos.dni !== undefined ? limpiarTexto(datos.dni) : dniAnterior;

    if (datos.dni !== undefined && !dni) {
      return res.status(400).json({
        message: "La cédula de identidad es obligatoria.",
        ok: false,
      });
    }

    if (dni) {
      datos.dni = dni;
    }

    if (datos.fechaNacimiento !== undefined) {
      const fecha = normalizarFecha(datos.fechaNacimiento);
      if (!fecha.valida) {
        return res.status(400).json({
          message: "La fecha de nacimiento no es válida.",
          ok: false,
        });
      }

      if (fecha.valor) {
        datos.fechaNacimiento = fecha.valor;
      } else {
        delete datos.fechaNacimiento;
      }
    }

    if (datos.nacimiento !== undefined) {
      const fecha = normalizarFecha(datos.nacimiento);
      if (!fecha.valida) {
        return res.status(400).json({
          message: "La fecha de nacimiento no es válida.",
          ok: false,
        });
      }

      if (fecha.valor) {
        datos.nacimiento = fecha.valor;
      } else {
        delete datos.nacimiento;
      }
    }

    if (datos.password !== undefined) {
      const password = limpiarTexto(datos.password);
      if (password) {
        datos.password = password;
      } else {
        delete datos.password;
      }
    }

    // Si la contraseña era la cédula anterior y se corrigió la cédula,
    // mantener la regla de que la contraseña sea la cédula.
    if (
      datos.password === undefined &&
      dni &&
      dni !== dniAnterior &&
      limpiarTexto(paciente.password) === dniAnterior
    ) {
      datos.password = dni;
    }

    const email =
      datos.email !== undefined
        ? limpiarTexto(datos.email)
        : limpiarTexto(paciente.email);

    if (datos.email !== undefined) {
      datos.email = email;
    }

    const usuarioAnterior = limpiarTexto(paciente.usuario);
    let usuarioFinal =
      datos.usuario !== undefined
        ? limpiarTexto(datos.usuario)
        : usuarioAnterior;

    if (
      datos.usuario === undefined &&
      usuarioAnterior &&
      usuarioAnterior === dniAnterior &&
      dni !== dniAnterior
    ) {
      usuarioFinal = dni || email;
    }

    if (!usuarioFinal) {
      usuarioFinal = dni || email;
    }

    if (!usuarioFinal) {
      return res.status(400).json({
        message: "Debe indicar un usuario, cédula o email.",
        ok: false,
      });
    }

    datos.usuario = usuarioFinal;

    if (dni && dni !== dniAnterior) {
      const existeDni = await Paciente.findOne({
        _id: { $ne: paciente._id },
        dni,
      });

      if (existeDni) {
        return res.status(400).json({
          message: "Ya existe un paciente con ese DNI.",
          ok: false,
        });
      }
    }

    if (
      !usuarioAnterior ||
      usuarioFinal.toLowerCase() !== usuarioAnterior.toLowerCase()
    ) {
      const existeUsuario = await buscarUsuarioDuplicado(
        usuarioFinal,
        paciente._id
      );

      if (existeUsuario) {
        return res.status(400).json({
          message: "Ya existe un paciente con ese usuario.",
          ok: false,
        });
      }
    }

    Object.assign(paciente, datos);
    paciente.updated_at = new Date();
    await paciente.save();

    return res.json({
      message: "Paciente actualizado",
      ok: true,
      paciente,
    });
  } catch (error) {
    if (error?.code === 11000) {
      const campo = Object.keys(error.keyPattern || {})[0];

      if (campo === "password") {
        return res.status(400).json({
          message:
            "La contraseña ya está en uso. Probá con otra o dejá vacío para usar la cédula.",
          ok: false,
        });
      }

      return res.status(400).json({
        message: "Ya existe un paciente con esos datos.",
        ok: false,
      });
    }

    return res.status(500).json({ message: error.message, ok: false });
  }
};

const asignarDoctorAPaciente = async (req, res) => {
  try {
    const { id } = req.params; // ID del paciente desde los parámetros de la URL
    const { idDoctores } = req.body;
    const paciente = await Paciente.findById(id);
    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado" });
    }

    // Verificar si el paciente ya tiene doctores asignados
    const doctorYaAsignado = paciente.doctoresAsignados.some((doctorId) =>
      idDoctores.includes(doctorId.toString())
    );
    // Si el paciente ya tiene el doctor asignado, no se puede volver a asignar

    if (doctorYaAsignado) {
      return res.status(400).json({ message: "Doctor ya asignado", ok: false });
    }

    // Asignar el doctor al paciente
    idDoctores.forEach(async (doctorId) => {
      paciente.doctoresAsignados.push(doctorId);
    });

    // Asignar el paciente al doctor
    for (const doctorId of idDoctores) {
      const doctor = await Doctor.findById(doctorId);
      if (!doctor) {
        return res.status(404).json({ message: "Doctor no encontrado" });
      }

      // Verificar si el paciente ya está asignado al doctor
      const pacienteYaAsignado = doctor.pacientes.some(
        (pacienteId) => pacienteId.toString() === id
      );
      if (pacienteYaAsignado) {
        return res
          .status(400)
          .json({ message: "Paciente ya asignado", ok: false });
      } else {
        doctor.pacientes.push(id);
        await doctor.save();
      }

      // Si el paciente ya está asignado al doctor, no se puede volver a asignar
    }

    // Verificar si la asignación fue exitosa
    const pacienteActualizado = await Paciente.findById(id).populate(
      "doctoresAsignados"
    );

    if (!pacienteActualizado) {
      return res.status(404).json({ message: "Paciente no encontrado" });
    }

    // Responder con la lista de doctores asignados al paciente
    await paciente.save();

    res.json({
      message: "Doctor asignado al paciente",
      ok: true,
      doctoresPaciente: paciente.doctoresAsignados,
    });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

const getDoctoresAsignados = async (req, res) => {
  try {
    const paciente = await Paciente.findById(req.params.id).populate(
      "doctoresAsignados"
    );
    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado" });
    }

    let doctores = [];

    // Verificar si el paciente tiene doctores asignados
    if (paciente.doctoresAsignados.length === 0) {
      doctores = [];
    } else {
      doctores = paciente.doctoresAsignados;
    }

    res.json({
      message: "Doctores asignados al paciente",
      doctoresAsignados: doctores,
      ok: true,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getPaciente = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ ok: false, message: "ID inválido" });
    }

    const paciente = await Paciente.findById(req.params.id).populate(
      "doctoresAsignados", "nombre"
    );

    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado", ok: false });
    }

    // Buscar turnos asignados al paciente
    const turnosAsignados = await Turno.find({ paciente: req.params.id })
      .populate("doctor", "nombre especialidad telefono email")
      .populate("estudio", "tipo precio aclaraciones")
      .sort({ fecha: 1 });

    // Agrupar documentos por nombre de archivo
    const documents = paciente.documentos.reduce((acc, documento) => {
      // Verificar si ya existe un grupo para este nombre de archivo
      const existingGroup = acc.find(
        (group) => group.nombreArchivo === documento.nombreArchivo
      );

      if (existingGroup) {
        // Si existe, agregar el documento al grupo
        existingGroup.archivos.push(documento);
      } else {
        // Si no existe, crear un nuevo grupo
        acc.push({
          nombreArchivo: documento.nombreArchivo,
          archivos: [documento],
        });
      }

      return acc;
    }, []);

    res.json({
      paciente,
      documentosAgrupados: documents,
      doctoresAsignados: paciente.doctoresAsignados,
      turnosAsignados: turnosAsignados,
      message: "Paciente encontrado",
      ok: true,
    });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

const createPaciente = async (req, res) => {
  try {
    const body = req.body || {};
    const nombre = normalizarNombre(body.nombre);
    const dni = limpiarTexto(body.dni);
    const email = limpiarTexto(body.email);
    const telefono = limpiarTexto(body.telefono);

    if (!nombre) {
      return res.status(400).json({
        message: "El nombre del paciente es obligatorio.",
        ok: false,
      });
    }

    if (!dni) {
      return res.status(400).json({
        message: "La cédula de identidad es obligatoria.",
        ok: false,
      });
    }

    const usuario = limpiarTexto(body.usuario) || dni || email;

    if (!usuario) {
      return res.status(400).json({
        message: "Debe indicar un usuario, cédula o email.",
        ok: false,
      });
    }

    const password = limpiarTexto(body.password) || dni;

    if (!password) {
      return res.status(400).json({
        message: "No se pudo definir la contraseña del paciente.",
        ok: false,
      });
    }

    const pacienteExistente = await Paciente.findOne({ dni });
    if (pacienteExistente) {
      return res.status(400).json({
        message: "Ya existe un paciente con ese DNI.",
        ok: false,
      });
    }

    const usuarioExistente = await buscarUsuarioDuplicado(usuario);
    if (usuarioExistente) {
      return res.status(400).json({
        message: "Ya existe un paciente con ese usuario.",
        ok: false,
      });
    }

    const payload = {};
    CAMPOS_PACIENTE.forEach((campo) => {
      if (body[campo] !== undefined && body[campo] !== null) {
        payload[campo] =
          typeof body[campo] === "string" ? body[campo].trim() : body[campo];
      }
    });

    payload.nombre = nombre;
    payload.dni = dni;
    payload.email = email;
    payload.telefono = telefono;
    payload.usuario = usuario;
    payload.password = password;
    payload.rol = "Paciente";

    if (payload.fechaNacimiento !== undefined) {
      const fecha = normalizarFecha(payload.fechaNacimiento);
      if (!fecha.valida) {
        return res.status(400).json({
          message: "La fecha de nacimiento no es válida.",
          ok: false,
        });
      }

      if (fecha.valor) {
        payload.fechaNacimiento = fecha.valor;
      } else {
        delete payload.fechaNacimiento;
      }
    }

    if (payload.nacimiento !== undefined) {
      const fecha = normalizarFecha(payload.nacimiento);
      if (!fecha.valida) {
        return res.status(400).json({
          message: "La fecha de nacimiento no es válida.",
          ok: false,
        });
      }

      if (fecha.valor) {
        payload.nacimiento = fecha.valor;
      } else {
        delete payload.nacimiento;
      }
    }

    const paciente = new Paciente(payload);
    await paciente.save();

    return res.status(201).json({
      message: "Paciente creado",
      paciente,
      ok: true,
    });
  } catch (error) {
    if (error?.code === 11000) {
      const campo = Object.keys(error.keyPattern || {})[0];

      if (campo === "password") {
        return res.status(400).json({
          message:
            "La contraseña ya está en uso. Probá con otra o dejá vacío para usar la cédula.",
          ok: false,
        });
      }

      return res.status(400).json({
        message: "Ya existe un paciente con esos datos.",
        ok: false,
      });
    }

    return res.status(500).json({ message: error.message, ok: false });
  }
};

const deletePaciente = async (req, res) => {
  try {
    await Paciente.findByIdAndDelete(req.params.id);
    res.json({ message: "Paciente eliminado", ok: true });
  } catch (error) {
    res.status(500).json({ message: error.message, ok: false });
  }
};

async function getDocumentsGroupedByName(req, res) {
  try {
    // Obtener el ID del usuario desde los parámetros de la URL
    const { id } = req.params;

    // Buscar el usuario por ID en la base de datos
    const user = await Paciente.findById(id);

    // Verificar si el usuario existe
    if (!user) {
      return res.status(404).json({ message: "Usuario no encontrado" });
    }

    // Agrupar documentos por nombre de archivo
    const documents = user.documentos.reduce((acc, documento) => {
      // Verificar si ya existe un grupo para este nombre de archivo
      const existingGroup = acc.find(
        (group) => group.nombreArchivo === documento.nombreArchivo
      );

      if (existingGroup) {
        // Si existe, agregar el documento al grupo
        existingGroup.archivos.push(documento);
      } else {
        // Si no existe, crear un nuevo grupo
        acc.push({
          nombreArchivo: documento.nombreArchivo,
          archivos: [documento],
        });
      }

      return acc;
    }, []);

    // Devolver los documentos agrupados
    return res.json(documents);
  } catch (error) {
    console.error("Error al obtener documentos:", error);
    return res.status(500).json({ message: "Error interno del servidor" });
  }
}

const getPacientesShort = async (req, res) => {
  try {
    const pacientes = await Paciente.find().select("nombre dni");
    res.json(pacientes);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getPacientes,
  getPaciente,
  createPaciente,
  deletePaciente,
  updatePaciente,
  getDocumentsGroupedByName,
  getDoctoresAsignados,
  asignarDoctorAPaciente,
  agregarNotasAlPaciente,
  editarNotaDelPaciente,
  eliminarDoctorDePaciente,
  eliminarNotasDelPaciente,
  getPacientesShort,
};
