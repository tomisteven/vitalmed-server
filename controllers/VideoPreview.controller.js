const path = require("path");
const mongoose = require("mongoose");
const Paciente = require("../models/Paciente");
const { generarPreviewVideo } = require("../utils/videoPreview");

const EXTENSIONES_VIDEO = [
  ".mp4",
  ".webm",
  ".avi",
  ".mkv",
  ".mov",
  ".m4v",
  ".wmv",
  ".flv",
  ".mpg",
  ".mpeg",
];

// Devuelve una versión reproducible del video de un documento del paciente.
// Los AVI/MKV se convierten a MP4 y se guardan en S3 para reutilizarlos.
const obtenerPreviewVideo = async (req, res) => {
  try {
    const { id, idDoc } = req.params;

    if (
      !mongoose.Types.ObjectId.isValid(id) ||
      !mongoose.Types.ObjectId.isValid(idDoc)
    ) {
      return res.status(400).json({ message: "ID inválido." });
    }

    const paciente = await Paciente.findById(id);
    if (!paciente) {
      return res.status(404).json({ message: "Paciente no encontrado." });
    }

    const documento = paciente.documentos.find(
      (doc) => doc._id.toString() === idDoc
    );

    if (!documento) {
      return res.status(404).json({ message: "Documento no encontrado." });
    }

    if (!documento.urlArchivo) {
      return res.status(400).json({
        message: "El documento no tiene un archivo asociado.",
      });
    }

    const extension = path
      .extname(documento.originalFilename || documento.urlArchivo)
      .toLowerCase();

    if (!EXTENSIONES_VIDEO.includes(extension)) {
      return res.status(400).json({
        message: "El documento no es un video.",
      });
    }

    if ([".mp4", ".webm"].includes(extension)) {
      return res.status(200).json({
        message: "El video ya está en un formato reproducible.",
        url: documento.urlArchivo,
        convertido: false,
        cacheado: true,
      });
    }

    const resultado = await generarPreviewVideo({
      documentoId: idDoc,
      urlArchivo: documento.urlArchivo,
      nombreOriginal: documento.originalFilename,
    });

    return res.status(200).json({
      message: resultado.cacheado
        ? "Vista previa disponible."
        : "Video convertido correctamente.",
      ...resultado,
    });
  } catch (error) {
    console.error("Error al preparar la vista previa del video:", error);
    return res.status(500).json({
      message:
        error.message ||
        "No se pudo preparar la vista previa del video. Podés descargarlo o abrirlo original.",
      codigo: error.codigo || "DESCONOCIDO",
    });
  }
};

module.exports = {
  obtenerPreviewVideo,
};
