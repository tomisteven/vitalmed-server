const dotenv = require("dotenv");
dotenv.config();

const mongoose = require("mongoose");
const app = require("./app");
const dns = require("dns");
const { repararUsuariosPacientes } = require("./utils/repararPacientes");

// Forzar uso de DNS de Google para resolver dominios externos (MongoDB Atlas)
dns.setDefaultResultOrder("ipv4first");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const PORT = process.env.PORT || 3000;
const MONGO_URL = process.env.MONGO_URL;

mongoose.connect(MONGO_URL)
  .then(async () => {
    console.log("✅ Conectado a MongoDB correctamente");

    try {
      await repararUsuariosPacientes();
    } catch (error) {
      console.error(
        "No se pudieron reparar usuarios de pacientes:",
        error.message
      );
    }

    app.listen(PORT, () => {
      console.log("#####################");
      console.log("##### API REST #####");
      console.log("#####################");
      console.log(`🚀 Servidor escuchando en el puerto http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ Error al conectar a MongoDB:", err);
    process.exit(1);
  });
