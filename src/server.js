import express from "express";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import gameRoutes from "./routes/game.js";
import storiesRoutes from "./routes/stories.js";

const app = express();
const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));

app.use(express.json());
app.use("/api", storiesRoutes);

app.use("/api", gameRoutes);
app.use(express.static(publicDirectory));

app.use((req, res) => {
  res.status(404).json({ error: "not found" });
});



app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error.code === "P2002") {
    return res.status(409).json({ error: "record already exists" });
  }
  if (error.code === "P2025") {
    return res.status(404).json({ error: "record not found" });
  }
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "request body contains invalid JSON" });
  }
  if (
    Number.isInteger(error.status) &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return res.status(error.status).json({ error: error.message });
  }


  console.error(error);
  return res.status(500).json({ error: "internal server error" });
});

export default app;

if (
  process.argv[1] &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url
) {
  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, () => {
    console.log(`Interactive Fiction server listening on port ${port}`);
  });
}
