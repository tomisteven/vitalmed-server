const path = require("path");
const mongoose = require("mongoose");
const Paciente = require("../models/Paciente");
const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const BUCKET_NAME = "dicom-medical";
const REGION = process.env.AWS_REGION;

const s3 = new S3Client({
  region: REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

const obtenerKeyDesdeUrl = (urlArchivo = "") => {
  try {
    const url = new URL(urlArchivo);
    return decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch (error) {
    return "";
  }
};

const obtenerNombreDescarga = (documento, key) => {
  const nombre =
    documento.originalFilename ||
    documento.nombreArchivo ||
    path.basename(key) ||
    "archivo";

  return String(nombre).replace(/["\\\r\n]/g, "_");
};

const construirContentDisposition = (nombre) => {
  const ascii = nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "_")
    .replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(nombre);

  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
};

// Genera una URL firmada de S3 que fuerza la descarga del documento.
const obtenerUrlDescargaDocumento = async (req, res) => {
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

    const key =
      obtenerKeyDesdeUrl(documento.urlArchivo) ||
      documento.originalFilename;

    if (!key) {
      return res.status(400).json({
        message: "El documento no tiene un archivo asociado.",
      });
    }

    const nombreArchivo = obtenerNombreDescarga(documento, key);
    const command = new GetObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      ResponseContentDisposition: construirContentDisposition(nombreArchivo),
    });

    const url = await getSignedUrl(s3, command, { expiresIn: 300 });

    return res.status(200).json({
      message: "URL de descarga generada.",
      url,
      nombreArchivo,
    });
  } catch (error) {
    console.error("Error al generar la descarga del documento:", error);
    return res.status(500).json({
      message: "No se pudo preparar la descarga del archivo.",
    });
  }
};

module.exports = {
  obtenerUrlDescargaDocumento,
};
