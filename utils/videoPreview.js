const fs = require("fs");
const os = require("os");
const path = require("path");
const { pipeline } = require("stream/promises");
const { execFile } = require("child_process");
const { promisify } = require("util");
const {
  S3Client,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
} = require("@aws-sdk/client-s3");

const execFileAsync = promisify(execFile);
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

const objetoExiste = async (key) => {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: key }));
    return true;
  } catch (error) {
    if (
      error?.name === "NotFound" ||
      error?.$metadata?.httpStatusCode === 404
    ) {
      return false;
    }
    throw error;
  }
};

const descargarDeS3 = async (key, destino) => {
  const respuesta = await s3.send(
    new GetObjectCommand({ Bucket: BUCKET_NAME, Key: key })
  );

  if (!respuesta.Body) {
    throw new Error("S3 no devolvió el contenido del video.");
  }

  await pipeline(respuesta.Body, fs.createWriteStream(destino));
};

const obtenerRutaFfmpeg = () => {
  if (process.env.FFMPEG_PATH) {
    return process.env.FFMPEG_PATH;
  }

  try {
    return require("ffmpeg-static");
  } catch (error) {
    return "ffmpeg";
  }
};

const convertirAmp4 = async (entrada, salida) => {
  const ffmpegPath = obtenerRutaFfmpeg();

  const argumentos = [
    "-y",
    "-i",
    entrada,
    "-map",
    "0:v:0",
    "-map",
    "0:a?",
    "-vf",
    "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-crf",
    "23",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-movflags",
    "+faststart",
    salida,
  ];

  await execFileAsync(ffmpegPath, argumentos, {
    timeout: 10 * 60 * 1000,
    maxBuffer: 10 * 1024 * 1024,
    windowsHide: true,
  });
};

const subirAS3 = async (key, archivo) => {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: key,
      Body: fs.createReadStream(archivo),
      ContentType: "video/mp4",
      ACL: "public-read",
      CacheControl: "public, max-age=86400",
    })
  );
};

const urlPublica = (key) =>
  `https://${BUCKET_NAME}.s3.${REGION}.amazonaws.com/${key}`;

/**
 * Devuelve una URL MP4 reproducible para un video alojado en S3.
 * Si ya existe la versión convertida, la reutiliza.
 */
const generarPreviewVideo = async ({ documentoId, urlArchivo, nombreOriginal }) => {
  const keyOriginal = obtenerKeyDesdeUrl(urlArchivo);

  if (!keyOriginal) {
    throw new Error("No se pudo identificar el archivo en S3.");
  }

  const keyPreview = `previews/${documentoId}.mp4`;

  if (await objetoExiste(keyPreview)) {
    return {
      url: urlPublica(keyPreview),
      convertido: false,
      cacheado: true,
    };
  }

  const extension = path
    .extname(nombreOriginal || keyOriginal)
    .replace(".", "")
    .toLowerCase();

  const directorioTemporal = await fs.promises.mkdtemp(
    path.join(os.tmpdir(), "vitalmed-video-")
  );
  const entrada = path.join(directorioTemporal, `original.${extension || "video"}`);
  const salida = path.join(directorioTemporal, "preview.mp4");

  try {
    await descargarDeS3(keyOriginal, entrada);
    await convertirAmp4(entrada, salida);
    await subirAS3(keyPreview, salida);

    return {
      url: urlPublica(keyPreview),
      convertido: true,
      cacheado: false,
    };
  } finally {
    await fs.promises.rm(directorioTemporal, {
      recursive: true,
      force: true,
    });
  }
};

module.exports = {
  generarPreviewVideo,
  obtenerKeyDesdeUrl,
  convertirAmp4,
};
