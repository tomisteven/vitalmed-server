const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const https = require("https");
const { pipeline } = require("stream/promises");
const { execFile } = require("child_process");
const { promisify } = require("util");
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");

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

class VideoPreviewError extends Error {
  constructor(codigo, message) {
    super(message);
    this.name = "VideoPreviewError";
    this.codigo = codigo;
  }
}

const obtenerKeyDesdeUrl = (urlArchivo = "") => {
  try {
    const url = new URL(urlArchivo);
    return decodeURIComponent(url.pathname.replace(/^\/+/, ""));
  } catch (error) {
    return "";
  }
};

const urlPublica = (key) =>
  `https://${BUCKET_NAME}.s3.${REGION}.amazonaws.com/${key}`;

const solicitarHead = (url, saltos = 5) =>
  new Promise((resolve) => {
    let terminado = false;
    const finalizar = (valor) => {
      if (!terminado) {
        terminado = true;
        resolve(valor);
      }
    };

    let lib;
    try {
      lib = url.startsWith("https:") ? https : http;
    } catch (error) {
      finalizar(false);
      return;
    }

    const req = lib.request(url, { method: "HEAD" }, (res) => {
      if (
        [301, 302, 303, 307, 308].includes(res.statusCode) &&
        res.headers.location &&
        saltos > 0
      ) {
        res.resume();
        const siguiente = new URL(res.headers.location, url).toString();
        solicitarHead(siguiente, saltos - 1).then(finalizar);
        return;
      }

      res.resume();
      finalizar(res.statusCode >= 200 && res.statusCode < 300);
    });

    req.on("error", () => finalizar(false));
    req.setTimeout(15000, () => {
      req.destroy();
      finalizar(false);
    });
    req.end();
  });

const descargarArchivo = (url, destino, saltos = 5) =>
  new Promise((resolve, reject) => {
    let lib;
    try {
      lib = url.startsWith("https:") ? https : http;
    } catch (error) {
      reject(error);
      return;
    }

    const req = lib.get(url, (res) => {
      if (
        [301, 302, 303, 307, 308].includes(res.statusCode) &&
        res.headers.location &&
        saltos > 0
      ) {
        res.resume();
        const siguiente = new URL(res.headers.location, url).toString();
        descargarArchivo(siguiente, destino, saltos - 1)
          .then(resolve)
          .catch(reject);
        return;
      }

      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`El servidor respondió ${res.statusCode}`));
        return;
      }

      pipeline(res, fs.createWriteStream(destino))
        .then(resolve)
        .catch(reject);
    });

    req.on("error", reject);
    req.setTimeout(120000, () => {
      req.destroy(new Error("La descarga del video tardó demasiado."));
    });
  });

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

  try {
    await execFileAsync(ffmpegPath, argumentos, {
      timeout: 10 * 60 * 1000,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
    });
  } catch (error) {
    throw new VideoPreviewError(
      "FFMPEG",
      "No se pudo convertir el video. Verificá que FFmpeg esté disponible en el servidor."
    );
  }
};

const subirAS3 = async (key, archivo) => {
  try {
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
  } catch (error) {
    throw new VideoPreviewError(
      "S3_SUBIDA",
      "No se pudo guardar la vista previa en S3."
    );
  }
};

/**
 * Devuelve una URL MP4 reproducible para un video alojado en S3.
 * Si ya existe la versión convertida, la reutiliza.
 */
const generarPreviewVideo = async ({
  documentoId,
  urlArchivo,
  nombreOriginal,
}) => {
  const keyOriginal = obtenerKeyDesdeUrl(urlArchivo);

  if (!keyOriginal) {
    throw new VideoPreviewError(
      "URL_INVALIDA",
      "No se pudo identificar el archivo del video en S3."
    );
  }

  const keyPreview = `previews/${documentoId}.mp4`;
  const previewUrl = urlPublica(keyPreview);

  if (await solicitarHead(previewUrl)) {
    return {
      url: previewUrl,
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
  const entrada = path.join(
    directorioTemporal,
    `original.${extension || "video"}`
  );
  const salida = path.join(directorioTemporal, "preview.mp4");

  try {
    try {
      await descargarArchivo(urlArchivo, entrada);
    } catch (error) {
      throw new VideoPreviewError(
        "S3_DESCARGA",
        "No se pudo leer el video original desde S3."
      );
    }

    await convertirAmp4(entrada, salida);
    await subirAS3(keyPreview, salida);

    return {
      url: previewUrl,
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
  VideoPreviewError,
};
