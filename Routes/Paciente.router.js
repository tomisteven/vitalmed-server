const Router = require("express");
const { asureAuth } = require("../middlewares/authenticated");

const {
  getPacientes,
  getPaciente,
  getPacientesShort,
  createPaciente,
  deletePaciente,
  updatePaciente,
  getDocumentsGroupedByName,
  getDoctoresAsignados,
  asignarDoctorAPaciente,
  agregarNotasAlPaciente,
  editarNotaDelPaciente,
  eliminarNotasDelPaciente,
  eliminarDoctorDePaciente,
} = require("../controllers/Paciente.controller.js");

const {
  obtenerPreviewVideo,
} = require("../controllers/VideoPreview.controller.js");

const {
  obtenerUrlDescargaDocumento,
} = require("../controllers/Descarga.controller.js");

const app = Router();

// Paciente Controller

app.get("/pacientes", asureAuth, getPacientes);
app.get("/pacientes/short", asureAuth, getPacientesShort);
app.get("/paciente/:id", asureAuth, getPaciente);
app.post("/paciente", asureAuth, createPaciente);
app.get("/paciente/:id/doctores", asureAuth, getDoctoresAsignados);
app.patch("/paciente/:id", asureAuth, updatePaciente);
app.post("/paciente/:id/asignar-doctor", asureAuth, asignarDoctorAPaciente);
app.delete("/paciente/:id", asureAuth, deletePaciente);
app.get("/paciente/:id/documentos", asureAuth, getDocumentsGroupedByName);
app.post(
  "/paciente/:id/documento/:idDoc/preview-video",
  asureAuth,
  obtenerPreviewVideo
);
app.get(
  "/paciente/:id/documento/:idDoc/descargar",
  asureAuth,
  obtenerUrlDescargaDocumento
);
app.post("/paciente/:id/agregar-nota", asureAuth, agregarNotasAlPaciente);
app.patch("/paciente/:id/editar-nota", asureAuth, editarNotaDelPaciente);

app.delete("/paciente/:id/eliminar-nota", asureAuth, eliminarNotasDelPaciente);
app.delete(
  "/paciente/:id/eliminar-doctor",
  asureAuth,
  eliminarDoctorDePaciente
);

module.exports = app;
